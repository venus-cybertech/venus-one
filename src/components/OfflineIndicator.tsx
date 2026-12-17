import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { tr } = useLanguage();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#0B1E3D] px-3.5 py-2 text-xs font-medium text-white shadow-lg border border-slate-700"
    >
      <WifiOff className="w-4 h-4 text-[#F97316] shrink-0" />
      <span>{tr('Offline — Showing cached app shell', 'ऑफलाइन — कॅश केलेला ॲप दाखवत आहे', 'ऑफ़लाइन — सहेजा गया ऐप दिख रहा है')}</span>
    </div>
  );
};
