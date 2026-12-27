import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  PauseCircle,
  RefreshCcw,
  XCircle,
} from 'lucide-react';

interface StatusBadgeProps {
  status: string;
  compact?: boolean;
}

type Variant = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'maroon' | 'purple';

function resolveVariant(status: string): Variant {
  const s = status.toLowerCase();
  if (['approved', 'completed', 'passed', 'closed', 'received', 'customer accepted', 'active', 'stored', 'optimal', 'resolved'].includes(s)) {
    return 'success';
  }
  if (['planning', 'submitted', 'ordered', 'under review', 'partially received', 'partially dispatched', 'ready for dispatch', 'dispatched'].includes(s)) {
    return 'info';
  }
  if (['in progress', 'in production', 'pending', 'pending approval', 'pending resolution', 'under investigation', 'requisition', 'conditional pass', 'maintenance', 'awaiting reinspect', 'low stock', 'high', 'medium'].includes(s)) {
    return 'warning';
  }
  if (['rejected', 'customer rejected', 'cancelled', 'quality hold', 'on hold', 'critical', 'urgent', 'escalated', 'open', 'failed'].includes(s)) {
    return 'danger';
  }
  if (['rework required', 'rework ordered', 'under rework', 'reprinted'].includes(s)) {
    return 'maroon';
  }
  if (['root cause identified'].includes(s)) {
    return 'purple';
  }
  return 'neutral';
}

const STYLES: Record<Variant, string> = {
  success: 'bg-[#EAF7EF] text-[#16834A] border-[#CBEAD6]',
  warning: 'bg-[#FFF5E5] text-[#B45309] border-[#F8DFB4]',
  danger: 'bg-[#FFF0F0] text-[#D92D3F] border-[#F6CDD2]',
  info: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#CFE0FC]',
  maroon: 'bg-[#FDF0F2] text-[#8F1025] border-[#F0CCD2]',
  purple: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
  neutral: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]',
};

function renderIcon(variant: Variant) {
  const cls = 'w-3 h-3 shrink-0';
  switch (variant) {
    case 'success':
      return <CheckCircle2 className={cls} />;
    case 'warning':
      return <Clock className={cls} />;
    case 'danger':
      return <XCircle className={cls} />;
    case 'info':
      return <Info className={cls} />;
    case 'maroon':
      return <RefreshCcw className={cls} />;
    case 'purple':
      return <AlertTriangle className={cls} />;
    default:
      return <PauseCircle className={cls} />;
  }
}

export function StatusBadge({ status, compact = false }: StatusBadgeProps) {
  const variant = resolveVariant(status);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-medium whitespace-nowrap shrink-0 ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-[11.5px]'
      } ${STYLES[variant]}`}
    >
      {renderIcon(variant)}
      <span>{status}</span>
    </span>
  );
}
