import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import en from '../../public/js/i18n/en.js';
import es from '../../public/js/i18n/es.js';
import ptBR from '../../public/js/i18n/pt-BR.js';
import { partial } from '../../public/js/live-style.js';
import { createQueue } from '../../public/js/queue.js';
import { buildMessage, smtpConfig } from '../../src/services/mail';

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

describe('outgoing e-mail', () => {
  const env = {
    SMTP_HOST: 'smtp.example.com',
    SMTP_PORT: '587',
    SMTP_USER: 'ronda',
    SMTP_PASS: 'secret',
    SMTP_FROM: 'Ronda <no-reply@ronda.test>',
  };
  const config = smtpConfig({ ...env } as never);

  it('is off without host and from, and reads the port when set', () => {
    expect(smtpConfig({} as never)).toBeNull();
    expect(smtpConfig({ SMTP_HOST: 'h', SMTP_FROM: 'a@b.co' } as never)).toMatchObject({
      host: 'h',
      port: 587,
    });
    expect(config).toMatchObject({ host: 'smtp.example.com', port: 587, user: 'ronda' });
  });

  it('builds an RFC 5322 message with the envelope and CRLF endings', () => {
    const message = buildMessage(config!, {
      to: 'ana@example.com',
      subject: 'Redefinição de senha',
      text: 'linha 1\nlinha 2',
    });
    const lines = message.split('\r\n');
    expect(lines[0]).toBe('From: Ronda <no-reply@ronda.test>');
    expect(lines[1]).toBe('To: ana@example.com');
    expect(lines[2]).toContain('Subject: =?utf-8?Q?Redefini');
    expect(lines).toContain('MIME-Version: 1.0');
    expect(message).toContain('Content-Type: text/plain; charset=utf-8');
    expect(message.endsWith('linha 1\r\nlinha 2')).toBe(true);
  });

  it('keeps ASCII subjects untouched', () => {
    const message = buildMessage(config!, {
      to: 'a@example.com',
      subject: 'Reset your Ronda password',
      text: 'link',
    });
    expect(message).toContain('Subject: Reset your Ronda password');
  });
});
