import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { DemandPlanningPage } from './features/demand-planning/DemandPlanningPage';
import { ProcurementPage } from './features/procurement/ProcurementPage';
import { ManufacturingPage } from './features/manufacturing/ManufacturingPage';
import { QualityStoragePage } from './features/quality-storage/QualityStoragePage';
import { StorageInventoryPage } from './features/storage/StorageInventoryPage';
import { DispatchClosurePage } from './features/dispatch/DispatchClosurePage';
import { ReportsPage } from './features/reports/ReportsPage';
import { SettingsPage } from './features/settings/SettingsPage';

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/demand-planning" element={<DemandPlanningPage />} />
            <Route
              path="/procurement"
              element={
                <ProcurementPage
                  defaultTab="orders"
                  title="Procurement"
                  description="Manage BOM requirements, raw material stock, approved suppliers, and incoming purchase orders."
                />
              }
            />
            <Route
              path="/raw-materials"
              element={
                <ProcurementPage
                  defaultTab="materials"
                  title="Raw Materials"
                  description="Monitor raw material stock levels, minimum thresholds, and replenishment needs."
                />
              }
            />
            <Route
              path="/suppliers"
              element={
                <ProcurementPage
                  defaultTab="suppliers"
                  title="Suppliers"
                  description="Manage approved raw material suppliers, lead times, and order history."
                />
              }
            />
            <Route
              path="/purchase-orders"
              element={
                <ProcurementPage
                  defaultTab="orders"
                  title="Purchase Orders"
                  description="Track supplier purchase orders, pending deliveries, and incoming lot receipts."
                />
              }
            />
            <Route
              path="/manufacturing"
              element={<ManufacturingPage defaultTab="orders" title="Manufacturing" />}
            />
            <Route
              path="/production-tracking"
              element={
                <ManufacturingPage
                  defaultTab="traceability"
                  title="Production Tracking"
                  description="Scan opaque QR tokens and trace batch genealogy across stages, QC, and rework."
                />
              }
            />
            <Route
              path="/quality-control"
              element={
                <QualityStoragePage
                  defaultTab="inspections"
                  title="Quality Control"
                  description="Run in-process and final QC inspections, track pass rates, and log non-conformances."
                />
              }
            />
            <Route
              path="/defect-reports"
              element={
                <QualityStoragePage
                  defaultTab="ncr"
                  title="Defect Reports"
                  description="Review non-conformance reports, investigate root causes, and identify defect stages."
                />
              }
            />
            <Route
              path="/rework-management"
              element={
                <QualityStoragePage
                  defaultTab="rework"
                  title="Rework Management"
                  description="Route only affected defective quantities back to originating stages with mandatory reinspection."
                />
              }
            />
            <Route
              path="/storage"
              element={
                <StorageInventoryPage
                  defaultTab="storage"
                  title="Storage"
                  description="Manage finished-goods warehouses, rack put-away, and quarantine holds."
                />
              }
            />
            <Route
              path="/inventory"
              element={
                <StorageInventoryPage
                  defaultTab="inventory"
                  title="Inventory"
                  description="Monitor available finished goods, raw material stock balances, and movement logs."
                />
              }
            />
            <Route
              path="/dispatch"
              element={
                <DispatchClosurePage
                  defaultTab="dispatches"
                  title="Dispatch"
                  description="Validate batch eligibility, authorize shipments, and record customer QC."
                />
              }
            />
            <Route
              path="/delivery-history"
              element={
                <DispatchClosurePage
                  defaultTab="customer-qc"
                  title="Delivery History"
                  description="Review completed deliveries, Ferrero customer QC reports, and closure status."
                />
              }
            />
            <Route path="/reports" element={<ReportsPage />} />
            <Route
              path="/users"
              element={
                <SettingsPage
                  defaultTab="users"
                  title="User Management"
                  description="Manage factory users, department assignments, and role-based access permissions."
                  usersOnly
                />
              }
            />
            <Route path="/settings" element={<SettingsPage defaultTab="company" />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </AppProvider>
    </BrowserRouter>
  );
}
