import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import type { BillingErrorInfo } from '../../lib/billing';

type Props = {
  error: BillingErrorInfo;
  /** Whether the current user may perform billing operations: upgrade/purchase actions are only offered to them. */
  canManageBilling?: boolean;
  onRetry?: () => void;
  className?: string;
};

const PLAN_CODES = new Set([
  'BILLING_SUBSCRIPTION_REQUIRED',
  'BILLING_SUBSCRIPTION_INACTIVE',
  'BILLING_FEATURE_NOT_INCLUDED',
  'BILLING_CAPACITY_EXCEEDED',
  'BILLING_USAGE_LIMIT_EXCEEDED',
]);
const TRANSIENT_CODES = new Set(['BILLING_SERVICE_UNAVAILABLE', 'NETWORK', 'UNKNOWN']);

/**
 * Reusable rendering of every BILLING_* error code with a contextual action.
 * - Upgrade / purchase actions appear only for billing administrators.
 * - A billing outage is shown as temporary, never as a plan restriction.
 */
export default function BillingErrorNotice({ error, canManageBilling = false, onRetry, className = '' }: Props) {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const code = error.code;
  const known = t(`billing.errors.${code}.title`, { defaultValue: '' });
  const title = known || t('billing.errors.UNKNOWN.title');
  const reasonText = error.reason ? t(`billing.reasons.${error.reason}`, { defaultValue: '' }) : '';
  const description = reasonText || t(`billing.errors.${known ? code : 'UNKNOWN'}.description`);
  const transient = TRANSIENT_CODES.has(code);
  const tone = transient ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-red-200 bg-red-50 text-red-900';

  return (
    <div role="alert" className={`rounded-lg border p-4 text-sm ${tone} ${className}`}>
      <p className="font-semibold">{title}</p>
      <p className="mt-1">{description}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {PLAN_CODES.has(code) && canManageBilling && error.upgradeEligible !== false ? (
          <Link to="/app/settings/billing/plans" className="font-medium text-primary hover:underline">
            {t('billing.actions.viewPlans')}
          </Link>
        ) : null}
        {code === 'BILLING_AI_TOKENS_EXHAUSTED' && canManageBilling ? (
          <Link to="/app/settings/billing/ai-credits" className="font-medium text-primary hover:underline">
            {t('billing.actions.buyCredits')}
          </Link>
        ) : null}
        {(PLAN_CODES.has(code) || code === 'BILLING_AI_TOKENS_EXHAUSTED' || code === 'BILLING_ADMIN_REQUIRED') && !canManageBilling ? (
          <span className="text-xs opacity-80">{t('billing.actions.askAdmin')}</span>
        ) : null}
        {code === 'BILLING_SUBSCRIPTION_SUSPENDED' ? (
          <span className="text-xs opacity-80">{t('billing.actions.contactSupport')}</span>
        ) : null}
        {code === 'BILLING_REAUTH_REQUIRED' ? (
          <button type="button" onClick={() => logout()} className="font-medium text-primary hover:underline">
            {t('billing.actions.signInAgain')}
          </button>
        ) : null}
        {transient && onRetry ? (
          <button type="button" onClick={onRetry} className="font-medium text-primary hover:underline">
            {t('billing.actions.retry')}
          </button>
        ) : null}
        {error.correlationId ? (
          <span className="text-xs opacity-60">
            {t('billing.common.reference')}: {error.correlationId}
          </span>
        ) : null}
      </div>
    </div>
  );
}
