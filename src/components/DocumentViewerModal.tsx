import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { isSafePreviewUrl, resolveEffectiveMimeType } from '../services/documentPreviewService';

interface DocumentViewerModalProps {
  title: string;
  url: string | null;
  mimeType?: string;
  fileName?: string;
  onDownload?: () => void;
  onClose: () => void;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  title,
  url,
  mimeType = '',
  fileName,
  onDownload,
  onClose,
}) => {
  const { tr } = useLanguage();
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    setZoom(1);
    setIsFullscreen(false);
    setLoadError(false);
    setIsLoading(Boolean(url));
  }, [url]);

  if (!url) return null;

  const safeUrl = isSafePreviewUrl(url) ? url : null;
  const effectiveMime = resolveEffectiveMimeType(mimeType, fileName, undefined, url);
  const isImage = effectiveMime.startsWith('image/');
  const isPdf = !isImage && effectiveMime === 'application/pdf';
  const pdfEmbedUrl =
    isPdf && safeUrl
      ? safeUrl.includes('#')
        ? safeUrl
        : `${safeUrl}#toolbar=1&navpanes=0`
      : safeUrl;

  return (
    <div
      className={`fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-[2px] flex items-center justify-center ${
        isFullscreen ? 'p-0' : 'p-2.5 sm:p-5'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden transition-all ${
          isFullscreen
            ? 'h-screen max-w-none rounded-none'
            : 'max-w-4xl max-h-[92vh] rounded-2xl'
        }`}
      >
        {/* Header Bar */}
        <div className="px-3.5 sm:px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 bg-white">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <FileText className="w-4 h-4 text-[#F97316] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0B1E3D] truncate">{title}</h3>
              {fileName && (
                <p className="text-[11px] text-slate-500 truncate">{fileName}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            {isImage && safeUrl && !loadError && (
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  disabled={zoom <= 0.5}
                  aria-label={tr('Zoom out', 'लहान करा', 'ज़ूम आउट')}
                  className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-white disabled:opacity-40 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-[11px] font-bold text-[#0B1E3D] tabular-nums min-w-[44px] text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  disabled={zoom >= 3}
                  aria-label={tr('Zoom in', 'मोठे करा', 'ज़ूम इन')}
                  className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-white disabled:opacity-40 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                {zoom !== 1 && (
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    aria-label={tr('Reset zoom', 'मूळ आकार', 'रीसेट ज़ूम')}
                    className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-white cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsFullscreen((v) => !v)}
              aria-label={
                isFullscreen
                  ? tr('Exit full screen', 'पूर्ण स्क्रीन बंद करा', 'पूर्ण स्क्रीन बंद करें')
                  : tr('Full screen', 'पूर्ण स्क्रीन', 'पूर्ण स्क्रीन')
              }
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-slate-200 text-[#0B1E3D] hover:bg-slate-50 cursor-pointer transition-colors"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            {safeUrl &&
              (onDownload ? (
                <button
                  type="button"
                  onClick={onDownload}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{tr('Download', 'डाउनलोड', 'डाउनलोड')}</span>
                </button>
              ) : (
                <a
                  href={safeUrl}
                  download={fileName || true}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-3.5 py-1.5 text-xs font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{tr('Download', 'डाउनलोड', 'डाउनलोड')}</span>
                </a>
              ))}

            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0B1E3D] hover:bg-slate-50 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {tr('Open Tab', 'नवीन टॅब', 'नए टैब में खोलें')}
                </span>
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label={tr('Close', 'बंद करा', 'बंद करें')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="relative flex-1 bg-slate-100 overflow-auto p-3 sm:p-4 flex items-center justify-center min-h-[360px]">
          {(!safeUrl || loadError) && (
            <div className="max-w-md w-full rounded-2xl bg-white border border-red-200 p-6 text-center space-y-3 shadow-xs">
              <div className="w-11 h-11 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-[#0B1E3D]">
                {tr(
                  'Unable to load document preview',
                  'कागदपत्राचा प्रीव्ह्यू लोड करता आला नाही',
                  'दस्तावेज़ का प्रीव्यू लोड नहीं हो सका'
                )}
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {tr(
                  'This file could not be accessed or the temporary link expired. Please try opening in a new tab or downloading the file.',
                  'ही फाइल उघडता आली नाही किंवा तात्पुरती लिंक कालबाह्य झाली आहे. कृपया नवीन टॅबमध्ये उघडा किंवा डाउनलोड करा.',
                  'यह फ़ाइल खोली नहीं जा सकी या अस्थायी लिंक समाप्त हो गई है। कृपया इसे नए टैब में खोलें या डाउनलोड करें।'
                )}
              </p>
              {safeUrl && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#0B1E3D] text-white px-4 py-1.5 text-xs font-semibold hover:bg-slate-800"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{tr('Open Tab', 'नवीन टॅब', 'नए टैब में खोलें')}</span>
                  </a>
                </div>
              )}
            </div>
          )}

          {safeUrl && !loadError && (isImage || isPdf) && isLoading && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-slate-100/85 pointer-events-none">
              <Loader2 className="w-7 h-7 text-[#F97316] animate-spin" />
              <p className="text-xs font-semibold text-[#0B1E3D]">
                {tr('Loading document...', 'कागदपत्र लोड होत आहे...', 'दस्तावेज़ लोड हो रहा है...')}
              </p>
            </div>
          )}

          {safeUrl && !loadError && isImage && (
            <div className="w-full h-full flex items-center justify-center overflow-auto">
              <img
                src={safeUrl}
                alt={title}
                onLoad={() => setIsLoading(false)}
                onError={() => {
                  setIsLoading(false);
                  setLoadError(true);
                }}
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
                className={`max-w-full rounded-xl object-contain bg-white shadow-sm transition-transform duration-150 ${
                  isFullscreen ? 'max-h-[86vh]' : 'max-h-[72vh]'
                }`}
              />
            </div>
          )}

          {safeUrl && !loadError && isPdf && (
            <iframe
              src={pdfEmbedUrl || safeUrl}
              title={title}
              onLoad={() => setIsLoading(false)}
              onError={() => {
                setIsLoading(false);
                setLoadError(true);
              }}
              className={`w-full rounded-xl bg-white border border-slate-200 ${
                isFullscreen ? 'h-[86vh]' : 'h-[72vh]'
              }`}
            />
          )}

          {safeUrl && !loadError && !isImage && !isPdf && (
            <div className="text-center space-y-3 py-8">
              <FileText className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-[#0B1E3D]">
                {tr(
                  'Preview is available for JPG, PNG, and PDF files.',
                  'फक्त JPG, PNG आणि PDF फायलींचा प्रीव्ह्यू येथे पाहता येतो.',
                  'यहाँ केवल JPG, PNG और PDF फ़ाइलों का प्रीव्यू देखा जा सकता है।'
                )}
              </p>
              <p className="text-xs text-slate-600">
                {tr(
                  'Use Download or Open Tab above to view this file format.',
                  'हा फाइल फॉरमॅट पाहण्यासाठी वरील डाउनलोड किंवा नवीन टॅब वापरा.',
                  'इस फ़ाइल को देखने के लिए ऊपर डाउनलोड या नए टैब में खोलें का उपयोग करें।'
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
