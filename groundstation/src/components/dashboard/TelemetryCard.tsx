import React from 'react';

interface TelemetryCardProps {
  label: string;
  value: string | number;
  unit?: string;
  subtext?: string;
  tone?: 'default' | 'good' | 'warn' | 'danger' | 'accent';
}

export const TelemetryCard: React.FC<TelemetryCardProps> = ({
  label,
  value,
  unit,
  subtext,
  tone = 'default',
}) => {
  const toneStyles: Record<string, string> = {
    default: 'border-[var(--gs-border)] bg-[var(--gs-surface)]',
    good: 'border-emerald-600/60 bg-[var(--gs-good-bg)]/40',
    warn: 'border-amber-600/60 bg-[var(--gs-warn-bg)]/45',
    danger: 'border-red-600/70 bg-[var(--gs-danger-bg)]/45',
    accent: 'border-blue-600/60 bg-[var(--gs-accent-bg)]/35',
  };

  const valueTone: Record<string, string> = {
    default: 'text-[var(--gs-ink)]',
    good: 'text-[var(--gs-good)]',
    warn: 'text-[var(--gs-warn)]',
    danger: 'text-[var(--gs-danger)]',
    accent: 'text-[var(--gs-accent)]',
  };

  const valStr = String(value);
  const isLongText = valStr.length > 9;

  return (
    <div className={`rounded-[10px] border-[1.5px] px-3.5 py-2.5 flex flex-col justify-between min-w-0 ${toneStyles[tone]}`}>
      <div className="text-[12px] font-extrabold uppercase tracking-wider text-[var(--gs-ink-subtle)] truncate">
        {label}
      </div>
      <div className="mt-1 flex items-baseline gap-1.5 min-w-0">
        <span
          title={valStr}
          className={`font-mono-num font-extrabold leading-tight truncate ${
            isLongText ? 'text-[16px]' : 'text-[21px]'
          } ${valueTone[tone]}`}
        >
          {value}
        </span>
        {unit && (
          <span className="text-[14px] font-bold text-[var(--gs-ink-muted)] shrink-0">
            {unit}
          </span>
        )}
      </div>
      {subtext && (
        <div className="mt-0.5 text-[12px] font-semibold text-[var(--gs-ink-muted)] truncate">
          {subtext}
        </div>
      )}
    </div>
  );
};
