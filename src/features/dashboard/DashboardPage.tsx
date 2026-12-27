import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Box,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Cog,
  Factory,
  History,
  ListTodo,
  Package,
  Plus,
  RefreshCcw,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  DashboardSummary,
  DispatchOrder,
  NonConformanceReport,
  ProcurementOrder,
  ProductionBatch,
  PurchaseOrder,
  QualityInspection,
  RawMaterial,
  ReworkOrder,
  StageName,
  StorageRecord,
  Supplier,
} from '../../types/domain';
import { apiRequest } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { PageBanner } from '../../components/ui/PageBanner';
import { SummaryCard, type SummaryTone } from '../../components/ui/SummaryCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { WorkflowStepper } from '../../components/ui/WorkflowStepper';
import { PageHeader } from '../../components/ui/ErpPrimitives';
import { PrimaryButton } from '../../components/ui/FormControls';

interface KpiSpec {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  tone: SummaryTone;
  subtitle?: string;
  onClick?: () => void;
}

interface TaskSpec {
  id: string;
  title: string;
  meta: string;
  status: string;
  to: string;
}

interface AlertSpec {
  id: string;
  title: string;
  detail: string;
  severity: 'High' | 'Medium' | 'Low';
  to: string;
}

interface DashboardBundle {
  summary: DashboardSummary;
  purchaseOrders: PurchaseOrder[];
  batches: ProductionBatch[];
  rawMaterials: RawMaterial[];
  suppliers: Supplier[];
  procurementOrders: ProcurementOrder[];
  inspections: QualityInspection[];
  ncrs: NonConformanceReport[];
  reworkOrders: ReworkOrder[];
  storageRecords: StorageRecord[];
  dispatches: DispatchOrder[];
}

export function DashboardPage() {
  const { currentUser, refreshTick } = useApp();
  const navigate = useNavigate();
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('7d');
  const [bundle, setBundle] = useState<DashboardBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      apiRequest<DashboardSummary>(`/dashboard?range=${range}`),
      apiRequest<{ purchaseOrders: PurchaseOrder[] }>('/purchase-orders'),
      apiRequest<{ batches: ProductionBatch[] }>('/batches'),
      apiRequest<{
        rawMaterials: RawMaterial[];
        suppliers: Supplier[];
        procurementOrders: ProcurementOrder[];
      }>('/procurement/overview'),
      apiRequest<{
        inspections: QualityInspection[];
        ncrs: NonConformanceReport[];
        reworkOrders: ReworkOrder[];
        storageRecords: StorageRecord[];
      }>('/quality/overview'),
      apiRequest<{ dispatches: DispatchOrder[] }>('/dispatch/overview'),
    ])
      .then(([dash, po, bat, proc, qual, disp]) => {
        if (!active) return;
        setBundle({
          summary: dash.data,
          purchaseOrders: po.data.purchaseOrders,
          batches: bat.data.batches,
          rawMaterials: proc.data.rawMaterials,
          suppliers: proc.data.suppliers,
          procurementOrders: proc.data.procurementOrders,
          inspections: qual.data.inspections,
          ncrs: qual.data.ncrs,
          reworkOrders: qual.data.reworkOrders,
          storageRecords: qual.data.storageRecords,
          dispatches: disp.data.dispatches,
        });
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, refreshTick]);

  const role = currentUser.roleId;

  // Derived real metrics per role
  const pendingPOs = bundle?.purchaseOrders.filter((p) => ['Draft', 'Submitted', 'Under Review'].includes(p.status)) || [];
  const activeBatches = bundle?.batches.filter((b) => b.status === 'In Progress' || b.status === 'Pending') || [];
  const delayedOrHoldBatches = bundle?.batches.filter((b) => b.qualityHold || b.status === 'On Hold' || b.status === 'Rework Required') || [];
  const pendingStageOps = bundle?.batches.reduce(
    (s, b) => s + b.stageRuns.filter((sr) => sr.status === 'Pending' || sr.status === 'In Progress').length,
    0
  ) || 0;

  const lowStockMats = bundle?.rawMaterials.filter((m) => m.currentStock <= m.minimumStock) || [];
  const pendingProcOrders = bundle?.procurementOrders.filter((o) => o.status !== 'Received' && o.status !== 'Cancelled') || [];
  const requisitions = bundle?.procurementOrders.filter((o) => o.status === 'Requisition' || o.status === 'Ordered') || [];

  const pendingInspections = bundle?.batches.filter((b) => b.currentStage === 'In-Process QC' || b.currentStage === 'Storage').length || 0;
  const passedInspections = bundle?.inspections.filter((q) => q.result === 'Passed').length || 0;
  const failedInspections = bundle?.inspections.filter((q) => q.result === 'Rejected').length || 0;
  const openReworks = bundle?.reworkOrders.filter((r) => r.status !== 'Completed') || [];
  const openNcrs = bundle?.ncrs.filter((n) => n.status !== 'Closed') || [];

  const totalStoredUnits = bundle?.storageRecords.reduce((s, r) => s + r.quantity, 0) || 0;
  const availableFGUnits = bundle?.storageRecords.reduce((s, r) => s + (r.qcEligible ? Math.max(0, r.quantity - r.dispatchedQuantity) : 0), 0) || 0;
  const pendingStorageBatches = bundle?.batches.filter((b) => b.currentStage === 'In-Process QC').length || 0;

  const readyToDispatch = bundle?.dispatches.filter((d) => d.status === 'Ready for Dispatch').length || 0;
  const pendingDispatches = bundle?.dispatches.filter((d) => ['Draft', 'Ready for Dispatch', 'Customer QC Pending'].includes(d.status)).length || 0;
  const dispatchedToday = bundle?.dispatches.filter((d) => d.dispatchDate >= '2026-12-22').length || 0;
  const rejectedDispatches = bundle?.dispatches.filter((d) => d.status === 'Customer Rejected').length || 0;

  const stagePercents: Partial<Record<StageName, number>> = {};
  bundle?.summary.stageProgress.forEach((s) => {
    stagePercents[s.stage] = s.completionPercent;
  });

  // Role configuration
  let title = 'Operations Dashboard';
  let description = 'Central overview of purchase orders, manufacturing, quality, storage, and dispatch.';
  let ctaLabel = 'Create Purchase Order';
  let ctaTo = '/demand-planning';
  let kpis: KpiSpec[] = [];
  let tasks: TaskSpec[] = [];
  let alerts: AlertSpec[] = [];

  if (role === 'production_manager' || role === 'production_supervisor' || role === 'factory_operator') {
    title = 'Production Dashboard';
    description = 'Monitor active production orders, daily output, pending floor operations, and stage holds.';
    ctaLabel = 'Create Production Plan';
    ctaTo = '/demand-planning';
    kpis = [
      { label: 'Active Production Orders', value: activeBatches.length, icon: <Factory className="w-5 h-5" />, tone: 'maroon', subtitle: 'In Progress & Pending', onClick: () => navigate('/manufacturing') },
      { label: 'Units Produced', value: bundle?.summary.kpis.producedQuantity ?? '—', icon: <Cog className="w-5 h-5" />, tone: 'green', subtitle: 'Accepted output', onClick: () => navigate('/manufacturing') },
      { label: 'Pending Operations', value: pendingStageOps, icon: <Clock className="w-5 h-5" />, tone: 'blue', subtitle: 'Open stage runs', onClick: () => navigate('/manufacturing') },
      { label: 'Holds / Delays', value: delayedOrHoldBatches.length, icon: <AlertTriangle className="w-5 h-5" />, tone: 'orange', subtitle: 'Rework or QA hold', onClick: () => navigate('/manufacturing') },
    ];
    tasks = activeBatches.slice(0, 4).map((b) => ({
      id: b.id,
      title: `${b.batchCode} — ${b.productName}`,
      meta: `Stage: ${b.currentStage} · ${b.plannedQuantity.toLocaleString()} pcs`,
      status: b.status,
      to: '/manufacturing',
    }));
    alerts = delayedOrHoldBatches.slice(0, 3).map((b) => ({
      id: b.id,
      title: `${b.batchCode} requires attention`,
      detail: b.qualityHold ? `Quality hold active on ${b.currentStage} stage.` : `Status: ${b.status}.`,
      severity: 'High',
      to: '/manufacturing',
    }));
  } else if (role === 'procurement_manager') {
    title = 'Procurement Dashboard';
    description = 'Track material requests, pending supplier orders, low-stock alerts, and active suppliers.';
    ctaLabel = 'Create Purchase Order';
    ctaTo = '/purchase-orders';
    kpis = [
      { label: 'Total Material Requests', value: requisitions.length, icon: <ClipboardList className="w-5 h-5" />, tone: 'blue', subtitle: 'Requisitions & ordered', onClick: () => navigate('/purchase-orders') },
      { label: 'Pending Purchase Orders', value: pendingProcOrders.length, icon: <ShoppingCart className="w-5 h-5" />, tone: 'maroon', subtitle: 'Awaiting receipt', onClick: () => navigate('/purchase-orders') },
      { label: 'Low Stock Materials', value: lowStockMats.length, icon: <AlertTriangle className="w-5 h-5" />, tone: 'red', subtitle: 'Below minimum level', onClick: () => navigate('/raw-materials') },
      { label: 'Active Suppliers', value: bundle?.suppliers.length ?? '—', icon: <Users className="w-5 h-5" />, tone: 'green', subtitle: 'Approved vendors', onClick: () => navigate('/suppliers') },
    ];
    tasks = pendingProcOrders.slice(0, 4).map((o) => ({
      id: o.id,
      title: `${o.orderNumber} — ${o.materialName}`,
      meta: `${o.supplierName} · Pending ${o.pendingQuantity.toLocaleString()} ${o.unit}`,
      status: o.status,
      to: '/purchase-orders',
    }));
    alerts = lowStockMats.map((m) => ({
      id: m.id,
      title: `Low stock: ${m.name}`,
      detail: `Current ${m.currentStock.toLocaleString()} ${m.unit} vs minimum ${m.minimumStock.toLocaleString()} ${m.unit}.`,
      severity: 'High',
      to: '/raw-materials',
    }));
  } else if (role === 'quality_manager' || role === 'qc_inspector') {
    title = 'Quality Control Dashboard';
    description = 'Oversee pending inspections, pass/fail rates, defect investigations, and rework orders.';
    ctaLabel = 'Start Inspection';
    ctaTo = '/quality-control';
    kpis = [
      { label: 'Pending Inspections', value: pendingInspections, icon: <ClipboardCheck className="w-5 h-5" />, tone: 'blue', subtitle: 'Batches in QC queue', onClick: () => navigate('/quality-control') },
      { label: 'Passed Inspections', value: passedInspections, icon: <CheckCircle2 className="w-5 h-5" />, tone: 'green', subtitle: 'Released batches', onClick: () => navigate('/quality-control') },
      { label: 'Failed Inspections', value: failedInspections, icon: <ShieldAlert className="w-5 h-5" />, tone: 'red', subtitle: 'Defects detected', onClick: () => navigate('/defect-reports') },
      { label: 'Open Rework Orders', value: openReworks.length, icon: <RefreshCcw className="w-5 h-5" />, tone: 'orange', subtitle: 'Stage-targeted rework', onClick: () => navigate('/rework-management') },
    ];
    tasks = openReworks.slice(0, 4).map((rw) => ({
      id: rw.id,
      title: `${rw.reworkCode} — ${rw.originalBatchCode}`,
      meta: `Stage: ${rw.originatingStage} · ${rw.affectedQuantity} pcs`,
      status: rw.status,
      to: '/rework-management',
    }));
    alerts = openNcrs.slice(0, 4).map((n) => ({
      id: n.id,
      title: `${n.ncrNumber}: ${n.defectCategory}`,
      detail: `${n.batchCode} · ${n.defectiveQuantity} pcs · Origin: ${n.originatingStage}.`,
      severity: n.severity === 'Critical' || n.severity === 'High' ? 'High' : 'Medium',
      to: '/defect-reports',
    }));
  } else if (role === 'warehouse_manager') {
    title = 'Warehouse Dashboard';
    description = 'Manage finished-goods storage, available rack inventory, pending put-away, and stock alerts.';
    ctaLabel = 'View Inventory';
    ctaTo = '/inventory';
    kpis = [
      { label: 'Total Stored Units', value: totalStoredUnits, icon: <Warehouse className="w-5 h-5" />, tone: 'maroon', subtitle: 'Across all racks', onClick: () => navigate('/storage') },
      { label: 'Available Inventory', value: availableFGUnits, icon: <Boxes className="w-5 h-5" />, tone: 'green', subtitle: 'QC-eligible FG stock', onClick: () => navigate('/inventory') },
      { label: 'Pending Storage', value: pendingStorageBatches, icon: <Package className="w-5 h-5" />, tone: 'blue', subtitle: 'Awaiting put-away', onClick: () => navigate('/storage') },
      { label: 'Stock Alerts', value: lowStockMats.length, icon: <AlertTriangle className="w-5 h-5" />, tone: 'orange', subtitle: 'Raw materials low', onClick: () => navigate('/inventory') },
    ];
    tasks = (bundle?.storageRecords || [])
      .filter((s) => s.status === 'Quality Hold' || s.status === 'Stored')
      .slice(0, 4)
      .map((s) => ({
        id: s.id,
        title: `Rack ${s.rack} — ${s.batchCode}`,
        meta: `${s.productName} · ${(s.quantity - s.dispatchedQuantity).toLocaleString()} pcs`,
        status: s.status,
        to: '/storage',
      }));
    alerts = lowStockMats.map((m) => ({
      id: m.id,
      title: `Raw material low: ${m.code}`,
      detail: `${m.name} at ${m.currentStock.toLocaleString()} ${m.unit} (min ${m.minimumStock.toLocaleString()}).`,
      severity: 'Medium',
      to: '/inventory',
    }));
  } else if (role === 'dispatch_manager') {
    title = 'Dispatch Dashboard';
    description = 'Track eligible batches ready to ship, active dispatches, deliveries, and customer QC issues.';
    ctaLabel = 'Create Dispatch';
    ctaTo = '/dispatch';
    kpis = [
      { label: 'Ready to Dispatch', value: readyToDispatch, icon: <CheckCircle2 className="w-5 h-5" />, tone: 'green', subtitle: 'Cleared Final QC', onClick: () => navigate('/dispatch') },
      { label: 'Pending Dispatches', value: pendingDispatches, icon: <Clock className="w-5 h-5" />, tone: 'blue', subtitle: 'Awaiting shipment/QC', onClick: () => navigate('/dispatch') },
      { label: 'Dispatched Today', value: dispatchedToday, icon: <Truck className="w-5 h-5" />, tone: 'maroon', subtitle: 'Scheduled & shipped', onClick: () => navigate('/delivery-history') },
      { label: 'Customer Issues', value: rejectedDispatches, icon: <AlertTriangle className="w-5 h-5" />, tone: 'orange', subtitle: 'Pending resolution', onClick: () => navigate('/delivery-history') },
    ];
    tasks = (bundle?.dispatches || [])
      .filter((d) => d.status !== 'Closed')
      .slice(0, 4)
      .map((d) => ({
        id: d.id,
        title: `${d.dispatchCode} — ${d.customerName}`,
        meta: `${d.batchCode} · ${d.dispatchQuantity.toLocaleString()} pcs`,
        status: d.status,
        to: '/dispatch',
      }));
    alerts = (bundle?.dispatches || [])
      .filter((d) => d.status === 'Customer Rejected')
      .map((d) => ({
        id: d.id,
        title: `${d.dispatchCode} has customer QC rejection`,
        detail: `${d.batchCode} requires NCR/rework closure before finalizing delivery.`,
        severity: 'High',
        to: '/delivery-history',
      }));
  } else {
    // Super Admin / Management Viewer
    title = 'Executive Dashboard';
    description = 'Unified view of orders, production throughput, quality compliance, and delivery status.';
    ctaLabel = 'Create Purchase Order';
    ctaTo = '/demand-planning';
    kpis = [
      { label: 'Purchase Orders', value: bundle?.summary.kpis.totalPOs ?? '—', icon: <ClipboardList className="w-5 h-5" />, tone: 'maroon', subtitle: `${pendingPOs.length} pending review`, onClick: () => navigate('/demand-planning') },
      { label: 'Production Batches', value: bundle?.summary.kpis.productionBatches ?? '—', icon: <Box className="w-5 h-5" />, tone: 'blue', subtitle: `${activeBatches.length} active`, onClick: () => navigate('/manufacturing') },
      { label: 'Produced Quantity', value: bundle?.summary.kpis.producedQuantity ?? '—', icon: <Cog className="w-5 h-5" />, tone: 'green', subtitle: `of ${(bundle?.summary.kpis.plannedQuantity ?? 0).toLocaleString()} planned`, onClick: () => navigate('/manufacturing') },
      { label: 'Quality Pass Rate', value: `${bundle?.summary.qualityOverview.passRate ?? 0}%`, icon: <ShieldCheck className="w-5 h-5" />, tone: 'purple', subtitle: `${openReworks.length} open rework`, onClick: () => navigate('/quality-control') },
      { label: 'Ready to Dispatch', value: readyToDispatch, icon: <Truck className="w-5 h-5" />, tone: 'orange', subtitle: `${lowStockMats.length} stock alerts`, onClick: () => navigate('/dispatch') },
    ];
    tasks = [
      ...pendingPOs.slice(0, 2).map((p) => ({
        id: p.id,
        title: `Review PO ${p.poNumber}`,
        meta: `${p.customerName} · Due ${p.deliveryDate}`,
        status: p.status,
        to: '/demand-planning',
      })),
      ...openReworks.slice(0, 2).map((r) => ({
        id: r.id,
        title: `Track Rework ${r.reworkCode}`,
        meta: `${r.originalBatchCode} · ${r.originatingStage} (${r.affectedQuantity} pcs)`,
        status: r.status,
        to: '/quality-control',
      })),
    ];
    alerts = [
      ...lowStockMats.slice(0, 2).map((m) => ({
        id: m.id,
        title: `Low stock: ${m.name}`,
        detail: `${m.currentStock.toLocaleString()} ${m.unit} available (minimum ${m.minimumStock.toLocaleString()}).`,
        severity: 'Medium' as const,
        to: '/procurement',
      })),
      ...openNcrs.slice(0, 2).map((n) => ({
        id: n.id,
        title: `Open NCR ${n.ncrNumber}`,
        detail: `${n.batchCode} · ${n.defectCategory} (${n.defectiveQuantity} pcs).`,
        severity: 'High' as const,
        to: '/quality-control',
      })),
    ];
  }

  return (
    <div className="space-y-5">
      {/* Standardized Page Header with role-specific primary CTA */}
      <PageHeader
        title={title}
        description={description}
        actions={
          role !== 'management_viewer' && (
            <PrimaryButton onClick={() => navigate(ctaTo)}>
              <Plus className="w-4 h-4" />
              {ctaLabel}
            </PrimaryButton>
          )
        }
      />

      {/* Branded Hero Strip on Executive Dashboard only to preserve visual identity without clutter */}
      {(role === 'super_admin' || role === 'management_viewer') && (
        <PageBanner
          title="Smarter Manufacturing. Greater Traceability."
          subtitle="Building joy, with quality and trust."
          imageSrc="/assets/images/hero-banner-art.png"
          heightClass="min-h-[126px]"
        />
      )}

      {error && (
        <div className="rounded-xl border border-[#F6CDD2] bg-[#FFF0F0] px-4 py-3 text-[13px] text-[#D92D3F]">
          {error}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          kpis.length === 5 ? 'xl:grid-cols-5' : 'lg:grid-cols-4'
        } gap-3.5`}
      >
        {kpis.map((kpi) => (
          <SummaryCard
            key={kpi.label}
            tone={kpi.tone}
            icon={kpi.icon}
            value={loading && !bundle ? '—' : kpi.value}
            label={kpi.label}
            subtitle={kpi.subtitle}
            onClick={kpi.onClick}
          />
        ))}
      </div>

      {/* Role-specific Tasks + Important Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-7 erp-card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <ListTodo className="w-5 h-5 text-[#8F1025]" />
              <h3 className="text-[15.5px] font-semibold text-[#202124]">Pending Tasks</h3>
            </div>
            <span className="text-[12px] text-[#6B7280] tabular-nums">{tasks.length} items</span>
          </div>

          {tasks.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-8 text-[13px] text-[#6B7280]">
              All caught up — no pending tasks for this role.
            </div>
          ) : (
            <div className="divide-y divide-[#F2EAE5]">
              {tasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => navigate(task.to)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FFF9F4] rounded-lg px-2 -mx-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-[#202124] truncate">{task.title}</div>
                    <div className="text-[11.5px] text-[#6B7280] mt-0.5 truncate">{task.meta}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={task.status} compact />
                    <ArrowRight className="w-4 h-4 text-[#9CA3AF]" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-5 erp-card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-[#D97706]" />
              <h3 className="text-[15.5px] font-semibold text-[#202124]">Important Alerts</h3>
            </div>
            <span className="text-[12px] text-[#6B7280] tabular-nums">{alerts.length} active</span>
          </div>

          {alerts.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-8 text-[13px] text-[#16834A]">
              No critical alerts right now.
            </div>
          ) : (
            <div className="space-y-2.5">
              {alerts.map((al) => (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => navigate(al.to)}
                  className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                    al.severity === 'High'
                      ? 'border-[#F5CDD2] bg-[#FFF5F5] hover:bg-[#FEECEC]'
                      : 'border-[#F6DEB9] bg-[#FFF9EF] hover:bg-[#FFF3DF]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-[#202124] truncate">{al.title}</span>
                    <StatusBadge status={al.severity} compact />
                  </div>
                  <p className="text-[11.5px] text-[#4B5563] mt-1 leading-snug">{al.detail}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Focused Operational Chart & Progress (shown cleanly to Super Admin & Production Manager) */}
      {(role === 'super_admin' || role === 'production_manager' || role === 'management_viewer') && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <div className="xl:col-span-7 erp-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-[#8F1025]" />
                <h3 className="text-[15.5px] font-semibold text-[#202124]">Production Overview</h3>
              </div>
              <select
                value={range}
                onChange={(e) => setRange(e.target.value as '7d' | '30d' | '90d')}
                className="rounded-lg border border-[#E5DBD6] bg-[#FFFDFB] px-2.5 py-1.5 text-[12px] font-medium text-[#374151]"
                aria-label="Production overview range"
              >
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="90d">Last 3 Months</option>
              </select>
            </div>
            <div className="h-[210px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={bundle?.summary.productionTrend || []} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFE6E0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: '#6B7280', fontSize: 11.5 }} axisLine={{ stroke: '#E9E1DD' }} tickLine={false} />
                  <YAxis tick={{ fill: '#6B7280', fontSize: 11.5 }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${Math.round(v / 1000)}K`} />
                  <Tooltip formatter={(val: unknown) => `${Number(val).toLocaleString()} pcs`} />
                  <Bar dataKey="produced" name="Produced Qty" fill="#8F1025" radius={[5, 5, 0, 0]} maxBarSize={36} />
                  <Line type="monotone" dataKey="planned" name="Planned Qty" stroke="#F59E0B" strokeWidth={2.5} dot={{ r: 4, fill: '#F59E0B' }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="xl:col-span-5 erp-card p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Factory className="w-5 h-5 text-[#8F1025]" />
                <h3 className="text-[15.5px] font-semibold text-[#202124]">Manufacturing Stage Progress</h3>
              </div>
              <p className="text-[12px] text-[#6B7280] mb-4">
                Select any stage to jump directly to filtered production orders.
              </p>
              <WorkflowStepper
                productType="assembly"
                stagePercents={stagePercents}
                onStageClick={(stage) => navigate(`/manufacturing?stage=${encodeURIComponent(stage)}`)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Recent Activities */}
      <div className="erp-card p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-[#8F1025]" />
            <h3 className="text-[15.5px] font-semibold text-[#202124]">Recent Activities</h3>
          </div>
          {role === 'super_admin' && (
            <button
              type="button"
              onClick={() => navigate('/settings?tab=audit')}
              className="text-[12px] font-medium text-[#8F1025] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              View Audit Log <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="divide-y divide-[#F4ECE7]">
          {(bundle?.summary.recentActivities || []).slice(0, 5).map((act) => (
            <div key={act.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
              <span className="text-[#202124]">{act.summary}</span>
              <span className="text-[11.5px] text-[#6B7280] tabular-nums whitespace-nowrap">
                {act.module} · {new Date(act.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
