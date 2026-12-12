/* MapLibre style built from the city shapes. Widths given in map units grow with the zoom. */
import { AVENUE, cityShapes } from './city-shapes.js';
import { pointAt, routeLength } from './geo.js';

const collection = (features) => ({ type: 'FeatureCollection', features });
const feature = (type, coordinates, properties = {}) => ({
  type: 'Feature',
  properties,
  geometry: { type, coordinates },
});

export const lineFeature = (view, points, active) =>
  feature('LineString', points.map(view.lngLat), { active });

/** The first `progress` (0..1) of a polyline: the trail already covered. */
export function partial(points, progress) {
  if (progress >= 1) return points;
  const target = Math.max(0, progress) * routeLength(points);
  const done = [points[0]];
  let walked = 0;
  for (let i = 1; i < points.length; i += 1) {
    walked += routeLength([points[i - 1], points[i]]);
    if (walked >= target) break;
    done.push(points[i]);
  }
  done.push(pointAt(points, progress));
  return done;
}

function citySources(shapes, view) {
  const line = (s) => feature('LineString', [s.from, s.to].map(view.lngLat), { width: s.width });
  const ring = (points) => [[...points, points[0]].map(view.lngLat)];
  const rect = (b) =>
    ring([
      [b.x0, b.y0],
      [b.x1, b.y0],
      [b.x1, b.y1],
      [b.x0, b.y1],
    ]);
  const data = {
    blocks: shapes.blocks.map((b) => feature('Polygon', rect(b), { color: b.color })),
    streets: shapes.streets.map(line),
    center: [line({ from: AVENUE[0], to: AVENUE[1], width: 1.5 })],
    river: [feature('Polygon', ring(shapes.river))],
    bridges: shapes.bridges.map(line),
  };
  return Object.fromEntries(
    Object.entries(data).map(([id, features]) => [
      id,
      { type: 'geojson', data: collection(features) },
    ]),
  );
}

/** Line width equal to the feature's `width` map units (plus `extra`) at every zoom. */
function unitWidth(view, extra = 0) {
  const base = view.zoomAt(1);
  const units = ['+', ['get', 'width'], extra];
  return [
    'interpolate',
    ['exponential', 2],
    ['zoom'],
    base - 4,
    ['/', units, 16],
    base + 6,
    ['*', units, 64],
  ];
}

const line = (id, source, paint, layout = {}) => ({
  id,
  type: 'line',
  source,
  paint,
  layout: { 'line-join': 'round', ...layout },
});
const round = { 'line-cap': 'round' };
const when = (active, idle) => ['case', ['get', 'active'], active, idle];

function layers(shapes, view) {
  return [
    { id: 'ground', type: 'background', paint: { 'background-color': shapes.background } },
    { id: 'blocks', type: 'fill', source: 'blocks', paint: { 'fill-color': ['get', 'color'] } },
    line('casing', 'streets', { 'line-color': '#0e1113', 'line-width': unitWidth(view, 4) }),
    line('streets', 'streets', { 'line-color': '#454e55', 'line-width': unitWidth(view) }),
    line('center', 'center', {
      'line-color': '#79838a',
      'line-width': 1.5,
      'line-dasharray': [8, 8],
    }),
    { id: 'river', type: 'fill', source: 'river', paint: { 'fill-color': '#1e4854' } },
    line('banks', 'river', { 'line-color': '#2a5f6e', 'line-width': 2 }),
    line('bridge-casing', 'bridges', {
      'line-color': '#0e1113',
      'line-width': unitWidth(view, 4),
    }),
    line('bridges', 'bridges', { 'line-color': '#454e55', 'line-width': unitWidth(view) }),
    line('halo', 'plan', { 'line-color': '#14171a', 'line-width': 11 }, round),
    line(
      'plan',
      'plan',
      {
        'line-color': when('#c3cbcf', '#79838a'),
        'line-width': 4,
        'line-opacity': when(1, 0.7),
        'line-dasharray': [0.01, 2.8],
      },
      round,
    ),
    line(
      'trail',
      'trail',
      {
        'line-color': '#f2f4f3',
        'line-width': when(6, 4),
        'line-opacity': when(1, 0.55),
      },
      round,
    ),
  ];
}

export function baseStyle(city, view) {
  const shapes = cityShapes(city);
  const empty = { type: 'geojson', data: collection([]) };
  const plan = {
    sources: { plan: empty, trail: empty },
    planLayers: layers(shapes, view).slice(-3),
  };
  if (city.tiles?.url) return tiledStyle(city.tiles, plan);
  return {
    version: 8,
    sources: { ...citySources(shapes, view), plan: empty, trail: empty },
    layers: layers(shapes, view),
  };
}

/** Real-tiles style: the provider draws the streets, Rodek draws plan and trail on top. */
function tiledStyle(tiles, { sources, planLayers }) {
  return {
    version: 8,
    sources: {
      tiles: {
        type: 'raster',
        tiles: [tiles.url],
        tileSize: 256,
        attribution: tiles.attribution,
      },
      ...sources,
    },
    layers: [{ id: 'tiles', type: 'raster', source: 'tiles' }, ...planLayers],
  };
}
