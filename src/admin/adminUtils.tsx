import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export function downloadCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

interface ReasonConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  confirmTone?: 'danger' | 'primary';
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  initialReason?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void | Promise<void>;
}

export const ReasonConfirmModal: React.FC<ReasonConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel,
  confirmTone = 'danger',
  requireReason = true,
  reasonLabel,
  reasonPlaceholder,
  initialReason = '',
  busy = false,
  onCancel,
  onConfirm,
}) => {
  const { tr } = useLanguage();
  const [reason, setReason] = useState(initialReason);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason(initialReason);
      setError(null);
    }
  }, [initialReason, open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (requireReason && trimmed.length < 3) {
      setError(
        tr(
          'Please write a short reason (at least 3 characters) before continuing.',
          'पुढे जाण्यापूर्वी कृपया किमान ३ अक्षरांचे स्पष्ट कारण लिहा.',
          'आगे बढ़ने से पहले कृपया कम से कम 3 अक्षरों का स्पष्ट कारण लिखें।'
        )
      );
      return;
    }
    setError(null);
    await onConfirm(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                confirmTone === 'danger'
                  ? 'bg-red-50 text-red-600'
                  : 'bg-orange-50 text-[#F97316]'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#0B1E3D] leading-snug">{title}</h3>
              <p className="text-sm text-slate-600 mt-1">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label={tr('Close', 'बंद करा', 'बंद करें')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div>
          <label className="block text-sm font-semibold text-[#0B1E3D] mb-1.5">
            {reasonLabel ||
              (requireReason
                ? tr('Reason (Required)', 'कारण (आवश्यक)', 'कारण (आवश्यक)')
                : tr('Note / Reason (Optional)', 'टीप / कारण (ऐच्छिक)', 'नोट / कारण (वैकल्पिक)'))}
          </label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError(null);
            }}
            placeholder={
              reasonPlaceholder ||
              tr(
                'Enter clear reason for audit log...',
                'ऑडिट नोंदीसाठी स्पष्ट कारण लिहा...',
                'ऑडिट रिकॉर्ड के लिए स्पष्ट कारण लिखें...'
              )
            }
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
          />
          {error && <p className="mt-1.5 text-sm font-semibold text-red-600">{error}</p>}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
          >
            {tr('Cancel', 'रद्द करा', 'रद्द करें')}
          </button>
          <button
            type="submit"
            disabled={busy}
            className={`min-h-[44px] rounded-xl px-5 py-2 text-base font-bold text-white cursor-pointer disabled:opacity-60 ${
              confirmTone === 'danger'
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-[#F97316] hover:bg-[#EA580C]'
            }`}
          >
            {busy ? tr('Processing...', 'प्रक्रिया सुरू...', 'प्रक्रिया जारी...') : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
};
