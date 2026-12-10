export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  LIVE: DurableObjectNamespace;
  APP_URL: string;
  /** Days a recorded route is kept (default 90). */
  POSITION_RETENTION_DAYS?: string;
  /** SMTP bridge (scripts/mail-relay.mjs). Without it, password-reset e-mail is reported as unavailable. */
  MAIL_RELAY_URL?: string;
  MAIL_RELAY_SECRET?: string;
}

export interface SessionUser {
  userId: string;
  businessId: string;
  name: string;
  email: string;
}

export interface CourierAuth {
  courierId: string;
  businessId: string;
}

export type AppBindings = { Bindings: Env; Variables: { user: SessionUser; courier: CourierAuth } };
