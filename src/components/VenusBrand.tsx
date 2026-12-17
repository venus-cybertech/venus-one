import React, { useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';

interface VenusBrandProps {
  compact?: boolean;
  centered?: boolean;
  showTagline?: boolean;
}

export const VenusLogoImage: React.FC<{ className?: string }> = ({ className = 'h-10 w-auto' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <span className="inline-flex items-center font-extrabold tracking-tight text-[#F97316] text-lg">
        VENUS
      </span>
    );
  }

  return (
    <img
      src={APP_CONFIG.logoPath}
      alt="Venus — The Digital Planet official logo"
      className={`object-contain select-none ${className}`}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
    />
  );
};

export const VenusOneWordmark: React.FC<{
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  centered?: boolean;
}> = ({ size = 'md', showTagline = true, centered = true }) => {
  const textSize =
    size === 'lg' ? 'text-3xl' : size === 'sm' ? 'text-sm sm:text-lg' : 'text-xl';
  const badgePadding =
    size === 'lg'
      ? 'px-3 py-0.5 text-2xl'
      : size === 'sm'
      ? 'px-1.5 sm:px-2 py-0.5 text-[11px] sm:text-sm'
      : 'px-2.5 py-0.5 text-base';

  return (
    <div
      className={`flex flex-col min-w-0 ${
        centered ? 'items-center text-center' : 'items-start text-left'
      }`}
    >
      <div
        className={`inline-flex items-center gap-1 sm:gap-1.5 font-extrabold tracking-tight whitespace-nowrap ${textSize}`}
      >
        <span className="text-[#0B1E3D] italic">Venus</span>
        <span
          className={`inline-flex items-center justify-center rounded-lg bg-[#F97316] text-white italic font-extrabold leading-none shadow-xs ${badgePadding}`}
        >
          One
        </span>
      </div>
      {showTagline && (
        <div className="mt-1 flex items-center gap-2 max-w-full">
          <span className="h-[1.5px] w-4 sm:w-5 bg-[#F97316]/80 rounded-full shrink-0" aria-hidden="true" />
          <span className="text-[10px] sm:text-[11px] font-semibold tracking-wide text-[#0B1E3D] truncate">
            {APP_CONFIG.tagline}
          </span>
          <span className="h-[1.5px] w-4 sm:w-5 bg-[#F97316]/80 rounded-full shrink-0" aria-hidden="true" />
        </div>
      )}
    </div>
  );
};

export const VenusHeaderLockup: React.FC<VenusBrandProps> = ({
  compact = false,
  showTagline = true,
}) => {
  return (
    <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 max-w-full overflow-hidden">
      <VenusLogoImage
        className={
          compact
            ? 'h-5 sm:h-7 w-auto max-w-[64px] sm:max-w-[92px] shrink-0'
            : 'h-9 sm:h-10 w-auto max-w-[120px] shrink-0'
        }
      />
      <span className="h-5 sm:h-7 w-px bg-slate-200 shrink-0" aria-hidden="true" />
      <VenusOneWordmark size={compact ? 'sm' : 'md'} showTagline={showTagline} centered={false} />
    </div>
  );
};
