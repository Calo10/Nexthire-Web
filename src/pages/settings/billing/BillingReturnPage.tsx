import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Card from '../../../components/Card';
import Button from '../../../components/Button';
import { billingApi, type AiCreditsView, type BillingAccount } from '../../../api/billingApi';
import { parseBillingError, type BillingErrorInfo } from '../../../lib/billing';
import BillingErrorNotice from '../../../components/billing/BillingErrorNotice';
import { GRANT_BASELINE_KEY } from './billingKeys';

type Flow = 'subscription' | 'addon' | 'portal';
type Outcome = 'checking' | 'confirmed' | 'pending' | 'canceled' | 'failed' | 'returned';

const POLL_MS = 3000;
const MAX_POLLS = 10;

/**
 * Return point of hosted checkout and the payment portal. A redirect never activates anything: the page re-reads the
 * authoritative state from the backend (which only changes when Nexa confirms the payment) and polls a few times while pending.
 */
export default function BillingReturnPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const flow = (['subscription', 'addon', 'portal'].includes(params.get('flow') ?? '') ? params.get('flow') : 'subscription') as Flow;
  const result = params.get('result');
  const [outcome, setOutcome] = useState<Outcome>(result === 'canceled' ? 'canceled' : flow === 'portal' ? 'returned' : 'checking');
  const [error, setError] = useState<BillingErrorInfo | null>(null);
  const polls = useRef(0);
  const baseline = useRef<number | null>(null);

  const check = useCallback(async (): Promise<boolean> => {
    try {
      if (flow === 'subscription') {
        const a: BillingAccount = await billingApi.getAccount();
        const s = a.subscription;
        if (s && ['active', 'trialing'].includes(s.status)) return setOutcome('confirmed'), true;
        if (s && ['incomplete_expired', 'canceled'].includes(s.status)) return setOutcome('failed'), true;
        return false;
      }
      // Credits count as delivered only when Nexa has recorded a new grant after the payment was confirmed.
      const c: AiCreditsView = await billingApi.getAiCredits();
      if (baseline.current === null) {
        const stored = Number(sessionStorage.getItem(GRANT_BASELINE_KEY));
        baseline.current = Number.isFinite(stored) && sessionStorage.getItem(GRANT_BASELINE_KEY) !== null ? stored : c.grants.length;
      }
      if (c.grants.length > baseline.current) {
        sessionStorage.removeItem(GRANT_BASELINE_KEY);
        return setOutcome('confirmed'), true;
      }
      return false;
    } catch (e) {
      setError(parseBillingError(e));
      return true;
    }
  }, [flow]);

  useEffect(() => {
    if (outcome !== 'checking' && outcome !== 'pending') return;
    let timer: number | undefined;
    const run = async () => {
      const done = await check();
      polls.current += 1;
      if (done) return;
      if (polls.current >= MAX_POLLS) {
        setOutcome('pending');
        return;
      }
      timer = window.setTimeout(run, POLL_MS);
    };
    void run();
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = () => {
    polls.current = 0;
    setError(null);
    setOutcome('checking');
    void (async () => {
      for (let i = 0; i < MAX_POLLS; i++) {
        if (await check()) return;
        await new Promise((r) => window.setTimeout(r, POLL_MS));
      }
      setOutcome('pending');
    })();
  };

  const target = flow === 'addon' ? '/app/settings/billing/ai-credits' : '/app/settings/billing/overview';
  return (
    <div data-testid="billing-return">
    <Card className="mx-auto max-w-xl p-8 text-center">
      <h2 className="text-xl font-semibold text-dark-text">{t(`billing.return.${flow}.${outcome}.title`, { defaultValue: t(`billing.return.generic.${outcome}.title`) })}</h2>
      <p className="mt-2 text-sm text-gray-600" data-testid="billing-return-outcome" data-outcome={outcome}>
        {t(`billing.return.generic.${outcome}.description`)}
      </p>
      {outcome === 'checking' ? <div className="mx-auto mt-6 h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /> : null}
      {error ? <BillingErrorNotice error={error} className="mt-4 text-left" onRetry={refresh} /> : null}
      <div className="mt-6 flex justify-center gap-3">
        {outcome === 'pending' ? (
          <Button variant="outline" onClick={refresh}>
            {t('billing.actions.refreshStatus')}
          </Button>
        ) : null}
        <Link to={target}>
          <Button>{t('billing.return.continue')}</Button>
        </Link>
      </div>
    </Card>
    </div>
  );
}
