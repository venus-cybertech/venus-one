import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  Layers,
  Percent,
  RefreshCw,
  Sparkles,
  Tag,
  Ticket,
  Users,
} from 'lucide-react';
import { Award } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  getMembershipDaysRemaining,
  isMembershipCurrentlyActive,
} from '../services/membershipService';
import { validateOfferOnServer } from '../services/supabaseRepository';
import type {
  CustomerMembershipState,
  CustomerReferral,
  OfferCoupon,
  OfferItem,
  ReferralProgram,
  ServiceItem,
} from '../types/database';
import { HorizontalDragScroll } from './HorizontalDragScroll';

interface OffersPageProps {
  offers: OfferItem[];
  coupons: OfferCoupon[];
  services: ServiceItem[];
  referralProgram: ReferralProgram | null;
  referrals: CustomerReferral[];
  membershipState?: CustomerMembershipState | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenMembership?: () => void;
  onViewOfferDetails: (offer: OfferItem) => void;
  onApplyOfferQuick: (offer: OfferItem) => void;
  onApplyCouponToService: (coupon: OfferCoupon, service: ServiceItem) => void;
}

type OfferFilterTab =
  | 'all'
  | 'featured'
  | 'festive'
  | 'combo'
  | 'service_discount'
  | 'limited_time'
  | 'coupons'
  | 'referrals';

function computeOfferPricing(offer: OfferItem): {
  original: number;
  discount: number;
  finalPrice: number;
} {
  const original = offer.eligible_services.reduce(
    (sum, s) => sum + (s.service_fee ?? 0),
    0
  );
  if (offer.offer_type === 'combo' && offer.combo_price !== null && offer.combo_price !== undefined) {
    const discount = Math.max(0, original - offer.combo_price);
    return { original, discount, finalPrice: offer.combo_price };
  }
  let discount =
    offer.discount_type === 'percentage'
      ? (original * offer.discount_value) / 100
      : offer.discount_value;
  if (offer.max_discount && discount > offer.max_discount) {
    discount = offer.max_discount;
  }
  discount = Math.min(original, Math.round(discount));
  return { original, discount, finalPrice: Math.max(0, original - discount) };
}

export const OffersPage: React.FC<OffersPageProps> = ({
  offers,
  coupons,
  services,
  referralProgram,
  referrals,
  membershipState,
  loading,
  error,
  onRetry,
  onOpenMembership,
  onViewOfferDetails,
  onApplyOfferQuick,
  onApplyCouponToService,
}) => {
  const { profile, session, isDemoMode } = useAuth();
  const { tr, trStatus } = useLanguage();
  const hasActiveMembership = isMembershipCurrentlyActive(membershipState?.activeMembership);
  const membershipDaysLeft = getMembershipDaysRemaining(membershipState?.activeMembership);
  const walletBalance = Number(membershipState?.wallet?.token_balance ?? 0);
  const memPlan = membershipState?.plan;
  const [activeTab, setActiveTab] = useState<OfferFilterTab>('all');
  const [couponTab, setCouponTab] = useState<'available' | 'used' | 'expired'>('available');

  const [couponInput, setCouponInput] = useState('');
  const [selectedServiceIdForCoupon, setSelectedServiceIdForCoupon] = useState(
    services[0]?.id || ''
  );
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validatedCouponPreview, setValidatedCouponPreview] = useState<{
    coupon: OfferCoupon;
    service: ServiceItem;
    original: number;
    discount: number;
    finalAmount: number;
  } | null>(null);

  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const offerTabs: Array<{ id: OfferFilterTab; label: string }> = [
    { id: 'all', label: tr('All Offers', 'सर्व ऑफर्स', 'सभी ऑफर्स') },
    { id: 'featured', label: tr('Featured', 'विशेष', 'विशेष') },
    { id: 'festive', label: tr('Festive', 'सण-उत्सव', 'त्योहार विशेष') },
    { id: 'combo', label: tr('Combo Packages', 'कॉम्बो पॅकेजेस', 'कॉम्बो पैकेज') },
    { id: 'service_discount', label: tr('Service Discounts', 'सेवा सवलती', 'सेवा छूट') },
    { id: 'limited_time', label: tr('Limited-Time', 'मर्यादित कालावधी', 'सीमित समय') },
    { id: 'coupons', label: tr('Coupons & My Coupons', 'कूपन कोड्स', 'कूपन और मेरे कूपन') },
    { id: 'referrals', label: tr('Referral Rewards', 'रेफरल बक्षिसे', 'रेफरल पुरस्कार') },
  ];

  const getValidityText = (startIso: string, expiryIso: string): string => {
    const now = Date.now();
    const expiry = new Date(expiryIso).getTime();
    const diffDays = Math.ceil((expiry - now) / (1000 * 60 * 60 * 24));
    const dateStr = new Date(expiryIso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    if (new Date(startIso).getTime() > now) {
      return `${tr('Starts', 'सुरू', 'शुरू')} ${new Date(startIso).toLocaleDateString('en-IN')}`;
    }
    if (diffDays <= 1) return `${tr('Expires today', 'आज शेवटचा दिवस', 'आज अंतिम दिन')} (${dateStr})`;
    if (diffDays <= 7) return `${diffDays} ${tr('days left · Ends', 'दिवस शिल्लक · समाप्त', 'दिन शेष · समाप्त')} ${dateStr}`;
    return `${tr('Valid until', 'वैधता', 'वैधता')} ${dateStr}`;
  };

  const activeOffers = useMemo(() => {
    const now = Date.now();
    return offers.filter(
      (o) =>
        o.status === 'published' &&
        new Date(o.expiry_date).getTime() >= now &&
        (o.usage_limit === null || o.usage_limit === undefined || o.used_count < o.usage_limit)
    );
  }, [offers]);

  const featuredOffers = useMemo(
    () => activeOffers.filter((o) => o.is_featured || o.offer_type === 'featured'),
    [activeOffers]
  );
  const festiveOffers = useMemo(
    () => activeOffers.filter((o) => o.offer_type === 'festive'),
    [activeOffers]
  );
  const comboOffers = useMemo(
    () => activeOffers.filter((o) => o.offer_type === 'combo'),
    [activeOffers]
  );
  const serviceDiscounts = useMemo(
    () => activeOffers.filter((o) => o.offer_type === 'service_discount'),
    [activeOffers]
  );
  const limitedTimeOffers = useMemo(
    () => activeOffers.filter((o) => o.offer_type === 'limited_time'),
    [activeOffers]
  );

  const myCouponsFiltered = useMemo(() => {
    const now = Date.now();
    return coupons.filter((c) => {
      const status =
        c.customer_status ??
        (new Date(c.expiry_date).getTime() < now ? 'expired' : 'available');
      return status === couponTab;
    });
  }, [coupons, couponTab]);

  const myReferralCode = profile?.customer_code
    ? `VENUS-${profile.customer_code}`
    : 'VENUS-REF';

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedCode(text);
    window.setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleValidateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError(null);
    setValidatedCouponPreview(null);

    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError(tr('Please enter a coupon code.', 'कृपया कूपन कोड प्रविष्ट करा.', 'कृपया कूपन कोड दर्ज करें।'));
      return;
    }

    const targetService =
      services.find((s) => s.id === selectedServiceIdForCoupon) || services[0];
    if (!targetService) {
      setCouponError(
        tr('Select an active service to test coupon eligibility.', 'कूपन तपासण्यासाठी एक सेवा निवडा.', 'कूपन पात्रता जांचने के लिए एक सेवा चुनें।')
      );
      return;
    }

    if (isDemoMode) {
      const found = coupons.find((c) => c.coupon_code === code);
      if (!found) {
        setCouponError(
          tr('Invalid coupon code. Check spelling and try again.', 'अवैध कूपन कोड. कृपया कोड तपासा.', 'अमान्य कूपन कोड। कृपया स्पेलिंग जांचें और पुनः प्रयास करें।')
        );
        return;
      }
      if (!found.is_active || new Date(found.expiry_date).getTime() < Date.now()) {
        setCouponError(
          tr('This coupon code has expired or is no longer active.', 'हा कूपन कोड कालबाह्य झाला आहे.', 'यह कूपन कोड समाप्त हो गया है या अब सक्रिय नहीं है।')
        );
        return;
      }
      if (found.customer_status === 'used') {
        setCouponError(
          tr('This coupon has already been redeemed on your account.', 'हा कूपन कोड आपण आधीच वापरला आहे.', 'यह कूपन आपके खाते पर पहले ही उपयोग किया जा चुका है।')
        );
        return;
      }
      const orig = targetService.service_fee ?? 0;
      if (orig < found.min_order_amount) {
        setCouponError(
          tr(
            `Minimum service value of ₹${found.min_order_amount.toLocaleString('en-IN')} required for ${code}.`,
            `${code} साठी किमान ₹${found.min_order_amount.toLocaleString('en-IN')} सेवा शुल्क आवश्यक आहे.`,
            `${code} के लिए न्यूनतम ₹${found.min_order_amount.toLocaleString('en-IN')} सेवा शुल्क आवश्यक है।`
          )
        );
        return;
      }
      let disc =
        found.discount_type === 'percentage'
          ? (orig * found.discount_value) / 100
          : found.discount_value;
      if (found.max_discount && disc > found.max_discount) disc = found.max_discount;
      disc = Math.min(orig, Math.round(disc));
      setValidatedCouponPreview({
        coupon: found,
        service: targetService,
        original: orig,
        discount: disc,
        finalAmount: Math.max(0, orig - disc),
      });
      return;
    }

    if (!session?.accessToken) {
      setCouponError(tr('Sign in required to validate coupon codes.', 'कूपन तपासण्यासाठी लॉगिन आवश्यक आहे.', 'कूपन कोड जांचने के लिए लॉगिन आवश्यक है।'));
      return;
    }

    setCouponValidating(true);
    try {
      const res = await validateOfferOnServer(
        { coupon_code: code, service_ids: [targetService.id] },
        session.accessToken
      );
      if (res.error || !res.data) {
        setCouponError(res.error ?? tr('Coupon is invalid or ineligible.', 'कूपन कोड अवैध किंवा अपात्र आहे.', 'कूपन अमान्य या अपात्र है।'));
        return;
      }
      const matchedCoupon: OfferCoupon = coupons.find((c) => c.coupon_code === code) ?? {
        id: res.data.coupon_id || code,
        coupon_code: code,
        title: res.data.title,
        discount_type: 'fixed',
        discount_value: res.data.discount_amount,
        min_order_amount: 0,
        per_customer_limit: 1,
        used_count: 0,
        start_date: new Date().toISOString(),
        expiry_date: new Date(Date.now() + 86400000).toISOString(),
        customer_eligibility: 'all',
        terms_conditions: '',
        is_active: true,
      };
      setValidatedCouponPreview({
        coupon: matchedCoupon,
        service: targetService,
        original: res.data.original_amount,
        discount: res.data.discount_amount,
        finalAmount: res.data.final_amount,
      });
    } finally {
      setCouponValidating(false);
    }
  };

  const showSection = (section: OfferFilterTab) =>
    activeTab === 'all' || activeTab === section;

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-[#F97316] text-white p-5 sm:p-6 shadow-[0_8px_24px_rgba(249,115,22,0.2)]">
        <h1 className="text-xl sm:text-2xl font-bold">
          {tr('Venus Offers & Rewards', 'व्हीनस ऑफर्स आणि बक्षिसे', 'व्हीनस ऑफर्स और पुरस्कार')}
        </h1>
        <p className="text-xs sm:text-sm text-orange-50 mt-1">
          {tr(
            'Festive deals, multi-service combo packages, verified coupon codes, and referral credits.',
            'सणासुदीच्या सवलती, मल्टी-सर्व्हिस कॉम्बो पॅकेजेस, कूपन कोड्स आणि रेफरल बोनस.',
            'त्योहार ऑफर्स, मल्टी-सर्विस कॉम्बो पैकेज, सत्यापित कूपन कोड और रेफरल बोनस।'
          )}
        </p>
      </div>

      {/* VENUS ONE Annual Membership Banner */}
      <div className="rounded-2xl bg-[#0B1E3D] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#F97316] text-white flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#F97316]">
              {hasActiveMembership
                ? tr('Annual Membership Active', 'वार्षिक सदस्यत्व सक्रिय', 'वार्षिक सदस्यता सक्रिय')
                : tr('Single Annual Plan · ₹999 / 365 Days', 'एकमेव वार्षिक प्लॅन · ₹९९९ / ३६५ दिवस', 'एकल वार्षिक प्लान · ₹999 / 365 दिन')}
            </p>
            <h2 className="text-sm sm:text-base font-bold mt-0.5">
              {memPlan?.plan_name || 'VENUS ONE Annual Membership'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {hasActiveMembership
                ? tr(
                    `10% extra discount on Venus service charges active · Token Wallet: ₹${walletBalance.toLocaleString('en-IN')} (${membershipDaysLeft} days left)`,
                    `व्हीनस सेवा शुल्कावर अतिरिक्त १०% सवलत सक्रिय · टोकन वॉलेट: ₹${walletBalance.toLocaleString('en-IN')} (${membershipDaysLeft} दिवस शिल्लक)`,
                    `व्हीनस सेवा शुल्क पर अतिरिक्त 10% छूट सक्रिय · टोकन वॉलेट: ₹${walletBalance.toLocaleString('en-IN')} (${membershipDaysLeft} दिन शेष)`
                  )
                : tr(
                    'Get ₹999 Token Wallet + 10% discount on eligible Venus service charges + exclusive combo & festive offers.',
                    '₹९९९ टोकन वॉलेट + पात्र व्हीनस सेवा शुल्कावर १०% सवलत + खास कॉम्बो आणि सण-उत्सव ऑफर्स मिळवा.',
                    '₹999 टोकन वॉलेट + पात्र व्हीनस सेवा शुल्क पर 10% छूट + विशेष कॉम्बो और त्योहार ऑफर्स पाएं।'
                  )}
            </p>
          </div>
        </div>
        {onOpenMembership && (
          <button
            type="button"
            onClick={onOpenMembership}
            className="min-h-[42px] shrink-0 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            {hasActiveMembership
              ? tr('View Wallet & Pass', 'वॉलेट व पास पहा', 'वॉलेट और पास देखें')
              : tr('Activate for ₹999', '₹९९९ मध्ये सक्रिय करा', '₹999 में सक्रिय करें')}
          </button>
        )}
      </div>

      <HorizontalDragScroll role="tablist" aria-label={tr('Offers sections', 'ऑफर्स विभाग', 'ऑफर्स अनुभाग')}>
        {offerTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#F97316] text-white shadow-xs'
                : 'bg-white border border-slate-200 text-[#0B1E3D] hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </HorizontalDragScroll>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-center justify-between gap-3 text-sm text-red-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{tr('Retry', 'पुन्हा प्रयत्न करा', 'पुनः प्रयास करें')}</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-2xl bg-white border border-slate-100 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* 1. FEATURED OFFERS */}
          {showSection('featured') && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#F97316]" />
                <h2 className="text-lg font-bold text-[#0B1E3D]">
                  {tr('Featured Offers', 'विशेष ऑफर्स', 'विशेष ऑफर्स')}
                </h2>
              </div>

              {featuredOffers.length === 0 ? (
                <div className="rounded-2xl bg-white p-6 border border-slate-100 text-xs text-slate-500">
                  {tr('No featured offers active right now.', 'सध्या कोणतीही विशेष ऑफर सक्रिय नाही.', 'अभी कोई विशेष ऑफर सक्रिय नहीं है।')}
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {featuredOffers.map((offer) => {
                    const pricing = computeOfferPricing(offer);
                    return (
                      <article
                        key={offer.id}
                        className="rounded-3xl bg-[#0B1E3D] text-white overflow-hidden shadow-md flex flex-col justify-between"
                      >
                        {offer.banner_url && (
                          <img
                            src={offer.banner_url}
                            alt={offer.title}
                            className="w-full h-36 object-cover"
                            referrerPolicy="no-referrer"
                          />
                        )}
                        <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-[#F97316]">
                                {offer.festive_tag || tr('Featured Offer', 'विशेष ऑफर', 'विशेष ऑफर')} ·{' '}
                                {getValidityText(offer.start_date, offer.expiry_date)}
                              </p>
                              {offer.members_only && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/15 text-orange-200">
                                  {tr('Annual Members Only', 'फक्त वार्षिक सदस्यांसाठी', 'केवल वार्षिक सदस्यों के लिए')}
                                </span>
                              )}
                            </div>
                            <h3 className="text-xl font-bold mt-1">{offer.title}</h3>
                            {offer.subtitle && (
                              <p className="text-sm text-orange-200 font-medium mt-0.5">
                                {offer.subtitle}
                              </p>
                            )}
                            <p className="text-xs text-slate-300 mt-2 line-clamp-2">
                              {offer.description}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                            <div>
                              {pricing.original > 0 && (
                                <p className="text-xs text-slate-300 tabular-nums">
                                  <span className="line-through mr-2">
                                    ₹{pricing.original.toLocaleString('en-IN')}
                                  </span>
                                  <span className="text-lg font-extrabold text-white">
                                    ₹{pricing.finalPrice.toLocaleString('en-IN')}
                                  </span>
                                </p>
                              )}
                              {pricing.discount > 0 && (
                                <p className="text-xs font-semibold text-emerald-300 tabular-nums">
                                  {tr('Save', 'बचत', 'बचत')} ₹{pricing.discount.toLocaleString('en-IN')}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => onViewOfferDetails(offer)}
                              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] cursor-pointer"
                            >
                              <span>{tr('View Offer Details', 'ऑफर तपशील पहा', 'ऑफर विवरण देखें')}</span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 2. FESTIVE OFFERS */}
          {showSection('festive') && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Gift className="w-5 h-5 text-[#F97316]" />
                <h2 className="text-lg font-bold text-[#0B1E3D]">
                  {tr('Festive Offers', 'सण-उत्सव ऑफर्स', 'त्योहार ऑफर्स')}
                </h2>
              </div>

              {festiveOffers.length === 0 ? (
                <div className="rounded-2xl bg-white p-6 border border-slate-100 text-xs text-slate-500">
                  {tr('No seasonal or festive campaigns active right now.', 'सध्या कोणतीही सण-उत्सव ऑफर सक्रिय नाही.', 'अभी कोई मौसमी या त्योहार ऑफर सक्रिय नहीं है।')}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {festiveOffers.map((offer) => {
                    const pricing = computeOfferPricing(offer);
                    return (
                      <div
                        key={offer.id}
                        className="rounded-2xl bg-white p-5 border border-orange-100 shadow-[0_2px_12px_rgba(11,30,61,0.05)] flex flex-col justify-between gap-4"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[#F97316]">
                              {offer.festive_tag || tr('Festive Offer', 'उत्सव ऑफर', 'त्योहार ऑफर')} ·{' '}
                              {getValidityText(offer.start_date, offer.expiry_date)}
                            </p>
                            {offer.members_only && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                                {tr('Members Only', 'फक्त सदस्यांसाठी', 'केवल सदस्यों के लिए')}
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-bold text-[#0B1E3D] mt-1">{offer.title}</h3>
                          <p className="text-xs text-slate-600 mt-1">{offer.description}</p>
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                          <div className="tabular-nums">
                            {pricing.original > 0 && (
                              <p className="text-xs text-slate-400 line-through">
                                ₹{pricing.original.toLocaleString('en-IN')}
                              </p>
                            )}
                            <p className="text-base font-extrabold text-[#0B1E3D]">
                              {pricing.original > 0
                                ? `₹${pricing.finalPrice.toLocaleString('en-IN')}`
                                : offer.discount_type === 'percentage'
                                ? `${offer.discount_value}% ${tr('OFF', 'सूट', 'छूट')}`
                                : `₹${offer.discount_value} ${tr('OFF', 'सूट', 'छूट')}`}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onViewOfferDetails(offer)}
                            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] cursor-pointer"
                          >
                            <span>{tr('View Offer Details', 'ऑफर तपशील पहा', 'ऑफर विवरण देखें')}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 3. COMBO OFFERS */}
          {showSection('combo') && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#F97316]" />
                <h2 className="text-lg font-bold text-[#0B1E3D]">
                  {tr('Combo Offers', 'कॉम्बो ऑफर्स', 'कॉम्बो ऑफर्स')}
                </h2>
              </div>

              {comboOffers.length === 0 ? (
                <div className="rounded-2xl bg-white p-6 border border-slate-100 text-xs text-slate-500">
                  {tr('No combo packages available right now.', 'सध्या कोणतेही कॉम्बो पॅकेजेस उपलब्ध नाहीत.', 'अभी कोई कॉम्बो पैकेज उपलब्ध नहीं है।')}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {comboOffers.map((offer) => {
                    const pricing = computeOfferPricing(offer);
                    return (
                      <div
                        key={offer.id}
                        className="rounded-2xl bg-white p-5 border border-slate-100 shadow-[0_2px_12px_rgba(11,30,61,0.05)] flex flex-col justify-between gap-4"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-medium text-slate-500">
                              {offer.eligible_services.length}{' '}
                              {tr('Services Bundled', 'सेवा एकत्रित', 'सेवाएं शामिल')} ·{' '}
                              {getValidityText(offer.start_date, offer.expiry_date)}
                            </p>
                            {offer.members_only && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                                {tr('Members Only', 'फक्त सदस्यांसाठी', 'केवल सदस्यों के लिए')}
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-bold text-[#0B1E3D] mt-0.5">
                            {offer.title}
                          </h3>
                          <ul className="mt-2.5 space-y-1 text-xs text-slate-600">
                            {offer.eligible_services.map((svc) => (
                              <li key={svc.id} className="flex items-center justify-between">
                                <span className="flex items-center gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>{svc.name}</span>
                                </span>
                                <span className="text-slate-400 tabular-nums">
                                  ₹{(svc.service_fee ?? 0).toLocaleString('en-IN')}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="rounded-xl bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="tabular-nums">
                            <p className="text-[11px] text-slate-400">
                              {tr('Individual Total:', 'एकूण स्वतंत्र किंमत:', 'कुल अलग मूल्य:')}{' '}
                              <span className="line-through">
                                ₹{pricing.original.toLocaleString('en-IN')}
                              </span>
                            </p>
                            <p className="text-lg font-extrabold text-[#F97316]">
                              {tr('Combo', 'कॉम्बो', 'कॉम्बो')} ₹{pricing.finalPrice.toLocaleString('en-IN')}
                            </p>
                            <p className="text-[11px] font-bold text-emerald-700">
                              {tr('You save', 'आपली बचत', 'आपकी बचत')} ₹{pricing.discount.toLocaleString('en-IN')}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onViewOfferDetails(offer)}
                              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0B1E3D] hover:bg-slate-100 cursor-pointer"
                            >
                              {tr('Details', 'तपशील', 'विवरण')}
                            </button>
                            {offer.members_only && !hasActiveMembership && onOpenMembership ? (
                              <button
                                type="button"
                                onClick={onOpenMembership}
                                className="min-h-[42px] rounded-xl bg-[#0B1E3D] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                              >
                                {tr('Unlock Combo', 'कॉम्बो अनलॉक करा', 'कॉम्बो अनलॉक करें')}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onApplyOfferQuick(offer)}
                                className="min-h-[42px] rounded-xl bg-[#F97316] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] cursor-pointer"
                              >
                                {tr('Select Combo', 'कॉम्बो निवडा', 'कॉम्बो चुनें')}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 4. SERVICE DISCOUNTS */}
          {showSection('service_discount') && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Percent className="w-5 h-5 text-[#F97316]" />
                <h2 className="text-lg font-bold text-[#0B1E3D]">
                  {tr('Service Discounts', 'सेवा सवलती', 'सेवा छूट')}
                </h2>
              </div>

              {serviceDiscounts.length === 0 ? (
                <div className="rounded-2xl bg-white p-6 border border-slate-100 text-xs text-slate-500">
                  {tr('No individual service discounts active right now.', 'सध्या कोणत्याही वैयक्तिक सेवा सवलती सक्रिय नाहीत.', 'अभी कोई व्यक्तिगत सेवा छूट सक्रिय नहीं है।')}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {serviceDiscounts.map((offer) => {
                    const pricing = computeOfferPricing(offer);
                    return (
                      <div
                        key={offer.id}
                        className="rounded-2xl bg-white p-5 border border-slate-100 shadow-xs flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#F97316]">
                            {offer.discount_type === 'percentage'
                              ? `${offer.discount_value}% ${tr('OFF', 'सूट', 'छूट')}`
                              : `${tr('Flat', 'थेट', 'सीधी')} ₹${offer.discount_value} ${tr('OFF', 'सूट', 'छूट')}`}
                          </p>
                          <h3 className="text-sm sm:text-base font-bold text-[#0B1E3D] mt-0.5 truncate">
                            {offer.title}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {offer.eligible_services.map((s) => s.name).join(', ')}
                          </p>
                          {pricing.original > 0 && (
                            <p className="text-xs mt-2 tabular-nums">
                              <span className="line-through text-slate-400 mr-2">
                                ₹{pricing.original.toLocaleString('en-IN')}
                              </span>
                              <span className="font-extrabold text-[#0B1E3D]">
                                ₹{pricing.finalPrice.toLocaleString('en-IN')}
                              </span>
                              <span className="text-emerald-700 font-semibold ml-2">
                                ({tr('Save', 'बचत', 'बचत')} ₹{pricing.discount.toLocaleString('en-IN')})
                              </span>
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onViewOfferDetails(offer)}
                          className="min-h-[42px] shrink-0 rounded-xl bg-[#F97316] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] cursor-pointer"
                        >
                          {tr('View Details', 'तपशील पहा', 'विवरण देखें')}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 5. LIMITED-TIME OFFERS */}
          {showSection('limited_time') && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-[#F97316]" />
                <h2 className="text-lg font-bold text-[#0B1E3D]">
                  {tr('Limited-Time Offers', 'मर्यादित कालावधीच्या ऑफर्स', 'सीमित समय के ऑफर्स')}
                </h2>
              </div>

              {limitedTimeOffers.length === 0 ? (
                <div className="rounded-2xl bg-white p-6 border border-slate-100 text-xs text-slate-500">
                  {tr(
                    'No limited-time offers active right now. Expired offers are automatically hidden.',
                    'सध्या कोणत्याही मर्यादित कालावधीच्या ऑफर्स सक्रिय नाहीत.',
                    'अभी कोई सीमित समय का ऑफर सक्रिय नहीं है। समाप्त ऑफर्स स्वतः हट जाते हैं।'
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {limitedTimeOffers.map((offer) => {
                    const pricing = computeOfferPricing(offer);
                    return (
                      <div
                        key={offer.id}
                        className="rounded-2xl bg-white p-5 border border-amber-200 shadow-xs flex flex-col justify-between gap-3"
                      >
                        <div>
                          <p className="text-xs font-bold text-amber-700 tabular-nums">
                            {getValidityText(offer.start_date, offer.expiry_date)}
                          </p>
                          <h3 className="text-base font-bold text-[#0B1E3D] mt-1">{offer.title}</h3>
                          <p className="text-xs text-slate-600 mt-1">{offer.description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                          <span className="text-xs font-bold text-[#0B1E3D] tabular-nums">
                            {pricing.original > 0
                              ? `₹${pricing.finalPrice.toLocaleString('en-IN')} (${tr('Save', 'बचत', 'बचत')} ₹${pricing.discount})`
                              : offer.subtitle}
                          </span>
                          <button
                            type="button"
                            onClick={() => onViewOfferDetails(offer)}
                            className="min-h-[40px] rounded-xl bg-[#0B1E3D] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                          >
                            {tr('View Offer', 'ऑफर पहा', 'ऑफर देखें')}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 6. COUPON CODES + 8. MY COUPONS */}
          {showSection('coupons') && (
            <section className="space-y-5">
              <div className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-100 shadow-xs space-y-4">
                <div className="flex items-center gap-2">
                  <Ticket className="w-5 h-5 text-[#F97316]" />
                  <h2 className="text-lg font-bold text-[#0B1E3D]">
                    {tr('Validate Coupon Code', 'कूपन कोड तपासा', 'कूपन कोड जांचें')}
                  </h2>
                </div>

                <form onSubmit={handleValidateCoupon} className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-5">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      {tr('Select Service', 'सेवा निवडा', 'सेवा चुनें')}
                    </label>
                    <select
                      value={selectedServiceIdForCoupon}
                      onChange={(e) => setSelectedServiceIdForCoupon(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#0B1E3D]"
                    >
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} (₹{(s.service_fee ?? 0).toLocaleString('en-IN')})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-5">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      {tr('Coupon Code', 'कूपन कोड', 'कूपन कोड')}
                    </label>
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder={tr('Enter code (e.g. VENUS100)', 'कोड टाका (उदा. VENUS100)', 'कोड दर्ज करें (जैसे VENUS100)')}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-mono uppercase text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2 flex items-end">
                    <button
                      type="submit"
                      disabled={couponValidating}
                      className="w-full min-h-[44px] rounded-xl bg-[#F97316] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] disabled:opacity-60 cursor-pointer"
                    >
                      {couponValidating
                        ? tr('Checking...', 'तपासत आहे...', 'जांच हो रही है...')
                        : tr('Validate', 'तपासा', 'जांचें')}
                    </button>
                  </div>
                </form>

                {couponError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 flex items-start gap-2 text-xs text-red-800">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{couponError}</span>
                  </div>
                )}

                {validatedCouponPreview && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1 text-xs">
                      <p className="font-bold text-emerald-900">
                        {tr('Coupon', 'कूपन', 'कूपन')} {validatedCouponPreview.coupon.coupon_code}{' '}
                        {tr('Eligible for', 'लागू सेवा:', 'लागू सेवा:')} {validatedCouponPreview.service.name}
                      </p>
                      <p className="text-emerald-800 tabular-nums">
                        {tr('Original:', 'मूळ:', 'मूल मूल्य:')} ₹{validatedCouponPreview.original.toLocaleString('en-IN')} ·{' '}
                        {tr('Discount:', 'सवलत:', 'छूट:')} −₹{validatedCouponPreview.discount.toLocaleString('en-IN')} ·{' '}
                        <strong>
                          {tr('Final Payable:', 'अंतिम रक्कम:', 'अंतिम देय राशि:')} ₹
                          {validatedCouponPreview.finalAmount.toLocaleString('en-IN')}
                        </strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onApplyCouponToService(
                          validatedCouponPreview.coupon,
                          validatedCouponPreview.service
                        )
                      }
                      className="min-h-[42px] rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      {tr('Continue with Coupon', 'कूपनसह पुढे जा', 'कूपन के साथ आगे बढ़ें')}
                    </button>
                  </div>
                )}
              </div>

              {/* 8. MY COUPONS */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Tag className="w-5 h-5 text-[#F97316]" />
                    <h2 className="text-lg font-bold text-[#0B1E3D]">
                      {tr('My Coupons', 'माझी कूपन्स', 'मेरे कूपन')}
                    </h2>
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                    {(['available', 'used', 'expired'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setCouponTab(st)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                          couponTab === st
                            ? 'bg-white text-[#0B1E3D] shadow-xs'
                            : 'text-slate-500 hover:text-[#0B1E3D]'
                        }`}
                      >
                        {trStatus(st)}
                      </button>
                    ))}
                  </div>
                </div>

                {myCouponsFiltered.length === 0 ? (
                  <div className="rounded-2xl bg-white p-6 border border-slate-100 text-xs text-slate-500">
                    {tr('No coupons found in this category.', 'या विभागात कोणतेही कूपन आढळले नाही.', 'इस श्रेणी में कोई कूपन नहीं मिला।')}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {myCouponsFiltered.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-2xl bg-white p-4 border border-slate-100 shadow-xs flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-mono text-sm font-extrabold text-[#F97316]">
                              {c.coupon_code}
                            </p>
                            <h3 className="text-sm font-bold text-[#0B1E3D] mt-0.5">{c.title}</h3>
                            {c.description && (
                              <p className="text-xs text-slate-500 mt-0.5">{c.description}</p>
                            )}
                          </div>
                          {couponTab === 'available' && (
                            <button
                              type="button"
                              onClick={() => {
                                handleCopy(c.coupon_code);
                                setCouponInput(c.coupon_code);
                              }}
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
                            >
                              {copiedCode === c.coupon_code ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>{tr('Copied', 'कॉपी केले', 'कॉपी हुआ')}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>{tr('Use Code', 'कोड वापरा', 'कोड उपयोग करें')}</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 border-t border-slate-100 pt-2 flex justify-between gap-2">
                          <span>
                            {c.terms_conditions || tr('Standard coupon terms apply.', 'मानक कूपन अटी लागू.', 'मानक कूपन शर्तें लागू।')}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {new Date(c.expiry_date).toLocaleDateString('en-IN')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 7. REFERRAL REWARDS */}
          {showSection('referrals') && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#F97316]" />
                <h2 className="text-lg font-bold text-[#0B1E3D]">
                  {tr('Referral Rewards', 'रेफरल बक्षिसे', 'रेफरल पुरस्कार')}
                </h2>
              </div>

              <div className="rounded-3xl bg-white p-5 sm:p-6 border border-slate-100 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-bold text-[#0B1E3D]">
                      {referralProgram?.title || tr('Venus One Referral Program', 'व्हीनस वन रेफरल योजना', 'व्हीनस वन रेफरल योजना')}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1">
                      {referralProgram?.description ||
                        tr(
                          'Share your customer referral code. Rewards are tracked once your referred friend completes an eligible service.',
                          'आपला ग्राहक रेफरल कोड शेअर करा. आपल्या मित्राने पहिली सेवा पूर्ण केल्यावर आपल्याला बक्षीस मिळते.',
                          'अपना ग्राहक रेफरल कोड साझा करें। आपके मित्र द्वारा पहली पात्र सेवा पूरी करने पर पुरस्कार जुड़ता है।'
                        )}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-orange-50 border border-orange-200 px-4 py-3 flex items-center gap-3 shrink-0">
                    <div>
                      <p className="text-[10px] font-semibold text-slate-500">
                        {tr('Your Referral Code', 'आपला रेफरल कोड', 'आपका रेफरल कोड')}
                      </p>
                      <p className="text-sm font-mono font-extrabold text-[#0B1E3D]">
                        {myReferralCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(myReferralCode)}
                      className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-[#F97316] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#EA580C] cursor-pointer"
                    >
                      {copiedCode === myReferralCode ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copiedCode === myReferralCode ? tr('Copied', 'कॉपी केले', 'कॉपी हुआ') : tr('Copy', 'कॉपी करा', 'कॉपी करें')}
                      </span>
                    </button>
                  </div>
                </div>

                {referralProgram?.terms_conditions && (
                  <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3">
                    <strong>{tr('Terms & Eligibility:', 'अटी व पात्रता:', 'शर्तें और पात्रता:')}</strong>{' '}
                    {referralProgram.terms_conditions}
                  </p>
                )}

                <div>
                  <h4 className="text-xs font-bold text-[#0B1E3D] mb-2">
                    {tr('Your Referral Reward Status', 'आपली रेफरल बक्षीस स्थिती', 'आपकी रेफरल पुरस्कार स्थिति')}
                  </h4>
                  {referrals.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      {tr(
                        'No referrals recorded yet. Share your code above to invite friends.',
                        'अद्याप कोणतेही रेफरल नोंदवलेले नाहीत. वरील कोड शेअर करून मित्रांना आमंत्रित करा.',
                        'अभी तक कोई रेफरल दर्ज नहीं हुआ है। मित्रों को आमंत्रित करने के लिए ऊपर दिया गया कोड साझा करें।'
                      )}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl">
                      {referrals.map((ref) => (
                        <div
                          key={ref.id}
                          className="p-3.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-[#0B1E3D]">
                              {ref.referred_name || tr('Referred Customer', 'रेफर केलेला ग्राहक', 'रेफर किए गए ग्राहक')}
                            </p>
                            <p className="text-[11px] text-slate-400 tabular-nums">
                              {new Date(ref.created_at).toLocaleDateString('en-IN')}
                            </p>
                          </div>
                          <div className="text-right tabular-nums">
                            <p className="font-bold text-[#0B1E3D]">
                              ₹{ref.reward_amount.toLocaleString('en-IN')}
                            </p>
                            <p
                              className={`text-[11px] font-bold capitalize ${
                                ref.reward_status === 'credited'
                                  ? 'text-emerald-700'
                                  : ref.reward_status === 'expired'
                                  ? 'text-red-600'
                                  : 'text-amber-700'
                              }`}
                            >
                              {trStatus(ref.reward_status)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
