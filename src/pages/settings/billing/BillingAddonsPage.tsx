import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../../../components/Button';
import Modal from '../../../components/Modal';
import Badge from '../../../components/ui/Badge';
import BillingErrorNotice from '../../../components/billing/BillingErrorNotice';
import { EmptyState, LoadingBlock, SectionCard } from '../../../components/billing/BillingBits';
import { billingApi, type AddonPreview, type CatalogAddon, type OrgAddon } from '../../../api/billingApi';
import { featureLabelKey, formatDate, formatMoney, formatNumber, newIdempotencyKey, parseBillingError, type BillingErrorInfo } from '../../../lib/billing';
import { useBilling } from './useBilling';

export default function BillingAddonsPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { account, canManageBilling } = useBilling();
  const [addons, setAddons] = useState<CatalogAddon[] | null>(null);
  const [active, setActive] = useState<OrgAddon[]>([]);
  const [error, setError] = useState<BillingErrorInfo | null>(null);
  const [editing, setEditing] = useState<CatalogAddon | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [o, mine] = await Promise.all([billingApi.getUpgradeOptions(), billingApi.getOrgAddons().catch(() => [] as OrgAddon[])]);
      // Only published recurring add-ons (one-time AI packages live under AI Credits).
      setAddons((o.catalog.addons ?? []).filter((a) => a.kind === 'recurring'));
      setActive(mine ?? []);
    } catch (e) {
      setError(parseBillingError(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <BillingErrorNotice error={error} canManageBilling={canManageBilling} onRetry={() => void load()} />;
  if (!addons) return <LoadingBlock />;

  const sub = account?.subscription;
  const interval = sub?.price?.interval ?? null;
  const managed = !!sub && (sub.billingMode !== 'stripe' || sub.plan.isCustom);
  const canChange = canManageBilling && !!sub && !managed && ['active', 'trialing'].includes(sub.status) && !sub.pendingChange;

  return (
    <div className="space-y-6">
      {done ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900" role="status">
          {t(`billing.addons.result.${done}`, { defaultValue: done })}
        </div>
      ) : null}
      <SectionCard title={t('billing.addons.title')} description={t('billing.addons.description')}>
        {addons.length === 0 ? (
          <EmptyState>{t('billing.addons.empty')}</EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {addons.map((a) => {
              const price = a.prices.find((p) => p.interval === interval) ?? null;
              const qty = active.find((x) => x.code === a.code)?.quantity ?? 0;
              return (
                <div key={a.code} className="flex flex-col rounded-lg border border-gray-200 p-5" data-testid={`billing-addon-${a.code}`}>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-semibold text-dark-text">{a.name}</h4>
                    {qty > 0 ? <Badge tone="blue">{t('billing.addons.active', { count: qty })}</Badge> : null}
                  </div>
                  {a.description ? <p className="mt-1 text-sm text-gray-600">{a.description}</p> : null}
                  <p className="mt-3 text-lg font-semibold">
                    {price ? `${formatMoney(price.amountMinor, price.currency, locale)} / ${t(`billing.interval.short_${price.interval}`)}` : '—'}
                  </p>
                  {!price ? <p className="text-xs text-amber-800">{t('billing.reasons.addon_interval_not_supported')}</p> : null}
                  {a.entitlements && Object.keys(a.entitlements).length > 0 ? (
                    <ul className="mt-2 text-xs text-gray-600">
                      {Object.entries(a.entitlements).map(([k, f]) => (
                        <li key={k}>
                          + {f.unlimited ? t('billing.usage.unlimited') : formatNumber(f.limit, locale)}{' '}
                          {t(featureLabelKey(k), { defaultValue: k })} {t('billing.addons.perUnit')}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="mt-auto pt-4">
                    {canChange && price ? (
                      <Button size="sm" variant="outline" onClick={() => setEditing(a)}>
                        {qty > 0 ? t('billing.addons.changeQuantity') : t('billing.addons.add')}
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {sub?.pendingChange && canManageBilling ? <p className="mt-4 text-sm text-amber-800">{t('billing.reasons.pending_plan_change')}</p> : null}
        {!canManageBilling ? <p className="mt-4 text-xs text-gray-500">{t('billing.actions.askAdmin')}</p> : null}
      </SectionCard>
      {editing ? (
        <AddonModal
          addon={editing}
          current={active.find((x) => x.code === editing.code)?.quantity ?? 0}
          onClose={() => setEditing(null)}
          onDone={async (status) => {
            setEditing(null);
            setDone(status);
            await load();
          }}
        />
      ) : null}
    </div>
  );
}

function AddonModal({
  addon,
  current,
  onClose,
  onDone,
}: {
  addon: CatalogAddon;
  current: number;
  onClose: () => void;
  onDone: (status: string) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const [quantity, setQuantity] = useState(current > 0 ? current : 1);
  const [preview, setPreview] = useState<AddonPreview | null>(null);
  const [error, setError] = useState<BillingErrorInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef(newIdempotencyKey('addon'));

  useEffect(() => {
    setPreview(null);
    setError(null);
    key.current = newIdempotencyKey('addon');
    const handle = window.setTimeout(() => {
      billingApi
        .previewAddon(addon.code, quantity)
        .then(setPreview)
        .catch((e) => setError(parseBillingError(e)));
    }, 300);
    return () => window.clearTimeout(handle);
  }, [addon.code, quantity]);

  const confirm = async () => {
    if (busy || !preview) return;
    setBusy(true);
    try {
      const r = (await billingApi.setRecurringAddon(addon.code, quantity, key.current)) as { status?: string };
      await onDone(r?.status ?? 'applied');
    } catch (e) {
      setError(parseBillingError(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={() => !busy && onClose()}
      title={addon.name}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={() => void confirm()} disabled={!preview || busy || preview.effective === 'unchanged'}>
            {busy ? t('billing.common.processing') : t('billing.addons.confirm')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-sm">
        <label className="block">
          <span className="text-gray-700">{t('billing.addons.quantity')}</span>
          <input
            type="number"
            min={0}
            max={100}
            value={quantity}
            onChange={(e) => setQuantity(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
            className="mt-1 block w-32 rounded-md border border-gray-300 px-3 py-2"
          />
        </label>
        {error ? <BillingErrorNotice error={error} canManageBilling /> : null}
        {!preview && !error ? <LoadingBlock /> : null}
        {preview ? (
          <dl className="space-y-2">
            <div className="flex justify-between">
              <dt className="text-gray-600">{t('billing.addons.unitPrice')}</dt>
              <dd>
                {formatMoney(preview.unitAmountMinor, preview.currency, locale)} / {t(`billing.interval.short_${preview.interval}`)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-600">{t('billing.addons.change')}</dt>
              <dd>
                {preview.currentQuantity} → {preview.quantity}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-600">{t('billing.preview.dueNow')}</dt>
              <dd className="font-semibold">{formatMoney(preview.amountDueNowMinor, preview.currency, locale)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-600">{t('billing.preview.effective')}</dt>
              <dd>{t(`billing.addons.effective.${preview.effective}`, { defaultValue: preview.effective })}</dd>
            </div>
            {preview.nextRenewalAt ? (
              <div className="flex justify-between">
                <dt className="text-gray-600">{t('billing.overview.nextBilling')}</dt>
                <dd>{formatDate(preview.nextRenewalAt, locale)}</dd>
              </div>
            ) : null}
            {preview.lines.length > 0 ? (
              <ul className="divide-y divide-gray-100 border-t border-gray-100 pt-2">
                {preview.lines.map((l, i) => (
                  <li key={i} className="flex justify-between gap-3 py-1">
                    <span className="text-gray-700">{l.description}</span>
                    <span>{formatMoney(l.amountMinor, preview.currency, locale)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </dl>
        ) : null}
      </div>
    </Modal>
  );
}
