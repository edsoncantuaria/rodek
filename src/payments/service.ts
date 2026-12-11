/* Payment orchestration: creates charges at the configured provider, keeps the payments rows,
 * and settles provider webhooks (signature checked) into real order/business state. */

import { and, eq, sql } from 'drizzle-orm';
import { hmacSha256Hex, newId, timingSafeEqual } from '../lib/crypto';
import { isRecentTs, mercadoPagoManifest, parseSignedHeader, signedValue } from '../lib/signature';
import { DAY } from '../lib/time';
import type { AppDb } from '../db/client';
import { businesses, payments } from '../db/schema';
import type { Env } from '../env';
import { notify } from '../live/notify';
import { recordEvent } from '../services/orders';
import { toPaymentDto, type PaymentRow } from './dto';
import * as mp from './mercadopago';
import * as stripe from './stripe';

export type Provider = 'mercadopago' | 'stripe';

export interface PaymentSettings {
  provider: Provider;
  feeCents: number;
  currency: string;
  subscriptionCents: number;
  stripePriceId: string;
}

/** When payments are not configured this returns null and the routes answer 503. */
export function paymentSettings(env: Env): PaymentSettings | null {
  const provider = env.PAYMENT_PROVIDER;
  if (provider !== 'mercadopago' && provider !== 'stripe') return null;
  if (provider === 'mercadopago' && !mp.mercadoPagoConfig(env)) return null;
  if (provider === 'stripe' && !stripe.stripeConfig(env)) return null;
  return {
    provider,
    feeCents: Math.max(0, Math.round(Number(env.DELIVERY_FEE_CENTS ?? 0))),
    currency: env.CURRENCY ?? 'BRL',
    subscriptionCents: Math.max(0, Math.round(Number(env.SUBSCRIPTION_PRICE_CENTS ?? 0))),
    stripePriceId: env.STRIPE_SUBSCRIPTION_PRICE_ID ?? '',
  };
}

export type { PaymentRow };
export { toPaymentDto };

/** Sum of the approved charges for an order — the part of the fee already paid. */
export async function approvedCents(db: AppDb, orderId: string): Promise<number> {
  const row = await db
    .select({ total: sql<number>`coalesce(sum(${payments.amountCents}), 0)` })
    .from(payments)
    .where(and(eq(payments.orderId, orderId), eq(payments.status, 'approved')))
    .get();
  return row?.total ?? 0;
}

export interface ChargeRequest {
  method: 'pix' | 'card';
  installments: number;
  amountCents?: number;
}

type ChargeResult =
  | { ok: true; payment: PaymentRow }
  | {
      ok: false;
      error: 'payments_disabled' | 'invalid_amount' | 'invalid_installments' | 'provider_failed';
    };

/** Creates one charge attempt for a delivery fee. Partial amounts leave the rest due. */
export async function chargeDelivery(
  db: AppDb,
  env: Env,
  businessId: string,
  order: { id: string; customer: string; number: number },
  input: ChargeRequest,
  now: number,
): Promise<ChargeResult> {
  const settings = paymentSettings(env);
  if (!settings || settings.feeCents <= 0) return { ok: false, error: 'payments_disabled' };
  const paid = await approvedCents(db, order.id);
  const remaining = settings.feeCents - paid;
  const amountCents = input.amountCents ?? remaining;
  if (remaining <= 0) return { ok: false, error: 'invalid_amount' };
  if (amountCents < 50 || amountCents > remaining) return { ok: false, error: 'invalid_amount' };
  if (input.method === 'pix' && input.installments !== 1)
    return { ok: false, error: 'invalid_installments' };
  if (input.installments < 1 || input.installments > 12)
    return { ok: false, error: 'invalid_installments' };

  const id = newId();
  const inserted: PaymentRow = {
    id,
    businessId,
    orderId: order.id,
    kind: 'delivery',
    provider: settings.provider,
    providerRef: '',
    status: 'pending',
    method: input.method,
    installments: input.installments,
    amountCents,
    currency: settings.currency,
    checkoutUrl: null,
    pixCode: null,
    providerPaymentId: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.insert(payments).values(inserted);
  try {
    const charge =
      settings.provider === 'mercadopago'
        ? await mpCharge(env, inserted, order)
        : await stCharge(env, inserted, order);
    await db
      .update(payments)
      .set({
        providerRef: charge.ref,
        checkoutUrl: charge.url,
        pixCode: charge.pix,
        updatedAt: now,
      })
      .where(eq(payments.id, id));
  } catch {
    return { ok: false, error: 'provider_failed' };
  }
  const row = await db.select().from(payments).where(eq(payments.id, id)).get();
  return row ? { ok: true, payment: row } : { ok: false, error: 'provider_failed' };
}

async function mpCharge(
  env: Env,
  row: PaymentRow,
  order: { customer: string; number: number },
): Promise<{ ref: string; url: string | null; pix: string | null }> {
  const config = mp.mercadoPagoConfig(env)!;
  const title = `Entrega do pedido ${order.number} — ${order.customer}`;
  const backUrl = `${env.APP_URL}/historico.html`;
  if (row.method === 'pix') {
    const charge = await mp.createPixCharge(config, {
      amountCents: row.amountCents,
      description: title,
      externalReference: row.id,
      payerEmail: 'customer@ronda.test',
    });
    return { ref: charge.id, url: null, pix: charge.pixCode || null };
  }
  const charge = await mp.createCardPreference(config, {
    amountCents: row.amountCents,
    title,
    externalReference: row.id,
    backUrl,
    currency: row.currency,
  });
  return { ref: charge.id, url: charge.url, pix: null };
}

async function stCharge(
  env: Env,
  row: PaymentRow,
  order: { customer: string; number: number },
): Promise<{ ref: string; url: string | null; pix: string | null }> {
  const config = stripe.stripeConfig(env)!;
  const charge = await stripe.createSession(config, {
    amountCents: row.amountCents,
    currency: row.currency,
    title: `Entrega do pedido ${order.number} — ${order.customer}`,
    reference: row.id,
    successUrl: `${env.APP_URL}/historico.html?paid=${row.id}`,
    cancelUrl: `${env.APP_URL}/painel.html`,
    method: row.method as 'pix' | 'card',
  });
  return { ref: charge.id, url: charge.url, pix: null };
}

export type OutcomeStatus = 'approved' | 'rejected' | 'canceled' | 'refunded' | 'pending';

export interface Outcome {
  status: OutcomeStatus;
  method?: 'pix' | 'card' | 'unknown';
  installments?: number;
  providerPaymentId?: string;
}

/** Moves a payments row forward and updates the order/business it belongs to. */
export async function settlePayment(
  db: AppDb,
  env: Env,
  row: PaymentRow,
  outcome: Outcome,
  now: number,
): Promise<void> {
  const method = outcome.method ?? (row.method as Outcome['method']);
  await db
    .update(payments)
    .set({
      status: outcome.status,
      method,
      installments: outcome.installments ?? row.installments,
      providerPaymentId: outcome.providerPaymentId ?? row.providerPaymentId,
      updatedAt: now,
    })
    .where(eq(payments.id, row.id));
  if (outcome.status === 'approved' && row.orderId) {
    await recordEvent(db, row.orderId, 'payment', now, {
      detail: `${row.currency} ${(row.amountCents / 100).toFixed(2)} ${method}`,
    });
    await notify(env, row.businessId, { type: 'order', orderId: row.orderId });
  }
  if (row.kind === 'subscription') {
    await db
      .update(businesses)
      .set({
        subscriptionState: outcome.status === 'approved' ? 'active' : 'inactive',
        subscriptionPaidUntil: outcome.status === 'approved' ? now + 30 * DAY : null,
      })
      .where(eq(businesses.id, row.businessId));
  }
}

async function rowByReference(db: AppDb, reference: string): Promise<PaymentRow | undefined> {
  if (!reference) return undefined;
  return db.select().from(payments).where(eq(payments.id, reference)).get();
}

async function rowByProviderRef(
  db: AppDb,
  provider: Provider,
  ref: string,
): Promise<PaymentRow | undefined> {
  if (!ref) return undefined;
  return db
    .select()
    .from(payments)
    .where(and(eq(payments.provider, provider), eq(payments.providerRef, ref)))
    .get();
}

const MP_STATUS: Record<string, OutcomeStatus> = {
  approved: 'approved',
  authorized: 'approved',
  in_process: 'pending',
  pending: 'pending',
  rejected: 'rejected',
  cancelled: 'canceled',
  canceled: 'canceled',
  refunded: 'refunded',
  charged_back: 'refunded',
};

const MP_SUBSCRIPTION: Record<string, OutcomeStatus> = {
  authorized: 'approved',
  pending: 'pending',
  paused: 'pending',
  cancelled: 'canceled',
};

/** Verifies the x-signature header against every data.id candidate the notification may use. */
async function verifyMercadoPago(
  env: Env,
  headers: { signature: string | undefined; requestId: string | undefined },
  candidates: string[],
): Promise<boolean> {
  const secret = env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!secret || !headers.signature) return false;
  const pairs = parseSignedHeader(headers.signature);
  const ts = signedValue(pairs, 'ts');
  const v1 = signedValue(pairs, 'v1');
  if (!ts || !v1) return false;
  for (const dataId of candidates) {
    const manifest = mercadoPagoManifest(dataId, headers.requestId ?? null, ts);
    if (timingSafeEqual(await hmacSha256Hex(secret, manifest), v1)) return true;
  }
  return false;
}

const pick = (...values: unknown[]): string =>
  values.map((v) => (v === undefined || v === null ? '' : String(v))).find((v) => v !== '') ?? '';

export type WebhookStatus = 200 | 401 | 500;

/** Mercado Pago webhook: signature first, then the provider resource, then our state. */
export async function handleMercadoPagoWebhook(
  db: AppDb,
  env: Env,
  input: {
    signature: string | undefined;
    requestId: string | undefined;
    query: URLSearchParams;
    body: unknown;
  },
  now: number,
): Promise<WebhookStatus> {
  const config = mp.mercadoPagoConfig(env);
  const body = (input.body ?? {}) as { data?: { id?: unknown }; type?: string; topic?: string };
  const query = input.query;
  const dataId = pick(query.get('data.id'), query.get('data_id'), query.get('id'), body.data?.id);
  if (!(await verifyMercadoPago(env, input, [dataId]))) return 401;
  if (!config) return 500;
  const kind = pick(query.get('type'), query.get('topic'), body.type, body.topic);
  if (kind === 'subscription_preapproval') {
    const id = pick(query.get('id'), body.data?.id);
    const sub = await mp.getPreapproval(config, id);
    const row = await rowByProviderRef(db, 'mercadopago', sub.id);
    if (row)
      await settlePayment(db, env, row, { status: MP_SUBSCRIPTION[sub.status] ?? 'pending' }, now);
    return 200;
  }
  const payment = await mp.getPayment(config, pick(query.get('id'), body.data?.id));
  const row = await rowByReference(db, payment.externalReference);
  if (row)
    await settlePayment(
      db,
      env,
      row,
      {
        status: MP_STATUS[payment.status] ?? 'pending',
        method: payment.method,
        installments: payment.installments,
        providerPaymentId: payment.id,
      },
      now,
    );
  return 200;
}

const STRIPE_TOLERANCE_MS = 5 * 60_000;

/** Verifies the Stripe-Signature header over the raw body (any v1 entry, within tolerance). */
export async function verifyStripe(
  secret: string,
  header: string | undefined,
  rawBody: string,
  now: number,
): Promise<boolean> {
  if (!secret || !header) return false;
  const pairs = parseSignedHeader(header);
  const t = signedValue(pairs, 't');
  if (!t || !isRecentTs(t, now, STRIPE_TOLERANCE_MS)) return false;
  const expected = await hmacSha256Hex(secret, `${t}.${rawBody}`);
  for (const pair of pairs)
    if (pair.key === 'v1' && timingSafeEqual(expected, pair.value)) return true;
  return false;
}

interface StripeEvent {
  type?: string;
  data?: { object?: Record<string, unknown> };
}

const sessionOf = (event: StripeEvent) => {
  const object = event.data?.object ?? {};
  const objectMeta = (object.metadata ?? {}) as Record<string, string>;
  return {
    object,
    mode: String(object.mode ?? 'payment'),
    paymentStatus: String(object.payment_status ?? 'unpaid'),
    method:
      (Array.isArray(object.payment_method_types) && object.payment_method_types[0]) === 'pix'
        ? ('pix' as const)
        : ('card' as const),
    reference: String(object.client_reference_id ?? objectMeta.reference ?? ''),
    subscription: String(object.subscription ?? ''),
    amountCents: Number(object.amount_total ?? 0),
  };
};

/** Stripe webhook: signature over the raw body, then the event, then our state. */
export async function handleStripeWebhook(
  db: AppDb,
  env: Env,
  input: { signature: string | undefined; rawBody: string; body: unknown },
  now: number,
): Promise<WebhookStatus> {
  const secret = env.STRIPE_WEBHOOK_SECRET;
  const config = stripe.stripeConfig(env);
  if (!secret || !config) return 500;
  if (!(await verifyStripe(secret, input.signature, input.rawBody, now))) return 401;
  const event = (input.body ?? {}) as StripeEvent;
  const type = event.type ?? '';
  const session = sessionOf(event);
  if (type.startsWith('customer.subscription.')) {
    // The event object is the subscription itself; our row carries its id as providerRef.
    const row = await rowByProviderRef(db, 'stripe', String(session.object.id ?? ''));
    if (row) {
      const status = String(session.object.status ?? 'active');
      await settlePayment(
        db,
        env,
        row,
        {
          status: status === 'active' ? 'approved' : status === 'past_due' ? 'pending' : 'canceled',
        },
        now,
      );
    }
    return 200;
  }
  const row = await rowByReference(db, session.reference);
  if (!row) return 200;
  const outcome: Outcome = {
    status: type === 'checkout.session.async_payment_failed' ? 'rejected' : 'pending',
    method: session.method,
    providerPaymentId: session.object.id ? String(session.object.id) : undefined,
  };
  if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded')
    outcome.status = session.paymentStatus === 'paid' ? 'approved' : 'pending';
  else if (type === 'checkout.session.expired') outcome.status = 'canceled';
  else if (type === 'charge.refunded') outcome.status = 'refunded';
  else if (type !== 'checkout.session.async_payment_failed') return 200;
  if (row.kind === 'subscription' && type === 'checkout.session.completed') {
    const updated = await db
      .update(payments)
      .set({ providerRef: session.subscription || row.providerRef, updatedAt: now })
      .where(eq(payments.id, row.id))
      .returning()
      .get();
    if (updated) await settlePayment(db, env, updated, outcome, now);
    return 200;
  }
  await settlePayment(db, env, row, outcome, now);
  return 200;
}

type SubscriptionResult =
  | { ok: true; url: string; paymentId: string }
  | { ok: false; error: 'not_configured' | 'provider_failed' };

/** Starts the monthly subscription through the configured provider's hosted checkout. */
export async function startSubscription(
  db: AppDb,
  env: Env,
  businessId: string,
  payerEmail: string,
  now: number,
): Promise<SubscriptionResult> {
  const settings = paymentSettings(env);
  if (!settings || settings.subscriptionCents <= 0) return { ok: false, error: 'not_configured' };
  const id = newId();
  const backUrl = `${env.APP_URL}/painel.html`;
  try {
    const charge =
      settings.provider === 'mercadopago'
        ? await mp.createPreapproval(mp.mercadoPagoConfig(env)!, {
            reason: 'Ronda — plano mensal de operação',
            amountCents: settings.subscriptionCents,
            payerEmail,
            backUrl,
            externalReference: id,
            currency: settings.currency,
          })
        : await stripe.createSubscriptionSession(stripe.stripeConfig(env)!, {
            priceId: settings.stripePriceId,
            reference: id,
            successUrl: backUrl,
            cancelUrl: backUrl,
          });
    await db.insert(payments).values({
      id,
      businessId,
      orderId: null,
      kind: 'subscription',
      provider: settings.provider,
      providerRef: charge.id,
      status: 'pending',
      method: 'unknown',
      installments: 1,
      amountCents: settings.subscriptionCents,
      currency: settings.currency,
      checkoutUrl: charge.url,
      pixCode: null,
      providerPaymentId: null,
      createdAt: now,
      updatedAt: now,
    });
    return { ok: true, url: charge.url, paymentId: id };
  } catch {
    return { ok: false, error: 'provider_failed' };
  }
}

/** Removes the payments of a deleted business (children before parents). */
export const deleteBusinessPayments = (db: AppDb, businessId: string) =>
  db.delete(payments).where(eq(payments.businessId, businessId));

export async function subscriptionOf(db: AppDb, businessId: string) {
  const business = await db
    .select({ state: businesses.subscriptionState, paidUntil: businesses.subscriptionPaidUntil })
    .from(businesses)
    .where(eq(businesses.id, businessId))
    .get();
  const last = await db
    .select({
      id: payments.id,
      status: payments.status,
      checkoutUrl: payments.checkoutUrl,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .where(and(eq(payments.businessId, businessId), eq(payments.kind, 'subscription')))
    .orderBy(sql`${payments.createdAt} desc`)
    .limit(1)
    .get();
  return {
    state: business?.state ?? 'inactive',
    paidUntil: business?.paidUntil ?? null,
    lastCheckoutUrl: last?.status === 'pending' ? (last.checkoutUrl ?? null) : null,
  };
}

export const paymentEventsOf = (db: AppDb, orderId: string) =>
  db.select().from(payments).where(eq(payments.orderId, orderId)).orderBy(payments.createdAt);
