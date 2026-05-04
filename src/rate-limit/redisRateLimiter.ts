/**
 * Redis-backed sliding-window rate limiter (60-second window).
 *
 * IMPORTANT: this module MUST fail open. If Redis is unreachable, the
 * limiter returns `{ allowed: true, failedOpen: true }` and emits an
 * audit warning via `auditWarn('rate_limit.redis_outage', …)`. Customers
 * cannot be blocked because our cache layer is sick — that's a paging
 * incident on the operator's side, not a 429 on the customer's side.
 *
 * Changing this fail-open behavior requires explicit product approval —
 * see AGENTS.md.
 */

import { auditWarn } from '../audit/log';

/**
 * The minimum surface of a Redis client this module needs. Keeps the
 * dependency tiny and easy to fake in tests — see tests/rate-limit.test.ts.
 */
export interface RedisClient {
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<void>;
  ping(): Promise<string>;
}

export interface RateLimitDecision {
  allowed: boolean;
  /** Remaining requests in the current 60-second window. */
  remaining: number;
  /**
   * True iff the limiter could not reach Redis and chose to allow the
   * request as a fallback. Operators alert on this field.
   */
  failedOpen?: boolean;
}

/**
 * Increment the counter for `key` and decide whether `limit` has been
 * exceeded. Sets a 60-second TTL on the first hit per window. On any
 * Redis error, fails open and emits an audit warning.
 */
export async function checkLimit(
  redis: RedisClient,
  key: string,
  limit: number,
): Promise<RateLimitDecision> {
  try {
    const used = await redis.incr(key);
    if (used === 1) {
      // First hit in this window — set the TTL.
      await redis.expire(key, 60);
    }
    if (used > limit) {
      return { allowed: false, remaining: 0 };
    }
    return { allowed: true, remaining: Math.max(0, limit - used) };
  } catch (err) {
    // FAIL OPEN. Do not change this without reading AGENTS.md.
    auditWarn('rate_limit.redis_outage', {
      key,
      limit,
      error: (err as Error).message,
    });
    return { allowed: true, remaining: limit, failedOpen: true };
  }
}
