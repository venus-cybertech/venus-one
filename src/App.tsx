import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  LogIn,
  MapPin,
  MessageCircle,
  PhoneCall,
  Search,
  Shield,
  UserCheck,
  X,
} from 'lucide-react';
import { AppShell, type AppScreen } from './components/AppShell';
import { ApplyWizard } from './components/ApplyWizard';
import { BusinessDetailsPage } from './components/BusinessDetailsPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeDashboard } from './components/HomeDashboard';
import { LanguageToggle } from './components/LanguageToggle';
import { LegalModal } from './components/LegalModal';
import { LoginScreen } from './components/LoginScreen';
import { MobileAppDownload } from './components/MobileAppDownload';
import { OfferDetailsPage } from './components/OfferDetailsPage';
import { OffersPage } from './components/OffersPage';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfilePage, type ProfileTab } from './components/ProfilePage';
import {
  PublicServiceDetailsPage,
  type PublicServicePreviewTarget,
} from './components/PublicServiceDetailsPage';
import { RegisterScreen } from './components/RegisterScreen';
import { SplashScreen } from './components/SplashScreen';
import { SupportModal } from './components/SupportModal';
import { TrackApplicationPage } from './components/TrackApplicationPage';
import { VenusHeaderLockup } from './components/VenusBrand';
import { APP_CONFIG } from './config/appConfig';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ForceEnglishScope, LanguageProvider, useLanguage } from './context/LanguageContext';
import { DEFAULT_BUSINESS_DIVISIONS } from './services/businessDivisions';
import {
  DEMO_APPLICATIONS,
  DEMO_BUSINESS_DIVISIONS,
  DEMO_COUPONS,
  DEMO_CUSTOMER_MEMBERSHIPS,
  DEMO_DOCUMENTS,
  DEMO_MEMBERSHIP_PAYMENTS,
  DEMO_MEMBERSHIP_PLAN,
  DEMO_MEMBERSHIP_WALLETS,
  DEMO_NOTIFICATIONS,
  DEMO_OFFERS,
  DEMO_PAYMENTS,
  DEMO_REFERRAL_PROGRAM,
  DEMO_REFERRALS,
  DEMO_SERVICES,
  DEMO_WALLET_TRANSACTIONS,
} from './services/demoStore';
import {
  fetchCustomerMembershipState,
  isMembershipCurrentlyActive,
} from './services/membershipService';
import {
  fetchBusinessDivisions,
  fetchCustomerApplications,
  fetchCustomerDocuments,
  fetchCustomerNotifications,
  fetchCustomerPayments,
  fetchOffersMarketplace,
  fetchServiceCatalog,
  markNotificationRead,
} from './services/supabaseRepository';
import type {
  ApplicationDocument,
  AppliedOfferSelection,
  BusinessDivision,
  CustomerApplication,
  CustomerMembership,
  CustomerMembershipState,
  CustomerReferral,
  MembershipPayment,
  NotificationItem,
  OfferCoupon,
  OfferItem,
  PaymentRecord,
  ReferralProgram,
  ServiceItem,
} from './types/database';

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await factory();
    } catch {
      await new Promise((resolve) => window.setTimeout(resolve, 300));
      return await factory();
    }
  });
}

const AdminDashboard = lazyWithRetry(() =>
  import('./admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const AdminLoginScreen = lazyWithRetry(() =>
  import('./admin/AdminLoginScreen').then((m) => ({ default: m.AdminLoginScreen }))
);
const StaffLoginScreen = lazyWithRetry(() =>
  import('./staff/StaffLoginScreen').then((m) => ({ default: m.StaffLoginScreen }))
);
const StaffDashboard = lazyWithRetry(() =>
  import('./staff/StaffDashboard').then((m) => ({ default: m.StaffDashboard }))
);
const LeadManagerDashboard = lazyWithRetry(() =>
  import('./leads/LeadManagerDashboard').then((m) => ({ default: m.LeadManagerDashboard }))
);

const PageFallback: React.FC = () => {
  const { tr } = useLanguage();
  return (
    <div className="space-y-4 py-4" aria-busy="true" aria-label={tr('Loading screen', 'स्क्रीन लोड होत आहे', 'स्क्रीन लोड हो रही है')}>
      <div className="h-24 rounded-2xl bg-white border border-slate-100 animate-pulse" />
      <div className="h-44 rounded-2xl bg-white border border-slate-100 animate-pulse" />
    </div>
  );
};

const VenusOneContent: React.FC = () => {
  const { isAuthenticated, isDemoMode, profile, session } = useAuth();
  const { tr } = useLanguage();

  const [showSplash, setShowSplash] = useState(true);
  const [guestView, setGuestView] = useState<
    | 'landing'
    | 'business_details'
    | 'service_details'
    | 'login'
    | 'admin_login'
    | 'staff_login'
    | 'register'
  >(() => {
    const path = `${window.location.pathname} ${window.location.hash}`.toLowerCase();
    if (path.includes('admin')) return 'admin_login';
    if (path.includes('staff')) return 'staff_login';
    if (path.includes('login')) return 'login';
    return 'landing';
  });
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [landingSearchQuery, setLandingSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const [activeScreen, setActiveScreen] = useState<AppScreen>('home');
  const [profileTab, setProfileTab] = useState<ProfileTab>('overview');
  const [businessDivisions, setBusinessDivisions] = useState<BusinessDivision[]>(
    DEFAULT_BUSINESS_DIVISIONS
  );
  const [selectedBusiness, setSelectedBusiness] = useState<BusinessDivision | null>(null);
  const [publicServicePreview, setPublicServicePreview] =
    useState<PublicServicePreviewTarget | null>(null);
  const [preselectedService, setPreselectedService] = useState<ServiceItem | null>(null);
  const [selectedOffer, setSelectedOffer] = useState<OfferItem | null>(null);
  const [appliedOffer, setAppliedOffer] = useState<AppliedOfferSelection | null>(null);
  const [trackTargetApp, setTrackTargetApp] = useState<CustomerApplication | null>(null);

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [applications, setApplications] = useState<CustomerApplication[]>([]);
  const [documents, setDocuments] = useState<ApplicationDocument[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [coupons, setCoupons] = useState<OfferCoupon[]>([]);
  const [referralProgram, setReferralProgram] = useState<ReferralProgram | null>(null);
  const [referrals, setReferrals] = useState<CustomerReferral[]>([]);
  const [offersError, setOffersError] = useState<string | null>(null);
  const [membershipState, setMembershipState] = useState<CustomerMembershipState | null>(null);

  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const wasAuthenticatedRef = useRef(false);

  const loadCustomerData = useCallback(async () => {
    if (!isAuthenticated || !profile) return;

    if (isDemoMode) {
      setServices(DEMO_SERVICES);
      setBusinessDivisions(DEMO_BUSINESS_DIVISIONS);
      setApplications(DEMO_APPLICATIONS);
      setDocuments(DEMO_DOCUMENTS);
      setPayments(DEMO_PAYMENTS);
      setNotifications(DEMO_NOTIFICATIONS);
      setOffers(DEMO_OFFERS);
      setCoupons(DEMO_COUPONS);
      setReferralProgram(DEMO_REFERRAL_PROGRAM);
      setReferrals(DEMO_REFERRALS);
      const demoMems = DEMO_CUSTOMER_MEMBERSHIPS.filter((m) => m.customer_id === profile.id);
      const demoPays = DEMO_MEMBERSHIP_PAYMENTS.filter((p) => p.customer_id === profile.id);
      const demoWallet = DEMO_MEMBERSHIP_WALLETS.find((w) => w.customer_id === profile.id) ?? {
        customer_id: profile.id,
        token_balance: 0,
        total_credited: 0,
        total_debited: 0,
        updated_at: new Date().toISOString(),
      };
      const demoWTxns = DEMO_WALLET_TRANSACTIONS.filter((t) => t.customer_id === profile.id);
      setMembershipState({
        plan: DEMO_MEMBERSHIP_PLAN,
        activeMembership: demoMems.find((m) => isMembershipCurrentlyActive(m)) ?? null,
        memberships: demoMems,
        membershipPayments: demoPays,
        wallet: demoWallet,
        walletTransactions: demoWTxns,
      });
      setDataError(null);
      setOffersError(null);
      return;
    }

    setDataLoading(true);
    setDataError(null);
    setOffersError(null);

    try {
      const [catRes, bizList, appRes, docRes, payRes, notifRes, offersRes, memRes] =
        await Promise.all([
          fetchServiceCatalog(),
          fetchBusinessDivisions(false),
          fetchCustomerApplications(profile.id, 0, 50),
          fetchCustomerDocuments(profile.id),
          fetchCustomerPayments(profile.id),
          fetchCustomerNotifications(profile.id),
          fetchOffersMarketplace(profile.id),
          session?.accessToken
            ? fetchCustomerMembershipState(profile.id, session.accessToken)
            : Promise.resolve({ data: null, error: null }),
        ]);

      const errors: string[] = [];
      if (catRes.error) errors.push(catRes.error);
      if (appRes.error) errors.push(appRes.error);
      if (docRes.error) errors.push(docRes.error);
      if (payRes.error) errors.push(payRes.error);
      if (notifRes.error) errors.push(notifRes.error);

      if (catRes.data) setServices(catRes.data.services);
      setBusinessDivisions(bizList);
      if (appRes.data) setApplications(appRes.data.items);
      if (docRes.data) setDocuments(docRes.data);
      if (payRes.data) setPayments(payRes.data);
      if (notifRes.data) setNotifications(notifRes.data);
      if (memRes.data) setMembershipState(memRes.data);

      if (offersRes.data) {
        setOffers(offersRes.data.offers);
        setCoupons(offersRes.data.coupons);
        setReferralProgram(offersRes.data.referralProgram);
        setReferrals(offersRes.data.referrals);
      }
      if (offersRes.error) {
        setOffersError(offersRes.error);
      }

      if (errors.length > 0) {
        setDataError(errors[0]);
      }
    } finally {
      setDataLoading(false);
    }
  }, [isAuthenticated, isDemoMode, profile, session?.accessToken]);

  // Preload public showcase divisions & active services safely for public landing
  useEffect(() => {
    if (isAuthenticated) return;
    fetchBusinessDivisions(false).then(setBusinessDivisions);
    fetchServiceCatalog().then((res) => {
      if (res.data?.services && res.data.services.length > 0) {
        setServices(res.data.services);
      } else {
        setServices(DEMO_SERVICES);
      }
    });
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      wasAuthenticatedRef.current = true;
      loadCustomerData();
      if (preselectedService) {
        setActiveScreen('apply');
      }
    } else {
      const loggedOutFromSession = wasAuthenticatedRef.current;
      wasAuthenticatedRef.current = false;
      setActiveScreen('home');
      setProfileTab('overview');
      setSelectedBusiness(null);
      if (loggedOutFromSession) {
        setPreselectedService(null);
      }
      setSelectedOffer(null);
      setAppliedOffer(null);
      setTrackTargetApp(null);
    }
  }, [isAuthenticated, loadCustomerData, preselectedService]);

  const handleNavigate = (screen: AppScreen) => {
    if (screen !== 'apply') {
      setPreselectedService(null);
      setAppliedOffer(null);
    }
    if (screen !== 'offer_details') setSelectedOffer(null);
    if (screen !== 'business_details') setSelectedBusiness(null);
    if (screen === 'profile') setProfileTab('overview');
    setActiveScreen(screen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleHomeSearchChange = (value: string) => {
    setLandingSearchQuery(value);
    if (value.trim()) {
      if (
        !isAuthenticated &&
        (guestView === 'business_details' || guestView === 'service_details')
      ) {
        setSelectedBusiness(null);
        setPublicServicePreview(null);
        setGuestView('landing');
      } else if (isAuthenticated && activeScreen !== 'home') {
        setSelectedBusiness(null);
        setActiveScreen('home');
      }
    }
  };

  const handleOpenNotificationsInProfile = () => {
    setProfileTab('notifications_support');
    setActiveScreen('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenMembership = () => {
    setProfileTab('membership');
    setActiveScreen('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRefreshMembership = useCallback(async () => {
    if (isDemoMode || !profile?.id || !session?.accessToken) return;
    const res = await fetchCustomerMembershipState(profile.id, session.accessToken);
    if (res.data) setMembershipState(res.data);
  }, [isDemoMode, profile?.id, session?.accessToken]);

  const handleDemoMembershipRequest = (payload: {
    payment_mode: 'online' | 'upi' | 'cash';
    upi_reference?: string;
    notes?: string;
  }) => {
    if (!membershipState || !profile?.id) return;
    const nowIso = new Date().toISOString();
    const newMem: CustomerMembership = {
      id: `mem-demo-${Date.now()}`,
      customer_id: profile.id,
      membership_number: `VNS-MEM-${Math.floor(100000 + Math.random() * 900000)}`,
      plan_id: 1,
      status: 'pending_payment',
      purchase_price: membershipState.plan.price,
      discount_percent: membershipState.plan.service_discount_percent,
      starts_at: null,
      expires_at: null,
      priority_support: membershipState.plan.priority_support_enabled,
      created_at: nowIso,
    };
    const newPay: MembershipPayment = {
      id: `mpay-demo-${Date.now()}`,
      membership_id: newMem.id,
      customer_id: profile.id,
      payment_type: membershipState.activeMembership ? 'renewal' : 'purchase',
      amount: membershipState.plan.price,
      payment_mode: payload.payment_mode,
      payment_status: 'pending',
      upi_reference: payload.upi_reference ?? null,
      tokens_credited: 0,
      notes: payload.notes ?? null,
      created_at: nowIso,
    };
    setMembershipState((prev) =>
      prev
        ? {
            ...prev,
            memberships: [newMem, ...prev.memberships],
            membershipPayments: [newPay, ...prev.membershipPayments],
          }
        : prev
    );
  };

  const handleDemoWalletDebit = (tokensUsed: number, appNumber: string) => {
    if (tokensUsed <= 0) return;
    setMembershipState((prev) => {
      if (!prev) return prev;
      const before = prev.wallet.token_balance;
      const actualDebit = Math.min(before, Math.max(0, tokensUsed));
      if (actualDebit <= 0) return prev;
      const after = before - actualDebit;
      const nowIso = new Date().toISOString();
      return {
        ...prev,
        wallet: {
          ...prev.wallet,
          token_balance: after,
          total_debited: prev.wallet.total_debited + actualDebit,
          updated_at: nowIso,
        },
        walletTransactions: [
          {
            id: `wtxn-demo-${Date.now()}`,
            customer_id: prev.wallet.customer_id,
            membership_id: prev.activeMembership?.id ?? null,
            transaction_type: 'debit',
            amount: actualDebit,
            balance_before: before,
            balance_after: after,
            description: `Token redemption for service application (${appNumber})`,
            reference_code: appNumber,
            created_by: prev.wallet.customer_id,
            created_at: nowIso,
          },
          ...prev.walletTransactions,
        ],
      };
    });
  };

  const handleProceedWithOffer = (selection: AppliedOfferSelection) => {
    setAppliedOffer(selection);
    setPreselectedService(selection.services[0] || null);
    setActiveScreen('apply');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleApplyOfferQuick = (offer: OfferItem) => {
    if (offer.offer_type === 'combo' && offer.eligible_services.length > 0) {
      const original = offer.eligible_services.reduce(
        (sum, s) => sum + (s.service_fee ?? 0),
        0
      );
      const finalPrice =
        offer.combo_price !== null && offer.combo_price !== undefined
          ? offer.combo_price
          : Math.max(0, original - offer.discount_value);
      handleProceedWithOffer({
        offer,
        services: offer.eligible_services,
        original_amount: original,
        discount_amount: Math.max(0, original - finalPrice),
        final_amount: finalPrice,
      });
      return;
    }

    setSelectedOffer(offer);
    setActiveScreen('offer_details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleApplyCouponToService = (coupon: OfferCoupon, service: ServiceItem) => {
    const original = service.service_fee ?? 0;
    let discount =
      coupon.discount_type === 'percentage'
        ? (original * coupon.discount_value) / 100
        : coupon.discount_value;
    if (coupon.max_discount && discount > coupon.max_discount) {
      discount = coupon.max_discount;
    }
    discount = Math.min(original, Math.round(discount));
    handleProceedWithOffer({
      coupon,
      services: [service],
      original_amount: original,
      discount_amount: discount,
      final_amount: Math.max(0, original - discount),
    });
  };

  const handleMarkNotificationRead = async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    if (!isDemoMode) {
      await markNotificationRead(id);
    }
  };

  if (showSplash) {
    return <SplashScreen onContinue={() => setShowSplash(false)} />;
  }

  if (!isAuthenticated) {
    return (
      <>
        {guestView === 'register' ? (
          <RegisterScreen
            onBackToLogin={() => setGuestView('login')}
            onOpenLegal={(doc) => setLegalDoc(doc)}
          />
        ) : guestView === 'admin_login' ? (
          <ForceEnglishScope>
            <Suspense fallback={<PageFallback />}>
              <AdminLoginScreen
                onBackToCustomer={() => setGuestView('login')}
                onGoToStaffLogin={() => setGuestView('staff_login')}
              />
            </Suspense>
          </ForceEnglishScope>
        ) : guestView === 'staff_login' ? (
          <ForceEnglishScope>
            <Suspense fallback={<PageFallback />}>
              <StaffLoginScreen
                onBackToCustomer={() => setGuestView('login')}
                onGoToAdminLogin={() => setGuestView('admin_login')}
              />
            </Suspense>
          </ForceEnglishScope>
        ) : guestView === 'login' ? (
          <LoginScreen
            onNavigateRegister={() => setGuestView('register')}
            onNavigateAdminLogin={() => setGuestView('admin_login')}
            onNavigateStaffLogin={() => setGuestView('staff_login')}
            onOpenSupport={() => setSupportModalOpen(true)}
            onOpenLegal={(doc) => setLegalDoc(doc)}
            onOpenLanding={() => setGuestView('landing')}
          />
        ) : (
          <div className="min-h-screen w-full bg-slate-50 flex flex-col">
            <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
              <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBusiness(null);
                    setPublicServicePreview(null);
                    setGuestView('landing');
                    setLandingSearchQuery('');
                    setMobileSearchOpen(false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="min-w-0 shrink-0 text-left cursor-pointer"
                >
                  <VenusHeaderLockup compact showTagline={false} />
                </button>

                {/* Desktop & Tablet Integrated Header Search Bar */}
                <div className="hidden md:flex flex-1 max-w-md items-center rounded-xl bg-slate-50 border border-slate-200 px-3 focus-within:bg-white focus-within:border-[#F97316] transition-colors">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="search"
                    value={landingSearchQuery}
                    onChange={(e) => handleHomeSearchChange(e.target.value)}
                    placeholder={tr(
                      'Search any service, course, product, or business...',
                      'कोणतीही सेवा, कोर्स, उत्पादन किंवा व्यवसाय शोधा...',
                      'कोई भी सेवा, कोर्स, उत्पाद या व्यवसाय खोजें...'
                    )}
                    aria-label={tr(
                      'Search Venus Group businesses and services',
                      'व्हीनस ग्रुप व्यवसाय व सेवा शोधा',
                      'वीनस ग्रुप व्यवसाय और सेवाएं खोजें'
                    )}
                    className="w-full min-h-[38px] px-2.5 py-1.5 text-xs sm:text-sm text-[#0B1E3D] bg-transparent placeholder:text-slate-400 focus:outline-none"
                  />
                  {landingSearchQuery && (
                    <button
                      type="button"
                      onClick={() => handleHomeSearchChange('')}
                      aria-label={tr('Clear search', 'शोध पुसा', 'खोज हटाएं')}
                      className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                  {/* Mobile Header Search Button */}
                  <button
                    type="button"
                    onClick={() => setMobileSearchOpen((prev) => !prev)}
                    aria-expanded={mobileSearchOpen}
                    aria-label={tr('Search services', 'सेवा शोधा', 'सेवाएं खोजें')}
                    className={`md:hidden min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                      mobileSearchOpen || landingSearchQuery.trim()
                        ? 'bg-orange-50 border-[#F97316] text-[#F97316]'
                        : 'bg-slate-50 border-slate-200 text-[#0B1E3D] hover:border-[#F97316]'
                    }`}
                  >
                    {mobileSearchOpen ? (
                      <X className="w-4 h-4" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSupportModalOpen(true)}
                    className="hidden lg:inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold text-[#0B1E3D] hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {tr('Help & Support', 'मदत व सहाय्य', 'सहायता व सपोर्ट')}
                  </button>
                  <MobileAppDownload variant="compact" />
                  <LanguageToggle compact />
                  <button
                    type="button"
                    onClick={() => setGuestView('login')}
                    className="min-h-[36px] sm:min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] px-2.5 sm:px-4 py-1.5 text-[11px] sm:text-xs font-semibold text-white whitespace-nowrap shrink-0 shadow-xs cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                    <span>{tr('Login', 'लॉगिन', 'लॉगिन')}</span>
                  </button>
                </div>
              </div>

              {/* Mobile Expandable Search Bar */}
              {mobileSearchOpen && (
                <div className="md:hidden border-t border-slate-200/80 bg-white px-3 py-2.5">
                  <div className="flex items-center rounded-xl bg-slate-50 border border-slate-200 px-3 focus-within:bg-white focus-within:border-[#F97316] transition-colors">
                    <Search className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      type="search"
                      autoFocus
                      value={landingSearchQuery}
                      onChange={(e) => handleHomeSearchChange(e.target.value)}
                      placeholder={tr(
                        'Search any service, course, product, or business...',
                        'कोणतीही सेवा, कोर्स, उत्पादन किंवा व्यवसाय शोधा...',
                        'कोई भी सेवा, कोर्स, उत्पाद या व्यवसाय खोजें...'
                      )}
                      aria-label={tr('Search services', 'सेवा शोधा', 'सेवाएं खोजें')}
                      className="w-full min-h-[40px] px-2.5 py-1.5 text-sm text-[#0B1E3D] bg-transparent placeholder:text-slate-400 focus:outline-none"
                    />
                    {landingSearchQuery && (
                      <button
                        type="button"
                        onClick={() => handleHomeSearchChange('')}
                        aria-label={tr('Clear search', 'शोध पुसा', 'खोज हटाएं')}
                        className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </header>

            <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8">
              {guestView === 'service_details' && publicServicePreview ? (
                <PublicServiceDetailsPage
                  target={publicServicePreview}
                  onBack={() => {
                    setPublicServicePreview(null);
                    setGuestView(selectedBusiness ? 'business_details' : 'landing');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onProceedToLogin={(svc) => {
                    if (svc) setPreselectedService(svc);
                    setGuestView('login');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onProceedToRegister={(svc) => {
                    if (svc) setPreselectedService(svc);
                    setGuestView('register');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onOpenBusinessDivision={(div) => {
                    setPublicServicePreview(null);
                    setSelectedBusiness(div);
                    setGuestView('business_details');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              ) : guestView === 'business_details' && selectedBusiness ? (
                <Suspense fallback={<PageFallback />}>
                  <BusinessDetailsPage
                    division={selectedBusiness}
                    allDivisions={businessDivisions}
                    services={services}
                    isPublicLanding
                    onBack={() => {
                      setSelectedBusiness(null);
                      setGuestView('landing');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onSelectDivision={(div) => {
                      setSelectedBusiness(div);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onApplyService={(svc) => {
                      setPublicServicePreview({
                        service: svc,
                        division: selectedBusiness,
                        subtitle: selectedBusiness.name,
                      });
                      setGuestView('service_details');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onOpenGeneralApply={() => setGuestView('login')}
                    onOpenSupport={() => setSupportModalOpen(true)}
                  />
                </Suspense>
              ) : (
                <HomeDashboard
                  isPublicLanding
                  businessDivisions={businessDivisions}
                  services={services}
                  searchQuery={landingSearchQuery}
                  onSearchQueryChange={handleHomeSearchChange}
                  onSelectBusiness={(div) => {
                    setSelectedBusiness(div);
                    setGuestView('business_details');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onInspectPublicService={(target) => {
                    setPublicServicePreview(target);
                    setGuestView('service_details');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onApplyService={(svc) => {
                    setPublicServicePreview({
                      service: svc,
                      subtitle: svc.category_name || undefined,
                    });
                    setGuestView('service_details');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onNavigate={() => setGuestView('login')}
                  onOpenLogin={() => setGuestView('login')}
                />
              )}
            </main>

            <footer className="bg-[#0B1E3D] text-slate-300 border-t border-slate-800 py-10 px-4 sm:px-6">
              <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-8">
                <div className="md:col-span-4 space-y-3">
                  <p className="text-base font-bold text-white tracking-tight">
                    VENUS GROUP · Venus One
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {tr(
                      'ONE PLATFORM. EVERY SERVICE. Trusted Venus Public Services, Cybertech Institute, Health Sciences, E-Store Hardware, and Digital Solutions under one roof.',
                      'एक प्लॅटफॉर्म. प्रत्येक सेवा. व्हीनस पब्लिक सर्व्हिसेस, सायबरटेक इन्स्टिट्यूट, हेल्थ सायन्सेस, ई-स्टोअर हार्डवेअर आणि डिजिटल सेवा एकाच छताखाली.',
                      'एक प्लेटफॉर्म. हर सेवा. वीनस पब्लिक सर्विसेज, साइबरटेक इंस्टीट्यूट, हेल्थ साइंसेज, ई-स्टोर हार्डवेयर और डिजिटल सेवाएं एक ही छत के नीचे।'
                    )}
                  </p>
                  <p className="text-[11px] text-orange-300 font-semibold">
                    {APP_CONFIG.support.hours}
                  </p>
                </div>

                <div className="md:col-span-4 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-orange-300">
                    {tr('Our Businesses', 'आमचे व्यवसाय', 'हमारे व्यवसाय')}
                  </p>
                  <ul className="grid grid-cols-1 gap-1.5 text-xs">
                    {businessDivisions
                      .filter((d) => d.is_visible !== false)
                      .map((div) => (
                        <li key={div.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBusiness(div);
                              setGuestView('business_details');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="text-left text-slate-300 hover:text-[#F97316] transition-colors cursor-pointer"
                          >
                            {div.name}
                          </button>
                        </li>
                      ))}
                  </ul>
                </div>

                <div className="md:col-span-4 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-orange-300">
                    {tr('Contact & Portals', 'संपर्क आणि पोर्टल्स', 'संपर्क और पोर्टल')}
                  </p>
                  <div className="space-y-2 text-xs">
                    <p className="text-slate-300">{APP_CONFIG.office.addressLine}</p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <a
                        href={`tel:${APP_CONFIG.support.phone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1.5 text-white font-semibold hover:text-[#F97316]"
                      >
                        <PhoneCall className="w-3.5 h-3.5 text-[#F97316]" />
                        <span>{APP_CONFIG.support.phone}</span>
                      </a>
                      <a
                        href={`https://wa.me/${APP_CONFIG.support.whatsapp.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-white font-semibold hover:text-[#F97316]"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-[#F97316]" />
                        <span>{tr('WhatsApp', 'व्हॉट्सॲप', 'व्हाट्सएप')}</span>
                      </a>
                      <a
                        href={APP_CONFIG.office.mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-white font-semibold hover:text-[#F97316]"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#F97316]" />
                        <span>{tr('Maps', 'नकाशा', 'मैप')}</span>
                      </a>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => setSupportModalOpen(true)}
                      className="font-semibold text-slate-200 hover:text-[#F97316] cursor-pointer"
                    >
                      {tr('Help & Support', 'मदत व सहाय्य', 'सहायता व सपोर्ट')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setLegalDoc('privacy')}
                      className="font-semibold text-slate-200 hover:text-[#F97316] cursor-pointer"
                    >
                      {tr('Privacy Policy', 'गोपनीयता धोरण', 'गोपनीयता नीति')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setLegalDoc('terms')}
                      className="font-semibold text-slate-200 hover:text-[#F97316] cursor-pointer"
                    >
                      {tr('Terms', 'नियम व अटी', 'नियम व शर्तें')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuestView('staff_login')}
                      className="inline-flex items-center gap-1 font-semibold text-slate-200 hover:text-[#F97316] cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-[#F97316]" />
                      <span>{tr('Staff Login', 'स्टाफ लॉगिन', 'स्टाफ लॉगिन')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuestView('admin_login')}
                      className="inline-flex items-center gap-1 font-semibold text-slate-200 hover:text-[#F97316] cursor-pointer"
                    >
                      <Shield className="w-3.5 h-3.5 text-[#F97316]" />
                      <span>{tr('Admin Login', 'अॅडमिन लॉगिन', 'एडमिन लॉगिन')}</span>
                    </button>
                  </div>
                </div>
              </div>
            </footer>
          </div>
        )}
        <SupportModal open={supportModalOpen} onClose={() => setSupportModalOpen(false)} />
        <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
        <OfflineIndicator />
      </>
    );
  }

  if (profile?.role === 'admin' || profile?.role === 'super_admin') {
    return (
      <ForceEnglishScope>
        <Suspense fallback={<PageFallback />}>
          <AdminDashboard />
        </Suspense>
        <OfflineIndicator />
      </ForceEnglishScope>
    );
  }

  if (profile?.role === 'staff') {
    return (
      <ForceEnglishScope>
        <Suspense fallback={<PageFallback />}>
          <StaffDashboard />
        </Suspense>
        <OfflineIndicator />
      </ForceEnglishScope>
    );
  }

  if (profile?.role === 'lead_manager') {
    return (
      <ForceEnglishScope>
        <Suspense fallback={<PageFallback />}>
          <LeadManagerDashboard />
        </Suspense>
        <OfflineIndicator />
      </ForceEnglishScope>
    );
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <>
      <AppShell
        activeScreen={activeScreen}
        onNavigate={handleNavigate}
        unreadNotifications={unreadCount}
        onOpenNotifications={handleOpenNotificationsInProfile}
        searchQuery={landingSearchQuery}
        onSearchQueryChange={handleHomeSearchChange}
      >
        <Suspense fallback={<PageFallback />}>
          {/* 1. HOME – Venus Group & Trust */}
          {activeScreen === 'home' && (
            <HomeDashboard
              onNavigate={handleNavigate}
              businessDivisions={businessDivisions}
              services={services}
              applications={applications}
              membershipState={membershipState}
              searchQuery={landingSearchQuery}
              onSearchQueryChange={handleHomeSearchChange}
              onSelectBusiness={(div) => {
                setSelectedBusiness(div);
                setActiveScreen('business_details');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onApplyService={(svc) => {
                setPreselectedService(svc);
                setActiveScreen('apply');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenApplicationInTrack={(app) => {
                setTrackTargetApp(app);
                setActiveScreen('track');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenSupport={() => setSupportModalOpen(true)}
            />
          )}

          {/* 1B. BUSINESS DETAILS – Dedicated Division & Service Explorer */}
          {activeScreen === 'business_details' && selectedBusiness && (
            <BusinessDetailsPage
              division={selectedBusiness}
              allDivisions={businessDivisions}
              services={services}
              onBack={() => {
                setSelectedBusiness(null);
                setActiveScreen('home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onSelectDivision={(div) => {
                setSelectedBusiness(div);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onApplyService={(svc) => {
                setPreselectedService(svc);
                setActiveScreen('apply');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenGeneralApply={() => handleNavigate('apply')}
              onOpenSupport={() => setSupportModalOpen(true)}
            />
          )}

          {activeScreen === 'business_details' && !selectedBusiness && (
            <HomeDashboard
              onNavigate={handleNavigate}
              businessDivisions={businessDivisions}
              services={services}
              onSelectBusiness={(div) => {
                setSelectedBusiness(div);
                setActiveScreen('business_details');
              }}
            />
          )}

          {/* 2. OFFERS – All Promotions */}
          {activeScreen === 'offers' && (
            <OffersPage
              offers={offers}
              coupons={coupons}
              services={services}
              referralProgram={referralProgram}
              referrals={referrals}
              membershipState={membershipState}
              loading={dataLoading}
              error={offersError}
              onRetry={loadCustomerData}
              onOpenMembership={handleOpenMembership}
              onViewOfferDetails={(offer) => {
                setSelectedOffer(offer);
                setActiveScreen('offer_details');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onApplyOfferQuick={handleApplyOfferQuick}
              onApplyCouponToService={handleApplyCouponToService}
            />
          )}

          {activeScreen === 'offer_details' && selectedOffer && (
            <OfferDetailsPage
              offer={selectedOffer}
              membershipState={membershipState}
              onOpenMembership={handleOpenMembership}
              onBack={() => {
                setSelectedOffer(null);
                setActiveScreen('offers');
              }}
              onProceedWithOffer={handleProceedWithOffer}
            />
          )}

          {activeScreen === 'offer_details' && !selectedOffer && (
            <OffersPage
              offers={offers}
              coupons={coupons}
              services={services}
              referralProgram={referralProgram}
              referrals={referrals}
              membershipState={membershipState}
              loading={dataLoading}
              error={offersError}
              onRetry={loadCustomerData}
              onOpenMembership={handleOpenMembership}
              onViewOfferDetails={(offer) => {
                setSelectedOffer(offer);
                setActiveScreen('offer_details');
              }}
              onApplyOfferQuick={handleApplyOfferQuick}
              onApplyCouponToService={handleApplyCouponToService}
            />
          )}

          {/* 3. APPLY – All Services & Guided Application */}
          {activeScreen === 'apply' && (
            <ApplyWizard
              services={services}
              customerDocuments={documents}
              pastApplications={applications}
              preselectedService={preselectedService}
              appliedOffer={appliedOffer}
              membershipState={membershipState}
              loading={dataLoading}
              error={dataError}
              onRetry={loadCustomerData}
              onClearPreselected={() => setPreselectedService(null)}
              onClearAppliedOffer={() => setAppliedOffer(null)}
              onOpenMembership={handleOpenMembership}
              onDemoWalletDebit={handleDemoWalletDebit}
              onDemoApplicationCreated={(demoApp, uploadedDocs, demoPayment) => {
                setApplications((prev) => [demoApp, ...prev]);
                setPayments((prev) => [demoPayment, ...prev]);
                const nextDocs: ApplicationDocument[] = uploadedDocs.map((d, i) => ({
                  id: `doc-demo-${Date.now()}-${i}`,
                  application_id: demoApp.id,
                  application_number: demoApp.application_number,
                  service_name: demoApp.service_name,
                  customer_id: demoApp.customer_id,
                  document_name: d.document_name,
                  doc_key: d.doc_key ?? null,
                  original_filename: d.original_filename ?? null,
                  storage_path: d.storage_path,
                  mime_type: d.mime_type,
                  file_size: d.file_size,
                  source_document_id: d.source_document_id ?? null,
                  verification_status: d.verification_status ?? 'pending',
                  is_reusable: !d.source_document_id,
                  document_category: 'customer_upload',
                  uploaded_at: demoApp.submitted_at,
                }));
                setDocuments((prev) => [...nextDocs, ...prev]);
                setNotifications((prev) => [
                  {
                    id: `notif-demo-${Date.now()}`,
                    user_id: demoApp.customer_id,
                    application_id: demoApp.id,
                    type: 'application_submitted',
                    title: 'Application Submitted (Demo Mode)',
                    message: `Demo application ${demoApp.application_number} created.`,
                    is_read: false,
                    created_at: demoApp.submitted_at,
                  },
                  ...prev,
                ]);
              }}
              onSuccessDone={() => {
                setPreselectedService(null);
                setAppliedOffer(null);
                if (!isDemoMode) {
                  loadCustomerData();
                }
                setTrackTargetApp(null);
                setActiveScreen('track');
              }}
            />
          )}

          {/* 4. TRACK – Applications Only */}
          {activeScreen === 'track' && (
            <TrackApplicationPage
              applications={applications}
              payments={payments}
              services={services}
              initialSelected={trackTargetApp}
              loading={dataLoading}
              error={dataError}
              onRetry={loadCustomerData}
              onApplyNew={() => handleNavigate('apply')}
              onReapplyService={(svc) => {
                setPreselectedService(svc);
                setActiveScreen('apply');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {/* 5. PROFILE – Complete Customer Account */}
          {activeScreen === 'profile' && (
            <ProfilePage
              applications={applications}
              documents={documents}
              payments={payments}
              notifications={notifications}
              membershipState={membershipState}
              loading={dataLoading}
              error={dataError}
              initialTab={profileTab}
              onRetry={loadCustomerData}
              onRefreshMembership={handleRefreshMembership}
              onDemoMembershipRequest={handleDemoMembershipRequest}
              onMarkNotificationRead={handleMarkNotificationRead}
              onOpenApplicationInTrack={(app) => {
                setTrackTargetApp(app);
                setActiveScreen('track');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onDocumentAdded={(doc) => setDocuments((prev) => [doc, ...prev])}
              onDocumentRemoved={(docId) =>
                setDocuments((prev) => prev.filter((d) => d.id !== docId))
              }
              onOpenLegal={(doc) => setLegalDoc(doc)}
              onOpenSupport={() => setSupportModalOpen(true)}
              onPaymentUpdated={(updated) =>
                setPayments((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
              }
            />
          )}
        </Suspense>
      </AppShell>

      <SupportModal
        open={supportModalOpen}
        onClose={() => setSupportModalOpen(false)}
        hasActiveMembership={isMembershipCurrentlyActive(membershipState?.activeMembership)}
      />
      <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
      <OfflineIndicator />
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <VenusOneContent />
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
