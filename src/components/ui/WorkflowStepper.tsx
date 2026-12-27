import {
  ArrowRight,
  Cog,
  Factory,
  Printer,
  ShieldCheck,
  Truck,
  Wrench,
} from 'lucide-react';
import type { ProductType, StageName, StageRunStatus } from '../../types/domain';

interface StepItem {
  label: string;
  key: StageName | 'QC & Dispatch';
  status?: StageRunStatus | 'Completed' | 'Pending';
  percent?: number;
}

interface WorkflowStepperProps {
  productType: ProductType;
  includeQcDispatch?: boolean;
  stageStatuses?: Partial<Record<StageName, StageRunStatus>>;
  stagePercents?: Partial<Record<StageName, number>>;
  compact?: boolean;
  onStageClick?: (stage: StageName) => void;
}

function getStageMeta(key: StageName | 'QC & Dispatch') {
  switch (key) {
    case 'Molding':
      return { icon: Factory, bg: 'bg-[#8F1025]', ring: 'ring-[#F2D7DC]' };
    case 'Pre-Assembly':
      return { icon: Wrench, bg: 'bg-[#1D4ED8]', ring: 'ring-[#CFE0FC]' };
    case 'Welding':
      return { icon: ShieldCheck, bg: 'bg-[#16834A]', ring: 'ring-[#CEEBD8]' };
    case 'Printing':
      return { icon: Printer, bg: 'bg-[#6D28D9]', ring: 'ring-[#DDD6FE]' };
    default:
      return { icon: Truck, bg: 'bg-[#1E3A5F]', ring: 'ring-[#CBD5E1]' };
  }
}

export function WorkflowStepper({
  productType,
  includeQcDispatch = false,
  stageStatuses,
  stagePercents,
  compact = false,
  onStageClick,
}: WorkflowStepperProps) {
  const steps: StepItem[] =
    productType === 'assembly'
      ? [
          { label: 'Molding', key: 'Molding' },
          { label: 'Assembly', key: 'Pre-Assembly' },
          { label: 'Welding', key: 'Welding' },
          { label: 'Printing', key: 'Printing' },
        ]
      : [
          { label: 'Molding', key: 'Molding' },
          { label: 'Printing', key: 'Printing' },
        ];

  if (includeQcDispatch) {
    steps.push({ label: 'QC & Dispatch', key: 'QC & Dispatch' });
  }

  return (
    <div className="w-full overflow-x-auto py-1">
      <div className="flex items-center justify-between min-w-max gap-1">
        {steps.map((step, idx) => {
          const meta = getStageMeta(step.key);
          const Icon = step.key === 'Printing' && compact ? Cog : meta.icon;
          const status = step.key !== 'QC & Dispatch' ? stageStatuses?.[step.key] : undefined;
          const percent = step.key !== 'QC & Dispatch' ? stagePercents?.[step.key] : undefined;
          const isRework = status === 'Rework Required';
          const isDone = status === 'Completed';
          const clickable = onStageClick && step.key !== 'QC & Dispatch';

          return (
            <div key={step.key} className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!clickable}
                onClick={clickable ? () => onStageClick(step.key as StageName) : undefined}
                className={`flex flex-col items-center text-center group ${
                  clickable ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                <div
                  className={`${compact ? 'w-10 h-10' : 'w-14 h-14'} rounded-full ${
                    isRework ? 'bg-[#D92D3F]' : meta.bg
                  } text-white flex items-center justify-center shadow-sm ring-4 ${
                    isRework ? 'ring-[#FEE2E2]' : isDone ? 'ring-[#DCFCE7]' : 'ring-transparent'
                  } transition-transform ${clickable ? 'group-hover:scale-105' : ''}`}
                >
                  <Icon className={compact ? 'w-4 h-4' : 'w-6 h-6'} />
                </div>
                <span className={`${compact ? 'text-[11px]' : 'text-[12px]'} font-semibold text-[#202124] mt-2 whitespace-nowrap`}>
                  {step.label}
                </span>
                {percent !== undefined && (
                  <span className="text-[13px] font-bold text-[#16834A] tabular-nums mt-0.5">
                    {percent}%
                  </span>
                )}
                {status && percent === undefined && (
                  <span
                    className={`text-[10.5px] font-medium mt-0.5 whitespace-nowrap ${
                      isRework
                        ? 'text-[#D92D3F]'
                        : isDone
                        ? 'text-[#16834A]'
                        : status === 'In Progress'
                        ? 'text-[#D97706]'
                        : 'text-[#6B7280]'
                    }`}
                  >
                    {status}
                  </span>
                )}
              </button>
              {idx < steps.length - 1 && (
                <ArrowRight className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#9CA3AF] shrink-0 mx-0.5 -mt-5`} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
