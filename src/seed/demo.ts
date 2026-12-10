import { and, eq } from 'drizzle-orm';
import { gridPoint, STORE_CATALOG, regionPoint } from '../domain/city';
import { planRoute, routeLengthM, type LatLng } from '../domain/geo';
import { PROMISE_MS } from '../domain/orders';
import type { AppDb } from '../db/client';
import { businesses, couriers, orderEvents, orders, positions, stores, users } from '../db/schema';
import { hashPassword, newId, randomToken, sha256Hex } from '../lib/crypto';
import { DAY, MINUTE, startOfLocalDay } from '../lib/time';
import { codeHash } from '../services/orders';
import {
  DELIVERED_PAST,
  DELIVERED_TODAY,
  DEMO_COURIERS,
  OPEN_ORDERS,
  type DemoOrder,
} from './demo-data';

export const DEMO_EMAIL = 'demo@ronda.test';
export const DEMO_PASSWORD = 'demo-ronda-2026';
/** Delivery code of every seeded order (the mockup's demo code). Never shown on screen. */
export const DEMO_CODE = '4271';
/** Invite of a courier nobody has enrolled yet: lets you try the courier app from scratch. */
export const DEMO_INVITE = 'ROTA2026';

interface Ctx {
  db: AppDb;
  businessId: string;
  now: number;
  storeIds: Map<string, { id: string } & LatLng>;
  courierIds: Map<string, string>;
}

function pointAt(route: readonly LatLng[], p: number): LatLng {
  const target = Math.max(0, Math.min(1, p)) * routeLengthM(route);
  let walked = 0;
  for (let i = 1; i < route.length; i += 1) {
    const a = route[i - 1] as LatLng;
    const b = route[i] as LatLng;
    const len = routeLengthM([a, b]);
    if (walked + len >= target || i === route.length - 1) {
      const f = len === 0 ? 0 : (target - walked) / len;
      return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f };
    }
    walked += len;
  }
  return route[route.length - 1] as LatLng;
}

async function insertTrail(
  ctx: Ctx,
  orderId: string,
  courierId: string,
  route: LatLng[],
  from: number,
  to: number,
  upTo: number,
): Promise<LatLng> {
  const steps = 14;
  let last = route[0] as LatLng;
  for (let i = 0; i <= steps; i += 1) {
    const p = (upTo * i) / steps;
    last = pointAt(route, p);
    await ctx.db.insert(positions).values({
      courierId,
      pointId: newId(),
      orderId,
      lat: last.lat,
      lng: last.lng,
      accuracy: 8,
      at: Math.round(from + ((to - from) * i) / steps),
      receivedAt: to,
    });
  }
  return last;
}

async function insertOrder(ctx: Ctx, d: DemoOrder, number: number): Promise<void> {
  const store = ctx.storeIds.get(d.store);
  if (!store) throw new Error(`demo store missing: ${d.store}`);
  const id = newId();
  const dest = regionPoint(d.region);
  const route = planRoute(store, dest);
  const createdAt = ctx.now - d.createdAgo * MINUTE;
  const courierId = d.courier ? (ctx.courierIds.get(d.courier) ?? null) : null;
  const assignedAt = courierId ? createdAt + 2 * MINUTE : null;
  const pickedUpAt =
    d.state === 'picked_up' || d.state === 'delivered' ? createdAt + 6 * MINUTE : null;
  const deliveredAt = d.state === 'delivered' ? ctx.now - (d.deliveredAgo ?? 0) * MINUTE : null;
  await ctx.db.insert(orders).values({
    id,
    businessId: ctx.businessId,
    number,
    customer: d.customer,
    customerPhone: `2190000${String(number).slice(-4)}`,
    address: d.address,
    region: d.region,
    note: d.note,
    storeId: store.id,
    destLat: dest.lat,
    destLng: dest.lng,
    status: d.state,
    courierId,
    codeHash: await codeHash(id, DEMO_CODE),
    dueAt: createdAt + PROMISE_MS,
    createdAt,
    assignedAt,
    pickedUpAt,
    deliveredAt,
    receivedBy: d.state === 'delivered' ? 'Recepção' : '',
    distanceM: deliveredAt ? Math.round(routeLengthM(route)) : null,
  });
  const events: [string, number | null][] = [
    ['created', createdAt],
    ['assigned', assignedAt],
    ['picked_up', pickedUpAt],
    ['delivered', deliveredAt],
  ];
  for (const [type, at] of events) {
    if (at !== null)
      await ctx.db
        .insert(orderEvents)
        .values({
          id: newId(),
          orderId: id,
          type,
          at,
          courierId: type === 'created' ? null : courierId,
        });
  }
  if (courierId && d.state === 'assigned')
    await ctx.db
      .update(couriers)
      .set({ lastLat: store.lat, lastLng: store.lng, lastSeenAt: ctx.now - 7000 })
      .where(eq(couriers.id, courierId));
  if (courierId && pickedUpAt !== null && (d.state === 'picked_up' || d.state === 'delivered')) {
    const end = deliveredAt ?? ctx.now;
    const last = await insertTrail(
      ctx,
      id,
      courierId,
      route,
      pickedUpAt,
      end,
      d.state === 'delivered' ? 1 : (d.progress ?? 0.5),
    );
    if (d.state === 'picked_up')
      await ctx.db
        .update(couriers)
        .set({ lastLat: last.lat, lastLng: last.lng, lastSeenAt: end - 4000 })
        .where(eq(couriers.id, courierId));
  }
}

async function insertPast(
  ctx: Ctx,
  d: (typeof DELIVERED_PAST)[number],
  number: number,
): Promise<void> {
  const deliveredAt =
    startOfLocalDay(ctx.now) - d.daysAgo * DAY + (d.hour * 60 + d.minute) * MINUTE;
  await insertOrder(
    ctx,
    {
      ...d,
      note: '',
      state: 'delivered',
      createdAgo: (ctx.now - deliveredAt) / MINUTE + d.durationMin,
      deliveredAgo: (ctx.now - deliveredAt) / MINUTE,
    },
    number,
  );
}

/** Creates the demo business (stores, couriers, queue, history). Returns what the README documents. */
export async function seedDemo(
  db: AppDb,
  now = Date.now(),
): Promise<{ email: string; password: string }> {
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, DEMO_EMAIL))
    .get();
  if (existing) return { email: DEMO_EMAIL, password: DEMO_PASSWORD };
  const businessId = newId();
  await db
    .insert(businesses)
    .values({
      id: businessId,
      name: 'Rota Horizonte Entregas',
      nextOrderNumber: 2048,
      createdAt: now - 20 * DAY,
    });
  await db.insert(users).values({
    id: newId(),
    businessId,
    email: DEMO_EMAIL,
    name: 'Dora Despacho',
    passwordHash: await hashPassword(DEMO_PASSWORD),
    createdAt: now - 20 * DAY,
  });
  const ctx: Ctx = { db, businessId, now, storeIds: new Map(), courierIds: new Map() };
  for (const s of STORE_CATALOG) {
    const id = newId();
    const at = gridPoint(s.at);
    await db.insert(stores).values({ id, businessId, name: s.name, ...at });
    ctx.storeIds.set(s.name, { id, ...at });
  }
  for (const c of DEMO_COURIERS) {
    const id = newId();
    await db.insert(couriers).values({
      id,
      businessId,
      name: c.name,
      phone: `2191111${String(1000 + ctx.courierIds.size)}`,
      vehicle: c.vehicle,
      state: 'active',
      sharing: !c.paused,
      sharingChangedAt: c.paused ? now - 40 * MINUTE : null,
      deviceTokenHash: await sha256Hex(randomToken()),
      consentVersion: '1',
      consentedAt: now - 8 * DAY,
      battery: c.battery,
      createdAt: now - 10 * DAY,
    });
    ctx.courierIds.set(c.key, id);
  }
  await db.insert(couriers).values({
    id: newId(),
    businessId,
    name: 'Rui Camargo',
    phone: '21911110000',
    vehicle: 'bike',
    state: 'invited',
    inviteHash: await sha256Hex(DEMO_INVITE),
    inviteExpiresAt: now + 7 * DAY,
    createdAt: now,
  });
  let number = 2041;
  for (const o of [...OPEN_ORDERS, ...DELIVERED_TODAY]) await insertOrder(ctx, o, number++);
  for (const p of DELIVERED_PAST) await insertPast(ctx, p, number++);
  await db
    .update(businesses)
    .set({ nextOrderNumber: number })
    .where(and(eq(businesses.id, businessId)));
  return { email: DEMO_EMAIL, password: DEMO_PASSWORD };
}
