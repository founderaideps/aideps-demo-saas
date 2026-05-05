/**
 * Per-request rate-limit lookup.
 *
 * Currently varies only by plan. The product spec also calls for a 10×
 * multiplier on read-only `GET` requests for ENTERPRISE customers — that
 * requirement is NOT yet implemented here. See the `LimitContext`
 * extension point and AGENTS.md before changing this.
 *
 * Any change in this file is HIGH RISK (see AGENTS.md): it directly
 * controls how many requests a paying customer can make per minute.
 */

import type { Plan } from '../billing/plans';
import { PLAN_CONFIGS } from '../billing/plans';

export interface LimitContext {
  /** The customer's plan. Drives the base per-minute budget. */
  plan: Plan;
  /** HTTP method for this request. GET is treated as read-only. */
  method?: string;

  // Future extension point — once the ENTERPRISE GET multiplier ships, this
  // interface should also carry the request method so `getRequestLimit` can
  // apply the multiplier. Adding the field requires updating every caller
  // that constructs a LimitContext, and adding tests for the new branch.
  // See AGENTS.md before implementing.
}

/**
 * Returns the per-minute request budget for a single customer/request,
 * given its plan (and, in the future, its HTTP method).
 *
 * The current implementation ignores the HTTP method entirely. Every
 * request — read or write — counts against the same budget.
 */
const ENTERPRISE_READ_ONLY_MULTIPLIER = 10;

export function getRequestLimit(ctx: LimitContext): number {
  const baseLimit = PLAN_CONFIGS[ctx.plan].apiRequestsPerMinute;
  if (ctx.plan === 'ENTERPRISE' && ctx.method?.toUpperCase() === 'GET') {
    return baseLimit * ENTERPRISE_READ_ONLY_MULTIPLIER;
  }
  return baseLimit;
}
