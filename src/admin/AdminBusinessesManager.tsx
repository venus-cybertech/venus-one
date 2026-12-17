import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  resolveBusinessImage,
  resolveDivisionLucideIcon,
} from '../services/businessDivisions';
import { BUSINESS_IMAGE_PRESETS, sanitizeImageUrl } from '../services/serviceMedia';
import { ReasonConfirmModal } from './adminUtils';
import type {
  BusinessDivision,
  BusinessDivisionIconKey,
  BusinessDivisionListedService,
  ServiceItem,
} from '../types/database';

interface AdminBusinessesManagerProps {
  divisions: BusinessDivision[];
  services: ServiceItem[];
  savingId: string | null;
  onSaveDivision: (division: BusinessDivision) => Promise<void>;
  onDeleteDivision: (divisionId: string, reason?: string) => Promise<void>;
}

const ICON_OPTIONS: Array<{ key: BusinessDivisionIconKey; label: string }> = [
  { key: 'landmark', label: 'Public Services Desk' },
  { key: 'graduation', label: 'Institute & Courses' },
  { key: 'shopping_bag', label: 'E-Store & Retail' },
  { key: 'heart_pulse', label: 'College of Health Sciences' },
  { key: 'megaphone', label: 'Digital Services & Media' },
  { key: 'building_2', label: 'Buildings & Offices' },
  { key: 'briefcase', label: 'Business & Compliance' },
  { key: 'file_check', label: 'Certificates & KYC' },
  { key: 'shield_check', label: 'Security & Insurance' },
  { key: 'cctv', label: 'CCTV & Networking' },
  { key: 'cpu', label: 'Computers & AI' },
  { key: 'globe', label: 'Web & Online' },
  { key: 'home', label: 'Campus & Center' },
  { key: 'credit_card', label: 'PAN & Payments' },
];

export const AdminBusinessesManager: React.FC<AdminBusinessesManagerProps> = ({
  divisions,
  services,
  savingId,
  onSaveDivision,
  onDeleteDivision,
}) => {
  const { tr } = useLanguage();
  const [editing, setEditing] = useState<BusinessDivision | null>(null);
  const [newSvcTitle, setNewSvcTitle] = useState('');
  const [newSvcDesc, setNewSvcDesc] = useState('');
  const [newSvcLinkedId, setNewSvcLinkedId] = useState('');
  const [newSvcIcon, setNewSvcIcon] = useState<BusinessDivisionIconKey>('briefcase');
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDeleteDivision, setPendingDeleteDivision] = useState<BusinessDivision | null>(null);

  const openCreateNew = () => {
    setFormError(null);
    setEditing({
      id: `venus-biz-${Date.now()}`,
      slug: `venus-biz-${Date.now()}`,
      name: '',
      name_mr: '',
      short_description: '',
      short_description_mr: '',
      full_description: '',
      image_url: null,
      icon_key: 'building_2',
      sort_order: divisions.length + 1,
      is_visible: true,
      listed_services: [],
    });
  };

  const handleQuickToggleVisible = async (div: BusinessDivision) => {
    await onSaveDivision({
      ...div,
      is_visible: !(div.is_visible !== false),
    });
  };

  const handleAddListedService = () => {
    if (!editing) return;
    if (!newSvcTitle.trim()) return;
    const item: BusinessDivisionListedService = {
      id: `${editing.id}-svc-${Date.now()}`,
      title: newSvcTitle.trim(),
      description: newSvcDesc.trim() || undefined,
      icon_key: newSvcIcon,
      linked_service_id: newSvcLinkedId || null,
      is_active: true,
    };
    setEditing({
      ...editing,
      listed_services: [...(editing.listed_services ?? []), item],
    });
    setNewSvcTitle('');
    setNewSvcDesc('');
    setNewSvcLinkedId('');
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setFormError(null);

    const name = editing.name.trim();
    const shortDesc = editing.short_description.trim();
    if (!name || !shortDesc) {
      setFormError(
        tr(
          'Business name and short description are required.',
          'व्यवसायाचे नाव आणि लहान वर्णन आवश्यक आहे.'
        )
      );
      return;
    }

    const sanitizedImg = editing.image_url ? sanitizeImageUrl(editing.image_url) : null;
    if (editing.image_url?.trim() && !sanitizedImg) {
      setFormError(
        tr(
          'Invalid image URL. Only https://, http://, or local asset paths are allowed.',
          'अवैध इमेज लिंक. फक्त https:// किंवा स्थानिक मार्ग वापरा.'
        )
      );
      return;
    }

    const cleanSlug =
      (editing.slug || name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || editing.id;

    await onSaveDivision({
      ...editing,
      slug: cleanSlug,
      name,
      short_description: shortDesc,
      image_url: sanitizedImg,
    });
    setEditing(null);
  };

  const sortedDivisions = [...divisions].sort(
    (a, b) => (a.sort_order ?? 10) - (b.sort_order ?? 10)
  );

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="rounded-2xl bg-white p-5 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#0B1E3D] flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#F97316]" />
            <span>
              {tr(
                'Venus Group — Business Categories & Services Showcase',
                'व्हीनस ग्रुप — व्यवसाय विभाग आणि सेवा व्यवस्थापन'
              )}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Manage business cards, descriptions, images, visibility, and connected Apply services shown on the Home page.',
              'होम पेजवर दिसणारे व्यवसाय कार्ड, वर्णन, प्रतिमा, दृश्यमानता आणि अर्ज सेवा येथून व्यवस्थापित करा.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateNew}
          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 py-2 text-xs font-semibold shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{tr('Add Business Category', 'नवीन व्यवसाय विभाग जोडा')}</span>
        </button>
      </div>

      {/* Editor Modal / Panel */}
      {editing && (
        <form
          onSubmit={handleSaveForm}
          className="rounded-2xl bg-white p-5 sm:p-6 border-2 border-[#F97316]/40 shadow-md space-y-5 text-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm sm:text-base font-bold text-[#0B1E3D]">
              {divisions.some((d) => d.id === editing.id)
                ? tr(`Edit Business: ${editing.name}`, `संपादित करा: ${editing.name}`)
                : tr('Create New Business Category', 'नवीन व्यवसाय विभाग तयार करा')}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-red-700 font-semibold">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-[#0B1E3D] mb-1">
                {tr('Business Name (English) *', 'व्यवसायाचे नाव (English) *')}
              </label>
              <input
                type="text"
                required
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="e.g. VENUS PUBLIC SERVICES"
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#0B1E3D] mb-1">
                {tr('Business Name (Marathi - Optional)', 'व्यवसायाचे नाव (मराठी - ऐच्छिक)')}
              </label>
              <input
                type="text"
                value={editing.name_mr ?? ''}
                onChange={(e) => setEditing({ ...editing, name_mr: e.target.value })}
                placeholder="उदा. व्हीनस पब्लिक सर्व्हिसेस"
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#0B1E3D] mb-1">
                {tr('Short Description (Home Card) *', 'लहान वर्णन (होम कार्डसाठी) *')}
              </label>
              <textarea
                rows={2}
                required
                value={editing.short_description}
                onChange={(e) => setEditing({ ...editing, short_description: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#0B1E3D] mb-1">
                {tr('Short Description (Marathi - Optional)', 'लहान वर्णन (मराठी - ऐच्छिक)')}
              </label>
              <textarea
                rows={2}
                value={editing.short_description_mr ?? ''}
                onChange={(e) =>
                  setEditing({ ...editing, short_description_mr: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-semibold text-[#0B1E3D] mb-1">
                {tr('Full Overview (Business Details Page)', 'सविस्तर माहिती (व्यवसाय तपशील पेज)')}
              </label>
              <textarea
                rows={2}
                value={editing.full_description ?? ''}
                onChange={(e) => setEditing({ ...editing, full_description: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#0B1E3D] mb-1">
                {tr('Icon Theme', 'आयकोन प्रकार')}
              </label>
              <select
                value={editing.icon_key}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    icon_key: e.target.value as BusinessDivisionIconKey,
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
              >
                {ICON_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 items-end">
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">
                  {tr('Display Order', 'क्रम')}
                </label>
                <input
                  type="number"
                  min={1}
                  value={editing.sort_order}
                  onChange={(e) =>
                    setEditing({ ...editing, sort_order: Number(e.target.value || 1) })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                />
              </div>

              <label className="min-h-[38px] flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 font-semibold text-[#0B1E3D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.is_visible !== false}
                  onChange={(e) => setEditing({ ...editing, is_visible: e.target.checked })}
                  className="accent-[#F97316]"
                />
                <span>{tr('Visible on Home', 'होमवर दाखवा')}</span>
              </label>
            </div>
          </div>

          {/* Image Picker & Custom URL */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-[#0B1E3D] flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-[#F97316]" />
                <span>{tr('Business Cover Image', 'व्यवसाय मुखपृष्ठ प्रतिमा')}</span>
              </p>
              {editing.image_url && (
                <button
                  type="button"
                  onClick={() => setEditing({ ...editing, image_url: null })}
                  className="text-[11px] font-semibold text-[#EA580C] underline cursor-pointer"
                >
                  {tr('Reset to Default Artwork', 'डीफॉल्ट प्रतिमा वापरा')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {BUSINESS_IMAGE_PRESETS.map((preset) => {
                const selected = editing.image_url === preset.src;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setEditing({ ...editing, image_url: preset.src })}
                    className={`rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[#F97316] ring-2 ring-orange-200'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <img
                      src={preset.src}
                      alt={preset.label}
                      className="w-full aspect-[16/10] object-cover"
                    />
                    <p className="px-2 py-1.5 text-[10px] font-semibold text-[#0B1E3D] truncate bg-white">
                      {preset.label}
                    </p>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block font-semibold text-[#0B1E3D] mb-1">
                {tr('Or Custom Image URL (https://...)', 'किंवा कस्टम इमेज लिंक (https://...)')}
              </label>
              <input
                type="text"
                value={editing.image_url ?? ''}
                onChange={(e) => setEditing({ ...editing, image_url: e.target.value })}
                placeholder="https://example.com/business-cover.jpg"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
              />
            </div>
          </div>

          {/* Listed Services Inside Business */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-bold text-[#0B1E3D]">
                {tr('Services Under This Business', 'या व्यवसायातील सेवा')} (
                {(editing.listed_services ?? []).length})
              </p>
              <p className="text-[11px] text-slate-500">
                {tr(
                  'Uncheck Active to hide unavailable services from customers.',
                  'अनुपलब्ध सेवा लपवण्यासाठी सक्रिय खूण काढा.'
                )}
              </p>
            </div>

            <div className="space-y-2">
              {(editing.listed_services ?? []).map((svc, idx) => (
                <div
                  key={svc.id}
                  className="rounded-xl bg-white border border-slate-200 p-3 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center"
                >
                  <div className="lg:col-span-3">
                    <input
                      type="text"
                      value={svc.title}
                      onChange={(e) => {
                        const next = [...editing.listed_services];
                        next[idx] = { ...svc, title: e.target.value };
                        setEditing({ ...editing, listed_services: next });
                      }}
                      placeholder={tr('Service title', 'सेवेचे नाव')}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-[#0B1E3D]"
                    />
                  </div>
                  <div className="lg:col-span-4">
                    <input
                      type="text"
                      value={svc.description ?? ''}
                      onChange={(e) => {
                        const next = [...editing.listed_services];
                        next[idx] = { ...svc, description: e.target.value };
                        setEditing({ ...editing, listed_services: next });
                      }}
                      placeholder={tr('Short description', 'वर्णन')}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                    />
                  </div>
                  <div className="lg:col-span-3">
                    <select
                      value={svc.linked_service_id ?? ''}
                      onChange={(e) => {
                        const next = [...editing.listed_services];
                        next[idx] = {
                          ...svc,
                          linked_service_id: e.target.value || null,
                        };
                        setEditing({ ...editing, listed_services: next });
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                    >
                      <option value="">
                        {tr('-- WhatsApp / Inquiry Only --', '-- फक्त व्हॉट्सअॅप चौकशी --')}
                      </option>
                      {services.map((catSvc) => (
                        <option key={catSvc.id} value={catSvc.id}>
                          {catSvc.name}
                          {catSvc.is_active === false ? ' (Inactive)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="lg:col-span-2 flex items-center justify-end gap-2">
                    <label className="inline-flex items-center gap-1 font-semibold text-[#0B1E3D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={svc.is_active !== false}
                        onChange={(e) => {
                          const next = [...editing.listed_services];
                          next[idx] = { ...svc, is_active: e.target.checked };
                          setEditing({ ...editing, listed_services: next });
                        }}
                        className="accent-[#F97316]"
                      />
                      <span>{tr('Active', 'सक्रिय')}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const next = editing.listed_services.filter((_, i) => i !== idx);
                        setEditing({ ...editing, listed_services: next });
                      }}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label={tr('Remove service', 'सेवा काढा')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add New Listed Service Row */}
            <div className="rounded-xl bg-orange-50/60 border border-orange-200/80 p-3 grid grid-cols-1 lg:grid-cols-12 gap-2 items-center">
              <input
                type="text"
                value={newSvcTitle}
                onChange={(e) => setNewSvcTitle(e.target.value)}
                placeholder={tr('New service title...', 'नवीन सेवेचे नाव...')}
                className="lg:col-span-3 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
              />
              <input
                type="text"
                value={newSvcDesc}
                onChange={(e) => setNewSvcDesc(e.target.value)}
                placeholder={tr('Short service description...', 'सेवेचे लहान वर्णन...')}
                className="lg:col-span-3 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
              />
              <select
                value={newSvcIcon}
                onChange={(e) => setNewSvcIcon(e.target.value as BusinessDivisionIconKey)}
                className="lg:col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
              >
                {ICON_OPTIONS.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </select>
              <select
                value={newSvcLinkedId}
                onChange={(e) => setNewSvcLinkedId(e.target.value)}
                className="lg:col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
              >
                <option value="">{tr('Connect Apply Service (Optional)', 'अर्ज सेवा जोडा')}</option>
                {services
                  .filter((s) => s.is_active !== false)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={handleAddListedService}
                className="lg:col-span-2 min-h-[34px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#0B1E3D] text-white font-semibold px-3 py-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{tr('Add Service', 'सेवा जोडा')}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="min-h-[40px] px-4 rounded-xl border border-slate-200 text-slate-700 font-semibold cursor-pointer"
            >
              {tr('Cancel', 'रद्द करा')}
            </button>
            <button
              type="submit"
              disabled={savingId === editing.id}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-5 py-2 font-semibold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>
                {savingId === editing.id
                  ? tr('Saving...', 'जतन करत आहे...')
                  : tr('Save Business Division', 'व्यवसाय विभाग जतन करा')}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Existing Businesses Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {sortedDivisions.map((div) => {
          const Icon = resolveDivisionLucideIcon(div.icon_key);
          const { primary } = resolveBusinessImage(div);
          const activeCount = (div.listed_services ?? []).filter((s) => s.is_active !== false).length;
          const totalCount = (div.listed_services ?? []).length;

          return (
            <article
              key={div.id}
              className={`rounded-2xl bg-white border overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-md ${
                div.is_visible === false ? 'border-slate-300 opacity-75' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="aspect-[16/10] bg-slate-100 relative overflow-hidden">
                  <img
                    src={primary}
                    alt={div.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B1E3D]/70 via-transparent to-transparent" />
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white text-[11px] font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5 text-[#F97316]" />
                      <span>#{div.sort_order}</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md ${
                        div.is_visible !== false
                          ? 'bg-emerald-600/90 text-white'
                          : 'bg-slate-700/90 text-slate-200'
                      }`}
                    >
                      {div.is_visible !== false ? tr('Visible', 'दृश्यमान') : tr('Hidden', 'लपवलेले')}
                    </span>
                  </div>
                </div>

                <div className="p-4 space-y-2">
                  <h3 className="text-sm font-bold text-[#0B1E3D]">{div.name}</h3>
                  <p className="text-xs text-slate-600 line-clamp-2">{div.short_description}</p>
                  <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1 pt-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {activeCount}/{totalCount} {tr('Active Services', 'सक्रिय सेवा')}
                    </span>
                  </p>
                </div>
              </div>

              <div className="px-4 pb-4 pt-2 border-t border-slate-100 flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setEditing({ ...div, listed_services: [...(div.listed_services ?? [])] });
                  }}
                  className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-orange-50 hover:bg-[#F97316] text-[#EA580C] hover:text-white font-semibold transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{tr('Edit & Services', 'संपादन व सेवा')}</span>
                </button>

                <button
                  type="button"
                  disabled={savingId === div.id}
                  onClick={() => handleQuickToggleVisible(div)}
                  title={div.is_visible !== false ? tr('Hide', 'लपवा') : tr('Show', 'दाखवा')}
                  className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  {div.is_visible !== false ? (
                    <Eye className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <EyeOff className="w-4 h-4 text-slate-400" />
                  )}
                </button>

                {divisions.length > 1 && (
                  <button
                    type="button"
                    disabled={savingId === div.id}
                    onClick={() => setPendingDeleteDivision(div)}
                    title={tr('Delete Business', 'विभाग काढा', 'विभाग हटाएं')}
                    className="min-h-[44px] px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <ReasonConfirmModal
        open={Boolean(pendingDeleteDivision)}
        title={tr('Delete Business Division?', 'व्यवसाय विभाग हटवायचा का?', 'व्यवसाय विभाग हटाएं?')}
        description={
          pendingDeleteDivision
            ? tr(
                `Remove "${pendingDeleteDivision.name}" from the platform?`,
                `"${pendingDeleteDivision.name}" प्लॅटफॉर्मवरून काढायचे का?`,
                `"${pendingDeleteDivision.name}" को प्लेटफॉर्म से हटाएं?`
              )
            : ''
        }
        confirmLabel={tr('Delete Division', 'विभाग हटवा', 'विभाग हटाएं')}
        busy={Boolean(pendingDeleteDivision && savingId === pendingDeleteDivision.id)}
        onCancel={() => setPendingDeleteDivision(null)}
        onConfirm={async (reason) => {
          if (!pendingDeleteDivision) return;
          await onDeleteDivision(pendingDeleteDivision.id, reason);
          setPendingDeleteDivision(null);
        }}
      />
    </div>
  );
};
