/* Charging the delivery fee from the board: Pix, card with installments, partial amounts.
 * The provider is configured on the server; without it the board shows no charge UI at all. */

import { get, post } from '../api.js';
import { apiMessage } from '../forms.js';
import { money, t } from '../i18n.js';
import { createDropdown } from '../dropdown.js';
import { esc, icon, modal, toast } from '../ui.js';
import { S } from './state.js';

const enabled = () => !!S.payments?.enabled;

/** Block in the inspector body: what the fee is and how much was already paid. */
export function chargeHtml(o) {
  if (!enabled() || o.storedStatus === 'canceled') return '';
  const { feeCents, currency } = S.payments;
  const paid = Math.min(o.paidCents ?? 0, feeCents);
  const line =
    paid > 0
      ? t('pay.partial', { paid: money(paid, currency), fee: money(feeCents, currency) })
      : t('pay.fee', { fee: money(feeCents, currency) });
  const done = paid >= feeCents;
  return `<div class="bloco"><span class="rotulo">${t('pay.label')}</span>
    <div class="aviso aviso--neutro">${done ? icon('ok') : icon('cadeado')}<span>${esc(line)}</span></div></div>`;
}

/** Footer button that opens the charge modal (hidden when disabled, canceled or fully paid). */
export const chargeable = (o) =>
  enabled() && o.storedStatus !== 'canceled' && (o.paidCents ?? 0) < S.payments.feeCents;

export function openCharge(order, done) {
  const { feeCents, currency } = S.payments;
  const remaining = Math.max(0, feeCents - (order.paidCents ?? 0));
  const installments = createDropdown({
    label: t('pay.installments'),
    options: Array.from({ length: 12 }, (_, i) => ({
      value: String(i + 1),
      label: i === 0 ? t('pay.once') : `${i + 1}x`,
    })),
  });
  const m = modal({
    title: t('pay.title', { id: order.label }),
    body: `<p>${t('pay.intro', { fee: money(feeCents, currency) })}</p>
      <form id="form-cobranca" novalidate>
        <div class="campo"><span class="campo__rotulo">${t('pay.method')}</span>
          <label class="check"><input type="radio" name="pay-method" value="pix" checked><span>${t('pay.pix')}</span></label>
          <label class="check"><input type="radio" name="pay-method" value="card"><span>${t('pay.card')}</span></label></div>
        <div class="campo"><label for="pay-parcelas">${t('pay.installments')}</label><div id="pay-parcelas"></div></div>
        <div class="campo"><label for="pay-amount">${t('pay.amount')} <span class="micro">(${t('pay.partialHint')})</span></label>
          <input id="pay-amount" name="pay-amount" type="number" min="0.5" step="0.01" max="${(remaining / 100).toFixed(2)}" value="${(remaining / 100).toFixed(2)}" required>
          <span class="erro"></span></div></form>`,
    actions: [
      { label: t('common.cancel') },
      {
        label: t('pay.charge'),
        primary: true,
        run: async (box) => {
          const method = box.querySelector('[name="pay-method"]:checked')?.value ?? 'pix';
          const reais = Number(box.querySelector('#pay-amount').value);
          if (!(reais >= 0.5) || Math.round(reais * 100) > remaining)
            return (box.querySelector('#pay-amount').focus(), false);
          try {
            const res = await post(`/api/payments/orders/${order.id}`, {
              method,
              installments: method === 'card' ? Number(installments.value) : 1,
              amountCents: Math.round(reais * 100),
            });
            await done();
            paymentReady(res.payment, order);
          } catch (error) {
            toast(apiMessage(error));
            return false;
          }
        },
      },
    ],
  });
  m.el.querySelector('#pay-parcelas').appendChild(installments.el);
  const sync = () => (installments.el.hidden = methodOf(m.el) !== 'card');
  m.el.querySelectorAll('[name="pay-method"]').forEach((r) => r.addEventListener('change', sync));
  sync();
}

const methodOf = (box) => box.querySelector('[name="pay-method"]:checked')?.value ?? 'pix';

/** What the dispatcher sees after the charge is created: Pix code or the hosted checkout. */
function paymentReady(payment, order) {
  if (payment.pixCode) {
    const m = modal({
      title: t('pay.pixTitle', { id: order.label }),
      body: `<p>${t('pay.pixBody')}</p><div class="convite"><code aria-label="Pix">${esc(payment.pixCode)}</code></div>`,
      actions: [
        {
          label: t('receipt.copy'),
          run: async () => {
            await navigator.clipboard.writeText(payment.pixCode);
            toast(t('pay.pixCopied'));
            return false;
          },
        },
        { label: t('common.done'), primary: true },
      ],
    });
    void m;
    return;
  }
  if (payment.checkoutUrl) {
    window.open(payment.checkoutUrl, '_blank', 'noopener');
    toast(t('pay.cardOpen'));
  }
}

/** Account-menu entry for the monthly subscription, when the deployment prices one. */
export async function openSubscription() {
  let state;
  try {
    state = await get('/api/payments/subscription');
  } catch (error) {
    return toast(apiMessage(error));
  }
  const active = state.state === 'active';
  const until = state.paidUntil
    ? new Date(state.paidUntil).toLocaleDateString(document.documentElement.lang)
    : '';
  modal({
    title: t('sub.title'),
    body: `<p>${t('sub.intro', { price: money(state.subscriptionPriceCents ?? 0, state.currency ?? 'BRL') })}</p>
      <div class="aviso ${active ? 'aviso--neutro' : ''}">${icon(active ? 'ok' : 'relogio')}<span>${active ? esc(t('sub.active', { date: until })) : esc(t('sub.inactive'))}</span></div>`,
    actions: [
      { label: t('common.back') },
      {
        label: active ? t('sub.manage') : t('sub.subscribe'),
        primary: true,
        run: async () => {
          try {
            const res = await post('/api/payments/subscription');
            window.open(res.url, '_blank', 'noopener');
            toast(t('sub.opened'));
          } catch (error) {
            toast(apiMessage(error));
            return false;
          }
        },
      },
    ],
  });
}
