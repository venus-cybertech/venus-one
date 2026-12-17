import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  IndianRupee,
  LogIn,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { useLanguage } from '../context/LanguageContext';
import { computeLocalPricingBreakdown } from '../services/membershipService';
import type {
  BusinessDivision,
  BusinessDivisionListedService,
  ServiceItem,
} from '../types/database';

export interface PublicServicePreviewTarget {
  service: ServiceItem | null;
  division?: BusinessDivision | null;
  listedService?: BusinessDivisionListedService | null;
  subtitle?: string;
}

interface PublicServiceDetailsPageProps {
  target: PublicServicePreviewTarget;
  onBack: () => void;
  onProceedToLogin: (service: ServiceItem | null) => void;
  onProceedToRegister: (service: ServiceItem | null) => void;
  onOpenBusinessDivision?: (division: BusinessDivision) => void;
}

export const PublicServiceDetailsPage: React.FC<PublicServiceDetailsPageProps> = ({
  target,
  onBack,
  onProceedToLogin,
  onProceedToRegister,
  onOpenBusinessDivision,
}) => {
  const { tr, language } = useLanguage();
  const { service, division, listedService, subtitle } = target;

  const title = service?.name || listedService?.title || division?.name || tr('Service Details', 'सेवा तपशील');
  const categoryLabel =
    subtitle ||
    service?.category_name ||
    (language === 'mr' && division?.name_mr ? division.name_mr : division?.name) ||
    tr('Venus Public Services', 'व्हीनस पब्लिक सर्व्हिसेस');
  const description =
    service?.description ||
    listedService?.description ||
    (language === 'mr' && division?.short_description_mr
      ? division.short_description_mr
      : division?.short_description) ||
    '';

  const breakdown = service ? computeLocalPricingBreakdown({ service }) : null;
  const whatsappDigits = APP_CONFIG.support.whatsapp.replace(/\D/g, '') || '919356542082';

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-4 py-2 text-xs sm:text-sm font-semibold text-[#0B1E3D] hover:bg-slate-50 shadow-xs cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#F97316]" />
          <span>{tr('Back to Services', 'सेवांकडे परत जा')}</span>
        </button>

        {division && onOpenBusinessDivision && (
          <button
            type="button"
            onClick={() => onOpenBusinessDivision(division)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#0B1E3D] hover:border-[#F97316] cursor-pointer"
          >
            <span>{tr('Explore Full Division', 'संपूर्ण विभाग पहा')}</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#F97316]" />
          </button>
        )}
      </div>

      {/* Headline Banner */}
      <section className="rounded-3xl bg-[#0B1E3D] text-white p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-300">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{categoryLabel}</span>
          </span>
          {service?.estimated_time && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 bg-white/10 px-3 py-1 rounded-lg">
              <Clock className="w-3.5 h-3.5 text-[#F97316]" />
              <span>
                {tr('Estimated Time:', 'अंदाजित वेळ:')} {service.estimated_time}
              </span>
            </span>
          )}
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold leading-tight">{title}</h1>

        {description && (
          <p className="text-sm text-slate-200 leading-relaxed max-w-3xl">{description}</p>
        )}

        <div className="pt-2 flex flex-wrap items-center gap-3">
          {service ? (
            <>
              <button
                type="button"
                onClick={() => onProceedToLogin(service)}
                className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-5 py-2.5 text-sm font-bold cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" />
                <span>{tr('Login & Apply Now', 'लॉगिन करून अर्ज करा')}</span>
              </button>
              <button
                type="button"
                onClick={() => onProceedToRegister(service)}
                className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white px-5 py-2.5 text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4 text-orange-300" />
                <span>{tr('New Customer? Register', 'नवीन ग्राहक नोंदणी करा')}</span>
              </button>
            </>
          ) : (
            <>
              <a
                href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
                  `Hello Venus Group, I would like complete details for ${title}.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-5 py-2.5 text-sm font-bold whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{tr('Enquire on WhatsApp', 'व्हॉट्सॲपवर विचारा')}</span>
              </a>
              <button
                type="button"
                onClick={() => onProceedToLogin(null)}
                className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white px-5 py-2.5 text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-4 h-4 text-orange-300" />
                <span>{tr('Login to Apply', 'लॉगिन करा')}</span>
              </button>
            </>
          )}
        </div>
      </section>

      {/* Main Details Grid (Matches Apply Section Information) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left 2 Columns: Documents & Information Needed */}
        <div className="lg:col-span-2 space-y-5">
          {/* Required & Optional Documents (Same list shown in Apply Step 2) */}
          <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#0B1E3D] flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-[#F97316]" />
                  <span>{tr('Documents Needed (Step 2 Preview)', 'आवश्यक कागदपत्रे')}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {tr(
                    'Any verified documents already in your Venus account are reused automatically. You can also apply and upload remaining documents later.',
                    'तुमच्या खात्यातील आधीची तपासलेली कागदपत्रे आपोआप वापरली जातात. कागदपत्रांशिवायही तुम्ही अर्ज सुरू करू शकता.'
                  )}
                </p>
              </div>
            </div>

            {service?.required_documents && service.required_documents.length > 0 ? (
              <ul className="space-y-2.5">
                {service.required_documents.map((doc) => (
                  <li
                    key={doc.key}
                    className="rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          doc.required !== false ? 'text-[#F97316]' : 'text-slate-400'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0B1E3D]">{doc.label}</p>
                        {doc.hint && <p className="text-xs text-slate-500 mt-0.5">{doc.hint}</p>}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-bold shrink-0 ${
                        doc.required !== false ? 'text-[#EA580C]' : 'text-slate-500'
                      }`}
                    >
                      {doc.required !== false
                        ? tr('Recommended', 'शिफारस केलेले')
                        : tr('Optional', 'ऐच्छिक')}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600">
                {tr(
                  'Standard KYC ID (Aadhaar / PAN) is reviewed at our service desk depending on your request.',
                  'तुमच्या विनंतीनुसार ओळखपत्राची (आधार / पॅन) तपासणी आमच्या सेवा केंद्रावर केली जाते.'
                )}
              </div>
            )}
          </section>

          {/* Basic Form Details Asked in Step 1 */}
          {service?.form_schema && service.form_schema.length > 0 && (
            <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-3">
              <h2 className="text-base sm:text-lg font-bold text-[#0B1E3D] flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#F97316]" />
                <span>{tr('Details Asked in Step 1', 'पायरी १ मध्ये विचारली जाणारी माहिती')}</span>
              </h2>
              <p className="text-xs text-slate-500">
                {tr(
                  'Your profile details fill automatically after login. Only essential details are needed—our team handles all remaining paperwork.',
                  'लॉगिन केल्यावर तुमची माहिती आपोआप भरली जाते. फक्त आवश्यक माहिती भरा—उर्वरित सर्व काम आमचे कर्मचारी करतात.'
                )}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {service.form_schema.map((field) => (
                  <div
                    key={field.key}
                    className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 text-xs"
                  >
                    <p className="font-semibold text-[#0B1E3D]">{field.label}</p>
                    {field.options && field.options.length > 0 && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {tr('Options:', 'पर्याय:')} {field.options.join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Simple 3-Step Flow Overview */}
          <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-3">
            <h2 className="text-base font-bold text-[#0B1E3D]">
              {tr('How Applying Works (3 Simple Steps)', 'अर्ज कसा करावा (फक्त ३ सोपे टप्पे)')}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1">
                <p className="font-bold text-[#F97316]">{tr('Step 1', 'पायरी १')}</p>
                <p className="font-bold text-[#0B1E3D]">{tr('Basic Details', 'मूळ माहिती')}</p>
                <p className="text-slate-600">
                  {tr('Auto-filled from your account; choose Self or Family.', 'खात्यातून माहिती आपोआप येते.')}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1">
                <p className="font-bold text-[#F97316]">{tr('Step 2', 'पायरी २')}</p>
                <p className="font-bold text-[#0B1E3D]">{tr('Documents', 'कागदपत्रे')}</p>
                <p className="text-slate-600">
                  {tr('Reuse verified docs or upload scans anytime.', 'आधीची कागदपत्रे वापरा किंवा नवीन अपलोड करा.')}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1">
                <p className="font-bold text-[#F97316]">{tr('Step 3', 'पायरी ३')}</p>
                <p className="font-bold text-[#0B1E3D]">{tr('Review & Submit', 'तपासा व सबमिट करा')}</p>
                <p className="text-slate-600">
                  {tr('Pay online or Pay Later at our center.', 'ऑनलाइन किंवा केंद्रावर रोख भरा.')}
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Transparent Fee Breakdown */}
        <aside className="space-y-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 sticky top-20">
            <h2 className="text-base font-bold text-[#0B1E3D] flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-[#F97316]" />
              <span>{tr('Fee Breakdown', 'शुल्क तपशील')}</span>
            </h2>

            {breakdown ? (
              <>
                <div className="space-y-2.5 text-xs sm:text-sm tabular-nums border-b border-slate-100 pb-3.5">
                  <div className="flex justify-between text-slate-600">
                    <span>{tr('Government Fee', 'शासकीय शुल्क')}</span>
                    <span className="font-semibold text-[#0B1E3D]">
                      ₹{breakdown.govt_fee.toLocaleString('en-IN')}
                    </span>
                  </div>
                  {breakdown.third_party_fee > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>{tr('Third-Party / Portal Fee', 'तृतीय-पक्ष शुल्क')}</span>
                      <span className="font-semibold text-[#0B1E3D]">
                        ₹{breakdown.third_party_fee.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>{tr('Venus Service Charge', 'व्हीनस सेवा शुल्क')}</span>
                    <span className="font-semibold text-[#0B1E3D]">
                      ₹{breakdown.service_charge.toLocaleString('en-IN')}
                    </span>
                  </div>
                  {Number(service?.urgent_charge ?? 0) > 0 && (
                    <div className="flex justify-between text-slate-500">
                      <span>{tr('Optional Urgent Processing', 'तातडीची प्रक्रिया (ऐच्छिक)')}</span>
                      <span className="font-semibold">
                        +₹{Number(service?.urgent_charge ?? 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-baseline justify-between tabular-nums">
                  <span className="text-xs font-bold uppercase text-slate-500">
                    {tr('Total Payable', 'एकूण रक्कम')}
                  </span>
                  <span className="text-2xl font-extrabold text-[#0B1E3D]">
                    ₹{breakdown.original_price.toLocaleString('en-IN')}
                  </span>
                </div>

                {breakdown.membership_discount_eligible && breakdown.service_charge > 0 && (
                  <div className="rounded-xl bg-orange-50 border border-orange-200 p-3 text-xs text-[#0B1E3D] space-y-0.5">
                    <p className="font-bold text-[#EA580C]">
                      {tr('10% Member Discount Eligible', 'सदस्यांना १०% सूट लागू')}
                    </p>
                    <p className="text-slate-600">
                      {tr(
                        `Annual Members save ₹${Math.round((breakdown.service_charge * 10) / 100)} on Service Charges.`,
                        `वार्षिक सदस्यांना सेवा शुल्कावर ₹${Math.round((breakdown.service_charge * 10) / 100)} बचत होते.`
                      )}
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onProceedToLogin(service)}
                  className="w-full min-h-[46px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{tr('Login & Apply Now', 'लॉगिन करून अर्ज करा')}</span>
                </button>
              </>
            ) : (
              <div className="space-y-3 text-xs text-slate-600">
                <p>
                  {tr(
                    'This service uses a custom quote or direct consultation depending on your requirement.',
                    'या सेवेचे शुल्क तुमच्या गरजेनुसार सेवा केंद्रावर निश्चित केले जाते.'
                  )}
                </p>
                <a
                  href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
                    `Hello Venus Group, please share fees and details for ${title}.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-xs inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{tr('Get Fee Quote on WhatsApp', 'व्हॉट्सॲपवर शुल्क विचारा')}</span>
                </a>
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
              <ShieldCheck className="w-4 h-4 text-[#F97316] shrink-0" />
              <span>
                {tr(
                  'Transparent fees · Safe encrypted vault · Dedicated staff tracking',
                  'पारदर्शक शुल्क · सुरक्षित कागदपत्रे · विश्वासू सेवा'
                )}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
