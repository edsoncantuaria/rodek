/* The demo city comes from the server: the map is drawn from it, never from constants of the client. */
import { get } from './api.js';
import { project } from './geo.js';

let cached = null;

export async function loadCity() {
  cached ??= await get('/api/city', { redirect: false });
  return {
    ...cached,
    xy: (point) => project(cached, point),
    regionName: (id) => cached.regions.find((r) => r.id === id)?.name ?? id,
  };
}
