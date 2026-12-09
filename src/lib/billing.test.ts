import { describe, expect, it } from 'vitest';
import { formatMoney, lifecycleState, newIdempotencyKey, parseBillingError, usageLevel } from './billing';

describe('lifecycleState', () => {
  const sub = (status: string, extra: Partial<{ suspended: boolean; cancelAtPeriodEnd: boolean }> = {}) => ({
    status,
    suspended: false,
    cancelAtPeriodEnd: false,
    ...extra,
  });

  it('maps every subscription state the UI must handle', () => {
    expect(lifecycleState(null, 'no_subscription')).toBe('none');
    expect(lifecycleState(sub('active'), 'active')).toBe('active');
    expect(lifecycleState(sub('trialing'), 'trialing')).toBe('trialing');
    expect(lifecycleState(sub('past_due'), 'past_due_grace_period')).toBe('grace');
    expect(lifecycleState(sub('past_due'), 'past_due_grace_expired')).toBe('past_due');
    expect(lifecycleState(sub('unpaid'), 'unpaid')).toBe('past_due');
    expect(lifecycleState(sub('active', { suspended: true }), 'subscription_suspended')).toBe('suspended');
    expect(lifecycleState(sub('active'), 'organization_suspended')).toBe('suspended');
    expect(lifecycleState(sub('canceled'), null)).toBe('canceled');
    expect(lifecycleState(sub('expired'), null)).toBe('expired');
    expect(lifecycleState(sub('incomplete_expired'), null)).toBe('expired');
    expect(lifecycleState(sub('incomplete'), 'awaiting_payment')).toBe('awaiting_payment');
    expect(lifecycleState(sub('active', { cancelAtPeriodEnd: true }), 'active')).toBe('canceling');
  });
});

describe('usageLevel', () => {
  it('uses the 70/90/100 thresholds and never turns unknown into zero', () => {
    expect(usageLevel(0)).toBe('ok');
    expect(usageLevel(69.9)).toBe('ok');
    expect(usageLevel(70)).toBe('warning');
    expect(usageLevel(90)).toBe('critical');
    expect(usageLevel(100)).toBe('exhausted');
    expect(usageLevel(140)).toBe('exhausted');
    expect(usageLevel(null)).toBe('unknown');
    expect(usageLevel(undefined)).toBe('unknown');
  });
});

describe('formatMoney', () => {
  it('only formats server amounts in minor units', () => {
    expect(formatMoney(14900, 'USD', 'en-US')).toBe('$149');
    expect(formatMoney(766800, 'usd', 'en-US')).toBe('$7,668');
    expect(formatMoney(150000, 'USD', 'en-US')).toBe('$1,500');
    expect(formatMoney(7900, 'USD', 'es')).toBe('$79');
    expect(formatMoney(190800, 'USD', 'es-ES')).toBe('$1,908');
    expect(formatMoney(1234, 'USD', 'es')).toBe('$12.34');
    expect(formatMoney(-500, 'USD', 'en-US')).toBe('-$5');
    expect(formatMoney(null, 'USD', 'en-US')).toBe('—');
    expect(formatMoney(100, null, 'en-US')).toBe('—');
  });
});

describe('parseBillingError', () => {
  it('reads the standard billing error contract', () => {
    const e = parseBillingError({
      message: 'x',
      status: 402,
      details: {
        error: { code: 'BILLING_CAPACITY_EXCEEDED', message: 'limit', featureKey: 'jobs.active.max', upgradeEligible: true },
        correlationId: 'abc',
      },
    });
    expect(e).toMatchObject({ code: 'BILLING_CAPACITY_EXCEEDED', featureKey: 'jobs.active.max', upgradeEligible: true, correlationId: 'abc', status: 402 });
  });

  it('keeps the Nexa reason for contextual messages', () => {
    const e = parseBillingError({ message: 'x', status: 409, details: { error: { code: 'BILLING_CONFLICT', reason: 'same_plan' } } });
    expect(e.reason).toBe('same_plan');
  });

  it('distinguishes network failures and non-billing errors', () => {
    expect(parseBillingError({ message: 'Network error' }).code).toBe('NETWORK');
    expect(parseBillingError({ message: 'x', status: 500, details: { error: 'boom' } }).code).toBe('UNKNOWN');
  });
});

describe('newIdempotencyKey', () => {
  it('produces unique keys accepted by the backend pattern', () => {
    const a = newIdempotencyKey('chg');
    const b = newIdempotencyKey('chg');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_:-]{8,100}$/);
  });
});
