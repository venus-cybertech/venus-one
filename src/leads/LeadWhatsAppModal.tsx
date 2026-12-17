import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MessageCircle,
  SkipForward,
  X,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  logLeadWhatsAppSendAction,
  openWhatsAppChatWindow,
  renderLeadWhatsAppTemplate,
} from '../services/leadService';
import type {
  CustomerProfile,
  LeadManagementSettings,
  LeadRecord,
  LeadWhatsAppLog,
  LeadWhatsAppTemplate,
} from '../types/database';

interface LeadWhatsAppModalProps {
  open: boolean;
  leads: LeadRecord[];
  templates: LeadWhatsAppTemplate[];
  recentLogs: LeadWhatsAppLog[];
  settings: LeadManagementSettings;
  actor: CustomerProfile | null;
  accessToken: string | null;
  isDemoMode: boolean;
  initialTag?: string;
  onClose: () => void;
  onLogRecorded: (log: LeadWhatsAppLog) => void;
}

type QueueOutcome = 'pending' | 'opened' | 'confirmed_sent' | 'failed' | 'skipped';

export const LeadWhatsAppModal: React.FC<LeadWhatsAppModalProps> = ({
  open,
  leads,
  templates,
  recentLogs,
  settings,
  actor,
  accessToken,
  isDemoMode,
  initialTag,
  onClose,
  onLogRecorded,
}) => {
  const { tr } = useLanguage();
  const activeTemplates = useMemo(
    () => templates.filter((t) => t.is_active !== false),
    [templates]
  );

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('custom');
  const [customMessage, setCustomMessage] = useState('');
  const [delaySeconds, setDelaySeconds] = useState<number>(settings.default_bulk_delay_sec || 8);
  const [queueIndex, setQueueIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Record<string, QueueOutcome>>({});
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [allowDuplicateOverride, setAllowDuplicateOverride] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isBulk = leads.length > 1;
  const currentLead = leads[queueIndex] ?? leads[0] ?? null;

  useEffect(() => {
    if (!open || leads.length === 0) return;
    const matchTpl =
      (initialTag ? activeTemplates.find((t) => t.category_tag === initialTag) : undefined) ??
      activeTemplates[0] ??
      null;

    setSelectedTemplateId(matchTpl?.id ?? 'custom');
    setDelaySeconds(settings.default_bulk_delay_sec || 8);
    setQueueIndex(0);
    setCooldownLeft(0);
    setAllowDuplicateOverride(false);
    setErrorMsg(null);
    const map: Record<string, QueueOutcome> = {};
    for (const l of leads) map[l.id] = 'pending';
    setOutcomes(map);
    if (matchTpl && leads[0]) {
      setCustomMessage(
        renderLeadWhatsAppTemplate(matchTpl.body_template, leads[0], actor?.full_name)
      );
    }
  }, [open, leads, initialTag, activeTemplates, settings.default_bulk_delay_sec, actor?.full_name]);

  useEffect(() => {
    if (!open || !currentLead) return;
    const tpl = activeTemplates.find((t) => t.id === selectedTemplateId);
    if (tpl) {
      setCustomMessage(
        renderLeadWhatsAppTemplate(tpl.body_template, currentLead, actor?.full_name)
      );
    }
  }, [queueIndex, selectedTemplateId, open, currentLead, activeTemplates, actor?.full_name]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft]);

  if (!open || !currentLead) return null;

  const selectedTpl = activeTemplates.find((t) => t.id === selectedTemplateId) ?? null;
  const messageType = selectedTpl?.category_tag ?? 'custom';
  const cooldownMin = Math.max(1, settings.duplicate_message_cooldown_min || 60);
  const duplicateGuardHash = `${messageType}:${customMessage.trim().slice(0, 80).toLowerCase()}`;

  const recentDuplicateLog = recentLogs.find((log) => {
    if (log.lead_id !== currentLead.id || log.status !== 'confirmed_sent') return false;
    const ageMs = Date.now() - new Date(log.created_at).getTime();
    if (ageMs > cooldownMin * 60_000) return false;
    const logHash =
      log.duplicate_guard_hash ||
      `${log.message_type}:${log.message_body.slice(0, 80).toLowerCase()}`;
    return logHash === duplicateGuardHash;
  });

  const handleOpenWhatsApp = () => {
    if (!customMessage.trim()) {
      setErrorMsg(tr('Enter or select a WhatsApp message first.', 'कृपया WhatsApp संदेश निवडा किंवा लिहा.'));
      return;
    }
    if (recentDuplicateLog && !allowDuplicateOverride) {
      setErrorMsg(
        tr(
          `Duplicate guard: This exact message was sent within the last ${cooldownMin} min. Enable override below if intentional.`,
          `हाच संदेश मागील ${cooldownMin} मिनिटांत पाठवला आहे. पुन्हा पाठवायचे असल्यास खाली परवानगी द्या.`
        )
      );
      return;
    }
    setErrorMsg(null);
    openWhatsAppChatWindow(currentLead.normalized_mobile, customMessage);
    setOutcomes((prev) => ({ ...prev, [currentLead.id]: 'opened' }));
  };

  const recordOutcome = async (status: 'confirmed_sent' | 'failed' | 'skipped') => {
    if (!customMessage.trim() && status === 'confirmed_sent') {
      setErrorMsg(tr('Message cannot be empty.', 'संदेश रिकामा असू शकत नाही.'));
      return;
    }
    setBusy(true);
    setErrorMsg(null);

    const res = await logLeadWhatsAppSendAction(accessToken, isDemoMode, actor, {
      lead_id: currentLead.id,
      template_id: selectedTpl?.id ?? null,
      message_type: messageType,
      message_body: customMessage.trim() || `[${status}]`,
      status,
      force_send: allowDuplicateOverride,
    });

    setBusy(false);
    if (res.error || !res.data?.log) {
      setErrorMsg(res.error ?? 'Could not record WhatsApp attempt.');
      return;
    }

    onLogRecorded(res.data.log);
    setOutcomes((prev) => ({ ...prev, [currentLead.id]: status }));
    setAllowDuplicateOverride(false);

    if (isBulk && queueIndex < leads.length - 1) {
      setQueueIndex((i) => i + 1);
      if (status === 'confirmed_sent' && delaySeconds > 0) {
        setCooldownLeft(delaySeconds);
      }
    } else if (!isBulk) {
      onClose();
    }
  };

  const completedCount = Object.values(outcomes).filter((s) =>
    ['confirmed_sent', 'failed', 'skipped'].includes(s)
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="bg-[#0B1E3D] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              {isBulk
                ? tr(`Bulk WhatsApp Queue (${queueIndex + 1} / ${leads.length})`, `बल्क WhatsApp रांग (${queueIndex + 1} / ${leads.length})`)
                : tr('WhatsApp Follow-up Message', 'WhatsApp फॉलो-अप संदेश')}
            </p>
            <h2 id="wa-modal-title" className="text-base font-bold">
              {currentLead.customer_name || tr('Customer', 'ग्राहक')} · {currentLead.mobile_number}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[11px] text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              {tr(
                'Manual WhatsApp Web/App flow: Each conversation opens for staff review and confirmation before logging. Observe WhatsApp messaging limits and configured delay.',
                'प्रत्येक संदेश WhatsApp वर उघडून कर्मचाऱ्याच्या पुष्टीनंतरच नोंदवला जातो. कृपया WhatsApp नियमांचे पालन करा.'
              )}
            </span>
          </div>

          {isBulk && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#F97316]" />
                <span className="font-semibold text-[#0B1E3D]">
                  {tr('Delay between messages (sec):', 'संदेशांमधील अंतर (सेकंद):')}
                </span>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={delaySeconds}
                  onChange={(e) => setDelaySeconds(Math.max(1, Math.min(120, Number(e.target.value) || 5)))}
                  className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold tabular-nums"
                />
              </div>
              <span className="font-bold text-slate-600 tabular-nums">
                {tr('Processed:', 'पूर्ण:')} {completedCount} / {leads.length}
              </span>
            </div>
          )}

          {cooldownLeft > 0 && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs font-bold text-blue-900 flex items-center justify-between">
              <span>
                {tr(
                  `Recommended delay countdown before next WhatsApp send: ${cooldownLeft}s`,
                  `पुढील संदेश पाठवण्यापूर्वी प्रतीक्षा वेळ: ${cooldownLeft} सेकंद`
                )}
              </span>
              <button
                type="button"
                onClick={() => setCooldownLeft(0)}
                className="text-blue-700 underline text-[11px] cursor-pointer"
              >
                {tr('Dismiss', 'दुर्लक्ष करा')}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                {tr('Message Template', 'संदेश नमुना (Template)')}
              </label>
              <select
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#0B1E3D]"
              >
                {activeTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.title}
                  </option>
                ))}
                <option value="custom">{tr('Custom Message', 'स्वतःचा संदेश (Custom)')}</option>
              </select>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
              <p className="text-[11px] text-slate-500">{tr('Selected Lead Context', 'लीड माहिती')}</p>
              <p className="font-bold text-[#0B1E3D] truncate">
                {currentLead.service_name || currentLead.category_name}
              </p>
              <p className="text-[11px] text-slate-500 font-mono">
                {currentLead.lead_code || tr('Lead ID pending', 'Lead ID प्रलंबित')}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
              {tr('Message Preview & Edit', 'संदेश प्रीव्ह्यू व संपादन')}
            </label>
            <textarea
              rows={6}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-[#0B1E3D] leading-relaxed focus:outline-none focus:border-[#F97316]"
            />
          </div>

          {recentDuplicateLog && (
            <label className="flex items-start gap-2 rounded-xl bg-orange-50 border border-orange-200 px-3.5 py-2.5 text-xs text-orange-900 cursor-pointer">
              <input
                type="checkbox"
                checked={allowDuplicateOverride}
                onChange={(e) => setAllowDuplicateOverride(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                {tr(
                  `Same message was already sent to this number at ${new Date(recentDuplicateLog.created_at).toLocaleTimeString('en-IN')}. Check to allow sending again.`,
                  `हाच संदेश आधी ${new Date(recentDuplicateLog.created_at).toLocaleTimeString('en-IN')} वाजता पाठवला होता. पुन्हा पाठवण्यासाठी टिक करा.`
                )}
              </span>
            </label>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium">
              {errorMsg}
            </div>
          )}

          {isBulk && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {leads.map((l, idx) => {
                const st = outcomes[l.id] ?? 'pending';
                const isCurr = idx === queueIndex;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setQueueIndex(idx)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      isCurr
                        ? 'bg-[#0B1E3D] text-white border-[#0B1E3D]'
                        : st === 'confirmed_sent'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : st === 'failed'
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : st === 'skipped'
                        ? 'bg-slate-100 text-slate-500 border-slate-200'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {idx + 1}. {l.customer_name || l.normalized_mobile}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            disabled={cooldownLeft > 0}
            onClick={handleOpenWhatsApp}
            className="min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{tr('1. Open WhatsApp', '१. WhatsApp उघडा')}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void recordOutcome('skipped')}
              className="min-h-[40px] rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 px-3 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>{tr('Skip', 'वगळा')}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void recordOutcome('failed')}
              className="min-h-[40px] rounded-xl bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 px-3 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>{tr('Mark Failed', 'अयशस्वी')}</span>
            </button>
            <button
              type="button"
              disabled={busy || cooldownLeft > 0}
              onClick={() => void recordOutcome('confirmed_sent')}
              className="min-h-[40px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{tr('2. Confirm Sent & Next', '२. पाठवले निश्चित करा')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
