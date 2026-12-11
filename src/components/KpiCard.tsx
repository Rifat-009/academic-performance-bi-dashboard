import React from 'react';

export type KpiTone = 'navy' | 'blue' | 'teal' | 'warning' | 'danger' | 'neutral';

interface KpiCardProps {
  label: string;
  value: string;
  sublabel?: string;
  statusText?: string;
  tone?: KpiTone;
  onClick?: () => void;
  active?: boolean;
}

const VALUE_TONE_CLASSES: Record<KpiTone, string> = {
  navy: 'text-[#142B4A]',
  blue: 'text-[#2563EB]',
  teal: 'text-[#0F766E]',
  warning: 'text-[#B45309]',
  danger: 'text-[#DC2626]',
  neutral: 'text-[#1F2937]',
};

const STATUS_TONE_CLASSES: Record<KpiTone, string> = {
  navy: 'text-[#142B4A]',
  blue: 'text-[#2563EB]',
  teal: 'text-[#0F766E]',
  warning: 'text-[#B45309]',
  danger: 'text-[#DC2626]',
  neutral: 'text-[#64748B]',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  sublabel,
  statusText,
  tone = 'navy',
  onClick,
  active = false,
}) => {
  const interactive = Boolean(onClick);
  const Tag = interactive ? 'button' : 'div';

  return (
    <Tag
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-left bg-white rounded-lg border p-4 transition-colors duration-150 ${
        active
          ? 'border-[#2563EB] bg-[#F8FBFF]'
          : 'border-slate-200/90 hover:border-slate-300'
      } ${interactive ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB]' : ''}`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-[#64748B] truncate">{label}</span>
        {statusText && (
          <span className={`text-xs font-medium whitespace-nowrap shrink-0 ${STATUS_TONE_CLASSES[tone]}`}>
            {statusText}
          </span>
        )}
      </div>
      <div
        className={`mt-2 text-2xl font-semibold tracking-tight font-mono tabular-nums ${VALUE_TONE_CLASSES[tone]}`}
      >
        {value}
      </div>
      {sublabel && (
        <div className="mt-1.5 text-xs text-[#64748B] truncate tabular-nums">{sublabel}</div>
      )}
    </Tag>
  );
};
