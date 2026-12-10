import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, describe, expect, it } from 'vitest';
import en from '../../public/js/i18n/en.js';
import es from '../../public/js/i18n/es.js';
import ptBR from '../../public/js/i18n/pt-BR.js';
import { partial } from '../../public/js/live-style.js';
import { createQueue } from '../../public/js/queue.js';
import { createRelay } from '../../scripts/mail-relay.mjs';

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
};
type Point = { id: string };

describe('offline position queue', () => {
  it('keeps what was not confirmed and never repeats what was', async () => {
    const queue = createQueue(memory());
    for (let i = 0; i < 120; i += 1) queue.push({ id: `p${i}` });
    queue.push({ id: 'p0' });
    expect(queue.size()).toBe(120);
    const delivered: string[] = [];
    let calls = 0;
    const flaky = async (batch: Point[]) => {
      calls += 1;
      if (calls === 2) throw new Error('offline');
      delivered.push(...batch.map((p) => p.id));
    };
    expect(await queue.flush(flaky)).toBe(50);
    expect(queue.size()).toBe(70);
    expect(await queue.flush(flaky)).toBe(70);
    expect(new Set(delivered).size).toBe(120);
    expect(delivered).toHaveLength(120);
  });

  it('survives a new instance over the same storage and caps its size', () => {
    const storage = memory();
    const queue = createQueue(storage);
    for (let i = 0; i < 1005; i += 1) queue.push({ id: `p${i}` });
    expect(createQueue(storage).size()).toBe(1000);
  });
});

describe('translations', () => {
  const dictionaries: Record<string, Record<string, string>> = { en, es, 'pt-BR': ptBR };
  const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join();
  const keys = Object.keys(ptBR).sort();

  it.each(Object.entries(dictionaries))(
    '%s has every key with text and the same variables',
    (_lang, dictionary) => {
      expect(Object.keys(dictionary).sort()).toEqual(keys);
      for (const key of keys) {
        expect(dictionary[key]?.trim(), key).toBeTruthy();
        expect(placeholders(dictionary[key] ?? ''), key).toBe(
          placeholders((ptBR as Record<string, string>)[key] ?? ''),
        );
      }
    },
  );

  it('covers every key used by the pages', () => {
    const pages = ['index', 'painel', 'historico', 'equipe', 'app', 'entrar', '404'];
    const used = pages.flatMap((page) =>
      [...readFileSync(`public/${page}.html`, 'utf8').matchAll(/data-i18n="([^"]+)"/g)].map(
        (m) => m[1] ?? '',
      ),
    );
    expect(used.filter((key) => !keys.includes(key))).toEqual([]);
  });
});

describe('map trail', () => {
  it('cuts the route at the covered share', () => {
    const route = [
      [0, 0],
      [10, 0],
      [10, 10],
    ];
    expect(partial(route, 0.25)).toEqual([
      [0, 0],
      [5, 0],
    ]);
    expect(partial(route, 0.75)).toEqual([
      [0, 0],
      [10, 0],
      [10, 5],
    ]);
    expect(partial(route, 1)).toEqual(route);
  });
});

describe('mail relay', () => {
  const sent: unknown[] = [];
  let server: Server;
  const start = async () => {
    server = createRelay({
      secret: 'shared',
      from: 'Ronda <no-reply@example.com>',
      transport: { sendMail: async (m: unknown) => sent.push(m) },
    });
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}/send`;
  };
  afterAll(() => void server.close());

  it('only sends with the shared secret and a complete message', async () => {
    const url = await start();
    const post = (secret: string, body: unknown) =>
      fetch(url, {
        method: 'POST',
        headers: { 'x-ronda-secret': secret },
        body: JSON.stringify(body),
      });
    const mail = { to: 'a@example.com', subject: 's', text: 't' };
    expect((await post('wrong', mail)).status).toBe(401);
    expect((await post('shared', { to: 'a@example.com' })).status).toBe(400);
    expect((await post('shared', mail)).status).toBe(202);
    expect(sent).toHaveLength(1);
    expect(() => createRelay({ secret: '', from: '', transport: {} })).toThrow();
  });
});
