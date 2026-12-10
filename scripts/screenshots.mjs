/* Writes capturas/<screen>-<width>.png for every screen at the four widths. Starts its own server. */
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { BASE_URL, prepare, startServer } from './server.mjs';

const SIZES = { 390: 844, 768: 1024, 1366: 768, 1440: 900 };
const DEMO = { email: 'demo@ronda.test', password: 'demo-ronda-2026' };
const INVITE = 'ROTA2026';

const PUBLIC_PAGES = [
  ['landing', '/'],
  ['entrar', '/entrar.html'],
  ['nao-encontrada', '/nada.html'],
  ['app-consentimento', '/app.html'],
];
const DISPATCH_PAGES = [
  ['painel', '/painel.html'],
  ['historico', '/historico.html'],
  ['equipe', '/equipe.html'],
];

const settle = (page) => page.waitForTimeout(900);

async function shoot(page, name, width, problems) {
  await settle(page);
  await page.screenshot({ path: `capturas/${name}-${width}.png` });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 0) problems.push(`${name}-${width}: horizontal overflow of ${overflow}px`);
}

async function run() {
  mkdirSync('capturas', { recursive: true });
  prepare();
  const browser = await chromium.launch();
  const stop = await startServer();
  const problems = [];
  try {
    for (const [width, height] of Object.entries(SIZES)) {
      const context = await browser.newContext({
        viewport: { width: Number(width), height },
        locale: 'pt-BR',
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      page.on('pageerror', (e) => problems.push(`${page.url()} ${width}: ${e.message}`));
      page.on('console', (m) => {
        // The courier app polls and the 404 page is requested on purpose.
        if (m.type() === 'error' && !page.url().includes('nada'))
          problems.push(`${page.url()} ${width}: ${m.text()}`);
      });
      page.on('request', (r) => {
        if (!r.url().startsWith(BASE_URL) && !/^(data|blob):/.test(r.url()))
          problems.push(`external request: ${r.url()}`);
      });
      for (const [name, path] of PUBLIC_PAGES) {
        await page.goto(BASE_URL + path);
        await shoot(page, name, width, problems);
      }
      await page.request.post(`${BASE_URL}/api/auth/login`, { data: DEMO });
      for (const [name, path] of DISPATCH_PAGES) {
        await page.goto(BASE_URL + path);
        await shoot(page, name, width, problems);
      }
      await context.close();
    }
    await courierShots(browser, problems);
  } finally {
    await browser.close();
    stop();
  }
  if (problems.length) {
    process.stderr.write(`${problems.join('\n')}\n`);
    process.exitCode = 1;
  }
}

/** The courier app, enrolled with the demo invite and carrying an assigned order. */
async function courierShots(browser, problems) {
  const dispatcher = await browser.newContext();
  await dispatcher.request.post(`${BASE_URL}/api/auth/login`, { data: DEMO });
  const courier = await browser.newContext({ locale: 'pt-BR', reducedMotion: 'reduce' });
  const page = await courier.newPage();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE_URL}/app.html`);
  await page.fill('#invite', INVITE);
  await page.check('#consent');
  await page.click('#start');
  await page.waitForSelector('#refresh');
  const queue = await (await dispatcher.request.get(`${BASE_URL}/api/orders`)).json();
  const order = queue.orders.find((o) => o.label === 'R-2044');
  const rui = queue.couriers.find((c) => c.name === 'Rui Camargo');
  await dispatcher.request.post(`${BASE_URL}/api/orders/${order.id}/assign`, {
    data: { courierId: rui.id, expectedCourierId: null },
  });
  await page.click('#refresh');
  const states = [
    ['app-coleta', '#picked'],
    ['app-rota', '#arrived'],
    ['app-chegada', null],
  ];
  for (const [name, next] of states) {
    await page.waitForSelector(next ?? '#cod');
    for (const [width, height] of Object.entries(SIZES)) {
      await page.setViewportSize({ width: Number(width), height });
      await shoot(page, name, width, problems);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    if (next) await page.click(next);
  }
  await dispatcher.close();
  await courier.close();
}

await run();
