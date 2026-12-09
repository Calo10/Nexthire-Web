import { describe, expect, it } from 'vitest';
import en from './locales/en.json';
import es from './locales/es.json';

type Tree = { [k: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [prefix + k] : flatten(v, `${prefix}${k}.`)));
}

const sources = import.meta.glob(['../pages/settings/**/*.tsx', '../components/billing/*.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;

describe('billing translations', () => {
  const enKeys = new Set(flatten((en as unknown as { billing: Tree }).billing).map((k) => `billing.${k}`));
  const esKeys = new Set(flatten((es as unknown as { billing: Tree }).billing).map((k) => `billing.${k}`));

  it('has the same keys in English and Spanish', () => {
    expect([...enKeys].filter((k) => !esKeys.has(k))).toEqual([]);
    expect([...esKeys].filter((k) => !enKeys.has(k))).toEqual([]);
  });

  it('defines every static billing key used by the UI', () => {
    const used = new Set<string>();
    for (const code of Object.values(sources)) {
      for (const m of code.matchAll(/t\('(billing\.[A-Za-z0-9_.]+)'/g)) used.add(m[1]);
    }
    expect(used.size).toBeGreaterThan(50);
    const missing = [...used].filter((k) => !enKeys.has(k) && !enKeys.has(`${k}_one`) && !enKeys.has(`${k}_other`));
    expect(missing).toEqual([]);
  });

  it('covers every BILLING_* error code and every lifecycle state', () => {
    for (const code of [
      'BILLING_SUBSCRIPTION_REQUIRED',
      'BILLING_SUBSCRIPTION_INACTIVE',
      'BILLING_SUBSCRIPTION_SUSPENDED',
      'BILLING_FEATURE_NOT_INCLUDED',
      'BILLING_FEATURE_UNAVAILABLE',
      'BILLING_CAPACITY_EXCEEDED',
      'BILLING_USAGE_LIMIT_EXCEEDED',
      'BILLING_AI_TOKENS_EXHAUSTED',
      'BILLING_SERVICE_UNAVAILABLE',
      'BILLING_ADMIN_REQUIRED',
      'BILLING_REAUTH_REQUIRED',
    ]) {
      expect(enKeys.has(`billing.errors.${code}.title`)).toBe(true);
      expect(enKeys.has(`billing.errors.${code}.description`)).toBe(true);
    }
    for (const s of ['active', 'trialing', 'past_due', 'grace', 'suspended', 'canceling', 'canceled', 'expired', 'awaiting_payment', 'none']) {
      expect(enKeys.has(`billing.state.${s}`)).toBe(true);
    }
  });

  it('never hardcodes prices in the billing UI', () => {
    for (const [file, code] of Object.entries(sources)) {
      if (!file.includes('billing')) continue;
      expect({ file, hits: code.match(/\$\s?\d|\b(149|399|799|1428|3828|7668|1900|4900|14900|24900)\b/g) }).toEqual({ file, hits: null });
    }
  });
});
