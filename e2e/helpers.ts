import { expect, type Page, type TestInfo } from '@playwright/test';

export const DEMO = { email: 'demo@ronda.test', password: 'demo-ronda-2026' };

/** Collects console errors and any request that leaves the local server. */
export function watch(page: Page, info: TestInfo) {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => {
    // Failed API calls are expected in the validation paths and are asserted on screen.
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource'))
      problems.push(m.text());
  });
  page.on('request', (r) => {
    const url = r.url();
    if (!url.startsWith(info.project.use.baseURL ?? '') && !/^(data|blob):/.test(url))
      problems.push(`external request: ${url}`);
  });
  return () => expect(problems).toEqual([]);
}

export async function signIn(page: Page): Promise<void> {
  await page.goto('/entrar.html');
  await page.locator('#e-mail').fill(DEMO.email);
  await page.locator('#e-senha').fill(DEMO.password);
  await page.getByRole('button', { name: 'Entrar no painel' }).click();
  await page.waitForURL('**/painel*');
}
