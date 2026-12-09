import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/Button';
import BillingErrorNotice from '../../../components/billing/BillingErrorNotice';
import { EmptyState, LoadingBlock, SectionCard } from '../../../components/billing/BillingBits';
import { billingApi, type InvoicePage } from '../../../api/billingApi';
import { formatDate, formatMoney, parseBillingError, type BillingErrorInfo } from '../../../lib/billing';
import { useBilling } from './useBilling';
import { usePortalRedirect } from './usePortalRedirect';

const STATUSES = ['', 'paid', 'open', 'void', 'uncollectible'] as const;
const tone = (s: string | null) => (s === 'paid' ? 'green' : s === 'open' ? 'yellow' : s === 'uncollectible' ? 'red' : 'gray');

export default function BillingInvoicesPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { canManageBilling, account } = useBilling();
  const [status, setStatus] = useState<string>('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<InvoicePage | null>(null);
  const [error, setError] = useState<BillingErrorInfo | null>(null);
  const portal = usePortalRedirect();

  const load = useCallback(async () => {
    setError(null);
    setData(null);
    try {
      setData(await billingApi.getInvoices({ status: status || undefined, page, pageSize: 10 }));
    } catch (e) {
      setError(parseBillingError(e));
    }
  }, [status, page]);

  useEffect(() => {
    if (canManageBilling) void load();
  }, [load, canManageBilling]);

  if (!account) return <LoadingBlock />;
  if (!canManageBilling) return <BillingErrorNotice error={{ code: 'BILLING_ADMIN_REQUIRED', message: '' }} />;

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <SectionCard
      title={t('billing.invoices.title')}
      description={t('billing.invoices.description')}
      actions={
        <>
          <select
            aria-label={t('billing.invoices.filter')}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s ? t(`billing.invoices.status.${s}`) : t('billing.invoices.allStatuses')}
              </option>
            ))}
          </select>
          {account.subscription ? (
            <Button size="sm" variant="outline" onClick={() => void portal.open()} disabled={portal.busy}>
              {t('billing.actions.managePayment')}
            </Button>
          ) : null}
        </>
      }
    >
      {portal.error ? <BillingErrorNotice error={portal.error} canManageBilling className="mb-4" /> : null}
      {error ? (
        <BillingErrorNotice error={error} canManageBilling onRetry={() => void load()} />
      ) : !data ? (
        <LoadingBlock />
      ) : data.items.length === 0 ? (
        <EmptyState>{t('billing.invoices.empty')}</EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm" data-testid="billing-invoices">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-2 pr-4">{t('billing.invoices.number')}</th>
                  <th className="py-2 pr-4">{t('billing.invoices.date')}</th>
                  <th className="py-2 pr-4">{t('billing.invoices.period')}</th>
                  <th className="py-2 pr-4">{t('billing.invoices.amount')}</th>
                  <th className="py-2 pr-4">{t('billing.invoices.paid')}</th>
                  <th className="py-2 pr-4">{t('billing.invoices.outstanding')}</th>
                  <th className="py-2 pr-4">{t('billing.usage.status')}</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.items.map((i) => (
                  <tr key={i.id}>
                    <td className="py-2 pr-4 font-medium">{i.number ?? '—'}</td>
                    <td className="py-2 pr-4">{formatDate(i.createdAt, locale)}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">
                      {formatDate(i.periodStart, locale)} – {formatDate(i.periodEnd, locale)}
                    </td>
                    <td className="py-2 pr-4">{formatMoney(i.amountDueMinor, i.currency, locale)}</td>
                    <td className="py-2 pr-4">{formatMoney(i.amountPaidMinor, i.currency, locale)}</td>
                    <td className="py-2 pr-4">{formatMoney(i.outstandingMinor, i.currency, locale)}</td>
                    <td className="py-2 pr-4">
                      <Badge tone={tone(i.status)}>{t(`billing.invoices.status.${i.status}`, { defaultValue: i.status ?? '—' })}</Badge>
                    </td>
                    <td className="py-2 whitespace-nowrap text-right">
                      {i.hostedInvoiceUrl ? (
                        <a href={i.hostedInvoiceUrl} target="_blank" rel="noopener noreferrer" className="mr-3 text-primary hover:underline">
                          {i.status === 'open' ? t('billing.invoices.pay') : t('billing.invoices.view')}
                        </a>
                      ) : null}
                      {i.invoicePdfUrl ? (
                        <a href={i.invoicePdfUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                          PDF
                        </a>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
            <span>{t('billing.invoices.pageOf', { page: data.page, pages, total: data.total })}</span>
            <span className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {t('billing.invoices.previous')}
              </Button>
              <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                {t('billing.invoices.next')}
              </Button>
            </span>
          </div>
          {data.truncated ? <p className="mt-2 text-xs text-gray-500">{t('billing.invoices.truncated')}</p> : null}
        </>
      )}
    </SectionCard>
  );
}
