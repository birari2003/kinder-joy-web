import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Package,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  BOM,
  Customer,
  POStatus,
  Product,
  ProductionPlan,
  PurchaseOrder,
  RawMaterial,
} from '../../types/domain';
import { apiRequest } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { SummaryCard } from '../../components/ui/SummaryCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { WorkflowStepper } from '../../components/ui/WorkflowStepper';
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

type StatusTab = 'All' | 'Pending Review' | 'Approved' | 'In Progress' | 'Completed';

export function DemandPlanningPage() {
  const { can, pushToast, refreshTick, triggerRefresh } = useApp();
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [productionPlans, setProductionPlans] = useState<ProductionPlan[]>([]);
  const [boms, setBoms] = useState<BOM[]>([]);
  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState<StatusTab>('All');
  const [productTypeFilter, setProductTypeFilter] = useState('All');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [drawerPoId, setDrawerPoId] = useState<string | null>(null);

  // Create PO modal
  const [createPoOpen, setCreatePoOpen] = useState(false);
  const [poCustomerId, setPoCustomerId] = useState('cust-1');
  const [poRef, setPoRef] = useState('');
  const [poDate, setPoDate] = useState('2026-12-23');
  const [poDeliveryDate, setPoDeliveryDate] = useState('2027-02-28');
  const [poRemarks, setPoRemarks] = useState('');
  const [poDocName, setPoDocName] = useState('');
  const [poLines, setPoLines] = useState<{ productId: string; quantity: number; specifications: string }[]>([
    { productId: 'prod-1', quantity: 2000, specifications: '' },
  ]);

  // Create Production Plan modal
  const [createPlanOpen, setCreatePlanOpen] = useState(false);
  const [planQty, setPlanQty] = useState(1000);
  const [planAvail, setPlanAvail] = useState(0);
  const [planStart, setPlanStart] = useState('2026-12-26');
  const [planEnd, setPlanEnd] = useState('2027-01-20');

  const loadData = async () => {
    setLoading(true);
    try {
      const [poRes, refRes] = await Promise.all([
        apiRequest<{
          purchaseOrders: PurchaseOrder[];
          productionPlans: ProductionPlan[];
          boms: BOM[];
          rawMaterials: RawMaterial[];
        }>('/purchase-orders'),
        apiRequest<{ customers: Customer[]; products: Product[] }>('/reference'),
      ]);
      setPurchaseOrders(poRes.data.purchaseOrders);
      setProductionPlans(poRes.data.productionPlans);
      setBoms(poRes.data.boms);
      setRawMaterials(poRes.data.rawMaterials);
      setCustomers(refRes.data.customers);
      setProducts(refRes.data.products);
    } catch (err) {
      pushToast({
        title: 'Failed to load Demand & Planning',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTick]);

  const filteredPos = useMemo(() => {
    const q = search.toLowerCase().trim();
    return purchaseOrders.filter((po) => {
      if (statusTab === 'Pending Review' && !['Draft', 'Submitted', 'Under Review'].includes(po.status)) return false;
      if (statusTab === 'Approved' && !['Approved', 'Planning'].includes(po.status)) return false;
      if (statusTab === 'In Progress' && po.status !== 'In Progress') return false;
      if (statusTab === 'Completed' && po.status !== 'Completed') return false;
      if (productTypeFilter !== 'All' && !po.items.some((i) => i.productType === productTypeFilter)) return false;
      if (q) {
        return (
          po.poNumber.toLowerCase().includes(q) ||
          po.customerName.toLowerCase().includes(q) ||
          po.customerReference.toLowerCase().includes(q) ||
          po.items.some((i) => i.productName.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [purchaseOrders, search, statusTab, productTypeFilter]);

  const drawerPo = drawerPoId ? purchaseOrders.find((p) => p.id === drawerPoId) || null : null;
  const drawerPlan = drawerPo ? productionPlans.find((pl) => pl.poId === drawerPo.id) || null : null;
  const drawerItem = drawerPo?.items[0] || null;
  const drawerBom = drawerItem ? boms.find((b) => b.productId === drawerItem.productId) || null : null;

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<PurchaseOrder>('/purchase-orders', {
        method: 'POST',
        body: JSON.stringify({
          customerId: poCustomerId,
          customerReference: poRef || `FERR-${Date.now().toString().slice(-5)}`,
          poDate,
          deliveryDate: poDeliveryDate,
          remarks: poRemarks,
          documentName: poDocName || undefined,
          items: poLines,
        }),
      });
      pushToast({ title: res.message, type: 'success' });
      setCreatePoOpen(false);
      setDrawerPoId(res.data.id);
      setPoRef('');
      setPoRemarks('');
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Cannot create purchase order',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const handleStatusChange = async (poId: string, status: POStatus) => {
    try {
      const res = await apiRequest<PurchaseOrder>(`/purchase-orders/${poId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      pushToast({ title: res.message, type: 'success' });
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Cannot update PO status',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawerPo || !drawerItem) return;
    try {
      const res = await apiRequest<ProductionPlan>('/production-plans', {
        method: 'POST',
        body: JSON.stringify({
          poId: drawerPo.id,
          poItemId: drawerItem.id,
          availableQuantity: planAvail,
          plannedQuantity: planQty,
          startDate: planStart,
          expectedCompletionDate: planEnd,
        }),
      });
      pushToast({ title: res.message, type: 'success' });
      setCreatePlanOpen(false);
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Cannot create production plan',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const columns: ColumnDef<PurchaseOrder>[] = [
    {
      key: 'poNumber',
      header: 'Purchase Order ID',
      render: (po) => (
        <div>
          <div className="font-semibold text-[#650B1B] tabular-nums">{po.poNumber}</div>
          <div className="text-[11px] text-[#6B7280]">{po.customerReference}</div>
        </div>
      ),
    },
    { key: 'customer', header: 'Customer', render: (po) => po.customerName },
    {
      key: 'product',
      header: 'Product',
      render: (po) => (
        <div>
          <div className="font-medium text-[#202124]">{po.items[0]?.productName || 'Unassigned'}</div>
          <div className="text-[11px] text-[#6B7280]">
            {po.items[0]?.productType === 'assembly' ? 'Assembly Based' : 'Direct Finished'}
            {po.items.length > 1 ? ` · +${po.items.length - 1} more` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Ordered Qty',
      align: 'right',
      render: (po) => `${po.items.reduce((s, i) => s + i.quantity, 0).toLocaleString()} pcs`,
    },
    {
      key: 'progress',
      header: 'Plan Progress',
      render: (po) => {
        const total = po.items.reduce((s, i) => s + i.quantity, 0);
        const planned = po.items.reduce((s, i) => s + i.plannedQuantity, 0);
        const pct = total > 0 ? (planned / total) * 100 : 0;
        return <ProgressBar value={pct} />;
      },
    },
    {
      key: 'delivery',
      header: 'Delivery Date',
      render: (po) => <span className="tabular-nums whitespace-nowrap">{po.deliveryDate}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (po) => <StatusBadge status={po.status} compact />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (po) => {
        const item = po.items[0];
        return (
          <RowActionMenu
            items={[
              { label: 'View Details', onClick: () => setDrawerPoId(po.id) },
              {
                label: 'Approve PO',
                disabled: !can('po:approve') || !['Draft', 'Submitted', 'Under Review'].includes(po.status),
                onClick: () => void handleStatusChange(po.id, 'Approved'),
              },
              {
                label: 'Create Production Plan',
                disabled:
                  !can('planning:manage') ||
                  !['Approved', 'Planning', 'In Progress'].includes(po.status) ||
                  !item ||
                  item.quantity <= item.plannedQuantity,
                onClick: () => {
                  setDrawerPoId(po.id);
                  if (item) setPlanQty(item.quantity - item.plannedQuantity);
                  setCreatePlanOpen(true);
                },
              },
            ]}
          />
        );
      },
    },
  ];

  const inProductionCount = productionPlans.filter((p) => p.status === 'In Production').length;
  const completedCount = purchaseOrders.filter((p) => p.status === 'Completed').length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Demand & Planning"
        description="Manage Ferrero Rocher purchase orders, approve demand, and schedule production plans."
        actions={
          can('po:manage') && (
            <PrimaryButton onClick={() => setCreatePoOpen(true)}>
              <Plus className="w-4 h-4" /> Create Purchase Order
            </PrimaryButton>
          )
        }
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <SummaryCard tone="maroon" icon={<ClipboardList className="w-5 h-5" />} value={purchaseOrders.length} label="Total Purchase Orders" subtitle="All customer demand" />
        <SummaryCard tone="blue" icon={<CalendarDays className="w-5 h-5" />} value={productionPlans.length} label="Production Plans" subtitle="Approved schedules" />
        <SummaryCard tone="green" icon={<Package className="w-5 h-5" />} value={inProductionCount} label="In Production" subtitle="Active manufacturing plans" />
        <SummaryCard tone="orange" icon={<CheckCircle2 className="w-5 h-5" />} value={completedCount} label="Completed Orders" subtitle="Delivered to customer" />
      </div>

      {/* Main Content Card */}
      <div className="erp-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SubTabBar<StatusTab>
            tabs={[
              { key: 'All', label: 'All', count: purchaseOrders.length },
              { key: 'Pending Review', label: 'Pending Review', count: purchaseOrders.filter((p) => ['Draft', 'Submitted', 'Under Review'].includes(p.status)).length },
              { key: 'Approved', label: 'Approved', count: purchaseOrders.filter((p) => ['Approved', 'Planning'].includes(p.status)).length },
              { key: 'In Progress', label: 'In Progress', count: purchaseOrders.filter((p) => p.status === 'In Progress').length },
              { key: 'Completed', label: 'Completed', count: completedCount },
            ]}
            active={statusTab}
            onChange={setStatusTab}
          />
          <div className="flex flex-wrap items-center gap-2">
            <SearchField value={search} onChange={setSearch} placeholder="Search PO ID or product..." className="w-56" />
            <select
              value={productTypeFilter}
              onChange={(e) => setProductTypeFilter(e.target.value)}
              className="rounded-lg border border-[#E6DCD7] bg-[#FFFDFB] px-2.5 py-2 text-[12px] text-[#374151]"
              aria-label="Filter by product type"
            >
              <option value="All">All Product Types</option>
              <option value="assembly">Assembly Based</option>
              <option value="direct">Direct Finished</option>
            </select>
            <ViewToggle mode={viewMode} onChange={setViewMode} />
          </div>
        </div>

        {viewMode === 'table' ? (
          <DataTable
            data={filteredPos}
            columns={columns}
            keyExtractor={(p) => p.id}
            onRowClick={(p) => setDrawerPoId(p.id)}
            loading={loading}
            pageSize={8}
            emptyTitle="No purchase orders match your filters"
            emptyDescription="Clear filters or create a new customer purchase order."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredPos.map((po) => {
              const total = po.items.reduce((s, i) => s + i.quantity, 0);
              const planned = po.items.reduce((s, i) => s + i.plannedQuantity, 0);
              const pct = total > 0 ? (planned / total) * 100 : 0;
              return (
                <button
                  key={po.id}
                  type="button"
                  onClick={() => setDrawerPoId(po.id)}
                  className="text-left rounded-xl border border-[#EDE5E0] bg-white p-4 hover:border-[#D9BFC4] hover:shadow-md transition-all cursor-pointer space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[14.5px] font-semibold text-[#650B1B] tabular-nums">{po.poNumber}</div>
                      <div className="text-[12px] text-[#6B7280]">{po.customerName}</div>
                    </div>
                    <StatusBadge status={po.status} compact />
                  </div>
                  <div className="text-[13px] font-medium text-[#202124]">
                    {po.items[0]?.productName}
                    <span className="block text-[11.5px] font-normal text-[#6B7280]">
                      {po.items[0]?.productType === 'assembly' ? 'Assembly Based' : 'Direct Finished'} · Due {po.deliveryDate}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11.5px] text-[#6B7280] tabular-nums">
                      <span>Planned: {planned.toLocaleString()}</span>
                      <span>Ordered: {total.toLocaleString()} pcs</span>
                    </div>
                    <ProgressBar value={pct} />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Purchase Order Detail Drawer */}
      <DetailDrawer
        open={Boolean(drawerPo)}
        onClose={() => setDrawerPoId(null)}
        title={drawerPo?.poNumber || ''}
        subtitle={drawerPo ? `${drawerPo.customerName} · Ref ${drawerPo.customerReference}` : ''}
        badge={drawerPo ? <StatusBadge status={drawerPo.status} compact /> : undefined}
        headerActions={
          drawerPo && ['Draft', 'Submitted', 'Under Review'].includes(drawerPo.status) && can('po:approve') ? (
            <PrimaryButton onClick={() => void handleStatusChange(drawerPo.id, 'Approved')}>
              Approve PO
            </PrimaryButton>
          ) : undefined
        }
      >
        {drawerPo && drawerItem && (
          <div className="space-y-5">
            <div className="rounded-xl border border-[#EDE5E0] bg-white p-4 flex items-center gap-4">
              <img
                src="/assets/images/product-egg.png"
                alt={drawerItem.productName}
                referrerPolicy="no-referrer"
                className="w-20 h-24 object-contain rounded-lg bg-[#FFFBF8] border border-[#EFE5DE] p-1 shrink-0"
              />
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px] flex-1">
                <div>
                  <div className="text-[11px] text-[#6B7280]">Product</div>
                  <div className="font-semibold text-[#202124]">{drawerItem.productName}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280]">Workflow Route</div>
                  <div className="font-semibold text-[#202124]">
                    {drawerItem.productType === 'assembly' ? 'Assembly Based' : 'Direct Finished'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280]">Ordered Quantity</div>
                  <div className="font-semibold text-[#202124] tabular-nums">{drawerItem.quantity.toLocaleString()} {drawerItem.unit}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280]">Delivery Deadline</div>
                  <div className="font-semibold text-[#202124] tabular-nums">{drawerPo.deliveryDate}</div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#EDE5E0] bg-white p-4">
              <h4 className="text-[13.5px] font-semibold text-[#202124] mb-3">Manufacturing Workflow</h4>
              <WorkflowStepper productType={drawerItem.productType} includeQcDispatch compact />
            </div>

            {drawerPlan && (
              <div className="rounded-xl border border-[#EDE5E0] bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-[13.5px] font-semibold text-[#202124]">Linked Plan: {drawerPlan.planCode}</h4>
                  <StatusBadge status={drawerPlan.status} compact />
                </div>
                <ProgressBar value={drawerPlan.plannedQuantity > 0 ? (drawerPlan.producedQuantity / drawerPlan.plannedQuantity) * 100 : 0} />
                <div className="flex flex-wrap gap-4 text-[12px] text-[#4B5563] tabular-nums">
                  <span>Planned: <strong>{drawerPlan.plannedQuantity.toLocaleString()}</strong></span>
                  <span>Produced: <strong>{drawerPlan.producedQuantity.toLocaleString()}</strong></span>
                  <span>Pending: <strong>{Math.max(0, drawerPlan.plannedQuantity - drawerPlan.producedQuantity).toLocaleString()}</strong></span>
                </div>
              </div>
            )}

            {drawerBom && (
              <div className="rounded-xl border border-[#EDE5E0] bg-white p-4 space-y-2">
                <h4 className="text-[13.5px] font-semibold text-[#202124]">BOM Material Availability ({drawerBom.version})</h4>
                <div className="divide-y divide-[#F4ECE7]">
                  {drawerBom.items.map((bi) => {
                    const reqQty = Math.ceil(drawerItem.quantity * bi.quantityPerUnit * (1 + bi.wastagePercent / 100));
                    const stock = rawMaterials.find((m) => m.id === bi.materialId)?.currentStock ?? 0;
                    const short = stock < reqQty;
                    return (
                      <div key={bi.id} className="py-2 flex items-center justify-between text-[12.5px]">
                        <span className="text-[#374151]">{bi.materialName}</span>
                        <span className={`tabular-nums font-medium ${short ? 'text-[#D92D3F]' : 'text-[#16834A]'}`}>
                          {reqQty.toLocaleString()} {bi.unit} {short ? '(Shortage)' : '(Available)'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              {['Approved', 'Planning', 'In Progress'].includes(drawerPo.status) &&
                drawerItem.quantity > drawerItem.plannedQuantity &&
                can('planning:manage') && (
                  <PrimaryButton
                    onClick={() => {
                      setPlanQty(drawerItem.quantity - drawerItem.plannedQuantity);
                      setCreatePlanOpen(true);
                    }}
                  >
                    Create Production Plan
                  </PrimaryButton>
                )}
              {drawerPo.documentName && (
                <SecondaryButton
                  onClick={() =>
                    pushToast({
                      title: `Specification Document: ${drawerPo.documentName}`,
                      description: 'Attached customer document linked to this purchase order.',
                      type: 'info',
                    })
                  }
                >
                  View Attached Spec
                </SecondaryButton>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* Create Purchase Order Modal */}
      <Modal
        open={createPoOpen}
        onClose={() => setCreatePoOpen(false)}
        title="Create Purchase Order"
        subtitle="Record customer manufacturing requirements with product line items."
        size="lg"
      >
        <form onSubmit={(e) => void handleCreatePO(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Customer" required>
              <select value={poCustomerId} onChange={(e) => setPoCustomerId(e.target.value)} className={inputCls}>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Customer Reference" required>
              <input
                type="text"
                required
                placeholder="e.g. FERR-PO-88210"
                value={poRef}
                onChange={(e) => setPoRef(e.target.value)}
                className={inputCls}
              />
            </FormField>
            <FormField label="PO Date" required>
              <input type="date" required value={poDate} onChange={(e) => setPoDate(e.target.value)} className={inputCls} />
            </FormField>
            <FormField label="Delivery Date" required>
              <input type="date" required value={poDeliveryDate} onChange={(e) => setPoDeliveryDate(e.target.value)} className={inputCls} />
            </FormField>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-[#202124]">Product Line Items</span>
              <SecondaryButton
                type="button"
                onClick={() => setPoLines((prev) => [...prev, { productId: products[0]?.id || 'prod-1', quantity: 1000, specifications: '' }])}
              >
                <Plus className="w-3.5 h-3.5" /> Add Product Line
              </SecondaryButton>
            </div>
            {poLines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end rounded-xl bg-[#FCF7F3] border border-[#EDE5E0] p-3">
                <div className="sm:col-span-5">
                  <FormField label="Product">
                    <select
                      value={line.productId}
                      onChange={(e) =>
                        setPoLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, productId: e.target.value } : l))
                        )
                      }
                      className={inputCls}
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.type === 'assembly' ? 'Assembly' : 'Direct'})
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
                <div className="sm:col-span-3">
                  <FormField label="Quantity (pcs)">
                    <input
                      type="number"
                      min={1}
                      required
                      value={line.quantity}
                      onChange={(e) =>
                        setPoLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, quantity: Number(e.target.value) } : l))
                        )
                      }
                      className={inputCls}
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-3">
                  <FormField label="Specifications">
                    <input
                      type="text"
                      placeholder="Optional spec"
                      value={line.specifications}
                      onChange={(e) =>
                        setPoLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, specifications: e.target.value } : l))
                        )
                      }
                      className={inputCls}
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  {poLines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPoLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 rounded-lg text-[#D92D3F] hover:bg-[#FFF0F0] cursor-pointer"
                      aria-label="Remove product line"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Attach PO Document">
              <input
                type="file"
                onChange={(e) => setPoDocName(e.target.files?.[0]?.name || '')}
                className="block w-full text-[12px] text-[#6B7280] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[#E2D6D0] file:bg-[#FFF9F5] file:text-[#650B1B] file:font-medium hover:file:bg-[#FFF1E7]"
              />
            </FormField>
            <FormField label="Remarks">
              <input
                type="text"
                placeholder="Delivery or quality instructions..."
                value={poRemarks}
                onChange={(e) => setPoRemarks(e.target.value)}
                className={inputCls}
              />
            </FormField>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setCreatePoOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Create Purchase Order</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Create Production Plan Modal */}
      <Modal
        open={createPlanOpen}
        onClose={() => setCreatePlanOpen(false)}
        title={`Create Production Plan — ${drawerPo?.poNumber || ''}`}
        subtitle={`Remaining approved demand: ${drawerItem ? (drawerItem.quantity - drawerItem.plannedQuantity).toLocaleString() : 0} pcs`}
        size="md"
      >
        <form onSubmit={(e) => void handleCreatePlan(e)} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Available FG Stock (pcs)">
              <input type="number" min={0} value={planAvail} onChange={(e) => setPlanAvail(Number(e.target.value))} className={inputCls} />
            </FormField>
            <FormField label="Planned Quantity (pcs)" required>
              <input type="number" min={1} required value={planQty} onChange={(e) => setPlanQty(Number(e.target.value))} className={inputCls} />
            </FormField>
            <FormField label="Start Date" required>
              <input type="date" required value={planStart} onChange={(e) => setPlanStart(e.target.value)} className={inputCls} />
            </FormField>
            <FormField label="Expected Completion" required>
              <input type="date" required value={planEnd} onChange={(e) => setPlanEnd(e.target.value)} className={inputCls} />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setCreatePlanOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Create Production Plan</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
