import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { isMembershipCurrentlyActive } from '../services/membershipService';
import { validateOfferOnServer } from '../services/supabaseRepository';
import type { AppliedOfferSelection, CustomerMembershipState, OfferItem } from '../types/database';

interface OfferDetailsPageProps {
  offer: OfferItem;
  membershipState?: CustomerMembershipState | null;
  onOpenMembership?: () => void;
  onBack: () => void;
  onProceedWithOffer: (selection: AppliedOfferSelection) => void;
}

export const OfferDetailsPage: React.FC<OfferDetailsPageProps> = ({
  offer,
  membershipState,
  onOpenMembership,
  onBack,
  onProceedWithOffer,
}) => {
  const { session, isDemoMode } = useAuth();
  const { tr } = useLanguage();
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    offer.eligible_services[0]?.id || ''
  );
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasActiveMembership = isMembershipCurrentlyActive(membershipState?.activeMembership);
  const isMembersOnly = Boolean(offer.members_only || offer.eligibility_rules?.members_only);
  const lockedForNonMember = isMembersOnly && !hasActiveMembership;

  const isCombo = offer.offer_type === 'combo';
  const isExpired = new Date(offer.expiry_date).getTime() < Date.now();
  const isNotStarted = new Date(offer.start_date).getTime() > Date.now();
  const isLimitReached =
    offer.usage_limit !== null &&
    offer.usage_limit !== undefined &&
    offer.used_count >= offer.usage_limit;

  const selectedService =
    offer.eligible_services.find((s) => s.id === selectedServiceId) ||
    offer.eligible_services[0] ||
    null;

  const originalAmount = isCombo
    ? offer.eligible_services.reduce((sum, s) => sum + (s.service_fee ?? 0), 0)
    : selectedService?.service_fee ?? 0;

  let discountAmount = 0;
  if (isCombo && offer.combo_price !== null && offer.combo_price !== undefined) {
    discountAmount = Math.max(0, originalAmount - offer.combo_price);
  } else {
    discountAmount =
      offer.discount_type === 'percentage'
        ? (originalAmount * offer.discount_value) / 100
        : offer.discount_value;
    if (offer.max_discount && discountAmount > offer.max_discount) {
      discountAmount = offer.max_discount;
    }
    discountAmount = Math.min(originalAmount, Math.round(discountAmount));
  }
  const finalAmount = Math.max(0, originalAmount - discountAmount);

  const handleApplyOffer = async () => {
    setError(null);
    if (lockedForNonMember) {
      setError(
        tr(
          'This exclusive offer requires an active VENUS ONE Annual Membership (₹999 / 365 days).',
          'ही खास ऑफर फक्त सक्रिय व्हीनस वन वार्षिक सदस्यांसाठी (₹९९९ / ३६५ दिवस) उपलब्ध आहे.',
          'यह विशेष ऑफर केवल सक्रिय व्हीनस वन वार्षिक सदस्यों (₹999 / 365 दिन) के लिए उपलब्ध है।'
        )
      );
      return;
    }
    if (isExpired || isNotStarted || isLimitReached || offer.status !== 'published') {
      setError(
        tr('This offer is no longer active or eligible.', 'ही ऑफर आता सक्रिय किंवा लागू नाही.', 'यह ऑफर अब सक्रिय या पात्र नहीं है।')
      );
      return;
    }
    if (offer.eligible_services.length === 0) {
      setError(
        tr('No eligible services are linked to this offer yet.', 'या ऑफरशी अद्याप कोणत्याही सेवा जोडलेल्या नाहीत.', 'इस ऑफर से अभी कोई पात्र सेवा जुड़ी नहीं है।')
      );
      return;
    }

    const servicesForFlow = isCombo
      ? offer.eligible_services
      : selectedService
      ? [selectedService]
      : [];

    if (isDemoMode) {
      onProceedWithOffer({
        offer,
        services: servicesForFlow,
        original_amount: originalAmount,
        discount_amount: discountAmount,
        final_amount: finalAmount,
      });
      return;
    }

    if (!session?.accessToken) {
      setError(tr('Please sign in to verify offer eligibility.', 'ऑफर पात्रता तपासण्यासाठी लॉगिन करा.', 'ऑफर पात्रता जांचने के लिए कृपया लॉगिन करें।'));
      return;
    }

    setChecking(true);
    try {
      const res = await validateOfferOnServer(
        {
          offer_id: offer.id,
          service_ids: servicesForFlow.map((s) => s.id),
        },
        session.accessToken
      );

      if (res.error || !res.data) {
        setError(res.error ?? tr('Offer eligibility check failed.', 'ऑफर तपासणी अयशस्वी झाली.', 'ऑफर पात्रता जांच विफल रही।'));
        return;
      }

      onProceedWithOffer({
        offer,
        services: servicesForFlow,
        original_amount: res.data.original_amount,
        discount_amount: res.data.discount_amount,
        final_amount: res.data.final_amount,
      });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <button
        type="button"
        onClick={onBack}
        className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{tr('Back to Offers', 'ऑफर्सवर परत जा', 'ऑफर्स पर वापस जाएं')}</span>
      </button>

      <div className="rounded-3xl bg-white border border-slate-100 shadow-[0_8px_30px_rgba(11,30,61,0.08)] overflow-hidden">
        {offer.banner_url ? (
          <img
            src={offer.banner_url}
            alt={offer.title}
            className="w-full h-48 sm:h-56 object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="bg-[#0B1E3D] text-white p-6 sm:p-8">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F97316]">
              <Tag className="w-4 h-4" />
              <span>{offer.festive_tag || offer.offer_type.replace(/_/g, ' ')}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold mt-1">{offer.title}</h1>
            {offer.subtitle && <p className="text-sm text-orange-200 mt-1">{offer.subtitle}</p>}
          </div>
        )}

        <div className="p-6 sm:p-8 space-y-6">
          {offer.banner_url && (
            <div>
              <p className="text-xs font-semibold text-[#F97316] uppercase">
                {offer.festive_tag || offer.offer_type.replace(/_/g, ' ')}
              </p>
              <h1 className="text-2xl font-bold text-[#0B1E3D] mt-0.5">{offer.title}</h1>
            </div>
          )}

          <p className="text-sm text-slate-600 leading-relaxed">{offer.description}</p>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#F97316]" />
              <span>
                {tr('Valid:', 'वैधता:', 'वैधता:')} {new Date(offer.start_date).toLocaleDateString('en-IN')} –{' '}
                {new Date(offer.expiry_date).toLocaleDateString('en-IN')}
              </span>
            </span>
          </div>

          {/* Eligible Services */}
          <div>
            <h2 className="text-sm font-bold text-[#0B1E3D] mb-2.5">
              {isCombo
                ? tr('Services Included in Combo', 'कॉम्बोमध्ये समाविष्ट सेवा', 'कॉम्बो में शामिल सेवाएं')
                : tr('Eligible Service(s)', 'लागू सेवा', 'पात्र सेवाएं')}
            </h2>
            {offer.eligible_services.length === 0 ? (
              <p className="text-xs text-slate-500">
                {tr('No services attached.', 'कोणत्याही सेवा जोडलेल्या नाहीत.', 'कोई सेवा जुड़ी नहीं है।')}
              </p>
            ) : (
              <div className="space-y-2">
                {offer.eligible_services.map((svc) => {
                  const isPicked = isCombo || svc.id === selectedService?.id;
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      disabled={isCombo}
                      onClick={() => setSelectedServiceId(svc.id)}
                      className={`w-full text-left p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                        isPicked
                          ? 'border-[#F97316] bg-orange-50/50'
                          : 'border-slate-200 bg-white'
                      } ${isCombo ? 'cursor-default' : 'cursor-pointer'}`}
                    >
                      <span className="flex items-center gap-2 text-xs font-bold text-[#0B1E3D]">
                        <CheckCircle2
                          className={`w-4 h-4 ${isPicked ? 'text-[#F97316]' : 'text-slate-300'}`}
                        />
                        <span>{svc.name}</span>
                      </span>
                      <span className="text-xs font-semibold text-slate-600 tabular-nums">
                        ₹{(svc.service_fee ?? 0).toLocaleString('en-IN')}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pricing Breakdown */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">{tr('Original Price', 'मूळ किंमत', 'मूल मूल्य')}</span>
              <span className="font-semibold text-[#0B1E3D] tabular-nums">
                ₹{originalAmount.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>{tr('Discount Amount', 'सवलत रक्कम', 'छूट राशि')}</span>
              <span className="font-bold tabular-nums">
                − ₹{discountAmount.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 text-base font-extrabold text-[#0B1E3D]">
              <span>{tr('Final Payable Amount', 'अंतिम देय रक्कम', 'अंतिम देय राशि')}</span>
              <span className="text-[#F97316] tabular-nums">
                ₹{finalAmount.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Terms & Conditions */}
          <div className="rounded-2xl bg-slate-50 p-4 text-xs text-slate-600 space-y-1">
            <p className="font-bold text-[#0B1E3D] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#F97316]" />
              <span>{tr('Terms & Conditions', 'नियम व अटी', 'नियम व शर्तें')}</span>
            </p>
            <p className="leading-relaxed">
              {offer.terms_conditions ||
                tr(
                  'Offer validity and discount eligibility are verified on the server at submission.',
                  'अर्ज सादर करताना ऑफरची वैधता आणि सवलत पात्रता सर्व्हरवर तपासली जाते.',
                  'आवेदन जमा करते समय ऑफर की वैधता और छूट पात्रता सर्वर पर सत्यापित की जाती है।'
                )}
            </p>
          </div>

          {isMembersOnly && (
            <div
              className={`rounded-2xl p-4 border text-xs flex flex-wrap items-center justify-between gap-3 ${
                hasActiveMembership
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <span>
                {hasActiveMembership
                  ? tr(
                      'Unlocked via your VENUS ONE Annual Membership. Plus eligible 10% service-charge discount applies at checkout.',
                      'आपल्या व्हीनस वन वार्षिक सदस्यत्वामुळे ही ऑफर अनलॉक आहे. तसेच पात्र सेवा शुल्कावर १०% अतिरिक्त सवलत लागू होईल.',
                      'आपकी व्हीनस वन वार्षिक सदस्यता से यह ऑफर अनलॉक है। साथ ही पात्र सेवा शुल्क पर 10% अतिरिक्त छूट लागू होगी।'
                    )
                  : tr(
                      'Exclusive for VENUS ONE Annual Members (₹999 / 365 Days · includes ₹999 Token Wallet).',
                      'फक्त व्हीनस वन वार्षिक सदस्यांसाठी खास ऑफर (₹९९९ / ३६५ दिवस · ₹९९९ टोकन वॉलेटसह).',
                      'केवल व्हीनस वन वार्षिक सदस्यों के लिए विशेष ऑफर (₹999 / 365 दिन · ₹999 टोकन वॉलेट सहित)।'
                    )}
              </span>
              {!hasActiveMembership && onOpenMembership && (
                <button
                  type="button"
                  onClick={onOpenMembership}
                  className="rounded-xl bg-[#0B1E3D] text-white px-3.5 py-2 font-bold hover:bg-slate-800 cursor-pointer"
                >
                  {tr('Activate Membership', 'सदस्यत्व सक्रिय करा', 'सदस्यता सक्रिय करें')}
                </button>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50 p-3.5 flex items-start gap-2 text-xs text-red-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {lockedForNonMember && onOpenMembership ? (
            <button
              type="button"
              onClick={onOpenMembership}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1E3D] px-6 py-3 text-sm font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span>{tr('Activate Annual Membership to Unlock', 'ऑफर अनलॉक करण्यासाठी वार्षिक सदस्यत्व घ्या', 'ऑफर अनलॉक करने के लिए वार्षिक सदस्यता लें')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={checking || isExpired || isLimitReached}
              onClick={handleApplyOffer}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] px-6 py-3 text-sm font-semibold text-white hover:bg-[#EA580C] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <span>
                {isExpired
                  ? tr('Offer Expired', 'ऑफर संपली', 'ऑफर समाप्त')
                  : isLimitReached
                  ? tr('Offer Limit Reached', 'ऑफर मर्यादा पूर्ण', 'ऑफर सीमा पूर्ण')
                  : checking
                  ? tr('Checking Eligibility...', 'पात्रता तपासत आहे...', 'पात्रता जांची जा रही है...')
                  : tr('Apply Offer & Continue', 'ऑफर लागू करा आणि पुढे जा', 'ऑफर लागू करें और आगे बढ़ें')}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
