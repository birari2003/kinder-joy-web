import { QRCodeSVG } from 'qrcode.react';
import { Printer } from 'lucide-react';
import type { QRCodeRecord } from '../../types/domain';
import { StatusBadge } from './StatusBadge';

interface QRCodeCardProps {
  qr: QRCodeRecord;
  onReprint?: (qrId: string) => void;
  size?: number;
}

export function QRCodeCard({ qr, onReprint, size = 124 }: QRCodeCardProps) {
  return (
    <div className="rounded-xl border border-[#EDE5E0] bg-[#FFFBF8] p-4 flex flex-col sm:flex-row items-center gap-4">
      <div className="p-2.5 bg-white rounded-xl border border-[#E9E1DD] shadow-sm shrink-0">
        {/* Encodes ONLY the opaque token — never sensitive production payload */}
        <QRCodeSVG
          value={qr.opaqueToken}
          size={size}
          fgColor="#202124"
          bgColor="#FFFFFF"
          level="M"
        />
      </div>
      <div className="min-w-0 flex-1 space-y-1.5 text-center sm:text-left">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
          <span className="text-[14px] font-bold text-[#202124] tabular-nums">{qr.qrId}</span>
          <StatusBadge status={qr.printStatus} compact />
        </div>
        <p className="text-[12px] text-[#6B7280]">
          Batch: <span className="font-semibold text-[#202124]">{qr.batchCode}</span>
        </p>
        <p className="text-[11px] text-[#6B7280] font-mono break-all">
          Token: {qr.opaqueToken}
        </p>
        <p className="text-[11px] text-[#6B7280] tabular-nums">
          {qr.scanLogs.length} scans · {qr.reprintHistory.length} reprints
        </p>
        {onReprint && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => onReprint(qr.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#8F1025]/25 bg-white text-[12px] font-medium text-[#8F1025] hover:bg-[#FDF0F2] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Reprint Label</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
