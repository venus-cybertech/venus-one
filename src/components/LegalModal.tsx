import React from 'react';
import { X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface LegalModalProps {
  doc: 'terms' | 'privacy' | null;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ doc, onClose }) => {
  const { tr } = useLanguage();
  if (!doc) return null;

  const isPrivacy = doc === 'privacy';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl border border-slate-100 max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 id="legal-modal-title" className="text-lg font-bold text-[#0B1E3D]">
            {isPrivacy
              ? tr('Privacy Policy — Venus One', 'गोपनीयता धोरण — व्हीनस वन', 'गोपनीयता नीति — व्हीनस वन')
              : tr('Terms & Conditions — Venus One', 'नियम व अटी — व्हीनस वन', 'नियम व शर्तें — व्हीनस वन')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close document', 'बंद करा', 'बंद करें')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-4 overflow-y-auto space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          {isPrivacy ? (
            <>
              <p>
                <strong>{tr('1. Identity & Document Protection:', '१. ओळखपत्र व कागदपत्र सुरक्षा:', '1. पहचान और दस्तावेज़ सुरक्षा:')}</strong>{' '}
                {tr(
                  'Identity proofs (such as Aadhaar, PAN, and supporting certificates) uploaded to Venus One are stored inside a private storage bucket accessible only to you and authorized Venus Public Servises staff assigned to process your application.',
                  'व्हीनस वन वर अपलोड केलेले आधार, पॅन आणि इतर प्रमाणपत्रे सुरक्षित खाजगी स्टोरेजमध्ये साठवली जातात व ती फक्त आपल्या आणि अधिकृत कर्मचाऱ्यांच्या प्रवेशासाठी उपलब्ध राहतात.',
                  'व्हीनस वन पर अपलोड किए गए आधार, पैन और अन्य प्रमाणपत्र सुरक्षित निजी स्टोरेज में रखे जाते हैं और केवल आपके तथा अधिकृत कर्मचारियों के लिए उपलब्ध रहते हैं।'
                )}
              </p>
              <p>
                <strong>{tr('2. PIN & Credential Security:', '२. पिन आणि खाते सुरक्षा:', '2. पिन और खाता सुरक्षा:')}</strong>{' '}
                {tr(
                  'Your 6-digit security PIN is never stored in plaintext and is verified exclusively on secure server-side functions using cryptographic hashing with rate-limiting.',
                  'आपला ६-अंकी सुरक्षा पिन कधीही उघड स्वरूपात साठवला जात नाही; तो सर्व्हरवर सुरक्षित एन्क्रिप्टेड पद्धतीने तपासला जातो.',
                  'आपका 6 अंकों का सुरक्षा पिन कभी भी सादे रूप में सहेजा नहीं जाता; इसे सर्वर पर सुरक्षित एन्क्रिप्टेड तरीके से सत्यापित किया जाता है।'
                )}
              </p>
              <p>
                <strong>{tr('3. Prohibited Data Collection:', '३. गोपनीय माहिती संरक्षण:', '3. गोपनीय जानकारी की सुरक्षा:')}</strong>{' '}
                {tr(
                  'Venus One does not request, store, or log Aadhaar OTPs, UPI PINs, card numbers, or internet banking passwords.',
                  'व्हीनस वन कधीही आधार OTP, UPI पिन, कार्ड क्रमांक किंवा नेटबँकिंग पासवर्ड विचारत नाही किंवा साठवत नाही.',
                  'व्हीनस वन कभी भी आधार OTP, UPI पिन, कार्ड नंबर या इंटरनेट बैंकिंग पासवर्ड नहीं मांगता और न ही सहेजता है।'
                )}
              </p>
            </>
          ) : (
            <>
              <p>
                <strong>{tr('1. Account Verification:', '१. खाते पडताळणी:', '1. खाता सत्यापन:')}</strong>{' '}
                {tr(
                  'New customer registrations remain in a pending state until reviewed and activated by an authorized Venus Public Servises administrator.',
                  'नवीन ग्राहक नोंदणी अधिकृत ॲडमिनकडून तपासणी आणि मंजुरी मिळेपर्यंत प्रलंबित राहते.',
                  'नए ग्राहक पंजीकरण की समीक्षा और स्वीकृति अधिकृत एडमिन द्वारा किए जाने तक वह लंबित स्थिति में रहता है।'
                )}
              </p>
              <p>
                <strong>{tr('2. Application Accuracy:', '२. अर्जाची अचूकता:', '2. आवेदन की सटीकता:')}</strong>{' '}
                {tr(
                  'Customers are responsible for ensuring that submitted applicant details and supporting documents are authentic and accurate.',
                  'सादर केलेली माहिती आणि अपलोड केलेली कागदपत्रे खरी व अचूक असण्याची जबाबदारी ग्राहकाची असेल.',
                  'प्रस्तुत की गई जानकारी और अपलोड किए गए दस्तावेज़ों की प्रामाणिकता व सटीकता की जिम्मेदारी ग्राहक की होगी।'
                )}
              </p>
              <p>
                <strong>{tr('3. Service Fees & Timelines:', '३. सेवा शुल्क आणि कालावधी:', '3. सेवा शुल्क और समय-सीमा:')}</strong>{' '}
                {tr(
                  'Displayed service fees and estimated working days are configured by Venus Public Servises and depend on government or institutional processing schedules.',
                  'दाखवलेले सेवा शुल्क आणि अंदाजित कामकाजाचे दिवस शासकीय व संस्थात्मक प्रक्रियेच्या वेळेवर अवलंबून असतील.',
                  'प्रदर्शित सेवा शुल्क और अनुमानित कार्यदिवस सरकारी या संस्थागत प्रक्रिया के समय पर निर्भर करते हैं।'
                )}
              </p>
            </>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-[#F97316] text-white text-xs font-semibold hover:bg-[#EA580C] cursor-pointer"
          >
            {tr('Close', 'बंद करा', 'बंद करें')}
          </button>
        </div>
      </div>
    </div>
  );
};
