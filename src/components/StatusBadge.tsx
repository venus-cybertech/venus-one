import React from 'react';
import { AlertCircle, CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md';
  labelOverride?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  size = 'md',
  labelOverride,
}) => {
  const { tr, trStatus } = useLanguage();
  const normalized = (status || 'pending').toLowerCase().trim().replace(/\s+/g, '_');

  let toneClasses = 'bg-amber-50 text-amber-800 border-amber-200';
  let IconComponent: React.ComponentType<{ className?: string }> = Clock;
  let defaultLabel = trStatus(normalized);

  if (
    normalized === 'approved' ||
    normalized === 'completed' ||
    normalized === 'verified' ||
    normalized === 'paid' ||
    normalized === 'active'
  ) {
    toneClasses = 'bg-emerald-50 text-emerald-800 border-emerald-200';
    IconComponent = CheckCircle2;
    if (normalized === 'completed') {
      defaultLabel = tr('Approved', 'पूर्ण / मंजूर', 'स्वीकृत');
    }
  } else if (
    normalized === 'in_progress' ||
    normalized === 'processing'
  ) {
    toneClasses = 'bg-blue-50 text-blue-800 border-blue-200';
    IconComponent = RefreshCw;
    defaultLabel = tr('In Progress', 'प्रक्रियेत', 'प्रक्रिया में');
  } else if (normalized === 'action_required') {
    toneClasses = 'bg-blue-50 text-blue-800 border-blue-200';
    IconComponent = AlertCircle;
    defaultLabel = tr('Action Needed', 'सुधारणा आवश्यक', 'सुधार आवश्यक');
  } else if (
    normalized === 'rejected' ||
    normalized === 'suspended' ||
    normalized === 'failed' ||
    normalized === 'cancelled' ||
    normalized === 'refunded'
  ) {
    toneClasses = 'bg-red-50 text-red-800 border-red-200';
    IconComponent = XCircle;
  } else {
    toneClasses = 'bg-amber-50 text-amber-800 border-amber-200';
    IconComponent = Clock;
    if (normalized === 'pending' || normalized === 'unpaid') {
      defaultLabel =
        normalized === 'unpaid'
          ? tr('Pending Payment', 'पेमेंट बाकी', 'भुगतान शेष')
          : tr('Pending', 'प्रलंबित', 'लंबित');
    }
  }

  const sizeClasses =
    size === 'sm'
      ? 'px-2.5 py-1 text-xs gap-1.5'
      : 'px-3 py-1.5 text-xs sm:text-sm gap-1.5';

  return (
    <span
      className={`inline-flex items-center font-bold rounded-lg border whitespace-nowrap ${sizeClasses} ${toneClasses}`}
    >
      <IconComponent className={size === 'sm' ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} />
      <span>{labelOverride || defaultLabel}</span>
    </span>
  );
};
