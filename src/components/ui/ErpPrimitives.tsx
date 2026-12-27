import React, { useEffect, useRef, useState } from 'react';
import { LayoutGrid, List, MoreVertical } from 'lucide-react';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[22px] sm:text-[24px] font-semibold text-[#202124] tracking-tight leading-tight">
          {title}
        </h2>
        <p className="text-[13px] text-[#6B7280] mt-0.5">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function ViewToggle({
  mode,
  onChange,
}: {
  mode: 'table' | 'cards';
  onChange: (mode: 'table' | 'cards') => void;
}) {
  return (
    <div className="inline-flex items-center rounded-[9px] border border-[#E6DCD7] bg-[#FFFDFB] p-0.5 shrink-0">
      <button
        type="button"
        onClick={() => onChange('table')}
        title="Table view"
        className={`inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
          mode === 'table'
            ? 'bg-[#8F1025] text-white shadow-sm'
            : 'text-[#6B7280] hover:text-[#202124]'
        }`}
      >
        <List className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">List</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('cards')}
        title="Card view"
        className={`inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
          mode === 'cards'
            ? 'bg-[#8F1025] text-white shadow-sm'
            : 'text-[#6B7280] hover:text-[#202124]'
        }`}
      >
        <LayoutGrid className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Cards</span>
      </button>
    </div>
  );
}

export interface RowActionItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export function RowActionMenu({ items }: { items: RowActionItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const visible = items.filter((i) => !i.disabled);
  if (visible.length === 0) return null;

  return (
    <div className="relative inline-block" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#6B7280] hover:bg-[#FFF1E7] hover:text-[#650B1B] cursor-pointer"
        aria-label="More actions"
      >
        <MoreVertical className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 mt-1 w-44 rounded-xl bg-white border border-[#E9E1DD] shadow-lg py-1 z-40 animate-fade-up">
          {visible.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
              className={`w-full text-left px-3 py-2 text-[12.5px] font-medium transition-colors cursor-pointer ${
                item.danger
                  ? 'text-[#D92D3F] hover:bg-[#FFF0F0]'
                  : 'text-[#374151] hover:bg-[#FFF8F3] hover:text-[#650B1B]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProgressBar({ value, color = '#8F1025' }: { value: number; color?: string }) {
  const safe = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="flex items-center gap-2 min-w-[96px]">
      <div className="flex-1 h-2 rounded-full bg-[#EFE7E2] overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${safe}%`, backgroundColor: color }}
        />
      </div>
      <span className="text-[11.5px] font-semibold text-[#374151] tabular-nums w-9 text-right">
        {safe}%
      </span>
    </div>
  );
}
