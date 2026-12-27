import React from 'react';
import { Search } from 'lucide-react';

export function PrimaryButton({
  children,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-[9px] bg-[#8F1025] hover:bg-[#650B1B] active:bg-[#4F0814] text-white text-[13px] font-medium px-4 py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-[9px] border border-[#DFD2CC] bg-white hover:bg-[#FFF6F0] text-[#650B1B] text-[13px] font-medium px-3.5 py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      {children}
    </button>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder = 'Search...',
  className = '',
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-[8px] border border-[#E6DCD7] bg-[#FFFDFB] pl-9 pr-3 py-2 text-[12.5px] text-[#202124] placeholder:text-[#9CA3AF] focus:border-[#8F1025] focus:bg-white transition-colors"
      />
    </div>
  );
}

export function FormField({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[12px] font-medium text-[#374151]">
        {label}
        {required && <span className="text-[#D92D3F] ml-0.5">*</span>}
      </span>
      {children}
      {error && <span className="block text-[11px] text-[#D92D3F]">{error}</span>}
    </label>
  );
}

export const inputCls =
  'w-full rounded-[8px] border border-[#E2D6D0] bg-white px-3 py-2 text-[13px] text-[#202124] placeholder:text-[#9CA3AF] focus:border-[#8F1025] transition-colors';

export function SubTabBar<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { key: T; label: string; count?: number }[];
  active: T;
  onChange: (key: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-[11px] bg-[#F5ECE6] border border-[#EAE0DA] w-fit max-w-full overflow-x-auto">
      {tabs.map((tab) => {
        const isActive = active === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => onChange(tab.key)}
            className={`px-3.5 py-1.5 rounded-[8px] text-[12.5px] font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
              isActive
                ? 'bg-[#8F1025] text-white shadow-sm'
                : 'text-[#4B5563] hover:text-[#650B1B] hover:bg-white/60'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded-full leading-none ${
                  isActive ? 'bg-white/20 text-white' : 'bg-[#E9DED8] text-[#4B5563]'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
