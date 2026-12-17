import type {
  CustomerMembership,
  CustomerMembershipState,
  MembershipPayment,
  MembershipPlanConfig,
  MembershipStatus,
  MembershipWallet,
  ServiceItem,
  ServicePricingBreakdown,
  WalletTransaction,
} from '../types/database';
import { callEdgeFunction, getSupabaseClient } from './supabaseClient';
import type { RepositoryResult } from './supabaseRepository';

export const DEFAULT_ANNUAL_MEMBERSHIP_PLAN: MembershipPlanConfig = {
  id: 1,
  plan_name: 'VENUS ONE Annual Membership',
  tagline: 'All Services. One Pass. Maximum Savings.',
  price: 999,
  validity_days: 365,
  token_credit_amount: 999,
  service_discount_percent: 10,
  exclude_govt_fees: true,
  priority_support_enabled: true,
  priority_support_note: 'Priority Call Desk & WhatsApp Support for active Annual Members',
  benefits: [
    '₹999 credited to your Membership Token Wallet after verified payment',
    'Additional 10% discount on eligible Venus service charges',
    'Exclusive member-only combo offers & festive campaigns',
    'Priority customer support on Call Desk & WhatsApp',
  ],
  terms_conditions:
    'Valid for 365 days from payment verification. ₹999 token credit is unlocked strictly after payment verification and can be redeemed toward eligible Venus services. Tokens cannot be withdrawn as cash or transferred. The 10% member discount applies only to eligible Venus service charges and excludes government fees, statutory levies, third-party fees, and urgent surcharges. Expired memberships do not receive discounts or exclusive offers.',
  is_active: true,
};

export function isMembershipCurrentlyActive(
  membership: CustomerMembership | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!membership) return false;
  if (membership.status !== 'active') return false;
  if (!membership.expires_at) return false;
  return new Date(membership.expires_at).getTime() >= nowMs;
}

export function getEffectiveMembershipStatus(
  membership: CustomerMembership | null | undefined,
  nowMs = Date.now()
): MembershipStatus | 'none' {
  if (!membership) return 'none';
  if (membership.status === 'active' && membership.expires_at) {
    if (new Date(membership.expires_at).getTime() < nowMs) {
      return 'expired';
    }
  }
  return membership.status;
}

export function getMembershipDaysRemaining(
  membership: CustomerMembership | null | undefined,
  nowMs = Date.now()
): number {
  if (!isMembershipCurrentlyActive(membership, nowMs) || !membership?.expires_at) return 0;
  const diff = new Date(membership.expires_at).getTime() - nowMs;
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export function computeLocalPricingBreakdown(params: {
  service: ServiceItem | null | undefined;
  urgent?: boolean;
  offerDiscount?: number;
  membershipState?: CustomerMembershipState | null;
  useTokens?: boolean;
  requestedTokens?: number;
}): ServicePricingBreakdown {
  const { service, urgent = false, offerDiscount = 0, membershipState, useTokens = false, requestedTokens } = params;
  if (!service) {
    return {
      original_price: 0,
      govt_fee: 0,
      third_party_fee: 0,
      service_charge: 0,
      urgent_charge: 0,
      offer_discount: 0,
      membership_discount: 0,
      membership_discount_percent: 0,
      membership_discount_eligible: false,
      membership_active: false,
      token_redemption_eligible: false,
      max_tokens_usable: 0,
      tokens_used: 0,
      final_payable_amount: 0,
    };
  }

  const govtFee = Math.max(0, Number(service.govt_fee ?? 0));
  const thirdPartyFee = Math.max(0, Number(service.third_party_fee ?? 0));
  const rawServiceCharge = Number(service.service_charge ?? 0);
  const rawBaseFee = Number(service.service_fee ?? 0);
  const serviceCharge =
    rawServiceCharge > 0 ? rawServiceCharge : Math.max(0, rawBaseFee - govtFee - thirdPartyFee);
  const urgentCharge = urgent ? Math.max(0, Number(service.urgent_charge ?? 0)) : 0;

  // Base service total ensures Govt Fees + Third-Party Fees + Service Charge remain itemized
  const baseServiceTotal =
    rawBaseFee > 0 ? rawBaseFee : Math.max(0, govtFee + thirdPartyFee + serviceCharge);
  const originalPrice = Math.max(0, baseServiceTotal + urgentCharge);

  const safeOfferDiscount = Math.min(originalPrice, Math.max(0, Math.round(offerDiscount)));

  const activeMem = membershipState?.activeMembership ?? null;
  const membershipActive = isMembershipCurrentlyActive(activeMem);
  const membershipDiscountEligible = service.membership_discount_eligible !== false;
  const discountPct = membershipActive
    ? Number(activeMem?.discount_percent ?? membershipState?.plan?.service_discount_percent ?? 10)
    : Number(membershipState?.plan?.service_discount_percent ?? 10);

  let membershipDiscount = 0;
  if (membershipActive && membershipDiscountEligible && serviceCharge > 0 && discountPct > 0) {
    // Strictly 10% on Venus Service Charges ONLY (NEVER on govt_fee, third_party_fee, or total)
    const rawMemDisc = Math.round((serviceCharge * discountPct) / 100);
    const remainingNonStatutoryAfterOffer = Math.max(
      0,
      originalPrice - safeOfferDiscount - govtFee - thirdPartyFee - urgentCharge
    );
    membershipDiscount = Math.min(rawMemDisc, remainingNonStatutoryAfterOffer);
  }

  const amountAfterDiscounts = Math.max(0, originalPrice - safeOfferDiscount - membershipDiscount);
  const tokenEligible = service.token_redemption_eligible !== false;
  const availableTokens = Math.max(0, Math.floor(Number(membershipState?.wallet?.token_balance ?? 0)));
  const maxTokensUsable = tokenEligible ? Math.min(availableTokens, amountAfterDiscounts) : 0;

  let tokensUsed = 0;
  if (useTokens && maxTokensUsable > 0) {
    const desired =
      typeof requestedTokens === 'number' && !Number.isNaN(requestedTokens)
        ? Math.floor(requestedTokens)
        : maxTokensUsable;
    tokensUsed = Math.max(0, Math.min(desired, maxTokensUsable));
  }

  const finalPayableAmount = Math.max(0, amountAfterDiscounts - tokensUsed);

  return {
    original_price: originalPrice,
    govt_fee: govtFee,
    third_party_fee: thirdPartyFee,
    service_charge: serviceCharge,
    urgent_charge: urgentCharge,
    offer_discount: safeOfferDiscount,
    membership_discount: membershipDiscount,
    membership_discount_percent: discountPct,
    membership_discount_eligible: membershipDiscountEligible,
    membership_active: membershipActive,
    token_redemption_eligible: tokenEligible,
    max_tokens_usable: maxTokensUsable,
    tokens_used: tokensUsed,
    final_payable_amount: finalPayableAmount,
  };
}

export async function fetchCustomerMembershipState(
  customerId: string,
  accessToken: string
): Promise<RepositoryResult<CustomerMembershipState>> {
  const res = await callEdgeFunction<CustomerMembershipState>(
    'membership-ops',
    { action: 'get_my_membership_state' },
    accessToken
  );

  if (res.data && !res.error) {
    return { data: res.data, error: null };
  }

  // Read-only RLS-authorized fallback if Edge Function isn't deployed yet
  if (res.status === 0 || res.status === 404) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const [planRes, memRes, payRes, walletRes, txnRes] = await Promise.all([
        supabase.from('membership_plan_config').select('*').eq('id', 1).maybeSingle(),
        supabase
          .from('customer_memberships')
          .select('*')
          .eq('customer_id', customerId)
          .order('created_at', { ascending: false }),
        supabase
          .from('membership_payments')
          .select('*')
          .eq('customer_id', customerId)
          .order('created_at', { ascending: false }),
        supabase
          .from('membership_wallets')
          .select('*')
          .eq('customer_id', customerId)
          .maybeSingle(),
        supabase
          .from('wallet_transactions')
          .select('*')
          .eq('customer_id', customerId)
          .order('created_at', { ascending: false }),
      ]);

      // If migration hasn't been applied yet, return a safe inactive placeholder state without dummy tokens
      if (memRes.error && planRes.error) {
        return {
          data: {
            plan: DEFAULT_ANNUAL_MEMBERSHIP_PLAN,
            activeMembership: null,
            memberships: [],
            membershipPayments: [],
            wallet: {
              customer_id: customerId,
              token_balance: 0,
              total_credited: 0,
              total_debited: 0,
              updated_at: new Date().toISOString(),
            },
            walletTransactions: [],
          },
          error: null,
        };
      }

      const plan: MembershipPlanConfig = planRes.data
        ? {
            ...DEFAULT_ANNUAL_MEMBERSHIP_PLAN,
            ...(planRes.data as Partial<MembershipPlanConfig>),
            benefits: Array.isArray(planRes.data.benefits)
              ? (planRes.data.benefits as string[])
              : DEFAULT_ANNUAL_MEMBERSHIP_PLAN.benefits,
          }
        : DEFAULT_ANNUAL_MEMBERSHIP_PLAN;

      const memberships = ((memRes.data ?? []) as CustomerMembership[]).map((m) => {
        if (m.status === 'active' && m.expires_at && new Date(m.expires_at).getTime() < Date.now()) {
          return { ...m, status: 'expired' as MembershipStatus };
        }
        return m;
      });

      const activeMembership =
        memberships.find((m) => isMembershipCurrentlyActive(m)) ?? null;

      const wallet: MembershipWallet = walletRes.data
        ? (walletRes.data as MembershipWallet)
        : {
            customer_id: customerId,
            token_balance: 0,
            total_credited: 0,
            total_debited: 0,
            updated_at: new Date().toISOString(),
          };

      return {
        data: {
          plan,
          activeMembership,
          memberships,
          membershipPayments: (payRes.data ?? []) as MembershipPayment[],
          wallet,
          walletTransactions: (txnRes.data ?? []) as WalletTransaction[],
        },
        error: null,
      };
    }
  }

  return { data: null, error: res.error ?? 'Unable to load membership details.' };
}

export async function initiateMembershipPurchase(
  accessToken: string,
  payload: {
    payment_mode: 'online' | 'upi' | 'cash';
    upi_reference?: string;
    notes?: string;
  }
): Promise<RepositoryResult<{ membership: CustomerMembership; payment: MembershipPayment; message: string }>> {
  const res = await callEdgeFunction<{
    membership: CustomerMembership;
    payment: MembershipPayment;
    message: string;
  }>('membership-ops', { action: 'initiate_membership_purchase', ...payload }, accessToken);

  if (res.data && !res.error) {
    return { data: res.data, error: null };
  }

  return {
    data: null,
    error:
      res.error ??
      'Unable to register membership payment request. Please verify backend membership-ops function is deployed.',
  };
}

export async function previewServicePricingOnServer(
  accessToken: string,
  payload: {
    service_id: string;
    urgent?: boolean;
    offer_discount?: number;
    use_tokens?: boolean;
    requested_tokens?: number;
  }
): Promise<RepositoryResult<ServicePricingBreakdown>> {
  const res = await callEdgeFunction<ServicePricingBreakdown>(
    'membership-ops',
    { action: 'preview_service_pricing', ...payload },
    accessToken
  );
  if (res.data && !res.error) {
    return { data: res.data, error: null };
  }
  return { data: null, error: res.error ?? 'Failed to preview pricing.' };
}
