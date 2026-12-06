import { NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Card from '../../../components/Card';
import BillingErrorNotice from '../../../components/billing/BillingErrorNotice';
import { BillingProvider } from './BillingContext';
import { useBilling } from './useBilling';

const SECTIONS = [
  { to: 'overview', key: 'overview' },
  { to: 'plans', key: 'plans' },
  { to: 'usage', key: 'usage' },
  { to: 'ai-credits', key: 'aiCredits' },
  { to: 'add-ons', key: 'addons' },
  { to: 'invoices', key: 'invoices' },
] as const;

function EnforcementNotice() {
  const { t } = useTranslation();
  const { account } = useBilling();
  if (!account || account.enforcement === 'Enforced') return null;
  // Never claim limits are enforced when the environment only observes them (or billing is disabled).
  return (
    <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900" data-testid="billing-enforcement-notice">
      {t(`billing.enforcement.${account.enforcement}`)}
    </div>
  );
}

function PermissionNotice() {
  const { t } = useTranslation();
  const { account } = useBilling();
  if (!account || account.permission === 'granted') return null;
  if (account.permission === 'reauth_required') {
    return <BillingErrorNotice error={{ code: 'BILLING_REAUTH_REQUIRED', message: '' }} />;
  }
  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700" data-testid="billing-readonly-notice">
      {account.permission === 'unavailable' ? t('billing.permission.unavailable') : t('billing.permission.readOnly')}
    </div>
  );
}

function BillingShell() {
  const { t } = useTranslation();
  const { error, loading, refresh } = useBilling();
  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h2 className="text-xl font-semibold text-dark-text mb-1">{t('billing.title')}</h2>
        <p className="text-gray-600 text-sm">{t('billing.description')}</p>
        <nav className="mt-4 flex gap-1 overflow-x-auto border-b border-gray-200" aria-label={t('billing.title')}>
          {SECTIONS.map((s) => (
            <NavLink
              key={s.to}
              to={s.to}
              className={({ isActive }) =>
                `whitespace-nowrap px-3 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                  isActive ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`
              }
            >
              {t(`billing.sections.${s.key}`)}
            </NavLink>
          ))}
        </nav>
      </Card>
      {error && !loading ? <BillingErrorNotice error={error} onRetry={() => void refresh()} /> : null}
      <EnforcementNotice />
      <PermissionNotice />
      <Outlet />
    </div>
  );
}

export default function BillingLayout() {
  return (
    <BillingProvider>
      <BillingShell />
    </BillingProvider>
  );
}
