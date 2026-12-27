import { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCcw,
  ShieldAlert,
} from 'lucide-react';
import type {
  DefectCategory,
  NonConformanceReport,
  ProductionBatch,
  QualityInspection,
  ReworkOperation,
  ReworkOrder,
  StageName,
} from '../../types/domain';
import { apiRequest } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { SummaryCard } from '../../components/ui/SummaryCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { PageHeader, RowActionMenu } from '../../components/ui/ErpPrimitives';
import {
  FormField,
  PrimaryButton,
  SearchField,
  SecondaryButton,
  SubTabBar,
  inputCls,
} from '../../components/ui/FormControls';

export type QualityTabKey = 'inspections' | 'ncr' | 'rework' | 'defects';

interface QualityOverview {
  inspections: QualityInspection[];
  defects: DefectCategory[];
  ncrs: NonConformanceReport[];
  reworkOrders: ReworkOrder[];
  batches: ProductionBatch[];
}

export function QualityStoragePage({
  defaultTab = 'inspections',
  title = 'Quality Control',
  description = 'In-Process & Final QC inspections, defect non-conformance reports, and targeted stage-level rework routing.',
}: {
  defaultTab?: QualityTabKey;
  title?: string;
  description?: string;
}) {
  const { can, pushToast, refreshTick, triggerRefresh } = useApp();
  const [tab, setTab] = useState<QualityTabKey>(defaultTab);
  const [data, setData] = useState<QualityOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [selectedQc, setSelectedQc] = useState<QualityInspection | null>(null);
  const [selectedNcr, setSelectedNcr] = useState<NonConformanceReport | null>(null);

  // Sync defaultTab when switching between sidebar routes (/quality-control, /defect-reports, /rework-management)
  useEffect(() => {
    setTab(defaultTab);
    setStatusFilter('all');
    setSearch('');
  }, [defaultTab]);

  // Modals
  const [qcOpen, setQcOpen] = useState(false);
  const [qcForm, setQcForm] = useState({
    type: 'In-Process QC' as 'In-Process QC' | 'Final QC',
    batchId: '',
    stage: 'Printing',
    inputQuantity: 1000,
    acceptedQuantity: 1000,
    rejectedQuantity: 0,
    defectCategory: '',
    checklistPassed: true,
    remarks: '',
  });

  const [ncrOpen, setNcrOpen] = useState(false);
  const [ncrForm, setNcrForm] = useState({
    batchId: '',
    defectiveQuantity: 25,
    defectCategory: 'Improper Welding',
    defectDescription: '',
    detectionStage: 'In-Process QC',
    originatingStage: 'Unknown' as StageName | 'Unknown',
    severity: 'High' as 'Low' | 'Medium' | 'High' | 'Critical',
    rootCause: '',
    correctiveAction: '',
  });

  const [rwTargetNcr, setRwTargetNcr] = useState<NonConformanceReport | null>(null);
  const [rwForm, setRwForm] = useState({
    originatingStage: 'Welding' as StageName,
    reworkRoute: ['Welding', 'Printing'] as StageName[],
    priority: 'High' as 'Low' | 'Medium' | 'High' | 'Urgent',
    dueDate: '2026-12-30',
    assignedSupervisor: 'Kiran Joshi',
  });

  const [opTarget, setOpTarget] = useState<{ rw: ReworkOrder; op: ReworkOperation } | null>(null);
  const [opForm, setOpForm] = useState({ acceptedQuantity: 0, rejectedQuantity: 0, remarks: '' });

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<QualityOverview>('/quality/overview');
      setData(res.data);
      const firstBatch = res.data.batches[0]?.id || '';
      setQcForm((f) => ({ ...f, batchId: f.batchId || firstBatch }));
      setNcrForm((f) => ({ ...f, batchId: f.batchId || firstBatch }));
    } catch (err) {
      pushToast({
        title: 'Unable to load quality data',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTick]);

  const handleRecordQC = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/quality/inspections', {
        method: 'POST',
        body: JSON.stringify(qcForm),
      });
      pushToast({ title: res.message, type: 'success' });
      setQcOpen(false);
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Inspection failed',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const handleCreateNCR = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/quality/ncrs', {
        method: 'POST',
        body: JSON.stringify(ncrForm),
      });
      pushToast({ title: res.message, type: 'success' });
      setNcrOpen(false);
      setTab('ncr');
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'NCR failed',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const handleCreateRework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rwTargetNcr) return;
    try {
      const res = await apiRequest('/rework', {
        method: 'POST',
        body: JSON.stringify({ ncrId: rwTargetNcr.id, ...rwForm }),
      });
      pushToast({ title: res.message, type: 'success' });
      setRwTargetNcr(null);
      setSelectedNcr(null);
      setTab('rework');
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Cannot create rework order',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const handleCompleteReworkOp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!opTarget) return;
    try {
      const res = await apiRequest(`/rework/${opTarget.rw.id}/operations/${opTarget.op.id}`, {
        method: 'PATCH',
        body: JSON.stringify(opForm),
      });
      pushToast({ title: res.message, type: 'success' });
      setOpTarget(null);
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Operation failed',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const openReworkModalFor = (ncr: NonConformanceReport) => {
    setRwTargetNcr(ncr);
    const defaultOrigin = ncr.originatingStage === 'Unknown' ? 'Welding' : ncr.originatingStage;
    setRwForm({
      originatingStage: defaultOrigin,
      reworkRoute: defaultOrigin === 'Welding' ? ['Welding', 'Printing'] : [defaultOrigin],
      priority: ncr.severity === 'Critical' ? 'Urgent' : 'High',
      dueDate: '2026-12-30',
      assignedSupervisor: 'Kiran Joshi',
    });
  };

  const inspections = data?.inspections || [];
  const ncrs = data?.ncrs || [];
  const reworks = data?.reworkOrders || [];
  const defects = data?.defects || [];

  const passedCount = inspections.filter((i) => i.result === 'Passed').length;
  const failedCount = inspections.filter((i) => i.result === 'Rejected').length;
  const openNcrs = ncrs.filter((n) => n.status !== 'Closed').length;
  const pendingRework = reworks.filter((r) => r.status !== 'Completed').length;

  const q = search.trim().toLowerCase();

  const filteredInspections = useMemo(() => {
    return inspections.filter((i) => {
      if (statusFilter !== 'all' && i.result !== statusFilter) return false;
      if (!q) return true;
      return (
        i.inspectionCode.toLowerCase().includes(q) ||
        i.batchCode.toLowerCase().includes(q) ||
        i.productName.toLowerCase().includes(q) ||
        i.inspector.toLowerCase().includes(q)
      );
    });
  }, [inspections, statusFilter, q]);

  const filteredNcrs = useMemo(() => {
    return ncrs.filter((n) => {
      if (statusFilter !== 'all' && n.status !== statusFilter) return false;
      if (!q) return true;
      return (
        n.ncrNumber.toLowerCase().includes(q) ||
        n.batchCode.toLowerCase().includes(q) ||
        n.defectCategory.toLowerCase().includes(q) ||
        n.productName.toLowerCase().includes(q)
      );
    });
  }, [ncrs, statusFilter, q]);

  const filteredReworks = useMemo(() => {
    return reworks.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.reworkCode.toLowerCase().includes(q) ||
        r.originalBatchCode.toLowerCase().includes(q) ||
        r.ncrNumber.toLowerCase().includes(q) ||
        r.defectName.toLowerCase().includes(q)
      );
    });
  }, [reworks, statusFilter, q]);

  const filteredDefects = useMemo(() => {
    if (!q) return defects;
    return defects.filter(
      (d) =>
        d.code.toLowerCase().includes(q) ||
        d.name.toLowerCase().includes(q) ||
        d.defaultStage.toLowerCase().includes(q)
    );
  }, [defects, q]);

  return (
    <div className="space-y-4">
      <PageHeader
        title={title}
        description={description}
        actions={
          can('quality:inspect') ? (
            <>
              <SecondaryButton onClick={() => setNcrOpen(true)}>
                <AlertOctagon className="w-4 h-4" /> Raise Defect Report
              </SecondaryButton>
              <PrimaryButton onClick={() => setQcOpen(true)}>
                <Plus className="w-4 h-4" /> Start Inspection
              </PrimaryButton>
            </>
          ) : undefined
        }
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <SummaryCard
          tone="blue"
          icon={<ClipboardCheck className="w-5 h-5" />}
          value={inspections.length}
          label="Total Inspections"
          subtitle="In-Process & Final"
        />
        <SummaryCard
          tone="green"
          icon={<CheckCircle2 className="w-5 h-5" />}
          value={passedCount}
          label="Passed Inspections"
          subtitle={failedCount > 0 ? `${failedCount} rejected` : 'All clear'}
        />
        <SummaryCard
          tone="red"
          icon={<ShieldAlert className="w-5 h-5" />}
          value={openNcrs}
          label="Open Defect Reports"
          subtitle="NCR awaiting closure"
        />
        <SummaryCard
          tone="orange"
          icon={<RefreshCcw className="w-5 h-5" />}
          value={pendingRework}
          label="Active Rework Orders"
          subtitle="Stage-targeted cycles"
        />
      </div>

      {/* Tabs + Search/Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <SubTabBar<QualityTabKey>
          tabs={[
            { key: 'inspections', label: 'QC Inspections', count: inspections.length },
            { key: 'ncr', label: 'Defect Reports (NCR)', count: ncrs.length },
            { key: 'rework', label: 'Rework Orders', count: reworks.length },
            { key: 'defects', label: 'Defect Master', count: defects.length },
          ]}
          active={tab}
          onChange={(next) => {
            setTab(next);
            setStatusFilter('all');
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <SearchField
            value={search}
            onChange={setSearch}
            placeholder={
              tab === 'inspections'
                ? 'Search inspection ID, batch...'
                : tab === 'ncr'
                  ? 'Search NCR, defect, batch...'
                  : tab === 'rework'
                    ? 'Search rework code, batch...'
                    : 'Search defect code or name...'
            }
            className="w-56 sm:w-64"
          />
          {tab === 'inspections' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-[8px] border border-[#E6DCD7] bg-[#FFFDFB] px-3 py-2 text-[12.5px] text-[#374151]"
            >
              <option value="all">All Results</option>
              <option value="Passed">Passed</option>
              <option value="Conditional Pass">Conditional Pass</option>
              <option value="Rejected">Rejected</option>
              <option value="Pending">Pending</option>
            </select>
          )}
          {tab === 'ncr' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-[8px] border border-[#E6DCD7] bg-[#FFFDFB] px-3 py-2 text-[12.5px] text-[#374151]"
            >
              <option value="all">All Statuses</option>
              <option value="Open">Open</option>
              <option value="Under Investigation">Under Investigation</option>
              <option value="Root Cause Identified">Root Cause Identified</option>
              <option value="Rework Ordered">Rework Ordered</option>
              <option value="Closed">Closed</option>
            </select>
          )}
          {tab === 'rework' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-[8px] border border-[#E6DCD7] bg-[#FFFDFB] px-3 py-2 text-[12.5px] text-[#374151]"
            >
              <option value="all">All Statuses</option>
              <option value="Approved">Approved</option>
              <option value="In Progress">In Progress</option>
              <option value="Awaiting Reinspect">Awaiting Reinspect</option>
              <option value="Completed">Completed</option>
            </select>
          )}
        </div>
      </div>

      {tab === 'inspections' && (
        <div className="erp-card p-5">
          <div className="mb-3">
            <h3 className="text-[15.5px] font-semibold text-[#202124]">
              In-Process & Final QC Inspections
            </h3>
            <p className="text-[12px] text-[#6B7280]">
              Click any row to inspect full quantities, checklist result, and inspector remarks.
            </p>
          </div>
          <DataTable
            data={filteredInspections}
            keyExtractor={(item) => item.id}
            loading={loading}
            onRowClick={(item) => setSelectedQc(item)}
            columns={[
              {
                key: 'code',
                header: 'Inspection ID',
                render: (item) => (
                  <span className="font-semibold text-[#650B1B] tabular-nums">
                    {item.inspectionCode}
                  </span>
                ),
              },
              { key: 'type', header: 'Type', render: (item) => item.type },
              {
                key: 'batch',
                header: 'Batch / Product',
                render: (item) => (
                  <div>
                    <div className="font-medium tabular-nums">{item.batchCode}</div>
                    <div className="text-[11px] text-[#6B7280]">{item.productName}</div>
                  </div>
                ),
              },
              { key: 'stage', header: 'Stage', render: (item) => item.stage },
              {
                key: 'qty',
                header: 'Accepted / Rejected',
                align: 'right',
                render: (item) => (
                  <span className="tabular-nums">
                    <span className="text-[#16834A] font-medium">
                      {item.acceptedQuantity.toLocaleString()}
                    </span>
                    {' / '}
                    <span className={item.rejectedQuantity > 0 ? 'text-[#D92D3F] font-medium' : 'text-[#6B7280]'}>
                      {item.rejectedQuantity.toLocaleString()}
                    </span>
                  </span>
                ),
              },
              { key: 'insp', header: 'Inspector', render: (item) => item.inspector },
              {
                key: 'date',
                header: 'Date',
                render: (item) => <span className="tabular-nums">{item.inspectionDate}</span>,
              },
              {
                key: 'res',
                header: 'Result',
                render: (item) => <StatusBadge status={item.result} compact />,
              },
              {
                key: 'actions',
                header: 'Actions',
                align: 'center',
                render: (item) => (
                  <RowActionMenu
                    items={[
                      { label: 'View Details', onClick: () => setSelectedQc(item) },
                      {
                        label: 'Raise NCR for Batch',
                        disabled: !can('quality:inspect'),
                        onClick: () => {
                          setNcrForm((f) => ({
                            ...f,
                            batchId: item.batchId,
                            detectionStage: item.stage,
                            defectiveQuantity: Math.max(1, item.rejectedQuantity || 10),
                          }));
                          setNcrOpen(true);
                        },
                      },
                    ]}
                  />
                ),
              },
            ]}
          />
        </div>
      )}

      {tab === 'ncr' && (
        <div className="erp-card p-5 space-y-3">
          <div>
            <h3 className="text-[15.5px] font-semibold text-[#202124]">
              Non-Conformance Reports (NCR)
            </h3>
            <p className="text-[12px] text-[#6B7280]">
              Pinpoint the originating manufacturing stage so only defective units enter targeted rework.
            </p>
          </div>
          <DataTable
            data={filteredNcrs}
            keyExtractor={(n) => n.id}
            loading={loading}
            onRowClick={(n) => setSelectedNcr(n)}
            columns={[
              {
                key: 'num',
                header: 'NCR No.',
                render: (n) => (
                  <span className="font-semibold text-[#650B1B] tabular-nums">{n.ncrNumber}</span>
                ),
              },
              {
                key: 'batch',
                header: 'Batch',
                render: (n) => (
                  <div>
                    <div className="font-medium tabular-nums">{n.batchCode}</div>
                    <div className="text-[11px] text-[#6B7280]">{n.productName}</div>
                  </div>
                ),
              },
              {
                key: 'def',
                header: 'Defect & Qty',
                render: (n) => (
                  <span>
                    {n.defectCategory} ({n.defectiveQuantity} pcs)
                  </span>
                ),
              },
              { key: 'det', header: 'Detected At', render: (n) => n.detectionStage },
              {
                key: 'orig',
                header: 'Origin Stage',
                render: (n) => <strong className="text-[#8F1025]">{n.originatingStage}</strong>,
              },
              {
                key: 'sev',
                header: 'Severity',
                render: (n) => <StatusBadge status={n.severity} compact />,
              },
              {
                key: 'st',
                header: 'Status',
                render: (n) => <StatusBadge status={n.status} compact />,
              },
              {
                key: 'act',
                header: 'Actions',
                align: 'center',
                render: (n) => (
                  <RowActionMenu
                    items={[
                      { label: 'View Investigation', onClick: () => setSelectedNcr(n) },
                      {
                        label: 'Create Rework Order',
                        disabled:
                          n.status === 'Closed' ||
                          n.status === 'Rework Ordered' ||
                          !can('rework:approve'),
                        onClick: () => openReworkModalFor(n),
                      },
                    ]}
                  />
                ),
              },
            ]}
          />
        </div>
      )}

      {tab === 'rework' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#F0D7DC] bg-[#FDF5F6] p-4 text-[12.5px] text-[#650B1B]">
            <strong>Rework Governance Rule:</strong> Original manufacturing history is never deleted. Rework creates a separate auditable cycle targeting <strong>only the defective quantity</strong> at the identified originating stage.
          </div>

          {filteredReworks.length === 0 ? (
            <div className="erp-card p-10 text-center text-[13px] text-[#6B7280]">
              No rework orders match your current filter.
            </div>
          ) : (
            filteredReworks.map((rw) => (
              <div key={rw.id} className="erp-card p-5 space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[16px] font-semibold text-[#202124] tabular-nums">
                        {rw.reworkCode}
                      </h3>
                      <StatusBadge status={rw.status} compact />
                      <StatusBadge status={rw.priority} compact />
                    </div>
                    <p className="text-[12px] text-[#6B7280] mt-0.5">
                      Original Batch <strong>{rw.originalBatchCode}</strong> · NCR {rw.ncrNumber} · Cycle #{rw.cycleNumber} · Affected: <strong>{rw.affectedQuantity} pcs</strong> ({rw.defectName})
                    </p>
                    <p className="text-[12px] text-[#374151] mt-1">
                      Originating Stage: <strong className="text-[#8F1025]">{rw.originatingStage}</strong> → Route: {rw.reworkRoute.join(' → ')} → Re-Inspection
                    </p>
                  </div>
                  <div className="text-right text-[11.5px] text-[#6B7280]">
                    <div>
                      Supervisor: <strong>{rw.assignedSupervisor}</strong>
                    </div>
                    <div className="tabular-nums">Due: {rw.dueDate}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {rw.operations.map((op, idx) => {
                    const prevDone = idx === 0 || rw.operations[idx - 1].status === 'Completed';
                    return (
                      <div
                        key={op.id}
                        className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2 ${
                          op.status === 'Completed'
                            ? 'bg-[#F5FBF7] border-[#CEEBD8]'
                            : 'bg-[#FFFDFB] border-[#EDE5E0]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[#202124]">
                              {idx + 1}. {op.stage}
                            </span>
                            <StatusBadge status={op.status} compact />
                          </div>
                          <p className="text-[11.5px] text-[#6B7280] mt-1">{op.machineName}</p>
                          <p className="text-[12px] text-[#374151] mt-1.5 tabular-nums">
                            In: <strong>{op.inputQuantity}</strong> · Acc:{' '}
                            <strong className="text-[#16834A]">{op.acceptedQuantity}</strong> · Rej:{' '}
                            <strong className="text-[#D92D3F]">{op.rejectedQuantity}</strong>
                          </p>
                          {op.remarks && (
                            <p className="text-[11px] text-[#6B7280] italic mt-1">{op.remarks}</p>
                          )}
                        </div>
                        {op.status !== 'Completed' && can('quality:inspect') && (
                          <button
                            type="button"
                            disabled={!prevDone}
                            onClick={() => {
                              setOpTarget({ rw, op });
                              setOpForm({
                                acceptedQuantity: op.inputQuantity,
                                rejectedQuantity: 0,
                                remarks: '',
                              });
                            }}
                            className="w-full rounded-lg bg-[#8F1025] text-white py-1.5 text-[12px] font-medium hover:bg-[#650B1B] disabled:opacity-40 cursor-pointer"
                          >
                            Complete {op.stage}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'defects' && (
        <div className="erp-card p-5">
          <h3 className="text-[15.5px] font-semibold text-[#202124] mb-3">
            Centralized Defect Master
          </h3>
          <DataTable
            data={filteredDefects}
            keyExtractor={(d) => d.id}
            columns={[
              {
                key: 'code',
                header: 'Code',
                render: (d) => <span className="font-mono font-semibold">{d.code}</span>,
              },
              {
                key: 'name',
                header: 'Defect Category',
                render: (d) => <span className="font-medium">{d.name}</span>,
              },
              { key: 'stage', header: 'Default Stage', render: (d) => d.defaultStage },
              {
                key: 'desc',
                header: 'Description',
                render: (d) => <span className="text-[#6B7280]">{d.description}</span>,
              },
              {
                key: 'act',
                header: 'Status',
                render: (d) => <StatusBadge status={d.active ? 'Active' : 'Inactive'} compact />,
              },
            ]}
          />
        </div>
      )}

      {/* Inspection Detail Drawer */}
      <DetailDrawer
        open={Boolean(selectedQc)}
        onClose={() => setSelectedQc(null)}
        title={selectedQc?.inspectionCode || ''}
        subtitle={
          selectedQc
            ? `${selectedQc.type} · Batch ${selectedQc.batchCode} (${selectedQc.productName})`
            : ''
        }
        badge={selectedQc ? <StatusBadge status={selectedQc.result} compact /> : undefined}
      >
        {selectedQc && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-[#EDE5E0] bg-white p-3.5">
                <div className="text-[11px] text-[#6B7280]">Input Qty</div>
                <div className="text-[18px] font-semibold text-[#202124] tabular-nums mt-0.5">
                  {selectedQc.inputQuantity.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-[#CEEBD8] bg-[#F5FBF7] p-3.5">
                <div className="text-[11px] text-[#16834A]">Accepted Qty</div>
                <div className="text-[18px] font-semibold text-[#16834A] tabular-nums mt-0.5">
                  {selectedQc.acceptedQuantity.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-[#F5CBD0] bg-[#FFF5F5] p-3.5">
                <div className="text-[11px] text-[#D92D3F]">Rejected Qty</div>
                <div className="text-[18px] font-semibold text-[#D92D3F] tabular-nums mt-0.5">
                  {selectedQc.rejectedQuantity.toLocaleString()}
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-[#EDE5E0] bg-white p-4 space-y-2 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Stage</span>
                <span className="font-medium text-[#202124]">{selectedQc.stage}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Inspector</span>
                <span className="font-medium text-[#202124]">{selectedQc.inspector}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Inspection Date</span>
                <span className="font-medium tabular-nums">{selectedQc.inspectionDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Checklist Passed</span>
                <span className="font-medium">
                  {selectedQc.checklistPassed ? 'Yes — Verified' : 'No — Failed'}
                </span>
              </div>
              {selectedQc.defectCategory && (
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Defect Category</span>
                  <span className="font-medium text-[#D92D3F]">{selectedQc.defectCategory}</span>
                </div>
              )}
              <div className="pt-2 border-t border-[#F2EAE5]">
                <div className="text-[11.5px] text-[#6B7280] mb-1">Remarks</div>
                <p className="text-[#374151]">{selectedQc.remarks || 'No remarks recorded.'}</p>
              </div>
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* NCR Detail Drawer */}
      <DetailDrawer
        open={Boolean(selectedNcr)}
        onClose={() => setSelectedNcr(null)}
        title={selectedNcr?.ncrNumber || ''}
        subtitle={
          selectedNcr ? `Batch ${selectedNcr.batchCode} · ${selectedNcr.productName}` : ''
        }
        badge={selectedNcr ? <StatusBadge status={selectedNcr.status} compact /> : undefined}
        headerActions={
          selectedNcr &&
          selectedNcr.status !== 'Closed' &&
          selectedNcr.status !== 'Rework Ordered' &&
          can('rework:approve') ? (
            <PrimaryButton onClick={() => openReworkModalFor(selectedNcr)}>
              Create Rework Order
            </PrimaryButton>
          ) : undefined
        }
      >
        {selectedNcr && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#EDE5E0] bg-white p-4 space-y-2.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Defect Category</span>
                <span className="font-semibold text-[#202124]">{selectedNcr.defectCategory}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Defective Quantity</span>
                <span className="font-semibold text-[#D92D3F] tabular-nums">
                  {selectedNcr.defectiveQuantity} pcs
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Severity</span>
                <StatusBadge status={selectedNcr.severity} compact />
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Detected At</span>
                <span className="font-medium">{selectedNcr.detectionStage}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Originating Stage</span>
                <span className="font-semibold text-[#8F1025]">{selectedNcr.originatingStage}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Reported By</span>
                <span className="font-medium">{selectedNcr.detectedBy}</span>
              </div>
            </div>
            <div className="rounded-xl border border-[#EDE5E0] bg-[#FCF7F3] p-4 space-y-2 text-[12.5px]">
              <div className="font-semibold text-[#650B1B]">Defect Description</div>
              <p className="text-[#374151]">{selectedNcr.defectDescription}</p>
              {selectedNcr.rootCause && (
                <>
                  <div className="font-semibold text-[#650B1B] pt-2">Root Cause Analysis</div>
                  <p className="text-[#374151]">{selectedNcr.rootCause}</p>
                </>
              )}
              {selectedNcr.correctiveAction && (
                <>
                  <div className="font-semibold text-[#650B1B] pt-2">Corrective Action</div>
                  <p className="text-[#374151]">{selectedNcr.correctiveAction}</p>
                </>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* Record QC Modal */}
      <Modal open={qcOpen} onClose={() => setQcOpen(false)} title="Record Quality Inspection" size="md">
        <form onSubmit={(e) => void handleRecordQC(e)} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Inspection Type" required>
              <select
                value={qcForm.type}
                onChange={(e) =>
                  setQcForm({ ...qcForm, type: e.target.value as 'In-Process QC' | 'Final QC' })
                }
                className={inputCls}
              >
                <option value="In-Process QC">In-Process QC</option>
                <option value="Final QC">Final QC</option>
              </select>
            </FormField>
            <FormField label="Batch" required>
              <select
                value={qcForm.batchId}
                onChange={(e) => setQcForm({ ...qcForm, batchId: e.target.value })}
                className={inputCls}
              >
                {(data?.batches || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchCode} — {b.productName}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Input Qty" required>
              <input
                type="number"
                min={1}
                value={qcForm.inputQuantity}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setQcForm({ ...qcForm, inputQuantity: v, acceptedQuantity: v, rejectedQuantity: 0 });
                }}
                className={inputCls}
              />
            </FormField>
            <FormField label="Stage" required>
              <input
                value={qcForm.stage}
                onChange={(e) => setQcForm({ ...qcForm, stage: e.target.value })}
                className={inputCls}
              />
            </FormField>
            <FormField label="Accepted Qty" required>
              <input
                type="number"
                min={0}
                value={qcForm.acceptedQuantity}
                onChange={(e) =>
                  setQcForm({ ...qcForm, acceptedQuantity: Number(e.target.value) })
                }
                className={inputCls}
              />
            </FormField>
            <FormField label="Rejected Qty" required>
              <input
                type="number"
                min={0}
                value={qcForm.rejectedQuantity}
                onChange={(e) =>
                  setQcForm({ ...qcForm, rejectedQuantity: Number(e.target.value) })
                }
                className={inputCls}
              />
            </FormField>
          </div>
          <label className="flex items-center gap-2 text-[12.5px] cursor-pointer">
            <input
              type="checkbox"
              checked={qcForm.checklistPassed}
              onChange={(e) => setQcForm({ ...qcForm, checklistPassed: e.target.checked })}
            />
            <span>AQL inspection checklist & safety pull test passed</span>
          </label>
          <FormField label="Remarks">
            <input
              value={qcForm.remarks}
              onChange={(e) => setQcForm({ ...qcForm, remarks: e.target.value })}
              className={inputCls}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setQcOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Submit Inspection</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Raise NCR Modal */}
      <Modal
        open={ncrOpen}
        onClose={() => setNcrOpen(false)}
        title="Create Non-Conformance Report (NCR)"
        size="md"
      >
        <form onSubmit={(e) => void handleCreateNCR(e)} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Batch" required>
              <select
                value={ncrForm.batchId}
                onChange={(e) => setNcrForm({ ...ncrForm, batchId: e.target.value })}
                className={inputCls}
              >
                {(data?.batches || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchCode}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Defective Qty" required>
              <input
                type="number"
                min={1}
                value={ncrForm.defectiveQuantity}
                onChange={(e) =>
                  setNcrForm({ ...ncrForm, defectiveQuantity: Number(e.target.value) })
                }
                className={inputCls}
              />
            </FormField>
            <FormField label="Defect Category" required>
              <select
                value={ncrForm.defectCategory}
                onChange={(e) => setNcrForm({ ...ncrForm, defectCategory: e.target.value })}
                className={inputCls}
              >
                {defects.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Severity" required>
              <select
                value={ncrForm.severity}
                onChange={(e) =>
                  setNcrForm({
                    ...ncrForm,
                    severity: e.target.value as 'Low' | 'Medium' | 'High' | 'Critical',
                  })
                }
                className={inputCls}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </FormField>
            <FormField label="Detection Stage" required>
              <input
                value={ncrForm.detectionStage}
                onChange={(e) => setNcrForm({ ...ncrForm, detectionStage: e.target.value })}
                className={inputCls}
              />
            </FormField>
            <FormField label="Originating Stage (if known)">
              <select
                value={ncrForm.originatingStage}
                onChange={(e) =>
                  setNcrForm({
                    ...ncrForm,
                    originatingStage: e.target.value as StageName | 'Unknown',
                  })
                }
                className={inputCls}
              >
                <option value="Unknown">Unknown (Investigate)</option>
                <option value="Molding">Molding</option>
                <option value="Pre-Assembly">Pre-Assembly</option>
                <option value="Welding">Welding</option>
                <option value="Printing">Printing</option>
              </select>
            </FormField>
          </div>
          <FormField label="Defect Description" required>
            <textarea
              required
              rows={2}
              value={ncrForm.defectDescription}
              onChange={(e) => setNcrForm({ ...ncrForm, defectDescription: e.target.value })}
              className={inputCls}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setNcrOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Raise NCR</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Create Targeted Rework Order Modal */}
      <Modal
        open={Boolean(rwTargetNcr)}
        onClose={() => setRwTargetNcr(null)}
        title={`Authorize Rework Order — ${rwTargetNcr?.ncrNumber || ''}`}
        subtitle={`Batch ${rwTargetNcr?.batchCode || ''} · Affected qty: ${rwTargetNcr?.defectiveQuantity || 0} pcs`}
        size="md"
      >
        <form onSubmit={(e) => void handleCreateRework(e)} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Identified Originating Stage" required>
              <select
                value={rwForm.originatingStage}
                onChange={(e) => {
                  const st = e.target.value as StageName;
                  const routeMap: Record<StageName, StageName[]> = {
                    Molding: ['Molding', 'Pre-Assembly', 'Welding', 'Printing'],
                    'Pre-Assembly': ['Pre-Assembly', 'Welding', 'Printing'],
                    Welding: ['Welding', 'Printing'],
                    Printing: ['Printing'],
                  };
                  setRwForm({ ...rwForm, originatingStage: st, reworkRoute: routeMap[st] });
                }}
                className={inputCls}
              >
                <option value="Molding">Molding</option>
                <option value="Pre-Assembly">Pre-Assembly</option>
                <option value="Welding">Welding</option>
                <option value="Printing">Printing</option>
              </select>
            </FormField>
            <FormField label="Priority" required>
              <select
                value={rwForm.priority}
                onChange={(e) =>
                  setRwForm({
                    ...rwForm,
                    priority: e.target.value as 'Low' | 'Medium' | 'High' | 'Urgent',
                  })
                }
                className={inputCls}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </FormField>
            <FormField label="Assigned Supervisor" required>
              <input
                value={rwForm.assignedSupervisor}
                onChange={(e) => setRwForm({ ...rwForm, assignedSupervisor: e.target.value })}
                className={inputCls}
              />
            </FormField>
            <FormField label="Due Date" required>
              <input
                type="date"
                value={rwForm.dueDate}
                onChange={(e) => setRwForm({ ...rwForm, dueDate: e.target.value })}
                className={inputCls}
              />
            </FormField>
          </div>
          <div className="rounded-lg bg-[#FCF7F3] border border-[#EDE5E0] p-3 text-[12px]">
            <strong>Rework Route:</strong> {rwForm.reworkRoute.join(' → ')} → Mandatory Re-Inspection
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setRwTargetNcr(null)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Approve & Route Rework</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Complete Rework Operation Modal */}
      <Modal
        open={Boolean(opTarget)}
        onClose={() => setOpTarget(null)}
        title={`Complete Rework Stage — ${opTarget?.op.stage || ''}`}
        subtitle={`${opTarget?.rw.reworkCode || ''} · Input: ${opTarget?.op.inputQuantity || 0} pcs`}
        size="md"
      >
        <form onSubmit={(e) => void handleCompleteReworkOp(e)} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Accepted Qty" required>
              <input
                type="number"
                min={0}
                value={opForm.acceptedQuantity}
                onChange={(e) =>
                  setOpForm({ ...opForm, acceptedQuantity: Number(e.target.value) })
                }
                className={inputCls}
              />
            </FormField>
            <FormField label="Rejected / Scrap Qty" required>
              <input
                type="number"
                min={0}
                value={opForm.rejectedQuantity}
                onChange={(e) =>
                  setOpForm({ ...opForm, rejectedQuantity: Number(e.target.value) })
                }
                className={inputCls}
              />
            </FormField>
          </div>
          <FormField label="Verification Remarks">
            <input
              value={opForm.remarks}
              onChange={(e) => setOpForm({ ...opForm, remarks: e.target.value })}
              className={inputCls}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setOpTarget(null)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Sign Off Stage</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
