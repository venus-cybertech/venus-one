import React, { useEffect, useState } from 'react';
import { Briefcase, FileCheck2, GraduationCap, Landmark, ShieldCheck } from 'lucide-react';
import type { ServiceItem } from '../types/database';
import { resolveServiceImage } from '../services/serviceMedia';

interface ServiceImageProps {
  service?: Pick<ServiceItem, 'name' | 'slug' | 'category_name' | 'image_url'> | null;
  alt: string;
  className?: string;
  compact?: boolean;
}

export const ServiceImage: React.FC<ServiceImageProps> = ({
  service,
  alt,
  className = 'w-full h-full object-cover',
  compact = false,
}) => {
  const { primary, fallback } = resolveServiceImage(service);
  const [src, setSrc] = useState<string>(primary);
  const [failedAll, setFailedAll] = useState(false);

  useEffect(() => {
    setSrc(primary);
    setFailedAll(false);
  }, [primary]);

  if (failedAll) {
    const label = `${service?.name ?? ''} ${service?.category_name ?? ''}`.toLowerCase();
    const Icon = label.includes('bank')
      ? Landmark
      : label.includes('edu') || label.includes('ccc')
      ? GraduationCap
      : label.includes('biz') || label.includes('business') || label.includes('gst') || label.includes('shop')
      ? Briefcase
      : label.includes('cert') || label.includes('life')
      ? FileCheck2
      : ShieldCheck;

    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0B1E3D] via-[#173566] to-[#1E3A6D] text-white ${
          compact ? 'p-2' : 'p-4'
        } ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="rounded-xl bg-white/10 p-2 text-[#F97316]">
          <Icon className={compact ? 'w-5 h-5' : 'w-7 h-7'} />
        </div>
        {!compact && (
          <span className="mt-1.5 text-[10px] font-bold tracking-wide text-orange-100 text-center line-clamp-1">
            {service?.category_name || 'Venus One'}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => {
        if (src !== fallback) {
          setSrc(fallback);
        } else {
          setFailedAll(true);
        }
      }}
      className={className}
    />
  );
};
