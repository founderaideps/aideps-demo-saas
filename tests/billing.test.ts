import { describe, expect, it } from 'vitest';
import {
  getPlanConfig,
  PLAN_CONFIGS,
  planAtLeast,
  type Plan,
} from '../src/billing/plans';

describe('billing/plans', () => {
  it('FREE has the lowest per-minute API budget', () => {
    expect(PLAN_CONFIGS.FREE.apiRequestsPerMinute).toBeLessThan(
      PLAN_CONFIGS.PRO.apiRequestsPerMinute,
    );
    expect(PLAN_CONFIGS.PRO.apiRequestsPerMinute).toBeLessThan(
      PLAN_CONFIGS.ENTERPRISE.apiRequestsPerMinute,
    );
  });

  it('FREE is free; paid plans are ordered FREE < PRO < ENTERPRISE', () => {
    expect(PLAN_CONFIGS.FREE.monthlyPriceCents).toBe(0);
    expect(PLAN_CONFIGS.PRO.monthlyPriceCents).toBeGreaterThan(0);
    expect(PLAN_CONFIGS.ENTERPRISE.monthlyPriceCents).toBeGreaterThan(
      PLAN_CONFIGS.PRO.monthlyPriceCents,
    );
  });

  it('getPlanConfig returns the matching config for each plan', () => {
    const plans: Plan[] = ['FREE', 'PRO', 'ENTERPRISE'];
    for (const p of plans) {
      expect(getPlanConfig(p).name).toBe(p);
    }
  });

  it('planAtLeast respects the FREE < PRO < ENTERPRISE ordering', () => {
    expect(planAtLeast('ENTERPRISE', 'PRO')).toBe(true);
    expect(planAtLeast('ENTERPRISE', 'ENTERPRISE')).toBe(true);
    expect(planAtLeast('PRO', 'PRO')).toBe(true);
    expect(planAtLeast('PRO', 'ENTERPRISE')).toBe(false);
    expect(planAtLeast('FREE', 'PRO')).toBe(false);
  });
});
