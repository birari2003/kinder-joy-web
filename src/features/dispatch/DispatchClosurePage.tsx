import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Plus,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type { CustomerQualityReport, DispatchOrder } from '../../types/domain';
import { apiRequest, makeIdempotencyKey } from '../../services/api';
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

export type DispatchTabKey = 'dispatches' | 'eligibility' | 'customer-qc';

interface EligibleBatch {
  batchId: string;
  batchCode: string;
  poId: string;
  poNumber: string;
  productName: string;
  stagesComplete: boolean;
  finalQcPassed: boolean;
  qualityHold: boolean;
  storedAvailable: number;
  eligible: boolean;
}

interface DispatchOverview {
  dispatches: DispatchOrder[];
  customerReports: CustomerQualityReport[];
  eligibleBatches: EligibleBatch[];
}

export function DispatchClosurePage({
  defaultTab = 'dispatches',
  title = 'Dispatch',
  description = 'Validate dispatch eligibility, record shipments to Ferrero Rocher, log customer QC, and close deliveries.',
}: {
  defaultTab?: DispatchTabKey;
  title?: string;
  description?: string;
}) {
  const { can, pushToast, refreshTick, triggerRefresh } = useApp();
  const [tab, setTab] = useState<DispatchTabKey>(defaultTab);
  const [data, setData] = useState<DispatchOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedDispatch, setSelectedDispatch] = useState<DispatchOrder | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [dispForm, setDispForm] = useState({
    batchId: '',
    dispatchQuantity: 1000,
    dispatchDate: '2026-12-23',
    transporter: 'SafeLine Express Logistics',
    vehicleNumber: 'MH-12-TR-7741',
    invoiceRef: 'INV-2026-905',
    remarks: '',
  });

  const [cqcTarget, setCqcTarget] = useState<DispatchOrder | null>(null);
  const [cqcForm, setCqcForm] = useState({
    customerReference: '',
    inspectedQuantity: 0,
    acceptedQuantity: 0,
    rejectedQuantity: 0,
    defectCategory: 'Improper Welding',
    defectDetails: '',
    customerRemarks: '',
    autoCreateNcr: true,
  });

  useEffect(() => {
    setTab(defaultTab);
    setSearch('');
    setStatusFilter('all');
  }, [defaultTab]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<DispatchOverview>('/dispatch/overview');
      setData(res.data);
      const firstEligible = res.data.eligibleBatches.find((b) => b.eligible)?.batchId || '';
      if (firstEligible) setDispForm((f) => ({ ...f, batchId: f.batchId || firstEligible }));
    } catch (err) {
      pushToast({
        title: 'Unable to load dispatch data',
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

  const handleCreateDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/dispatch', {
        method: 'POST',
        idempotencyKey: makeIdempotencyKey('disp'),
        body: JSON.stringify(dispForm),
      });
      pushToast({ title: res.message, type: 'success' });
      setCreateOpen(false);
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Dispatch blocked',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const handleCustomerQC = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cqcTarget) return;
    try {
      const res = await apiRequest(`/dispatch/${cqcTarget.id}/customer-qc`, {
        method: 'POST',
        body: JSON.stringify(cqcForm),
      });
      pushToast({ title: res.message, type: 'success' });
      setCqcTarget(null);
      setSelectedDispatch(null);
      setTab('customer-qc');
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Customer QC error',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const handleCloseDelivery = async (disp: DispatchOrder) => {
    try {
      const res = await apiRequest(`/dispatch/${disp.id}/close`, { method: 'POST' });
      pushToast({ title: res.message, type: 'success' });
      setSelectedDispatch(null);
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Closure failed',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const openCustomerQcFor = (d: DispatchOrder) => {
    setCqcTarget(d);
    setCqcForm({
      customerReference: `FERR-QC-${Date.now().toString().slice(-4)}`,
      inspectedQuantity: d.dispatchQuantity,
      acceptedQuantity: d.dispatchQuantity,
      rejectedQuantity: 0,
      defectCategory: 'Improper Welding',
      defectDetails: '',
      customerRemarks: '',
      autoCreateNcr: true,
    });
  };

  const dispatches = data?.dispatches || [];
  const reports = data?.customerReports || [];
  const eligible = (data?.eligibleBatches || []).filter((b) => b.eligible);
  const custRejectedQty = reports.reduce((s, r) => s + r.rejectedQuantity, 0);

  const q = search.trim().toLowerCase();

  const filteredDispatches = useMemo(() => {
    return dispatches.filter((d) => {
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.dispatchCode.toLowerCase().includes(q) ||
        d.poNumber.toLowerCase().includes(q) ||
        d.batchCode.toLowerCase().includes(q) ||
        d.vehicleNumber.toLowerCase().includes(q) ||
        d.customerName.toLowerCase().includes(q)
      );
    });
  }, [dispatches, statusFilter, q]);

  const filteredEligible = useMemo(() => {
    return (data?.eligibleBatches || []).filter((b) => {
      if (statusFilter === 'eligible' && !b.eligible) return false;
      if (statusFilter === 'blocked' && b.eligible) return false;
      if (!q) return true;
      return (
        b.batchCode.toLowerCase().includes(q) ||
        b.poNumber.toLowerCase().includes(q) ||
        b.productName.toLowerCase().includes(q)
      );
    });
  }, [data?.eligibleBatches, statusFilter, q]);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.reportCode.toLowerCase().includes(q) ||
        r.customerReference.toLowerCase().includes(q) ||
        r.dispatchCode.toLowerCase().includes(q) ||
        r.batchCode.toLowerCase().includes(q)
      );
    });
  }, [reports, statusFilter, q]);

  const linkedReportForSelected = selectedDispatch
    ? reports.find((r) => r.dispatchId === selectedDispatch.id) || null
    : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title={title}
        description={description}
        actions={
          can('dispatch:manage') ? (
            <PrimaryButton onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" /> Create Dispatch
            </PrimaryButton>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <SummaryCard
          tone="blue"
          icon={<ShieldCheck className="w-5 h-5" />}
          value={eligible.length}
          label="Ready to Dispatch"
          subtitle="Cleared Final QC"
        />
        <SummaryCard
          tone="maroon"
          icon={<Truck className="w-5 h-5" />}
          value={dispatches.length}
          label="Total Dispatches"
          subtitle="Shipments logged"
        />
        <SummaryCard
          tone="red"
          icon={<AlertTriangle className="w-5 h-5" />}
          value={`${custRejectedQty} pcs`}
          label="Customer Rejected"
          subtitle="Linked to NCR"
        />
        <SummaryCard
          tone="green"
          icon={<CheckCircle2 className="w-5 h-5" />}
          value={dispatches.filter((d) => d.status === 'Closed').length}
          label="Closed Deliveries"
          subtitle="Accepted & closed"
        />
      </div>

      {/* Tabs + Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <SubTabBar<DispatchTabKey>
          tabs={[
            { key: 'dispatches', label: 'Dispatch Orders', count: dispatches.length },
            {
              key: 'eligibility',
              label: 'Eligibility Check',
              count: data?.eligibleBatches.length || 0,
            },
            { key: 'customer-qc', label: 'Delivery & Customer QC', count: reports.length },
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
              tab === 'dispatches'
                ? 'Search dispatch ID, PO, vehicle...'
                : tab === 'eligibility'
                  ? 'Search batch or product...'
                  : 'Search report ID or batch...'
            }
            className="w-56 sm:w-64"
          />
          {tab === 'dispatches' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-[8px] border border-[#E6DCD7] bg-[#FFFDFB] px-3 py-2 text-[12.5px] text-[#374151]"
            >
              <option value="all">All Statuses</option>
              <option value="Ready for Dispatch">Ready for Dispatch</option>
              <option value="Dispatched">Dispatched</option>
              <option value="Customer QC Pending">Customer QC Pending</option>
              <option value="Customer Accepted">Customer Accepted</option>
              <option value="Customer Rejected">Customer Rejected</option>
              <option value="Closed">Closed</option>
            </select>
          )}
          {tab === 'eligibility' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-[8px] border border-[#E6DCD7] bg-[#FFFDFB] px-3 py-2 text-[12.5px] text-[#374151]"
            >
              <option value="all">All Batches</option>
              <option value="eligible">Eligible Only</option>
              <option value="blocked">On Hold / Ineligible</option>
            </select>
          )}
          {tab === 'customer-qc' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-[8px] border border-[#E6DCD7] bg-[#FFFDFB] px-3 py-2 text-[12.5px] text-[#374151]"
            >
              <option value="all">All Statuses</option>
              <option value="Pending Resolution">Pending Resolution</option>
              <option value="Under Rework">Under Rework</option>
              <option value="Resolved">Resolved</option>
              <option value="Closed">Closed</option>
            </select>
          )}
        </div>
      </div>

      {tab === 'dispatches' && (
        <div className="erp-card p-5">
          <div className="mb-3">
            <h3 className="text-[15.5px] font-semibold text-[#202124]">
              Dispatch Orders & Tracking
            </h3>
            <p className="text-[12px] text-[#6B7280]">
              Click any dispatch row to inspect shipment details, customer QC status, and linked NCRs.
            </p>
          </div>
          <DataTable
            data={filteredDispatches}
            keyExtractor={(d) => d.id}
            loading={loading}
            onRowClick={(d) => setSelectedDispatch(d)}
            columns={[
              {
                key: 'code',
                header: 'Dispatch ID',
                render: (d) => (
                  <span className="font-semibold text-[#650B1B] tabular-nums">
                    {d.dispatchCode}
                  </span>
                ),
              },
              {
                key: 'po',
                header: 'PO / Batch',
                render: (d) => (
                  <div>
                    <div className="font-medium tabular-nums">{d.batchCode}</div>
                    <div className="text-[11px] text-[#6B7280]">{d.poNumber}</div>
                  </div>
                ),
              },
              { key: 'cust', header: 'Customer', render: (d) => d.customerName },
              {
                key: 'qty',
                header: 'Quantity',
                align: 'right',
                render: (d) => (
                  <span className="tabular-nums font-medium">
                    {d.dispatchQuantity.toLocaleString()} pcs
                  </span>
                ),
              },
              {
                key: 'veh',
                header: 'Vehicle / Doc',
                render: (d) => (
                  <div>
                    <div className="text-[12.5px]">{d.vehicleNumber}</div>
                    <div className="text-[11px] text-[#6B7280]">{d.deliveryDocument}</div>
                  </div>
                ),
              },
              {
                key: 'date',
                header: 'Date',
                render: (d) => <span className="tabular-nums">{d.dispatchDate}</span>,
              },
              {
                key: 'st',
                header: 'Status',
                render: (d) => <StatusBadge status={d.status} compact />,
              },
              {
                key: 'act',
                header: 'Actions',
                align: 'center',
                render: (d) => (
                  <RowActionMenu
                    items={[
                      { label: 'View Details', onClick: () => setSelectedDispatch(d) },
                      {
                        label: 'Log Customer QC',
                        disabled: d.status === 'Closed' || !can('dispatch:manage'),
                        onClick: () => openCustomerQcFor(d),
                      },
                      {
                        label: 'Close Delivery',
                        disabled: d.status === 'Closed' || !can('dispatch:close'),
                        onClick: () => void handleCloseDelivery(d),
                      },
                    ]}
                  />
                ),
              },
            ]}
          />
        </div>
      )}

      {tab === 'eligibility' && (
        <div className="erp-card p-5 space-y-3">
          <div>
            <h3 className="text-[15.5px] font-semibold text-[#202124]">
              Automated Dispatch Eligibility Rules
            </h3>
            <p className="text-[12px] text-[#6B7280]">
              Requires all manufacturing stages completed, Final QC passed, no active quality hold, and available finished-goods rack stock.
            </p>
          </div>
          <DataTable
            data={filteredEligible}
            keyExtractor={(b) => b.batchId}
            loading={loading}
            columns={[
              {
                key: 'code',
                header: 'Batch',
                render: (b) => <span className="font-semibold tabular-nums">{b.batchCode}</span>,
              },
              {
                key: 'po',
                header: 'PO / Product',
                render: (b) => `${b.poNumber} · ${b.productName}`,
              },
              {
                key: 'st',
                header: 'Stages Complete',
                render: (b) => <StatusBadge status={b.stagesComplete ? 'Passed' : 'Pending'} compact />,
              },
              {
                key: 'qc',
                header: 'Final QC',
                render: (b) => <StatusBadge status={b.finalQcPassed ? 'Passed' : 'Pending'} compact />,
              },
              {
                key: 'hold',
                header: 'Quality Hold',
                render: (b) => (
                  <StatusBadge status={b.qualityHold ? 'Quality Hold' : 'Active'} compact />
                ),
              },
              {
                key: 'avail',
                header: 'FG Stock',
                align: 'right',
                render: (b) => (
                  <span className="tabular-nums">{b.storedAvailable.toLocaleString()} pcs</span>
                ),
              },
              {
                key: 'elig',
                header: 'Dispatch Status',
                render: (b) => <StatusBadge status={b.eligible ? 'Approved' : 'On Hold'} compact />,
              },
            ]}
          />
        </div>
      )}

      {tab === 'customer-qc' && (
        <div className="erp-card p-5">
          <div className="flex items-center gap-2 mb-3">
            <ClipboardList className="w-5 h-5 text-[#8F1025]" />
            <h3 className="text-[15.5px] font-semibold text-[#202124]">
              Ferrero Customer Quality Reports
            </h3>
          </div>
          <DataTable
            data={filteredReports}
            keyExtractor={(r) => r.id}
            loading={loading}
            columns={[
              {
                key: 'code',
                header: 'Report ID',
                render: (r) => (
                  <span className="font-semibold text-[#650B1B] tabular-nums">{r.reportCode}</span>
                ),
              },
              { key: 'ref', header: 'Customer Ref', render: (r) => r.customerReference },
              {
                key: 'disp',
                header: 'Dispatch / Batch',
                render: (r) => `${r.dispatchCode} · ${r.batchCode}`,
              },
              {
                key: 'qty',
                header: 'Accepted / Rejected',
                align: 'right',
                render: (r) => (
                  <span className="tabular-nums">
                    <span className="text-[#16834A] font-medium">{r.acceptedQuantity}</span>
                    {' / '}
                    <span className={r.rejectedQuantity > 0 ? 'text-[#D92D3F] font-medium' : 'text-[#6B7280]'}>
                      {r.rejectedQuantity}
                    </span>
                  </span>
                ),
              },
              { key: 'def', header: 'Defect', render: (r) => r.defectCategory },
              {
                key: 'ncr',
                header: 'Linked NCR',
                render: (r) => (
                  <span className="font-mono text-[12px] text-[#8F1025]">
                    {r.linkedNcrNumber || '—'}
                  </span>
                ),
              },
              {
                key: 'st',
                header: 'Status',
                render: (r) => <StatusBadge status={r.status} compact />,
              },
            ]}
          />
        </div>
      )}

      {/* Dispatch Detail Drawer */}
      <DetailDrawer
        open={Boolean(selectedDispatch)}
        onClose={() => setSelectedDispatch(null)}
        title={selectedDispatch?.dispatchCode || ''}
        subtitle={
          selectedDispatch
            ? `${selectedDispatch.customerName} · Batch ${selectedDispatch.batchCode}`
            : ''
        }
        badge={
          selectedDispatch ? <StatusBadge status={selectedDispatch.status} compact /> : undefined
        }
        headerActions={
          selectedDispatch && selectedDispatch.status !== 'Closed' ? (
            <div className="flex items-center gap-2">
              {can('dispatch:manage') && (
                <SecondaryButton onClick={() => openCustomerQcFor(selectedDispatch)}>
                  Log Customer QC
                </SecondaryButton>
              )}
              {can('dispatch:close') && (
                <PrimaryButton onClick={() => void handleCloseDelivery(selectedDispatch)}>
                  Close Delivery
                </PrimaryButton>
              )}
            </div>
          ) : undefined
        }
      >
        {selectedDispatch && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#EDE5E0] bg-white p-4 space-y-2.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Purchase Order</span>
                <span className="font-medium tabular-nums">{selectedDispatch.poNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Product</span>
                <span className="font-medium">{selectedDispatch.productName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Dispatch Quantity</span>
                <span className="font-semibold tabular-nums">
                  {selectedDispatch.dispatchQuantity.toLocaleString()} pcs
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Dispatch Date</span>
                <span className="tabular-nums">{selectedDispatch.dispatchDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Transporter</span>
                <span>{selectedDispatch.transporter}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Vehicle Number</span>
                <span className="font-mono font-medium">{selectedDispatch.vehicleNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Invoice / Delivery Doc</span>
                <span className="font-mono text-[12px]">
                  {selectedDispatch.invoiceRef} / {selectedDispatch.deliveryDocument}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Authorized By</span>
                <span>{selectedDispatch.authorizedBy}</span>
              </div>
            </div>

            <div className="rounded-xl border border-[#EDE5E0] bg-[#FCF7F3] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-[13.5px] font-semibold text-[#650B1B]">
                  Customer Quality Check Report
                </h4>
                {linkedReportForSelected && (
                  <StatusBadge status={linkedReportForSelected.status} compact />
                )}
              </div>
              {linkedReportForSelected ? (
                <div className="space-y-1.5 text-[12.5px] text-[#374151]">
                  <div>
                    Ref: <strong>{linkedReportForSelected.customerReference}</strong> ({linkedReportForSelected.reportCode})
                  </div>
                  <div className="tabular-nums">
                    Accepted: <strong className="text-[#16834A]">{linkedReportForSelected.acceptedQuantity}</strong> · Rejected: <strong className="text-[#D92D3F]">{linkedReportForSelected.rejectedQuantity}</strong>
                  </div>
                  {linkedReportForSelected.linkedNcrNumber && (
                    <div>
                      Linked NCR: <span className="font-mono font-semibold text-[#8F1025]">{linkedReportForSelected.linkedNcrNumber}</span>
                    </div>
                  )}
                  {linkedReportForSelected.customerRemarks && (
                    <p className="text-[#6B7280] italic pt-1">
                      {linkedReportForSelected.customerRemarks}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-[12.5px] text-[#6B7280]">
                  No customer quality report has been logged for this shipment yet.
                </p>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* Create Dispatch Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Authorize & Create Dispatch"
        subtitle="Only batches meeting all eligibility rules can be dispatched."
        size="md"
      >
        <form onSubmit={(e) => void handleCreateDispatch(e)} className="space-y-3.5">
          <FormField label="Eligible Batch" required>
            <select
              value={dispForm.batchId}
              onChange={(e) => setDispForm({ ...dispForm, batchId: e.target.value })}
              className={inputCls}
            >
              <option value="">Select eligible batch...</option>
              {(data?.eligibleBatches || []).map((b) => (
                <option key={b.batchId} value={b.batchId} disabled={!b.eligible}>
                  {b.batchCode} ({b.storedAvailable} pcs) {!b.eligible ? '— Ineligible' : ''}
                </option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Dispatch Quantity" required>
              <input
                type="number"
                min={1}
                required
                value={dispForm.dispatchQuantity}
                onChange={(e) =>
                  setDispForm({ ...dispForm, dispatchQuantity: Number(e.target.value) })
                }
                className={inputCls}
              />
            </FormField>
            <FormField label="Dispatch Date" required>
              <input
                type="date"
                required
                value={dispForm.dispatchDate}
                onChange={(e) => setDispForm({ ...dispForm, dispatchDate: e.target.value })}
                className={inputCls}
              />
            </FormField>
            <FormField label="Transporter" required>
              <input
                required
                value={dispForm.transporter}
                onChange={(e) => setDispForm({ ...dispForm, transporter: e.target.value })}
                className={inputCls}
              />
            </FormField>
            <FormField label="Vehicle Number" required>
              <input
                required
                value={dispForm.vehicleNumber}
                onChange={(e) => setDispForm({ ...dispForm, vehicleNumber: e.target.value })}
                className={inputCls}
              />
            </FormField>
          </div>
          <FormField label="Invoice Reference" required>
            <input
              required
              value={dispForm.invoiceRef}
              onChange={(e) => setDispForm({ ...dispForm, invoiceRef: e.target.value })}
              className={inputCls}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setCreateOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Authorize Dispatch</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Customer QC Modal */}
      <Modal
        open={Boolean(cqcTarget)}
        onClose={() => setCqcTarget(null)}
        title={`Log Customer QC — ${cqcTarget?.dispatchCode || ''}`}
        subtitle={`Batch ${cqcTarget?.batchCode || ''} · Dispatched: ${cqcTarget?.dispatchQuantity || 0} pcs`}
        size="md"
      >
        <form onSubmit={(e) => void handleCustomerQC(e)} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Customer Reference" required>
              <input
                required
                value={cqcForm.customerReference}
                onChange={(e) => setCqcForm({ ...cqcForm, customerReference: e.target.value })}
                className={inputCls}
              />
            </FormField>
            <FormField label="Inspected Qty" required>
              <input
                type="number"
                min={1}
                required
                value={cqcForm.inspectedQuantity}
                onChange={(e) =>
                  setCqcForm({ ...cqcForm, inspectedQuantity: Number(e.target.value) })
                }
                className={inputCls}
              />
            </FormField>
            <FormField label="Accepted Qty" required>
              <input
                type="number"
                min={0}
                required
                value={cqcForm.acceptedQuantity}
                onChange={(e) =>
                  setCqcForm({ ...cqcForm, acceptedQuantity: Number(e.target.value) })
                }
                className={inputCls}
              />
            </FormField>
            <FormField label="Rejected Qty" required>
              <input
                type="number"
                min={0}
                required
                value={cqcForm.rejectedQuantity}
                onChange={(e) =>
                  setCqcForm({ ...cqcForm, rejectedQuantity: Number(e.target.value) })
                }
                className={inputCls}
              />
            </FormField>
          </div>
          {cqcForm.rejectedQuantity > 0 && (
            <>
              <FormField label="Defect Category">
                <input
                  value={cqcForm.defectCategory}
                  onChange={(e) => setCqcForm({ ...cqcForm, defectCategory: e.target.value })}
                  className={inputCls}
                />
              </FormField>
              <FormField label="Defect Details">
                <input
                  value={cqcForm.defectDetails}
                  onChange={(e) => setCqcForm({ ...cqcForm, defectDetails: e.target.value })}
                  className={inputCls}
                />
              </FormField>
              <label className="flex items-center gap-2 text-[12px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={cqcForm.autoCreateNcr}
                  onChange={(e) => setCqcForm({ ...cqcForm, autoCreateNcr: e.target.checked })}
                />
                <span>Automatically raise NCR for investigation & targeted rework</span>
              </label>
            </>
          )}
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setCqcTarget(null)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Record Customer QC</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
