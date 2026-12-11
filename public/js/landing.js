/* Landing: the route draws itself on the poster, a replay ruler you can drag, reveals on scroll. */
import { loadCity, mapAria } from './city.js';
import { bbox, pointAt } from './geo.js';
import { LANGS, lang, setLang, t } from './i18n.js';
import { createMap, pinIcon } from './map.js';
import { boot, icon, langSwitch } from './ui.js';

const $ = (s) => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const HERO_END = 0.8;
const HERO_MS = 4200;
const DEMO_START = 14 * 60 + 2;
const DEMO_END = 14 * 60 + 26;
document.documentElement.classList.add('js');

const gridRoute = (city, nodes) => nodes.map(([ix, iy]) => [city.grid.x[ix], city.grid.y[iy]]);

function legend(city) {
  const items = [
    [pinIcon('courier', t('legend.courierLetter')), t('legend.courier')],
    [pinIcon('store'), t('legend.pickup')],
    [pinIcon('dest'), t('legend.dropoff')],
  ];
  const source = city?.tiles?.url ? city.tiles.attribution : t('legend.city');
  $('#legenda').innerHTML =
    items.map(([svg, label]) => `<li>${svg}${label}</li>`).join('') +
    `<li class="micro cartaz__fonte">${source}</li>`;
}

function hero(city) {
  const map = createMap($('#mapa-hero'), city, mapAria(city));
  const route = gridRoute(city, [
    [1, 1],
    [1, 3],
    [5, 3],
    [5, 2],
    [8, 2],
  ]);
  const dest = route[route.length - 1];
  map.route('h', route, { active: true, progress: reduce ? HERO_END : 0 });
  map.pin('l', 'store', { x: route[0][0], y: route[0][1] });
  map.pin('d', 'dest', { x: dest[0], y: dest[1], scale: 1.15 });
  const start = pointAt(route, reduce ? HERO_END : 0);
  map.pin('c', 'courier', {
    x: start[0],
    y: start[1],
    letter: t('legend.courierLetter'),
    scale: 1.2,
  });
  const frame = () => {
    const title = $('.cartaz__titulo').getBoundingClientRect();
    const mobile = innerWidth < 760;
    map.camera(
      mobile ? bbox([route[1], route[2]], 80) : bbox(route, 70),
      { e: 10, d: 10, t: mobile ? 70 : 96, b: Math.max(innerHeight - title.top + 24, 200) },
      1.4,
      mobile ? 0.7 : 1,
    );
  };
  frame();
  addEventListener('resize', frame);
  if (reduce) return;
  let t0 = null;
  const step = (now) => {
    t0 ??= now;
    const f = Math.min(1, (now - t0) / HERO_MS);
    const p = (1 - (1 - f) ** 3) * HERO_END;
    const [x, y] = pointAt(route, p);
    map.trail('h', p);
    map.move('c', x, y);
    document.documentElement.dataset.heroDrawn = String(f >= 1);
    if (f < 1) requestAnimationFrame(step);
  };
  map.follow(true);
  setTimeout(() => requestAnimationFrame(step), 500);
}

function replay(city) {
  const map = createMap($('#mapa-replay'), city, mapAria(city));
  const route = gridRoute(city, [
    [1, 1],
    [1, 3],
    [5, 3],
  ]);
  map.route('r', route, { active: true, progress: 0.5 });
  map.pin('l', 'store', { x: route[0][0], y: route[0][1] });
  map.pin('d', 'dest', { x: route[2][0], y: route[2][1], scale: 1.1 });
  map.pin('c', 'courier', { x: 0, y: 0, letter: t('legend.courierLetter'), scale: 1.2 });
  map.follow(true);
  const frame = () => map.camera(bbox(route, 80), { e: 10, d: 10, t: 10, b: 10 }, 1.3, 0.6);
  frame();
  addEventListener('resize', frame);
  const events = [
    [0, t('land.ev1')],
    [0.289, t('land.ev2')],
    [0.644, t('land.ev3')],
    [0.822, t('land.ev4')],
    [1, t('land.ev5')],
  ];
  const minutes = (p) => DEMO_START + p * (DEMO_END - DEMO_START);
  const at = (m) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m) % 60).padStart(2, '0')}`;
  const list = $('#eventos');
  list.innerHTML = events
    .map(
      ([p, text], i) =>
        `<li data-i="${i}"><time class="num">${at(minutes(p))}</time><span>${text}</span></li>`,
    )
    .join('');
  const range = $('#r-range');
  const play = $('#r-play');
  $('#r-marcas').innerHTML = events.map(([p]) => `<span style="left:${p * 100}%"></span>`).join('');
  let playing = false;
  let raf = 0;
  let last = 0;
  let p = 0.5;
  const apply = () => {
    const [x, y] = pointAt(route, p);
    map.move('c', x, y);
    map.trail('r', p);
    range.value = Math.round(p * 1000);
    $('#r-feito').style.width = `calc((100% - 22px) * ${p})`;
    $('#r-tempo').textContent = at(minutes(p));
    const current = events.reduce((acc, [at0], i) => (p >= at0 - 0.0001 ? i : acc), 0);
    list.querySelectorAll('li').forEach((li, i) => {
      li.className = i < current ? 'passou' : i === current ? 'atual' : '';
      if (i === current) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });
    play.innerHTML = icon(playing ? 'pausa' : 'play');
    play.setAttribute('aria-label', playing ? t('replay.pause') : t('replay.play'));
  };
  const stop = () => {
    playing = false;
    cancelAnimationFrame(raf);
  };
  range.addEventListener('input', () => (stop(), (p = range.value / 1000), apply()));
  play.addEventListener('click', () => {
    if (playing) return (stop(), apply());
    if (p >= 0.999) p = 0;
    playing = true;
    last = 0;
    const tick = (now) => {
      if (!playing) return;
      last ||= now;
      p = Math.min(1, p + (now - last) / (reduce ? 1500 : 7000));
      last = now;
      apply();
      if (p >= 1) return (stop(), apply());
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
  apply();
}

function reveal() {
  const items = document.querySelectorAll('.revela');
  if (reduce || !('IntersectionObserver' in window))
    return items.forEach((i) => i.classList.add('on'));
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('on');
        io.unobserve(e.target);
      }
    },
    { threshold: 0.2 },
  );
  items.forEach((i) => io.observe(i));
}

async function start() {
  boot();
  const city = await loadCity();
  legend(city);
  hero(city);
  replay(city);
  reveal();
  ['pino', 'olho', 'cadeado', 'relogio'].forEach((n, i) => ($(`#i${i + 1}`).innerHTML = icon(n)));
  langSwitch($('#idioma'), setLang, lang, LANGS);
}

document.addEventListener('DOMContentLoaded', start);
