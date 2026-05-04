/**
 * Append-only audit log for the demo SaaS.
 *
 * In production this would ship entries to an immutable log (e.g. a
 * hash-chained Postgres table or a write-only object store). For the demo
 * we keep a tiny in-memory ring + emit to stderr/stdout in non-test
 * environments. The shape and the public API are stable; the storage is
 * an implementation detail.
 *
 * The rate limiter writes a `rate_limit.redis_outage` warning here every
 * time it fails open. Downstream alerting subscribes to that event — do
 * not silently drop or rename it without coordination.
 */

export type AuditLevel = 'info' | 'warn' | 'error';

export interface AuditEntry {
  ts: number;
  level: AuditLevel;
  event: string;
  meta: Record<string, unknown>;
}

const buffer: AuditEntry[] = [];
const MAX_BUFFER = 1000;

function emit(entry: AuditEntry): void {
  if (process.env.NODE_ENV === 'test' || process.env.AIDEPS_DEMO_QUIET === '1') {
    return;
  }
  // Single line of JSON per entry — easy to grep, easy to ship to a log
  // pipeline without additional parsing.
  const line = JSON.stringify(entry);
  if (entry.level === 'error') {
    // eslint-disable-next-line no-console
    console.error(line);
  } else {
    // eslint-disable-next-line no-console
    console.log(line);
  }
}

export function auditLog(
  level: AuditLevel,
  event: string,
  meta: Record<string, unknown> = {},
): void {
  const entry: AuditEntry = { ts: Date.now(), level, event, meta };
  buffer.push(entry);
  if (buffer.length > MAX_BUFFER) buffer.shift();
  emit(entry);
}

export function auditInfo(event: string, meta: Record<string, unknown> = {}): void {
  auditLog('info', event, meta);
}

export function auditWarn(event: string, meta: Record<string, unknown> = {}): void {
  auditLog('warn', event, meta);
}

export function auditError(event: string, meta: Record<string, unknown> = {}): void {
  auditLog('error', event, meta);
}

/**
 * Test-only accessor. Returns a snapshot of the in-memory buffer so tests
 * can assert specific events were emitted. NOT for production code paths.
 */
export function getAuditBufferForTests(): readonly AuditEntry[] {
  return [...buffer];
}

/** Test-only reset. Call in `beforeEach`. */
export function clearAuditBufferForTests(): void {
  buffer.length = 0;
}
