import React from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

export type SummaryTone = 'maroon' | 'blue' | 'green' | 'purple' | 'orange' | 'red';

interface SummaryCardProps {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  tone?: SummaryTone;
  trendText?: string;
  trendPositive?: boolean;
  subtitle?: string;
  onClick?: () => void;
}

const TONE_STYLES: Record<SummaryTone, { bg: string; border: string; iconBg: string }> = {
  maroon: {
    bg: 'bg-gradient-to-br from-[#FFF5F6] to-[#FCECEF]',
    border: 'border-[#F2D7DC]',
    iconBg: 'bg-[#8F1025] text-white',
  },
  blue: {
    bg: 'bg-gradient-to-br from-[#F4F8FF] to-[#EBF2FF]',
    border: 'border-[#D7E4FC]',
    iconBg: 'bg-[#1D4ED8] text-white',
  },
  green: {
    bg: 'bg-gradient-to-br from-[#F3FAF5] to-[#E8F6ED]',
    border: 'border-[#CEEBD8]',
    iconBg: 'bg-[#16834A] text-white',
  },
  purple: {
    bg: 'bg-gradient-to-br from-[#F8F5FF] to-[#F0EBFE]',
    border: 'border-[#E0D6FA]',
    iconBg: 'bg-[#6D28D9] text-white',
  },
  orange: {
    bg: 'bg-gradient-to-br from-[#FFF8F1] to-[#FFF0DF]',
    border: 'border-[#F8DFC2]',
    iconBg: 'bg-[#EA580C] text-white',
  },
  red: {
    bg: 'bg-gradient-to-br from-[#FFF5F5] to-[#FEECEC]',
    border: 'border-[#F6D2D6]',
    iconBg: 'bg-[#D92D3F] text-white',
  },
};

export function SummaryCard({
  label,
  value,
  icon,
  tone = 'maroon',
  trendText,
  trendPositive = true,
  subtitle,
  onClick,
}: SummaryCardProps) {
  const s = TONE_STYLES[tone];
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-left rounded-[14px] border ${s.border} ${s.bg} px-4 py-3.5 shadow-[0_2px_8px_-3px_rgba(79,8,20,0.06)] flex items-center gap-3.5 transition-all duration-150 ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md' : ''
      }`}
    >
      <div className={`w-12 h-12 rounded-full ${s.iconBg} flex items-center justify-center shrink-0 shadow-sm`}>
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[22px] leading-tight font-bold text-[#202124] tabular-nums truncate">
          {typeof value === 'number' ? value.toLocaleString() : value}
        </div>
        <div className="text-[12px] font-medium text-[#374151] leading-snug truncate mt-0.5">
          {label}
        </div>
        {trendText && (
          <div
            className={`inline-flex items-center gap-0.5 text-[11px] font-medium mt-0.5 ${
              trendPositive ? 'text-[#16834A]' : 'text-[#D92D3F]'
            }`}
          >
            {trendPositive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
            <span>{trendText}</span>
          </div>
        )}
        {!trendText && subtitle && (
          <div className="text-[11px] text-[#6B7280] mt-0.5 truncate">{subtitle}</div>
        )}
      </div>
    </Wrapper>
  );
}
