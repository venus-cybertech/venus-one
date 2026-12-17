import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Headphones,
  LogIn,
  MapPin,
  MessageCircle,
  PhoneCall,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { useLanguage } from '../context/LanguageContext';
import {
  resolveActiveDivisionServices,
  resolveBusinessImage,
  resolveDivisionLucideIcon,
} from '../services/businessDivisions';
import { matchesServiceHeadline } from '../services/serviceSearch';
import { fetchSupportConfig } from '../services/supabaseRepository';
import type { BusinessDivision, ServiceItem, SupportConfig } from '../types/database';
import { HorizontalDragScroll } from './HorizontalDragScroll';

interface BusinessDetailsPageProps {
  division: BusinessDivision;
  allDivisions: BusinessDivision[];
  services: ServiceItem[];
  isPublicLanding?: boolean;
  onBack: () => void;
  onSelectDivision: (division: BusinessDivision) => void;
  onApplyService: (service: ServiceItem) => void;
  onOpenGeneralApply?: () => void;
  onOpenSupport?: () => void;
}

export const BusinessDetailsPage: React.FC<BusinessDetailsPageProps> = ({
  division,
  allDivisions,
  services,
  isPublicLanding = false,
  onBack,
  onSelectDivision,
  onApplyService,
  onOpenGeneralApply,
  onOpenSupport,
}) => {
  const { language, tr } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [supportConfig, setSupportConfig] = useState<SupportConfig | null>(null);

  useEffect(() => {
    setHeroImgFailed(false);
    setSearchQuery('');
  }, [division.id]);

  useEffect(() => {
    fetchSupportConfig().then(setSupportConfig);
  }, []);

  const visibleDivisions = useMemo(
    () => allDivisions.filter((d) => d.is_visible !== false),
    [allDivisions]
  );

  const DivisionIcon = resolveDivisionLucideIcon(division.icon_key);
  const { primary: heroPrimary, fallback: heroFallback } = resolveBusinessImage(division);
  const [heroSrc, setHeroSrc] = useState(heroPrimary);

  useEffect(() => {
    setHeroSrc(heroPrimary);
    setHeroImgFailed(false);
  }, [heroPrimary]);

  const activeDivisionServices = useMemo(
    () => resolveActiveDivisionServices(division, services),
    [division, services]
  );

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return activeDivisionServices;
    return activeDivisionServices.filter(({ listed }) =>
      matchesServiceHeadline(listed.title, q)
    );
  }, [activeDivisionServices, searchQuery]);

  // Extra related active services in catalog for Public Services / Skill Institute
  const additionalCatalogServices = useMemo(() => {
    const linkedIds = new Set(
      activeDivisionServices
        .map((x) => x.catalogService?.id)
        .filter((id): id is string => Boolean(id))
    );
    const activeCatalog = services.filter((s) => s.is_active !== false && !linkedIds.has(s.id));
    const slug = division.slug.toLowerCase();
    let matching: ServiceItem[] = [];

    if (slug.includes('public')) {
      matching = activeCatalog.filter((s) => {
        const c = (s.category_name ?? '').toLowerCase();
        return !c.includes('edu');
      });
    } else if (slug.includes('institute') || slug.includes('computer')) {
      matching = activeCatalog.filter((s) => (s.category_name ?? '').toLowerCase().includes('edu'));
    }

    const q = searchQuery.trim();
    if (!q) return matching;
    return matching.filter((s) => matchesServiceHeadline(s.name, q));
  }, [activeDivisionServices, division.slug, searchQuery, services]);

  const displayName =
    language === 'mr' && division.name_mr?.trim() ? division.name_mr : division.name;
  const displayShortDesc =
    language === 'mr' && division.short_description_mr?.trim()
      ? division.short_description_mr
      : division.short_description;

  const callNumber = supportConfig?.phone || APP_CONFIG.support.phone;
  const whatsappDigits =
    (supportConfig?.whatsapp || APP_CONFIG.support.whatsapp).replace(/\D/g, '') || '919356542082';
  const officeMapUrl = supportConfig?.officeMapUrl || APP_CONFIG.office.mapUrl;

  return (
    <div className="space-y-6 min-w-0">
      {/* Top Navigation Bar & Business Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-4 py-2 text-xs sm:text-sm font-semibold text-[#0B1E3D] hover:bg-slate-50 shadow-xs cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#F97316]" />
          <span>{tr('Back to Home', 'होमवर परत जा', 'होम पर वापस जाएं')}</span>
        </button>

        {onOpenSupport && (
          <button
            type="button"
            onClick={onOpenSupport}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-4 py-2 text-xs font-semibold text-[#0B1E3D] hover:border-[#F97316] hover:text-[#F97316] cursor-pointer"
          >
            <Headphones className="w-4 h-4 text-[#F97316]" />
            <span>{tr('Help & Support', 'मदत व सहाय्य', 'सहायता व सपोर्ट')}</span>
          </button>
        )}
      </div>

      {/* Horizontal Business Switcher Tabs */}
      {visibleDivisions.length > 1 && (
        <HorizontalDragScroll
          role="tablist"
          aria-label={tr('Venus Group Businesses', 'व्हीनस ग्रुप व्यवसाय', 'व्हीनस ग्रुप व्यवसाय')}
        >
          {visibleDivisions.map((item) => {
            const TabIcon = resolveDivisionLucideIcon(item.icon_key);
            const active = item.id === division.id;
            const tabTitle =
              language === 'mr' && item.name_mr?.trim() ? item.name_mr : item.name;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectDivision(item)}
                className={`min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B1E3D] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-[#0B1E3D] hover:border-[#F97316]'
                }`}
              >
                <TabIcon className={`w-3.5 h-3.5 ${active ? 'text-[#F97316]' : 'text-[#F97316]'}`} />
                <span>{tabTitle}</span>
              </button>
            );
          })}
        </HorizontalDragScroll>
      )}

      {/* Business Hero Banner */}
      <section className="rounded-3xl overflow-hidden bg-[#0B1E3D] text-white shadow-[0_14px_34px_rgba(11,30,61,0.16)] grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 relative min-h-[220px] sm:min-h-[260px] bg-slate-900">
          {!heroImgFailed ? (
            <img
              src={heroSrc}
              alt={displayName}
              referrerPolicy="no-referrer"
              onError={() => {
                if (heroSrc !== heroFallback) {
                  setHeroSrc(heroFallback);
                } else {
                  setHeroImgFailed(true);
                }
              }}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0B1E3D] via-slate-800 to-[#173566] p-6">
              <DivisionIcon className="w-12 h-12 text-[#F97316] mb-2" />
              <p className="text-sm font-bold text-white text-center">{displayName}</p>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1E3D]/70 via-transparent to-transparent lg:bg-gradient-to-r lg:from-transparent lg:to-[#0B1E3D]/35" />
        </div>

        <div className="lg:col-span-7 p-5 sm:p-8 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-300">
              <DivisionIcon className="w-4 h-4 text-[#F97316]" />
              <span>{tr('Venus Group Division', 'व्हीनस ग्रुप विभाग', 'व्हीनस ग्रुप विभाग')}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight">
              {displayName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              {division.full_description?.trim() || displayShortDesc}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-white/10 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <CheckCircle2 className="w-4 h-4 text-[#F97316]" />
              <span>
                {activeDivisionServices.length + additionalCatalogServices.length}{' '}
                {tr('Active Services Listed', 'सक्रिय सेवा उपलब्ध', 'सक्रिय सेवाएं उपलब्ध')}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>{tr('Verified Venus Group Desk', 'तपासलेले व्हीनस ग्रुप केंद्र', 'सत्यापित व्हीनस ग्रुप केंद्र')}</span>
            </span>
          </div>
        </div>
      </section>

      {/* Search Bar for Services in this Business */}
      <div className="rounded-2xl bg-white border border-slate-200/80 p-3 sm:p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex-1 flex items-center rounded-xl bg-slate-50 border border-slate-200 px-3.5 focus-within:border-[#F97316] focus-within:bg-white transition-colors">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr(
              `Search services in ${displayName}...`,
              `${displayName} मधील सेवा शोधा...`,
              `${displayName} में सेवाएं खोजें...`
            )}
            aria-label={tr('Search business services', 'व्यवसाय सेवा शोधा', 'व्यवसाय सेवाएं खोजें')}
            className="w-full min-h-[42px] px-2.5 py-2 text-sm text-[#0B1E3D] bg-transparent placeholder:text-slate-400 focus:outline-none"
          />
        </div>
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-[#0B1E3D] hover:bg-slate-50 shrink-0 cursor-pointer"
          >
            {tr('Clear Search', 'शोध पुसा', 'खोज हटाएं')}
          </button>
        )}
      </div>

      {/* Active Services Grid */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#0B1E3D]">
              {tr('Available Services & Solutions', 'उपलब्ध सेवा आणि सुविधा', 'उपलब्ध सेवाएं और समाधान')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              {tr(
                'Select any service to start an application directly or reach our desk team.',
                'थेट अर्ज करण्यासाठी किंवा संपर्क साधण्यासाठी कोणतीही सेवा निवडा.',
                'सीधे आवेदन शुरू करने या हमारी टीम से संपर्क करने के लिए कोई भी सेवा चुनें।'
              )}
            </p>
          </div>
        </div>

        {filteredServices.length === 0 && additionalCatalogServices.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200/80 p-8 text-center space-y-3">
            <p className="text-sm font-bold text-[#0B1E3D]">
              {tr('No matching active services found', 'जुळणाऱ्या सक्रिय सेवा आढळल्या नाहीत', 'कोई मिलती सक्रिय सेवा नहीं मिली')}
            </p>
            <p className="text-xs text-slate-500">
              {tr(
                'Try clearing your search filter or contact our desk for direct assistance.',
                'शोध शब्द बदला किंवा थेट मदतीसाठी आमच्या केंद्राशी संपर्क साधा.',
                'खोज शब्द बदलें या सीधी सहायता के लिए हमारे केंद्र से संपर्क करें।'
              )}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredServices.map(({ listed, catalogService }) => {
              const ItemIcon = resolveDivisionLucideIcon(listed.icon_key || division.icon_key);
              const fee =
                catalogService?.service_fee ??
                (catalogService
                  ? (catalogService.govt_fee ?? 0) +
                    (catalogService.third_party_fee ?? 0) +
                    (catalogService.service_charge ?? 0)
                  : null);

              return (
                <article
                  key={listed.id}
                  className="rounded-2xl bg-white border border-slate-200/85 p-5 shadow-[0_2px_12px_rgba(11,30,61,0.04)] hover:shadow-[0_10px_28px_rgba(11,30,61,0.09)] hover:border-orange-200 transition-all flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
                        <ItemIcon className="w-5 h-5" />
                      </div>
                      {catalogService && fee !== null && fee > 0 && (
                        <div className="text-right">
                          <p className="text-[11px] font-medium text-slate-500">
                            {tr('Service Fee', 'सेवा शुल्क', 'सेवा शुल्क')}
                          </p>
                          <p className="text-sm font-extrabold text-[#0B1E3D] tabular-nums">
                            ₹{Number(fee).toLocaleString('en-IN')}
                          </p>
                        </div>
                      )}
                    </div>

                    <h3 className="text-sm sm:text-base font-bold text-[#0B1E3D] leading-snug">
                      {listed.title}
                    </h3>

                    {(listed.description || catalogService?.description) && (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {listed.description || catalogService?.description}
                      </p>
                    )}

                    {catalogService?.estimated_time && (
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                        <Clock className="w-3.5 h-3.5 text-[#F97316]" />
                        <span>{catalogService.estimated_time}</span>
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                    {catalogService ? (
                      <button
                        type="button"
                        onClick={() => onApplyService(catalogService)}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                      >
                        {isPublicLanding ? (
                          <>
                            <span>{tr('View Details & Apply', 'माहिती पहा व अर्ज करा')}</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        ) : (
                          <>
                            <span>{tr('Apply Now', 'आता अर्ज करा')}</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    ) : (
                      <>
                        <a
                          href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
                            `Hello Venus Group, I would like details for ${listed.title} (${division.name}).`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold transition-colors"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>{tr('Enquire on WhatsApp', 'व्हॉट्सॲप चौकशी', 'व्हाट्सएप पूछताछ')}</span>
                        </a>
                        {onOpenGeneralApply && (
                          <button
                            type="button"
                            onClick={onOpenGeneralApply}
                            className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
                          >
                            {tr('Apply', 'अर्ज', 'आवेदन')}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </article>
              );
            })}

            {additionalCatalogServices.map((svc) => {
              const fee =
                svc.service_fee ??
                (svc.govt_fee ?? 0) + (svc.third_party_fee ?? 0) + (svc.service_charge ?? 0);
              return (
                <article
                  key={svc.id}
                  className="rounded-2xl bg-white border border-slate-200/85 p-5 shadow-[0_2px_12px_rgba(11,30,61,0.04)] hover:shadow-[0_10px_28px_rgba(11,30,61,0.09)] hover:border-orange-200 transition-all flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 text-[#0B1E3D] flex items-center justify-center shrink-0">
                        <DivisionIcon className="w-5 h-5 text-[#F97316]" />
                      </div>
                      {fee > 0 && (
                        <div className="text-right">
                          <p className="text-[11px] font-medium text-slate-500">
                            {svc.category_name || tr('Service Fee', 'सेवा शुल्क', 'सेवा शुल्क')}
                          </p>
                          <p className="text-sm font-extrabold text-[#0B1E3D] tabular-nums">
                            ₹{Number(fee).toLocaleString('en-IN')}
                          </p>
                        </div>
                      )}
                    </div>

                    <h3 className="text-sm sm:text-base font-bold text-[#0B1E3D] leading-snug">
                      {svc.name}
                    </h3>

                    {svc.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">{svc.description}</p>
                    )}

                    {svc.estimated_time && (
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                        <Clock className="w-3.5 h-3.5 text-[#F97316]" />
                        <span>{svc.estimated_time}</span>
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onApplyService(svc)}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                    >
                      {isPublicLanding ? (
                        <>
                          <span>{tr('View Details & Apply', 'माहिती पहा व अर्ज करा')}</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      ) : (
                        <>
                          <span>{tr('Apply Now', 'आता अर्ज करा')}</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Direct Support & Office Visit Card */}
      <section className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-[#0B1E3D]">
            {tr('Need Desk Guidance or Custom Quote?', 'थेट मार्गदर्शन किंवा माहिती हवी आहे का?', 'क्या आपको सीधा मार्गदर्शन या जानकारी चाहिए?')}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600">
            {tr(
              `Speak directly with our ${displayName} coordinator on ${callNumber} or visit the Venus office.`,
              `आमच्या केंद्राशी ${callNumber} वर संपर्क साधा किंवा कार्यालयाला भेट द्या.`,
              `हमारे ${displayName} केंद्र से ${callNumber} पर बात करें या व्हीनस कार्यालय आएं।`
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={`tel:${callNumber.replace(/\s+/g, '')}`}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B1E3D] hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white"
          >
            <PhoneCall className="w-4 h-4" />
            <span>{tr('Call Desk', 'कॉल करा', 'कॉल करें')}</span>
          </a>
          <a
            href={`https://wa.me/${whatsappDigits}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] px-4 py-2 text-xs font-semibold text-white"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{tr('WhatsApp', 'व्हॉट्सॲप', 'व्हाट्सएप')}</span>
          </a>
          <a
            href={officeMapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-4 py-2 text-xs font-semibold text-[#0B1E3D]"
          >
            <MapPin className="w-4 h-4 text-[#F97316]" />
            <span>{tr('Office Location', 'कार्यालय पत्ता', 'कार्यालय का पता')}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>
    </div>
  );
};
