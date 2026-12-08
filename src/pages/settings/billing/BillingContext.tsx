import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { BillingContext } from './billingState';
import { billingApi, type BillingAccount, type SubscriptionSummary } from '../../../api/billingApi';
import { parseBillingError, type BillingErrorInfo } from '../../../lib/billing';

export function BillingProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<BillingAccount | null>(null);
  const [summary, setSummary] = useState<SubscriptionSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<BillingErrorInfo | null>(null);
  const [summaryError, setSummaryError] = useState<BillingErrorInfo | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [a, s] = await Promise.allSettled([billingApi.getAccount(), billingApi.getSubscriptionSummary()]);
    if (a.status === 'fulfilled') {
      setAccount(a.value);
      setError(null);
    } else {
      setError(parseBillingError(a.reason));
    }
    if (s.status === 'fulfilled') {
      setSummary(s.value);
      setSummaryError(null);
    } else {
      setSummaryError(parseBillingError(s.reason));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <BillingContext.Provider
      value={{ account, summary, loading, error, summaryError, canManageBilling: !!account?.canManageBilling, refresh }}
    >
      {children}
    </BillingContext.Provider>
  );
}
