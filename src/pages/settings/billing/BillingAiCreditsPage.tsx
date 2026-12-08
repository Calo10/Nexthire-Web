import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/Button';
import BillingErrorNotice from '../../../components/billing/BillingErrorNotice';
import UsageMeter from '../../../components/billing/UsageMeter';
import { EmptyState, Field, LoadingBlock, SectionCard } from '../../../components/billing/BillingBits';
import { billingApi, type AiCreditsView, type CatalogAddon } from '../../../api/billingApi';
import { formatDate, formatMoney, formatNumber, parseBillingError, type BillingErrorInfo } from '../../../lib/billing';
import { useBilling } from './useBilling';
import { GRANT_BASELINE_KEY } from './billingKeys';

export default function BillingAiCreditsPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { account, canManageBilling } = useBilling();
  const [data, setData] = useState<AiCreditsView | null>(null);
  const [packages, setPackages] = useState<CatalogAddon[] | null>(null);
  const [error, setError] = useState<BillingErrorInfo | null>(null);
  const [buyError, setBuyError] = useState<BillingErrorInfo | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [d, o] = await Promise.all([billingApi.getAiCredits(), billingApi.getUpgradeOptions()]);
      setData(d);
      // Only purchasable one-time AI token packages from the live catalog; nothing hardcoded.
      setPackages(
        (o.catalog.addons ?? []).filter(
          (a) => a.kind === 'one_time_credit' && a.creditType === 'ai_tokens' && a.prices.some((p) => p.interval === 'one_time')
        )
      );
    } catch (e) {
      setError(parseBillingError(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const buy = async (a: CatalogAddon) => {
    if (busy) return;
    setBusy(a.code);
    setBuyError(null);
    try {
      const { url } = await billingApi.startAddonCheckout(a.code, 1);
      // Baseline for the return page: credits are shown as delivered only once a new grant exists.
      sessionStorage.setItem(GRANT_BASELINE_KEY, String(data?.grants.length ?? 0));
      window.location.assign(url);
    } catch (e) {
      setBuyError(parseBillingError(e));
      setBusy(null);
    }
  };

  if (error) return <BillingErrorNotice error={error} canManageBilling={canManageBilling} onRetry={() => void load()} />;
  if (!data || !packages) return <LoadingBlock />;

  const inc = data.included;
  const hasSubscription = !!account?.subscription && ['active', 'trialing'].includes(account.subscription.status);
  const aiGrants = [...data.grants].sort((a, b) => (a.grantedAt < b.grantedAt ? 1 : -1));
  const expiring = aiGrants.filter((g) => g.status === 'active' && g.remainingAmount > 0 && g.expiresAt);

  return (
    <div className="space-y-6">
      {data.budgetBlocked ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="alert" data-testid="billing-ai-support-required">
          <p className="font-semibold">{t('billing.ai.supportRequiredTitle')}</p>
          <p className="mt-1">{t('billing.ai.supportRequired')}</p>
        </div>
      ) : null}

      <SectionCard title={t('billing.ai.title')} description={t('billing.ai.sharedPool')}>
        {!inc ? (
          <EmptyState>{t('billing.ai.notIncluded')}</EmptyState>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Field label={t('billing.ai.included')}>{inc.unlimited ? t('billing.usage.unlimited') : formatNumber(inc.limit, locale)}</Field>
              <Field label={t('billing.ai.consumed')}>{formatNumber(inc.used, locale)}</Field>
              <Field label={t('billing.ai.remainingIncluded')}>
                <span data-testid="billing-ai-included-remaining">{inc.unlimited ? '—' : formatNumber(inc.remaining, locale)}</span>
              </Field>
              <Field label={t('billing.ai.renews')}>{formatDate(data.period?.end, locale)}</Field>
            </dl>
            <div className="mt-4">
              <UsageMeter used={inc.used} limit={inc.limit} unlimited={inc.unlimited} reserved={inc.reserved} />
            </div>
          </>
        )}
        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-gray-100 pt-4 lg:grid-cols-4">
          <Field label={t('billing.ai.purchasedBalance')}>
            <span data-testid="billing-ai-purchased">{data.purchased ? formatNumber(data.purchased.available, locale) : t('billing.usage.notMeasured')}</span>
          </Field>
          <Field label={t('billing.ai.reserved')}>{formatNumber((inc?.reserved ?? 0) + (data.purchased?.reserved ?? 0), locale)}</Field>
          <Field label={t('billing.ai.nextExpiry')}>{formatDate(data.purchased?.nextExpiry, locale)}</Field>
        </dl>
      </SectionCard>

      <SectionCard title={t('billing.ai.boostTitle')} description={t('billing.ai.boostDescription')}>
        {buyError ? <BillingErrorNotice error={buyError} canManageBilling={canManageBilling} className="mb-4" /> : null}
        {packages.length === 0 ? (
          <EmptyState>{t('billing.ai.noPackages')}</EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {packages.map((a) => {
              const price = a.prices.find((p) => p.interval === 'one_time')!;
              return (
                <div key={a.code} className="flex flex-col rounded-lg border border-gray-200 p-4" data-testid={`billing-boost-${a.code}`}>
                  <h4 className="font-semibold text-dark-text">{a.name}</h4>
                  <p className="mt-1 text-sm text-gray-600">
                    {t('billing.ai.tokens', { amount: formatNumber(a.creditAmount ?? null, locale, true) })}
                  </p>
                  <p className="mt-3 text-xl font-semibold">{formatMoney(price.amountMinor, price.currency, locale)}</p>
                  <p className="mt-1 text-xs text-gray-500">
                    {a.validityMonths ? t('billing.ai.validity', { count: a.validityMonths }) : t('billing.ai.noExpiry')}
                  </p>
                  <div className="mt-auto pt-4">
                    {canManageBilling ? (
                      <Button size="sm" className="w-full" disabled={!!busy || !hasSubscription} onClick={() => void buy(a)}>
                        {busy === a.code ? t('billing.common.redirecting') : t('billing.actions.buy')}
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <p className="mt-4 text-xs text-gray-500">{t('billing.ai.terms')}</p>
        {!hasSubscription && canManageBilling ? <p className="mt-1 text-xs text-amber-800">{t('billing.ai.requiresSubscription')}</p> : null}
        {!canManageBilling ? <p className="mt-1 text-xs text-gray-500">{t('billing.actions.askAdmin')}</p> : null}
      </SectionCard>

      <SectionCard title={t('billing.ai.byAgent')} description={t('billing.ai.byAgentDescription', { date: formatDate(data.breakdownSince, locale) })}>
        {data.byAgentAndOperation === null ? (
          <EmptyState>{t('billing.ai.breakdownUnavailable')}</EmptyState>
        ) : data.byAgentAndOperation.length === 0 ? (
          <EmptyState>{t('billing.ai.noUsage')}</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-2 pr-4">{t('billing.ai.agent')}</th>
                  <th className="py-2 pr-4">{t('billing.ai.operation')}</th>
                  <th className="py-2 pr-4">{t('billing.ai.calls')}</th>
                  <th className="py-2">{t('billing.ai.tokensUsed')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.byAgentAndOperation.map((r, i) => (
                  <tr key={`${r.agentId}-${r.operationKey}-${i}`}>
                    <td className="py-2 pr-4">{r.agentId ?? t('billing.ai.noAgent')}</td>
                    <td className="py-2 pr-4">{t(`billing.operations.${r.operationKey.replace(/\./g, '_')}`, { defaultValue: r.operationKey })}</td>
                    <td className="py-2 pr-4">{formatNumber(r.calls, locale)}</td>
                    <td className="py-2">{formatNumber(r.tokens, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard title={t('billing.ai.history')}>
        {aiGrants.length === 0 ? (
          <EmptyState>{t('billing.ai.noHistory')}</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm" data-testid="billing-ai-history">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-2 pr-4">{t('billing.ai.granted')}</th>
                  <th className="py-2 pr-4">{t('billing.ai.source')}</th>
                  <th className="py-2 pr-4">{t('billing.ai.amount')}</th>
                  <th className="py-2 pr-4">{t('billing.ai.remaining')}</th>
                  <th className="py-2 pr-4">{t('billing.ai.expires')}</th>
                  <th className="py-2">{t('billing.usage.status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {aiGrants.map((g) => (
                  <tr key={g.id}>
                    <td className="py-2 pr-4">{formatDate(g.grantedAt, locale)}</td>
                    <td className="py-2 pr-4">{t(`billing.ai.sources.${g.source}`, { defaultValue: g.source })}</td>
                    <td className="py-2 pr-4">{formatNumber(g.originalAmount, locale)}</td>
                    <td className="py-2 pr-4">{formatNumber(g.remainingAmount, locale)}</td>
                    <td className="py-2 pr-4">{formatDate(g.expiresAt, locale)}</td>
                    <td className="py-2">
                      <Badge tone={g.status === 'active' ? 'green' : 'gray'}>{t(`billing.ai.grantStatus.${g.status}`, { defaultValue: g.status })}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {expiring.length > 0 ? (
          <p className="mt-3 text-xs text-gray-500">{t('billing.ai.expiringHelp', { count: expiring.length })}</p>
        ) : null}
      </SectionCard>
    </div>
  );
}
