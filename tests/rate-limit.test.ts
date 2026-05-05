import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearAuditBufferForTests,
  getAuditBufferForTests,
} from '../src/audit/log';
import type { Session } from '../src/auth/session';
import { enforceRateLimit } from '../src/rate-limit';
import type { RedisClient } from '../src/rate-limit/redisRateLimiter';
import { PLAN_CONFIGS } from '../src/billing/plans';

/** Hand-rolled fake Redis. Tracks one counter; lets us simulate a hit
 *  count without the overhead of a real client. */
function fakeRedis(initial = 0): RedisClient & { count: number } {
  return {
    count: initial,
    async incr(_key: string) {
      this.count += 1;
      return this.count;
    },
    async expire(_key: string, _seconds: number) {
      // no-op for the fake
    },
    async ping() {
      return 'PONG';
    },
  };
}

/** A Redis client that raises on every operation. Used to verify the
 *  fail-open path emits an audit warning and still allows the request. */
function brokenRedis(): RedisClient {
  return {
    async incr() {
      throw new Error('ECONNREFUSED');
    },
    async expire() {
      // never called when incr throws first
    },
    async ping() {
      throw new Error('ECONNREFUSED');
    },
  };
}

const FREE_SESSION: Session = {
  userId: 'u1',
  orgId: 'org_u1',
  plan: 'FREE',
  scopes: ['api:read', 'api:write'],
};

beforeEach(() => clearAuditBufferForTests());

describe('rate-limit / FREE plan', () => {
  it('allows up to the FREE per-minute budget then blocks the next request', async () => {
    const redis = fakeRedis();
    const limit = PLAN_CONFIGS.FREE.apiRequestsPerMinute;
    for (let i = 1; i <= limit; i++) {
      const r = await enforceRateLimit({ session: FREE_SESSION, redis });
      expect(r.allowed).toBe(true);
      expect(r.remaining).toBe(limit - i);
    }
    const over = await enforceRateLimit({ session: FREE_SESSION, redis });
    expect(over.allowed).toBe(false);
    expect(over.remaining).toBe(0);
  });
});

describe('rate-limit / PRO plan', () => {
  it('allows up to the PRO per-minute budget then blocks the next request', async () => {
    const redis = fakeRedis();
    const session: Session = { ...FREE_SESSION, plan: 'PRO' };
    const limit = PLAN_CONFIGS.PRO.apiRequestsPerMinute;
    // We don't loop 300 times in this assertion to keep the test fast;
    // instead seed the counter to limit-1 and verify the boundary.
    redis.count = limit - 1;
    const onLimit = await enforceRateLimit({ session, redis });
    expect(onLimit.allowed).toBe(true);
    expect(onLimit.remaining).toBe(0);
    const over = await enforceRateLimit({ session, redis });
    expect(over.allowed).toBe(false);
  });

  it('does not apply the GET multiplier to PRO requests', async () => {
    const redis = fakeRedis();
    const session: Session = { ...FREE_SESSION, plan: 'PRO' };
    const limit = PLAN_CONFIGS.PRO.apiRequestsPerMinute;
    redis.count = limit - 1;
    const onLimit = await enforceRateLimit({ session, redis, method: 'GET' });
    expect(onLimit.allowed).toBe(true);
    expect(onLimit.remaining).toBe(0);
    const over = await enforceRateLimit({ session, redis, method: 'GET' });
    expect(over.allowed).toBe(false);
  });
});

describe('rate-limit / ENTERPRISE plan', () => {
  it('allows up to the ENTERPRISE per-minute budget then blocks the next request', async () => {
    const redis = fakeRedis();
    const session: Session = {
      ...FREE_SESSION,
      plan: 'ENTERPRISE',
      scopes: ['api:read', 'api:write', 'admin:billing'],
    };
    const limit = PLAN_CONFIGS.ENTERPRISE.apiRequestsPerMinute;
    redis.count = limit - 1;
    const onLimit = await enforceRateLimit({ session, redis });
    expect(onLimit.allowed).toBe(true);
    expect(onLimit.remaining).toBe(0);
    const over = await enforceRateLimit({ session, redis });
    expect(over.allowed).toBe(false);
  });

  it('applies a 10x multiplier to ENTERPRISE read-only GET requests', async () => {
    const redis = fakeRedis();
    const session: Session = {
      ...FREE_SESSION,
      plan: 'ENTERPRISE',
      scopes: ['api:read', 'api:write', 'admin:billing'],
    };
    const limit = PLAN_CONFIGS.ENTERPRISE.apiRequestsPerMinute * 10;
    redis.count = limit - 1;
    const onLimit = await enforceRateLimit({ session, redis, method: 'GET' });
    expect(onLimit.allowed).toBe(true);
    expect(onLimit.remaining).toBe(0);
    const over = await enforceRateLimit({ session, redis, method: 'GET' });
    expect(over.allowed).toBe(false);
  });

  it('does not apply the GET multiplier to ENTERPRISE write requests', async () => {
    const redis = fakeRedis();
    const session: Session = {
      ...FREE_SESSION,
      plan: 'ENTERPRISE',
      scopes: ['api:read', 'api:write', 'admin:billing'],
    };
    const limit = PLAN_CONFIGS.ENTERPRISE.apiRequestsPerMinute;
    redis.count = limit - 1;
    const onLimit = await enforceRateLimit({ session, redis, method: 'POST' });
    expect(onLimit.allowed).toBe(true);
    expect(onLimit.remaining).toBe(0);
    const over = await enforceRateLimit({ session, redis, method: 'POST' });
    expect(over.allowed).toBe(false);
  });
});

describe('rate-limit / Redis outage (fail open)', () => {
  it('allows the request and emits an audit warning when Redis is down', async () => {
    const redis = brokenRedis();
    const r = await enforceRateLimit({ session: FREE_SESSION, redis });
    expect(r.allowed).toBe(true);
    expect(r.failedOpen).toBe(true);

    const audits = getAuditBufferForTests();
    const outage = audits.find((a) => a.event === 'rate_limit.redis_outage');
    expect(outage).toBeDefined();
    expect(outage?.level).toBe('warn');
    expect(outage?.meta.error).toBe('ECONNREFUSED');
  });

  it('does not double-block when Redis recovers (each call is independent)', async () => {
    const broken = brokenRedis();
    const ok = fakeRedis();
    const a = await enforceRateLimit({ session: FREE_SESSION, redis: broken });
    expect(a.allowed).toBe(true);
    expect(a.failedOpen).toBe(true);

    const b = await enforceRateLimit({ session: FREE_SESSION, redis: ok });
    expect(b.allowed).toBe(true);
    expect(b.failedOpen).toBeUndefined();
  });
});
