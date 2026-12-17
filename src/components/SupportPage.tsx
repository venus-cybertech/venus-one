import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Phone,
  PhoneCall,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { useLanguage } from '../context/LanguageContext';
import { fetchSupportConfig } from '../services/supabaseRepository';
import type { SupportConfig } from '../types/database';
import { LanguageToggle } from './LanguageToggle';

export const SupportPage: React.FC<{
  onBack?: () => void;
  isModal?: boolean;
  hasActiveMembership?: boolean;
}> = ({
  onBack,
  isModal = false,
  hasActiveMembership = false,
}) => {
  const { tr, isMarathi } = useLanguage();
  const [config, setConfig] = useState<SupportConfig | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    fetchSupportConfig().then(setConfig);
  }, []);

  const callNumber = config?.phone || APP_CONFIG.support.phone;
  const whatsappRaw = config?.whatsapp || APP_CONFIG.support.whatsapp;
  const sanitizedWhatsapp = whatsappRaw ? whatsappRaw.replace(/\D/g, '') : '919356542082';
  const resolvedMapUrl = config?.officeMapUrl || APP_CONFIG.office.mapUrl;

  const localizedFaqs = isMarathi
    ? [
        {
          question: 'नोंदणी केल्यानंतर आपले खाते सुरू होण्यासाठी किती वेळ लागतो?',
          answer:
            'ग्राहक नोंदणी लगेच सक्रिय होते. १०-अंकी मोबाईल नंबर आणि ६-अंकी पिनसह नोंदणी पूर्ण केल्यावर आपण लगेच लॉगिन करून अर्ज करू शकता.',
        },
        {
          question: 'मी कुटुंबातील सदस्यासाठी किंवा इतरांसाठी अर्ज सादर करू शकतो का?',
          answer:
            'होय. अर्ज करा विभागातील पायरी १ मध्ये "कुटुंबातील / इतर व्यक्तीसाठी" निवडा आणि अर्जदाराचे नाव, मोबाईल नंबर व नाते भरा.',
        },
        {
          question: 'अर्ज सादर करताना पेमेंटचे कोणते पर्याय उपलब्ध आहेत?',
          answer:
            'आपण "आता ऑनलाइन भरा" किंवा "नंतर भरा (रोख / ऑफिस)" पर्याय निवडू शकता. सर्व ऑफर्स आणि सदस्यत्व सवलती सुरक्षितपणे तपासल्या जातात.',
        },
        {
          question: 'सेवा अर्जांसाठी कोणते कागदपत्र फॉरमॅट स्वीकारले जातात?',
          answer:
            'प्रत्येक कागदपत्रासाठी कमाल ५ MB पर्यंत PDF, JPG आणि PNG फाइल्स स्वीकारल्या जातात. आपली सर्व ओळखपत्रे खाजगी स्टोरेजमध्ये सुरक्षित राहतात.',
        },
      ]
    : config?.faqs ?? [];

  return (
    <div className="space-y-5">
      {hasActiveMembership && (
        <div className="rounded-2xl bg-[#0B1E3D] text-white p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#F97316]">
              {tr(
                'PRIORITY MEMBER SUPPORT ACTIVE',
                'प्राधान्य सदस्य मदत सक्रिय',
                'प्राथमिकता सदस्य सहायता सक्रिय'
              )}
            </p>
            <p className="text-xs text-slate-200 mt-0.5">
              {tr(
                'Your VENUS ONE Annual Membership includes priority queue on Call Desk & WhatsApp.',
                'आपल्या व्हीनस वन वार्षिक सदस्यत्वामध्ये कॉल डेस्क व व्हॉट्सॲपवर प्राधान्य मदत समाविष्ट आहे.',
                'आपकी वीनस वन वार्षिक सदस्यता में कॉल डेस्क और व्हाट्सएप पर प्राथमिकता सहायता शामिल है।'
              )}
            </p>
          </div>
        </div>
      )}

      {!isModal && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0B1E3D]">
              {tr('Help & Customer Support', 'मदत व ग्राहक सहाय्य केंद्र', 'मदद और ग्राहक सहायता केंद्र')}
            </h1>
            <p className="text-xs sm:text-sm font-medium text-[#EA580C] mt-0.5">
              {tr(
                "Need help? We're always here to assist you.",
                'काही अडचण आहे? आम्हाला सांगा, आम्ही मदतीसाठी आहोत.',
                'कोई परेशानी है? हमें बताइए, हम आपकी मदद के लिए हैं।'
              )}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {tr(
                'Reach Venus Public Servises support for application help, PIN resets, or office visits.',
                'अर्ज सहाय्य, पिन रीसेट किंवा कार्यालय भेटीसाठी Venus Public Servises शी संपर्क साधा.',
                'आवेदन सहायता, पिन रीसेट या कार्यालय विजिट के लिए Venus Public Servises से संपर्क करें।'
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onBack && <LanguageToggle compact />}
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
              >
                {tr('Back', 'मागे', 'वापस')}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Unified Call Desk & WhatsApp Support + Office Location */}
      <div className={`grid grid-cols-1 ${isModal ? 'gap-3.5' : 'md:grid-cols-2 gap-4'}`}>
        <div className="rounded-2xl bg-slate-50/80 p-4 sm:p-5 border border-slate-200/80 flex flex-col justify-between gap-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#F97316] flex items-center justify-center shrink-0">
                <Phone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#0B1E3D]">
                  {tr(
                    'Call Desk & WhatsApp Support',
                    'कॉल डेस्क आणि व्हॉट्सॲप मदत',
                    'कॉल डेस्क और व्हाट्सएप सहायता'
                  )}
                </h2>
                <p className="text-xs font-bold text-[#F97316] tabular-nums mt-0.5">
                  {callNumber}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <a
              href={`tel:${callNumber.replace(/\s+/g, '')}`}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B1E3D] text-white text-xs font-semibold hover:bg-slate-800"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>{tr('Call Now', 'आता कॉल करा', 'अभी कॉल करें')}</span>
            </a>
            <a
              href={`https://wa.me/${sanitizedWhatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F97316] text-white text-xs font-semibold hover:bg-[#EA580C]"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{tr('WhatsApp', 'व्हॉट्सॲप', 'व्हाट्सएप')}</span>
            </a>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-50/80 p-4 sm:p-5 border border-slate-200/80 flex flex-col justify-between gap-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-[#F97316] flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#0B1E3D]">
                {tr('Office Location', 'कार्यालय पत्ता', 'कार्यालय का पता')}
              </h2>
              <p className="text-xs text-slate-600 truncate">
                {config?.businessName || APP_CONFIG.office.centerName}
              </p>
            </div>
          </div>
          <a
            href={resolvedMapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-[#0B1E3D] text-xs font-semibold hover:bg-slate-50"
          >
            <MapPin className="w-3.5 h-3.5 text-[#F97316]" />
            <span>
              {tr(
                'Open Location in Google Maps',
                'Google Maps वर लोकेशन पहा',
                'Google Maps पर लोकेशन देखें'
              )}
            </span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {(config?.hours || APP_CONFIG.support.hours) && (
        <div className="rounded-xl bg-emerald-50/70 px-4 py-2.5 border border-emerald-200/70 flex items-center gap-2 text-xs font-medium text-emerald-800">
          <Clock className="w-4 h-4 shrink-0" />
          <span>
            {tr('Support Hours:', 'मदत वेळ:', 'सहायता समय:')} {config?.hours || APP_CONFIG.support.hours}
          </span>
        </div>
      )}

      {/* FAQs */}
      <section className="rounded-2xl bg-white border border-slate-200/80 divide-y divide-slate-100">
        <div className="px-4 py-3.5">
          <h2 className="text-sm font-bold text-[#0B1E3D]">
            {tr(
              'Frequently Asked Questions',
              'नेहमी विचारले जाणारे प्रश्न',
              'अक्सर पूछे जाने वाले प्रश्न'
            )}
          </h2>
        </div>
        {localizedFaqs.map((faq, idx) => {
          const isOpen = openFaq === idx;
          return (
            <div key={faq.question}>
              <button
                type="button"
                onClick={() => setOpenFaq(isOpen ? null : idx)}
                className="w-full p-4 text-left flex items-center justify-between gap-3 hover:bg-slate-50/70 cursor-pointer"
              >
                <span className="text-xs sm:text-sm font-semibold text-[#0B1E3D]">
                  {faq.question}
                </span>
                {isOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#F97316] shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </button>
              {isOpen && (
                <div className="px-4 pb-4 text-xs text-slate-600 leading-relaxed">
                  {faq.answer}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
};
