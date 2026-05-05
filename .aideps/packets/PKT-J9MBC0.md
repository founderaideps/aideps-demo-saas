# PKT-J9MBC0 — Per-User API Keys with Revocation and Audit Logging

> Ship per-user API key generation, self-serve and admin revocation, and auditable key lifecycle logging gated to the Enterprise tier.

**Risk:** HIGH   **Suggested agent:** CLAUDE_CODE

## Why it matters

InitechCorp ($180k ARR LOI signed) cannot pass procurement without per-user keys and audit logging; their compliance auditor flagged shared master keys as a SOC2 finding.

## Constraints

- Don't hard-code key prefixes — use configurable prefix scheme to avoid migration pain _(from memory, PKT-203 postmortem)_
- Audit-log writes must not block the request path — use async durable outbox pattern _(from memory, workspace policy)_
- Token resolution must be stateless on the read path — cache for 60s with rev-id invalidation to protect p95 _(from memory)_
- KMS region pinning to us-east for InitechCorp's workspace
- Feature gated behind existing tier=ENTERPRISE billing flag (follow PKT-FGXLVG SSO pattern)
- Existing master keys must keep working until workspace explicitly migrates — no hard cutover
- CSV export gated to admin-only role, consistent with existing SOC2 evidence-export endpoints
- Don't touch billing logic beyond reading the existing tier flag

## Decisions

- Per-user keys stored hashed with argon2id, same as current master-key model — Consistent with existing security posture in packages/auth/api-keys.ts
- Extend existing audit_log table with new event types (key_created, key_used, key_revoked) — Table already supports hash-chaining; avoids new schema
- CSV export covers last 90 days of key audit events — Matches InitechCorp security team's explicit request
- Revocation model: user self-revoke + org admin force-revoke — Covers both user autonomy and admin security control

## Acceptance criteria

- [ ] Any team member can create their own API key from /settings/api-keys
- [ ] Each key is cryptographically bound to the creating user's identity
- [ ] User can revoke their own key; org admin can force-revoke any user's key
- [ ] Existing master keys continue to authenticate requests for non-migrated workspaces
- [ ] Audit log captures key_created, key_used (with route), and key_revoked events
- [ ] Audit log writes are async via durable outbox and do not block the request path
- [ ] Org admins can export audit log as CSV for the last 90 days
- [ ] Feature is only accessible to workspaces with tier=ENTERPRISE
- [ ] p95 latency of authenticated requests does not regress more than 5ms vs current master-key path
- [ ] All new code paths have unit and integration tests passing

## Suggested files

- `packages/auth/api-keys.ts`
- `packages/auth/src/per-user-keys.ts`
- `packages/api/middleware/auth.ts`
- `packages/api/src/routes/settings/api-keys.ts`
- `packages/api/src/routes/admin/audit-export.ts`
- `packages/db/migrations/add-per-user-api-keys.ts`
- `packages/audit/src/events.ts`

---

_When you finish, run:_
```bash
npx aideps run complete <run-id> --pr <pr-url>
```

_Or, if your agent uses MCP, call `aideps_complete_run`._
