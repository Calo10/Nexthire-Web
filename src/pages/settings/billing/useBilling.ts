import { useContext } from 'react';
import { BillingContext, type BillingState } from './billingState';

export function useBilling(): BillingState {
  const ctx = useContext(BillingContext);
  if (!ctx) throw new Error('useBilling must be used inside BillingProvider');
  return ctx;
}
