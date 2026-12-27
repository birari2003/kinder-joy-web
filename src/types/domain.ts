export type ProductType = 'direct' | 'assembly';

export type StageName =
  | 'Molding'
  | 'Pre-Assembly'
  | 'Welding'
  | 'Printing';

export type FullWorkflowStage =
  | StageName
  | 'In-Process QC'
  | 'Storage'
  | 'Final QC'
  | 'Dispatch';

export type POStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Approved'
  | 'Planning'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled';

export type PlanStatus = 'Draft' | 'Pending Approval' | 'Approved' | 'In Production' | 'Completed';

export type BatchStatus =
  | 'Pending'
  | 'In Progress'
  | 'On Hold'
  | 'Rework Required'
  | 'Completed'
  | 'Closed';

export type StageRunStatus =
  | 'Pending'
  | 'In Progress'
  | 'Completed'
  | 'On Hold'
  | 'Rework Required';

export type QCResult = 'Passed' | 'Conditional Pass' | 'Rejected' | 'Pending';

export type NCRSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export type NCRStatus =
  | 'Open'
  | 'Under Investigation'
  | 'Root Cause Identified'
  | 'Rework Ordered'
  | 'Closed';

export type ReworkStatus =
  | 'Pending Approval'
  | 'Approved'
  | 'In Progress'
  | 'Awaiting Reinspect'
  | 'Completed'
  | 'Escalated';

export type ProcurementStatus =
  | 'Requisition'
  | 'Ordered'
  | 'Partially Received'
  | 'Received'
  | 'Cancelled';

export type DispatchStatus =
  | 'Draft'
  | 'Ready for Dispatch'
  | 'Dispatched'
  | 'Customer QC Pending'
  | 'Customer Accepted'
  | 'Customer Rejected'
  | 'Closed';

export type RoleId =
  | 'super_admin'
  | 'production_manager'
  | 'procurement_manager'
  | 'warehouse_manager'
  | 'production_supervisor'
  | 'factory_operator'
  | 'quality_manager'
  | 'qc_inspector'
  | 'dispatch_manager'
  | 'management_viewer';

export type PermissionKey =
  | 'dashboard:view'
  | 'po:view'
  | 'po:manage'
  | 'po:approve'
  | 'planning:manage'
  | 'procurement:view'
  | 'procurement:manage'
  | 'inventory:adjust'
  | 'manufacturing:view'
  | 'manufacturing:operate'
  | 'manufacturing:approve'
  | 'qr:generate'
  | 'quality:view'
  | 'quality:inspect'
  | 'quality:manage'
  | 'rework:approve'
  | 'storage:manage'
  | 'dispatch:view'
  | 'dispatch:manage'
  | 'dispatch:close'
  | 'reports:view'
  | 'settings:manage';

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: {
    total?: number;
    page?: number;
    limit?: number;
    [key: string]: unknown;
  };
}

export interface ApiErrorEnvelope {
  success: false;
  message: string;
  error: {
    code: string;
    details?: unknown;
  };
}

export interface RoleDefinition {
  id: RoleId;
  name: string;
  description: string;
  permissions: PermissionKey[];
}

export interface UserAccount {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  department: string;
  roleId: RoleId;
  active: boolean;
  avatarUrl?: string;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  supervisorName: string;
}

export interface Machine {
  id: string;
  code: string;
  name: string;
  stage: StageName;
  department: string;
  status: 'Active' | 'Maintenance' | 'Idle';
}

export interface Product {
  id: string;
  code: string;
  name: string;
  variant: string;
  type: ProductType;
  workflowVersion: string;
  stages: StageName[];
  unit: string;
  specifications: string;
  active: boolean;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  contactPerson: string;
  email: string;
  location: string;
}

export interface PurchaseOrderItem {
  id: string;
  productId: string;
  productName: string;
  productVariant: string;
  productType: ProductType;
  quantity: number;
  unit: string;
  specifications: string;
  plannedQuantity: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  customerId: string;
  customerName: string;
  customerReference: string;
  poDate: string;
  deliveryDate: string;
  status: POStatus;
  remarks: string;
  documentName?: string;
  items: PurchaseOrderItem[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface ProductionPlan {
  id: string;
  planCode: string;
  poId: string;
  poNumber: string;
  poItemId: string;
  productId: string;
  productName: string;
  productType: ProductType;
  workflowVersion: string;
  requiredQuantity: number;
  availableQuantity: number;
  plannedQuantity: number;
  producedQuantity: number;
  startDate: string;
  expectedCompletionDate: string;
  deliveryDate: string;
  status: PlanStatus;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RawMaterial {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  minimumStock: number;
  currentStock: number;
  reservedStock: number;
  preferredSupplierId: string;
  preferredSupplierName: string;
  description: string;
  active: boolean;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  contactName: string;
  email: string;
  leadTimeDays: number;
}

export interface BOMItem {
  id: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  quantityPerUnit: number;
  wastagePercent: number;
}

export interface BOM {
  id: string;
  productId: string;
  productName: string;
  version: string;
  effectiveDate: string;
  items: BOMItem[];
}

export interface SupplierMaterialLot {
  id: string;
  lotNumber: string;
  materialId: string;
  materialName: string;
  supplierId: string;
  supplierName: string;
  procurementOrderId: string;
  receivedQuantity: number;
  remainingQuantity: number;
  inspectionStatus: 'Pending' | 'Passed' | 'Rejected';
  storageLocation: string;
  receivedDate: string;
  receivedBy: string;
  documentRef?: string;
}

export interface ProcurementOrder {
  id: string;
  orderNumber: string;
  supplierId: string;
  supplierName: string;
  materialId: string;
  materialName: string;
  unit: string;
  orderedQuantity: number;
  receivedQuantity: number;
  pendingQuantity: number;
  expectedDeliveryDate: string;
  status: ProcurementStatus;
  linkedPlanCode?: string;
  remarks: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryTransaction {
  id: string;
  timestamp: string;
  type: 'Receipt' | 'Reservation' | 'Consumption' | 'Adjustment' | 'Release';
  materialId: string;
  materialCode: string;
  materialName: string;
  quantityDelta: number;
  balanceAfter: number;
  lotNumber?: string;
  reference: string;
  actor: string;
  notes: string;
}

export interface QRCodeRecord {
  id: string;
  qrId: string;
  opaqueToken: string;
  batchId: string;
  batchCode: string;
  generatedAt: string;
  generatedBy: string;
  printStatus: 'Not Printed' | 'Printed' | 'Reprinted';
  active: boolean;
  reprintHistory: {
    reprintedAt: string;
    reprintedBy: string;
    reason: string;
  }[];
  scanLogs: {
    scannedAt: string;
    scannedBy: string;
    stage: string;
    action: string;
  }[];
}

export interface ProductionStageRun {
  id: string;
  batchId: string;
  stage: StageName;
  sequenceOrder: number;
  department: string;
  assignedEmployee: string;
  machineName: string;
  status: StageRunStatus;
  startedAt?: string;
  completedAt?: string;
  inputQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  scrapQuantity: number;
  lossQuantity: number;
  wipQuantity: number;
  parameters: Record<string, string | number>;
  checklistCompleted: boolean;
  remarks: string;
  version: number;
}

export interface ProductionBatch {
  id: string;
  batchCode: string;
  planId: string;
  planCode: string;
  poId: string;
  poNumber: string;
  productId: string;
  productName: string;
  productType: ProductType;
  workflowVersion: string;
  parentBatchId?: string;
  parentBatchCode?: string;
  plannedQuantity: number;
  actualAcceptedQuantity: number;
  currentStage: FullWorkflowStage;
  status: BatchStatus;
  supervisor: string;
  materialLotNumbers: string[];
  qrId?: string;
  stageRuns: ProductionStageRun[];
  qualityHold: boolean;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface DefectCategory {
  id: string;
  code: string;
  name: string;
  defaultStage: StageName | 'Unknown';
  description: string;
  active: boolean;
}

export interface QualityInspection {
  id: string;
  inspectionCode: string;
  type: 'In-Process QC' | 'Final QC';
  batchId: string;
  batchCode: string;
  productName: string;
  stage: string;
  inputQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  defectCategory?: string;
  checklistPassed: boolean;
  inspector: string;
  inspectionDate: string;
  result: QCResult;
  remarks: string;
  isReworkReinspection?: boolean;
  reworkOrderCode?: string;
}

export interface NonConformanceReport {
  id: string;
  ncrNumber: string;
  batchId: string;
  batchCode: string;
  productName: string;
  defectiveQuantity: number;
  defectCategory: string;
  defectDescription: string;
  detectionStage: string;
  detectedBy: string;
  detectedAt: string;
  originatingStage: StageName | 'Unknown';
  rootCause: string;
  severity: NCRSeverity;
  status: NCRStatus;
  correctiveAction: string;
  approvedBy?: string;
  customerReportRef?: string;
}

export interface ReworkOperation {
  id: string;
  stage: StageName | 'Re-Inspection';
  assignedEmployee: string;
  machineName: string;
  status: 'Pending' | 'In Progress' | 'Completed';
  inputQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  completedAt?: string;
  remarks: string;
}

export interface ReworkOrder {
  id: string;
  reworkCode: string;
  cycleNumber: number;
  originalBatchId: string;
  originalBatchCode: string;
  productName: string;
  ncrId: string;
  ncrNumber: string;
  affectedQuantity: number;
  defectName: string;
  originatingStage: StageName | 'Unknown';
  reworkRoute: StageName[];
  assignedDepartment: string;
  assignedSupervisor: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  dueDate: string;
  status: ReworkStatus;
  approvedBy?: string;
  operations: ReworkOperation[];
  createdAt: string;
  updatedAt: string;
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  location: string;
  racks: string[];
}

export interface StorageRecord {
  id: string;
  warehouseId: string;
  warehouseName: string;
  rack: string;
  batchId: string;
  batchCode: string;
  productName: string;
  quantity: number;
  dispatchedQuantity: number;
  storedDate: string;
  qcEligible: boolean;
  status: 'Stored' | 'Partially Dispatched' | 'Fully Dispatched' | 'Quality Hold';
}

export interface DispatchOrder {
  id: string;
  dispatchCode: string;
  poId: string;
  poNumber: string;
  batchId: string;
  batchCode: string;
  productName: string;
  customerName: string;
  dispatchQuantity: number;
  dispatchDate: string;
  transporter: string;
  vehicleNumber: string;
  deliveryDocument: string;
  invoiceRef: string;
  remarks: string;
  status: DispatchStatus;
  authorizedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerQualityReport {
  id: string;
  reportCode: string;
  customerReference: string;
  dispatchId: string;
  dispatchCode: string;
  batchId: string;
  batchCode: string;
  productName: string;
  inspectedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  defectDetails: string;
  defectCategory: string;
  customerRemarks: string;
  inspectionDate: string;
  linkedNcrId?: string;
  linkedNcrNumber?: string;
  status: 'Pending Resolution' | 'Under Rework' | 'Resolved' | 'Closed';
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  createdAt: string;
  read: boolean;
  link?: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actor: string;
  role: RoleId;
  module: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}

export interface CompanySettings {
  companyName: string;
  plantName: string;
  email: string;
  phone: string;
  address: string;
  qrPrefix: string;
  autoReserveMaterials: boolean;
  requireFinalQcApproval: boolean;
  allowNegativeStock: boolean;
  auditRetentionDays: number;
}

export interface FactoryDatabase {
  company: CompanySettings;
  roles: RoleDefinition[];
  users: UserAccount[];
  departments: Department[];
  machines: Machine[];
  customers: Customer[];
  products: Product[];
  suppliers: Supplier[];
  rawMaterials: RawMaterial[];
  boms: BOM[];
  supplierLots: SupplierMaterialLot[];
  procurementOrders: ProcurementOrder[];
  inventoryTransactions: InventoryTransaction[];
  purchaseOrders: PurchaseOrder[];
  productionPlans: ProductionPlan[];
  batches: ProductionBatch[];
  qrCodes: QRCodeRecord[];
  defects: DefectCategory[];
  qualityInspections: QualityInspection[];
  ncrs: NonConformanceReport[];
  reworkOrders: ReworkOrder[];
  warehouses: Warehouse[];
  storageRecords: StorageRecord[];
  dispatches: DispatchOrder[];
  customerReports: CustomerQualityReport[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
  idempotencyKeys: Record<string, { timestamp: string; response: unknown }>;
}

export interface DashboardSummary {
  kpis: {
    totalPOs: number;
    productionBatches: number;
    plannedQuantity: number;
    producedQuantity: number;
    pendingProduction: number;
    poWeeklyDelta: number;
    batchWeeklyDelta: number;
  };
  productionTrend: {
    date: string;
    planned: number;
    produced: number;
  }[];
  stageProgress: {
    stage: StageName;
    label: string;
    completionPercent: number;
    completedBatches: number;
    totalBatches: number;
  }[];
  qualityOverview: {
    passed: number;
    rejected: number;
    rework: number;
    passRate: number;
  };
  onTimeDelivery: {
    percent: number;
    weeklyDelta: number;
  };
  inventoryStatus: {
    rawMaterialKg: number;
    finishedGoodsPcs: number;
    lowStockCount: number;
  };
  recentActivities: AuditLog[];
}
