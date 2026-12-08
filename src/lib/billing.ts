import type { ApiError } from './api';

/**
 * Formats a server-computed amount in minor units for display. No arithmetic beyond unit scaling.
 * USD is always "$79" / "$1,908" (English grouping, "$" prefix, in every UI language); cents are shown only when the amount has them
 * (for example a prorated "$12.34"), so whole prices never carry ".00" and no amount is rounded.
 */
export function formatMoney(minor: number | null | undefined, currency: string | null | undefined, locale: string): string {
  if (minor === null || minor === undefined || !currency) return '—';
  const code = currency.toUpperCase();
  const digits = new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits ?? 2;
  const amount = minor / Math.pow(10, digits);
  const fraction = Number.isInteger(amount) ? 0 : digits;
  if (code === 'USD') {
    const n = new Intl.NumberFormat('en-US', { minimumFractionDigits: fraction, maximumFractionDigits: fraction }).format(Math.abs(amount));
    return `${amount < 0 ? '-' : ''}$${n}`;
  }
  return new Intl.NumberFormat(locale, { style: 'currency', currency: code, minimumFractionDigits: fraction, maximumFractionDigits: fraction }).format(amount);
}

export function formatNumber(value: number | null | undefined, locale: string, compact = false): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat(locale, compact ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 0 }).format(value);
}

/** Formats a usage quantity with its unit (bytes are shown in KB/MB/GB). */
export function formatQuantity(value: number | null | undefined, unit: string | null | undefined, locale: string, compact = false): string {
  if (value === null || value === undefined) return '—';
  if (unit === 'bytes') {
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let v = value;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(v)} ${units[i]}`;
  }
  return formatNumber(value, locale, compact);
}

export function formatDate(value: string | null | undefined, locale: string): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
}

export interface BillingErrorInfo {
  status?: number;
  code: string;
  reason?: string;
  message: string;
  upgradeEligible?: boolean;
  featureKey?: string;
  correlationId?: string;
}

/** Reads the standard billing error contract ({error:{code, reason, ...}, correlationId}) from an ApiClient error. */
export function parseBillingError(err: unknown): BillingErrorInfo {
  const e = (err ?? {}) as ApiError;
  const details = (e.details ?? {}) as Record<string, unknown>;
  const body = (details.error && typeof details.error === 'object' ? details.error : {}) as Record<string, unknown>;
  const code = typeof body.code === 'string' && body.code.startsWith('BILLING_') ? body.code : e.status ? 'UNKNOWN' : 'NETWORK';
  return {
    status: e.status,
    code,
    reason: typeof body.reason === 'string' ? body.reason : undefined,
    message: typeof body.message === 'string' ? body.message : e.message,
    upgradeEligible: typeof body.upgradeEligible === 'boolean' ? body.upgradeEligible : undefined,
    featureKey: typeof body.featureKey === 'string' ? body.featureKey : undefined,
    correlationId: typeof details.correlationId === 'string' ? details.correlationId : undefined,
  };
}

export function newIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}-${rand}`.slice(0, 100);
}

/** Customer-facing lifecycle state derived from Nexa's subscription and access decision. */
export type LifecycleState =
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'grace'
  | 'suspended'
  | 'canceling'
  | 'canceled'
  | 'expired'
  | 'awaiting_payment'
  | 'none';

export function lifecycleState(
  sub: { status: string; suspended: boolean; cancelAtPeriodEnd: boolean } | null,
  accessReason: string | null | undefined
): LifecycleState {
  if (!sub) return 'none';
  if (sub.suspended || accessReason === 'subscription_suspended' || accessReason === 'organization_suspended') return 'suspended';
  if (accessReason === 'past_due_grace_period') return 'grace';
  switch (sub.status) {
    case 'trialing':
      return sub.cancelAtPeriodEnd ? 'canceling' : 'trialing';
    case 'active':
      return sub.cancelAtPeriodEnd ? 'canceling' : 'active';
    case 'past_due':
    case 'unpaid':
      return 'past_due';
    case 'canceled':
      return 'canceled';
    case 'expired':
    case 'incomplete_expired':
      return 'expired';
    case 'incomplete':
    case 'pending':
      return 'awaiting_payment';
    case 'paused':
      return 'suspended';
    default:
      return 'awaiting_payment';
  }
}

export function stateTone(state: LifecycleState): 'green' | 'blue' | 'yellow' | 'red' | 'gray' {
  switch (state) {
    case 'active':
      return 'green';
    case 'trialing':
      return 'blue';
    case 'grace':
    case 'canceling':
    case 'awaiting_payment':
      return 'yellow';
    case 'past_due':
    case 'suspended':
      return 'red';
    default:
      return 'gray';
  }
}

/** Usage level against the 70/90/100 thresholds. Display only: the server decides what is allowed. */
export function usageLevel(percent: number | null | undefined): 'ok' | 'warning' | 'critical' | 'exhausted' | 'unknown' {
  if (percent === null || percent === undefined || Number.isNaN(percent)) return 'unknown';
  if (percent >= 100) return 'exhausted';
  if (percent >= 90) return 'critical';
  if (percent >= 70) return 'warning';
  return 'ok';
}

/** i18n label of a feature key (dots are not usable inside i18n keys). Falls back to the raw key. */
export function featureLabelKey(featureKey: string): string {
  return `billing.features.${featureKey.replace(/\./g, '_')}`;
}

/** Capacity and monthly metrics the product knows about. Ones the API does not return are shown as "not measured", never as zero. */
export const EXPECTED_CAPACITY = [
  'users.recruiter.max',
  'users.hiring_manager.max',
  'jobs.active.max',
  'candidates.total.max',
  'storage.bytes.max',
  'sourcing.campaigns.active.max',
  'messaging.email_templates.max',
  'automation.workflows.active.max',
];
export const EXPECTED_CONSUMPTION = [
  'ai.tokens.monthly',
  'messaging.email.monthly',
  'messaging.whatsapp.monthly',
  'automation.executions.monthly',
];
