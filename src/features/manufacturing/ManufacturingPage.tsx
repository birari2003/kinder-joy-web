import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box,
  CheckCircle2,
  Clock,
  Cog,
  Plus,
  QrCode,
  Search,
} from 'lucide-react';
import type {
  CustomerQualityReport,
  DispatchOrder,
  NonConformanceReport,
  ProductionBatch,
  ProductionPlan,
  ProductionStageRun,
  QRCodeRecord,
  QualityInspection,
  ReworkOrder,
  StageName,
  StageRunStatus,
  StorageRecord,
  SupplierMaterialLot,
} from '../../types/domain';
import { apiRequest } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { SummaryCard } from '../../components/ui/SummaryCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { WorkflowStepper } from '../../components/ui/WorkflowStepper';
import { QRCodeCard } from '../../components/ui/QRCodeCard';
import {
  PageHeader,
  ProgressBar,
  RowActionMenu,
  ViewToggle,
} from '../../components/ui/ErpPrimitives';
import {
  FormField,
  PrimaryButton,
  SearchField,
  SecondaryButton,
  SubTabBar,
  inputCls,
} from '../../components/ui/FormControls';

type MainTab = 'orders' | 'qr' | 'traceability';
type StatusTab = 'All' | 'Pending' | 'In Progress' | 'Completed' | 'On Hold';
type DrawerTab = 'overview' | 'stages' | 'quality';

interface TraceabilityResult {
  batch: ProductionBatch;
  qrRecord: QRCodeRecord | null;
  lots: SupplierMaterialLot[];
  inspections: QualityInspection[];
  ncrs: NonConformanceReport[];
  reworks: ReworkOrder[];
  dispatches: DispatchOrder[];
  storage: StorageRecord[];
  customerReports: CustomerQualityReport[];
}

export function ManufacturingPage({
  defaultTab = 'orders',
  title = 'Manufacturing',
  description = 'Track production orders, sequential stage execution, quantity reconciliation, and QR traceability.',
}: {
  defaultTab?: MainTab;
  title?: string;
  description?: string;
}) {
  const { can, pushToast, refreshTick, triggerRefresh } = useApp();
  const [searchParams] = useSearchParams();
  const initialStage = searchParams.get('stage') || 'All';

  const [mainTab, setMainTab] = useState<MainTab>(defaultTab);
  const [statusTab, setStatusTab] = useState<StatusTab>('All');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('overview');

  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [qrCodes, setQrCodes] = useState<QRCodeRecord[]>([]);
  const [plans, setPlans] = useState<ProductionPlan[]>([]);
  const [lots, setLots] = useState<SupplierMaterialLot[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [productTypeFilter, setProductTypeFilter] = useState('All');
  const [stageFilter, setStageFilter] = useState(initialStage);
  const [drawerBatchId, setDrawerBatchId] = useState<string | null>(null);

  // Create Batch modal
  const [createBatchOpen, setCreateBatchOpen] = useState(false);
  const [batchForm, setBatchForm] = useState({
    planId: '',
    plannedQuantity: 1000,
    supervisor: 'Amit Deshmukh',
    materialLotNumbers: [] as string[],
  });

  // Split Batch modal
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitQty, setSplitQty] = useState(200);
  const [splitReason, setSplitReason] = useState('Parallel line allocation');

  // Stage Operation modal
  const [activeStageRun, setActiveStageRun] = useState<ProductionStageRun | null>(null);
  const [opForm, setOpForm] = useState({
    acceptedQuantity: 0,
    rejectedQuantity: 0,
    scrapQuantity: 0,
    lossQuantity: 0,
    wipQuantity: 0,
    checklistCompleted: true,
    remarks: '',
  });

  // Traceability lookup
  const [traceQuery, setTraceQuery] = useState('BATCH-001');
  const [traceResult, setTraceResult] = useState<TraceabilityResult | null>(null);
  const [traceLoading, setTraceLoading] = useState(false);
  const [traceError, setTraceError] = useState<string | null>(null);

  // Detail Drawer enrichment
  const [drawerTrace, setDrawerTrace] = useState<TraceabilityResult | null>(null);

  useEffect(() => {
    setMainTab(defaultTab);
  }, [defaultTab]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        batches: ProductionBatch[];
        qrCodes: QRCodeRecord[];
        productionPlans: ProductionPlan[];
        supplierLots: SupplierMaterialLot[];
      }>('/batches');
      setBatches(res.data.batches);
      setQrCodes(res.data.qrCodes);
      setPlans(res.data.productionPlans);
      setLots(res.data.supplierLots);
      if (res.data.productionPlans.length > 0 && !batchForm.planId) {
        setBatchForm((f) => ({ ...f, planId: res.data.productionPlans[0].id }));
      }
    } catch (err) {
      pushToast({ title: 'Error loading production orders', description: err instanceof Error ? err.message : undefined, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTick]);

  const runTraceLookup = async (query: string) => {
    if (!query.trim()) return;
    setTraceLoading(true);
    setTraceError(null);
    try {
      const res = await apiRequest<TraceabilityResult>(`/traceability/lookup?q=${encodeURIComponent(query.trim())}`);
      setTraceResult(res.data);
    } catch (err) {
      setTraceResult(null);
      setTraceError(err instanceof Error ? err.message : 'Not found');
    } finally {
      setTraceLoading(false);
    }
  };

  useEffect(() => {
    if (mainTab === 'traceability' && !traceResult && !traceError) {
      void runTraceLookup(traceQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mainTab]);

  const drawerBatch = drawerBatchId ? batches.find((b) => b.id === drawerBatchId) || null : null;
  const drawerQr = drawerBatch ? qrCodes.find((q) => q.batchId === drawerBatch.id) || null : null;

  useEffect(() => {
    if (!drawerBatch) {
      setDrawerTrace(null);
      return;
    }
    apiRequest<TraceabilityResult>(`/traceability/lookup?q=${encodeURIComponent(drawerBatch.batchCode)}`)
      .then((res) => setDrawerTrace(res.data))
      .catch(() => setDrawerTrace(null));
  }, [drawerBatch, refreshTick]);

  const filteredBatches = useMemo(() => {
    const q = search.toLowerCase().trim();
    return batches.filter((b) => {
      if (statusTab === 'Pending' && b.status !== 'Pending') return false;
      if (statusTab === 'In Progress' && b.status !== 'In Progress') return false;
      if (statusTab === 'Completed' && b.status !== 'Completed' && b.status !== 'Closed') return false;
      if (statusTab === 'On Hold' && b.status !== 'On Hold' && b.status !== 'Rework Required' && !b.qualityHold) return false;
      if (productTypeFilter !== 'All' && b.productType !== productTypeFilter) return false;
      if (stageFilter !== 'All') {
        const match = b.currentStage === stageFilter || b.stageRuns.some((sr) => sr.stage === stageFilter && sr.status !== 'Completed');
        if (!match && b.currentStage !== stageFilter) return false;
      }
      if (q) {
        return (
          b.batchCode.toLowerCase().includes(q) ||
          b.poNumber.toLowerCase().includes(q) ||
          b.productName.toLowerCase().includes(q) ||
          (b.qrId || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [batches, search, statusTab, productTypeFilter, stageFilter]);

  const computeProgress = (b: ProductionBatch) => {
    const total = b.stageRuns.length || 1;
    const done = b.stageRuns.filter((sr) => sr.status === 'Completed').length;
    return Math.round((done / total) * 100);
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ batch: ProductionBatch; qr: QRCodeRecord }>('/batches', {
        method: 'POST',
        body: JSON.stringify(batchForm),
      });
      pushToast({ title: res.message, type: 'success' });
      setCreateBatchOpen(false);
      setDrawerBatchId(res.data.batch.id);
      triggerRefresh();
    } catch (err) {
      pushToast({ title: 'Production order failed', description: err instanceof Error ? err.message : undefined, type: 'error' });
    }
  };

  const handleSplitBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawerBatch) return;
    try {
      const res = await apiRequest<ProductionBatch>(`/batches/${drawerBatch.id}/split`, {
        method: 'POST',
        body: JSON.stringify({ splitQuantity: splitQty, reason: splitReason }),
      });
      pushToast({ title: res.message, type: 'success' });
      setSplitOpen(false);
      setDrawerBatchId(res.data.id);
      triggerRefresh();
    } catch (err) {
      pushToast({ title: 'Split failed', description: err instanceof Error ? err.message : undefined, type: 'error' });
    }
  };

  const handleStageAction = async (action: 'start' | 'update' | 'complete') => {
    if (!drawerBatch || !activeStageRun) return;
    try {
      const res = await apiRequest<ProductionBatch>(
        `/batches/${drawerBatch.id}/stages/${activeStageRun.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ action, expectedVersion: activeStageRun.version, ...opForm }),
        }
      );
      pushToast({ title: res.message, type: 'success' });
      setActiveStageRun(null);
      triggerRefresh();
    } catch (err) {
      pushToast({ title: 'Stage operation blocked', description: err instanceof Error ? err.message : undefined, type: 'error' });
    }
  };

  const handleReprint = async (qrId: string) => {
    try {
      const res = await apiRequest<QRCodeRecord>(`/qr/${qrId}/reprint`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Floor label replacement requested from web portal.' }),
      });
      pushToast({ title: res.message, type: 'success' });
      triggerRefresh();
    } catch (err) {
      pushToast({ title: 'Reprint failed', description: err instanceof Error ? err.message : undefined, type: 'error' });
    }
  };

  const handleSimulateScan = async (qr: QRCodeRecord) => {
    try {
      await apiRequest(`/qr/scan/${qr.opaqueToken}`, {
        method: 'POST',
        body: JSON.stringify({ stage: 'Web Traceability Check', action: 'QR Verified' }),
      });
      setTraceQuery(qr.opaqueToken);
      setMainTab('traceability');
      await runTraceLookup(qr.opaqueToken);
      pushToast({ title: `Scanned ${qr.qrId}`, description: 'Resolved opaque token to full batch genealogy.', type: 'info' });
    } catch (err) {
      pushToast({ title: 'Scan error', description: err instanceof Error ? err.message : undefined, type: 'error' });
    }
  };

  const reconciledSum =
    opForm.acceptedQuantity +
    opForm.rejectedQuantity +
    opForm.scrapQuantity +
    opForm.lossQuantity +
    opForm.wipQuantity;

  const columns: ColumnDef<ProductionBatch>[] = [
    {
      key: 'id',
      header: 'Production Order ID',
      render: (b) => (
        <div>
          <div className="font-semibold text-[#650B1B] tabular-nums">{b.batchCode}</div>
          <div className="text-[11px] text-[#6B7280] font-mono">{b.qrId || 'Pending QR'}</div>
        </div>
      ),
    },
    { key: 'prod', header: 'Product', render: (b) => <span className="font-medium text-[#202124]">{b.productName}</span> },
    {
      key: 'type',
      header: 'Product Type',
      render: (b) => (b.productType === 'assembly' ? 'Assembly Based' : 'Direct Finished'),
    },
    { key: 'po', header: 'Purchase Order', render: (b) => <span className="tabular-nums">{b.poNumber}</span> },
    { key: 'planned', header: 'Planned Qty', align: 'right', render: (b) => b.plannedQuantity.toLocaleString() },
    { key: 'produced', header: 'Produced Qty', align: 'right', render: (b) => b.actualAcceptedQuantity.toLocaleString() },
    {
      key: 'progress',
      header: 'Progress',
      render: (b) => <ProgressBar value={computeProgress(b)} color={b.qualityHold ? '#D92D3F' : '#8F1025'} />,
    },
    { key: 'status', header: 'Status', render: (b) => <StatusBadge status={b.qualityHold ? 'On Hold' : b.status} compact /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (b) => (
        <RowActionMenu
          items={[
            { label: 'View Details', onClick: () => { setDrawerTab('overview'); setDrawerBatchId(b.id); } },
            { label: 'Manage Stages', onClick: () => { setDrawerTab('stages'); setDrawerBatchId(b.id); } },
            {
              label: 'Track Production',
              onClick: () => {
                setTraceQuery(b.batchCode);
                setMainTab('traceability');
                void runTraceLookup(b.batchCode);
              },
            },
          ]}
        />
      ),
    },
  ];

  const stageStatuses: Partial<Record<StageName, StageRunStatus>> = {};
  drawerBatch?.stageRuns.forEach((sr) => {
    stageStatuses[sr.stage] = sr.status;
  });

  const inProgressCount = batches.filter((b) => b.status === 'In Progress').length;
  const pendingCount = batches.filter((b) => b.status === 'Pending').length;
  const completedCount = batches.filter((b) => b.status === 'Completed' || b.status === 'Closed').length;
  const holdCount = batches.filter((b) => b.status === 'On Hold' || b.status === 'Rework Required' || b.qualityHold).length;

  return (
    <div className="space-y-4">
      <PageHeader
        title={title}
        description={description}
        actions={
          can('manufacturing:operate') && (
            <PrimaryButton onClick={() => setCreateBatchOpen(true)}>
              <Plus className="w-4 h-4" /> Create Production Order
            </PrimaryButton>
          )
        }
      />

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <SummaryCard tone="maroon" icon={<Box className="w-5 h-5" />} value={batches.length} label="All Orders" subtitle="Total batches" />
        <SummaryCard tone="blue" icon={<Cog className="w-5 h-5" />} value={inProgressCount} label="In Progress" subtitle="Running on floor" />
        <SummaryCard tone="orange" icon={<Clock className="w-5 h-5" />} value={pendingCount} label="Pending" subtitle="Awaiting Molding" />
        <SummaryCard tone="green" icon={<CheckCircle2 className="w-5 h-5" />} value={completedCount} label="Completed" subtitle={`${holdCount} on hold/rework`} />
      </div>

      {/* Main Module Switch */}
      <SubTabBar<MainTab>
        tabs={[
          { key: 'orders', label: 'Production Orders', count: batches.length },
          { key: 'qr', label: 'QR Labels', count: qrCodes.length },
          { key: 'traceability', label: 'Batch Traceability' },
        ]}
        active={mainTab}
        onChange={setMainTab}
      />

      {mainTab === 'orders' && (
        <div className="erp-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SubTabBar<StatusTab>
              tabs={[
                { key: 'All', label: 'All', count: batches.length },
                { key: 'Pending', label: 'Pending', count: pendingCount },
                { key: 'In Progress', label: 'In Progress', count: inProgressCount },
                { key: 'Completed', label: 'Completed', count: completedCount },
                { key: 'On Hold', label: 'On Hold', count: holdCount },
              ]}
              active={statusTab}
              onChange={setStatusTab}
            />
            <div className="flex flex-wrap items-center gap-2">
              <SearchField value={search} onChange={setSearch} placeholder="Search Order ID or product..." className="w-56" />
              <select
                value={productTypeFilter}
                onChange={(e) => setProductTypeFilter(e.target.value)}
                className="rounded-lg border border-[#E6DCD7] bg-[#FFFDFB] px-2.5 py-2 text-[12px]"
                aria-label="Filter product type"
              >
                <option value="All">All Types</option>
                <option value="assembly">Assembly Based</option>
                <option value="direct">Direct Finished</option>
              </select>
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="rounded-lg border border-[#E6DCD7] bg-[#FFFDFB] px-2.5 py-2 text-[12px]"
                aria-label="Filter stage"
              >
                <option value="All">All Stages</option>
                <option value="Molding">Molding</option>
                <option value="Pre-Assembly">Pre-Assembly</option>
                <option value="Welding">Welding</option>
                <option value="Printing">Printing</option>
                <option value="In-Process QC">In-Process QC</option>
                <option value="Storage">Storage</option>
                <option value="Dispatch">Dispatch</option>
              </select>
              <ViewToggle mode={viewMode} onChange={setViewMode} />
            </div>
          </div>

          {viewMode === 'table' ? (
            <DataTable
              data={filteredBatches}
              columns={columns}
              keyExtractor={(b) => b.id}
              onRowClick={(b) => { setDrawerTab('overview'); setDrawerBatchId(b.id); }}
              loading={loading}
              pageSize={8}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {filteredBatches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => { setDrawerTab('overview'); setDrawerBatchId(b.id); }}
                  className="text-left rounded-xl border border-[#EDE5E0] bg-white p-4 hover:border-[#D9BFC4] hover:shadow-md transition-all cursor-pointer space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[14.5px] font-semibold text-[#650B1B] tabular-nums">{b.batchCode}</div>
                      <div className="text-[12px] text-[#6B7280]">{b.productName}</div>
                    </div>
                    <StatusBadge status={b.qualityHold ? 'On Hold' : b.status} compact />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11.5px] text-[#4B5563]">
                    <div>PO: <strong className="text-[#202124]">{b.poNumber}</strong></div>
                    <div>Stage: <strong className="text-[#202124]">{b.currentStage}</strong></div>
                    <div>Planned: <strong className="text-[#202124] tabular-nums">{b.plannedQuantity.toLocaleString()}</strong></div>
                    <div>Produced: <strong className="text-[#202124] tabular-nums">{b.actualAcceptedQuantity.toLocaleString()}</strong></div>
                  </div>
                  <ProgressBar value={computeProgress(b)} color={b.qualityHold ? '#D92D3F' : '#8F1025'} />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {mainTab === 'qr' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {qrCodes.map((qr) => (
            <div key={qr.id} className="erp-card p-4 space-y-3">
              <QRCodeCard qr={qr} onReprint={can('qr:generate') ? handleReprint : undefined} />
              <div className="flex items-center justify-between pt-2 border-t border-[#F2EAE5] text-[11.5px]">
                <span className="text-[#6B7280]">Generated by {qr.generatedBy}</span>
                <button
                  type="button"
                  onClick={() => void handleSimulateScan(qr)}
                  className="inline-flex items-center gap-1 font-medium text-[#8F1025] hover:underline cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" /> Simulate Floor Scan
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {mainTab === 'traceability' && (
        <div className="space-y-4">
          <div className="erp-card p-5">
            <form
              onSubmit={(e) => { e.preventDefault(); void runTraceLookup(traceQuery); }}
              className="flex flex-wrap items-center gap-2.5"
            >
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={traceQuery}
                  onChange={(e) => setTraceQuery(e.target.value)}
                  placeholder="Enter Production Order (BATCH-001), PO (FR-2026-001), QR ID, or opaque token..."
                  className="w-full rounded-[9px] border border-[#E2D6D0] bg-white pl-9 pr-3 py-2.5 text-[13px]"
                />
              </div>
              <PrimaryButton type="submit" disabled={traceLoading}>
                {traceLoading ? 'Tracing...' : 'Trace Batch'}
              </PrimaryButton>
            </form>
            <div className="flex flex-wrap gap-2 mt-2.5 text-[11.5px] text-[#6B7280]">
              <span>Quick lookup:</span>
              {['BATCH-001', 'BATCH-012', 'BATCH-013', 'KJ-QR-2026-0001'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => { setTraceQuery(sample); void runTraceLookup(sample); }}
                  className="text-[#8F1025] font-medium hover:underline cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          {traceError && (
            <div className="rounded-xl border border-[#F6CDD2] bg-[#FFF0F0] p-4 text-[13px] text-[#D92D3F]">
              {traceError}
            </div>
          )}

          {traceResult && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              <div className="xl:col-span-4 space-y-4">
                <div className="erp-card p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[16px] font-semibold text-[#202124]">{traceResult.batch.batchCode}</h3>
                    <StatusBadge status={traceResult.batch.status} compact />
                  </div>
                  <div className="text-[12px] space-y-1.5 text-[#374151]">
                    <div className="flex justify-between"><span className="text-[#6B7280]">Product</span><strong>{traceResult.batch.productName}</strong></div>
                    <div className="flex justify-between"><span className="text-[#6B7280]">PO Number</span><strong className="tabular-nums">{traceResult.batch.poNumber}</strong></div>
                    <div className="flex justify-between"><span className="text-[#6B7280]">Workflow</span><strong>{traceResult.batch.workflowVersion}</strong></div>
                    <div className="flex justify-between"><span className="text-[#6B7280]">Planned Qty</span><strong className="tabular-nums">{traceResult.batch.plannedQuantity.toLocaleString()}</strong></div>
                    <div className="flex justify-between"><span className="text-[#6B7280]">Accepted Output</span><strong className="tabular-nums">{traceResult.batch.actualAcceptedQuantity.toLocaleString()}</strong></div>
                  </div>
                </div>
                {traceResult.qrRecord && (
                  <div className="erp-card p-4">
                    <QRCodeCard qr={traceResult.qrRecord} size={96} />
                  </div>
                )}
              </div>

              <div className="xl:col-span-8 erp-card p-5 space-y-4">
                <h3 className="text-[16px] font-semibold text-[#202124]">Manufacturing & Quality Timeline</h3>
                <div className="space-y-3 border-l-2 border-[#E9DCD5] pl-4 ml-2">
                  {traceResult.batch.stageRuns.map((sr) => (
                    <div key={sr.id} className="relative">
                      <span className="absolute -left-[23px] top-1.5 w-3 h-3 rounded-full bg-[#8F1025] ring-4 ring-[#FDF0F2]" />
                      <div className="rounded-xl border border-[#EDE5E0] bg-white p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[13.5px] text-[#202124]">{sr.stage}</span>
                          <StatusBadge status={sr.status} compact />
                        </div>
                        <p className="text-[12px] text-[#6B7280] mt-1">
                          Machine: <strong>{sr.machineName}</strong> · Operator: <strong>{sr.assignedEmployee}</strong>
                        </p>
                        <p className="text-[12px] text-[#374151] mt-1 tabular-nums">
                          Input {sr.inputQuantity} → Accepted {sr.acceptedQuantity} · Rejected {sr.rejectedQuantity} · Scrap {sr.scrapQuantity}
                        </p>
                      </div>
                    </div>
                  ))}
                  {traceResult.inspections.map((q) => (
                    <div key={q.id} className="relative">
                      <span className="absolute -left-[23px] top-1.5 w-3 h-3 rounded-full bg-[#16834A] ring-4 ring-[#EAF7EF]" />
                      <div className="rounded-xl border border-[#CEEBD8] bg-[#F5FBF7] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[13px] text-[#202124]">{q.type} ({q.inspectionCode})</span>
                          <StatusBadge status={q.result} compact />
                        </div>
                        <p className="text-[12px] text-[#374151] mt-1 tabular-nums">
                          Inspector: <strong>{q.inspector}</strong> · Accepted {q.acceptedQuantity} · Rejected {q.rejectedQuantity}
                        </p>
                      </div>
                    </div>
                  ))}
                  {traceResult.reworks.map((r) => (
                    <div key={r.id} className="relative">
                      <span className="absolute -left-[23px] top-1.5 w-3 h-3 rounded-full bg-[#D92D3F] ring-4 ring-[#FFF0F0]" />
                      <div className="rounded-xl border border-[#F2D7DC] bg-[#FDF4F5] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[13px] text-[#650B1B]">Rework {r.reworkCode} (Cycle #{r.cycleNumber})</span>
                          <StatusBadge status={r.status} compact />
                        </div>
                        <p className="text-[12px] text-[#374151] mt-1">
                          Origin: <strong>{r.originatingStage}</strong> · Affected: <strong>{r.affectedQuantity} pcs</strong> · NCR {r.ncrNumber}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Production Order Slide-Over Detail Drawer */}
      <DetailDrawer
        open={Boolean(drawerBatch)}
        onClose={() => setDrawerBatchId(null)}
        title={drawerBatch?.batchCode || ''}
        subtitle={drawerBatch ? `${drawerBatch.productName} · PO ${drawerBatch.poNumber}` : ''}
        badge={drawerBatch ? <StatusBadge status={drawerBatch.qualityHold ? 'On Hold' : drawerBatch.status} compact /> : undefined}
        headerActions={
          drawerBatch && can('manufacturing:approve') && drawerBatch.plannedQuantity > 10 ? (
            <SecondaryButton onClick={() => setSplitOpen(true)}>Split Batch</SecondaryButton>
          ) : undefined
        }
      >
        {drawerBatch && (
          <div className="space-y-4">
            <SubTabBar<DrawerTab>
              tabs={[
                { key: 'overview', label: 'Overview' },
                { key: 'stages', label: 'Stage Timeline', count: drawerBatch.stageRuns.length },
                { key: 'quality', label: 'QC & Rework History' },
              ]}
              active={drawerTab}
              onChange={setDrawerTab}
            />

            {drawerTab === 'overview' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#EDE5E0] bg-white p-4 grid grid-cols-2 sm:grid-cols-3 gap-4 text-[12.5px]">
                  <div><div className="text-[11px] text-[#6B7280]">Product Type</div><div className="font-semibold">{drawerBatch.productType === 'assembly' ? 'Assembly Based' : 'Direct Finished'}</div></div>
                  <div><div className="text-[11px] text-[#6B7280]">Workflow Version</div><div className="font-semibold">{drawerBatch.workflowVersion}</div></div>
                  <div><div className="text-[11px] text-[#6B7280]">Supervisor</div><div className="font-semibold">{drawerBatch.supervisor}</div></div>
                  <div><div className="text-[11px] text-[#6B7280]">Planned Qty</div><div className="font-semibold tabular-nums">{drawerBatch.plannedQuantity.toLocaleString()} pcs</div></div>
                  <div><div className="text-[11px] text-[#6B7280]">Accepted Output</div><div className="font-semibold tabular-nums text-[#16834A]">{drawerBatch.actualAcceptedQuantity.toLocaleString()} pcs</div></div>
                  <div><div className="text-[11px] text-[#6B7280]">Current Stage</div><div className="font-semibold">{drawerBatch.currentStage}</div></div>
                </div>

                {drawerQr && <QRCodeCard qr={drawerQr} onReprint={can('qr:generate') ? handleReprint : undefined} size={96} />}

                {drawerTrace && drawerTrace.lots.length > 0 && (
                  <div className="rounded-xl border border-[#EDE5E0] bg-white p-4 space-y-2">
                    <h4 className="text-[13.5px] font-semibold text-[#202124]">Raw Material Lots Linked</h4>
                    <div className="divide-y divide-[#F4ECE7]">
                      {drawerTrace.lots.map((l) => (
                        <div key={l.id} className="py-2 flex items-center justify-between text-[12px]">
                          <div>
                            <div className="font-mono font-semibold text-[#650B1B]">{l.lotNumber}</div>
                            <div className="text-[#4B5563]">{l.materialName}</div>
                          </div>
                          <span className="text-[#6B7280]">{l.supplierName}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {drawerTab === 'stages' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#F0E6DF] bg-[#FCF7F3] px-4 py-3">
                  <WorkflowStepper productType={drawerBatch.productType} stageStatuses={stageStatuses} compact />
                </div>
                <div className="space-y-2.5">
                  {drawerBatch.stageRuns.map((sr, idx) => {
                    const prevDone = idx === 0 || drawerBatch.stageRuns[idx - 1].status === 'Completed';
                    return (
                      <div key={sr.id} className="rounded-xl border border-[#EDE5E0] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[13.5px] text-[#202124]">{sr.sequenceOrder}. {sr.stage}</span>
                            <StatusBadge status={sr.status} compact />
                          </div>
                          <p className="text-[11.5px] text-[#6B7280] mt-1">{sr.machineName} · {sr.assignedEmployee}</p>
                          <div className="flex flex-wrap gap-3 text-[11.5px] text-[#374151] mt-1.5 tabular-nums">
                            <span>In: <strong>{sr.inputQuantity}</strong></span>
                            <span className="text-[#16834A]">Acc: <strong>{sr.acceptedQuantity}</strong></span>
                            <span className="text-[#D92D3F]">Rej: <strong>{sr.rejectedQuantity}</strong></span>
                            <span>Scrap: <strong>{sr.scrapQuantity}</strong></span>
                            <span>WIP: <strong>{sr.wipQuantity}</strong></span>
                          </div>
                        </div>
                        {can('manufacturing:operate') && sr.status !== 'Completed' && (
                          <PrimaryButton
                            disabled={!prevDone}
                            onClick={() => {
                              setActiveStageRun(sr);
                              setOpForm({
                                acceptedQuantity: sr.acceptedQuantity || sr.inputQuantity,
                                rejectedQuantity: sr.rejectedQuantity,
                                scrapQuantity: sr.scrapQuantity,
                                lossQuantity: sr.lossQuantity,
                                wipQuantity: 0,
                                checklistCompleted: sr.checklistCompleted,
                                remarks: sr.remarks,
                              });
                            }}
                          >
                            {sr.status === 'Pending' ? 'Start Stage' : 'Update Stage'}
                          </PrimaryButton>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {drawerTab === 'quality' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#EDE5E0] bg-white p-4 space-y-2.5">
                  <h4 className="text-[13.5px] font-semibold text-[#202124]">Quality Inspections</h4>
                  {(drawerTrace?.inspections || []).length === 0 ? (
                    <p className="text-[12px] text-[#6B7280]">No quality inspections recorded yet.</p>
                  ) : (
                    drawerTrace?.inspections.map((q) => (
                      <div key={q.id} className="rounded-lg border border-[#F0E6DF] p-3 text-[12px] flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[#202124]">{q.inspectionCode} ({q.type})</div>
                          <div className="text-[#6B7280] tabular-nums">Acc {q.acceptedQuantity} · Rej {q.rejectedQuantity} · {q.inspector}</div>
                        </div>
                        <StatusBadge status={q.result} compact />
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-xl border border-[#EDE5E0] bg-white p-4 space-y-2.5">
                  <h4 className="text-[13.5px] font-semibold text-[#202124]">Rework History</h4>
                  {(drawerTrace?.reworks || []).length === 0 ? (
                    <p className="text-[12px] text-[#6B7280]">No rework orders linked to this production order.</p>
                  ) : (
                    drawerTrace?.reworks.map((r) => (
                      <div key={r.id} className="rounded-lg border border-[#F2D7DC] bg-[#FDF5F6] p-3 text-[12px] flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[#650B1B]">{r.reworkCode} (Cycle #{r.cycleNumber})</div>
                          <div className="text-[#4B5563]">Origin: {r.originatingStage} · {r.affectedQuantity} pcs</div>
                        </div>
                        <StatusBadge status={r.status} compact />
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </DetailDrawer>

      {/* Create Production Order Modal */}
      <Modal open={createBatchOpen} onClose={() => setCreateBatchOpen(false)} title="Create Production Order" subtitle="Generates a unique batch ID and opaque QR tracking token." size="md">
        <form onSubmit={(e) => void handleCreateBatch(e)} className="space-y-3.5">
          <FormField label="Production Plan" required>
            <select value={batchForm.planId} onChange={(e) => setBatchForm({ ...batchForm, planId: e.target.value })} className={inputCls}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>{p.planCode} — {p.productName} ({p.poNumber})</option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Order Quantity (pcs)" required>
              <input type="number" min={1} required value={batchForm.plannedQuantity} onChange={(e) => setBatchForm({ ...batchForm, plannedQuantity: Number(e.target.value) })} className={inputCls} />
            </FormField>
            <FormField label="Supervisor" required>
              <input required value={batchForm.supervisor} onChange={(e) => setBatchForm({ ...batchForm, supervisor: e.target.value })} className={inputCls} />
            </FormField>
          </div>
          <div className="space-y-1">
            <span className="text-[12px] font-medium text-[#374151]">Link Raw Material Lots</span>
            <div className="space-y-1.5 max-h-32 overflow-y-auto border border-[#E9E1DD] rounded-lg p-2.5 bg-[#FFFDFB]">
              {lots.map((l) => {
                const checked = batchForm.materialLotNumbers.includes(l.lotNumber);
                return (
                  <label key={l.id} className="flex items-center gap-2 text-[12px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setBatchForm((f) => ({
                          ...f,
                          materialLotNumbers: checked
                            ? f.materialLotNumbers.filter((x) => x !== l.lotNumber)
                            : [...f.materialLotNumbers, l.lotNumber],
                        }))
                      }
                    />
                    <span className="font-mono font-semibold">{l.lotNumber}</span>
                    <span className="text-[#6B7280]">{l.materialName}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setCreateBatchOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Create Production Order</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Split Batch Modal */}
      <Modal open={splitOpen} onClose={() => setSplitOpen(false)} title={`Split Batch — ${drawerBatch?.batchCode || ''}`} size="md">
        <form onSubmit={(e) => void handleSplitBatch(e)} className="space-y-3.5">
          <FormField label="Quantity to Split Off (pcs)" required>
            <input type="number" min={1} max={(drawerBatch?.plannedQuantity || 2) - 1} value={splitQty} onChange={(e) => setSplitQty(Number(e.target.value))} className={inputCls} />
          </FormField>
          <FormField label="Reason" required>
            <input required value={splitReason} onChange={(e) => setSplitReason(e.target.value)} className={inputCls} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setSplitOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Create Child Batch</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Stage Operation Modal */}
      <Modal
        open={Boolean(activeStageRun)}
        onClose={() => setActiveStageRun(null)}
        title={`Operate Stage — ${activeStageRun?.stage || ''}`}
        subtitle={`Input Qty: ${activeStageRun?.inputQuantity ?? 0} pcs · Optimistic Lock v${activeStageRun?.version ?? 1}`}
        size="md"
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <FormField label="Accepted Qty">
              <input type="number" min={0} value={opForm.acceptedQuantity} onChange={(e) => setOpForm({ ...opForm, acceptedQuantity: Number(e.target.value) })} className={inputCls} />
            </FormField>
            <FormField label="Rejected Qty">
              <input type="number" min={0} value={opForm.rejectedQuantity} onChange={(e) => setOpForm({ ...opForm, rejectedQuantity: Number(e.target.value) })} className={inputCls} />
            </FormField>
            <FormField label="Scrap Qty">
              <input type="number" min={0} value={opForm.scrapQuantity} onChange={(e) => setOpForm({ ...opForm, scrapQuantity: Number(e.target.value) })} className={inputCls} />
            </FormField>
            <FormField label="Loss Qty">
              <input type="number" min={0} value={opForm.lossQuantity} onChange={(e) => setOpForm({ ...opForm, lossQuantity: Number(e.target.value) })} className={inputCls} />
            </FormField>
            <FormField label="Remaining WIP">
              <input type="number" min={0} value={opForm.wipQuantity} onChange={(e) => setOpForm({ ...opForm, wipQuantity: Number(e.target.value) })} className={inputCls} />
            </FormField>
          </div>
          <div className={`rounded-lg px-3 py-2 text-[12px] font-medium tabular-nums border ${
            reconciledSum === activeStageRun?.inputQuantity
              ? 'bg-[#EAF7EF] text-[#16834A] border-[#CBEAD6]'
              : 'bg-[#FFF0F0] text-[#D92D3F] border-[#F6CDD2]'
          }`}>
            Reconciliation Check: {reconciledSum} / {activeStageRun?.inputQuantity ?? 0} pcs
          </div>
          <label className="flex items-center gap-2 text-[12.5px] cursor-pointer">
            <input type="checkbox" checked={opForm.checklistCompleted} onChange={(e) => setOpForm({ ...opForm, checklistCompleted: e.target.checked })} />
            <span>Stage inspection & parameter checklist verified</span>
          </label>
          <FormField label="Remarks">
            <input value={opForm.remarks} onChange={(e) => setOpForm({ ...opForm, remarks: e.target.value })} className={inputCls} />
          </FormField>
          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton onClick={() => setActiveStageRun(null)}>Cancel</SecondaryButton>
            {activeStageRun?.status === 'Pending' && (
              <SecondaryButton onClick={() => void handleStageAction('start')}>Start Stage</SecondaryButton>
            )}
            <SecondaryButton onClick={() => void handleStageAction('update')}>Save WIP</SecondaryButton>
            <PrimaryButton onClick={() => void handleStageAction('complete')}>Complete Stage</PrimaryButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}
