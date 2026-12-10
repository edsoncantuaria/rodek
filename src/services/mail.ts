import type { Env } from '../env';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/** Posts the message to the SMTP bridge. Returns false when it is not configured or does not accept it. */
export async function sendMail(env: Env, mail: Mail): Promise<boolean> {
  if (!env.MAIL_RELAY_URL) return false;
  try {
    const res = await fetch(env.MAIL_RELAY_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-ronda-secret': env.MAIL_RELAY_SECRET ?? '',
      },
      body: JSON.stringify(mail),
    });
    return res.ok;
  } catch {
    return false;
  }
}
