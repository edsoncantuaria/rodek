import { expect, test } from '@playwright/test';
import { RELAY_PORT } from '../playwright.config';
import { createSmtpDouble, type ReceivedMail } from '../test/helpers/smtp-double';
import { watch } from './helpers';

test('recovers the password by e-mail, exports the data and deletes the account', async ({
  page,
}, info) => {
  const clean = watch(page, info);
  const double = createSmtpDouble('normal');
  await double.listen(RELAY_PORT);
  const inbox: ReceivedMail[] = double.messages;
  const email = 'lia@example.com';
  const registered = await page.request.post('/api/auth/register', {
    data: { business: 'Floricultura Lia', name: 'Lia', email, password: 'primeira-senha-1' },
  });
  expect(registered.status()).toBe(201);
  await page.context().clearCookies();

  await page.goto('/entrar.html#recuperar');
  await page.locator('#r-mail').fill(email);
  await page.locator('#p-recuperar button[type=submit]').click();
  await expect
    .poll(() => inbox.length, { timeout: 20_000 })
    .toBe(1, 'the Worker should deliver the reset message over SMTP');
  expect(inbox[0]?.to).toBe(email);
  const link = inbox[0]?.data.match(/http\S+reset=\w+/)?.[0] ?? '';
  await double.close();
  await page.goto(link);
  await page.locator('#n-senha').fill('segunda-senha-2');
  await page.locator('#p-nova button[type=submit]').click();

  await expect(async () => {
    await page.goto('/entrar.html');
    await page.locator('#e-mail').fill(email);
    await page.locator('#e-senha').fill('segunda-senha-2');
    await page.locator('#p-entrar button[type=submit]').click();
    await page.waitForURL('**/painel*', { timeout: 4000 });
  }).toPass();

  await page.getByRole('button', { name: 'Mais opções da fila' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Exportar meus dados' }).click();
  expect((await download).suggestedFilename()).toBe('ronda-export.json');

  await page.getByRole('button', { name: 'Mais opções da fila' }).click();
  await page.getByRole('menuitem', { name: 'Apagar conta' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.locator('#del-password').fill('errada');
  await dialog.getByRole('button', { name: 'Apagar tudo' }).click();
  await expect(dialog).toContainText('Senha incorreta');
  await dialog.locator('#del-password').fill('segunda-senha-2');
  await dialog.getByRole('button', { name: 'Apagar tudo' }).click();
  await page.waitForURL((url) => url.pathname === '/');

  const login = await page.request.post('/api/auth/login', {
    data: { email, password: 'segunda-senha-2' },
  });
  expect(login.status()).toBe(401);
  clean();
});
