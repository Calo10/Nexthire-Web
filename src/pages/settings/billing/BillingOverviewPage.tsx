import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/Button';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import BillingErrorNotice from '../../../components/billing/BillingErrorNotice';
import UsageMeter from '../../../components/billing/UsageMeter';
import { EmptyState, Field, LoadingBlock, SectionCard } from '../../../components/billing/BillingBits';
import { billingApi, type AgreementView, type UsageView } from '../../../api/billingApi';
import {
  featureLabelKey,
  formatDate,
  formatMoney,
  formatNumber,
  formatQuantity,
  lifecycleState,
  parseBillingError,
  stateTone,
  type BillingErrorInfo,
} from '../../../lib/billing';
import { useBilling } from './useBilling';
import { usePortalRedirect } from './usePortalRedirect';
import EnterpriseAgreementCard from './EnterpriseAgreementCard';

export default function BillingOverviewPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { account, summary, loading, canManageBilling, refresh } = useBilling();
  const [usage, setUsage] = useState<UsageView | null>(null);
  const [usageError, setUsageError] = useState<BillingErrorInfo | null>(null);
  const [agreement, setAgreement] = useState<AgreementView | null>(null);
  const [actionError, setActionError] = useState<BillingErrorInfo | null>(null);
  const [confirm, setConfirm] = useState<null | 'cancel' | 'reactivate' | 'cancelPending'>(null);
  const [busy, setBusy] = useState(false);
  const portal = usePortalRedirect();

  const loadUsage = useCallback(async () => {
    try {
      setUsage(await billingApi.getUsage());
      setUsageError(null);
    } catch (e) {
      setUsageError(parseBillingError(e));
    }
  }, []);

  useEffect(() => {
    void loadUsage();
  }, [loadUsage]);

  useEffect(() => {
    if (!canManageBilling || !account?.subscription) return;
    billingApi
      .getAgreement()
      .then((r) => setAgreement(r.agreement))
      .catch(() => setAgreement(null));
  }, [canManageBilling, account?.subscription]);

  const runAction = async () => {
    if (!confirm || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      if (confirm === 'cancel') await billingApi.cancelSubscription();
      if (confirm === 'reactivate') await billingApi.reactivateSubscription();
      if (confirm === 'cancelPending') await billingApi.cancelPendingChange();
      setConfirm(null);
      await refresh();
    } catch (e) {
      setActionError(parseBillingError(e));
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !account) return <LoadingBlock />;
  if (!account) return null;

  if (account.subscriptionState === 'unavailable') {
    return <BillingErrorNotice error={{ code: 'BILLING_SERVICE_UNAVAILABLE', message: '' }} onRetry={() => void refresh()} />;
  }

  const sub = account.subscription;
  const state = lifecycleState(sub, summary?.access.reason);
  const managed = !!sub && (sub.billingMode !== 'stripe' || sub.plan.isCustom);
  const aiMetric = usage?.consumption.find((c) => c.featureKey === 'ai.tokens.monthly');

  return (
    <div className="space-y-6">
      {actionError ? <BillingErrorNotice error={actionError} canManageBilling={canManageBilling} onRetry={() => setActionError(null)} /> : null}
      {portal.error ? <BillingErrorNotice error={portal.error} canManageBilling={canManageBilling} /> : null}

      <SectionCard
        title={t('billing.overview.subscription')}
        actions={
          canManageBilling ? (
            <>
              {!managed ? (
                <Link to="../plans">
                  <Button size="sm">{sub ? t('billing.actions.changePlan') : t('billing.actions.choosePlan')}</Button>
                </Link>
              ) : null}
              {sub ? (
                <Button size="sm" variant="outline" onClick={() => void portal.open()} disabled={portal.busy}>
                  {portal.busy ? t('billing.common.redirecting') : t('billing.actions.managePayment')}
                </Button>
              ) : null}
            </>
          ) : null
        }
      >
        {!sub ? (
          <div data-testid="billing-no-subscription">
            <Badge tone="gray">{t('billing.state.none')}</Badge>
            <p className="mt-3 text-sm text-gray-600">{t('billing.overview.noSubscription')}</p>
            {!canManageBilling ? <p className="mt-2 text-xs text-gray-500">{t('billing.actions.askAdmin')}</p> : null}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-2xl font-semibold text-dark-text" data-testid="billing-plan-name">
                {sub.plan.name}
              </span>
              <Badge tone={stateTone(state)} dot>
                <span data-testid="billing-state">{t(`billing.state.${state}`)}</span>
              </Badge>
              {managed ? <Badge tone="purple">{t('billing.overview.contracted')}</Badge> : null}
            </div>
            <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label={t('billing.overview.frequency')}>{sub.price ? t(`billing.interval.${sub.price.interval}`) : '—'}</Field>
              <Field label={t('billing.overview.recurringAmount')}>
                {sub.price ? `${formatMoney(sub.price.amountMinor, sub.price.currency, locale)} / ${t(`billing.interval.short_${sub.price.interval}`)}` : '—'}
              </Field>
              <Field label={t('billing.overview.discounts')}>
                {agreement && agreement.promotion.status === 'active'
                  ? t('billing.overview.discountActive', {
                      amount: formatMoney(agreement.current.discountMinor, agreement.agreement.currency, locale),
                    })
                  : t('billing.overview.noDiscounts')}
              </Field>
              {sub.cancelAtPeriodEnd ? (
                <Field label={t('billing.overview.endsOn')}>{formatDate(sub.currentPeriodEnd, locale)}</Field>
              ) : (
                <Field label={t('billing.overview.nextBilling')}>
                  {state === 'canceled' || state === 'expired' ? '—' : formatDate(sub.currentPeriodEnd, locale)}
                </Field>
              )}
              {sub.trialEnd && state === 'trialing' ? <Field label={t('billing.overview.trialEnds')}>{formatDate(sub.trialEnd, locale)}</Field> : null}
              {sub.contract?.endsAt ? <Field label={t('billing.overview.contractEnds')}>{formatDate(sub.contract.endsAt, locale)}</Field> : null}
              <Field label={t('billing.overview.paymentStatus')}>
                <span data-testid="billing-payment-status">{t(`billing.payment.${paymentStatus(state)}`)}</span>
              </Field>
              {summary?.access.graceEndsAt && state === 'grace' ? (
                <Field label={t('billing.overview.graceEnds')}>{formatDate(summary.access.graceEndsAt, locale)}</Field>
              ) : null}
              <Field label={t('billing.overview.billingContact')}>
                {agreement?.agreement.billingEmail ?? t('billing.overview.billingContactPortal')}
              </Field>
            </dl>

            {state === 'past_due' || state === 'grace' || state === 'suspended' ? (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900" data-testid="billing-state-warning">
                {t(`billing.stateHelp.${state}`)}
              </div>
            ) : null}

            {sub.pendingChange ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" data-testid="billing-pending-change">
                <span>
                  {t('billing.overview.scheduledChange', {
                    plan: sub.pendingChange.planName ?? sub.pendingChange.planKey ?? '—',
                    interval: sub.pendingChange.interval ? t(`billing.interval.${sub.pendingChange.interval}`) : '',
                    date: formatDate(sub.pendingChange.effectiveAt, locale),
                  })}
                </span>
                {canManageBilling ? (
                  <Button size="sm" variant="outline" onClick={() => setConfirm('cancelPending')}>
                    {t('billing.actions.cancelScheduledChange')}
                  </Button>
                ) : null}
              </div>
            ) : null}

            {canManageBilling && !managed && (state === 'active' || state === 'trialing' || state === 'canceling') ? (
              <div className="mt-5 border-t border-gray-100 pt-4 text-sm">
                {sub.cancelAtPeriodEnd ? (
                  <button type="button" className="font-medium text-primary hover:underline" onClick={() => setConfirm('reactivate')}>
                    {t('billing.actions.reactivate')}
                  </button>
                ) : (
                  <button type="button" className="text-gray-500 hover:text-red-700 hover:underline" onClick={() => setConfirm('cancel')}>
                    {t('billing.actions.cancelSubscription')}
                  </button>
                )}
              </div>
            ) : null}
            {managed ? <p className="mt-4 text-sm text-gray-600">{t('billing.overview.managedHelp')}</p> : null}
          </>
        )}
      </SectionCard>

      {agreement ? <EnterpriseAgreementCard agreement={agreement} /> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard
          title={t('billing.overview.capacitySummary')}
          actions={
            <Link to="../usage" className="text-sm font-medium text-primary hover:underline">
              {t('billing.actions.viewUsage')}
            </Link>
          }
        >
          {!sub ? (
            <EmptyState>{t('billing.overview.limitsAfterPlan')}</EmptyState>
          ) : usageError ? (
            <BillingErrorNotice error={usageError} onRetry={() => void loadUsage()} />
          ) : !usage ? (
            <LoadingBlock />
          ) : usage.capacity.length === 0 ? (
            <EmptyState>{t('billing.usage.noCapacity')}</EmptyState>
          ) : (
            <ul className="space-y-3">
              {usage.capacity.slice(0, 5).map((m) => (
                <li key={m.featureKey}>
                  <div className="flex justify-between text-sm">
                    <span>{t(featureLabelKey(m.featureKey), { defaultValue: m.featureKey })}</span>
                    <span className="text-gray-600">
                      {m.used === null ? t('billing.usage.notMeasured') : formatQuantity(m.used, m.unit, locale)} /{' '}
                      {m.unlimited ? t('billing.usage.unlimited') : formatQuantity(m.limit, m.unit, locale)}
                    </span>
                  </div>
                  <UsageMeter used={m.used} limit={m.limit} unlimited={m.unlimited} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title={t('billing.overview.monthlySummary')}>
          {!sub ? (
            <EmptyState>{t('billing.overview.limitsAfterPlan')}</EmptyState>
          ) : usageError ? null : !usage ? (
            <LoadingBlock />
          ) : (
            <>
              <ul className="space-y-3">
                {usage.consumption.map((m) => (
                  <li key={m.featureKey}>
                    <div className="flex justify-between text-sm">
                      <span>{t(featureLabelKey(m.featureKey), { defaultValue: m.featureKey })}</span>
                      <span className="text-gray-600">
                        {formatNumber(m.used, locale, true)} / {m.unlimited ? t('billing.usage.unlimited') : formatNumber(m.limit, locale, true)}
                      </span>
                    </div>
                    <UsageMeter used={m.used} limit={m.limit} unlimited={m.unlimited} percent={m.percentUsed} />
                  </li>
                ))}
              </ul>
              {usage.consumption.length === 0 ? <EmptyState>{t('billing.usage.noConsumption')}</EmptyState> : null}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-sm">
                <span>
                  {t('billing.overview.aiRemaining')}:{' '}
                  <strong data-testid="billing-ai-remaining">
                    {aiMetric
                      ? aiMetric.unlimited
                        ? t('billing.usage.unlimited')
                        : formatNumber((aiMetric.remaining ?? 0) + (aiMetric.purchasedCreditsAvailable ?? 0), locale, true)
                      : t('billing.usage.notIncluded')}
                  </strong>
                </span>
                <span className="flex gap-3">
                  {canManageBilling && aiMetric ? (
                    <Link to="../ai-credits" className="font-medium text-primary hover:underline">
                      {t('billing.actions.buyCredits')}
                    </Link>
                  ) : null}
                  {canManageBilling ? (
                    <Link to="../invoices" className="font-medium text-primary hover:underline">
                      {t('billing.actions.viewInvoices')}
                    </Link>
                  ) : null}
                </span>
              </div>
            </>
          )}
        </SectionCard>
      </div>

      <ConfirmModal
        isOpen={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={() => void runAction()}
        busy={busy}
        tone={confirm === 'cancel' ? 'danger' : 'default'}
        title={confirm ? t(`billing.confirm.${confirm}.title`) : ''}
        description={
          confirm
            ? t(`billing.confirm.${confirm}.description`, { date: formatDate(account.subscription?.currentPeriodEnd, locale) })
            : ''
        }
        confirmLabel={confirm ? t(`billing.confirm.${confirm}.confirm`) : undefined}
      />
    </div>
  );
}

function paymentStatus(state: ReturnType<typeof lifecycleState>): string {
  switch (state) {
    case 'past_due':
    case 'grace':
      return 'overdue';
    case 'awaiting_payment':
      return 'pending';
    case 'suspended':
      return 'suspended';
    case 'canceled':
    case 'expired':
    case 'none':
      return 'none';
    default:
      return 'current';
  }
}
