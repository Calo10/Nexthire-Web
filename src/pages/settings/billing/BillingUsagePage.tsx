import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Badge from '../../../components/ui/Badge';
import BillingErrorNotice from '../../../components/billing/BillingErrorNotice';
import UsageMeter from '../../../components/billing/UsageMeter';
import { LoadingBlock, SectionCard } from '../../../components/billing/BillingBits';
import { billingApi, type CapacityMetric, type ConsumptionMetric, type UsageView } from '../../../api/billingApi';
import {
  EXPECTED_CAPACITY,
  EXPECTED_CONSUMPTION,
  featureLabelKey,
  formatDate,
  formatNumber,
  formatQuantity,
  parseBillingError,
  usageLevel,
  type BillingErrorInfo,
} from '../../../lib/billing';
import { useBilling } from './useBilling';

const levelTone = { ok: 'green', warning: 'yellow', critical: 'yellow', exhausted: 'red', unknown: 'gray' } as const;

export default function BillingUsagePage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { canManageBilling } = useBilling();
  const [usage, setUsage] = useState<UsageView | null>(null);
  const [error, setError] = useState<BillingErrorInfo | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setUsage(await billingApi.getUsage());
    } catch (e) {
      setError(parseBillingError(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <BillingErrorNotice error={error} canManageBilling={canManageBilling} onRetry={() => void load()} />;
  if (!usage) return <LoadingBlock />;

  const capacity = new Map(usage.capacity.map((m) => [m.featureKey, m]));
  const consumption = new Map(usage.consumption.map((m) => [m.featureKey, m]));
  const capacityKeys = [...new Set([...usage.capacity.map((m) => m.featureKey), ...EXPECTED_CAPACITY])];
  const consumptionKeys = [...new Set([...usage.consumption.map((m) => m.featureKey), ...EXPECTED_CONSUMPTION])];

  return (
    <div className="space-y-6">
      {usage.access.restricted ? (
        <BillingErrorNotice
          error={{ code: usage.access.level === 'none' ? 'BILLING_SUBSCRIPTION_REQUIRED' : 'BILLING_SUBSCRIPTION_INACTIVE', message: '' }}
          canManageBilling={canManageBilling}
        />
      ) : null}
      <SectionCard title={t('billing.usage.capacityTitle')} description={t('billing.usage.capacityDescription')}>
        <MetricTable>
          {capacityKeys.map((k) => (
            <CapacityRow key={k} featureKey={k} m={capacity.get(k)} locale={locale} />
          ))}
        </MetricTable>
      </SectionCard>
      <SectionCard
        title={t('billing.usage.consumptionTitle')}
        description={t('billing.usage.consumptionDescription', {
          start: formatDate(usage.currentPeriod?.start, locale),
          renew: formatDate(usage.allowancesRenewAt, locale),
        })}
      >
        <MetricTable showReserved>
          {consumptionKeys.map((k) => (
            <ConsumptionRow key={k} featureKey={k} m={consumption.get(k)} locale={locale} />
          ))}
        </MetricTable>
        <p className="mt-3 text-xs text-gray-500">{t('billing.usage.thresholdsHelp', { thresholds: usage.thresholds.join(' / ') })}</p>
      </SectionCard>
    </div>
  );
}

function MetricTable({ children, showReserved = false }: { children: ReactNode; showReserved?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead className="text-left text-xs uppercase text-gray-500">
          <tr>
            <th className="py-2 pr-4">{t('billing.usage.metric')}</th>
            <th className="py-2 pr-4">{t('billing.usage.used')}</th>
            {showReserved ? <th className="py-2 pr-4">{t('billing.usage.reserved')}</th> : null}
            <th className="py-2 pr-4">{t('billing.usage.limit')}</th>
            <th className="py-2 pr-4">{t('billing.usage.remaining')}</th>
            <th className="py-2 pr-4 w-40">%</th>
            <th className="py-2">{t('billing.usage.status')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">{children}</tbody>
      </table>
    </div>
  );
}

function Unavailable({ featureKey, cols, reason }: { featureKey: string; cols: number; reason: string }) {
  const { t } = useTranslation();
  return (
    <tr data-testid={`billing-metric-${featureKey}`}>
      <td className="py-2 pr-4">{t(featureLabelKey(featureKey), { defaultValue: featureKey })}</td>
      <td className="py-2 text-gray-500" colSpan={cols}>
        <Badge tone="gray">{t(`billing.usage.${reason}`)}</Badge>
      </td>
    </tr>
  );
}

function CapacityRow({ featureKey, m, locale }: { featureKey: string; m: CapacityMetric | undefined; locale: string }) {
  const { t } = useTranslation();
  if (!m) return <Unavailable featureKey={featureKey} cols={5} reason="notInPlan" />;
  if (m.used === null) {
    return (
      <tr data-testid={`billing-metric-${featureKey}`}>
        <td className="py-2 pr-4">{t(featureLabelKey(featureKey), { defaultValue: featureKey })}</td>
        <td className="py-2 pr-4">
          <Badge tone="gray">{t('billing.usage.notMeasured')}</Badge>
        </td>
        <td className="py-2 pr-4">{m.unlimited ? t('billing.usage.unlimited') : formatQuantity(m.limit, m.unit, locale)}</td>
        <td className="py-2 pr-4">—</td>
        <td className="py-2 pr-4" />
        <td className="py-2" />
      </tr>
    );
  }
  const pct = m.unlimited || m.limit === null ? null : m.limit === 0 ? (m.used > 0 ? 100 : null) : (m.used / m.limit) * 100;
  const level = m.overCapacity ? 'exhausted' : m.unlimited ? 'ok' : usageLevel(pct);
  return (
    <tr data-testid={`billing-metric-${featureKey}`}>
      <td className="py-2 pr-4">{t(featureLabelKey(featureKey), { defaultValue: featureKey })}</td>
      <td className="py-2 pr-4">{formatQuantity(m.used, m.unit, locale)}</td>
      <td className="py-2 pr-4">{m.unlimited ? t('billing.usage.unlimited') : formatQuantity(m.limit, m.unit, locale)}</td>
      <td className="py-2 pr-4">{m.unlimited ? '—' : formatQuantity(m.remaining, m.unit, locale)}</td>
      <td className="py-2 pr-4">
        <UsageMeter used={m.used} limit={m.limit} unlimited={m.unlimited} />
        {pct !== null ? <span className="text-xs text-gray-500">{Math.round(pct)}%</span> : null}
      </td>
      <td className="py-2">
        <Badge tone={levelTone[level]}>{m.overCapacity ? t('billing.usage.overCapacity') : t(`billing.usage.level.${level}`)}</Badge>
      </td>
    </tr>
  );
}

function ConsumptionRow({ featureKey, m, locale }: { featureKey: string; m: ConsumptionMetric | undefined; locale: string }) {
  const { t } = useTranslation();
  if (!m) return <Unavailable featureKey={featureKey} cols={6} reason="notInPlan" />;
  const level = m.unlimited ? 'ok' : usageLevel(m.percentUsed);
  const statusKey =
    m.threshold === 'included_exhausted_using_credits'
      ? 'usingCredits'
      : m.threshold === 'not_included'
        ? 'notIncluded'
        : `level.${level}`;
  return (
    <tr data-testid={`billing-metric-${featureKey}`}>
      <td className="py-2 pr-4">{t(featureLabelKey(featureKey), { defaultValue: featureKey })}</td>
      <td className="py-2 pr-4">{formatNumber(m.used, locale)}</td>
      <td className="py-2 pr-4">{formatNumber(m.reserved, locale)}</td>
      <td className="py-2 pr-4">{m.unlimited ? t('billing.usage.unlimited') : formatNumber(m.limit, locale)}</td>
      <td className="py-2 pr-4">{m.unlimited ? '—' : formatNumber(m.remaining, locale)}</td>
      <td className="py-2 pr-4">
        <UsageMeter used={m.used} limit={m.limit} unlimited={m.unlimited} reserved={m.reserved} percent={m.percentUsed} />
        {m.percentUsed !== null && !m.unlimited ? <span className="text-xs text-gray-500">{Math.round(m.percentUsed)}%</span> : null}
      </td>
      <td className="py-2">
        <Badge tone={m.restricted ? 'red' : levelTone[level]}>{t(`billing.usage.${statusKey}`)}</Badge>
      </td>
    </tr>
  );
}
