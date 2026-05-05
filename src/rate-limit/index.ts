/**
 * Rate-limit entry point.
 *
 * Composes the per-plan limit lookup (`getRequestLimit`) with the
 * Redis-backed counter (`checkLimit`) and exposes a single
 * `enforceRateLimit` for HTTP handlers to call once per request.
 *
 * High-risk surface (see AGENTS.md). Preserve fail-open behavior.
 */

import type { Session } from '../auth/session';
import { getRequestLimit } from './limits';
import {
  checkLimit,
  type RedisClient,
  type RateLimitDecision,
} from './redisRateLimiter';

export interface RateLimitInput {
  session: Session;
  redis: RedisClient;
  method?: string;
  // Future: `method?: string`. Once the ENTERPRISE GET multiplier ships,
  // the request method will plumb through to `getRequestLimit` via the
  // LimitContext. See AGENTS.md.
}

/**
 * Decide whether the current request should be allowed under the caller's
 * rate-limit budget. Returns a `RateLimitDecision`; HTTP handlers turn
 * `allowed: false` into a 429.
 */
export async function enforceRateLimit(
  input: RateLimitInput,
): Promise<RateLimitDecision> {
  const limit = getRequestLimit({ plan: input.session.plan, method: input.method });
  const key = rateLimitKey(input.session);
  return checkLimit(input.redis, key, limit);
}

/**
 * Stable key shape: `rate:<orgId>:<userId>`. Per-user, scoped under the
 * org so that a single org's noisy user can't cause us to suspect every
 * other tenant. Don't change this shape without updating dashboards.
 */
function rateLimitKey(session: Session): string {
  return `rate:${session.orgId}:${session.userId}`;
}

export { getRequestLimit, checkLimit };
export type { RateLimitDecision, RedisClient };
