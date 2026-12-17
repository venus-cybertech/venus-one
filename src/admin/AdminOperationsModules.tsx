import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FolderPlus,
  Plus,
  Search,
  UploadCloud,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { StaffAttendanceCalendar } from '../components/StaffAttendanceCalendar';
import { StatusBadge } from '../components/StatusBadge';
import { useLanguage } from '../context/LanguageContext';
import { ReasonConfirmModal } from './adminUtils';
import type {
  ApplicationDocument,
  CustomerApplication,
  CustomerAttendance,
  CustomerProfile,
  PaymentRecord,
  RequiredDocumentSpec,
  ServiceCategory,
  ServiceItem,
  StaffAttendance,
  StaffCommission,
  StaffPermissions,
} from '../types/database';

/* ============================================================================
 * 1. SERVICE & RATE MANAGEMENT
 * ========================================================================== */
interface AdminServicesTabProps {
  categories: ServiceCategory[];
  services: ServiceItem[];
  saving: boolean;
  onSaveCategory: (cat: Partial<ServiceCategory>) => Promise<void>;
  onSaveService: (svc: Partial<ServiceItem>) => Promise<void>;
}

export const AdminServicesTab: React.FC<AdminServicesTabProps> = ({
  categories,
  services,
  saving,
  onSaveCategory,
  onSaveService,
}) => {
  const { tr } = useLanguage();
  const [catName, setCatName] = useState('');
  const [editingSvcId, setEditingSvcId] = useState<string | null>(null);
  const [showServiceModal, setShowServiceModal] = useState(false);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [govtFee, setGovtFee] = useState('0');
  const [serviceCharge, setServiceCharge] = useState('500');
  const [urgentCharge, setUrgentCharge] = useState('0');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [sellingPrice, setSellingPrice] = useState('500');
  const [commType, setCommType] = useState<'fixed' | 'percentage'>('fixed');
  const [commValue, setCommValue] = useState('50');
  const [estimatedTime, setEstimatedTime] = useState('3 – 5 Working Days');
  const [imageUrl, setImageUrl] = useState('');
  const [reqDocsText, setReqDocsText] = useState('Aadhaar Card, PAN Card, Passport Photo');
  const [isPopular, setIsPopular] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [memDiscountEligible, setMemDiscountEligible] = useState(true);
  const [tokenRedeemEligible, setTokenRedeemEligible] = useState(true);

  const openCreateService = () => {
    setEditingSvcId(null);
    setName('');
    setCategoryId(categories[0]?.id ?? '');
    setDescription('');
    setGovtFee('0');
    setServiceCharge('500');
    setUrgentCharge('0');
    setDiscountAmount('0');
    setSellingPrice('500');
    setCommType('fixed');
    setCommValue('50');
    setEstimatedTime('3 – 5 Working Days');
    setImageUrl('');
    setReqDocsText('Aadhaar Card, PAN Card, Passport Photo');
    setIsPopular(false);
    setIsActive(true);
    setMemDiscountEligible(true);
    setTokenRedeemEligible(true);
    setShowServiceModal(true);
  };

  const openEditService = (svc: ServiceItem) => {
    setEditingSvcId(svc.id);
    setName(svc.name);
    setCategoryId(svc.category_id ?? '');
    setDescription(svc.description ?? '');
    setGovtFee(String(svc.govt_fee ?? 0));
    setServiceCharge(String(svc.service_charge ?? svc.service_fee ?? 0));
    setUrgentCharge(String(svc.urgent_charge ?? 0));
    setDiscountAmount(String(svc.discount_amount ?? 0));
    setSellingPrice(String(svc.service_fee ?? 0));
    setCommType(svc.staff_commission_type ?? 'fixed');
    setCommValue(String(svc.staff_commission_value ?? 0));
    setEstimatedTime(svc.estimated_time ?? '');
    setImageUrl(svc.image_url ?? '');
    setReqDocsText((svc.required_documents ?? []).map((d) => d.label).join(', '));
    setIsPopular(Boolean(svc.is_popular));
    setIsActive(svc.is_active !== false);
    setMemDiscountEligible(svc.membership_discount_eligible !== false);
    setTokenRedeemEligible(svc.token_redemption_eligible !== false);
    setShowServiceModal(true);
  };

  const recalcSelling = (g: string, s: string, d: string) => {
    const val = Math.max(0, Number(g || 0) + Number(s || 0) - Number(d || 0));
    setSellingPrice(String(val));
  };

  const handleSubmitService = async (e: React.FormEvent) => {
    e.preventDefault();
    const docs: RequiredDocumentSpec[] = reqDocsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((label, idx) => ({
        key: label.toLowerCase().replace(/[^a-z0-9]+/g, '_') || `doc_${idx}`,
        label,
        required: true,
      }));

    await onSaveService({
      id: editingSvcId ?? undefined,
      category_id: categoryId || null,
      name: name.trim(),
      description: description.trim() || null,
      govt_fee: Number(govtFee || 0),
      service_charge: Number(serviceCharge || 0),
      urgent_charge: Number(urgentCharge || 0),
      discount_amount: Number(discountAmount || 0),
      service_fee: Number(sellingPrice || 0),
      staff_commission_type: commType,
      staff_commission_value: Number(commValue || 0),
      estimated_time: estimatedTime.trim() || null,
      image_url: imageUrl.trim() || null,
      required_documents: docs,
      is_popular: isPopular,
      is_active: isActive,
      membership_discount_eligible: memDiscountEligible,
      token_redemption_eligible: tokenRedeemEligible,
    });
    setShowServiceModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white p-5 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0B1E3D]">
            {tr('Service & Rate Management', 'सेवा व दर व्यवस्थापन')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Rate updates apply automatically to new applications only. Existing applications preserve their original fee snapshot.',
              'नवीन दर फक्त नवीन अर्जांना लागू होतात. पूर्वीच्या अर्जांवरील शुल्क जसेच्या तसे राहते.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateService}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{tr('Add New Service', 'नवीन सेवा जोडा')}</span>
        </button>
      </div>

      {/* Quick Category Add */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!catName.trim()) return;
          await onSaveCategory({ name: catName.trim(), sort_order: categories.length + 1 });
          setCatName('');
        }}
        className="rounded-2xl bg-white p-4 border border-slate-200 flex flex-wrap items-center gap-3"
      >
        <span className="text-xs font-bold text-[#0B1E3D] flex items-center gap-1.5">
          <FolderPlus className="w-4 h-4 text-[#F97316]" />
          {tr('Categories', 'श्रेण्या')} ({categories.length}):
        </span>
        <div className="flex flex-wrap gap-1.5 flex-1">
          {categories.map((c) => (
            <span
              key={c.id}
              className="rounded-lg bg-slate-100 text-[#0B1E3D] px-2.5 py-1 text-xs font-semibold"
            >
              {c.name}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder={tr('New Category Name', 'नवीन श्रेणी नाव')}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#0B1E3D] text-white px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            {tr('Add Category', 'श्रेणी जोडा')}
          </button>
        </div>
      </form>

      {/* Services Table */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="p-3.5 font-bold">{tr('Service', 'सेवा')}</th>
              <th className="p-3.5 font-bold text-right">{tr('Govt Fee', 'शासकीय फी')}</th>
              <th className="p-3.5 font-bold text-right">{tr('Service Charge', 'सेवा शुल्क')}</th>
              <th className="p-3.5 font-bold text-right">{tr('Urgent', 'तात्काळ')}</th>
              <th className="p-3.5 font-bold text-right">{tr('Discount', 'सवलत')}</th>
              <th className="p-3.5 font-bold text-right">{tr('Selling Price', 'विक्री किंमत')}</th>
              <th className="p-3.5 font-bold">{tr('Staff Commission', 'स्टाफ कमिशन')}</th>
              <th className="p-3.5 font-bold text-right">{tr('Actions', 'कृती')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {services.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50/70">
                <td className="p-3.5">
                  <p className="font-bold text-[#0B1E3D]">{s.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {s.category_name || 'General'} · {(s.required_documents ?? []).length} docs
                  </p>
                </td>
                <td className="p-3.5 text-right tabular-nums">₹{(s.govt_fee ?? 0).toLocaleString('en-IN')}</td>
                <td className="p-3.5 text-right tabular-nums">₹{(s.service_charge ?? 0).toLocaleString('en-IN')}</td>
                <td className="p-3.5 text-right tabular-nums">₹{(s.urgent_charge ?? 0).toLocaleString('en-IN')}</td>
                <td className="p-3.5 text-right tabular-nums text-emerald-700">₹{(s.discount_amount ?? 0).toLocaleString('en-IN')}</td>
                <td className="p-3.5 text-right tabular-nums font-bold text-[#0B1E3D]">
                  ₹{(s.service_fee ?? 0).toLocaleString('en-IN')}
                </td>
                <td className="p-3.5 tabular-nums">
                  {s.staff_commission_type === 'percentage'
                    ? `${s.staff_commission_value ?? 0}%`
                    : `₹${s.staff_commission_value ?? 0}`}
                </td>
                <td className="p-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => openEditService(s)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-[#0B1E3D] hover:bg-orange-50 hover:border-orange-200 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#F97316]" />
                    <span>{tr('Edit', 'संपादित')}</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add/Edit Service Modal */}
      {showServiceModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B1E3D]">
                {editingSvcId ? tr('Edit Service & Rate', 'सेवा व दर संपादित करा') : tr('Create Service & Rate', 'नवीन सेवा व दर तयार करा')}
              </h3>
              <button
                type="button"
                onClick={() => setShowServiceModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitService} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Service Name', 'सेवेचे नाव')}</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Category', 'श्रेणी')}</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="">{tr('Other Services', 'इतर सेवा')}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Govt Fee (₹)', 'शासकीय फी (₹)')}</label>
                  <input
                    type="number"
                    value={govtFee}
                    onChange={(e) => {
                      setGovtFee(e.target.value);
                      recalcSelling(e.target.value, serviceCharge, discountAmount);
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Service Charge (₹)', 'सेवा शुल्क (₹)')}</label>
                  <input
                    type="number"
                    value={serviceCharge}
                    onChange={(e) => {
                      setServiceCharge(e.target.value);
                      recalcSelling(govtFee, e.target.value, discountAmount);
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Urgent Charge (₹)', 'तात्काळ शुल्क (₹)')}</label>
                  <input
                    type="number"
                    value={urgentCharge}
                    onChange={(e) => setUrgentCharge(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Discount (₹)', 'सवलत (₹)')}</label>
                  <input
                    type="number"
                    value={discountAmount}
                    onChange={(e) => {
                      setDiscountAmount(e.target.value);
                      recalcSelling(govtFee, serviceCharge, e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Final Selling Price (₹)', 'विक्री किंमत (₹)')}</label>
                  <input
                    type="number"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-bold tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Estimated Time', 'अंदाजित वेळ')}</label>
                  <input
                    type="text"
                    value={estimatedTime}
                    onChange={(e) => setEstimatedTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Staff Commission Type', 'स्टाफ कमिशन प्रकार')}</label>
                  <select
                    value={commType}
                    onChange={(e) => setCommType(e.target.value as 'fixed' | 'percentage')}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="fixed">{tr('Fixed Amount (₹)', 'निश्चित रक्कम (₹)')}</option>
                    <option value="percentage">{tr('Percentage (%)', 'टक्केवारी (%)')}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Commission Value', 'कमिशन मूल्य')}</label>
                  <input
                    type="number"
                    value={commValue}
                    onChange={(e) => setCommValue(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Service Image URL (Optional)', 'सेवा इमेज URL (ऐच्छिक)')}</label>
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">
                  {tr('Required Documents (comma separated)', 'आवश्यक कागदपत्रे (स्वल्पविरामाने वेगळी करा)')}
                </label>
                <input
                  type="text"
                  value={reqDocsText}
                  onChange={(e) => setReqDocsText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Description', 'वर्णन')}</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={isPopular} onChange={(e) => setIsPopular(e.target.checked)} />
                    <span>{tr('Mark Popular', 'लोकप्रिय सेवा')}</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                    <span>{tr('Active', 'सक्रिय')}</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={memDiscountEligible}
                      onChange={(e) => setMemDiscountEligible(e.target.checked)}
                    />
                    <span>{tr('10% Member Discount', '१०% सदस्य सवलत')}</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={tokenRedeemEligible}
                      onChange={(e) => setTokenRedeemEligible(e.target.checked)}
                    />
                    <span>{tr('Token Wallet Eligible', 'टोकन वापर पात्र')}</span>
                  </label>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowServiceModal(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 cursor-pointer"
                  >
                    {tr('Cancel', 'रद्द करा')}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#F97316] text-white px-5 py-2 font-semibold cursor-pointer"
                  >
                    {tr('Save Service Rate', 'सेवा दर जतन करा')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 2. STAFF MANAGEMENT
 * ========================================================================== */
interface AdminStaffTabProps {
  staff: CustomerProfile[];
  services: ServiceItem[];
  applications: CustomerApplication[];
  commissions: StaffCommission[];
  attendance: StaffAttendance[];
  saving: boolean;
  onCreateStaff: (payload: {
    full_name: string;
    mobile: string;
    email?: string;
    pin: string;
    role?: 'staff' | 'lead_manager';
    staff_code: string;
    department: string;
    permissions: StaffPermissions;
    assigned_service_ids: string[];
  }) => Promise<void>;
  onUpdateStaff: (payload: {
    staff_id: string;
    department?: string;
    permissions?: StaffPermissions;
    assigned_service_ids?: string[];
    is_active?: boolean;
    reason?: string;
  }) => Promise<void>;
  onOpenCommissions?: () => void;
}

const DEFAULT_STAFF_PERMS: StaffPermissions = {
  view_assigned_apps: true,
  update_app_status: true,
  verify_documents: true,
  upload_completed_docs: true,
  record_cash_collections: true,
  request_upi_verification: true,
  manage_followups: true,
  view_own_commissions: true,
  create_lead_id: true,
  assign_leads: true,
  convert_leads: true,
  archive_leads: true,
  bulk_whatsapp: true,
};

export const AdminStaffTab: React.FC<AdminStaffTabProps> = ({
  staff,
  services,
  applications,
  commissions,
  attendance,
  saving,
  onCreateStaff,
  onUpdateStaff,
  onOpenCommissions,
}) => {
  const { tr } = useLanguage();
  const [showCreate, setShowCreate] = useState(false);
  const [accountRole, setAccountRole] = useState<'staff' | 'lead_manager'>('staff');
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [staffCode, setStaffCode] = useState(`STF-${Math.floor(1000 + Math.random() * 9000)}`);
  const [department, setDepartment] = useState('Citizen & Business Desk');
  const [perms, setPerms] = useState<StaffPermissions>(DEFAULT_STAFF_PERMS);
  const [assignedSvcIds, setAssignedSvcIds] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [selectedStaffId, setSelectedStaffId] = useState<string>(() => staff[0]?.id ?? '');
  const [registerScope, setRegisterScope] = useState<'selected' | 'all'>('all');
  const [pendingStaffToggle, setPendingStaffToggle] = useState<CustomerProfile | null>(null);
  const calendarSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (staff.length > 0 && (!selectedStaffId || !staff.some((s) => s.id === selectedStaffId))) {
      setSelectedStaffId(staff[0].id);
    }
  }, [selectedStaffId, staff]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const currentMonth = todayIso.slice(0, 7);

  const selectedMonthElapsedDays = useMemo(() => {
    const [yStr, mStr] = selectedMonth.split('-');
    const year = Number(yStr) || new Date().getFullYear();
    const monthIndex = (Number(mStr) || 1) - 1;
    const totalDays = new Date(year, monthIndex + 1, 0).getDate();
    if (selectedMonth < currentMonth) return totalDays;
    if (selectedMonth === currentMonth) return Number(todayIso.slice(8, 10));
    return 0;
  }, [currentMonth, selectedMonth, todayIso]);

  const activeCalendarStaff = useMemo(
    () => staff.find((s) => s.id === selectedStaffId) ?? staff[0] ?? null,
    [selectedStaffId, staff]
  );

  const activeStaffAttendance = useMemo(
    () =>
      activeCalendarStaff
        ? attendance.filter((a) => a.staff_id === activeCalendarStaff.id)
        : [],
    [activeCalendarStaff, attendance]
  );

  const filteredRegisterRows = useMemo(() => {
    return attendance
      .filter((att) => att.work_date.slice(0, 7) === selectedMonth)
      .filter((att) =>
        registerScope === 'selected' && activeCalendarStaff
          ? att.staff_id === activeCalendarStaff.id
          : true
      );
  }, [activeCalendarStaff, attendance, registerScope, selectedMonth]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPerms: StaffPermissions =
      accountRole === 'lead_manager'
        ? { ...perms, create_lead_id: false, convert_leads: false }
        : perms;
    await onCreateStaff({
      full_name: fullName.trim(),
      mobile: mobile.replace(/\D/g, '').slice(-10),
      email: email.trim() || undefined,
      pin: pin.trim(),
      role: accountRole,
      staff_code: staffCode.trim().toUpperCase(),
      department: department.trim(),
      permissions: cleanPerms,
      assigned_service_ids: accountRole === 'lead_manager' ? [] : assignedSvcIds,
    });
    setFullName('');
    setMobile('');
    setEmail('');
    setPin('');
    setAccountRole('staff');
    setStaffCode(`STF-${Math.floor(1000 + Math.random() * 9000)}`);
    setShowCreate(false);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white p-5 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0B1E3D]">
            {tr('Staff Management, Attendance & Permissions', 'स्टाफ व्यवस्थापन, हजेरी व अधिकार')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Create staff IDs, inspect monthly attendance calendars, login/logout timings, and performance.',
              'स्टाफ आयडी तयार करा, मासिक हजेरी दिनदर्शिका, लॉगिन/लॉगआउट वेळा आणि कामगिरी तपासा.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{tr('Create Staff Account', 'नवीन स्टाफ खाते तयार करा')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {staff.map((st) => {
          const stApps = applications.filter((a) => a.assigned_staff_id === st.id);
          const stCompleted = stApps.filter((a) => a.status === 'completed').length;
          const stComms = commissions.filter((c) => c.staff_id === st.id);
          const totalComm = stComms.reduce((sum, c) => sum + Number(c.commission_amount ?? 0), 0);
          const pendingComm = stComms
            .filter((c) => c.payout_status !== 'paid')
            .reduce((sum, c) => sum + Number(c.commission_amount ?? 0), 0);
          const dailyPayout = stComms
            .filter(
              (c) =>
                c.payout_status === 'paid' &&
                String(c.paid_at ?? c.created_at).slice(0, 10) === selectedDate
            )
            .reduce((sum, c) => sum + Number(c.commission_amount ?? 0), 0);
          const monthlyPayout = stComms
            .filter(
              (c) =>
                c.payout_status === 'paid' &&
                String(c.paid_at ?? c.created_at).slice(0, 7) === selectedMonth
            )
            .reduce((sum, c) => sum + Number(c.commission_amount ?? 0), 0);

          const stMonthUniqueDays = new Set(
            attendance
              .filter((att) => att.staff_id === st.id && att.work_date.slice(0, 7) === selectedMonth)
              .map((att) => att.work_date.slice(0, 10))
          );
          const stPresentDays = stMonthUniqueDays.size;
          const stLeaveDays = Math.max(0, selectedMonthElapsedDays - stPresentDays);
          const todayAttendance = attendance.find(
            (att) => att.staff_id === st.id && att.work_date === selectedDate
          );
          const isCalendarSelected = activeCalendarStaff?.id === st.id;

          return (
            <div
              key={st.id}
              className={`rounded-2xl bg-white p-5 border space-y-3 transition-colors ${
                isCalendarSelected ? 'border-[#F97316]' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <UserCheck className="w-4 h-4 text-[#F97316]" />
                    <h3 className="text-sm font-bold text-[#0B1E3D]">{st.full_name}</h3>
                    <span className="font-mono text-[11px] font-bold text-[#EA580C]">
                      {st.staff_code || 'STAFF'}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                        st.role === 'lead_manager'
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {st.role === 'lead_manager' ? 'LEAD MANAGER' : 'STAFF'}
                    </span>
                    <StatusBadge
                      status={st.is_active !== false ? 'active' : 'suspended'}
                      size="sm"
                      labelOverride={
                        st.is_active !== false
                          ? tr('Active', 'सक्रिय', 'सक्रिय')
                          : tr('Suspended', 'निलंबित', 'निलंबित')
                      }
                    />
                  </div>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    {st.mobile} · {st.department || 'Operations'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setPendingStaffToggle(st)}
                  className={`min-h-[44px] rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer ${
                    st.is_active !== false
                      ? 'border border-red-200 text-red-600 hover:bg-red-50'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  {st.is_active !== false
                    ? tr('Suspend', 'निलंबित करा', 'निलंबित करें')
                    : tr('Reactivate', 'पुन्हा सक्रिय करा', 'पुनः सक्रिय करें')}
                </button>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-center rounded-xl bg-slate-50 p-2.5 text-xs tabular-nums">
                <div>
                  <p className="text-[10px] text-slate-500">{tr('Apps (Done)', 'अर्ज (पूर्ण)')}</p>
                  <p className="font-bold text-[#0B1E3D]">
                    {stApps.length} ({stCompleted})
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">{tr('Total Comm.', 'एकूण कमिशन')}</p>
                  <p className="font-bold text-[#0B1E3D]">₹{totalComm.toLocaleString('en-IN')}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">{tr('Pending Pay', 'थकीत')}</p>
                  <p className="font-bold text-[#F97316]">₹{pendingComm.toLocaleString('en-IN')}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">{tr('Daily Payout', 'दैनिक पेआउट')}</p>
                  <p className="font-bold text-emerald-700">₹{dailyPayout.toLocaleString('en-IN')}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">{tr('Monthly Payout', 'मासिक पेआउट')}</p>
                  <p className="font-bold text-emerald-700">₹{monthlyPayout.toLocaleString('en-IN')}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-orange-50/60 border border-orange-100 px-3 py-2.5 text-[11px] tabular-nums">
                <div className="flex items-center gap-1.5 text-[#0B1E3D]">
                  <Clock className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                  <span>
                    {todayAttendance
                      ? `${tr('In:', 'येणे:')} ${new Date(todayAttendance.check_in_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}${
                          todayAttendance.check_out_at
                            ? ` · ${tr('Out:', 'जाणे:')} ${new Date(todayAttendance.check_out_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`
                            : ` · ${tr('Active', 'सक्रिय')}`
                        }`
                      : tr('Absent / No Login on Date', 'नोंद नाही')}{' '}
                    · <strong className="text-emerald-700">{stPresentDays} {tr('Present', 'उपस्थित')}</strong>
                    {' · '}
                    <strong className="text-rose-700">{stLeaveDays} {tr('Leave', 'सुट्टी')}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStaffId(st.id);
                      calendarSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="font-bold text-[#0B1E3D] underline cursor-pointer"
                  >
                    {tr('View Calendar', 'दिनदर्शिका पहा')}
                  </button>
                  {onOpenCommissions && (
                    <button
                      type="button"
                      onClick={onOpenCommissions}
                      className="font-bold text-[#F97316] underline cursor-pointer"
                    >
                      {tr('Pay Commission →', 'पेमेंट →')}
                    </button>
                  )}
                </div>
              </div>

              <div className="text-[11px] text-slate-600">
                <span className="font-semibold text-[#0B1E3D]">{tr('Permissions:', 'अधिकार:')} </span>
                {Object.entries(st.permissions ?? DEFAULT_STAFF_PERMS)
                  .filter(([, val]) => val)
                  .map(([k]) => k.replace(/_/g, ' '))
                  .join(' · ') || 'Standard'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Staff Attendance Calendar & Daily Login/Logout View (Admin View) */}
      <div ref={calendarSectionRef} className="space-y-3">
        {staff.length > 0 && (
          <div className="rounded-2xl bg-white border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#0B1E3D]">
                {tr('Inspect Staff Calendar:', 'स्टाफ हजेरी दिनदर्शिका निवडा:')}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {staff.map((st) => {
                  const active = activeCalendarStaff?.id === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedStaffId(st.id)}
                      className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#0B1E3D] text-white'
                          : 'bg-slate-100 text-[#0B1E3D] hover:bg-orange-50 hover:text-[#EA580C]'
                      }`}
                    >
                      {st.full_name} ({st.staff_code || 'STF'})
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeCalendarStaff ? (
          <StaffAttendanceCalendar
            attendance={activeStaffAttendance}
            staffName={activeCalendarStaff.full_name}
            staffCode={activeCalendarStaff.staff_code}
            department={activeCalendarStaff.department}
            todayDate={todayIso}
            selectedMonth={selectedMonth}
            onMonthChange={setSelectedMonth}
          />
        ) : (
          <div className="rounded-2xl bg-white border border-slate-200 p-5 text-xs text-slate-500">
            {tr('Create a staff account to track monthly login/logout attendance.', 'स्टाफ हजेरी पाहण्यासाठी प्रथम स्टाफ खाते तयार करा.')}
          </div>
        )}
      </div>

      {/* Staff Attendance & Daily / Monthly Register */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarCheck2 className="w-4 h-4 text-[#F97316]" />
            <h3 className="text-sm font-bold text-[#0B1E3D]">
              {tr('All Staff Daily Login & Logout Register', 'सर्व स्टाफ दैनिक लॉगिन व लॉगआउट नोंदवही')}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 gap-0.5">
              <button
                type="button"
                onClick={() => setRegisterScope('all')}
                className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  registerScope === 'all' ? 'bg-white text-[#0B1E3D] shadow-xs' : 'text-slate-600'
                }`}
              >
                {tr('All Staff', 'सर्व स्टाफ')}
              </button>
              <button
                type="button"
                onClick={() => setRegisterScope('selected')}
                className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  registerScope === 'selected' ? 'bg-white text-[#0B1E3D] shadow-xs' : 'text-slate-600'
                }`}
              >
                {tr('Selected Staff', 'निवडलेला स्टाफ')}
              </button>
            </div>
            <label className="flex items-center gap-1.5">
              <span className="text-slate-500">{tr('Day:', 'तारीख:')}</span>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 tabular-nums"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-slate-500">{tr('Month:', 'महिना:')}</span>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 tabular-nums"
              />
            </label>
          </div>
        </div>
        <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
          {filteredRegisterRows.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">
              {tr('No staff attendance records logged for the selected month.', 'निवडलेल्या महिन्यात कोणतीही स्टाफ हजेरी नोंद नाही.')}
            </p>
          ) : (
            filteredRegisterRows.map((att) => {
              const member = staff.find((s) => s.id === att.staff_id);
              return (
                <div key={att.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <div>
                    <p className="font-bold text-[#0B1E3D]">
                      {member?.full_name || att.staff_id} ({member?.staff_code || 'STF'})
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {att.work_date} {att.notes ? `· ${att.notes}` : ''}
                    </p>
                  </div>
                  <div className="text-right font-semibold text-emerald-700">
                    {tr('Login:', 'लॉगिन:')}{' '}
                    {new Date(att.check_in_at).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true,
                    })}
                    {' · '}
                    {att.check_out_at
                      ? `${tr('Logout:', 'लॉगआउट:')} ${new Date(att.check_out_at).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                        })}`
                      : tr('Active Session', 'सक्रिय सत्र')}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Create Staff Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B1E3D]">
                {tr('Create New Staff Account', 'नवीन स्टाफ खाते तयार करा')}
              </h3>
              <button type="button" onClick={() => setShowCreate(false)} className="p-1.5 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 p-2">
                <span className="font-bold text-[#0B1E3D] px-1">{tr('Role:', 'भूमिका:')}</span>
                <button
                  type="button"
                  onClick={() => {
                    setAccountRole('staff');
                    setStaffCode(`STF-${Math.floor(1000 + Math.random() * 9000)}`);
                    setDepartment('Citizen & Business Desk');
                  }}
                  className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    accountRole === 'staff' ? 'bg-[#0B1E3D] text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  Staff Executive
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccountRole('lead_manager');
                    setStaffCode(`LDM-${Math.floor(2000 + Math.random() * 7999)}`);
                    setDepartment('Lead & Follow-up Operations');
                  }}
                  className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    accountRole === 'lead_manager' ? 'bg-[#F97316] text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  Lead Manager
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder={tr('Staff Full Name', 'स्टाफ पूर्ण नाव')}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                  required
                />
                <input
                  type="text"
                  placeholder={accountRole === 'lead_manager' ? 'Lead Manager ID (e.g. LDM-2002)' : 'Staff ID (e.g. STF-1003)'}
                  value={staffCode}
                  onChange={(e) => setStaffCode(e.target.value.toUpperCase())}
                  className="rounded-xl border border-slate-200 px-3 py-2 font-mono uppercase"
                  required
                />
                <input
                  type="tel"
                  placeholder={tr('10-digit Mobile Number', '१० अंकी मोबाइल क्रमांक')}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  required
                />
                <input
                  type="password"
                  placeholder={tr('Initial 6-digit PIN', '६ अंकी पिन')}
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  required
                />
                <input
                  type="text"
                  placeholder={tr('Department / Desk', 'विभाग')}
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                />
                <input
                  type="email"
                  placeholder={tr('Email (Optional)', 'ईमेल (ऐच्छिक)')}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="rounded-xl bg-slate-50 p-3 space-y-2">
                <p className="font-bold text-[#0B1E3D]">
                  {accountRole === 'lead_manager'
                    ? tr('Lead Manager Permissions (Create Lead ID strictly disabled)', 'लीड मॅनेजर अधिकार (Lead ID तयार करणे बंद)')
                    : tr('Staff Permissions (Restricted RBAC)', 'स्टाफ अधिकार')}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(DEFAULT_STAFF_PERMS) as Array<keyof StaffPermissions>)
                    .filter((key) =>
                      accountRole === 'lead_manager'
                        ? ['assign_leads', 'archive_leads', 'bulk_whatsapp', 'manage_followups'].includes(key)
                        : true
                    )
                    .map((key) => (
                      <label key={key} className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean(perms[key])}
                          onChange={(e) => setPerms((p) => ({ ...p, [key]: e.target.checked }))}
                        />
                        <span className="capitalize">{key.replace(/_/g, ' ')}</span>
                      </label>
                    ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="font-bold text-[#0B1E3D]">{tr('Assign Services', 'नेमलेल्या सेवा')}</p>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {services.map((s) => {
                    const active = assignedSvcIds.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          setAssignedSvcIds((prev) =>
                            active ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                          active ? 'bg-orange-50 border-[#F97316] text-[#EA580C]' : 'bg-white border-slate-200'
                        }`}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold cursor-pointer">
                  {tr('Cancel', 'रद्द करा')}
                </button>
                <button type="submit" disabled={saving} className="rounded-xl bg-[#F97316] text-white px-5 py-2 font-semibold cursor-pointer">
                  {tr('Create Staff Account', 'स्टाफ खाते तयार करा')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ReasonConfirmModal
        open={Boolean(pendingStaffToggle)}
        title={
          pendingStaffToggle?.is_active !== false
            ? tr('Suspend Staff Account?', 'स्टाफ खाते निलंबित करायचे का?', 'स्टाफ खाता निलंबित करें?')
            : tr('Reactivate Staff Account?', 'स्टाफ खाते पुन्हा सक्रिय करायचे का?', 'स्टाफ खाता पुनः सक्रिय करें?')
        }
        description={
          pendingStaffToggle
            ? pendingStaffToggle.is_active !== false
              ? tr(
                  `${pendingStaffToggle.full_name} (${pendingStaffToggle.staff_code}) will lose portal access immediately.`,
                  `${pendingStaffToggle.full_name} (${pendingStaffToggle.staff_code}) यांचा पोर्टल प्रवेश बंद होईल.`,
                  `${pendingStaffToggle.full_name} (${pendingStaffToggle.staff_code}) का पोर्टल एक्सेस बंद हो जाएगा।`
                )
              : tr(
                  `Restore portal access for ${pendingStaffToggle.full_name} (${pendingStaffToggle.staff_code})?`,
                  `${pendingStaffToggle.full_name} यांचा पोर्टल प्रवेश पुन्हा सुरू करायचा का?`,
                  `${pendingStaffToggle.full_name} का पोर्टल एक्सेस बहाल करें?`
                )
            : ''
        }
        confirmLabel={
          pendingStaffToggle?.is_active !== false
            ? tr('Confirm Suspend', 'निलंबित करा', 'निलंबित करें')
            : tr('Confirm Reactivate', 'सक्रिय करा', 'सक्रिय करें')
        }
        confirmTone={pendingStaffToggle?.is_active !== false ? 'danger' : 'primary'}
        requireReason={true}
        busy={saving}
        onCancel={() => setPendingStaffToggle(null)}
        onConfirm={async (reason) => {
          if (!pendingStaffToggle) return;
          await onUpdateStaff({
            staff_id: pendingStaffToggle.id,
            is_active: pendingStaffToggle.is_active === false,
            reason,
          });
          setPendingStaffToggle(null);
        }}
      />
    </div>
  );
};

/* ============================================================================
 * 3. CUSTOMER MANAGEMENT (PROFILE, APPS, DOCS VIEW/DOWNLOAD/UPLOAD, ATTENDANCE)
 * ========================================================================== */
interface AdminCustomersTabProps {
  customers: CustomerProfile[];
  applications: CustomerApplication[];
  documents: ApplicationDocument[];
  payments: PaymentRecord[];
  customerAttendance: CustomerAttendance[];
  savingId: string | null;
  uploadingDoc: boolean;
  onUpdateStatus: (customerId: string, status: 'approved' | 'suspended', reason: string) => Promise<void>;
  onViewDoc: (doc: ApplicationDocument, download?: boolean) => Promise<void>;
  onUploadCustomerDoc: (payload: {
    customerId: string;
    applicationId: string | null;
    documentName: string;
    category: 'admin_upload' | 'completed_output' | 'customer_upload';
    file: File;
  }) => Promise<void>;
  onMarkCustomerAttendance: (payload: {
    customerId: string;
    attendanceDate: string;
    status: 'present' | 'desk_visit' | 'batch_class' | 'absent';
    notes?: string;
  }) => Promise<void>;
}

export const AdminCustomersTab: React.FC<AdminCustomersTabProps> = ({
  customers,
  applications,
  documents,
  payments,
  customerAttendance,
  savingId,
  uploadingDoc,
  onUpdateStatus,
  onViewDoc,
  onUploadCustomerDoc,
  onMarkCustomerAttendance,
}) => {
  const { tr, trStatus } = useLanguage();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [pendingCustomerToggle, setPendingCustomerToggle] = useState<{
    customer: CustomerProfile;
    nextStatus: 'approved' | 'suspended';
  } | null>(null);

  // Customer Document Upload states
  const [uploadAppId, setUploadAppId] = useState<string>('');
  const [uploadDocName, setUploadDocName] = useState('Customer KYC / Certificate');
  const [uploadCategory, setUploadCategory] = useState<
    'admin_upload' | 'completed_output' | 'customer_upload'
  >('admin_upload');

  // Customer Attendance states
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [attStatus, setAttStatus] = useState<'present' | 'desk_visit' | 'batch_class' | 'absent'>(
    'desk_visit'
  );
  const [attNotes, setAttNotes] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      const isActive = c.account_status !== 'suspended' && c.account_status !== 'rejected';
      if (statusFilter === 'active' && !isActive) return false;
      if (statusFilter === 'suspended' && isActive) return false;
      if (!q) return true;
      return (
        c.full_name.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q) ||
        (c.customer_code ?? '').toLowerCase().includes(q)
      );
    });
  }, [customers, query, statusFilter]);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) ?? null;
  const custApps = selectedCustomer
    ? applications.filter((a) => a.customer_id === selectedCustomer.id)
    : [];
  const custDocs = selectedCustomer
    ? documents.filter((d) => d.customer_id === selectedCustomer.id)
    : [];
  const custPays = selectedCustomer
    ? payments.filter((p) => p.customer_id === selectedCustomer.id)
    : [];
  const custAtt = selectedCustomer
    ? customerAttendance.filter((att) => att.customer_id === selectedCustomer.id)
    : [];

  const todayStr = new Date().toISOString().slice(0, 10);
  const monthStr = todayStr.slice(0, 7);
  const presentTodayCount = customerAttendance.filter(
    (a) => a.attendance_date === todayStr && a.status !== 'absent'
  ).length;
  const presentMonthCount = customerAttendance.filter(
    (a) => a.attendance_date.slice(0, 7) === monthStr && a.status !== 'absent'
  ).length;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white p-4 border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Users className="w-5 h-5 text-[#F97316]" />
            <h2 className="text-lg font-bold text-[#0B1E3D]">
              {tr('Customers', 'ग्राहक यादी', 'ग्राहक सूची')} ({customers.length})
            </h2>
            <span className="rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-0.5 text-xs font-bold tabular-nums">
              {tr('Today Visits:', 'आजची हजेरी:', 'आज की उपस्थिति:')} {presentTodayCount} · {tr('Month:', 'महिना:', 'माह:')} {presentMonthCount}
            </span>
          </div>
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder={tr('Search name, mobile or Customer ID...', 'नाव, मोबाइल किंवा ग्राहक आयडी शोधा...', 'नाम, मोबाइल या ग्राहक आईडी खोजें...')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-base"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: tr('All Customers', 'सर्व ग्राहक', 'सभी ग्राहक') },
              { id: 'active', label: tr('Active', 'सक्रिय', 'सक्रिय') },
              { id: 'suspended', label: tr('Suspended', 'निलंबित', 'निलंबित') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
                statusFilter === tab.id ? 'bg-[#F97316] text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className={`${selectedCustomer ? 'lg:col-span-5' : 'lg:col-span-12'} space-y-2.5`}>
          {filtered.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 border border-slate-200 text-center space-y-3">
              <p className="text-base font-semibold text-slate-700">
                {tr('No customers match this search or filter.', 'या शोधानुसार कोणतेही ग्राहक सापडले नाहीत.', 'इस खोज से कोई ग्राहक नहीं मिला।')}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setStatusFilter('all');
                }}
                className="min-h-[44px] rounded-xl bg-[#F97316] text-white px-5 py-2 text-sm font-bold cursor-pointer"
              >
                {tr('Show All Customers', 'सर्व ग्राहक पहा', 'सभी ग्राहक दिखाएं')}
              </button>
            </div>
          ) : (
            filtered.map((c) => {
              const isActive = c.account_status !== 'suspended' && c.account_status !== 'rejected';
              const appCount = applications.filter((a) => a.customer_id === c.id).length;
              const docCount = documents.filter((d) => d.customer_id === c.id).length;
              const attCount = customerAttendance.filter(
                (a) => a.customer_id === c.id && a.status !== 'absent'
              ).length;

              return (
                <div
                  key={c.id}
                  className={`rounded-2xl bg-white p-4 border flex flex-wrap items-center justify-between gap-3 ${
                    selectedCustomerId === c.id ? 'border-[#F97316] ring-2 ring-orange-100' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-base font-bold text-[#0B1E3D]">{c.full_name}</p>
                      <StatusBadge
                        status={isActive ? 'active' : 'suspended'}
                        size="sm"
                        labelOverride={
                          isActive
                            ? tr('Active', 'सक्रिय', 'सक्रिय')
                            : tr('Suspended', 'निलंबित', 'निलंबित')
                        }
                      />
                    </div>
                    <p className="text-sm text-slate-600 mt-1 tabular-nums">
                      {c.mobile}
                      {c.customer_code ? ` · ${c.customer_code}` : ''}
                      {` · ${appCount} apps · ${docCount} docs · ${attCount} visits`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCustomerId(c.id);
                        const firstApp = applications.find((a) => a.customer_id === c.id);
                        setUploadAppId(firstApp?.id ?? '');
                      }}
                      className="min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold text-[#0B1E3D] hover:bg-orange-50 cursor-pointer"
                    >
                      {tr('View Details', 'तपशील पहा', 'विवरण देखें')}
                    </button>
                    <button
                      type="button"
                      disabled={savingId === c.id}
                      onClick={() =>
                        setPendingCustomerToggle({
                          customer: c,
                          nextStatus: isActive ? 'suspended' : 'approved',
                        })
                      }
                      className={`min-h-[44px] rounded-xl px-3.5 py-2 text-sm font-bold cursor-pointer ${
                        isActive ? 'border border-red-200 text-red-600 hover:bg-red-50' : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      {isActive
                        ? tr('Suspend', 'निलंबित करा', 'निलंबित करें')
                        : tr('Reactivate', 'पुन्हा सक्रिय करा', 'पुनः सक्रिय करें')}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {selectedCustomer && (
          <div className="lg:col-span-7 rounded-2xl bg-white p-5 border border-slate-200 space-y-5 h-fit">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1E3D]">{selectedCustomer.full_name}</h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {selectedCustomer.mobile} · {selectedCustomer.email || '—'} ·{' '}
                  {selectedCustomer.city || 'India'}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedCustomerId(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Customer Document Upload + Existing Documents (View / Download) */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase text-slate-500">
                {tr('Customer Documents — Upload, View & Download', 'ग्राहक कागदपत्रे — अपलोड, पहा व डाउनलोड')} ({custDocs.length})
              </h4>

              <div className="rounded-xl bg-orange-50/70 border border-orange-200 p-3.5 space-y-2.5 text-xs">
                <p className="font-bold text-[#0B1E3D]">
                  {tr('Upload Document for Customer', 'ग्राहकासाठी नवीन कागदपत्र अपलोड करा')}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={uploadAppId}
                    onChange={(e) => setUploadAppId(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                  >
                    <option value="">{tr('Customer Vault (General Doc)', 'सामान्य ग्राहक दस्तऐवज')}</option>
                    {custApps.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.application_number} · {a.service_name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={uploadDocName}
                    onChange={(e) => setUploadDocName(e.target.value)}
                    placeholder={tr('Document Name (e.g. Aadhaar / Receipt)', 'कागदपत्राचे नाव')}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                  />
                  <select
                    value={uploadCategory}
                    onChange={(e) =>
                      setUploadCategory(
                        e.target.value as 'admin_upload' | 'completed_output' | 'customer_upload'
                      )
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                  >
                    <option value="admin_upload">{tr('Office Upload', 'कार्यालय अपलोड')}</option>
                    <option value="completed_output">{tr('Completed Certificate', 'पूर्ण प्रमाणपत्र')}</option>
                    <option value="customer_upload">{tr('Customer KYC Copy', 'ग्राहक KYC प्रत')}</option>
                  </select>
                </div>
                <label className="inline-flex items-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 py-2 font-semibold cursor-pointer">
                  <UploadCloud className="w-4 h-4" />
                  <span>
                    {uploadingDoc
                      ? tr('Uploading Document...', 'अपलोड होत आहे...')
                      : tr('Select File & Upload for Customer', 'फाइल निवडा व अपलोड करा')}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,image/jpeg,image/png"
                    disabled={uploadingDoc}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      onUploadCustomerDoc({
                        customerId: selectedCustomer.id,
                        applicationId: uploadAppId || null,
                        documentName: uploadDocName.trim() || file.name,
                        category: uploadCategory,
                        file,
                      });
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              {custDocs.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {tr('No documents uploaded for this customer yet.', 'या ग्राहकासाठी अद्याप कागदपत्रे नाहीत.')}
                </p>
              ) : (
                custDocs.map((doc) => (
                  <div key={doc.id} className="rounded-xl bg-slate-50 p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0B1E3D] truncate">{doc.document_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {trStatus(doc.verification_status)} · {(doc.file_size / 1024).toFixed(0)} KB ·{' '}
                        {doc.document_category || 'customer_upload'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onViewDoc(doc, false)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1E3D] cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>{tr('View', 'पहा')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewDoc(doc, true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0B1E3D] text-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>{tr('Download', 'डाउनलोड')}</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Customer Attendance & Visit Tracker */}
            <div className="space-y-2.5 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1.5">
                  <CalendarCheck2 className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>{tr('Customer Attendance (Office Visit / Institute Batch)', 'ग्राहक हजेरी नोंद')} ({custAtt.length})</span>
                </h4>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onMarkCustomerAttendance({
                    customerId: selectedCustomer.id,
                    attendanceDate: attDate,
                    status: attStatus,
                    notes: attNotes.trim() || undefined,
                  });
                  setAttNotes('');
                }}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs"
              >
                <input
                  type="date"
                  value={attDate}
                  onChange={(e) => setAttDate(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 tabular-nums"
                  required
                />
                <select
                  value={attStatus}
                  onChange={(e) =>
                    setAttStatus(e.target.value as 'present' | 'desk_visit' | 'batch_class' | 'absent')
                  }
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5"
                >
                  <option value="desk_visit">{tr('Desk Visit', 'कार्यालय भेट')}</option>
                  <option value="batch_class">{tr('Institute Class', 'इन्स्टिट्यूट बॅच')}</option>
                  <option value="present">{tr('Present', 'उपस्थित')}</option>
                  <option value="absent">{tr('Absent', 'अनुपस्थित')}</option>
                </select>
                <input
                  type="text"
                  placeholder={tr('Visit / Batch Note', 'टीप')}
                  value={attNotes}
                  onChange={(e) => setAttNotes(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
                <button
                  type="submit"
                  disabled={savingId === `catt-${selectedCustomer.id}`}
                  className="rounded-lg bg-[#0B1E3D] text-white px-3 py-1.5 font-semibold cursor-pointer"
                >
                  {tr('Mark Attendance', 'हजेरी नोंदवा')}
                </button>
              </form>

              {custAtt.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {custAtt.map((att) => (
                    <div key={att.id} className="rounded-xl bg-slate-50 px-3 py-2 flex items-center justify-between text-xs tabular-nums">
                      <div>
                        <span className="font-bold text-[#0B1E3D]">{att.attendance_date}</span>
                        {att.notes && <span className="text-slate-500 ml-2">· {att.notes}</span>}
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          att.status === 'absent'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {att.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Customer Applications */}
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <h4 className="text-xs font-bold uppercase text-slate-500">
                {tr('Applications', 'अर्ज')} ({custApps.length})
              </h4>
              {custApps.map((a) => (
                <div key={a.id} className="rounded-xl bg-slate-50 p-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-[#0B1E3D]">{a.service_name}</p>
                    <p className="font-mono text-slate-500">{a.application_number}</p>
                  </div>
                  <StatusBadge status={a.status} size="sm" />
                </div>
              ))}
            </div>

            {/* Customer Payment History */}
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <h4 className="text-xs font-bold uppercase text-slate-500">
                {tr('Payment History', 'पेमेंट इतिहास', 'भुगतान इतिहास')} ({custPays.length})
              </h4>
              {custPays.map((p) => (
                <div key={p.id} className="rounded-xl bg-slate-50 p-2.5 flex items-center justify-between text-xs tabular-nums">
                  <span>{p.service_name || p.application_number || 'Payment'}</span>
                  <span className="font-bold text-[#0B1E3D]">
                    ₹{p.amount_paid.toLocaleString('en-IN')} / ₹{p.service_fee.toLocaleString('en-IN')} ({trStatus(p.payment_status)})
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <ReasonConfirmModal
        open={Boolean(pendingCustomerToggle)}
        title={
          pendingCustomerToggle?.nextStatus === 'suspended'
            ? tr('Suspend Customer Account?', 'ग्राहक खाते निलंबित करायचे का?', 'ग्राहक खाता निलंबित करें?')
            : tr('Reactivate Customer Account?', 'ग्राहक खाते पुन्हा सक्रिय करायचे का?', 'ग्राहक खाता पुनः सक्रिय करें?')
        }
        description={
          pendingCustomerToggle
            ? pendingCustomerToggle.nextStatus === 'suspended'
              ? tr(
                  `${pendingCustomerToggle.customer.full_name} will be blocked from signing in until reactivated.`,
                  `${pendingCustomerToggle.customer.full_name} यांना लॉगिन करता येणार नाही.`,
                  `${pendingCustomerToggle.customer.full_name} पुनः सक्रिय होने तक साइन इन नहीं कर पाएंगे।`
                )
              : tr(
                  `Restore access for ${pendingCustomerToggle.customer.full_name}?`,
                  `${pendingCustomerToggle.customer.full_name} यांचे खाते पुन्हा सुरू करायचे का?`,
                  `${pendingCustomerToggle.customer.full_name} का खाता फिर से चालू करें?`
                )
            : ''
        }
        confirmLabel={
          pendingCustomerToggle?.nextStatus === 'suspended'
            ? tr('Confirm Suspend', 'निलंबित करा', 'निलंबित करें')
            : tr('Confirm Reactivate', 'पुन्हा सक्रिय करा', 'पुनः सक्रिय करें')
        }
        confirmTone={pendingCustomerToggle?.nextStatus === 'suspended' ? 'danger' : 'primary'}
        requireReason={true}
        busy={Boolean(pendingCustomerToggle && savingId === pendingCustomerToggle.customer.id)}
        onCancel={() => setPendingCustomerToggle(null)}
        onConfirm={async (reason) => {
          if (!pendingCustomerToggle) return;
          await onUpdateStatus(
            pendingCustomerToggle.customer.id,
            pendingCustomerToggle.nextStatus,
            reason
          );
          setPendingCustomerToggle(null);
        }}
      />
    </div>
  );
};
