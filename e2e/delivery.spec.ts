import { expect, test } from '@playwright/test';
import { watch } from './helpers';

test('register, dispatch, deliver with the code and keep the receipt', async ({
  page,
  browser,
}, info) => {
  const clean = watch(page, info);
  await page.goto('/entrar.html#criar');
  await page.locator('#c-nome').fill('Padaria da Esquina Entregas');
  await page.locator('#c-pessoa').fill('Dora Prado');
  await page.locator('#c-mail').fill('dora@example.com');
  await page.locator('#c-senha').fill('uma-senha-boa-1');
  await page.locator('[name=accept]').check();
  await page.locator('#p-criar button[type=submit]').click();
  await page.waitForURL('**/painel*');
  await expect(page.locator('#lista')).toContainText('Nenhum');

  await page.getByRole('link', { name: 'Equipe' }).click();
  await page.getByRole('button', { name: 'Convidar' }).click();
  await page.locator('#c-name').fill('Maria Aparecida de Albuquerque Nascimento');
  await page.locator('#c-phone').fill('(21) 97777-6666');
  await page.getByRole('button', { name: 'Gerar convite' }).click();
  const invite = (await page.locator('.modal .convite code').innerText()).trim();
  await page.getByRole('button', { name: 'Concluir' }).click();

  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'pt-BR',
    hasTouch: true,
  });
  const app = await phone.newPage();
  const cleanApp = watch(app, info);
  await app.goto('/app.html');
  await expect(app.locator('#start')).toBeDisabled();
  await app.locator('#invite').fill(invite);
  await app.locator('#consent').check();
  await app.locator('#start').click();
  await expect(app.locator('#refresh')).toBeVisible();

  await page.getByRole('link', { name: 'Ao vivo' }).click();
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(page.locator('#f-customer')).toHaveAttribute('aria-invalid', 'true');
  await page.locator('#f-customer').fill('Helena Moura');
  await page.locator('#f-customerPhone').fill('(21) 98888-7777');
  await page.locator('#f-address').fill('R. das Acácias, 120');
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  const code = (await page.locator('.modal .convite code').innerText()).trim();
  await page.getByRole('button', { name: 'Concluir' }).click();

  await page.getByRole('button', { name: 'Atribuir entregador' }).click();
  await page
    .locator('.modal')
    .getByRole('button', { name: /^Atribuir/ })
    .click();
  await expect(page.locator('#inspetor')).toContainText('Coletando');

  await app.locator('#refresh').click();
  await app.locator('#picked').click();
  // The board hears about the pickup over the WebSocket, without a reload.
  await expect(page.locator('#inspetor')).toContainText('A caminho');
  await app.locator('#arrived').click();

  const wrong = code === '0000' ? '1111' : '0000';
  for (const digit of wrong) await app.locator(`[data-t="${digit}"]`).click();
  await hold(app.locator('#hold'));
  await expect(app.locator('#msg-cod')).toContainText('2');
  for (const digit of code) await app.locator(`[data-t="${digit}"]`).click();
  await app.locator('#received').fill('Porteiro');
  await hold(app.locator('#hold'));
  await expect(app.locator('#next')).toBeVisible();

  await expect(page.locator('#inspetor')).toContainText('Entregue');
  await page.getByRole('link', { name: 'Histórico' }).click();
  await expect(page.locator('#inspetor')).toContainText('Porteiro');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar CSV' }).click();
  expect((await download).suggestedFilename()).toBe('ronda-history.csv');

  await phone.close();
  clean();
  cleanApp();
});

/** Presses long enough for the one-second confirmation. */
async function hold(button: import('@playwright/test').Locator) {
  await button.dispatchEvent('pointerdown');
  await button.page().waitForTimeout(1200);
}
