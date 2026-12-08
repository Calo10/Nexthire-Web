import { createContext } from 'react';
import type { BillingAccount, SubscriptionSummary } from '../../../api/billingApi';
import type { BillingErrorInfo } from '../../../lib/billing';

export type BillingState = {
  account: BillingAccount | null;
  summary: SubscriptionSummary | null;
  loading: boolean;
  error: BillingErrorInfo | null;
  summaryError: BillingErrorInfo | null;
  canManageBilling: boolean;
  refresh: () => Promise<void>;
};

export const BillingContext = createContext<BillingState | null>(null);
