# aideps-demo-saas

A small but realistic TypeScript SaaS backend, used as a **demo target for AI
coding agents** (Claude Code, Cursor, Codex, Devin) operating from
[Aideps](https://aideps.dev) Work Packets.

The repo encodes a tiny but real domain — billing plans, session auth,
Redis-backed rate limiting, and an audit log — with explicit decisions, gates,
and constraints documented in [`AGENTS.md`](./AGENTS.md). It exists to
demonstrate how a structured Work Packet plus a clear `AGENTS.md` lets an
agent execute a non-trivial change correctly on the first try.

## What's modeled

| Module | Responsibility |
|---|---|
| `src/billing/plans.ts` | `FREE` / `PRO` / `ENTERPRISE` plans, monthly price, per-minute API request budget |
| `src/auth/session.ts` | Minimal session resolver + scope check |
| `src/rate-limit/redisRateLimiter.ts` | Redis-backed counter with **fail-open on outage** |
| `src/rate-limit/limits.ts` | Per-plan limit lookup |
| `src/rate-limit/index.ts` | `enforceRateLimit({ session, redis })` entry point |
| `src/audit/log.ts` | Append-only event stream for fail-open warnings, plan changes, etc. |

## Quickstart

```bash
pnpm install
pnpm test
pnpm typecheck
```

## What this repo is for

It is a **demo target**, not a real product. The shape is real (working code,
real types, working tests, deliberate constraints), but the surface is
deliberately small so an agent can read it cover-to-cover in seconds.

A typical demo session looks like:

1. A pretend "engineering team" produces a Slack thread or ticket about a
   change they want — for example, *"Enterprise customers should get 10× the
   rate limit on read-only GET endpoints."*
2. Aideps compiles that thread into a Work Packet — with the goal,
   constraints (cited from `AGENTS.md`), suggested files, and acceptance
   criteria.
3. An AI agent (Claude Code / Cursor / Codex) reads the packet, then this
   repo, then implements the change.
4. The agent opens a PR. Aideps' GitHub App posts a Packet Validation check
   tracking the acceptance criteria.
5. A human reviews and merges. Memory rules harvested from the diff feed
   the next packet.

## Known gap (intentional)

The current `src/rate-limit/limits.ts` returns the same per-minute limit for
every request, regardless of HTTP method. The product spec calls for a 10×
multiplier on read-only `GET` requests for `ENTERPRISE` customers. That gap
is the demo task — see the matching Work Packet in your Aideps workspace.

The implementation must respect every rule in [`AGENTS.md`](./AGENTS.md),
ship tests, and not silently change behavior on `FREE` / `PRO` plans.

## License

MIT.
