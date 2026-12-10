import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { call, createTestApp, ORIGIN, signUp, type TestApp } from '../helpers/app';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp({ MAIL_RELAY_URL: 'http://relay.test/send', MAIL_RELAY_SECRET: 's' });
});
afterAll(() => t.dispose());

const login = (email: string, password: string, ip = '10.9.0.1') =>
  call(t, 'POST', '/api/auth/login', { body: { email, password }, ip });

describe('registration and sessions', () => {
  it('creates a business with an HttpOnly session and blocks a repeated e-mail', async () => {
    const body = { business: 'Rota', name: 'Dora', email: 'dora@example.com' };
    const first = await call(t, 'POST', '/api/auth/register', {
      body: { ...body, password: 'a-good-password' },
    });
    expect(first.status).toBe(201);
    expect(first.headers.get('set-cookie')).toContain('HttpOnly');
    const again = await call(t, 'POST', '/api/auth/register', {
      body: { ...body, password: 'another-password' },
    });
    expect(again.status).toBe(409);
  });

  it('validates the fields on the server', async () => {
    const res = await call(t, 'POST', '/api/auth/register', {
      body: { business: 'R', name: '', email: 'nope', password: 'short' },
    });
    expect(res.status).toBe(400);
    const { details } = res.json as unknown as { details: { field: string }[] };
    expect(details.map((d) => d.field)).toEqual(['business', 'name', 'email', 'password']);
  });

  it('requires a session on dispatcher routes and ends it on logout', async () => {
    expect((await call(t, 'GET', '/api/orders')).status).toBe(401);
    const account = await signUp(t);
    await call(t, 'POST', '/api/auth/logout', { cookie: account.cookie });
    expect((await call(t, 'GET', '/api/orders', { cookie: account.cookie })).status).toBe(401);
  });

  it('refuses a mutation sent from another origin', async () => {
    const res = await call(t, 'POST', '/api/auth/login', {
      body: { email: 'a@b.co', password: 'x' },
      headers: { origin: 'https://evil.example' },
    });
    expect(res.status).toBe(403);
  });

  it('blocks the sixth wrong password, even with the right one afterwards', async () => {
    const account = await signUp(t);
    for (let i = 0; i < 5; i += 1)
      expect((await login(account.email, 'wrong', '10.9.9.9')).status).toBe(401);
    expect((await login(account.email, 'a-good-password', '10.9.9.9')).status).toBe(429);
    expect((await login(account.email, 'a-good-password', '10.9.9.10')).status).toBe(200);
  });
});

describe('password recovery', () => {
  it('mails a single-use link that replaces the password and drops old sessions', async () => {
    const sent: { to: string; text: string }[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      sent.push(JSON.parse(init.body));
      return new Response(null, { status: 202 });
    });
    const account = await signUp(t);
    const forgot = await call(t, 'POST', '/api/auth/forgot', {
      body: { email: account.email },
      ip: '10.8.0.1',
    });
    vi.unstubAllGlobals();
    expect(forgot.status).toBe(200);
    expect(sent[0]?.to).toBe(account.email);
    const token = sent[0]?.text.split(`${ORIGIN}/entrar.html?reset=`)[1]?.trim() ?? '';

    const reset = () =>
      call(t, 'POST', '/api/auth/reset', { body: { token, password: 'brand-new-password' } });
    expect((await reset()).status).toBe(200);
    expect((await reset()).status).toBe(400);
    expect((await call(t, 'GET', '/api/orders', { cookie: account.cookie })).status).toBe(401);
    expect((await login(account.email, 'brand-new-password', '10.8.0.2')).status).toBe(200);
    expect((await login(account.email, 'a-good-password', '10.8.0.3')).status).toBe(401);
  });

  it('says the e-mail is unavailable when the relay fails', async () => {
    const account = await signUp(t);
    vi.stubGlobal('fetch', async () => new Response(null, { status: 502 }));
    const res = await call(t, 'POST', '/api/auth/forgot', {
      body: { email: account.email },
      ip: '10.8.1.1',
    });
    vi.unstubAllGlobals();
    expect(res.status).toBe(503);
  });
});
