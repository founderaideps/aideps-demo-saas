# Repo rules for AI coding agents

Read this file first before any change. Treat it as a binding contract — if a
task asks you to violate one of these rules, surface it in the PR description
and ask for explicit human approval rather than silently doing it.

## High-risk surfaces

The following surfaces are **HIGH RISK**. Any change here requires extra
review, a `risk:high` label on the PR, and tests that cover both the happy
path and at least one failure mode:

- `src/billing/**` — pricing, plan boundaries, plan-config tables
- `src/auth/**` — session resolution, scope checks, token shape
- `src/rate-limit/**` — limit calculation, Redis fallback, key shape

## Hard rules

1. **Preserve fail-open Redis behavior.** If Redis is unreachable, the rate
   limiter MUST allow the request and emit an audit warning via
   `auditWarn('rate_limit.redis_outage', …)`. Do not change this to fail
   closed — paying customers must not be blocked because our cache layer is
   sick. The audit warning is the alerting signal; downstream pipelines
   page on it.

2. **Do not weaken auth/session checks.** Don't remove or relax scope
   checks. Don't accept a session that wasn't produced by `resolveSession`.
   Don't change the token shape unless the task explicitly asks for it.

3. **Every behavior change in billing / auth / rate-limit needs tests.**
   No exceptions. Tests live in `tests/` and use `vitest`. Add tests in the
   same PR; don't promise to "follow up."

4. **Keep changes scoped.** If the task is "add a multiplier for ENTERPRISE
   GET requests," don't refactor the billing module while you're there.
   Open a separate PR for refactors. A scoped PR is reviewable; a
   refactor-in-disguise PR is not.

5. **Any billing / auth / rate-limit change is high risk.** Add the
   `risk:high` label or note it in the PR body so a human reviews it.

6. **Do not change auth / session behavior unless the task explicitly asks
   for it.** Even a "small cleanup" to `src/auth/session.ts` counts as an
   auth change. If in doubt, leave it alone.

## Style

- TypeScript strict mode. No `any` unless justified in a comment on the
  same line.
- Pure functions where possible. Pass dependencies (Redis client, audit
  sink) in as arguments — don't import singletons.
- Keep modules small. One responsibility per file.
- Public functions get a JSDoc explaining the contract, not just the types.

## Testing

- `pnpm test` runs the full vitest suite.
- Test files live next to the module under `tests/<module>.test.ts`.
- New tests must cover **both** the happy path and at least one failure mode.
  For rate-limit changes that means: limit hit, limit not hit, Redis down.
- Don't mock things that don't need mocking. The Redis client interface in
  `redisRateLimiter.ts` is small enough to fake by hand.

## What to do if a task seems to violate one of these rules

Stop. In the PR body, write a section called **Rule conflict**, name the rule
you'd be violating, explain why the task seems to require it, and propose
the smallest possible change that satisfies the task without violating the
rule. Wait for a human to confirm before merging.
