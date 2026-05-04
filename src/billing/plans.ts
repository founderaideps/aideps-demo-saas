/**
 * Billing plans for the demo SaaS.
 *
 * Three tiers: FREE, PRO, ENTERPRISE. Each carries a monthly price (in
 * cents) and a per-minute API request budget. Adding a new plan or moving
 * a plan boundary is a HIGH-RISK change — see AGENTS.md.
 */

export type Plan = 'FREE' | 'PRO' | 'ENTERPRISE';

export interface PlanConfig {
  name: Plan;
  /** Monthly price in cents. 0 for the free tier. */
  monthlyPriceCents: number;
  /** Steady-state per-minute API request budget for this plan. */
  apiRequestsPerMinute: number;
}

export const PLAN_CONFIGS: Record<Plan, PlanConfig> = {
  FREE: {
    name: 'FREE',
    monthlyPriceCents: 0,
    apiRequestsPerMinute: 30,
  },
  PRO: {
    name: 'PRO',
    monthlyPriceCents: 4_900,
    apiRequestsPerMinute: 300,
  },
  ENTERPRISE: {
    name: 'ENTERPRISE',
    monthlyPriceCents: 99_900,
    apiRequestsPerMinute: 3_000,
  },
};

/**
 * Look up the configuration for a plan. The argument is typed, so an
 * unknown plan name is impossible at compile time; this exists mainly as a
 * single point of indirection for callers that want to swap the table out
 * (e.g. a per-org override) without rewriting every site.
 */
export function getPlanConfig(plan: Plan): PlanConfig {
  return PLAN_CONFIGS[plan];
}

/**
 * Cheap helper for ordering plans by capability. Useful when checking
 * "is this user at least PRO?" without a chain of OR comparisons.
 */
const RANK: Record<Plan, number> = { FREE: 0, PRO: 1, ENTERPRISE: 2 };

export function planAtLeast(actual: Plan, minimum: Plan): boolean {
  return RANK[actual] >= RANK[minimum];
}
