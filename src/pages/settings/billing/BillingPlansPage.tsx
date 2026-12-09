import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/Button';
import Modal from '../../../components/Modal';
import BillingErrorNotice from '../../../components/billing/BillingErrorNotice';
import { EmptyState, LoadingBlock, SectionCard } from '../../../components/billing/BillingBits';
import {
  billingApi,
  type CatalogFeature,
  type CatalogPlan,
  type ChangePreview,
  type ChangeResult,
  type UpgradeOptions,
  type UsageView,
} from '../../../api/billingApi';
import { featureLabelKey, formatDate, formatMoney, formatNumber, newIdempotencyKey, parseBillingError, type BillingErrorInfo } from '../../../lib/billing';
import { useBilling } from './useBilling';

type Interval = 'month' | 'year';

const planFeatures = (p: CatalogPlan): Record<string, CatalogFeature> => p.entitlements ?? p.features ?? {};
const purchasablePrice = (p: CatalogPlan, interval: Interval) =>
  p.prices.find((x) => x.interval === interval && x.purchasable !== false) ?? null;

/** Numeric strength of a feature value, to show what a plan change reduces. Display only. */
function strength(f: CatalogFeature | undefined): number {
  if (!f || !f.enabled) return 0;
  if (f.unlimited) return Number.POSITIVE_INFINITY;
  if (f.type === 'boolean') return 1;
  return f.limit ?? 0;
}

export default function BillingPlansPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { account, canManageBilling, refresh } = useBilling();
  const [options, setOptions] = useState<UpgradeOptions | null>(null);
  const [usage, setUsage] = useState<UsageView | null>(null);
  const [error, setError] = useState<BillingErrorInfo | null>(null);
  const sub = account?.subscription ?? null;
  const [interval, setInterval] = useState<Interval>((sub?.price?.interval as Interval) === 'year' ? 'year' : 'month');
  const [target, setTarget] = useState<CatalogPlan | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<BillingErrorInfo | null>(null);
  const [result, setResult] = useState<ChangeResult | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [o, u] = await Promise.all([billingApi.getUpgradeOptions(), billingApi.getUsage().catch(() => null)]);
      setOptions(o);
      setUsage(u);
    } catch (e) {
      setError(parseBillingError(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const plans = useMemo(
    () => [...(options?.catalog.plans ?? [])].filter((p) => p.prices.some((x) => x.purchasable !== false)).sort((a, b) => a.tierRank - b.tierRank),
    [options]
  );
  const featureKeys = useMemo(() => {
    const keys = new Set<string>();
    plans.forEach((p) => Object.keys(planFeatures(p)).forEach((k) => keys.add(k)));
    return [...keys].sort();
  }, [plans]);

  const live = !!sub && !['canceled', 'expired', 'incomplete_expired'].includes(sub.status);
  const managed = !!sub && (sub.billingMode !== 'stripe' || sub.plan.isCustom);
  const changeAllowed = live && !managed && (sub?.status === 'active' || sub?.status === 'trialing');
  const currentPlan = plans.find((p) => p.key === (sub?.plan.key ?? options?.currentPlanKey));

  const subscribe = async (plan: CatalogPlan) => {
    if (checkoutBusy) return;
    setCheckoutBusy(plan.key);
    setActionError(null);
    try {
      const { url } = await billingApi.startSubscriptionCheckout(plan.key, interval);
      window.location.assign(url);
    } catch (e) {
      setActionError(parseBillingError(e));
      setCheckoutBusy(null);
    }
  };

  if (error) return <BillingErrorNotice error={error} canManageBilling={canManageBilling} onRetry={() => void load()} />;
  if (!options) return <LoadingBlock />;

  return (
    <div className="space-y-6">
      {actionError ? <BillingErrorNotice error={actionError} canManageBilling={canManageBilling} /> : null}
      {result ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900" role="status" data-testid="billing-change-result">
          {t(`billing.plans.result.${result.status}`, {
            defaultValue: result.message ?? result.status,
            date: formatDate(result.effectiveAt ?? null, locale),
          })}
        </div>
      ) : null}

      <SectionCard
        title={t('billing.plans.title')}
        description={managed ? t('billing.overview.managedHelp') : t('billing.plans.description')}
        actions={
          <div className="inline-flex rounded-lg border border-gray-200 p-0.5" role="group" aria-label={t('billing.plans.frequency')}>
            {(['month', 'year'] as Interval[]).map((i) => (
              <button
                key={i}
                type="button"
                aria-pressed={interval === i}
                onClick={() => setInterval(i)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${interval === i ? 'bg-primary text-white' : 'text-gray-600 hover:text-gray-900'}`}
              >
                {t(`billing.interval.${i}`)}
              </button>
            ))}
          </div>
        }
      >
        {plans.length === 0 ? (
          <EmptyState>{t('billing.plans.empty')}</EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {plans.map((p) => {
              const price = purchasablePrice(p, interval);
              const isCurrent = !!sub && live && sub.plan.key === p.key && sub.price?.interval === interval;
              const isCurrentPlan = !!sub && live && sub.plan.key === p.key;
              return (
                <div
                  key={p.key}
                  data-testid={`billing-plan-${p.key}`}
                  className={`flex flex-col rounded-lg border p-5 ${isCurrentPlan ? 'border-primary ring-1 ring-primary' : 'border-gray-200'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-lg font-semibold text-dark-text">{p.name}</h4>
                    {isCurrentPlan ? <Badge tone="blue">{t('billing.plans.current')}</Badge> : null}
                  </div>
                  {p.description ? <p className="mt-1 text-sm text-gray-600">{p.description}</p> : null}
                  <p className="mt-4 text-2xl font-semibold text-dark-text">
                    {price ? formatMoney(price.amountMinor, price.currency, locale) : '—'}
                    {price ? <span className="text-sm font-normal text-gray-500"> / {t(`billing.interval.short_${interval}`)}</span> : null}
                  </p>
                  {!price ? <p className="text-xs text-gray-500">{t('billing.plans.notAvailableInterval')}</p> : null}
                  {p.trialDays > 0 && !sub ? <p className="mt-1 text-xs text-emerald-700">{t('billing.plans.trial', { count: p.trialDays })}</p> : null}
                  <div className="mt-auto pt-5">
                    {!canManageBilling ? null : isCurrent ? (
                      <Button size="sm" variant="outline" disabled className="w-full">
                        {t('billing.plans.current')}
                      </Button>
                    ) : !live ? (
                      <Button size="sm" className="w-full" disabled={!price || !!checkoutBusy} onClick={() => void subscribe(p)}>
                        {checkoutBusy === p.key ? t('billing.common.redirecting') : t('billing.actions.subscribe')}
                      </Button>
                    ) : changeAllowed ? (
                      <Button size="sm" variant={p.tierRank > (currentPlan?.tierRank ?? 0) ? 'primary' : 'outline'} className="w-full" disabled={!price} onClick={() => setTarget(p)}>
                        {p.tierRank > (currentPlan?.tierRank ?? 0) || (p.tierRank === currentPlan?.tierRank && interval === 'year')
                          ? t('billing.actions.upgrade')
                          : t('billing.actions.downgrade')}
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
            <div className="flex flex-col rounded-lg border border-dashed border-gray-300 p-5" data-testid="billing-plan-enterprise">
              <h4 className="text-lg font-semibold text-dark-text">{t('billing.plans.enterprise')}</h4>
              <p className="mt-1 text-sm text-gray-600">{t('billing.plans.enterpriseDescription')}</p>
              <p className="mt-auto pt-5 text-sm font-medium text-primary">{t('billing.plans.contactSales')}</p>
            </div>
          </div>
        )}
        {live && !changeAllowed && !managed && canManageBilling ? (
          <p className="mt-4 text-sm text-amber-800">{t('billing.plans.changeBlocked')}</p>
        ) : null}
      </SectionCard>

      {plans.length > 0 ? (
        <SectionCard title={t('billing.plans.compare')}>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm" data-testid="billing-plan-comparison">
              <thead>
                <tr className="text-left text-xs uppercase text-gray-500">
                  <th className="py-2 pr-4">{t('billing.plans.feature')}</th>
                  {plans.map((p) => (
                    <th key={p.key} className="py-2 pr-4">
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {featureKeys.map((k) => (
                  <tr key={k}>
                    <td className="py-2 pr-4 text-gray-700">{t(featureLabelKey(k), { defaultValue: k })}</td>
                    {plans.map((p) => (
                      <td key={p.key} className="py-2 pr-4">
                        <FeatureValue f={planFeatures(p)[k]} locale={locale} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      ) : null}

      {target && currentPlan ? (
        <ChangePlanModal
          from={currentPlan}
          to={target}
          interval={interval}
          usage={usage}
          onClose={() => setTarget(null)}
          onDone={async (r) => {
            setTarget(null);
            setResult(r);
            await refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function FeatureValue({ f, locale }: { f: CatalogFeature | undefined; locale: string }) {
  const { t } = useTranslation();
  if (!f || !f.enabled) return <span className="text-gray-400">—</span>;
  // Planned features are never presented as available.
  if (f.rollout === 'planned') return <span className="text-xs text-gray-500">{t('billing.plans.comingSoon')}</span>;
  if (f.type === 'boolean') return <span className="text-emerald-600" aria-label={t('billing.plans.included')}>✓</span>;
  if (f.unlimited) return <span>{t('billing.usage.unlimited')}</span>;
  return (
    <span>
      {formatNumber(f.limit, locale, true)}
      {f.type === 'consumption' ? <span className="text-xs text-gray-500"> / {t('billing.interval.short_month')}</span> : null}
    </span>
  );
}

function ChangePlanModal({
  from,
  to,
  interval,
  usage,
  onClose,
  onDone,
}: {
  from: CatalogPlan;
  to: CatalogPlan;
  interval: Interval;
  usage: UsageView | null;
  onClose: () => void;
  onDone: (r: ChangeResult) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { account } = useBilling();
  const [preview, setPreview] = useState<ChangePreview | null>(null);
  const [error, setError] = useState<BillingErrorInfo | null>(null);
  const [busy, setBusy] = useState(false);
  // One key per confirmation dialog: double clicks and retries cannot apply the change twice.
  const key = useRef(newIdempotencyKey('chg'));

  useEffect(() => {
    let active = true;
    billingApi
      .previewChange(to.key, interval)
      .then((p) => active && setPreview(p))
      .catch((e) => active && setError(parseBillingError(e)));
    return () => {
      active = false;
    };
  }, [to.key, interval]);

  const reduced = useMemo(() => {
    const a = planFeatures(from);
    const b = planFeatures(to);
    return Object.keys(a).filter((k) => strength(b[k]) < strength(a[k]));
  }, [from, to]);
  const overCapacity = useMemo(() => {
    const b = planFeatures(to);
    return (usage?.capacity ?? []).filter((m) => {
      const f = b[m.featureKey];
      if (!f || m.used === null) return false;
      return !f.unlimited && (f.limit ?? 0) < m.used;
    });
  }, [usage, to]);

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await billingApi.changePlan(to.key, interval, key.current);
      await onDone(r);
    } catch (e) {
      setError(parseBillingError(e));
      setBusy(false);
    }
  };

  const toPrice = purchasablePrice(to, interval);
  const fromPrice = account?.subscription?.price;
  return (
    <Modal
      isOpen
      onClose={() => !busy && onClose()}
      title={t('billing.preview.title', { plan: to.name })}
      width="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={() => void confirm()} disabled={!preview || busy} data-testid="billing-confirm-change">
            {busy ? t('billing.common.processing') : t('billing.preview.confirm')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-sm" data-testid="billing-change-preview">
        {error ? <BillingErrorNotice error={error} canManageBilling /> : null}
        {!preview && !error ? <LoadingBlock /> : null}
        {preview ? (
          <>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg border border-gray-200 p-3">
                <p className="text-xs uppercase text-gray-500">{t('billing.preview.current')}</p>
                <p className="font-semibold">{from.name}</p>
                <p className="text-gray-600">
                  {fromPrice ? `${formatMoney(fromPrice.amountMinor, fromPrice.currency, locale)} / ${t(`billing.interval.short_${fromPrice.interval}`)}` : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-primary p-3">
                <p className="text-xs uppercase text-gray-500">{t('billing.preview.new')}</p>
                <p className="font-semibold">{to.name}</p>
                <p className="text-gray-600">
                  {toPrice ? `${formatMoney(toPrice.amountMinor, toPrice.currency, locale)} / ${t(`billing.interval.short_${interval}`)}` : '—'}
                </p>
              </div>
            </div>
            <dl className="space-y-2">
              <div className="flex justify-between">
                <dt className="text-gray-600">{t('billing.preview.dueNow')}</dt>
                <dd className="font-semibold" data-testid="billing-preview-due-now">
                  {formatMoney(preview.amountDueNowMinor ?? 0, preview.currency, locale)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-600">{t('billing.preview.effective')}</dt>
                <dd>
                  {preview.effectiveAt === 'period_end'
                    ? t('billing.preview.atPeriodEnd', { date: formatDate(preview.effectiveDate, locale) })
                    : t('billing.preview.afterPayment')}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-600">{t('billing.preview.nextCharge')}</dt>
                <dd>
                  {toPrice ? `${formatMoney(toPrice.amountMinor, toPrice.currency, locale)} / ${t(`billing.interval.short_${interval}`)}` : '—'}
                </dd>
              </div>
            </dl>
            {preview.lines && preview.lines.length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase text-gray-500">{t('billing.preview.proration')}</p>
                <ul className="mt-1 divide-y divide-gray-100">
                  {preview.lines.map((l, i) => (
                    <li key={i} className="flex justify-between gap-3 py-1.5">
                      <span className="text-gray-700">{l.description}</span>
                      <span>{formatMoney(l.amountMinor, preview.currency, locale)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {reduced.length > 0 ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <p className="font-medium">{t('billing.preview.reduced')}</p>
                <ul className="mt-1 list-disc pl-5">
                  {reduced.map((k) => (
                    <li key={k}>{t(featureLabelKey(k), { defaultValue: k })}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {overCapacity.length > 0 ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-900" data-testid="billing-preview-over-capacity">
                <p className="font-medium">{t('billing.preview.overCapacity')}</p>
                <ul className="mt-1 list-disc pl-5">
                  {overCapacity.map((m) => (
                    <li key={m.featureKey}>
                      {t(featureLabelKey(m.featureKey), { defaultValue: m.featureKey })}: {formatNumber(m.used, locale)} /{' '}
                      {formatNumber(planFeatures(to)[m.featureKey]?.limit ?? 0, locale)}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs">{t('billing.preview.noDataDeleted')}</p>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </Modal>
  );
}
