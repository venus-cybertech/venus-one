import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Gift,
  Plus,
  Tag,
  TicketPercent,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DEMO_COUPONS, DEMO_OFFERS, DEMO_REFERRAL_PROGRAM } from '../services/demoStore';
import { callEdgeFunction, getSupabaseClient } from '../services/supabaseClient';
import type { OfferCoupon, OfferItem, OfferType, ReferralProgram, ServiceItem } from '../types/database';
import { ReasonConfirmModal } from './adminUtils';

/**
 * ADMIN PORTAL MODULE — OFFERS MANAGEMENT
 * Action buttons at top open clean modal dialogs; Published & Draft Offers remain rendered directly on the page.
 */
interface AdminOffersManagerProps {
  accessToken: string;
  services: ServiceItem[];
  isDemoMode?: boolean;
  onAuditLog?: (action: string, entityType: string, entityId: string, metadata?: Record<string, unknown>) => void;
}

type ActiveModal = 'offer' | 'coupon' | 'referral' | null;

export const AdminOffersManager: React.FC<AdminOffersManagerProps> = ({
  accessToken,
  services,
  isDemoMode = false,
  onAuditLog,
}) => {
  const { tr } = useLanguage();

  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [coupons, setCoupons] = useState<OfferCoupon[]>([]);
  const [redemptionCount, setRedemptionCount] = useState(0);
  const [conversionCount, setConversionCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [pendingDeleteOffer, setPendingDeleteOffer] = useState<OfferItem | null>(null);

  // Offer Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [offerType, setOfferType] = useState<OfferType>('festive');
  const [festiveTag, setFestiveTag] = useState('Diwali Special');
  const [bannerUrl, setBannerUrl] = useState('');
  const [discountType, setDiscountType] = useState<'fixed' | 'percentage'>('fixed');
  const [discountValue, setDiscountValue] = useState('200');
  const [comboPrice, setComboPrice] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 16));
  const [expiryDate, setExpiryDate] = useState(
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16)
  );
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [termsConditions, setTermsConditions] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [membersOnly, setMembersOnly] = useState(false);
  const [offerStatus, setOfferStatus] = useState<'draft' | 'published' | 'inactive'>('published');

  // Coupon Form State
  const [couponCode, setCouponCode] = useState('');
  const [couponTitle, setCouponTitle] = useState('');
  const [couponDiscountType, setCouponDiscountType] = useState<'fixed' | 'percentage'>('fixed');
  const [couponDiscountValue, setCouponDiscountValue] = useState('100');
  const [couponUsageLimit, setCouponUsageLimit] = useState('100');
  const [couponEligibility, setCouponEligibility] = useState<
    'all' | 'new_customers' | 'existing_customers'
  >('all');

  // Referral Config State
  const [referralProgram, setReferralProgram] = useState<ReferralProgram>(DEMO_REFERRAL_PROGRAM);

  const loadReports = useCallback(async () => {
    if (isDemoMode || !accessToken) {
      setOffers(DEMO_OFFERS);
      setCoupons(DEMO_COUPONS);
      setRedemptionCount(12);
      setConversionCount(19);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    const res = await callEdgeFunction<{
      offers: OfferItem[];
      redemptions: Array<Record<string, unknown>>;
      applications_with_offers: Array<Record<string, unknown>>;
    }>('admin-manage-offers', { action: 'get_reports' }, accessToken);

    setLoading(false);
    if (res.data) {
      setOffers(res.data.offers);
      setRedemptionCount(res.data.redemptions.length);
      setConversionCount(res.data.applications_with_offers.length);
    } else if (res.status === 0 || res.status === 404) {
      const supabase = getSupabaseClient();
      if (supabase) {
        const { data: offerRows, error: oErr } = await supabase
          .from('offers')
          .select('*')
          .order('created_at', { ascending: false });
        if (!oErr && offerRows) {
          setOffers(offerRows as OfferItem[]);
        } else {
          setError(res.error ?? tr('Failed to load offers.', 'ऑफर्स लोड करण्यात अयशस्वी.'));
        }
      }
    } else {
      setError(
        res.error ?? tr('Failed to load admin offers report.', 'ऑफर्स अहवाल लोड करण्यात अयशस्वी.')
      );
    }

    const supabase = getSupabaseClient();
    if (supabase) {
      const [{ data: cData }, { data: rData }] = await Promise.all([
        supabase.from('offer_coupons').select('*').order('created_at', { ascending: false }),
        supabase.from('referral_programs').select('*').eq('id', 1).maybeSingle(),
      ]);
      if (cData) setCoupons(cData as OfferCoupon[]);
      if (rData) setReferralProgram(rData as ReferralProgram);
    }
  }, [accessToken, isDemoMode, tr]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const resetOfferForm = () => {
    setEditingId(null);
    setTitle('');
    setSubtitle('');
    setDescription('');
    setOfferType('festive');
    setFestiveTag('Diwali Special');
    setBannerUrl('');
    setDiscountType('fixed');
    setDiscountValue('200');
    setComboPrice('');
    setSelectedServiceIds([]);
    setTermsConditions('');
    setIsFeatured(false);
    setMembersOnly(false);
    setOfferStatus('published');
  };

  const openEditOffer = (o: OfferItem) => {
    setEditingId(o.id);
    setTitle(o.title);
    setSubtitle(o.subtitle ?? '');
    setDescription(o.description);
    setOfferType(o.offer_type);
    setFestiveTag(o.festive_tag ?? '');
    setBannerUrl(o.banner_url ?? '');
    setDiscountType(o.discount_type);
    setDiscountValue(String(o.discount_value));
    setComboPrice(o.combo_price !== null && o.combo_price !== undefined ? String(o.combo_price) : '');
    setStartDate(o.start_date.slice(0, 16));
    setExpiryDate(o.expiry_date.slice(0, 16));
    setSelectedServiceIds((o.eligible_services ?? []).map((s) => s.id));
    setTermsConditions(o.terms_conditions ?? '');
    setIsFeatured(o.is_featured);
    setMembersOnly(Boolean(o.members_only || o.eligibility_rules?.members_only));
    setOfferStatus(o.status);
    setActiveModal('offer');
  };

  const handleBannerUpload = async (file: File | undefined) => {
    if (!file) return;
    if (isDemoMode) {
      setStatusMessage(
        tr('Banner selected in preview mode.', 'प्रीव्ह्यू मोडमध्ये बॅनर निवडला.')
      );
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const path = `banners/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const { error: upErr } = await supabase.storage.from('offer-banners').upload(path, file);
    if (upErr) {
      setError(`Banner upload failed: ${upErr.message}`);
      return;
    }
    const { data } = supabase.storage.from('offer-banners').getPublicUrl(path);
    setBannerUrl(data.publicUrl);
  };

  const handleSaveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (isDemoMode) {
      const eligible = services.filter((s) => selectedServiceIds.includes(s.id));
      const newOffer: OfferItem = {
        id: editingId || `offer-demo-${Date.now()}`,
        title: title.trim(),
        subtitle: subtitle.trim() || null,
        description: description.trim(),
        offer_type: offerType,
        festive_tag: festiveTag.trim() || null,
        banner_url: bannerUrl || null,
        discount_type: discountType,
        discount_value: Number(discountValue || 0),
        combo_price: offerType === 'combo' && comboPrice ? Number(comboPrice) : null,
        min_order_amount: 0,
        start_date: new Date(startDate).toISOString(),
        expiry_date: new Date(expiryDate).toISOString(),
        terms_conditions: termsConditions.trim(),
        is_featured: isFeatured,
        members_only: membersOnly,
        status: offerStatus,
        usage_limit: null,
        used_count: 0,
        eligible_services: eligible,
      };
      setOffers((prev) =>
        editingId ? prev.map((o) => (o.id === editingId ? newOffer : o)) : [newOffer, ...prev]
      );
      setStatusMessage(
        tr('Offer saved in preview mode.', 'प्रीव्ह्यू मोडमध्ये ऑफर जतन केली.')
      );
      resetOfferForm();
      setActiveModal(null);
      return;
    }

    const res = await callEdgeFunction(
      'admin-manage-offers',
      {
        action: 'upsert_offer',
        offer: {
          id: editingId,
          title,
          subtitle,
          description,
          offer_type: offerType,
          festive_tag: festiveTag,
          banner_url: bannerUrl || null,
          discount_type: discountType,
          discount_value: Number(discountValue || 0),
          combo_price: offerType === 'combo' && comboPrice ? Number(comboPrice) : null,
          start_date: new Date(startDate).toISOString(),
          expiry_date: new Date(expiryDate).toISOString(),
          terms_conditions: termsConditions,
          is_featured: isFeatured,
          members_only: membersOnly,
          status: offerStatus,
        },
        service_ids: selectedServiceIds,
      },
      accessToken
    );

    if (res.error) {
      setError(res.error);
      return;
    }
    setStatusMessage(tr('Offer saved successfully.', 'ऑफर यशस्वीरित्या जतन केली.'));
    resetOfferForm();
    setActiveModal(null);
    loadReports();
  };

  const handleToggleStatus = async (offerId: string, nextStatus: 'published' | 'inactive') => {
    if (isDemoMode) {
      setOffers((prev) =>
        prev.map((o) => (o.id === offerId ? { ...o, status: nextStatus } : o))
      );
      onAuditLog?.('offer_status_changed', 'offer', offerId, { status: nextStatus });
      return;
    }
    const res = await callEdgeFunction(
      'admin-manage-offers',
      { action: 'set_offer_status', offer_id: offerId, status: nextStatus },
      accessToken
    );
    if (res.error) setError(res.error);
    else {
      onAuditLog?.('offer_status_changed', 'offer', offerId, { status: nextStatus });
      loadReports();
    }
  };

  const handleDeleteOffer = async (offer: OfferItem, reason: string) => {
    if (isDemoMode) {
      setOffers((prev) => prev.filter((o) => o.id !== offer.id));
      onAuditLog?.('offer_deleted', 'offer', offer.id, { title: offer.title, reason });
      setStatusMessage(tr('Offer deleted.', 'ऑफर हटवली.', 'ऑफर हटाया गया।'));
      return;
    }
    const res = await callEdgeFunction(
      'admin-manage-offers',
      { action: 'delete_offer', offer_id: offer.id, reason },
      accessToken
    );
    if (res.error) setError(res.error);
    else {
      onAuditLog?.('offer_deleted', 'offer', offer.id, { title: offer.title, reason });
      setStatusMessage(tr('Offer deleted.', 'ऑफर हटवली.', 'ऑफर हटाया गया।'));
      loadReports();
    }
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (isDemoMode) {
      const code = couponCode.trim().toUpperCase();
      setCoupons((prev) => [
        {
          id: `coupon-demo-${Date.now()}`,
          coupon_code: code,
          title: couponTitle.trim(),
          discount_type: couponDiscountType,
          discount_value: Number(couponDiscountValue || 0),
          min_order_amount: 0,
          usage_limit: Number(couponUsageLimit || 100),
          per_customer_limit: 1,
          used_count: 0,
          start_date: new Date(startDate).toISOString(),
          expiry_date: new Date(expiryDate).toISOString(),
          customer_eligibility: couponEligibility,
          terms_conditions: termsConditions,
          is_active: true,
          customer_status: 'available',
        },
        ...prev,
      ]);
      setStatusMessage(
        tr(`Coupon ${code} saved in preview.`, `कूपन ${code} प्रीव्ह्यूमध्ये जतन केले.`)
      );
      setCouponCode('');
      setCouponTitle('');
      setActiveModal(null);
      return;
    }

    const res = await callEdgeFunction(
      'admin-manage-offers',
      {
        action: 'upsert_coupon',
        coupon: {
          coupon_code: couponCode,
          title: couponTitle,
          discount_type: couponDiscountType,
          discount_value: Number(couponDiscountValue || 0),
          usage_limit: Number(couponUsageLimit || 100),
          customer_eligibility: couponEligibility,
          start_date: new Date(startDate).toISOString(),
          expiry_date: new Date(expiryDate).toISOString(),
          terms_conditions: termsConditions,
          is_active: true,
        },
      },
      accessToken
    );
    if (res.error) setError(res.error);
    else {
      setStatusMessage(
        tr(`Coupon ${couponCode.toUpperCase()} saved.`, `कूपन ${couponCode.toUpperCase()} जतन केले.`)
      );
      setCouponCode('');
      setCouponTitle('');
      setActiveModal(null);
      loadReports();
    }
  };

  const handleSaveReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (isDemoMode) {
      setStatusMessage(
        tr(
          'Referral reward program updated in preview.',
          'रेफरल बक्षीस कार्यक्रम प्रीव्ह्यूमध्ये अद्ययावत केला.'
        )
      );
      setActiveModal(null);
      return;
    }

    const res = await callEdgeFunction(
      'admin-manage-offers',
      { action: 'upsert_referral_program', referral: referralProgram },
      accessToken
    );
    if (res.error) setError(res.error);
    else {
      setStatusMessage(
        tr('Referral reward program updated.', 'रेफरल बक्षीस कार्यक्रम अद्ययावत केला.')
      );
      setActiveModal(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Stats */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0B1E3D]">
            {tr('Offers & Promotions Manager', 'ऑफर्स आणि प्रमोशन व्यवस्थापन')}
          </h2>
          <p className="text-xs text-slate-500">
            {tr(
              'Create festive campaigns, combo packages, coupon codes, and referral rewards.',
              'सण विशेष मोहीम, कॉम्बो पॅकेजेस, कूपन कोड आणि रेफरल बक्षिसे तयार करा.'
            )}
          </p>
        </div>
        <div className="flex items-center gap-4 rounded-2xl bg-white border border-slate-200 px-4 py-2.5 text-xs tabular-nums">
          <BarChart3 className="w-4 h-4 text-[#F97316]" />
          <span>
            {tr('Offers', 'ऑफर्स')}: <strong>{offers.length}</strong>
          </span>
          <span>
            {tr('Redemptions', 'वापर')}: <strong>{redemptionCount}</strong>
          </span>
          <span>
            {tr('Converted Apps', 'रूपांतरित अर्ज')}: <strong>{conversionCount}</strong>
          </span>
        </div>
      </header>

      {/* Top Action Buttons */}
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => {
            resetOfferForm();
            setActiveModal('offer');
          }}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] px-4 py-2 text-xs font-bold text-white whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{tr('Create Offer / Combo Package', 'ऑफर / कॉम्बो पॅकेज तयार करा')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('coupon')}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#0B1E3D] hover:bg-slate-800 px-4 py-2 text-xs font-bold text-white whitespace-nowrap cursor-pointer"
        >
          <TicketPercent className="w-4 h-4 text-[#F97316]" />
          <span>
            {tr(
              `Create Coupon Code (${coupons.length})`,
              `कूपन कोड तयार करा (${coupons.length})`
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('referral')}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-orange-50 hover:border-orange-200 px-4 py-2 text-xs font-bold text-[#0B1E3D] whitespace-nowrap cursor-pointer"
        >
          <Gift className="w-4 h-4 text-[#F97316]" />
          <span>{tr('Configure Referral Rewards', 'रेफरल बक्षिसे कॉन्फिगर करा')}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {statusMessage && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Published & Draft Offers (kept visible directly on page) */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#F97316]" />
            <h3 className="text-sm font-bold text-[#0B1E3D]">
              {tr('Published & Draft Offers', 'प्रकाशित व मसुदा ऑफर्स')}
            </h3>
          </div>
          {loading && (
            <span className="text-xs text-slate-400">{tr('Refreshing...', 'लोड होत आहे...')}</span>
          )}
        </div>
        <div className="divide-y divide-slate-100">
          {offers.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">
              {tr('No offers created yet. Click Create Offer / Combo Package above.', 'अद्याप कोणतीही ऑफर तयार केलेली नाही.')}
            </p>
          ) : (
            offers.map((o) => (
              <div
                key={o.id}
                className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold text-[#0B1E3D]">{o.title}</p>
                    {o.is_featured && (
                      <span className="rounded-full bg-orange-50 text-[#EA580C] px-2 py-0.5 text-[10px] font-bold">
                        {tr('Featured', 'विशेष')}
                      </span>
                    )}
                    {Boolean(o.members_only || o.eligibility_rules?.members_only) && (
                      <span className="rounded-full bg-[#0B1E3D] text-white px-2 py-0.5 text-[10px] font-bold">
                        {tr('Annual Members Only', 'फक्त सदस्यांसाठी')}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        o.status === 'published'
                          ? 'bg-emerald-50 text-emerald-700'
                          : o.status === 'draft'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {o.status}
                    </span>
                  </div>
                  <p className="text-slate-500 mt-0.5 tabular-nums">
                    {o.offer_type} ·{' '}
                    {o.combo_price ? `Combo ₹${o.combo_price}` : o.discount_type === 'percentage' ? `${o.discount_value}% OFF` : `₹${o.discount_value} OFF`}{' '}
                    · {tr('Used', 'वापर')} {o.used_count}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditOffer(o)}
                    className="min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
                  >
                    {tr('Edit', 'संपादित करा', 'संपादित करें')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleStatus(o.id, o.status === 'published' ? 'inactive' : 'published')
                    }
                    className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-sm font-semibold cursor-pointer ${
                      o.status === 'published'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-[#0B1E3D]'
                    }`}
                  >
                    {o.status === 'published'
                      ? tr('Active (Turn Off)', 'सक्रिय (बंद करा)', 'सक्रिय (बंद करें)')
                      : tr('Inactive (Activate)', 'निष्क्रिय (सुरू करा)', 'निष्क्रिय (चालू करें)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteOffer(o)}
                    aria-label={tr('Delete offer', 'ऑफर हटवा', 'ऑफर हटाएं')}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <ReasonConfirmModal
        open={Boolean(pendingDeleteOffer)}
        title={tr('Delete Offer?', 'ऑफर हटवायची का?', 'ऑफर हटाएं?')}
        description={
          pendingDeleteOffer
            ? tr(
                `Remove offer "${pendingDeleteOffer.title}"?`,
                `"${pendingDeleteOffer.title}" ही ऑफर कायमची हटवायची का?`,
                `क्या आप ऑफर "${pendingDeleteOffer.title}" हटाना चाहते हैं?`
              )
            : ''
        }
        confirmLabel={tr('Delete Offer', 'ऑफर हटवा', 'ऑफर हटाएं')}
        onCancel={() => setPendingDeleteOffer(null)}
        onConfirm={async (reason) => {
          if (!pendingDeleteOffer) return;
          await handleDeleteOffer(pendingDeleteOffer, reason);
          setPendingDeleteOffer(null);
        }}
      />

      {/* Modal: Create Offer / Combo Package */}
      {activeModal === 'offer' && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B1E3D]">
                {editingId
                  ? tr('Edit Offer / Combo Package', 'ऑफर / कॉम्बो संपादित करा')
                  : tr('Create Offer / Combo Package', 'नवीन ऑफर / कॉम्बो पॅकेज तयार करा')}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOffer} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <input
                  type="text"
                  placeholder={tr('Offer Title', 'ऑफर शीर्षक')}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                  required
                />
                <select
                  value={offerType}
                  onChange={(e) => setOfferType(e.target.value as OfferType)}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                >
                  <option value="featured">{tr('Featured Offer', 'विशेष ऑफर')}</option>
                  <option value="festive">{tr('Festive Offer', 'सण विशेष ऑफर')}</option>
                  <option value="combo">{tr('Combo Package', 'कॉम्बो पॅकेज')}</option>
                  <option value="service_discount">{tr('Service Discount', 'सेवा सवलत')}</option>
                  <option value="limited_time">{tr('Limited-Time Offer', 'मर्यादित कालावधी ऑफर')}</option>
                </select>
                <input
                  type="text"
                  placeholder={tr('Festive Tag (e.g. Diwali, New Year)', 'सण टॅग')}
                  value={festiveTag}
                  onChange={(e) => setFestiveTag(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                />
                <input
                  type="text"
                  placeholder={tr('Subtitle', 'उपशीर्षक')}
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                />
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as 'fixed' | 'percentage')}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                >
                  <option value="fixed">{tr('Fixed Discount (₹)', 'निश्चित सवलत (₹)')}</option>
                  <option value="percentage">{tr('Percentage Discount (%)', 'टक्केवारी सवलत (%)')}</option>
                </select>
                <input
                  type="number"
                  placeholder={
                    offerType === 'combo'
                      ? tr('Combo Price (₹)', 'कॉम्बो किंमत (₹)')
                      : tr('Discount Value', 'सवलत रक्कम')
                  }
                  value={offerType === 'combo' ? comboPrice : discountValue}
                  onChange={(e) =>
                    offerType === 'combo'
                      ? setComboPrice(e.target.value)
                      : setDiscountValue(e.target.value)
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2"
                  required
                />
                <input
                  type="datetime-local"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                  required
                />
                <input
                  type="datetime-local"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                  required
                />
                <label className="rounded-xl border border-dashed border-slate-300 px-3 py-2 flex items-center gap-2 cursor-pointer">
                  <UploadCloud className="w-4 h-4 text-[#F97316]" />
                  <span className="truncate">
                    {bannerUrl ? tr('Banner Uploaded', 'बॅनर अपलोड केले') : tr('Upload Banner', 'बॅनर अपलोड')}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleBannerUpload(e.target.files?.[0])}
                    className="sr-only"
                  />
                </label>
              </div>

              <textarea
                rows={2}
                placeholder={tr('Offer Description', 'ऑफरचे वर्णन')}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                required
              />

              <textarea
                rows={2}
                placeholder={tr('Terms & Conditions', 'अटी व शर्ती')}
                value={termsConditions}
                onChange={(e) => setTermsConditions(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#0B1E3D]">
                  {tr('Select Eligible / Combo Services', 'पात्र / कॉम्बो सेवा निवडा')}
                </p>
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                  {services.map((svc) => {
                    const checked = selectedServiceIds.includes(svc.id);
                    return (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() =>
                          setSelectedServiceIds((prev) =>
                            checked ? prev.filter((id) => id !== svc.id) : [...prev, svc.id]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                          checked
                            ? 'bg-orange-50 border-[#F97316] text-[#EA580C]'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        {svc.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={isFeatured}
                      onChange={(e) => setIsFeatured(e.target.checked)}
                    />
                    <span>{tr('Highlight in Featured', 'विशेष विभागात दाखवा')}</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={membersOnly}
                      onChange={(e) => setMembersOnly(e.target.checked)}
                    />
                    <span>{tr('Annual Members Only', 'फक्त वार्षिक सदस्यांसाठी')}</span>
                  </label>
                  <select
                    value={offerStatus}
                    onChange={(e) =>
                      setOfferStatus(e.target.value as 'draft' | 'published' | 'inactive')
                    }
                    className="rounded-lg border border-slate-200 px-2 py-1"
                  >
                    <option value="published">{tr('Publish Immediately', 'तत्काळ प्रकाशित करा')}</option>
                    <option value="draft">{tr('Save as Draft', 'मसुदा जतन करा')}</option>
                    <option value="inactive">{tr('Inactive', 'निष्क्रिय')}</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    {tr('Cancel', 'रद्द करा')}
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] px-5 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{editingId ? tr('Update Offer', 'ऑफर अद्ययावत करा') : tr('Save Offer', 'ऑफर जतन करा')}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Coupon Code */}
      {activeModal === 'coupon' && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B1E3D]">
                {tr(`Create Coupon Code (${coupons.length})`, `कूपन कोड तयार करा (${coupons.length})`)}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCoupon} className="space-y-3 text-xs">
              <input
                type="text"
                placeholder={tr('Coupon Code (e.g. DIWALI200)', 'कूपन कोड (उदा. DIWALI200)')}
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono uppercase"
                required
              />
              <input
                type="text"
                placeholder={tr('Coupon Title', 'कूपन शीर्षक')}
                value={couponTitle}
                onChange={(e) => setCouponTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={couponDiscountType}
                  onChange={(e) => setCouponDiscountType(e.target.value as 'fixed' | 'percentage')}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                >
                  <option value="fixed">{tr('Fixed (₹)', 'निश्चित (₹)')}</option>
                  <option value="percentage">{tr('Percentage (%)', 'टक्केवारी (%)')}</option>
                </select>
                <input
                  type="number"
                  placeholder={tr('Discount Value', 'सवलत रक्कम')}
                  value={couponDiscountValue}
                  onChange={(e) => setCouponDiscountValue(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                  required
                />
                <input
                  type="number"
                  placeholder={tr('Usage Limit', 'वापर मर्यादा')}
                  value={couponUsageLimit}
                  onChange={(e) => setCouponUsageLimit(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                />
                <select
                  value={couponEligibility}
                  onChange={(e) =>
                    setCouponEligibility(
                      e.target.value as 'all' | 'new_customers' | 'existing_customers'
                    )
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2"
                >
                  <option value="all">{tr('All Customers', 'सर्व ग्राहक')}</option>
                  <option value="new_customers">{tr('New Customers Only', 'फक्त नवीन ग्राहक')}</option>
                  <option value="existing_customers">{tr('Existing Customers', 'विद्यमान ग्राहक')}</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 cursor-pointer"
                >
                  {tr('Close', 'बंद करा')}
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0B1E3D] px-4 py-2 text-white font-semibold cursor-pointer"
                >
                  {tr('Save Coupon', 'कूपन जतन करा')}
                </button>
              </div>
            </form>

            {coupons.length > 0 && (
              <div className="border-t border-slate-100 pt-3 space-y-2">
                <p className="text-xs font-bold text-slate-500 uppercase">
                  {tr('Existing Coupons', 'विद्यमान कूपन')}
                </p>
                <div className="max-h-40 overflow-y-auto space-y-1.5">
                  {coupons.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#0B1E3D]">{c.coupon_code}</span>
                        <span className="ml-2 text-slate-500">{c.title}</span>
                      </div>
                      <span className="font-semibold text-[#F97316] tabular-nums">
                        {c.discount_type === 'percentage'
                          ? `${c.discount_value}%`
                          : `₹${c.discount_value}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Configure Referral Rewards */}
      {activeModal === 'referral' && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B1E3D]">
                {tr('Configure Referral Rewards', 'रेफरल बक्षीस नियम सेट करा')}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveReferral} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">
                  {tr('Program Title', 'कार्यक्रम शीर्षक')}
                </label>
                <input
                  type="text"
                  value={referralProgram.title}
                  onChange={(e) => setReferralProgram((p) => ({ ...p, title: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">
                  {tr('Reward Amount (₹)', 'बक्षीस रक्कम (₹)')}
                </label>
                <input
                  type="number"
                  value={referralProgram.reward_amount}
                  onChange={(e) =>
                    setReferralProgram((p) => ({ ...p, reward_amount: Number(e.target.value) }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">
                  {tr('Referral Terms', 'रेफरल अटी')}
                </label>
                <textarea
                  rows={3}
                  value={referralProgram.terms_conditions}
                  onChange={(e) =>
                    setReferralProgram((p) => ({ ...p, terms_conditions: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <label className="flex items-center gap-2 font-semibold text-[#0B1E3D]">
                <input
                  type="checkbox"
                  checked={referralProgram.is_active}
                  onChange={(e) =>
                    setReferralProgram((p) => ({ ...p, is_active: e.target.checked }))
                  }
                />
                <span>{tr('Referral Program Active', 'रेफरल कार्यक्रम सक्रिय')}</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 cursor-pointer"
                >
                  {tr('Cancel', 'रद्द करा')}
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#F97316] px-4 py-2 text-white font-semibold cursor-pointer"
                >
                  {tr('Update Referral Config', 'रेफरल नियम अद्ययावत करा')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
