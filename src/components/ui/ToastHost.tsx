import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function ToastHost() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none no-print">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#16834A] shrink-0 mt-0.5" />
          ) : t.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-[#D92D3F] shrink-0 mt-0.5" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
          );

        const border =
          t.type === 'success'
            ? 'border-[#CBEAD6]'
            : t.type === 'error'
            ? 'border-[#F6CDD2]'
            : t.type === 'warning'
            ? 'border-[#F8DFB4]'
            : 'border-[#CFE0FC]';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border ${border} bg-white px-4 py-3 shadow-lg animate-fade-up`}
          >
            {icon}
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-[#202124]">{t.title}</p>
              {t.description && (
                <p className="text-[11.5px] text-[#6B7280] mt-0.5">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-[#9CA3AF] hover:text-[#202124] cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
