/* HTTP to SMTP bridge. The Worker posts {to, subject, text} with a shared secret; this sends it. */
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import nodemailer from 'nodemailer';

const MAX_BYTES = 16 * 1024;
const digest = (value) => createHash('sha256').update(value).digest();
const isText = (value) => typeof value === 'string' && value.length > 0 && value.length < 4000;

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error('too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

/** `transport` needs only sendMail(message), so tests can pass a stub. */
export function createRelay({ transport, secret, from }) {
  if (!secret) throw new Error('MAIL_RELAY_SECRET is required');
  return createServer(async (request, response) => {
    const reply = (status) => response.writeHead(status).end();
    if (request.method !== 'POST' || request.url !== '/send') return reply(404);
    const given = String(request.headers['x-ronda-secret'] ?? '');
    if (!timingSafeEqual(digest(given), digest(secret))) return reply(401);
    let mail;
    try {
      mail = await readJson(request);
    } catch {
      return reply(400);
    }
    if (![mail?.to, mail?.subject, mail?.text].every(isText)) return reply(400);
    try {
      await transport.sendMail({ from, to: mail.to, subject: mail.subject, text: mail.text });
      return reply(202);
    } catch (error) {
      console.error('smtp send failed:', error.message);
      return reply(502);
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const env = process.env;
  const port = Number(env.MAIL_RELAY_PORT ?? 8791);
  const transport = nodemailer.createTransport({
    host: env.MAIL_HOST,
    port: Number(env.MAIL_PORT ?? 587),
    secure: Number(env.MAIL_PORT) === 465,
    auth: env.MAIL_USER ? { user: env.MAIL_USER, pass: env.MAIL_PASS } : undefined,
  });
  createRelay({ transport, secret: env.MAIL_RELAY_SECRET, from: env.MAIL_FROM }).listen(
    port,
    '127.0.0.1',
    () => process.stdout.write(`mail relay on http://127.0.0.1:${port}/send\n`),
  );
}
