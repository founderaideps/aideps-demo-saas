/**
 * Session model for the demo SaaS.
 *
 * The shape and the validation entry point are HIGH RISK — see AGENTS.md.
 * Do not weaken `resolveSession` (e.g. by accepting a constructed Session
 * from a request header) and do not relax `requireScope`.
 */

import type { Plan } from '../billing/plans';

export interface Session {
  userId: string;
  orgId: string;
  plan: Plan;
  /** Granted API scopes, e.g. `api:read`, `api:write`, `admin:billing`. */
  scopes: readonly string[];
}

/**
 * Demo token format: `<plan>_<userId>` where `<plan>` is one of
 * `free` / `pro` / `enterprise`. A real implementation would validate a
 * signed token and look up the user/org in the database.
 *
 * Returns null on missing or malformed tokens. NEVER throws — auth failure
 * is a normal control-flow signal in this codebase, not an exception.
 */
export async function resolveSession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;

  const match = /^(free|pro|enterprise)_([a-z0-9_-]+)$/i.exec(token);
  if (!match) return null;

  const [, planRaw, userId] = match;
  const plan = planRaw!.toUpperCase() as Plan;

  return {
    userId: userId!,
    orgId: `org_${userId}`,
    plan,
    scopes: defaultScopesFor(plan),
  };
}

function defaultScopesFor(plan: Plan): readonly string[] {
  // Demo policy: every authenticated user gets api:read + api:write.
  // ENTERPRISE additionally gets admin:billing for org admins; in a real
  // system this would be a per-user grant, not a per-plan default.
  const base = ['api:read', 'api:write'];
  if (plan === 'ENTERPRISE') return [...base, 'admin:billing'];
  return base;
}

/**
 * Throw if the session is missing the requested scope.
 *
 * Do NOT catch this exception in a way that converts it to "allow." If the
 * caller wants a soft check, they should use `hasScope` instead.
 */
export function requireScope(session: Session, scope: string): void {
  if (!session.scopes.includes(scope)) {
    throw new Error(`session is missing required scope: ${scope}`);
  }
}

export function hasScope(session: Session, scope: string): boolean {
  return session.scopes.includes(scope);
}
