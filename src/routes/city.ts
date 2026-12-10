import { Hono } from 'hono';
import { cityDescription } from '../domain/city';
import type { AppBindings } from '../env';

export const cityRoutes = new Hono<AppBindings>();

cityRoutes.get('/', (c) =>
  c.json(cityDescription(), 200, { 'cache-control': 'public, max-age=3600' }),
);
