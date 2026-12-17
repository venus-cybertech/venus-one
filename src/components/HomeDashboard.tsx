import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileCheck2,
  Lock,
  MapPin,
  Megaphone,
  MessageCircle,
  Phone,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Tag,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import deskBusinessImg from '../assets/images/desk_business_compliance_1796371934005.jpg';
import deskCitizenImg from '../assets/images/desk_citizen_services_1796371932947.jpg';
import deskInstituteImg from '../assets/images/desk_computer_institute_1796371933697.jpg';
import heroVenusImg from '../assets/images/hero_venus_center_1796371932745.jpg';
import { APP_CONFIG } from '../config/appConfig';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  DEFAULT_BUSINESS_DIVISIONS,
  resolveActiveDivisionServices,
  resolveBusinessImage,
  resolveDivisionLucideIcon,
} from '../services/businessDivisions';
import { isMembershipCurrentlyActive } from '../services/membershipService';
import { scoreHeadlineMatch } from '../services/serviceSearch';
import { fetchSupportConfig } from '../services/supabaseRepository';
import type {
  BusinessDivision,
  CustomerApplication,
  CustomerMembershipState,
  ServiceItem,
  SupportConfig,
} from '../types/database';
import { MobileAppDownload } from './MobileAppDownload';
import type { AppScreen } from './AppShell';
import type { PublicServicePreviewTarget } from './PublicServiceDetailsPage';
import { StatusBadge } from './StatusBadge';

interface HomeDashboardProps {
  onNavigate: (screen: AppScreen) => void;
  businessDivisions?: BusinessDivision[];
  services?: ServiceItem[];
  applications?: CustomerApplication[];
  membershipState?: CustomerMembershipState | null;
  onSelectBusiness?: (division: BusinessDivision) => void;
  onApplyService?: (service: ServiceItem) => void;
  onInspectPublicService?: (target: PublicServicePreviewTarget) => void;
  onOpenApplicationInTrack?: (app: CustomerApplication) => void;
  onOpenSupport?: () => void;
  isPublicLanding?: boolean;
  onOpenLogin?: () => void;
  onOpenRegister?: () => void;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  onNavigate,
  businessDivisions = DEFAULT_BUSINESS_DIVISIONS,
  services = [],
  applications = [],
  membershipState = null,
  onSelectBusiness,
  onApplyService,
  onInspectPublicService,
  onOpenApplicationInTrack,
  onOpenSupport,
  isPublicLanding = false,
  onOpenLogin,
  searchQuery,
  onSearchQueryChange,
}) => {
  const { profile } = useAuth();
  const { language, tr } = useLanguage();
  const [supportConfig, setSupportConfig] = useState<SupportConfig | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [fallbackUsed, setFallbackUsed] = useState<Record<string, boolean>>({});
  const [internalQuery, setInternalQuery] = useState('');
  const [centerTourOpen, setCenterTourOpen] = useState(false);

  const businessQuery = searchQuery !== undefined ? searchQuery : internalQuery;
  const setBusinessQuery = (val: string) => {
    if (onSearchQueryChange) {
      onSearchQueryChange(val);
    } else {
      setInternalQuery(val);
    }
  };

  useEffect(() => {
    fetchSupportConfig().then(setSupportConfig);
  }, []);

  const callNumber = supportConfig?.phone || APP_CONFIG.support.phone;
  const whatsappRaw = supportConfig?.whatsapp || APP_CONFIG.support.whatsapp;
  const sanitizedWhatsapp = whatsappRaw ? whatsappRaw.replace(/\D/g, '') : '919356542082';
  const resolvedOfficeAddress = supportConfig?.officeAddress || APP_CONFIG.office.addressLine;
  const resolvedOfficeMapUrl = supportConfig?.officeMapUrl || APP_CONFIG.office.mapUrl;

  const visibleDivisions = useMemo(
    () =>
      (businessDivisions.length > 0 ? businessDivisions : DEFAULT_BUSINESS_DIVISIONS)
        .filter((d) => d.is_visible !== false)
        .sort((a, b) => (a.sort_order ?? 10) - (b.sort_order ?? 10)),
    [businessDivisions]
  );

  const activeCatalogServices = useMemo(
    () => services.filter((s) => s.is_active !== false),
    [services]
  );

  const searchableServices = useMemo(() => {
    const fillerWords = new Set([
      'service',
      'services',
      'application',
      'and',
      'the',
      'for',
      'with',
      'card',
      'new',
      'of',
    ]);
    const tokenize = (text: string): string[] =>
      text
        .toLowerCase()
        .split(/[^a-z0-9\u0900-\u097f]+/)
        .map((t) => t.trim())
        .filter(Boolean);

    const isSameServiceTitle = (listedTitle: string, catalogName: string): boolean => {
      const listedWords = tokenize(listedTitle).filter((w) => !fillerWords.has(w));
      const catalogWords = new Set(tokenize(catalogName));
      if (listedWords.length === 0) return false;
      return listedWords.every((w) => catalogWords.has(w));
    };

    type SearchableEntry = {
      id: string;
      title: string;
      subtitle: string;
      description: string;
      estimatedTime: string | null;
      fee: number | null;
      catalogService: ServiceItem | null;
      division: BusinessDivision | null;
      listedService: BusinessDivision['listed_services'][number] | null;
      headlineTerms: string[];
    };

    const entriesMap = new Map<string, SearchableEntry>();
    const catalogKeyById = new Map<string, string>();

    for (const svc of activeCatalogServices) {
      const key = `catalog-${svc.id}`;
      catalogKeyById.set(svc.id, key);
      entriesMap.set(key, {
        id: key,
        title: svc.name,
        subtitle: svc.category_name || tr('Service', 'सेवा'),
        description: svc.description ?? '',
        estimatedTime: svc.estimated_time ?? null,
        fee: svc.service_fee,
        catalogService: svc,
        division: null,
        listedService: null,
        headlineTerms: [],
      });
    }

    for (const div of visibleDivisions) {
      const divisionTitle =
        language === 'mr' && div.name_mr?.trim()
          ? div.name_mr
          : div.name;
      const activeItems = resolveActiveDivisionServices(div, services);

      for (const { listed, catalogService } of activeItems) {
        if (catalogService) {
          const existingKey = catalogKeyById.get(catalogService.id);
          if (existingKey && isSameServiceTitle(listed.title, catalogService.name)) {
            const existing = entriesMap.get(existingKey);
            if (existing) {
              if (!existing.division) existing.division = div;
              if (!existing.listedService) existing.listedService = listed;
            }
            continue;
          }
        }

        const key = `div-${div.id}-${listed.id}`;
        entriesMap.set(key, {
          id: key,
          title: listed.title,
          subtitle: divisionTitle,
          description: listed.description || catalogService?.description || '',
          estimatedTime: catalogService?.estimated_time ?? null,
          fee: catalogService?.service_fee ?? null,
          catalogService: catalogService ?? null,
          division: div,
          listedService: listed,
          headlineTerms: [],
        });
      }
    }

    return Array.from(entriesMap.values());
  }, [activeCatalogServices, language, services, tr, visibleDivisions]);

  const matchingServices = useMemo(() => {
    const q = businessQuery.trim();
    if (!q) return [];

    return searchableServices
      .map((entry) => ({
        entry,
        score: scoreHeadlineMatch(entry.title, q),
      }))
      .filter((item) => item.score >= 0)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.entry);
  }, [businessQuery, searchableServices]);

  const popularServices = useMemo(() => {
    if (activeCatalogServices.length === 0) return [];
    const priorityKeywords = ['pan', 'passport', 'life', 'udyam', 'shop', 'aadhaar', 'ccc'];
    const scored = [...activeCatalogServices].sort((a, b) => {
      const aHay = `${a.name} ${a.category_name ?? ''}`.toLowerCase();
      const bHay = `${b.name} ${b.category_name ?? ''}`.toLowerCase();
      const aIdx = priorityKeywords.findIndex((kw) => aHay.includes(kw));
      const bIdx = priorityKeywords.findIndex((kw) => bHay.includes(kw));
      const aScore = aIdx === -1 ? 99 : aIdx;
      const bScore = bIdx === -1 ? 99 : bIdx;
      return aScore - bScore;
    });
    return scored.slice(0, 6);
  }, [activeCatalogServices]);

  const activeRequestsCount = useMemo(
    () =>
      applications.filter(
        (a) => a.status === 'pending' || a.status === 'in_progress' || a.status === 'action_required'
      ).length,
    [applications]
  );

  const priorityApp = useMemo(() => {
    if (!applications.length) return null;
    return (
      applications.find((a) => a.status === 'action_required') ||
      applications.find((a) => a.status === 'in_progress' || a.status === 'pending') ||
      applications[0]
    );
  }, [applications]);

  const hasActiveMembership = isMembershipCurrentlyActive(membershipState?.activeMembership);
  const walletBalance = Number(membershipState?.wallet?.token_balance ?? 0);

  const filteredDivisions = useMemo(() => {
    const q = businessQuery.trim();
    if (!q) return visibleDivisions;

    const matchedDivIds = new Set(
      matchingServices.map((item) => item.division?.id).filter((id): id is string => Boolean(id))
    );

    return visibleDivisions.filter((div) => {
      if (matchedDivIds.has(div.id)) return true;
      const altNames = [div.name_mr, div.name_hi].filter((v): v is string => Boolean(v));
      return scoreHeadlineMatch(div.name, q, altNames) >= 0;
    });
  }, [businessQuery, matchingServices, visibleDivisions]);

  const trustPillars = [
    {
      title: tr(
        'Verified Document Checking',
        'तपासलेली कागदपत्र प्रक्रिया',
        'सत्यापित दस्तावेज जांच'
      ),
      detail: tr(
        'Trained Venus staff verify documents before filing so rejections are avoided.',
        'अर्ज नाकारला जाऊ नये म्हणून प्रशिक्षित व्हीनस कर्मचारी कागदपत्रे आधीच तपासतात.',
        'प्रशिक्षित वीनस कर्मचारी आवेदन से पहले आपके दस्तावेजों की जांच करते हैं ताकि गलती न हो।'
      ),
      icon: FileCheck2,
    },
    {
      title: tr(
        'Private Encrypted Vault',
        'सुरक्षित आणि गोपनीय दस्तऐवज साठवण',
        'सुरक्षित और गोपनीय दस्तावेज वॉल्ट'
      ),
      detail: tr(
        'Uploaded KYC files stay isolated in private storage accessed only via signed links.',
        'अपलोड केलेली KYC कागदपत्रे खाजगी स्टोरेजमध्ये सुरक्षित ठेवली जातात.',
        'अपलोड किए गए KYC दस्तावेज निजी स्टोरेज में पूरी तरह सुरक्षित रहते हैं।'
      ),
      icon: Lock,
    },
    {
      title: tr(
        'Clear & Upfront Service Fees',
        'स्पष्ट आणि पारदर्शक सेवा शुल्क',
        'स्पष्ट और पारदर्शी सेवा शुल्क'
      ),
      detail: tr(
        'No hidden charges—every service fee, discount, and receipt stays clearly recorded.',
        'कोणतेही छुपे शुल्क नाही — प्रत्येक सेवा शुल्क, सवलत आणि पावती स्पष्ट नोंदवली जाते.',
        'कोई छिपा शुल्क नहीं — हर सेवा शुल्क, छूट और रसीद स्पष्ट रूप से दर्ज रहती है।'
      ),
      icon: ShieldCheck,
    },
    {
      title: tr(
        'Support for Self & Family',
        'स्वतःसाठी आणि कुटुंबासाठी अर्ज सुविधा',
        'अपने और परिवार के लिए आवेदन सुविधा'
      ),
      detail: tr(
        'Submit applications for yourself or on behalf of family members from one account.',
        'एकाच खात्यातून स्वतःसाठी किंवा कुटुंबातील सदस्यांसाठी सहज अर्ज सादर करा.',
        'एक ही खाते से अपने या परिवार के सदस्यों के लिए आसानी से आवेदन करें।'
      ),
      icon: Users,
    },
  ];

  const publicAnnouncements = [
    {
      badge: tr('Service Advisory', 'सेवा सूचना', 'सेवा सूचना'),
      title: tr(
        'Quick Assisted Filing Now Active',
        'जलद सहाय्यक अर्ज सुविधा सुरू',
        'त्वरित सहायता आवेदन सुविधा शुरू'
      ),
      description: tr(
        'Enter only essential applicant details in the Apply section—Venus operators extract full form particulars directly from your uploaded KYC documents.',
        'अर्ज करा विभागात फक्त आवश्यक माहिती भरा — उर्वरित सर्व तपशील कर्मचारी आपल्या अपलोड केलेल्या कागदपत्रांमधून भरतील.',
        'आवेदन अनुभाग में केवल जरूरी जानकारी भरें — बाकी विवरण हमारे कर्मचारी आपके अपलोड किए गए दस्तावेजों से भर देंगे।'
      ),
    },
    {
      badge: tr('Promotions', 'विशेष ऑफर्स', 'विशेष ऑफर'),
      title: tr(
        'Combo & Festive Packages Available',
        'कॉम्बो आणि सणासुदीचे पॅकेजेस उपलब्ध',
        'कॉम्बो और त्योहारी पैकेज उपलब्ध'
      ),
      description: tr(
        'Save on multi-service business launch bundles, student certifications, and seasonal offers inside the Offers tab.',
        'व्यवसाय नोंदणी कॉम्बो, विद्यार्थी प्रमाणपत्रे आणि हंगामी सवलतींसाठी ऑफर्स विभाग पहा.',
        'बिजनेस कॉम्बो, छात्र प्रमाणपत्र और मौसमी छूट के लिए ऑफर अनुभाग देखें।'
      ),
    },
    {
      badge: tr('Security Notice', 'सुरक्षा सूचना', 'सुरक्षा सूचना'),
      title: tr(
        'Protect Your 6-Digit Customer PIN',
        'आपला ६-अंकी सुरक्षा पिन गोपनीय ठेवा',
        'अपना 6-अंकीय सुरक्षा पिन गोपनीय रखें'
      ),
      description: tr(
        'Venus Public Servises staff will never call or message asking for your 6-digit login PIN, bank OTP, or UPI PIN.',
        'Venus Public Servises कर्मचारी कधीही आपला ६-अंकी लॉगिन पिन, बँक OTP किंवा UPI पिन विचारत नाहीत.',
        'Venus Public Servises के कर्मचारी कभी भी आपका 6-अंकीय लॉगिन पिन, बैंक OTP या UPI पिन नहीं पूछते।'
      ),
    },
  ];

  const dynamicAnnouncements = (supportConfig?.announcements ?? [])
    .filter((item) => item.active !== false && item.title?.trim())
    .map((item) => ({
      badge: tr('Announcement', 'सूचना', 'सूचना'),
      title: item.title,
      description: item.message,
    }));

  const combinedAnnouncements = [...dynamicAnnouncements, ...publicAnnouncements];

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePrimaryCta = () => {
    if (isPublicLanding && onOpenLogin) {
      onOpenLogin();
      return;
    }
    onNavigate('apply');
  };

  const handleOpenBusiness = (division: BusinessDivision) => {
    if (onSelectBusiness) {
      onSelectBusiness(division);
      return;
    }
    handlePrimaryCta();
  };

  const handleStartService = (svc: ServiceItem) => {
    if (onApplyService) {
      onApplyService(svc);
      return;
    }
    handlePrimaryCta();
  };

  return (
    <div className="space-y-8 sm:space-y-10 min-w-0">
      {supportConfig?.bannerText?.trim() && (
        <div className="rounded-2xl bg-orange-50 border border-orange-200 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#0B1E3D]">
          <Megaphone className="w-4 h-4 text-[#F97316] shrink-0" />
          <span className="break-words">{supportConfig.bannerText}</span>
        </div>
      )}

      {/* Live Header Search Results Panel (Immediate feedback right below header) */}
      {businessQuery.trim().length > 0 && (
        <section
          aria-label={tr('Search Results', 'शोध परिणाम', 'खोज परिणाम')}
          className="rounded-2xl bg-white border border-orange-200 p-4 sm:p-5 space-y-3 shadow-[0_6px_20px_rgba(11,30,61,0.06)]"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#0B1E3D]">
                {matchingServices.length > 0
                  ? tr(
                      `Matching Services (${matchingServices.length})`,
                      `जुळणाऱ्या सेवा (${matchingServices.length})`,
                      `मिलती-जुलती सेवाएं (${matchingServices.length})`
                    )
                  : tr(
                      'No matching services found',
                      'जुळणाऱ्या सेवा आढळल्या नाहीत',
                      'कोई मिलती-जुलती सेवा नहीं मिली'
                    )}
              </h2>
              <p className="text-[11px] text-slate-500">
                {matchingServices.length > 0
                  ? tr(
                      'Showing all matching services across Venus Group businesses.',
                      'व्हीनस ग्रुपमधील सर्व संबंधित सेवा दर्शवत आहे.',
                      'वीनस ग्रुप की सभी संबंधित सेवाएं दिखाई जा रही हैं।'
                    )
                  : tr(
                      'Try another keyword such as PAN, Passport, Tally, CCTV, Health, or Website.',
                      'पॅन, पासपोर्ट, Tally, CCTV, हेल्थ किंवा वेबसाइट असा शब्द वापरून पहा.',
                      'पैन, पासपोर्ट, टैली, CCTV, हेल्थ या वेबसाइट जैसे शब्द खोजें।'
                    )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBusinessQuery('')}
              className="text-xs font-semibold text-[#EA580C] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tr('Clear search', 'शोध बंद करा', 'खोज साफ करें')}
            </button>
          </div>

          {matchingServices.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {matchingServices.map((item) => {
                const openSearchItem = () => {
                  if (isPublicLanding && onInspectPublicService) {
                    onInspectPublicService({
                      service: item.catalogService,
                      division: item.division,
                      listedService: item.listedService,
                      subtitle: item.subtitle,
                    });
                    return;
                  }
                  if (item.catalogService) {
                    handleStartService(item.catalogService);
                    return;
                  }
                  if (item.division) {
                    handleOpenBusiness(item.division);
                  }
                };

                return (
                  <div
                    key={item.id}
                    onClick={openSearchItem}
                    className="rounded-xl bg-slate-50 border border-slate-200/80 hover:border-orange-300 p-3.5 flex flex-col justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="space-y-1">
                      <p className="text-[11px] font-medium text-slate-500 truncate">
                        {item.subtitle}
                        {item.estimatedTime ? ` · ${item.estimatedTime}` : ''}
                      </p>
                      <h3 className="text-sm font-bold text-[#0B1E3D]">{item.title}</h3>
                      {item.description && (
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60">
                      <span className="text-xs sm:text-sm font-extrabold text-[#F97316] tabular-nums">
                        {item.catalogService
                          ? item.fee !== null
                            ? `₹${item.fee.toLocaleString('en-IN')}`
                            : tr('Standard Fee', 'मानक शुल्क')
                          : tr('Service & Inquiry', 'सेवा व चौकशी')}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openSearchItem();
                        }}
                        className={`min-h-[38px] inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer ${
                          item.catalogService || (isPublicLanding && onInspectPublicService)
                            ? 'bg-[#F97316] hover:bg-[#EA580C]'
                            : 'bg-[#0B1E3D] hover:bg-slate-800'
                        }`}
                      >
                        <span>
                          {isPublicLanding
                            ? tr('View Details & Apply', 'माहिती पहा व अर्ज करा')
                            : item.catalogService
                            ? tr('Apply Now', 'अर्ज करा')
                            : tr('View Details', 'तपशील पहा')}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 1. Premium Venus Group Hero Section */}
      <section className="rounded-3xl bg-[#0B1E3D] text-white overflow-hidden shadow-[0_18px_42px_rgba(11,30,61,0.18)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-between gap-6 min-w-0">
            <div className="space-y-4 min-w-0">
              <div className="inline-flex items-center gap-2 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-orange-300">
                <Sparkles className="w-4 h-4 text-[#F97316] shrink-0" />
                <span>
                  {tr(
                    'Your Trust, Our Responsibility.',
                    'आपला विश्वास, आमची जबाबदारी!',
                    'आपका भरोसा, हमारी जिम्मेदारी!'
                  )}
                </span>
              </div>

              <div>
                <p className="text-sm sm:text-base text-orange-200 font-semibold break-words">
                  {tr(
                    'Welcome to VENUS ONE!',
                    'VENUS ONE मध्ये आपले मनःपूर्वक स्वागत!',
                    'VENUS ONE में आपका हार्दिक स्वागत है!'
                  )}
                  {profile?.full_name ? ` — ${profile.full_name}` : ''}
                </p>
                <h1 className="text-2xl sm:text-4xl lg:text-[2.5rem] font-bold tracking-tight mt-2 text-balance leading-[1.15]">
                  {tr(
                    'One Group. Multiple Services. Complete Solutions.',
                    'एक ग्रुप. विविध सेवा. परिपूर्ण डिजिटल व व्यावसायिक उपाय.',
                    'एक ग्रुप. अनेक सेवाएं. संपूर्ण डिजिटल और व्यावसायिक समाधान।'
                  )}
                </h1>
                <p className="text-base text-slate-200/90 mt-3.5 leading-relaxed max-w-2xl">
                  {tr(
                    'Access Venus Public Services, Cybertech Institute, College of Health Sciences, E-Store Hardware, and Digital Services — all with transparent pricing and dedicated local support.',
                    'व्हीनस पब्लिक सर्व्हिसेस, सायबरटेक इन्स्टिट्यूट, कॉलेज ऑफ हेल्थ सायन्सेस, ई-स्टोअर हार्डवेअर आणि डिजिटल सेवा — सर्व विश्वासार्ह सेवा एकाच ठिकाणी.',
                    'वीनस पब्लिक सर्विसेज, साइबरटेक इंस्टीट्यूट, कॉलेज ऑफ हेल्थ साइंसेज, ई-स्टोर और डिजिटल सेवाओं का लाभ एक ही प्लेटफॉर्म पर पाएं।'
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => scrollToSection('venus-businesses-showcase')}
                className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#F97316] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#EA580C] transition-colors shadow-sm cursor-pointer"
              >
                <span>{tr('Explore Services', 'सेवा पहा', 'सेवाएं देखें')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {!isPublicLanding && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('apply')}
                    className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-white text-[#0B1E3D] px-4 py-2.5 text-xs sm:text-sm font-semibold hover:bg-orange-50 transition-colors cursor-pointer"
                  >
                    <span>{tr('Apply Online', 'ऑनलाइन अर्ज करा', 'ऑनलाइन आवेदन करें')}</span>
                    <ArrowRight className="w-4 h-4 text-[#F97316]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('offers')}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-orange-200 hover:text-white transition-colors cursor-pointer"
                  >
                    <Tag className="w-3.5 h-3.5" />
                    <span>{tr('Active Offers', 'सुरू ऑफर्स', 'सक्रिय ऑफर')}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[240px] sm:min-h-[300px] lg:min-h-full bg-slate-900 overflow-hidden">
            {!heroImgFailed ? (
              <img
                src={heroVenusImg}
                alt={tr(
                  'Venus Group digital facilitation center and computer institute',
                  'व्हीनस ग्रुप डिजिटल सुविधा केंद्र आणि संगणक प्रशिक्षण केंद्र',
                  'वीनस ग्रुप डिजिटल सुविधा केंद्र और कंप्यूटर प्रशिक्षण संस्थान'
                )}
                className="w-full h-full object-cover object-center"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0B1E3D] via-slate-800 to-[#F97316]/30 p-6 text-center">
                <Building2 className="w-12 h-12 text-[#F97316] mb-2" />
                <p className="text-sm font-bold text-white">Venus Public Servises</p>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1E3D]/90 via-[#0B1E3D]/25 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-orange-300">
                  {tr('Authorized Facilitation Hub', 'अधिकृत सेवा केंद्र', 'अधिकृत सेवा केंद्र')}
                </p>
                <p className="text-xs sm:text-sm font-bold text-white truncate">
                  {supportConfig?.businessName || APP_CONFIG.office.centerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCenterTourOpen(true)}
                className="shrink-0 min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/95 text-[#0B1E3D] px-3.5 py-2 text-xs font-bold hover:bg-white transition-colors shadow-sm cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-[#F97316]" />
                <span>{tr('Explore Center', 'केंद्र पहा', 'केंद्र देखें')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Clean Factual Highlights Strip */}
        <div className="bg-white text-[#0B1E3D] border-t border-slate-200/80 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
          <div className="px-4 py-3.5 sm:px-6">
            <p className="text-lg sm:text-xl font-extrabold text-[#F97316] tabular-nums">
              {visibleDivisions.length || 5}
            </p>
            <p className="text-xs font-semibold text-[#0B1E3D]">
              {tr('Venus Group Services', 'व्हीनस ग्रुप सेवा विभाग', 'वीनस ग्रुप सेवाएं')}
            </p>
          </div>
          <div className="px-4 py-3.5 sm:px-6">
            <p className="text-lg sm:text-xl font-extrabold text-[#0B1E3D]">
              {tr('Verified Filing', 'तपासलेले अर्ज', 'सत्यापित आवेदन')}
            </p>
            <p className="text-xs font-semibold text-[#0B1E3D]">
              {tr('Pre-Filing Document Check', 'अर्जापूर्वी कागदपत्र तपासणी', 'आवेदन से पहले दस्तावेज जांच')}
            </p>
          </div>
          <div className="px-4 py-3.5 sm:px-6">
            <p className="text-lg sm:text-xl font-extrabold text-[#0B1E3D]">
              {tr('Self & Family', 'स्वतः व कुटुंब', 'स्वयं व परिवार')}
            </p>
            <p className="text-xs font-semibold text-[#0B1E3D]">
              {tr('Apply From One Account', 'एका खात्यातून सर्वांचे अर्ज', 'एक खाते से सबके आवेदन')}
            </p>
          </div>
          <div className="px-4 py-3.5 sm:px-6">
            <p className="text-lg sm:text-xl font-extrabold text-emerald-700">
              {tr('Online & Cash', 'ऑनलाइन व रोख', 'ऑनलाइन व नकद')}
            </p>
            <p className="text-xs font-semibold text-[#0B1E3D]">
              {tr('Pay Now or Pay at Counter', 'आता भरा किंवा ऑफिस काउंटरवर', 'अभी भरें या काउंटर पर')}
            </p>
          </div>
        </div>
      </section>

      {/* 1A. Customer Welcome Card: Customer ID, Active Requests & Need Help */}
      {!isPublicLanding && profile && (
        <section
          aria-label={tr('Customer Account Card', 'ग्राहक खाते कार्ड', 'ग्राहक खाता कार्ड')}
          className="rounded-3xl bg-white border border-orange-200/80 p-5 sm:p-6 shadow-[0_4px_20px_rgba(11,30,61,0.06)] grid grid-cols-1 sm:grid-cols-12 gap-4 items-center"
        >
          <div className="sm:col-span-5 space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#F97316]">
              {tr('Customer ID', 'ग्राहक क्रमांक', 'ग्राहक आईडी')}
            </p>
            <p className="text-2xl font-mono font-extrabold text-[#0B1E3D] tracking-wide tabular-nums">
              {profile.customer_code || `VON-${profile.mobile.slice(-6)}`}
            </p>
            <p className="text-sm text-slate-600">
              {tr('Hello,', 'नमस्कार,', 'नमस्ते,')}{' '}
              <strong className="text-[#0B1E3D]">{profile.full_name}</strong>
            </p>
          </div>

          <div className="sm:col-span-4 rounded-2xl bg-orange-50/70 border border-orange-100 px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-600">
                {tr('Active Requests', 'सक्रिय अर्ज', 'सक्रिय आवेदन')}
              </p>
              <p className="text-2xl font-extrabold text-[#F97316] tabular-nums">
                {activeRequestsCount}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-orange-200 px-3.5 py-2 text-xs font-bold text-[#0B1E3D] hover:border-[#F97316] cursor-pointer"
            >
              <span>{tr('View', 'पहा', 'देखें')}</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#F97316]" />
            </button>
          </div>

          <div className="sm:col-span-3 flex sm:justify-end">
            <button
              type="button"
              onClick={() => {
                if (onOpenSupport) {
                  onOpenSupport();
                } else {
                  scrollToSection('office-support-desk');
                }
              }}
              className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1E3D] hover:bg-slate-800 text-white px-5 py-2.5 text-sm font-semibold transition-colors cursor-pointer"
            >
              <PhoneCall className="w-4 h-4 text-[#F97316]" />
              <span>{tr('Need help?', 'मदत हवी आहे?', 'मदद चाहिए?')}</span>
            </button>
          </div>
        </section>
      )}

      {/* 1B. Logged-in Customer Quick Snapshot (Recent Application + Wallet/Membership) */}
      {!isPublicLanding && (priorityApp || membershipState) && (
        <section
          aria-label={tr('Your Quick Summary', 'तुमची झटपट माहिती', 'आपका त्वरित सारांश')}
          className="grid grid-cols-1 md:grid-cols-12 gap-4"
        >
          {priorityApp && (
            <div className="md:col-span-7 rounded-2xl bg-white border border-slate-200/85 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 space-y-1.5">
                <p className="text-xs font-semibold text-slate-500">
                  {priorityApp.status === 'action_required'
                    ? tr('Action Needed on Your Request', 'तुमच्या अर्जावर कृती आवश्यक आहे', 'आपके आवेदन पर कार्रवाई जरूरी है')
                    : tr('Your Latest Request', 'तुमचा अलीकडील अर्ज', 'आपका हाल का आवेदन')}{' '}
                  · <span className="font-mono text-[#F97316]">{priorityApp.application_number}</span>
                </p>
                <h2 className="text-base font-bold text-[#0B1E3D] truncate">
                  {priorityApp.service_name}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <StatusBadge status={priorityApp.status} size="sm" />
                  <span aria-hidden="true">·</span>
                  <span>{new Date(priorityApp.submitted_at).toLocaleDateString('en-IN')}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (onOpenApplicationInTrack) {
                    onOpenApplicationInTrack(priorityApp);
                  } else {
                    onNavigate('track');
                  }
                }}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B1E3D] hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{tr('Track & View', 'स्थिती पहा', 'स्थिति देखें')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div
            className={`${
              priorityApp ? 'md:col-span-5' : 'md:col-span-12'
            } rounded-2xl bg-white border border-slate-200/85 p-4 sm:p-5 flex items-center justify-between gap-4`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500">
                  {hasActiveMembership
                    ? tr('VENUS ONE Member · 10% Off Active', 'व्हीनस वन सदस्य · १०% सवलत सुरू', 'वीनस वन सदस्य · 10% छूट सक्रिय')
                    : tr('Token Wallet & Savings', 'टोकन वॉलेट व बचत', 'टोकन वॉलेट और बचत')}
                </p>
                <p className="text-base font-extrabold text-[#0B1E3D] tabular-nums">
                  ₹{walletBalance.toLocaleString('en-IN')}{' '}
                  <span className="text-xs font-medium text-slate-500">
                    {tr('Available Balance', 'उपलब्ध शिल्लक', 'उपलब्ध शेष')}
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(hasActiveMembership ? 'apply' : 'offers')}
              className="min-h-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:border-[#F97316] px-3.5 py-2 text-xs font-semibold text-[#0B1E3D] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {hasActiveMembership
                ? tr('Apply Now', 'अर्ज करा', 'आवेदन करें')
                : tr('View Benefits', 'फायदे पहा', 'लाभ देखें')}
            </button>
          </div>
        </section>
      )}

      {/* 2. VENUS GROUP – OUR BUSINESSES & SERVICES */}
      <section id="venus-businesses-showcase" className="space-y-5 scroll-mt-20">
        <div className="space-y-1">
          <p className="text-xs font-bold text-[#F97316]">
            {tr('Complete Ecosystem', 'संपूर्ण सेवा विश्व', 'संपूर्ण सेवा संसार')}
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-[#0B1E3D] tracking-tight text-balance">
            {tr(
              'VENUS GROUP – OUR BUSINESSES & SERVICES',
              'व्हीनस ग्रुप – आमचे व्यवसाय व सेवा',
              'वीनस ग्रुप – हमारे व्यवसाय और सेवाएं'
            )}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            {tr(
              'One Group. Multiple Services. Complete Solutions.',
              'एक ग्रुप. विविध सेवा. परिपूर्ण उपाय.',
              'एक ग्रुप. अनेक सेवाएं. संपूर्ण समाधान।'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {(filteredDivisions.length > 0 ? filteredDivisions : visibleDivisions).map((division) => {
              const Icon = resolveDivisionLucideIcon(division.icon_key);
              const { primary, fallback } = resolveBusinessImage(division);
              const imgSrc = fallbackUsed[division.id] ? fallback : primary;
              const imgBroken = failedImages[division.id];
              const activeItems = resolveActiveDivisionServices(division, services);
              const displayName =
                language === 'mr' && division.name_mr?.trim()
                  ? division.name_mr
                  : division.name;
              const displayDesc =
                language === 'mr' && division.short_description_mr?.trim()
                  ? division.short_description_mr
                  : division.short_description;

              return (
                <article
                  key={division.id}
                  onClick={() => handleOpenBusiness(division)}
                  className="group rounded-2xl bg-white border border-slate-200/85 shadow-[0_2px_14px_rgba(11,30,61,0.05)] hover:shadow-[0_12px_30px_rgba(11,30,61,0.11)] hover:border-orange-200 transition-all duration-300 overflow-hidden flex flex-col justify-between cursor-pointer"
                >
                  <div>
                    <div className="aspect-[4/3] w-full bg-slate-100 relative overflow-hidden">
                      {!imgBroken ? (
                        <img
                          src={imgSrc}
                          alt={displayName}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() => {
                            if (!fallbackUsed[division.id] && primary !== fallback) {
                              setFallbackUsed((prev) => ({ ...prev, [division.id]: true }));
                            } else {
                              setFailedImages((prev) => ({ ...prev, [division.id]: true }));
                            }
                          }}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#0B1E3D] via-slate-800 to-[#173566] p-6 flex flex-col justify-center items-center text-white text-center">
                          <span className="w-12 h-12 rounded-2xl bg-[#F97316] text-white flex items-center justify-center shadow-sm mb-3">
                            <Icon className="w-6 h-6" />
                          </span>
                          <p className="text-sm font-bold">{displayName}</p>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0B1E3D]/75 via-[#0B1E3D]/15 to-transparent" />
                      <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2">
                        <span className="w-9 h-9 rounded-xl bg-white/95 text-[#F97316] flex items-center justify-center shadow-sm shrink-0">
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="text-[11px] font-semibold text-white/95 drop-shadow-xs">
                          {activeItems.length}{' '}
                          {tr('Services Available', 'सेवा उपलब्ध', 'सेवाएं उपलब्ध')}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 space-y-2.5">
                      <h3 className="text-base font-bold text-[#0B1E3D] leading-snug group-hover:text-[#F97316] transition-colors">
                        {displayName}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                        {displayDesc}
                      </p>

                      {activeItems.length > 0 && (
                        <div className="pt-2 border-t border-slate-100">
                          <p className="text-[11px] font-semibold text-slate-500 leading-relaxed">
                            {activeItems
                              .slice(0, 4)
                              .map((x) => x.listed.title)
                              .join(' · ')}
                            {activeItems.length > 4 ? ` +${activeItems.length - 4}` : ''}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenBusiness(division);
                      }}
                      className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-orange-50 hover:bg-[#F97316] text-[#EA580C] hover:text-white px-4 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                    >
                      <span>{tr('View Services', 'सेवा पहा', 'सेवाएं देखें')}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              );
            })}
        </div>
      </section>

      {/* 2B. Popular Services Quick-Start (Direct 1-Tap Apply) */}
      {popularServices.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0B1E3D]">
                {tr(
                  'Popular Services — Quick Start',
                  'लोकप्रिय सेवा — थेट अर्ज करा',
                  'लोकप्रिय सेवाएं — तुरंत आवेदन करें'
                )}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                {tr(
                  'Tap any service below to see fees, required documents, and start in 3 simple steps.',
                  'शुल्क व आवश्यक कागदपत्रे पाहण्यासाठी आणि ३ सोप्या पायऱ्यांत अर्ज करण्यासाठी खालील सेवेवर क्लिक करा.',
                  'शुल्क और जरूरी दस्तावेज देखने व 3 आसान चरणों में आवेदन करने के लिए नीचे किसी भी सेवा पर टैप करें।'
                )}
              </p>
            </div>
            {!isPublicLanding && (
              <button
                type="button"
                onClick={() => onNavigate('apply')}
                className="text-xs font-bold text-[#F97316] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{tr('See All Services', 'सर्व सेवा पहा', 'सभी सेवाएं देखें')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {popularServices.map((svc) => {
              const requiredDocsCount = svc.required_documents?.filter((d) => d.required).length ?? 0;
              return (
                <article
                  key={svc.id}
                  className="rounded-2xl bg-white border border-slate-200/85 p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-orange-200 transition-colors"
                >
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-500">
                      {svc.category_name || tr('Citizen Service', 'नागरिक सेवा', 'नागरिक सेवा')}
                      {svc.estimated_time ? ` · ${svc.estimated_time}` : ''}
                    </p>
                    <h3 className="text-sm sm:text-base font-bold text-[#0B1E3D]">{svc.name}</h3>
                    <p className="text-xs text-slate-600 line-clamp-2">
                      {svc.description ||
                        tr(
                          'Complete verified assistance with clear fee breakdown.',
                          'संपूर्ण पडताळणी आणि स्पष्ट शुल्कासह जलद सेवा.',
                          'संपूर्ण सत्यापन और स्पष्ट शुल्क के साथ भरोसेमंद सहायता।'
                        )}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-[#F97316] tabular-nums">
                        {svc.service_fee !== null
                          ? `₹${svc.service_fee.toLocaleString('en-IN')}`
                          : tr('Standard Fee', 'मानक शुल्क', 'मानक शुल्क')}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {requiredDocsCount > 0
                          ? tr(
                              `${requiredDocsCount} required doc(s)`,
                              `${requiredDocsCount} आवश्यक कागदपत्रे`,
                              `${requiredDocsCount} जरूरी दस्तावेज`
                            )
                          : tr('Minimal documents', 'कमी कागदपत्रे', 'न्यूनतम दस्तावेज')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (isPublicLanding && onInspectPublicService) {
                          onInspectPublicService({
                            service: svc,
                            subtitle: svc.category_name || undefined,
                          });
                          return;
                        }
                        handleStartService(svc);
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-orange-50 hover:bg-[#F97316] text-[#EA580C] hover:text-white px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      <span>
                        {isPublicLanding
                          ? tr('View Details & Apply', 'माहिती पहा व अर्ज करा')
                          : tr('Apply Now', 'अर्ज करा')}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 2C. Simple 3-Step Guide for Every Customer */}
      <section className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#0B1E3D]">
            {tr(
              'How Applying Works — 3 Simple Steps',
              'अर्ज करण्याची सोपी ३ टप्प्यांची पद्धत',
              'आवेदन करने का आसान 3-चरण तरीका'
            )}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Designed so anyone can apply smoothly from mobile without visiting multiple offices.',
              'प्रत्येक नागरिक मोबाईलवरून काही मिनिटांत सहज अर्ज करू शकेल अशी सोपी व्यवस्था.',
              'इतना आसान कि कोई भी नागरिक अपने मोबाइल से बिना दफ्तर के चक्कर लगाए आवेदन कर सके।'
            )}
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 space-y-1.5">
            <p className="text-xs font-bold text-[#F97316]">01.</p>
            <h3 className="text-sm font-bold text-[#0B1E3D]">
              {tr('Choose Service & Basic Info', 'सेवा निवडा व मूलभूत माहिती भरा', 'सेवा चुनें व बुनियादी जानकारी भरें')}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {tr(
                'Your saved name and mobile auto-fill automatically for fast entry.',
                'आपले नाव आणि मोबाईल नंबर प्रोफाइवरून आपोआप भरले जातात.',
                'आपका नाम और मोबाइल नंबर प्रोफ़ाइल से अपने-आप भर जाते हैं।'
              )}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 space-y-1.5">
            <p className="text-xs font-bold text-[#F97316]">02.</p>
            <h3 className="text-sm font-bold text-[#0B1E3D]">
              {tr('Saved Docs Attach Automatically', 'जतन कागदपत्रे आपोआप जोडली जातात', 'सहेजे गए दस्तावेज अपने-आप जुड़ते हैं')}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {tr(
                'Previously verified Aadhaar, PAN or Photo attach in 1 tap—no repeat uploads.',
                'आधी तपासलेले आधार, पॅन किंवा फोटो पुन्हा अपलोड करण्याची गरज नाही.',
                'पहले से सत्यापित आधार, पैन या फोटो दोबारा अपलोड करने की जरूरत नहीं।'
              )}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 space-y-1.5">
            <p className="text-xs font-bold text-[#F97316]">03.</p>
            <h3 className="text-sm font-bold text-[#0B1E3D]">
              {tr('Pay Later or Online & Track Live', 'नंतर किंवा ऑनलाइन भरा व स्थिती पहा', 'बाद में या ऑनलाइन भुगतान करें और ट्रैक करें')}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {tr(
                'Track every stage live and download finished certificates from your account.',
                'अर्जाची प्रत्येक पायरी लाइव्ह पहा आणि पूर्ण झालेले प्रमाणपत्र येथूनच डाउनलोड करा.',
                'हर चरण की लाइव स्थिति देखें और तैयार प्रमाणपत्र यहीं से डाउनलोड करें।'
              )}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Why Choose Venus — Visual Proof & Trust Showcase */}
      <section className="rounded-3xl bg-white p-5 sm:p-8 border border-slate-200/80 shadow-[0_2px_14px_rgba(11,30,61,0.05)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Left Column: Integrated Real Center & Desk Photography Collage */}
          <div className="lg:col-span-5 flex flex-col gap-3 min-w-0">
            <div className="relative rounded-2xl overflow-hidden bg-slate-900 min-h-[210px] sm:min-h-[240px] flex-1">
              {!failedImages['why_citizen_desk'] ? (
                <img
                  src={deskCitizenImg}
                  alt={tr(
                    'Venus documentation specialists verifying citizen applications at the desk',
                    'नागरिकांचे अर्ज व कागदपत्रे तपासणारे व्हीनस सेवा केंद्र तज्ज्ञ',
                    'नागरिकों के आवेदन और दस्तावेजों की जांच करते वीनस सेवा केंद्र विशेषज्ञ'
                  )}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedImages((prev) => ({ ...prev, why_citizen_desk: true }))
                  }
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[210px] bg-gradient-to-br from-[#0B1E3D] via-slate-800 to-[#173566] p-6 flex flex-col items-center justify-center text-white text-center">
                  <FileCheck2 className="w-10 h-10 text-[#F97316] mb-2" />
                  <p className="text-sm font-bold">
                    {tr('Pre-Filing Document Desk', 'कागदपत्र तपासणी कक्ष', 'दस्तावेज जांच डेस्क')}
                  </p>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1E3D]/90 via-[#0B1E3D]/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 text-white">
                <p className="text-[11px] font-semibold text-orange-300">
                  {tr(
                    'Authorized Local Facilitation Desk',
                    'अधिकृत स्थानिक सेवा केंद्र',
                    'अधिकृत स्थानीय सेवा केंद्र'
                  )}
                </p>
                <p className="text-sm sm:text-base font-bold leading-snug mt-0.5 text-balance">
                  {tr(
                    'Careful Document Review Before Every Submission',
                    'प्रत्येक अर्ज दाखल करण्यापूर्वी अचूक कागदपत्र तपासणी',
                    'हर आवेदन से पहले दस्तावेजों की सावधानीपूर्वक जांच'
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-[4/3]">
                {!failedImages['why_business_desk'] ? (
                  <img
                    src={deskBusinessImg}
                    alt={tr(
                      'Venus business compliance and tax registration desk',
                      'व्हीनस व्यवसाय व कर नोंदणी कक्ष',
                      'वीनस व्यवसाय और कर पंजीकरण डेस्क'
                    )}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, why_business_desk: true }))
                    }
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#0B1E3D] to-slate-800 p-4 flex flex-col items-center justify-center text-white text-center">
                    <ShieldCheck className="w-7 h-7 text-[#F97316] mb-1.5" />
                    <span className="text-xs font-bold">
                      {tr('Business & Tax', 'व्यवसाय व कर', 'व्यवसाय व कर')}
                    </span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1E3D]/85 via-[#0B1E3D]/25 to-transparent" />
                <p className="absolute inset-x-0 bottom-0 p-3 text-xs font-bold text-white leading-tight">
                  {tr('Business & Tax Desk', 'व्यवसाय व कर कक्ष', 'व्यवसाय और कर डेस्क')}
                </p>
              </div>

              <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-[4/3]">
                {!failedImages['why_institute_lab'] ? (
                  <img
                    src={deskInstituteImg}
                    alt={tr(
                      'Venus computer training and skill institute lab',
                      'व्हीनस संगणक प्रशिक्षण व कौशल्य प्रयोगशाळा',
                      'वीनस कंप्यूटर प्रशिक्षण और कौशल प्रयोगशाला'
                    )}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, why_institute_lab: true }))
                    }
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#0B1E3D] to-slate-800 p-4 flex flex-col items-center justify-center text-white text-center">
                    <Users className="w-7 h-7 text-[#F97316] mb-1.5" />
                    <span className="text-xs font-bold">
                      {tr('Skill Lab', 'प्रशिक्षण लॅब', 'प्रशिक्षण लैब')}
                    </span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1E3D]/85 via-[#0B1E3D]/25 to-transparent" />
                <p className="absolute inset-x-0 bottom-0 p-3 text-xs font-bold text-white leading-tight">
                  {tr('Skill & Computer Lab', 'संगणक प्रशिक्षण लॅब', 'कंप्यूटर प्रशिक्षण लैब')}
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Editorial Pillars & Single Primary Action */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-5 min-w-0">
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#F97316]">
                {tr(
                  'Trusted Citizen & Business Partner',
                  'विश्वासार्ह नागरिक व व्यवसाय भागीदार',
                  'भरोसेमंद नागरिक व व्यवसाय सहयोगी'
                )}
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#0B1E3D] tracking-tight text-balance">
                {tr('Why Choose Venus', 'व्हीनस का निवडावे', 'वीनस को क्यों चुनें')}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
                {tr(
                  'Built around document accuracy, private encrypted records, upfront service charges, and dedicated local guidance for every family and business.',
                  'अचूक कागदपत्र प्रक्रिया, सुरक्षित गोपनीय दस्तऐवज साठवण, पारदर्शक शुल्क आणि प्रत्येक कुटुंब व व्यवसायासाठी स्थानिक मार्गदर्शनावर आधारित.',
                  'सटीक दस्तावेज प्रक्रिया, सुरक्षित गोपनीय रिकॉर्ड, पारदर्शी शुल्क और हर परिवार व व्यवसाय के लिए भरोसेमंद स्थानीय मार्गदर्शन पर आधारित।'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {trustPillars.map((point, index) => {
                const Icon = point.icon;
                const stepNum = String(index + 1).padStart(2, '0');
                return (
                  <div
                    key={point.title}
                    className="rounded-2xl bg-slate-50/90 border border-slate-200/70 p-4 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/80 text-[#F97316] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                        {stepNum}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#0B1E3D]">{point.title}</h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{point.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                {tr(
                  'Online & Counter Payments · Direct Office & WhatsApp Help',
                  'ऑनलाइन व काउंटर पेमेंट · थेट कार्यालय व व्हॉट्सॲप मदत',
                  'ऑनलाइन व काउंटर भुगतान · सीधा ऑफिस व व्हाट्सएप सहयोग'
                )}
              </p>
              <button
                type="button"
                onClick={() => setCenterTourOpen(true)}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#0B1E3D] hover:bg-slate-800 text-white px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Eye className="w-4 h-4 text-[#F97316]" />
                <span>{tr('View All Center Photos', 'केंद्राचे सर्व फोटो पहा', 'केंद्र की सभी फोटो देखें')}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Important Announcements */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-[#F97316]" />
          <h2 className="text-lg font-bold text-[#0B1E3D]">
            {tr('Important Announcements', 'महत्त्वाच्या सूचना', 'महत्वपूर्ण सूचनाएं')}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {combinedAnnouncements.map((notice) => (
            <article
              key={`${notice.badge}-${notice.title}`}
              className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-[0_2px_12px_rgba(11,30,61,0.05)] space-y-2"
            >
              <span className="inline-block text-[11px] font-bold uppercase tracking-wide text-[#F97316]">
                {notice.badge}
              </span>
              <h3 className="text-sm font-bold text-[#0B1E3D]">{notice.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{notice.description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 5. Office Address (Google Maps Button) & Unified Call Desk + WhatsApp Support Section */}
      <section
        id="office-support-desk"
        className="rounded-3xl bg-white p-5 sm:p-6 border border-slate-200/80 shadow-[0_2px_12px_rgba(11,30,61,0.05)] space-y-5 scroll-mt-20"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#0B1E3D]">
              {tr(
                'Office Location & Support Desk',
                'कार्यालय पत्ता आणि मदत केंद्र',
                'कार्यालय का पता और सहायता केंद्र'
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {tr(
                "Need help? We're always here to assist you.",
                'काही अडचण आहे? आम्हाला सांगा, आम्ही मदतीसाठी आहोत.',
                'कोई परेशानी है? हमें बताइए, हम आपकी मदद के लिए हैं।'
              )}
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl w-fit max-w-full">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span className="break-words">{supportConfig?.hours || APP_CONFIG.support.hours}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-5 min-w-0 rounded-2xl bg-slate-50 border border-slate-200/80 p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#F97316] flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0 flex-1">
                <p className="text-sm font-bold text-[#0B1E3D] break-words">
                  {supportConfig?.businessName || APP_CONFIG.office.centerName}
                </p>
                <p className="text-xs text-slate-600 leading-relaxed break-words">
                  {resolvedOfficeAddress}
                </p>
              </div>
            </div>

            <a
              href={resolvedOfficeMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#EA580C] transition-colors shadow-xs"
            >
              <MapPin className="w-4 h-4 shrink-0" />
              <span>
                {tr(
                  'Open Location in Google Maps',
                  'Google Maps वर लोकेशन पहा',
                  'Google Maps पर लोकेशन देखें'
                )}
              </span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          </div>

          <div className="lg:col-span-7 min-w-0 rounded-2xl bg-slate-50 border border-slate-200/80 p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-orange-100 text-[#F97316] flex items-center justify-center shrink-0">
                  <Phone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-[#0B1E3D]">
                    {tr(
                      'Call Desk & WhatsApp Support',
                      'कॉल डेस्क आणि व्हॉट्सॲप मदत',
                      'कॉल डेस्क और व्हाट्सएप सहायता'
                    )}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {tr(
                      'Direct assistance for applications, status updates, and office queries.',
                      'अर्ज माहिती, स्थिती तपासणी आणि कार्यालयीन मदतीसाठी थेट संपर्क.',
                      'आवेदन सहायता, स्थिति जांच और कार्यालय संबंधी जानकारी के लिए सीधा संपर्क।'
                    )}
                  </p>
                </div>
              </div>
              <p className="text-base sm:text-lg font-extrabold text-[#F97316] tabular-nums shrink-0">
                {callNumber}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <a
                href={`tel:${callNumber.replace(/\s+/g, '')}`}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1E3D] text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 transition-colors shadow-xs"
              >
                <PhoneCall className="w-4 h-4 shrink-0" />
                <span>{tr('Call Now', 'आता कॉल करा', 'अभी कॉल करें')}</span>
              </a>
              <a
                href={`https://wa.me/${sanitizedWhatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] text-white text-xs sm:text-sm font-semibold hover:bg-[#EA580C] transition-colors shadow-xs"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>{tr('WhatsApp', 'व्हॉट्सॲप', 'व्हाट्सएप')}</span>
              </a>
            </div>
          </div>
        </div>

        <MobileAppDownload
          variant="card"
          apkUrl={supportConfig?.androidApkUrl}
          apkVersion={supportConfig?.androidApkVersion}
        />
      </section>

      {/* Center Tour Showcase Modal */}
      {centerTourOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="center-tour-title"
        >
          <div className="w-full max-w-2xl rounded-3xl bg-white shadow-2xl border border-slate-100 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
              <div>
                <h3 id="center-tour-title" className="text-base sm:text-lg font-bold text-[#0B1E3D]">
                  {supportConfig?.businessName || APP_CONFIG.office.centerName}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr(
                    'ONE PLATFORM. EVERY SERVICE. — Visual Overview',
                    'एक प्लॅटफॉर्म. प्रत्येक सेवा. — केंद्र दर्शन',
                    'एक प्लेटफॉर्म. हर सेवा. — केंद्र दर्शन'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCenterTourOpen(false)}
                aria-label={tr('Close center preview', 'बंद करा', 'बंद करें')}
                className="min-h-[38px] min-w-[38px] rounded-xl text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <figure className="rounded-2xl overflow-hidden border border-slate-200/80 bg-slate-50">
                  <img
                    src={heroVenusImg}
                    alt={tr(
                      'Venus Citizen Facilitation Center',
                      'व्हीनस नागरिक सुविधा केंद्र',
                      'वीनस नागरिक सुविधा केंद्र'
                    )}
                    className="w-full aspect-[16/10] object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <figcaption className="p-2.5 text-xs font-semibold text-[#0B1E3D]">
                    {tr('Front Citizen Help Desk', 'नागरिक मदत कक्ष', 'नागरिक सहायता कक्ष')}
                  </figcaption>
                </figure>
                <figure className="rounded-2xl overflow-hidden border border-slate-200/80 bg-slate-50">
                  <img
                    src={deskInstituteImg}
                    alt={tr(
                      'Venus Computer Institute Lab',
                      'व्हीनस कॉम्प्युटर इन्स्टिट्यूट लॅब',
                      'वीनस कंप्यूटर इंस्टीट्यूट लैब'
                    )}
                    className="w-full aspect-[16/10] object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <figcaption className="p-2.5 text-xs font-semibold text-[#0B1E3D]">
                    {tr(
                      'Venus Computer Institute Lab',
                      'व्हीनस संगणक प्रशिक्षण लॅब',
                      'वीनस कंप्यूटर प्रशिक्षण लैब'
                    )}
                  </figcaption>
                </figure>
                <figure className="rounded-2xl overflow-hidden border border-slate-200/80 bg-slate-50">
                  <img
                    src={deskCitizenImg}
                    alt={tr(
                      'Passport and Documentation Desk',
                      'पासपोर्ट व कागदपत्र कक्ष',
                      'पासपोर्ट और दस्तावेज डेस्क'
                    )}
                    className="w-full aspect-[16/10] object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <figcaption className="p-2.5 text-xs font-semibold text-[#0B1E3D]">
                    {tr(
                      'Passport & Revenue Certificates',
                      'पासपोर्ट व शासकीय प्रमाणपत्रे',
                      'पासपोर्ट और सरकारी प्रमाण पत्र'
                    )}
                  </figcaption>
                </figure>
                <figure className="rounded-2xl overflow-hidden border border-slate-200/80 bg-slate-50">
                  <img
                    src={deskBusinessImg}
                    alt={tr(
                      'Business Registration & Tax Desk',
                      'व्यवसाय नोंदणी व कर कक्ष',
                      'व्यवसाय पंजीकरण और कर डेस्क'
                    )}
                    className="w-full aspect-[16/10] object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <figcaption className="p-2.5 text-xs font-semibold text-[#0B1E3D]">
                    {tr(
                      'GST, Shop Act & MSME Desk',
                      'GST, शॉप ॲक्ट आणि MSME डेस्क',
                      'GST, शॉप एक्ट और MSME डेस्क'
                    )}
                  </figcaption>
                </figure>
              </div>
            </div>

            <div className="p-4 sm:px-5 border-t border-slate-100 flex items-center justify-end gap-3 bg-slate-50/70 shrink-0">
              <button
                type="button"
                onClick={() => setCenterTourOpen(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {tr('Close', 'बंद करा', 'बंद करें')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCenterTourOpen(false);
                  handlePrimaryCta();
                }}
                className="min-h-[42px] px-5 rounded-xl bg-[#F97316] text-white text-xs font-semibold hover:bg-[#EA580C] cursor-pointer"
              >
                {isPublicLanding
                  ? tr('Login & Apply', 'लॉगिन व अर्ज करा', 'लॉगिन और आवेदन करें')
                  : tr('Apply for Service', 'सेवेसाठी अर्ज करा', 'सेवा के लिए आवेदन करें')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
