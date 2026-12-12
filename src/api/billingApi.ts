import { apiClient } from '../lib/api';

/**
 * Customer subscription & billing API (NextHire backend → Nexa Billing).
 * The organization always comes from the session on the server. All amounts are minor units computed by the server:
 * the frontend only formats them, never calculates prices, proration or totals.
 */

export type EnforcementMode = 'Disabled' | 'ObserveOnly' | 'Enforced';
export type BillingPermissionState = 'granted' | 'denied' | 'unavailable' | 'reauth_required';

export interface NexaSubscription {
  id: string;
  product: string;
  plan: { key: string; name: string; tierRank: number; isCustom: boolean };
  price: { id: string; interval: 'month' | 'year' | string; currency: string; amountMinor: number } | null;
  status: string;
  billingMode: string;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: string | null;
  endedAt: string | null;
  trialEnd: string | null;
  pastDueSince: string | null;
  suspended: boolean;
  pendingChange: {
    priceId: string;
    planKey: string | null;
    planName: string | null;
    interval: string | null;
    amountMinor: number | null;
    effectiveAt: string | null;
  } | null;
  contract: { startsAt: string | null; endsAt: string | null } | null;
  updatedAt: string;
}

export interface BillingAccount {
  product: string;
  permission: BillingPermissionState;
  canManageBilling: boolean;
  enforcement: EnforcementMode;
  subscriptionState: 'ok' | 'unavailable' | 'reauth_required';
  subscription: NexaSubscription | null;
}

export interface AccessView {
  level: 'full' | 'restricted' | 'none' | string;
  reason: string | null;
  graceEndsAt: string | null;
  readOnly: boolean;
}

export interface SubscriptionSummary {
  product: string;
  plan: { key: string; name: string; interval: string | null } | null;
  status: string | null;
  access: AccessView;
  currentPeriod: { start: string; end: string } | null;
  enforcement: EnforcementMode;
}

export interface CapacityMetric {
  featureKey: string;
  used: number | null;
  limit: number | null;
  unlimited: boolean;
  remaining: number | null;
  overCapacity: boolean;
  unit: string | null;
}

export interface ConsumptionMetric {
  featureKey: string;
  used: number | null;
  reserved: number | null;
  limit: number | null;
  unlimited: boolean;
  remaining: number | null;
  percentUsed: number | null;
  threshold: string;
  restricted: boolean;
  purchasedCreditsAvailable: number | null;
  unit: string | null;
  resetPeriod: string | null;
}

export interface UsageView {
  product: string;
  currentPeriod: { start: string; end: string } | null;
  allowancesRenewAt: string | null;
  access: { level: string; restricted: boolean; reason: string | null };
  capacity: CapacityMetric[];
  consumption: ConsumptionMetric[];
  overCapacity: string[];
  thresholds: number[];
}

export interface CatalogFeature {
  type: 'boolean' | 'capacity' | 'consumption' | string;
  enabled: boolean;
  limit: number | null;
  unlimited: boolean;
  unit: string | null;
  rollout?: 'available' | 'beta' | 'planned' | string;
}

export interface CatalogPrice {
  interval: string;
  currency: string;
  amountMinor: number;
  version?: number;
  purchasable?: boolean;
}

export interface CatalogPlan {
  key: string;
  name: string;
  description: string | null;
  tierRank: number;
  trialDays: number;
  prices: CatalogPrice[];
  entitlements?: Record<string, CatalogFeature>;
  features?: Record<string, CatalogFeature>;
}

export interface CatalogAddon {
  code: string;
  name: string;
  description: string | null;
  kind: 'one_time_credit' | 'recurring' | string;
  creditType?: string | null;
  creditAmount?: number | null;
  validityMonths?: number | null;
  provisional?: boolean;
  requiresFeatureKey?: string | null;
  prices: CatalogPrice[];
  entitlements?: Record<string, CatalogFeature>;
}

export interface Catalog {
  code: string;
  name: string;
  description: string | null;
  plans: CatalogPlan[];
  addons: CatalogAddon[];
}

export interface UpgradeOptions {
  currentPlanKey: string | null;
  catalog: Catalog;
}

export interface ChangePreview {
  kind: 'upgrade' | 'downgrade' | string;
  /** immediately_after_payment | period_end */
  effectiveAt: string;
  effectiveDate: string | null;
  fromPlan: string;
  fromInterval: string | null;
  toPlan: string;
  toInterval: string;
  amountDueNowMinor: number | null;
  currency: string | null;
  lines: { description: string; amountMinor: number }[] | null;
}

export interface ChangeResult {
  kind: string;
  status: 'applied' | 'pending_payment' | 'scheduled' | string;
  effectiveAt?: string | null;
  message?: string;
}

export interface AiCreditGrant {
  id: string;
  creditType: string;
  source: string;
  originalAmount: number;
  remainingAmount: number;
  reservedAmount: number;
  status: string;
  grantedAt: string;
  expiresAt: string | null;
}

export interface AiCreditsView {
  period: { start: string; end: string } | null;
  included: { limit: number | null; unlimited: boolean; used: number; reserved: number; remaining: number | null } | null;
  purchased: { available: number; reserved: number; nextExpiry: string | null } | null;
  budgetBlocked: boolean;
  grants: AiCreditGrant[];
  byAgentAndOperation: { agentId: string | null; operationKey: string; calls: number; tokens: number }[] | null;
  breakdownSince: string;
}

export interface Invoice {
  id: string;
  number: string | null;
  status: string | null;
  currency: string | null;
  amountDueMinor: number;
  amountPaidMinor: number;
  outstandingMinor: number;
  periodStart: string | null;
  periodEnd: string | null;
  createdAt: string | null;
  hostedInvoiceUrl: string | null;
  invoicePdfUrl: string | null;
}

export interface InvoicePage {
  items: Invoice[];
  page: number;
  pageSize: number;
  total: number;
  truncated: boolean;
}

export interface AgreementView {
  agreement: {
    name: string | null;
    productKey: string;
    interval: string;
    currency: string;
    status: string;
    activatedAt: string | null;
    contractStartsAt: string | null;
    contractEndsAt: string | null;
    billingEmail: string | null;
    planKey: string | null;
  };
  items: { description: string; kind: string; unitAmountMinor: number; quantity: number; amountMinor: number; addonCode: string | null }[];
  discounts: {
    description: string | null;
    type: string;
    amountOffMinor: number | null;
    percentOff: number | null;
    duration: string;
    cycles: number | null;
    effectiveFrom: string | null;
    effectiveUntil: string | null;
    status: string;
  }[];
  priceChanges: { effectiveAt: string; appliesAt: string | null; status: string; items: { description: string; unitAmountMinor: number; quantity: number }[] }[];
  current: { cycle: number | null; periodStartsAt: string | null; periodEndsAt: string | null; subtotalMinor: number; discountMinor: number; totalMinor: number; projected?: boolean };
  promotion: {
    status: 'none' | 'pending_activation' | 'active' | 'scheduled' | 'ended' | string;
    startsAt: string | null;
    endsAt: string | null;
    permanent: boolean;
    promotionalTotalMinor: number | null;
    postPromotionTotalMinor: number | null;
    remainingCycles: number | null;
  };
  transitions: { at: string; kind: string; totalAfterMinor: number }[];
  negotiatedEntitlements: { featureKey: string; valueJson: string }[];
  effectiveEntitlements?: { featureKey: string; valueJson: string; negotiated: boolean }[];
  activation?: { pending: boolean; canActivate: boolean };
  billingDates?: { firstChargeOn: string; billingCycleStartsAt: string | null; contractDatesAreInformational: boolean };
}

export interface OrgAddon {
  code: string;
  name: string;
  kind: string | null;
  quantity: number;
  startsAt: string;
  endsAt: string | null;
}

export interface AddonPreview {
  addon: string;
  currentQuantity: number;
  quantity: number;
  interval: string;
  currency: string;
  unitAmountMinor: number;
  amountDueNowMinor: number;
  effective: 'immediately_after_payment' | 'immediately' | 'unchanged' | string;
  nextRenewalAt?: string | null;
  lines: { description: string; amountMinor: number }[];
}

export interface RedirectResult {
  checkoutId?: string | null;
  url: string;
}

const idem = (key: string) => ({ 'Idempotency-Key': key });

export const billingApi = {
  getAccount: () => apiClient.get<BillingAccount>('/billing/account'),
  getSubscriptionSummary: () => apiClient.get<SubscriptionSummary>('/billing/subscription'),
  getUsage: () => apiClient.get<UsageView>('/billing/usage'),
  getUpgradeOptions: () => apiClient.get<UpgradeOptions>('/billing/upgrade-options'),
  getAiCredits: () => apiClient.get<AiCreditsView>('/billing/ai-credits'),
  getInvoices: (params: { status?: string; page?: number; pageSize?: number }) => {
    const q = new URLSearchParams();
    if (params.status) q.set('status', params.status);
    q.set('page', String(params.page ?? 1));
    q.set('pageSize', String(params.pageSize ?? 10));
    return apiClient.get<InvoicePage>(`/billing/invoices?${q.toString()}`);
  },
  getAgreement: () => apiClient.get<{ agreement: AgreementView | null }>('/billing/agreement'),
  previewChange: (planKey: string, interval: string) =>
    apiClient.post<ChangePreview>('/billing/subscription/change/preview', { planKey, interval }),
  changePlan: (planKey: string, interval: string, idempotencyKey: string) =>
    apiClient.post<ChangeResult>('/billing/subscription/change', { planKey, interval }, false, idem(idempotencyKey)),
  cancelPendingChange: () => apiClient.delete<{ status: string }>('/billing/subscription/pending-change'),
  cancelSubscription: () => apiClient.post<{ status: string; effectiveAt: string | null }>('/billing/subscription/cancel'),
  reactivateSubscription: () => apiClient.post<{ status: string }>('/billing/subscription/reactivate'),
  setRecurringAddon: (code: string, quantity: number, idempotencyKey: string) =>
    apiClient.put<unknown>(`/billing/subscription/addons/${encodeURIComponent(code)}`, { quantity }, false, idem(idempotencyKey)),
  getOrgAddons: () => apiClient.get<OrgAddon[]>('/billing/addons'),
  previewAddon: (code: string, quantity: number) =>
    apiClient.post<AddonPreview>(`/billing/subscription/addons/${encodeURIComponent(code)}/preview`, { quantity }),
  startSubscriptionCheckout: (planKey: string, interval: string) =>
    apiClient.post<RedirectResult>('/billing/checkout/subscription', { planKey, interval }),
  startAddonCheckout: (addonCode: string, quantity: number) =>
    apiClient.post<RedirectResult>('/billing/checkout/addon', { addonCode, quantity }),
  startAgreementCheckout: () => apiClient.post<RedirectResult>('/billing/agreement/checkout'),
  openPortal: () => apiClient.post<RedirectResult>('/billing/portal'),
};
