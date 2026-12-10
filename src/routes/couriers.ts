import { Hono } from 'hono';
import { courierInput } from '../domain/validation';
import { getDb } from '../db/client';
import type { AppBindings } from '../env';
import { notify } from '../live/notify';
import { startOfLocalDay } from '../lib/time';
import { createCourier, reissueInvite, removeCourier } from '../services/couriers';
import { loadContext, toCourierDto } from '../services/order-dto';
import { pointsTodayByCourier } from '../services/positions';
import { readBody } from './http';

export const courierRoutes = new Hono<AppBindings>();

courierRoutes.get('/', async (c) => {
  const { businessId } = c.get('user');
  const db = getDb(c.env.DB);
  const now = Date.now();
  const ctx = await loadContext(db, businessId);
  const list = [...ctx.couriers.values()].filter((x) => x.state !== 'removed');
  const points = await pointsTodayByCourier(
    db,
    list.map((x) => x.id),
    startOfLocalDay(now),
  );
  return c.json({
    now,
    couriers: list.map((x) => ({ ...toCourierDto(x), pointsToday: points.get(x.id) ?? 0 })),
  });
});

courierRoutes.post('/', async (c) => {
  const { businessId } = c.get('user');
  const body = await readBody(c, courierInput);
  if ('response' in body) return body.response;
  const created = await createCourier(getDb(c.env.DB), businessId, body.data, Date.now());
  await notify(c.env, businessId, { type: 'courier', courierId: created.id });
  return c.json({ id: created.id, invite: created.invite }, 201);
});

courierRoutes.post('/:id/invite', async (c) => {
  const { businessId } = c.get('user');
  const invite = await reissueInvite(getDb(c.env.DB), businessId, c.req.param('id'), Date.now());
  if (!invite) return c.json({ error: 'not_found' }, 404);
  await notify(c.env, businessId, { type: 'courier', courierId: c.req.param('id') });
  return c.json({ invite });
});

courierRoutes.delete('/:id', async (c) => {
  const { businessId } = c.get('user');
  const id = c.req.param('id');
  const released = await removeCourier(getDb(c.env.DB), businessId, id, Date.now());
  if (!released) return c.json({ error: 'not_found' }, 404);
  await notify(c.env, businessId, { type: 'courier', courierId: id });
  for (const orderId of released) await notify(c.env, businessId, { type: 'order', orderId });
  return c.json({ ok: true, released: released.length });
});
