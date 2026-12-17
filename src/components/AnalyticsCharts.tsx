import React from 'react';

export interface ChartSegment {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  title: string;
  subtitle?: string;
  segments: ChartSegment[];
  centerLabel: string;
  centerValue: string;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  title,
  subtitle,
  segments,
  centerLabel,
  centerValue,
}) => {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;

  return (
    <div className="rounded-2xl bg-white p-5 border border-slate-200/90 space-y-4">
      <div>
        <h3 className="text-sm font-bold text-[#0B1E3D]">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-5">
        <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 144 144" className="w-full h-full -rotate-90" role="img" aria-label={title}>
            <circle
              cx="72"
              cy="72"
              r={radius}
              fill="none"
              stroke="#F1F5F9"
              strokeWidth="18"
            />
            {total > 0 &&
              segments.map((seg) => {
                const val = Math.max(0, seg.value);
                if (val === 0) return null;
                const segLength = (val / total) * circumference;
                const dashOffset = -cumulativeOffset;
                cumulativeOffset += segLength;
                return (
                  <circle
                    key={seg.label}
                    cx="72"
                    cy="72"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="18"
                    strokeDasharray={`${segLength} ${circumference - segLength}`}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="butt"
                  />
                );
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {centerLabel}
            </span>
            <span className="text-lg font-extrabold text-[#0B1E3D] tabular-nums leading-tight">
              {centerValue}
            </span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-2">
          {segments.map((seg) => {
            const pct = total > 0 ? Math.round((Math.max(0, seg.value) / total) * 100) : 0;
            return (
              <div key={seg.label} className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="text-slate-700 font-medium truncate">{seg.label}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                  <span className="font-bold text-[#0B1E3D]">{seg.value.toLocaleString('en-IN')}</span>
                  <span className="text-[11px] text-slate-400 w-9 text-right">{pct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
  formattedValue?: string;
}

interface BarChartProps {
  title: string;
  subtitle?: string;
  data: BarDatum[];
  valuePrefix?: string;
  height?: number;
}

export const BarChart: React.FC<BarChartProps> = ({
  title,
  subtitle,
  data,
  valuePrefix = '',
  height = 176,
}) => {
  const maxVal = Math.max(1, ...data.map((d) => Math.max(0, d.value)));

  return (
    <div className="rounded-2xl bg-white p-5 border border-slate-200/90 space-y-4">
      <div>
        <h3 className="text-sm font-bold text-[#0B1E3D]">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>

      <div className="w-full">
        <div
          className="relative flex items-end justify-between gap-2.5 sm:gap-4 pt-6 border-b border-slate-200"
          style={{ height }}
        >
          {/* Subtle horizontal reference lines */}
          <div className="pointer-events-none absolute inset-x-0 top-6 bottom-0 flex flex-col justify-between">
            <div className="border-t border-dashed border-slate-100 w-full" />
            <div className="border-t border-dashed border-slate-100 w-full" />
            <div className="border-t border-dashed border-slate-100 w-full" />
          </div>

          {data.map((item) => {
            const safeVal = Math.max(0, item.value);
            const pct = Math.max(4, Math.round((safeVal / maxVal) * 100));
            const labelVal =
              item.formattedValue ?? `${valuePrefix}${safeVal.toLocaleString('en-IN')}`;
            return (
              <div
                key={item.label}
                className="relative z-10 flex-1 h-full flex flex-col items-center justify-end group"
              >
                <span className="text-[11px] font-bold text-[#0B1E3D] tabular-nums mb-1.5 whitespace-nowrap">
                  {labelVal}
                </span>
                <div
                  className="w-full max-w-[46px] rounded-t-lg transition-all duration-300"
                  style={{
                    height: `${pct}%`,
                    backgroundColor: item.color ?? '#F97316',
                  }}
                  title={`${item.label}: ${labelVal}`}
                />
              </div>
            );
          })}
        </div>

        <div className="flex items-start justify-between gap-2.5 sm:gap-4 pt-2">
          {data.map((item) => (
            <div key={item.label} className="flex-1 text-center">
              <span className="text-[11px] font-semibold text-slate-600 leading-tight block truncate">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
