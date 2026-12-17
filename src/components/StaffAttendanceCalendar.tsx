import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  LogIn,
  LogOut,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type { StaffAttendance } from '../types/database';

interface StaffAttendanceCalendarProps {
  attendance: StaffAttendance[];
  staffName?: string;
  staffCode?: string | null;
  department?: string | null;
  todayDate?: string;
  selectedMonth?: string;
  onMonthChange?: (month: string) => void;
  headerAction?: React.ReactNode;
}

type DayStatus = 'present' | 'leave' | 'upcoming';
type LogFilter = 'all' | 'present' | 'leave';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function shiftMonth(monthStr: string, delta: number): string {
  const [yStr, mStr] = monthStr.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = (Number(mStr) || 1) - 1;
  const d = new Date(y, m + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

function formatFullTime(iso?: string | null): string {
  if (!iso) return '--:--';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '--:--';
  return dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatCompactTime(iso?: string | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
}

function computeDurationLabel(inIso?: string | null, outIso?: string | null): string {
  if (!inIso) return '--';
  const start = new Date(inIso).getTime();
  if (Number.isNaN(start)) return '--';
  const end = outIso ? new Date(outIso).getTime() : Date.now();
  if (Number.isNaN(end) || end < start) return '--';
  const totalMins = Math.floor((end - start) / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hrs}h ${mins}m`;
}

const WEEKDAY_HEADERS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_HEADERS_MR = ['रवि', 'सोम', 'मंगळ', 'बुध', 'गुरु', 'शुक्र', 'शनि'];

export const StaffAttendanceCalendar: React.FC<StaffAttendanceCalendarProps> = ({
  attendance,
  staffName,
  staffCode,
  department,
  todayDate,
  selectedMonth,
  onMonthChange,
  headerAction,
}) => {
  const { tr, language } = useLanguage();
  const effectiveToday = todayDate ?? new Date().toISOString().slice(0, 10);
  const currentMonth = effectiveToday.slice(0, 7);

  const [internalMonth, setInternalMonth] = useState<string>(
    selectedMonth ?? currentMonth
  );
  const viewingMonth = selectedMonth ?? internalMonth;

  const updateMonth = (next: string) => {
    if (!next || !/^\d{4}-\d{2}$/.test(next)) return;
    if (onMonthChange) {
      onMonthChange(next);
    } else {
      setInternalMonth(next);
    }
  };

  const [selectedDate, setSelectedDate] = useState<string>(effectiveToday);
  const [logFilter, setLogFilter] = useState<LogFilter>('all');

  useEffect(() => {
    if (!selectedDate.startsWith(viewingMonth)) {
      if (viewingMonth === currentMonth) {
        setSelectedDate(effectiveToday);
      } else {
        setSelectedDate(`${viewingMonth}-01`);
      }
    }
  }, [currentMonth, effectiveToday, selectedDate, viewingMonth]);

  const attendanceByDate = useMemo(() => {
    const map = new Map<string, StaffAttendance>();
    for (const row of attendance) {
      const key = String(row.work_date ?? '').slice(0, 10);
      if (!key) continue;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, row);
      } else {
        // Keep earliest check_in_at and latest check_out_at if duplicates appear
        const earliestIn =
          new Date(row.check_in_at).getTime() < new Date(existing.check_in_at).getTime()
            ? row.check_in_at
            : existing.check_in_at;
        const latestOut = row.check_out_at || existing.check_out_at || null;
        map.set(key, {
          ...existing,
          check_in_at: earliestIn,
          check_out_at: latestOut,
        });
      }
    }
    return map;
  }, [attendance]);

  const calendarData = useMemo(() => {
    const [yearStr, monthStr] = viewingMonth.split('-');
    const year = Number(yearStr) || new Date().getFullYear();
    const monthIndex = (Number(monthStr) || 1) - 1;
    const totalDays = new Date(year, monthIndex + 1, 0).getDate();
    const firstWeekday = new Date(year, monthIndex, 1).getDay();

    const cutoffDate =
      viewingMonth < currentMonth
        ? `${viewingMonth}-${pad2(totalDays)}`
        : viewingMonth === currentMonth
        ? effectiveToday
        : '';

    const days: Array<{
      day: number;
      dateStr: string;
      weekdayIndex: number;
      weekdayLabel: string;
      status: DayStatus;
      record?: StaffAttendance;
      isToday: boolean;
    }> = [];

    for (let d = 1; d <= totalDays; d += 1) {
      const dateStr = `${viewingMonth}-${pad2(d)}`;
      const weekdayIndex = new Date(year, monthIndex, d).getDay();
      const record = attendanceByDate.get(dateStr);
      let status: DayStatus = 'upcoming';
      if (record) {
        status = 'present';
      } else if (cutoffDate && dateStr <= cutoffDate) {
        status = 'leave';
      }
      days.push({
        day: d,
        dateStr,
        weekdayIndex,
        weekdayLabel: (language === 'mr' ? WEEKDAY_HEADERS_MR : WEEKDAY_HEADERS_EN)[
          weekdayIndex
        ],
        status,
        record,
        isToday: dateStr === effectiveToday,
      });
    }

    const presentCount = days.filter((d) => d.status === 'present').length;
    const leaveCount = days.filter((d) => d.status === 'leave').length;
    const elapsedCount = presentCount + leaveCount;
    const attendanceRate =
      elapsedCount > 0 ? Math.round((presentCount / elapsedCount) * 100) : 0;

    const monthTitle = new Date(year, monthIndex, 1).toLocaleDateString(
      language === 'mr' ? 'mr-IN' : 'en-IN',
      { month: 'long', year: 'numeric' }
    );

    return {
      firstWeekday,
      days,
      presentCount,
      leaveCount,
      elapsedCount,
      attendanceRate,
      monthTitle,
    };
  }, [attendanceByDate, currentMonth, effectiveToday, language, viewingMonth]);

  const todayRecord = attendanceByDate.get(effectiveToday);
  const selectedDayInfo =
    calendarData.days.find((d) => d.dateStr === selectedDate) ??
    calendarData.days.find((d) => d.isToday) ??
    calendarData.days[0];

  const filteredLogDays = useMemo(() => {
    return calendarData.days
      .filter((d) => d.status !== 'upcoming')
      .filter((d) => (logFilter === 'all' ? true : d.status === logFilter))
      .slice()
      .reverse();
  }, [calendarData.days, logFilter]);

  const weekdayHeaders =
    language === 'mr' ? WEEKDAY_HEADERS_MR : WEEKDAY_HEADERS_EN;

  return (
    <section
      aria-label={tr('Monthly Staff Attendance & Calendar', 'मासिक स्टाफ हजेरी व दिनदर्शिका')}
      className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-5"
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#F97316] shrink-0" />
            <h2 className="text-base font-bold text-[#0B1E3D] truncate">
              {tr('Monthly Attendance Calendar & Login Log', 'मासिक हजेरी दिनदर्शिका व लॉगिन नोंद')}
            </h2>
          </div>
          {(staffName || staffCode || department) && (
            <p className="mt-1 text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
              {staffName && <span className="font-semibold text-[#0B1E3D]">{staffName}</span>}
              {staffCode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#EA580C] font-semibold">{staffCode}</span>
                </>
              )}
              {department && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{department}</span>
                </>
              )}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {headerAction}
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 gap-1">
            <button
              type="button"
              onClick={() => updateMonth(shiftMonth(viewingMonth, -1))}
              aria-label={tr('Previous month', 'मागील महिना')}
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg hover:bg-white text-[#0B1E3D] cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="month"
              value={viewingMonth}
              onChange={(e) => updateMonth(e.target.value)}
              aria-label={tr('Select month', 'महिना निवडा')}
              className="bg-transparent px-2 py-1 text-xs font-bold text-[#0B1E3D] tabular-nums focus:outline-none cursor-pointer"
            />
            <button
              type="button"
              onClick={() => updateMonth(shiftMonth(viewingMonth, 1))}
              aria-label={tr('Next month', 'पुढील महिना')}
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg hover:bg-white text-[#0B1E3D] cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          {viewingMonth !== currentMonth && (
            <button
              type="button"
              onClick={() => {
                updateMonth(currentMonth);
                setSelectedDate(effectiveToday);
              }}
              className="min-h-[40px] rounded-xl bg-orange-50 border border-orange-200 text-[#EA580C] px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-orange-100"
            >
              {tr('Current Month', 'चालू महिना')}
            </button>
          )}
        </div>
      </div>

      {/* 4-Column Monthly Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-800">
            <span>{tr('Days Present', 'उपस्थित दिवस')}</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-900">
            {calendarData.presentCount}{' '}
            <span className="text-xs font-semibold text-emerald-700">
              {tr('days', 'दिवस')}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-700">{calendarData.monthTitle}</p>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-rose-800">
            <span>{tr('Leave / Absent Days', 'सुट्टी / गैरहजर दिवस')}</span>
            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-rose-900">
            {calendarData.leaveCount}{' '}
            <span className="text-xs font-semibold text-rose-700">
              {tr('days', 'दिवस')}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-rose-700">
            {tr('Out of', 'एकूण')} {calendarData.elapsedCount}{' '}
            {tr('elapsed days', 'दिवसांपैकी')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-600">
            <span>{tr('Attendance Rate', 'हजेरी प्रमाण')}</span>
            <Clock className="w-4 h-4 text-[#F97316] shrink-0" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-[#0B1E3D]">
            {calendarData.attendanceRate}%
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {calendarData.presentCount} / {calendarData.elapsedCount}{' '}
            {tr('days marked', 'दिवस नोंदवले')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-[#0B1E3D] text-white p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-orange-300">
            <span>{tr("Today's Login / Logout", 'आजचे लॉगिन / लॉगआउट')}</span>
            <LogIn className="w-4 h-4 text-[#F97316] shrink-0" />
          </div>
          {todayRecord ? (
            <>
              <p className="mt-1.5 text-sm font-bold text-white">
                {tr('In:', 'लॉगिन:')} {formatFullTime(todayRecord.check_in_at)}
              </p>
              <p className="mt-0.5 text-xs text-slate-300">
                {todayRecord.check_out_at
                  ? `${tr('Out:', 'लॉगआउट:')} ${formatFullTime(todayRecord.check_out_at)}`
                  : tr('Currently Logged In · Active', 'सध्या सक्रिय (लॉगिन)')}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1.5 text-sm font-bold text-rose-300">
                {tr('Not Logged In Today', 'आज लॉगिन नाही')}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-300">{effectiveToday}</p>
            </>
          )}
        </div>
      </div>

      {/* Side-by-Side Calendar + Daily Login/Logout Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Monthly Calendar */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <h3 className="font-bold text-[#0B1E3D]">{calendarData.monthTitle}</h3>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                {tr('Present', 'उपस्थित')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" />
                {tr('Leave / Absent', 'सुट्टी / गैरहजर')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm border-2 border-[#F97316] inline-block" />
                {tr('Today', 'आज')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-slate-500">
            {weekdayHeaders.map((dayName) => (
              <div key={dayName} className="py-1.5">
                {dayName}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5 tabular-nums">
            {Array.from({ length: calendarData.firstWeekday }).map((_, idx) => (
              <div
                key={`empty-${idx}`}
                className="min-h-[68px] rounded-xl bg-slate-50/40 border border-dashed border-slate-100"
              />
            ))}

            {calendarData.days.map((item) => {
              const isSelected = selectedDayInfo?.dateStr === item.dateStr;
              const isPresent = item.status === 'present';
              const isLeave = item.status === 'leave';

              const cellStyle = isPresent
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950 hover:bg-emerald-100/70'
                : isLeave
                ? 'bg-rose-50/75 border-rose-200 text-rose-900 hover:bg-rose-100/70'
                : 'bg-slate-50 border-slate-100 text-slate-400 hover:bg-slate-100/70';

              return (
                <button
                  key={item.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(item.dateStr)}
                  aria-label={`${item.dateStr} ${item.status}`}
                  className={`min-h-[68px] rounded-xl border p-1.5 text-left flex flex-col justify-between transition-all cursor-pointer ${cellStyle} ${
                    item.isToday ? 'border-[#F97316]' : ''
                  } ${isSelected ? 'ring-2 ring-[#0B1E3D] ring-offset-1' : ''}`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span className="text-xs font-extrabold">{item.day}</span>
                    {isPresent ? (
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                    ) : isLeave ? (
                      <XCircle className="w-3 h-3 text-rose-500 shrink-0" />
                    ) : null}
                  </div>

                  {isPresent && item.record ? (
                    <div className="text-[10px] leading-tight font-mono space-y-0.5">
                      <p className="text-emerald-800 font-semibold truncate">
                        In {formatCompactTime(item.record.check_in_at)}
                      </p>
                      <p className="text-slate-600 truncate">
                        {item.record.check_out_at
                          ? `Out ${formatCompactTime(item.record.check_out_at)}`
                          : tr('Active', 'सक्रिय')}
                      </p>
                    </div>
                  ) : isLeave ? (
                    <p className="text-[10px] font-bold text-rose-700 truncate">
                      {tr('Leave', 'सुट्टी')}
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-400 truncate">
                      {item.isToday ? tr('Today', 'आज') : '—'}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Selected Day Details + Scrollable Monthly Login/Logout Log */}
        <div className="lg:col-span-5 space-y-4">
          {selectedDayInfo && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-slate-500">
                    {tr('Selected Day Timing', 'निवडलेल्या दिवसाची वेळ')}
                  </p>
                  <h3 className="text-sm font-bold text-[#0B1E3D] tabular-nums">
                    {new Date(`${selectedDayInfo.dateStr}T00:00:00`).toLocaleDateString(
                      language === 'mr' ? 'mr-IN' : 'en-IN',
                      { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }
                    )}
                  </h3>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${
                    selectedDayInfo.status === 'present'
                      ? 'bg-emerald-100 text-emerald-800'
                      : selectedDayInfo.status === 'leave'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {selectedDayInfo.status === 'present' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{tr('Present', 'उपस्थित')}</span>
                    </>
                  ) : selectedDayInfo.status === 'leave' ? (
                    <>
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{tr('Absent / Leave', 'गैरहजर / सुट्टी')}</span>
                    </>
                  ) : (
                    <span>{tr('Upcoming', 'आगामी')}</span>
                  )}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 tabular-nums text-xs">
                <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                  <p className="text-[11px] text-slate-500 flex items-center gap-1">
                    <LogIn className="w-3 h-3 text-emerald-600" />
                    <span>{tr('Login', 'लॉगिन')}</span>
                  </p>
                  <p className="mt-1 font-bold text-[#0B1E3D]">
                    {selectedDayInfo.record
                      ? formatFullTime(selectedDayInfo.record.check_in_at)
                      : '--:--'}
                  </p>
                </div>

                <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                  <p className="text-[11px] text-slate-500 flex items-center gap-1">
                    <LogOut className="w-3 h-3 text-[#F97316]" />
                    <span>{tr('Logout', 'लॉगआउट')}</span>
                  </p>
                  <p className="mt-1 font-bold text-[#0B1E3D]">
                    {selectedDayInfo.record
                      ? selectedDayInfo.record.check_out_at
                        ? formatFullTime(selectedDayInfo.record.check_out_at)
                        : selectedDayInfo.isToday
                        ? tr('Active', 'सक्रिय')
                        : tr('Not Logged Out', 'नोंद नाही')
                      : '--:--'}
                  </p>
                </div>

                <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                  <p className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-500" />
                    <span>{tr('Hours', 'कालावधी')}</span>
                  </p>
                  <p className="mt-1 font-bold text-[#0B1E3D]">
                    {selectedDayInfo.record
                      ? computeDurationLabel(
                          selectedDayInfo.record.check_in_at,
                          selectedDayInfo.record.check_out_at
                        )
                      : '--'}
                  </p>
                </div>
              </div>

              {selectedDayInfo.record?.notes && (
                <p className="text-[11px] text-slate-600">
                  {tr('Note:', 'नोंद:')} {selectedDayInfo.record.notes}
                </p>
              )}
            </div>
          )}

          {/* Monthly Daily Log Register */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#0B1E3D]">
                {tr('Daily Login & Logout Log', 'दैनिक लॉगिन व लॉगआउट नोंदी')}
              </p>
              <div className="inline-flex items-center rounded-lg bg-slate-200/70 p-0.5 gap-0.5 text-[11px]">
                {(
                  [
                    { id: 'all', label: tr('All', 'सर्व') },
                    { id: 'present', label: `${tr('Present', 'उपस्थित')} (${calendarData.presentCount})` },
                    { id: 'leave', label: `${tr('Leave', 'सुट्टी')} (${calendarData.leaveCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLogFilter(tab.id)}
                    className={`rounded-md px-2 py-1 font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      logFilter === tab.id
                        ? 'bg-white text-[#0B1E3D] shadow-xs'
                        : 'text-slate-600 hover:text-[#0B1E3D]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[300px] overflow-y-auto tabular-nums">
              {filteredLogDays.length === 0 ? (
                <p className="p-4 text-xs text-slate-500 text-center">
                  {tr(
                    'No attendance entries found for this filter in this month.',
                    'या महिन्यात निवडलेल्या फिल्टरसाठी नोंदी नाहीत.'
                  )}
                </p>
              ) : (
                filteredLogDays.map((item) => {
                  const activeRow = selectedDayInfo?.dateStr === item.dateStr;
                  return (
                    <button
                      key={item.dateStr}
                      type="button"
                      onClick={() => setSelectedDate(item.dateStr)}
                      className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left text-xs transition-colors cursor-pointer ${
                        activeRow ? 'bg-orange-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0B1E3D]">
                          <span className="font-mono">{item.dateStr}</span>{' '}
                          <span className="text-slate-500 font-normal">
                            · {item.weekdayLabel}
                          </span>
                        </p>
                        <p
                          className={`text-[11px] font-semibold mt-0.5 ${
                            item.status === 'present' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {item.status === 'present'
                            ? tr('Present', 'उपस्थित')
                            : tr('Leave / Absent', 'सुट्टी / गैरहजर')}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        {item.record ? (
                          <>
                            <p className="font-semibold text-[#0B1E3D]">
                              {tr('In:', 'येणे:')} {formatFullTime(item.record.check_in_at)}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {item.record.check_out_at
                                ? `${tr('Out:', 'जाणे:')} ${formatFullTime(item.record.check_out_at)}`
                                : item.isToday
                                ? tr('Active session', 'सक्रिय सत्र')
                                : tr('No logout time', 'लॉगआउट नोंद नाही')}
                            </p>
                          </>
                        ) : (
                          <span className="text-[11px] font-semibold text-rose-600">
                            {tr('No Login', 'लॉगिन नाही')}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
