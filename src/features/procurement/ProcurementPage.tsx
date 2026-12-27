import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Box,
  ClipboardCheck,
  Layers,
  PackageCheck,
  Plus,
  ShoppingCart,
  Users,
} from 'lucide-react';
import type {
  BOM,
  InventoryTransaction,
  ProcurementOrder,
  ProductionPlan,
  RawMaterial,
  Supplier,
  SupplierMaterialLot,
} from '../../types/domain';
import { apiRequest, makeIdempotencyKey } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { SummaryCard } from '../../components/ui/SummaryCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { PageHeader, RowActionMenu } from '../../components/ui/ErpPrimitives';
import {
  FormField,
  PrimaryButton,
  SearchField,
  SecondaryButton,
  SubTabBar,
  inputCls,
} from '../../components/ui/FormControls';

export type ProcurementTabKey = 'materials' | 'suppliers' | 'availability' | 'orders' | 'ledger';

interface ProcurementData {
  rawMaterials: RawMaterial[];
  suppliers: Supplier[];
  boms: BOM[];
  supplierLots: SupplierMaterialLot[];
  procurementOrders: ProcurementOrder[];
  inventoryTransactions: InventoryTransaction[];
  productionPlans: ProductionPlan[];
}

export function ProcurementPage({
  defaultTab,
  title = 'Procurement',
  description = 'Manage raw materials, approved suppliers, BOM shortages, and supplier purchase orders.',
}: {
  defaultTab?: ProcurementTabKey;
  title?: string;
  description?: string;
}) {
  const { can, pushToast, refreshTick, triggerRefresh } = useApp();
  const [searchParams] = useSearchParams();
  const resolvedInitial = (defaultTab || (searchParams.get('tab') as ProcurementTabKey) || 'materials');

  const [tab, setTab] = useState<ProcurementTabKey>(resolvedInitial);
  const [data, setData] = useState<ProcurementData | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (defaultTab) setTab(defaultTab);
  }, [defaultTab]);

  // Modals
  const [newMatOpen, setNewMatOpen] = useState(false);
  const [matForm, setMatForm] = useState({
    code: '',
    name: '',
    category: 'Polymer Resin',
    unit: 'kg',
    minimumStock: 300,
    currentStock: 0,
    preferredSupplierId: 'sup-1',
    description: '',
  });

  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [orderForm, setOrderForm] = useState({
    supplierId: 'sup-1',
    materialId: 'mat-3',
    orderedQuantity: 500,
    expectedDeliveryDate: '2027-01-05',
    linkedPlanCode: '',
    remarks: '',
  });

  const [receiveTarget, setReceiveTarget] = useState<ProcurementOrder | null>(null);
  const [receiveForm, setReceiveForm] = useState({
    receivedQuantity: 0,
    lotNumber: '',
    storageLocation: 'RM-Zone-A / Rack 03',
    inspectionStatus: 'Passed' as 'Pending' | 'Passed' | 'Rejected',
    documentRef: '',
  });

  const [adjustTarget, setAdjustTarget] = useState<RawMaterial | null>(null);
  const [adjustForm, setAdjustForm] = useState({ quantityDelta: 0, notes: '' });

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<ProcurementData>('/procurement/overview');
      setData(res.data);
    } catch (err) {
      pushToast({
        title: 'Unable to load procurement data',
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

  const rawMaterials = data?.rawMaterials || [];
  const suppliers = data?.suppliers || [];
  const lowStockItems = rawMaterials.filter((m) => m.currentStock <= m.minimumStock);
  const totalAvailableStock = Math.round(
    rawMaterials.reduce((s, m) => s + Math.max(0, m.currentStock - m.reservedStock), 0)
  );
  const pendingOrders = (data?.procurementOrders || []).filter(
    (o) => o.status !== 'Received' && o.status !== 'Cancelled'
  );

  const availabilityRows = useMemo(() => {
    if (!data) return [];
    const reqMap = new Map<string, number>();
    data.productionPlans
      .filter((p) => p.status !== 'Completed')
      .forEach((plan) => {
        const bom = data.boms.find((b) => b.productId === plan.productId);
        if (!bom) return;
        const remaining = Math.max(0, plan.plannedQuantity - plan.producedQuantity);
        bom.items.forEach((item) => {
          const req = remaining * item.quantityPerUnit * (1 + item.wastagePercent / 100);
          reqMap.set(item.materialId, (reqMap.get(item.materialId) || 0) + req);
        });
      });

    return data.rawMaterials.map((m) => {
      const required = Math.ceil(reqMap.get(m.id) || 0);
      const free = Math.max(0, m.currentStock - m.reservedStock);
      const shortage = Math.max(0, required - free);
      return { ...m, required, free, shortage };
    });
  }, [data]);

  const filteredMaterials = useMemo(() => {
    const q = search.toLowerCase().trim();
    return rawMaterials.filter(
      (m) =>
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
    );
  }, [rawMaterials, search]);

  const matColumns: ColumnDef<RawMaterial>[] = [
    { key: 'code', header: 'Material Code', render: (m) => <span className="font-semibold tabular-nums">{m.code}</span> },
    {
      key: 'name',
      header: 'Material Name',
      render: (m) => (
        <div>
          <div className="font-medium text-[#202124]">{m.name}</div>
          <div className="text-[11px] text-[#6B7280]">{m.preferredSupplierName}</div>
        </div>
      ),
    },
    { key: 'category', header: 'Category', render: (m) => m.category },
    { key: 'stock', header: 'Current Stock', align: 'right', render: (m) => `${m.currentStock.toLocaleString()} ${m.unit}` },
    { key: 'reserved', header: 'Reserved', align: 'right', render: (m) => `${m.reservedStock.toLocaleString()} ${m.unit}` },
    { key: 'min', header: 'Min Stock', align: 'right', render: (m) => `${m.minimumStock.toLocaleString()} ${m.unit}` },
    { key: 'status', header: 'Status', render: (m) => <StatusBadge status={m.currentStock <= m.minimumStock ? 'Low Stock' : 'Optimal'} compact /> },
    {
      key: 'action',
      header: 'Actions',
      align: 'right',
      render: (m) => (
        <RowActionMenu
          items={[
            {
              label: 'Create Material Request',
              disabled: !can('procurement:manage'),
              onClick: () => {
                setOrderForm({
                  supplierId: m.preferredSupplierId,
                  materialId: m.id,
                  orderedQuantity: Math.max(m.minimumStock, 300),
                  expectedDeliveryDate: '2027-01-05',
                  linkedPlanCode: '',
                  remarks: `Replenishment request for ${m.code}.`,
                });
                setNewOrderOpen(true);
              },
            },
            {
              label: 'Adjust Stock',
              disabled: !can('inventory:adjust'),
              onClick: () => {
                setAdjustTarget(m);
                setAdjustForm({ quantityDelta: 0, notes: '' });
              },
            },
          ]}
        />
      ),
    },
  ];

  const orderColumns: ColumnDef<ProcurementOrder>[] = [
    { key: 'num', header: 'Order No.', render: (o) => <span className="font-semibold text-[#650B1B] tabular-nums">{o.orderNumber}</span> },
    { key: 'mat', header: 'Material', render: (o) => o.materialName },
    { key: 'sup', header: 'Supplier', render: (o) => o.supplierName },
    { key: 'ordered', header: 'Ordered', align: 'right', render: (o) => `${o.orderedQuantity.toLocaleString()} ${o.unit}` },
    { key: 'received', header: 'Received', align: 'right', render: (o) => `${o.receivedQuantity.toLocaleString()} ${o.unit}` },
    { key: 'pending', header: 'Pending', align: 'right', render: (o) => `${o.pendingQuantity.toLocaleString()} ${o.unit}` },
    { key: 'eta', header: 'Expected Date', render: (o) => <span className="tabular-nums">{o.expectedDeliveryDate}</span> },
    { key: 'status', header: 'Status', render: (o) => <StatusBadge status={o.status} compact /> },
    {
      key: 'action',
      header: 'Actions',
      align: 'right',
      render: (o) =>
        o.pendingQuantity > 0 && can('procurement:manage') ? (
          <button
            type="button"
            onClick={() => {
              setReceiveTarget(o);
              setReceiveForm({
                receivedQuantity: o.pendingQuantity,
                lotNumber: `LOT-${o.materialName.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`,
                storageLocation: 'RM-Zone-A / Rack 03',
                inspectionStatus: 'Passed',
                documentRef: `COA-${Date.now().toString().slice(-4)}`,
              });
            }}
            className="rounded-lg bg-[#8F1025] text-white px-2.5 py-1 text-[11.5px] font-medium hover:bg-[#650B1B] cursor-pointer whitespace-nowrap"
          >
            Receive Lot
          </button>
        ) : (
          <span className="text-[11px] text-[#16834A] font-medium">Completed</span>
        ),
    },
  ];

  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/procurement/materials', {
        method: 'POST',
        body: JSON.stringify(matForm),
      });
      pushToast({ title: res.message, type: 'success' });
      setNewMatOpen(false);
      triggerRefresh();
    } catch (err) {
      pushToast({ title: 'Error', description: err instanceof Error ? err.message : undefined, type: 'error' });
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/procurement/orders', {
        method: 'POST',
        body: JSON.stringify(orderForm),
      });
      pushToast({ title: res.message, type: 'success' });
      setNewOrderOpen(false);
      setTab('orders');
      triggerRefresh();
    } catch (err) {
      pushToast({ title: 'Error', description: err instanceof Error ? err.message : undefined, type: 'error' });
    }
  };

  const handleReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget) return;
    try {
      const res = await apiRequest(`/procurement/orders/${receiveTarget.id}/receive`, {
        method: 'POST',
        idempotencyKey: makeIdempotencyKey('recv'),
        body: JSON.stringify(receiveForm),
      });
      pushToast({ title: res.message, type: 'success' });
      setReceiveTarget(null);
      triggerRefresh();
    } catch (err) {
      pushToast({ title: 'Receipt failed', description: err instanceof Error ? err.message : undefined, type: 'error' });
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    try {
      const res = await apiRequest('/procurement/adjust', {
        method: 'POST',
        body: JSON.stringify({
          materialId: adjustTarget.id,
          quantityDelta: adjustForm.quantityDelta,
          notes: adjustForm.notes,
        }),
      });
      pushToast({ title: res.message, type: 'success' });
      setAdjustTarget(null);
      triggerRefresh();
    } catch (err) {
      pushToast({ title: 'Adjustment rejected', description: err instanceof Error ? err.message : undefined, type: 'error' });
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={title}
        description={description}
        actions={
          can('procurement:manage') && (
            <>
              <SecondaryButton onClick={() => setNewMatOpen(true)}>
                <Plus className="w-4 h-4" /> Add Material
              </SecondaryButton>
              <PrimaryButton onClick={() => setNewOrderOpen(true)}>
                <ShoppingCart className="w-4 h-4" /> Create Material Request
              </PrimaryButton>
            </>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <SummaryCard tone="maroon" icon={<Layers className="w-5 h-5" />} value={rawMaterials.length} label="Raw Materials" subtitle="Active masters" />
        <SummaryCard tone="blue" icon={<Box className="w-5 h-5" />} value={`${totalAvailableStock.toLocaleString()} kg`} label="Available Stock" subtitle="Unreserved qty" />
        <SummaryCard tone="red" icon={<AlertTriangle className="w-5 h-5" />} value={lowStockItems.length} label="Low Stock Alerts" subtitle="Below minimum level" />
        <SummaryCard tone="orange" icon={<ClipboardCheck className="w-5 h-5" />} value={pendingOrders.length} label="Pending Orders" subtitle="Awaiting delivery" />
      </div>

      <SubTabBar<ProcurementTabKey>
        tabs={[
          { key: 'materials', label: 'Raw Materials', count: rawMaterials.length },
          { key: 'suppliers', label: 'Suppliers', count: suppliers.length },
          { key: 'availability', label: 'BOM & Shortages' },
          { key: 'orders', label: 'Purchase Orders', count: data?.procurementOrders.length || 0 },
          { key: 'ledger', label: 'Lots & Stock Ledger', count: data?.inventoryTransactions.length || 0 },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'materials' && (
        <div className="erp-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[16px] font-semibold text-[#202124]">Raw Material Inventory</h3>
            <SearchField value={search} onChange={setSearch} placeholder="Search code, name, or category..." className="w-64" />
          </div>
          <DataTable data={filteredMaterials} columns={matColumns} keyExtractor={(m) => m.id} loading={loading} pageSize={8} />
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="erp-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#8F1025]" />
            <h3 className="text-[16px] font-semibold text-[#202124]">Approved Suppliers</h3>
          </div>
          <DataTable
            data={suppliers}
            keyExtractor={(s) => s.id}
            loading={loading}
            columns={[
              { key: 'code', header: 'Supplier Code', render: (s) => <span className="font-mono font-semibold text-[12px]">{s.code}</span> },
              { key: 'name', header: 'Supplier Name', render: (s) => <span className="font-medium text-[#202124]">{s.name}</span> },
              { key: 'contact', header: 'Contact Person', render: (s) => s.contactName },
              { key: 'email', header: 'Email', render: (s) => s.email },
              { key: 'lead', header: 'Lead Time', align: 'right', render: (s) => `${s.leadTimeDays} days` },
              {
                key: 'orders',
                header: 'Orders Placed',
                align: 'right',
                render: (s) => (data?.procurementOrders || []).filter((o) => o.supplierId === s.id).length,
              },
              { key: 'status', header: 'Status', render: () => <StatusBadge status="Active" compact /> },
            ]}
          />
        </div>
      )}

      {tab === 'availability' && (
        <div className="space-y-4">
          <div className="erp-card p-5">
            <h3 className="text-[16px] font-semibold text-[#202124] mb-1">Material Availability Check</h3>
            <p className="text-[12px] text-[#6B7280] mb-4">
              Calculated from active production plans and approved BOM wastage percentages.
            </p>
            <DataTable
              data={availabilityRows}
              keyExtractor={(r) => r.id}
              loading={loading}
              columns={[
                { key: 'name', header: 'Material', render: (r) => <span className="font-medium">{r.name}</span> },
                { key: 'req', header: 'Required Qty', align: 'right', render: (r) => `${r.required.toLocaleString()} ${r.unit}` },
                { key: 'free', header: 'Free Available', align: 'right', render: (r) => `${r.free.toLocaleString()} ${r.unit}` },
                { key: 'res', header: 'Reserved', align: 'right', render: (r) => `${r.reservedStock.toLocaleString()} ${r.unit}` },
                {
                  key: 'short',
                  header: 'Shortage',
                  align: 'right',
                  render: (r) =>
                    r.shortage > 0 ? (
                      <span className="font-semibold text-[#D92D3F]">{r.shortage.toLocaleString()} {r.unit}</span>
                    ) : (
                      <span className="text-[#16834A] font-medium">Sufficient</span>
                    ),
                },
                {
                  key: 'act',
                  header: 'Action',
                  align: 'right',
                  render: (r) =>
                    r.shortage > 0 || r.currentStock <= r.minimumStock ? (
                      <button
                        type="button"
                        onClick={() => {
                          setOrderForm({
                            supplierId: r.preferredSupplierId,
                            materialId: r.id,
                            orderedQuantity: Math.max(r.shortage, r.minimumStock),
                            expectedDeliveryDate: '2027-01-05',
                            linkedPlanCode: '',
                            remarks: 'Created from BOM availability shortage check.',
                          });
                          setNewOrderOpen(true);
                        }}
                        className="rounded-lg bg-[#8F1025] text-white px-2.5 py-1 text-[11.5px] font-medium hover:bg-[#650B1B] cursor-pointer whitespace-nowrap"
                      >
                        Create Request
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#6B7280]">Covered</span>
                    ),
                },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {(data?.boms || []).map((bom) => (
              <div key={bom.id} className="erp-card p-4">
                <h4 className="text-[14px] font-semibold text-[#202124]">{bom.productName}</h4>
                <p className="text-[11px] text-[#6B7280]">{bom.version} · Effective {bom.effectiveDate}</p>
                <div className="divide-y divide-[#F3EBE6] mt-2">
                  {bom.items.map((item) => (
                    <div key={item.id} className="py-2 flex items-center justify-between text-[12px]">
                      <span className="text-[#374151]">{item.materialName}</span>
                      <span className="tabular-nums font-medium text-[#202124] whitespace-nowrap ml-2">
                        {item.quantityPerUnit} {item.unit}/pc
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="erp-card p-5">
          <h3 className="text-[16px] font-semibold text-[#202124] mb-3">Supplier Purchase Orders</h3>
          <DataTable data={data?.procurementOrders || []} columns={orderColumns} keyExtractor={(o) => o.id} loading={loading} />
        </div>
      )}

      {tab === 'ledger' && (
        <div className="space-y-4">
          <div className="erp-card p-5">
            <div className="flex items-center gap-2 mb-3">
              <PackageCheck className="w-5 h-5 text-[#8F1025]" />
              <h3 className="text-[16px] font-semibold text-[#202124]">Supplier Material Lots</h3>
            </div>
            <DataTable
              data={data?.supplierLots || []}
              keyExtractor={(l) => l.id}
              loading={loading}
              columns={[
                { key: 'lot', header: 'Lot Number', render: (l) => <span className="font-mono font-semibold text-[12px]">{l.lotNumber}</span> },
                { key: 'mat', header: 'Material', render: (l) => l.materialName },
                { key: 'sup', header: 'Supplier', render: (l) => l.supplierName },
                { key: 'qty', header: 'Received / Rem', align: 'right', render: (l) => `${l.receivedQuantity.toLocaleString()} / ${l.remainingQuantity.toLocaleString()}` },
                { key: 'loc', header: 'Storage Location', render: (l) => l.storageLocation },
                { key: 'date', header: 'Received Date', render: (l) => <span className="tabular-nums">{l.receivedDate}</span> },
                { key: 'qc', header: 'Incoming QC', render: (l) => <StatusBadge status={l.inspectionStatus} compact /> },
              ]}
            />
          </div>

          <div className="erp-card p-5">
            <h3 className="text-[16px] font-semibold text-[#202124] mb-3">Stock Movement Ledger</h3>
            <DataTable
              data={data?.inventoryTransactions || []}
              keyExtractor={(t) => t.id}
              pageSize={8}
              columns={[
                { key: 'time', header: 'Timestamp', render: (t) => <span className="tabular-nums text-[11.5px]">{new Date(t.timestamp).toLocaleString()}</span> },
                { key: 'type', header: 'Type', render: (t) => <StatusBadge status={t.type === 'Receipt' ? 'Received' : t.type} compact /> },
                { key: 'mat', header: 'Material', render: (t) => t.materialName },
                {
                  key: 'delta',
                  header: 'Change',
                  align: 'right',
                  render: (t) => (
                    <span className={`font-semibold ${t.quantityDelta >= 0 ? 'text-[#16834A]' : 'text-[#D92D3F]'}`}>
                      {t.quantityDelta >= 0 ? '+' : ''}{t.quantityDelta.toLocaleString()}
                    </span>
                  ),
                },
                { key: 'bal', header: 'Balance After', align: 'right', render: (t) => t.balanceAfter.toLocaleString() },
                { key: 'ref', header: 'Reference / Lot', render: (t) => `${t.reference}${t.lotNumber ? ` · ${t.lotNumber}` : ''}` },
                { key: 'actor', header: 'Actor', render: (t) => t.actor },
              ]}
            />
          </div>
        </div>
      )}

      {/* Add Material Modal */}
      <Modal open={newMatOpen} onClose={() => setNewMatOpen(false)} title="Add Raw Material" size="md">
        <form onSubmit={(e) => void handleAddMaterial(e)} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Material Code" required>
              <input required value={matForm.code} onChange={(e) => setMatForm({ ...matForm, code: e.target.value })} placeholder="RM-ABS-09" className={inputCls} />
            </FormField>
            <FormField label="Category" required>
              <input required value={matForm.category} onChange={(e) => setMatForm({ ...matForm, category: e.target.value })} className={inputCls} />
            </FormField>
          </div>
          <FormField label="Material Name" required>
            <input required value={matForm.name} onChange={(e) => setMatForm({ ...matForm, name: e.target.value })} className={inputCls} />
          </FormField>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Unit" required>
              <input required value={matForm.unit} onChange={(e) => setMatForm({ ...matForm, unit: e.target.value })} className={inputCls} />
            </FormField>
            <FormField label="Min Stock" required>
              <input type="number" min={0} required value={matForm.minimumStock} onChange={(e) => setMatForm({ ...matForm, minimumStock: Number(e.target.value) })} className={inputCls} />
            </FormField>
            <FormField label="Opening Stock">
              <input type="number" min={0} value={matForm.currentStock} onChange={(e) => setMatForm({ ...matForm, currentStock: Number(e.target.value) })} className={inputCls} />
            </FormField>
          </div>
          <FormField label="Preferred Supplier" required>
            <select value={matForm.preferredSupplierId} onChange={(e) => setMatForm({ ...matForm, preferredSupplierId: e.target.value })} className={inputCls}>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setNewMatOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Add Material</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* New Material Request Modal */}
      <Modal open={newOrderOpen} onClose={() => setNewOrderOpen(false)} title="Create Material Request" size="md">
        <form onSubmit={(e) => void handleCreateOrder(e)} className="space-y-3.5">
          <FormField label="Raw Material" required>
            <select value={orderForm.materialId} onChange={(e) => setOrderForm({ ...orderForm, materialId: e.target.value })} className={inputCls}>
              {rawMaterials.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.code})</option>)}
            </select>
          </FormField>
          <FormField label="Supplier" required>
            <select value={orderForm.supplierId} onChange={(e) => setOrderForm({ ...orderForm, supplierId: e.target.value })} className={inputCls}>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Order Quantity" required>
              <input type="number" min={1} required value={orderForm.orderedQuantity} onChange={(e) => setOrderForm({ ...orderForm, orderedQuantity: Number(e.target.value) })} className={inputCls} />
            </FormField>
            <FormField label="Expected Delivery" required>
              <input type="date" required value={orderForm.expectedDeliveryDate} onChange={(e) => setOrderForm({ ...orderForm, expectedDeliveryDate: e.target.value })} className={inputCls} />
            </FormField>
          </div>
          <FormField label="Remarks">
            <input value={orderForm.remarks} onChange={(e) => setOrderForm({ ...orderForm, remarks: e.target.value })} className={inputCls} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setNewOrderOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Create Material Request</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Material Receipt Modal */}
      <Modal
        open={Boolean(receiveTarget)}
        onClose={() => setReceiveTarget(null)}
        title={`Receive Material — ${receiveTarget?.orderNumber || ''}`}
        subtitle={`Pending: ${receiveTarget?.pendingQuantity || 0} ${receiveTarget?.unit || ''}`}
        size="md"
      >
        <form onSubmit={(e) => void handleReceive(e)} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Received Quantity" required>
              <input type="number" min={1} max={receiveTarget?.pendingQuantity} required value={receiveForm.receivedQuantity} onChange={(e) => setReceiveForm({ ...receiveForm, receivedQuantity: Number(e.target.value) })} className={inputCls} />
            </FormField>
            <FormField label="Supplier Lot Number" required>
              <input required value={receiveForm.lotNumber} onChange={(e) => setReceiveForm({ ...receiveForm, lotNumber: e.target.value })} className={inputCls} />
            </FormField>
            <FormField label="Incoming QC Status" required>
              <select value={receiveForm.inspectionStatus} onChange={(e) => setReceiveForm({ ...receiveForm, inspectionStatus: e.target.value as 'Pending' | 'Passed' | 'Rejected' })} className={inputCls}>
                <option value="Passed">Passed (Release to Stock)</option>
                <option value="Pending">Pending Inspection</option>
                <option value="Rejected">Rejected</option>
              </select>
            </FormField>
            <FormField label="Storage Location" required>
              <input required value={receiveForm.storageLocation} onChange={(e) => setReceiveForm({ ...receiveForm, storageLocation: e.target.value })} className={inputCls} />
            </FormField>
          </div>
          <FormField label="COA / Document Reference">
            <input value={receiveForm.documentRef} onChange={(e) => setReceiveForm({ ...receiveForm, documentRef: e.target.value })} className={inputCls} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setReceiveTarget(null)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Record Lot Receipt</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Stock Adjustment Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Adjust Stock — ${adjustTarget?.name || ''}`}
        subtitle={`Current stock: ${adjustTarget?.currentStock || 0} ${adjustTarget?.unit || ''}`}
        size="md"
      >
        <form onSubmit={(e) => void handleAdjust(e)} className="space-y-3.5">
          <FormField label="Quantity Change (+ add, - deduct)" required>
            <input type="number" required value={adjustForm.quantityDelta} onChange={(e) => setAdjustForm({ ...adjustForm, quantityDelta: Number(e.target.value) })} className={inputCls} />
          </FormField>
          <FormField label="Audit Reason" required>
            <input required value={adjustForm.notes} onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })} placeholder="Cycle count adjustment" className={inputCls} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setAdjustTarget(null)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Adjustment</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
