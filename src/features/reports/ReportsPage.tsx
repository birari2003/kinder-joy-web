import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Printer,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { PrimaryButton, SearchField, SecondaryButton } from '../../components/ui/FormControls';
import { PageHeader } from '../../components/ui/ErpPrimitives';

const REPORT_TYPES = [
  { key: 'production', label: 'Production Report', desc: 'Batch planned vs accepted output and status.' },
  { key: 'purchase-orders', label: 'Purchase Order Report', desc: 'Customer PO quantities, planned demand, and delivery.' },
  { key: 'raw-materials', label: 'Raw Material Report', desc: 'Current stock, reserved levels, and low-stock flags.' },
  { key: 'traceability', label: 'Batch Traceability Report', desc: 'QR identifiers, raw material lots, and scan counts.' },
  { key: 'stage-performance', label: 'Stage Performance Report', desc: 'Yield %, input, accepted, and rejected per stage.' },
  { key: 'quality', label: 'Quality Report', desc: 'In-Process and Final QC inspection outcomes.' },
  { key: 'defects', label: 'Defect Report', desc: 'NCR breakdown by defect category and originating stage.' },
  { key: 'rework', label: 'Rework Report', desc: 'Targeted rework cycles, routed stages, and status.' },
  { key: 'dispatch', label: 'Dispatch Report', desc: 'Authorized shipments, vehicles, and closure status.' },
  { key: 'customer-acceptance', label: 'Customer Acceptance Report', desc: 'Ferrero customer QC inspection and rejection log.' },
];

export function ReportsPage() {
  const { pushToast, refreshTick } = useApp();
  const [activeType, setActiveType] = useState('production');
  const [rows, setRows] = useState<Record<string, string | number>[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ type: string; rows: Record<string, string | number>[]; generatedAt: string }>(
      `/reports/${activeType}`
    )
      .then((res) => {
        if (active) {
          setRows(res.data.rows);
          setGeneratedAt(res.data.generatedAt);
        }
      })
      .catch((err) => {
        if (active) pushToast({ title: 'Report error', description: err instanceof Error ? err.message : undefined, type: 'error' });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeType, refreshTick, pushToast]);

  const filteredRows = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return rows;
    return rows.filter((r) =>
      Object.values(r).some((v) => String(v).toLowerCase().includes(q))
    );
  }, [rows, search]);

  const headers = filteredRows.length > 0 ? Object.keys(filteredRows[0]) : rows.length > 0 ? Object.keys(rows[0]) : [];
  const activeMeta = REPORT_TYPES.find((r) => r.key === activeType);

  const exportExcel = () => {
    if (filteredRows.length === 0) {
      pushToast({ title: 'No rows to export', type: 'warning' });
      return;
    }
    const ws = XLSX.utils.json_to_sheet(filteredRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, activeType.slice(0, 30));
    XLSX.writeFile(wb, `kinder-joy-${activeType}-report.xlsx`);
    pushToast({ title: 'Excel report downloaded', description: `kinder-joy-${activeType}-report.xlsx`, type: 'success' });
  };

  const chartData = useMemo(() => {
    if (activeType === 'stage-performance') {
      return rows.map((r) => ({ name: String(r.Stage), value: Number(r.YieldPct) }));
    }
    if (activeType === 'production') {
      return rows.map((r) => ({ name: String(r.Batch), value: Number(r.AcceptedQty) }));
    }
    if (activeType === 'raw-materials') {
      return rows.map((r) => ({ name: String(r.Code), value: Number(r.CurrentStock) }));
    }
    return [];
  }, [activeType, rows]);

  return (
    <div className="space-y-4">
      <div className="no-print">
        <PageHeader
          title="Reports"
          description="Real-time operational, quality, traceability, and rework reports exportable to Excel and PDF."
          actions={
            <>
              <SecondaryButton onClick={() => window.print()}>
                <Printer className="w-4 h-4" /> Export PDF / Print
              </SecondaryButton>
              <PrimaryButton onClick={exportExcel}>
                <FileSpreadsheet className="w-4 h-4" /> Export Excel
              </PrimaryButton>
            </>
          }
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Report Selector List */}
        <div className="lg:col-span-3 erp-card p-3 space-y-1 no-print">
          <div className="px-2.5 py-1.5 text-[11.5px] font-semibold text-[#6B7280]">
            Available Reports (10)
          </div>
          {REPORT_TYPES.map((rep) => {
            const active = rep.key === activeType;
            return (
              <button
                key={rep.key}
                type="button"
                onClick={() => {
                  setActiveType(rep.key);
                  setSearch('');
                }}
                className={`w-full text-left rounded-lg px-3 py-2 text-[12.5px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#8F1025] text-white font-medium'
                    : 'text-[#374151] hover:bg-[#FFF5EE]'
                }`}
              >
                {rep.label}
              </button>
            );
          })}
        </div>

        {/* Active Report Viewer */}
        <div className="lg:col-span-9 space-y-4">
          <div className="erp-card p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-[#8F1025]" />
                  <h3 className="text-[17px] font-semibold text-[#202124]">{activeMeta?.label}</h3>
                </div>
                <p className="text-[12px] text-[#6B7280] mt-0.5">
                  {activeMeta?.desc}
                  {generatedAt ? ` · Generated ${new Date(generatedAt).toLocaleString()}` : ''}
                </p>
              </div>
              <SearchField
                value={search}
                onChange={setSearch}
                placeholder="Filter rows..."
                className="w-56 no-print"
              />
            </div>

            {chartData.length > 0 && (
              <div className="h-[200px] w-full pt-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE6E0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11.5, fill: '#6B7280' }} axisLine={{ stroke: '#E9E1DD' }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11.5, fill: '#6B7280' }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#8F1025" radius={[5, 5, 0, 0]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-10 rounded-lg bg-[#F5EFEA] animate-pulse" />
                ))}
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-[#6B7280] border border-dashed border-[#E2D5CE] rounded-xl">
                No records match this filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#EDE5E0] bg-[#FCF7F3]">
                      {headers.map((h) => (
                        <th key={h} className="py-2.5 px-3 text-[12px] font-semibold text-[#374151] whitespace-nowrap">
                          {h.replace(/([A-Z])/g, ' $1').trim()}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EAE5]">
                    {filteredRows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-[#FFF9F4]">
                        {headers.map((h) => (
                          <td key={h} className="py-2.5 px-3 text-[12.5px] text-[#202124] tabular-nums whitespace-nowrap">
                            {typeof row[h] === 'number' ? Number(row[h]).toLocaleString() : String(row[h])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-[#F2EAE5] text-[11.5px] text-[#6B7280]">
              <span>{filteredRows.length} records displayed from central API</span>
              <span className="inline-flex items-center gap-1 no-print">
                <Download className="w-3.5 h-3.5" /> Ready for Excel (.xlsx) & PDF export
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
