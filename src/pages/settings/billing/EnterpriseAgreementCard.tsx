import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../../../components/Button';
import { billingApi } from '../../../api/billingApi';
import { parseBillingError, type BillingErrorInfo } from '../../../lib/billing';
import BillingErrorNotice from '../../../components/billing/BillingErrorNotice';
import Badge from '../../../components/ui/Badge';
import { Field, SectionCard } from '../../../components/billing/BillingBits';
import type { AgreementView } from '../../../api/billingApi';
import { featureLabelKey, formatDate, formatMoney, formatNumber } from '../../../lib/billing';

/** Negotiated value as stored by Nexa: {"limit": n} or {"unlimited": true}; booleans/other shapes show no value. */
function entitlementValue(valueJson: string): { limit?: number; unlimited?: boolean } {
  try {
    const v = JSON.parse(valueJson) as { limit?: unknown; unlimited?: unknown };
    if (v.unlimited === true) return { unlimited: true };
    return typeof v.limit === 'number' ? { limit: v.limit } : {};
  } catch {
    return {};
  }
}

/** Customer-visible negotiated agreement. Read only: changes go through the account manager. */
export default function EnterpriseAgreementCard({ agreement }: { agreement: AgreementView }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const cur = agreement.agreement.currency;
  const promo = agreement.promotion;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<BillingErrorInfo | null>(null);
  const pending = agreement.activation?.pending === true;
  const activate = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { url } = await billingApi.startAgreementCheckout();
      window.location.assign(url);
    } catch (e) {
      setError(parseBillingError(e));
      setBusy(false);
    }
  };
  const interval = t(`billing.interval.short_${agreement.agreement.interval}`, { defaultValue: agreement.agreement.interval });

  return (
    <SectionCard title={t('billing.enterprise.title')} description={t('billing.enterprise.description')}>
      <div data-testid="billing-enterprise">
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t('billing.enterprise.agreement')}>{agreement.agreement.name ?? '—'}</Field>
          <Field label={t('billing.enterprise.contract')}>
            {agreement.agreement.contractStartsAt || agreement.agreement.contractEndsAt
              ? `${formatDate(agreement.agreement.contractStartsAt, locale)} – ${formatDate(agreement.agreement.contractEndsAt, locale)}`
              : '—'}
          </Field>
          <Field label={t('billing.enterprise.currentTotal')}>
            <span data-testid="billing-enterprise-current">
              {formatMoney(agreement.current.totalMinor, cur, locale)} / {interval}
            </span>
          </Field>
          <Field label={t('billing.enterprise.standardPrice')}>
            {formatMoney(agreement.current.subtotalMinor, cur, locale)} / {interval}
          </Field>
        </dl>

        {promo.status !== 'none' ? (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900" data-testid="billing-enterprise-promo">
            <Badge tone="green">{t(`billing.enterprise.promoStatus.${promo.status}`, { defaultValue: promo.status })}</Badge>{' '}
            {promo.permanent
              ? t('billing.enterprise.promoPermanent', { amount: formatMoney(promo.promotionalTotalMinor, cur, locale) })
              : pending
                ? t('billing.enterprise.promoUntilPending', {
                    amount: formatMoney(promo.promotionalTotalMinor, cur, locale),
                    after: formatMoney(promo.postPromotionTotalMinor, cur, locale),
                    date: formatDate(promo.endsAt, locale),
                  })
                : t('billing.enterprise.promoUntil', {
                  amount: formatMoney(promo.promotionalTotalMinor, cur, locale),
                  after: formatMoney(promo.postPromotionTotalMinor, cur, locale),
                  date: formatDate(promo.endsAt, locale),
                  count: promo.remainingCycles ?? 0,
                })}
          </div>
        ) : null}

        <h4 className="mt-6 text-sm font-semibold text-dark-text">{t('billing.enterprise.lineItems')}</h4>
        <div className="mt-2 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="py-2 pr-4">{t('billing.enterprise.item')}</th>
                <th className="py-2 pr-4">{t('billing.enterprise.quantity')}</th>
                <th className="py-2 pr-4">{t('billing.enterprise.unitPrice')}</th>
                <th className="py-2">{t('billing.enterprise.amount')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {agreement.items.map((i, idx) => (
                <tr key={`${i.description}-${idx}`}>
                  <td className="py-2 pr-4">{i.description}</td>
                  <td className="py-2 pr-4">{i.quantity}</td>
                  <td className="py-2 pr-4">{formatMoney(i.unitAmountMinor, cur, locale)}</td>
                  <td className="py-2">{formatMoney(i.amountMinor, cur, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {agreement.transitions.length > 0 ? (
          <>
            <h4 className="mt-6 text-sm font-semibold text-dark-text">{t(pending ? 'billing.enterprise.upcomingEstimated' : 'billing.enterprise.upcoming')}</h4>
            <ul className="mt-2 space-y-1 text-sm text-gray-700" data-testid="billing-enterprise-transitions">
              {agreement.transitions.map((tr, idx) => (
                <li key={`${tr.at}-${idx}`}>
                  {formatDate(tr.at, locale)} · {t(`billing.enterprise.transition.${tr.kind}`, { defaultValue: tr.kind })} →{' '}
                  {formatMoney(tr.totalAfterMinor, cur, locale)} / {interval}
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {agreement.negotiatedEntitlements.length > 0 ? (
          <>
            <h4 className="mt-6 text-sm font-semibold text-dark-text">{t('billing.enterprise.negotiated')}</h4>
            <ul className="mt-2 flex flex-wrap gap-2">
              {agreement.negotiatedEntitlements.map((e) => {
                const short = e.featureKey.replace(/^[a-z]+\./, '');
                const v = entitlementValue(e.valueJson);
                const value = v.unlimited ? t('billing.usage.unlimited') : v.limit !== undefined ? formatNumber(v.limit, locale) : null;
                return (
                  <li key={e.featureKey}>
                    <Badge tone="purple">
                      {t(featureLabelKey(short), { defaultValue: short })}
                      {value ? `: ${value}` : ''}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}

        <p className="mt-4 text-xs text-gray-500" data-testid="billing-enterprise-dates-note">
          {t(pending ? 'billing.enterprise.datesNotePending' : 'billing.enterprise.datesNote')}
        </p>

        {pending ? (
          <div className="mt-6 rounded-lg border border-primary/30 bg-primary/5 p-4" data-testid="billing-enterprise-activate">
            {error ? <BillingErrorNotice error={error} onRetry={() => setError(null)} /> : null}
            <p className="mb-3 text-sm text-gray-700">{t('billing.enterprise.activateHelp')}</p>
            {agreement.activation?.canActivate ? (
              <Button onClick={() => void activate()} disabled={busy}>
                {t('billing.enterprise.activate')}
              </Button>
            ) : (
              <p className="text-sm text-gray-600">{t('billing.enterprise.activateByManager')}</p>
            )}
          </div>
        ) : null}

        <p className="mt-6 text-sm text-gray-600">{t('billing.enterprise.contactManager')}</p>
      </div>
    </SectionCard>
  );
}
