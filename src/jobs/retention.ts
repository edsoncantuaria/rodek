import { lt } from 'drizzle-orm';
import type { AppDb } from '../db/client';
import { passwordResets, positions, rateLimits, sessions } from '../db/schema';
import { DAY } from '../lib/time';

export const DEFAULT_RETENTION_DAYS = 90;

/** Days a recorded route is kept; anything that is not a positive whole number means the default. */
export function retentionDays(value: string | undefined): number {
  const days = Number(value);
  return Number.isInteger(days) && days > 0 ? days : DEFAULT_RETENTION_DAYS;
}

/** Daily clean-up: old routes, expired sessions and reset links, stale rate-limit counters. */
export async function purge(db: AppDb, days: number, now: number): Promise<void> {
  await db.batch([
    db.delete(positions).where(lt(positions.at, now - days * DAY)),
    db.delete(sessions).where(lt(sessions.expiresAt, now)),
    db.delete(passwordResets).where(lt(passwordResets.expiresAt, now)),
    db.delete(rateLimits).where(lt(rateLimits.windowStart, now - DAY)),
  ]);
}
