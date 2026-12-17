import React, { useState } from 'react';
import {
  Bell,
  Compass,
  Home,
  LogOut,
  Plus,
  Search,
  Tag,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LanguageToggle } from './LanguageToggle';
import { MobileAppDownload } from './MobileAppDownload';
import { VenusHeaderLockup } from './VenusBrand';

export type AppScreen =
  | 'home'
  | 'business_details'
  | 'offers'
  | 'offer_details'
  | 'apply'
  | 'track'
  | 'profile';

interface AppShellProps {
  activeScreen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
  unreadNotifications: number;
  onOpenNotifications: () => void;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeScreen,
  onNavigate,
  unreadNotifications,
  onOpenNotifications,
  searchQuery = '',
  onSearchQueryChange,
  children,
}) => {
  const { profile, isDemoMode, logout } = useAuth();
  const { tr } = useLanguage();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  // Strictly 4 customer tabs: Home, Services, My Requests, Profile
  const bottomNavItems: Array<{
    id: AppScreen;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: tr('Home', 'होम', 'होम'), icon: Home },
    { id: 'apply', label: tr('Services', 'सेवा', 'सेवाएं'), icon: Plus },
    { id: 'track', label: tr('My Requests', 'माझे अर्ज', 'मेरे आवेदन'), icon: Compass },
    { id: 'profile', label: tr('Profile', 'प्रोफाइल', 'प्रोफ़ाइल'), icon: User },
  ];

  const desktopNavItems: Array<{
    id: AppScreen;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: tr('Home', 'होम', 'होम'), icon: Home },
    { id: 'apply', label: tr('Services', 'सेवा', 'सेवाएं'), icon: Plus },
    { id: 'track', label: tr('My Requests', 'माझे अर्ज', 'मेरे आवेदन'), icon: Compass },
    { id: 'profile', label: tr('Profile', 'प्रोफाइल', 'प्रोफ़ाइल'), icon: User },
  ];

  const isNavItemActive = (id: AppScreen) => {
    if (id === 'home' && (activeScreen === 'business_details' || activeScreen === 'offers' || activeScreen === 'offer_details')) return true;
    return activeScreen === id;
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-slate-50 text-slate-900 flex flex-col">
      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 w-full">
        {/* Sticky Header with Top Bar + Horizontal Navigation Under Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
          <div className="max-w-7xl mx-auto h-14 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 min-w-0 shrink-0 overflow-hidden">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="text-left cursor-pointer min-w-0 max-w-full overflow-hidden"
              >
                <VenusHeaderLockup compact showTagline={false} />
              </button>
            </div>

            {onSearchQueryChange ? (
              <div className="hidden md:flex flex-1 max-w-md items-center rounded-xl bg-slate-50 border border-slate-200 px-3 focus-within:bg-white focus-within:border-[#F97316] transition-colors">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder={tr(
                    'Search any service, course, or product...',
                    'कोणतीही सेवा, कोर्स किंवा उत्पादन शोधा...',
                    'कोई भी सेवा, कोर्स या उत्पाद खोजें...'
                  )}
                  aria-label={tr('Search services', 'सेवा शोधा', 'सेवाएं खोजें')}
                  className="w-full min-h-[38px] px-2.5 py-1 text-base text-[#0B1E3D] bg-transparent placeholder:text-slate-400 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchQueryChange('')}
                    aria-label={tr('Clear search', 'शोध पुसा', 'खोज हटाएं')}
                    className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <div className="hidden lg:flex items-center gap-3 min-w-0">
                <p className="text-sm font-semibold text-[#0B1E3D] truncate">
                  {profile?.full_name
                    ? `${tr('Customer Portal', 'ग्राहक पोर्टल', 'ग्राहक पोर्टल')} · ${profile.full_name}`
                    : tr('Venus One Customer Portal', 'व्हीनस वन ग्राहक पोर्टल', 'वीनस वन ग्राहक पोर्टल')}
                </p>
              </div>
            )}

            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {onSearchQueryChange && (
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen((prev) => !prev)}
                  aria-expanded={mobileSearchOpen}
                  aria-label={tr('Search services', 'सेवा शोधा', 'सेवाएं खोजें')}
                  className={`md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                    mobileSearchOpen || searchQuery.trim()
                      ? 'bg-orange-50 border-[#F97316] text-[#F97316]'
                      : 'bg-slate-50 border-slate-200 text-[#0B1E3D] hover:border-[#F97316]'
                  }`}
                >
                  {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
                </button>
              )}

              <LanguageToggle compact />
              <div>
                <MobileAppDownload variant="compact" />
              </div>
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label={tr(
                  `Notifications (${unreadNotifications} unread)`,
                  `सूचना (${unreadNotifications} न वाचलेल्या)`,
                  `सूचनाएं (${unreadNotifications} अपठित)`
                )}
                className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#0B1E3D] hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Bell className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
                {unreadNotifications > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#F97316] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('profile')}
                aria-label={tr('Open Profile', 'प्रोफाइल उघडा', 'प्रोफ़ाइल खोलें')}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <span className="w-8 h-8 rounded-full bg-[#F97316] text-white flex items-center justify-center font-bold text-xs shadow-xs">
                  {profile?.full_name ? profile.full_name.charAt(0).toUpperCase() : 'V'}
                </span>
              </button>

              <button
                type="button"
                onClick={logout}
                className="hidden lg:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isDemoMode ? tr('Exit Demo', 'डेमो बाहेर', 'डेमो से बाहर') : tr('Logout', 'लॉगआउट', 'लॉगआउट')}</span>
              </button>
            </div>
          </div>

          {/* Horizontal Navigation Bar Directly Below Header */}
          <nav
            aria-label={tr('Primary Navigation', 'मुख्य नेव्हिगेशन', 'मुख्य नेविगेशन')}
            className="hidden lg:block border-t border-slate-100 bg-white"
          >
            <div className="max-w-7xl mx-auto px-6 lg:px-8 py-2 overflow-x-auto no-scrollbar">
              <div className="mx-auto w-max min-w-full flex items-center justify-center gap-2">
                {desktopNavItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = isNavItemActive(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      className={`min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-[#F97316] text-white shadow-xs'
                          : 'text-slate-700 hover:bg-orange-50 hover:text-[#EA580C]'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#F97316]'}`}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </nav>

          {onSearchQueryChange && mobileSearchOpen && (
            <div className="md:hidden border-t border-slate-200/80 bg-white px-3 py-2.5">
              <div className="flex items-center rounded-xl bg-slate-50 border border-slate-200 px-3 focus-within:bg-white focus-within:border-[#F97316] transition-colors">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder={tr(
                    'Search any service, course, or product...',
                    'कोणतीही सेवा, कोर्स किंवा उत्पादन शोधा...',
                    'कोई भी सेवा, कोर्स या उत्पाद खोजें...'
                  )}
                  aria-label={tr('Search services', 'सेवा शोधा', 'सेवाएं खोजें')}
                  className="w-full min-h-[44px] px-2.5 py-1.5 text-base text-[#0B1E3D] bg-transparent placeholder:text-slate-400 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchQueryChange('')}
                    aria-label={tr('Clear search', 'शोध पुसा', 'खोज हटाएं')}
                    className="p-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}
        </header>

        {/* Explicit Preview / Demo Mode Ribbon */}
        {isDemoMode && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <p className="font-medium">
              <strong>{tr('Preview / Demo Mode:', 'प्रीव्ह्यू / डेमो मोड:', 'प्रीव्यू / डेमो मोड:')}</strong>{' '}
              {tr(
                'Displaying sample preview data only.',
                'फक्त नमुना माहिती दाखवली जात आहे.',
                'केवल नमूना डेटा दिखाया जा रहा है।'
              )}
            </p>
            <button
              type="button"
              onClick={logout}
              className="font-semibold text-[#EA580C] underline hover:text-amber-950 whitespace-nowrap cursor-pointer"
            >
              {tr('Exit Demo Mode', 'डेमो मोड बाहेर पडा', 'डेमो मोड से बाहर निकलें')}
            </button>
          </div>
        )}

        {/* Scrollable Content */}
        <main className="flex-1 w-full min-w-0 max-w-7xl mx-auto px-3.5 sm:px-4 lg:px-8 py-5 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation: Strictly 4 Tabs (Home, Services, My Requests, Profile) */}
      <nav
        aria-label={tr('Mobile Navigation', 'मोबाइल नेव्हिगेशन', 'मोबाइल नेविगेशन')}
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 grid grid-cols-4 items-center"
      >
        {bottomNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = isNavItemActive(item.id);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors cursor-pointer ${
                isActive ? 'text-[#F97316] bg-orange-50/80' : 'text-slate-600 hover:text-[#0B1E3D]'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-xs font-semibold leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
