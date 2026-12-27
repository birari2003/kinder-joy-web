import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Package,
  Plus,
  ShieldAlert,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import type {
  InventoryTransaction,
  ProductionBatch,
  RawMaterial,
  StorageRecord,
  Warehouse,
} from '../../types/domain';
import { apiRequest } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { SummaryCard } from '../../components/ui/SummaryCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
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

type StorageTabKey = 'storage' | 'inventory' | 'movements';

interface QualityStoragePayload {
  warehouses: Warehouse[];
  storageRecords: StorageRecord[];
  batches: ProductionBatch[];
}

interface ProcurementInventoryPayload {
  rawMaterials: RawMaterial[];
  inventoryTransactions: InventoryTransaction[];
}

export function StorageInventoryPage({
  defaultTab = 'storage',
  title = 'Storage',
  description = 'Manage finished-goods warehouses, rack put-away, quarantine holds, and raw material stock.',
}: {
  defaultTab?: 'storage' | 'inventory';
  title?: string;
  description?: string;
}) {
  const { can, pushToast, refreshTick, triggerRefresh } = useApp();
  const [tab, setTab] = useState<StorageTabKey>(defaultTab);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [storageRecords, setStorageRecords] = useState<StorageRecord[]>([]);
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedStorage, setSelectedStorage] = useState<StorageRecord | null>(null);
  const [storageOpen, setStorageOpen] = useState(false);
  const [storageForm, setStorageForm] = useState({
    warehouseId: 'wh-1',
    rack: 'A-03',
    batchId: '',
    quantity: 1000,
    qcEligible: true,
  });

  useEffect(() => {
    setTab(defaultTab);
    setSearch('');
    setStatusFilter('all');
  }, [defaultTab]);

  const load = async () => {
    setLoading(true);
    try {
      const [qRes, pRes] = await Promise.all([
        apiRequest<QualityStoragePayload>('/quality/overview'),
        apiRequest<ProcurementInventoryPayload>('/procurement/overview'),
      ]);
      setWarehouses(qRes.data.warehouses || []);
      setStorageRecords(qRes.data.storageRecords || []);
      setBatches(qRes.data.batches || []);
      setRawMaterials(pRes.data.rawMaterials || []);
      setTransactions(pRes.data.inventoryTransactions || []);
      const firstBatch = qRes.data.batches?.[0]?.id || '';
      const firstWh = qRes.data.warehouses?.[0]?.id || 'wh-1';
      setStorageForm((f) => ({
        ...f,
        batchId: f.batchId || firstBatch,
        warehouseId: f.warehouseId || firstWh,
      }));
    } catch (err) {
      pushToast({
        title: 'Unable to load warehouse data',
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

  const handleAddStorage = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/storage', {
        method: 'POST',
        body: JSON.stringify(storageForm),
      });
      pushToast({ title: res.message, type: 'success' });
      setStorageOpen(false);
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Storage update failed',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const totalStoredUnits = storageRecords.reduce((s, r) => s + r.quantity, 0);
  const availableFgUnits = storageRecords
    .filter((r) => r.status !== 'Quality Hold')
    .reduce((s, r) => s + Math.max(0, r.quantity - r.dispatchedQuantity), 0);
  const quarantineUnits = storageRecords
    .filter((r) => r.status === 'Quality Hold')
    .reduce((s, r) => s + r.quantity, 0);
  const lowStockCount = rawMaterials.filter(
    (m) => m.currentStock - m.reservedStock < m.minimumStock
  ).length;

  const q = search.trim().toLowerCase();

  const filteredStorage = useMemo(() => {
    return storageRecords.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.batchCode.toLowerCase().includes(q) ||
        s.productName.toLowerCase().includes(q) ||
        s.warehouseName.toLowerCase().includes(q) ||
        s.rack.toLowerCase().includes(q)
      );
    });
  }, [storageRecords, statusFilter, q]);

  const filteredMaterials = useMemo(() => {
    return rawMaterials.filter((m) => {
      const available = m.currentStock - m.reservedStock;
      if (statusFilter === 'low' && available >= m.minimumStock) return false;
      if (statusFilter === 'healthy' && available < m.minimumStock) return false;
      if (!q) return true;
      return (
        m.code.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [rawMaterials, statusFilter, q]);

  const filteredTransactions = useMemo(() => {
    if (!q) return transactions;
    return transactions.filter(
      (t) =>
        t.materialCode.toLowerCase().includes(q) ||
        t.materialName.toLowerCase().includes(q) ||
        t.reference.toLowerCase().includes(q) ||
        t.actor.toLowerCase().includes(q)
    );
  }, [transactions, q]);

  return (
    <div className="space-y-4">
      <PageHeader
        title={title}
        description={description}
        actions={
          can('storage:manage') ? (
            <PrimaryButton onClick={() => setStorageOpen(true)}>
              <Plus className="w-4 h-4" /> Add Storage Entry
            </PrimaryButton>
          ) : undefined
        }
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <SummaryCard
          tone="blue"
          icon={<WarehouseIcon className="w-5 h-5" />}
          value={totalStoredUnits.toLocaleString()}
          label="Total Stored Units"
          subtitle={`${warehouses.length} active warehouses`}
        />
        <SummaryCard
          tone="green"
          icon={<Boxes className="w-5 h-5" />}
          value={availableFgUnits.toLocaleString()}
          label="Available FG Inventory"
          subtitle="Cleared for dispatch"
        />
        <SummaryCard
          tone="red"
          icon={<ShieldAlert className="w-5 h-5" />}
          value={quarantineUnits.toLocaleString()}
          label="Quality Hold Units"
          subtitle="Quarantine racks"
        />
        <SummaryCard
          tone="orange"
          icon={<AlertTriangle className="w-5 h-5" />}
          value={lowStockCount}
          label="Stock Alerts"
          subtitle="Below minimum threshold"
        />
      </div>

      {/* Tabs + Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <SubTabBar<StorageTabKey>
          tabs={[
            { key: 'storage', label: 'Finished Goods Storage', count: storageRecords.length },
            { key: 'inventory', label: 'Raw Material Inventory', count: rawMaterials.length },
            { key: 'movements', label: 'Stock Movements', count: transactions.length },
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
              tab === 'storage'
                ? 'Search batch, rack, warehouse...'
                : tab === 'inventory'
                  ? 'Search material code or name...'
                  : 'Search movement reference...'
            }
            className="w-56 sm:w-64"
          />
          {tab === 'storage' && (
            <>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-[8px] border border-[#E6DCD7] bg-[#FFFDFB] px-3 py-2 text-[12.5px] text-[#374151]"
              >
                <option value="all">All Statuses</option>
                <option value="Stored">Stored</option>
                <option value="Partially Dispatched">Partially Dispatched</option>
                <option value="Fully Dispatched">Fully Dispatched</option>
                <option value="Quality Hold">Quality Hold</option>
              </select>
              <ViewToggle mode={viewMode} onChange={setViewMode} />
            </>
          )}
          {tab === 'inventory' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-[8px] border border-[#E6DCD7] bg-[#FFFDFB] px-3 py-2 text-[12.5px] text-[#374151]"
            >
              <option value="all">All Stock Levels</option>
              <option value="low">Low Stock Alerts</option>
              <option value="healthy">Healthy Stock</option>
            </select>
          )}
        </div>
      </div>

      {tab === 'storage' && (
        viewMode === 'table' ? (
          <div className="erp-card p-5">
            <h3 className="text-[15.5px] font-semibold text-[#202124] mb-3">
              Warehouse Rack Storage
            </h3>
            <DataTable
              data={filteredStorage}
              keyExtractor={(s) => s.id}
              loading={loading}
              onRowClick={(s) => setSelectedStorage(s)}
              columns={[
                {
                  key: 'batch',
                  header: 'Batch',
                  render: (s) => (
                    <span className="font-semibold text-[#650B1B] tabular-nums">{s.batchCode}</span>
                  ),
                },
                { key: 'prod', header: 'Product', render: (s) => s.productName },
                { key: 'wh', header: 'Warehouse', render: (s) => s.warehouseName },
                {
                  key: 'rack',
                  header: 'Rack',
                  render: (s) => (
                    <span className="font-mono font-semibold text-[#202124]">{s.rack}</span>
                  ),
                },
                {
                  key: 'qty',
                  header: 'Stored / Dispatched',
                  align: 'right',
                  render: (s) => (
                    <span className="tabular-nums">
                      {s.quantity.toLocaleString()} / {s.dispatchedQuantity.toLocaleString()}
                    </span>
                  ),
                },
                {
                  key: 'util',
                  header: 'Remaining',
                  render: (s) => {
                    const remPct =
                      s.quantity > 0
                        ? ((s.quantity - s.dispatchedQuantity) / s.quantity) * 100
                        : 0;
                    return (
                      <ProgressBar
                        value={remPct}
                        color={s.status === 'Quality Hold' ? '#D92D3F' : '#16834A'}
                      />
                    );
                  },
                },
                {
                  key: 'date',
                  header: 'Stored Date',
                  render: (s) => <span className="tabular-nums">{s.storedDate}</span>,
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (s) => <StatusBadge status={s.status} compact />,
                },
                {
                  key: 'actions',
                  header: 'Actions',
                  align: 'center',
                  render: (s) => (
                    <RowActionMenu
                      items={[
                        { label: 'View Rack Details', onClick: () => setSelectedStorage(s) },
                      ]}
                    />
                  ),
                },
              ]}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredStorage.map((s) => {
              const available = Math.max(0, s.quantity - s.dispatchedQuantity);
              const pct = s.quantity > 0 ? (available / s.quantity) * 100 : 0;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedStorage(s)}
                  className="erp-card p-5 text-left space-y-3 hover:border-[#D4B6BC] transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[15px] font-semibold text-[#650B1B] tabular-nums">
                        {s.batchCode}
                      </div>
                      <div className="text-[12.5px] text-[#374151] mt-0.5">{s.productName}</div>
                    </div>
                    <StatusBadge status={s.status} compact />
                  </div>
                  <div className="flex items-center justify-between text-[12px] text-[#6B7280] bg-[#FCF7F3] rounded-lg px-3 py-2 border border-[#EDE5E0]">
                    <span>{s.warehouseName}</span>
                    <span className="font-mono font-semibold text-[#202124]">Rack {s.rack}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-[11.5px]">
                    <div className="rounded-lg bg-[#FAF6F3] p-2">
                      <div className="text-[#6B7280]">Stored</div>
                      <div className="font-semibold text-[#202124] tabular-nums">
                        {s.quantity.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#FAF6F3] p-2">
                      <div className="text-[#6B7280]">Dispatched</div>
                      <div className="font-semibold text-[#202124] tabular-nums">
                        {s.dispatchedQuantity.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#F5FBF7] p-2">
                      <div className="text-[#16834A]">Available</div>
                      <div className="font-semibold text-[#16834A] tabular-nums">
                        {available.toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <ProgressBar
                    value={pct}
                    color={s.status === 'Quality Hold' ? '#D92D3F' : '#16834A'}
                  />
                </button>
              );
            })}
          </div>
        )
      )}

      {tab === 'inventory' && (
        <div className="erp-card p-5">
          <div className="flex items-center gap-2 mb-3">
            <Package className="w-5 h-5 text-[#8F1025]" />
            <h3 className="text-[15.5px] font-semibold text-[#202124]">
              Raw Material Stock Balances
            </h3>
          </div>
          <DataTable
            data={filteredMaterials}
            keyExtractor={(m) => m.id}
            loading={loading}
            columns={[
              {
                key: 'code',
                header: 'Code',
                render: (m) => <span className="font-mono font-semibold">{m.code}</span>,
              },
              {
                key: 'name',
                header: 'Material',
                render: (m) => (
                  <div>
                    <div className="font-medium text-[#202124]">{m.name}</div>
                    <div className="text-[11px] text-[#6B7280]">{m.category}</div>
                  </div>
                ),
              },
              {
                key: 'stock',
                header: 'On Hand',
                align: 'right',
                render: (m) => (
                  <span className="tabular-nums">
                    {m.currentStock.toLocaleString()} {m.unit}
                  </span>
                ),
              },
              {
                key: 'res',
                header: 'Reserved',
                align: 'right',
                render: (m) => (
                  <span className="tabular-nums text-[#6B7280]">
                    {m.reservedStock.toLocaleString()} {m.unit}
                  </span>
                ),
              },
              {
                key: 'avail',
                header: 'Available',
                align: 'right',
                render: (m) => {
                  const avail = m.currentStock - m.reservedStock;
                  const low = avail < m.minimumStock;
                  return (
                    <span
                      className={`font-semibold tabular-nums ${low ? 'text-[#D92D3F]' : 'text-[#16834A]'}`}
                    >
                      {avail.toLocaleString()} {m.unit}
                    </span>
                  );
                },
              },
              {
                key: 'min',
                header: 'Min Level',
                align: 'right',
                render: (m) => (
                  <span className="tabular-nums">
                    {m.minimumStock.toLocaleString()} {m.unit}
                  </span>
                ),
              },
              {
                key: 'status',
                header: 'Health',
                render: (m) => {
                  const low = m.currentStock - m.reservedStock < m.minimumStock;
                  return <StatusBadge status={low ? 'On Hold' : 'Active'} compact />;
                },
              },
            ]}
          />
        </div>
      )}

      {tab === 'movements' && (
        <div className="erp-card p-5">
          <h3 className="text-[15.5px] font-semibold text-[#202124] mb-3">
            Immutable Stock Movement Ledger
          </h3>
          <DataTable
            data={filteredTransactions}
            keyExtractor={(t) => t.id}
            loading={loading}
            pageSize={10}
            columns={[
              {
                key: 'time',
                header: 'Timestamp',
                render: (t) => (
                  <span className="tabular-nums text-[11.5px]">
                    {new Date(t.timestamp).toLocaleString()}
                  </span>
                ),
              },
              { key: 'type', header: 'Movement', render: (t) => <StatusBadge status={t.type} compact /> },
              {
                key: 'mat',
                header: 'Material',
                render: (t) => (
                  <span>
                    <span className="font-mono text-[11.5px] font-semibold mr-1.5">
                      {t.materialCode}
                    </span>
                    {t.materialName}
                  </span>
                ),
              },
              {
                key: 'delta',
                header: 'Qty Delta',
                align: 'right',
                render: (t) => (
                  <span
                    className={`font-semibold tabular-nums ${
                      t.quantityDelta >= 0 ? 'text-[#16834A]' : 'text-[#D92D3F]'
                    }`}
                  >
                    {t.quantityDelta >= 0 ? '+' : ''}
                    {t.quantityDelta.toLocaleString()}
                  </span>
                ),
              },
              {
                key: 'bal',
                header: 'Balance After',
                align: 'right',
                render: (t) => <span className="tabular-nums">{t.balanceAfter.toLocaleString()}</span>,
              },
              { key: 'ref', header: 'Reference', render: (t) => t.reference },
              { key: 'actor', header: 'Recorded By', render: (t) => t.actor },
            ]}
          />
        </div>
      )}

      {/* Storage Detail Drawer */}
      <DetailDrawer
        open={Boolean(selectedStorage)}
        onClose={() => setSelectedStorage(null)}
        title={selectedStorage ? `Rack ${selectedStorage.rack} — ${selectedStorage.batchCode}` : ''}
        subtitle={
          selectedStorage
            ? `${selectedStorage.warehouseName} · ${selectedStorage.productName}`
            : ''
        }
        badge={
          selectedStorage ? <StatusBadge status={selectedStorage.status} compact /> : undefined
        }
      >
        {selectedStorage && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-[#EDE5E0] bg-white p-3.5">
                <div className="text-[11px] text-[#6B7280]">Stored Qty</div>
                <div className="text-[18px] font-semibold text-[#202124] tabular-nums mt-0.5">
                  {selectedStorage.quantity.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-[#EDE5E0] bg-white p-3.5">
                <div className="text-[11px] text-[#6B7280]">Dispatched</div>
                <div className="text-[18px] font-semibold text-[#202124] tabular-nums mt-0.5">
                  {selectedStorage.dispatchedQuantity.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-[#CEEBD8] bg-[#F5FBF7] p-3.5">
                <div className="text-[11px] text-[#16834A]">Available</div>
                <div className="text-[18px] font-semibold text-[#16834A] tabular-nums mt-0.5">
                  {Math.max(0, selectedStorage.quantity - selectedStorage.dispatchedQuantity).toLocaleString()}
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-[#EDE5E0] bg-white p-4 space-y-2 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Warehouse</span>
                <span className="font-medium">{selectedStorage.warehouseName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Rack Location</span>
                <span className="font-mono font-semibold">{selectedStorage.rack}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Stored Date</span>
                <span className="tabular-nums font-medium">{selectedStorage.storedDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">QC Eligible</span>
                <span className="font-medium">
                  {selectedStorage.qcEligible ? 'Yes — Released for FG' : 'No — Quarantine Hold'}
                </span>
              </div>
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* Add Storage Entry Modal */}
      <Modal
        open={storageOpen}
        onClose={() => setStorageOpen(false)}
        title="Assign Batch to Warehouse Rack"
        size="md"
      >
        <form onSubmit={(e) => void handleAddStorage(e)} className="space-y-3.5">
          <FormField label="Warehouse" required>
            <select
              value={storageForm.warehouseId}
              onChange={(e) => setStorageForm({ ...storageForm, warehouseId: e.target.value })}
              className={inputCls}
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Rack Code" required>
              <input
                required
                value={storageForm.rack}
                onChange={(e) => setStorageForm({ ...storageForm, rack: e.target.value })}
                className={inputCls}
              />
            </FormField>
            <FormField label="Quantity (pcs)" required>
              <input
                type="number"
                min={1}
                value={storageForm.quantity}
                onChange={(e) =>
                  setStorageForm({ ...storageForm, quantity: Number(e.target.value) })
                }
                className={inputCls}
              />
            </FormField>
          </div>
          <FormField label="Batch" required>
            <select
              value={storageForm.batchId}
              onChange={(e) => setStorageForm({ ...storageForm, batchId: e.target.value })}
              className={inputCls}
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchCode} — {b.productName}
                </option>
              ))}
            </select>
          </FormField>
          <label className="flex items-center gap-2 text-[12.5px] cursor-pointer">
            <input
              type="checkbox"
              checked={storageForm.qcEligible}
              onChange={(e) => setStorageForm({ ...storageForm, qcEligible: e.target.checked })}
            />
            <span>QC eligible for finished-goods release</span>
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setStorageOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Save Storage Record</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
