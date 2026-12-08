import { useState } from 'react';
import { billingApi } from '../../../api/billingApi';
import { parseBillingError, type BillingErrorInfo } from '../../../lib/billing';

/** Opens the payment provider's portal (payment methods, billing details). The session is created by the backend. */
export function usePortalRedirect() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<BillingErrorInfo | null>(null);
  const open = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { url } = await billingApi.openPortal();
      window.location.assign(url);
    } catch (e) {
      setError(parseBillingError(e));
      setBusy(false);
    }
  };
  return { open, busy, error };
}
