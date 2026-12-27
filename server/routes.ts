import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type {
  PermissionKey,
  ProductionBatch,
  ProductionStageRun,
  RoleId,
  StageName,
} from '../src/types/domain.js';
import {
  appendAudit,
  appendNotification,
  checkIdempotency,
  computeDashboardSummary,
  generateId,
  generateOpaqueToken,
  getDb,
  hasPermission,
  recordIdempotency,
  resetDb,
  saveDb,
} from './store.js';

export const apiRouter = Router();

interface ActorContext {
  name: string;
  role: RoleId;
  idempotencyKey?: string;
}

function getActor(req: Request): ActorContext {
  const roleHeader = (req.headers['x-actor-role'] as string | undefined) || 'super_admin';
  const nameHeader = (req.headers['x-actor-name'] as string | undefined) || 'Gaurav Birari';
  const idempotencyKey = req.headers['x-idempotency-key'] as string | undefined;
  return {
    name: decodeURIComponent(nameHeader),
    role: roleHeader as RoleId,
    idempotencyKey,
  };
}

function sendOk<T>(res: Response, message: string, data: T, meta?: Record<string, unknown>, status = 200): void {
  res.status(status).json({ success: true, message, data, ...(meta ? { meta } : {}) });
}

function sendErr(res: Response, status: number, code: string, message: string, details?: unknown): void {
  res.status(status).json({ success: false, message, error: { code, details } });
}

function requirePerm(req: Request, res: Response, perm: PermissionKey): ActorContext | null {
  const actor = getActor(req);
  if (!hasPermission(actor.role, perm)) {
    sendErr(
      res,
      403,
      'FORBIDDEN',
      `Role "${actor.role}" does not have permission "${perm}".`
    );
    return null;
  }
  return actor;
}

// ============================================================
// HEALTH & OPENAPI CONTRACT (Flutter Mobile Ready)
// ============================================================
apiRouter.get('/health', (_req, res) => {
  sendOk(res, 'Kinder Joy Manufacturing API operational', {
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

apiRouter.get('/openapi.json', (_req, res) => {
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'Kinder Joy Toy Manufacturing Management API',
      version: '1.0.0',
      description: 'Centralized REST API for Web Portal and future Flutter QR Mobile App.',
    },
    servers: [{ url: '/api/v1' }],
    paths: {
      '/dashboard': { get: { summary: 'Get aggregated dashboard KPIs and trends' } },
      '/purchase-orders': { get: { summary: 'List POs' }, post: { summary: 'Create PO' } },
      '/production-plans': { get: { summary: 'List plans' }, post: { summary: 'Create production plan' } },
      '/procurement/overview': { get: { summary: 'Get raw materials, BOMs, lots, orders, ledger' } },
      '/batches': { get: { summary: 'List production batches' }, post: { summary: 'Create batch with QR' } },
      '/batches/{id}/stages/{stageId}': { patch: { summary: 'Start, update, or complete stage run with reconciliation' } },
      '/qr/scan/{token}': { post: { summary: 'Scan opaque QR token for Flutter mobile or web lookup' } },
      '/quality/overview': { get: { summary: 'Get QC inspections, NCRs, rework orders, defects, storage' } },
      '/rework': { post: { summary: 'Create rework order from NCR' } },
      '/dispatch/overview': { get: { summary: 'Get dispatches, customer QC reports, eligible stock' } },
      '/reports/{type}': { get: { summary: 'Get structured report dataset' } },
      '/settings': { get: { summary: 'Get system settings, RBAC matrix, machines, audit logs' } },
    },
  });
});

// ============================================================
// DASHBOARD
// ============================================================
apiRouter.get('/dashboard', (req, res) => {
  const range = (req.query.range as string) || '7d';
  const summary = computeDashboardSummary(range);
  sendOk(res, 'Dashboard metrics retrieved', summary);
});

// ============================================================
// BOOTSTRAP REFERENCE DATA
// ============================================================
apiRouter.get('/reference', (_req, res) => {
  const db = getDb();
  sendOk(res, 'Reference data loaded', {
    company: db.company,
    roles: db.roles,
    users: db.users,
    customers: db.customers,
    products: db.products,
    suppliers: db.suppliers,
    departments: db.departments,
    machines: db.machines,
    defects: db.defects,
    warehouses: db.warehouses,
  });
});

// ============================================================
// NOTIFICATIONS
// ============================================================
apiRouter.get('/notifications', (_req, res) => {
  const db = getDb();
  sendOk(res, 'Notifications retrieved', db.notifications);
});

apiRouter.post('/notifications/read-all', (_req, res) => {
  const db = getDb();
  db.notifications.forEach((n) => {
    n.read = true;
  });
  saveDb();
  sendOk(res, 'All notifications marked as read', db.notifications);
});

// ============================================================
// DEMAND & PLANNING (Purchase Orders + Production Plans)
// ============================================================
apiRouter.get('/purchase-orders', (req, res) => {
  const db = getDb();
  const search = ((req.query.search as string) || '').toLowerCase().trim();
  const status = (req.query.status as string) || '';
  const customer = (req.query.customer as string) || '';

  const filtered = db.purchaseOrders.filter((po) => {
    if (status && status !== 'All' && po.status !== status) return false;
    if (customer && customer !== 'All' && po.customerId !== customer) return false;
    if (search) {
      const hitPo = po.poNumber.toLowerCase().includes(search);
      const hitCust = po.customerName.toLowerCase().includes(search);
      const hitProd = po.items.some((i) => i.productName.toLowerCase().includes(search));
      if (!hitPo && !hitCust && !hitProd) return false;
    }
    return true;
  });

  sendOk(res, 'Purchase orders retrieved', {
    purchaseOrders: filtered,
    productionPlans: db.productionPlans,
    boms: db.boms,
    rawMaterials: db.rawMaterials,
  }, { total: filtered.length });
});

const createPOSchema = z.object({
  customerId: z.string().min(1),
  customerReference: z.string().min(1),
  poDate: z.string().min(8),
  deliveryDate: z.string().min(8),
  remarks: z.string().optional().default(''),
  documentName: z.string().optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().positive(),
        specifications: z.string().optional().default(''),
      })
    )
    .min(1),
});

apiRouter.post('/purchase-orders', (req, res) => {
  const actor = requirePerm(req, res, 'po:manage');
  if (!actor) return;

  const parsed = createPOSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid purchase order details.', parsed.error.flatten());
  }

  const data = parsed.data;
  if (new Date(data.deliveryDate) < new Date(data.poDate)) {
    return sendErr(res, 400, 'INVALID_DATES', 'Delivery date cannot be earlier than PO date.');
  }

  const db = getDb();
  const customer = db.customers.find((c) => c.id === data.customerId);
  if (!customer) return sendErr(res, 404, 'CUSTOMER_NOT_FOUND', 'Selected customer not found.');

  const seq = db.purchaseOrders.length + 1;
  const poNumber = `FR-2026-${String(seq).padStart(3, '0')}`;
  const now = new Date().toISOString();

  const items = data.items.map((item) => {
    const prod = db.products.find((p) => p.id === item.productId);
    if (!prod) throw new Error(`Product ${item.productId} not found`);
    return {
      id: generateId('poi'),
      productId: prod.id,
      productName: prod.name,
      productVariant: prod.variant,
      productType: prod.type,
      quantity: item.quantity,
      unit: prod.unit,
      specifications: item.specifications || prod.specifications,
      plannedQuantity: 0,
    };
  });

  const po = {
    id: generateId('po'),
    poNumber,
    customerId: customer.id,
    customerName: customer.name,
    customerReference: data.customerReference,
    poDate: data.poDate,
    deliveryDate: data.deliveryDate,
    status: 'Submitted' as const,
    remarks: data.remarks,
    documentName: data.documentName,
    items,
    createdBy: actor.name,
    createdAt: now,
    updatedAt: now,
    version: 1,
  };

  db.purchaseOrders.unshift(po);
  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Demand & Planning',
    action: 'PO_CREATED',
    entityType: 'PurchaseOrder',
    entityId: po.id,
    summary: `Purchase Order ${po.poNumber} created for ${customer.name}`,
  });
  appendNotification({
    title: `New PO ${po.poNumber}`,
    message: `${customer.name} submitted ${items.reduce((s, i) => s + i.quantity, 0).toLocaleString()} pcs.`,
    type: 'info',
    link: '/demand-planning',
  });
  saveDb();

  sendOk(res, `Purchase Order ${poNumber} created successfully.`, po, undefined, 201);
});

apiRouter.patch('/purchase-orders/:id/status', (req, res) => {
  const actor = requirePerm(req, res, 'po:approve');
  if (!actor) return;

  const db = getDb();
  const po = db.purchaseOrders.find((p) => p.id === req.params.id);
  if (!po) return sendErr(res, 404, 'PO_NOT_FOUND', 'Purchase Order not found.');

  const statusSchema = z.object({
    status: z.enum(['Draft', 'Submitted', 'Under Review', 'Approved', 'Planning', 'In Progress', 'Completed', 'Cancelled']),
  });
  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid status value.');

  po.status = parsed.data.status;
  po.updatedAt = new Date().toISOString();
  po.version += 1;

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Demand & Planning',
    action: 'PO_STATUS_UPDATED',
    entityType: 'PurchaseOrder',
    entityId: po.id,
    summary: `PO ${po.poNumber} moved to ${po.status}`,
  });
  saveDb();

  sendOk(res, `PO ${po.poNumber} status updated to ${po.status}.`, po);
});

const createPlanSchema = z.object({
  poId: z.string().min(1),
  poItemId: z.string().min(1),
  availableQuantity: z.number().int().min(0).default(0),
  plannedQuantity: z.number().int().positive(),
  startDate: z.string().min(8),
  expectedCompletionDate: z.string().min(8),
});

apiRouter.post('/production-plans', (req, res) => {
  const actor = requirePerm(req, res, 'planning:manage');
  if (!actor) return;

  const parsed = createPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid production plan input.', parsed.error.flatten());
  }

  const db = getDb();
  const po = db.purchaseOrders.find((p) => p.id === parsed.data.poId);
  if (!po) return sendErr(res, 404, 'PO_NOT_FOUND', 'Purchase order not found.');
  if (!['Approved', 'Planning', 'In Progress'].includes(po.status)) {
    return sendErr(res, 400, 'PO_NOT_APPROVED', 'Only approved purchase orders can generate production plans.');
  }

  const item = po.items.find((i) => i.id === parsed.data.poItemId);
  if (!item) return sendErr(res, 404, 'PO_ITEM_NOT_FOUND', 'PO line item not found.');

  const remaining = item.quantity - item.plannedQuantity;
  if (parsed.data.plannedQuantity > remaining) {
    return sendErr(
      res,
      400,
      'EXCEEDS_DEMAND',
      `Planned quantity (${parsed.data.plannedQuantity}) exceeds remaining approved demand (${remaining}).`
    );
  }

  const product = db.products.find((p) => p.id === item.productId);
  if (!product) return sendErr(res, 404, 'PRODUCT_NOT_FOUND', 'Product not found.');

  const now = new Date().toISOString();
  const planCode = `PLAN-2026-${String(db.productionPlans.length + 1).padStart(3, '0')}`;
  const plan = {
    id: generateId('plan'),
    planCode,
    poId: po.id,
    poNumber: po.poNumber,
    poItemId: item.id,
    productId: product.id,
    productName: product.name,
    productType: product.type,
    workflowVersion: product.workflowVersion,
    requiredQuantity: item.quantity,
    availableQuantity: parsed.data.availableQuantity,
    plannedQuantity: parsed.data.plannedQuantity,
    producedQuantity: 0,
    startDate: parsed.data.startDate,
    expectedCompletionDate: parsed.data.expectedCompletionDate,
    deliveryDate: po.deliveryDate,
    status: 'Approved' as const,
    approvedBy: actor.name,
    createdAt: now,
    updatedAt: now,
  };

  item.plannedQuantity += parsed.data.plannedQuantity;
  if (po.status === 'Approved') po.status = 'Planning';
  po.updatedAt = now;

  db.productionPlans.unshift(plan);
  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Demand & Planning',
    action: 'PLAN_CREATED',
    entityType: 'ProductionPlan',
    entityId: plan.id,
    summary: `Production plan ${plan.planCode} created for ${po.poNumber} (${plan.plannedQuantity.toLocaleString()} pcs)`,
  });
  saveDb();

  sendOk(res, `Production plan ${planCode} created.`, plan, undefined, 201);
});

// ============================================================
// PROCUREMENT & MATERIAL
// ============================================================
apiRouter.get('/procurement/overview', (_req, res) => {
  const db = getDb();
  sendOk(res, 'Procurement & Material data retrieved', {
    rawMaterials: db.rawMaterials,
    suppliers: db.suppliers,
    boms: db.boms,
    supplierLots: db.supplierLots,
    procurementOrders: db.procurementOrders,
    inventoryTransactions: db.inventoryTransactions,
    productionPlans: db.productionPlans,
  });
});

apiRouter.post('/procurement/materials', (req, res) => {
  const actor = requirePerm(req, res, 'procurement:manage');
  if (!actor) return;

  const schema = z.object({
    code: z.string().min(2),
    name: z.string().min(2),
    category: z.string().min(2),
    unit: z.string().min(1),
    minimumStock: z.number().min(0),
    currentStock: z.number().min(0).default(0),
    preferredSupplierId: z.string().min(1),
    description: z.string().optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid raw material data.', parsed.error.flatten());

  const db = getDb();
  const sup = db.suppliers.find((s) => s.id === parsed.data.preferredSupplierId);
  if (!sup) return sendErr(res, 404, 'SUPPLIER_NOT_FOUND', 'Supplier not found.');

  const mat = {
    id: generateId('mat'),
    code: parsed.data.code.toUpperCase(),
    name: parsed.data.name,
    category: parsed.data.category,
    unit: parsed.data.unit,
    minimumStock: parsed.data.minimumStock,
    currentStock: parsed.data.currentStock,
    reservedStock: 0,
    preferredSupplierId: sup.id,
    preferredSupplierName: sup.name,
    description: parsed.data.description,
    active: true,
  };
  db.rawMaterials.push(mat);

  if (mat.currentStock > 0) {
    db.inventoryTransactions.unshift({
      id: generateId('tx'),
      timestamp: new Date().toISOString(),
      type: 'Adjustment',
      materialId: mat.id,
      materialCode: mat.code,
      materialName: mat.name,
      quantityDelta: mat.currentStock,
      balanceAfter: mat.currentStock,
      reference: 'OPENING-STOCK',
      actor: actor.name,
      notes: 'Initial raw material master setup.',
    });
  }

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Procurement & Material',
    action: 'MATERIAL_CREATED',
    entityType: 'RawMaterial',
    entityId: mat.id,
    summary: `Added raw material ${mat.code} (${mat.name})`,
  });
  saveDb();

  sendOk(res, `Material ${mat.code} added.`, mat, undefined, 201);
});

apiRouter.post('/procurement/orders', (req, res) => {
  const actor = requirePerm(req, res, 'procurement:manage');
  if (!actor) return;

  const schema = z.object({
    supplierId: z.string().min(1),
    materialId: z.string().min(1),
    orderedQuantity: z.number().positive(),
    expectedDeliveryDate: z.string().min(8),
    linkedPlanCode: z.string().optional(),
    remarks: z.string().optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid procurement order.', parsed.error.flatten());

  const db = getDb();
  const sup = db.suppliers.find((s) => s.id === parsed.data.supplierId);
  const mat = db.rawMaterials.find((m) => m.id === parsed.data.materialId);
  if (!sup || !mat) return sendErr(res, 404, 'NOT_FOUND', 'Supplier or material not found.');

  const now = new Date().toISOString();
  const order = {
    id: generateId('pr'),
    orderNumber: `PO-RM-2026-${101 + db.procurementOrders.length}`,
    supplierId: sup.id,
    supplierName: sup.name,
    materialId: mat.id,
    materialName: mat.name,
    unit: mat.unit,
    orderedQuantity: parsed.data.orderedQuantity,
    receivedQuantity: 0,
    pendingQuantity: parsed.data.orderedQuantity,
    expectedDeliveryDate: parsed.data.expectedDeliveryDate,
    status: 'Ordered' as const,
    linkedPlanCode: parsed.data.linkedPlanCode,
    remarks: parsed.data.remarks,
    createdBy: actor.name,
    createdAt: now,
    updatedAt: now,
  };
  db.procurementOrders.unshift(order);

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Procurement & Material',
    action: 'PROCUREMENT_ORDER_CREATED',
    entityType: 'ProcurementOrder',
    entityId: order.id,
    summary: `Ordered ${order.orderedQuantity} ${order.unit} of ${mat.name} from ${sup.name}`,
  });
  saveDb();

  sendOk(res, `Procurement order ${order.orderNumber} created.`, order, undefined, 201);
});

apiRouter.post('/procurement/orders/:id/receive', (req, res) => {
  const actor = requirePerm(req, res, 'procurement:manage');
  if (!actor) return;

  const cached = checkIdempotency(actor.idempotencyKey);
  if (cached) return res.json(cached);

  const schema = z.object({
    receivedQuantity: z.number().positive(),
    lotNumber: z.string().min(3),
    storageLocation: z.string().min(2),
    inspectionStatus: z.enum(['Pending', 'Passed', 'Rejected']),
    documentRef: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid receipt details.', parsed.error.flatten());

  const db = getDb();
  const order = db.procurementOrders.find((o) => o.id === req.params.id);
  if (!order) return sendErr(res, 404, 'ORDER_NOT_FOUND', 'Procurement order not found.');

  if (parsed.data.receivedQuantity > order.pendingQuantity) {
    return sendErr(res, 400, 'EXCEEDS_PENDING', `Received quantity cannot exceed pending (${order.pendingQuantity}).`);
  }

  const mat = db.rawMaterials.find((m) => m.id === order.materialId);
  if (!mat) return sendErr(res, 404, 'MATERIAL_NOT_FOUND', 'Material not found.');

  order.receivedQuantity += parsed.data.receivedQuantity;
  order.pendingQuantity = Math.max(0, order.orderedQuantity - order.receivedQuantity);
  order.status = order.pendingQuantity === 0 ? 'Received' : 'Partially Received';
  order.updatedAt = new Date().toISOString();

  const lot = {
    id: generateId('lot'),
    lotNumber: parsed.data.lotNumber,
    materialId: mat.id,
    materialName: mat.name,
    supplierId: order.supplierId,
    supplierName: order.supplierName,
    procurementOrderId: order.id,
    receivedQuantity: parsed.data.receivedQuantity,
    remainingQuantity: parsed.data.inspectionStatus === 'Passed' ? parsed.data.receivedQuantity : 0,
    inspectionStatus: parsed.data.inspectionStatus,
    storageLocation: parsed.data.storageLocation,
    receivedDate: new Date().toISOString().slice(0, 10),
    receivedBy: actor.name,
    documentRef: parsed.data.documentRef,
  };
  db.supplierLots.unshift(lot);

  // Only passed inspection stock becomes available for production!
  if (parsed.data.inspectionStatus === 'Passed') {
    mat.currentStock += parsed.data.receivedQuantity;
    db.inventoryTransactions.unshift({
      id: generateId('tx'),
      timestamp: new Date().toISOString(),
      type: 'Receipt',
      materialId: mat.id,
      materialCode: mat.code,
      materialName: mat.name,
      quantityDelta: parsed.data.receivedQuantity,
      balanceAfter: mat.currentStock,
      lotNumber: lot.lotNumber,
      reference: order.orderNumber,
      actor: actor.name,
      notes: `Passed incoming QC (${lot.documentRef || 'No COA ref'}). Stored at ${lot.storageLocation}.`,
    });
  }

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Procurement & Material',
    action: 'MATERIAL_RECEIVED',
    entityType: 'SupplierMaterialLot',
    entityId: lot.id,
    summary: `Received ${lot.receivedQuantity} ${mat.unit} of ${mat.name} (Lot ${lot.lotNumber}, ${lot.inspectionStatus})`,
  });
  saveDb();

  const payload = { success: true, message: `Material lot ${lot.lotNumber} recorded.`, data: { order, lot } };
  recordIdempotency(actor.idempotencyKey, payload);
  res.status(201).json(payload);
});

apiRouter.post('/procurement/adjust', (req, res) => {
  const actor = requirePerm(req, res, 'inventory:adjust');
  if (!actor) return;

  const schema = z.object({
    materialId: z.string().min(1),
    quantityDelta: z.number().refine((v) => v !== 0, 'Adjustment cannot be zero'),
    notes: z.string().min(3),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid adjustment.', parsed.error.flatten());

  const db = getDb();
  const mat = db.rawMaterials.find((m) => m.id === parsed.data.materialId);
  if (!mat) return sendErr(res, 404, 'MATERIAL_NOT_FOUND', 'Material not found.');

  const nextBalance = mat.currentStock + parsed.data.quantityDelta;
  if (nextBalance < 0 && !db.company.allowNegativeStock) {
    return sendErr(res, 400, 'NEGATIVE_STOCK', 'Negative inventory is disabled by company policy.');
  }

  mat.currentStock = nextBalance;
  const tx = {
    id: generateId('tx'),
    timestamp: new Date().toISOString(),
    type: 'Adjustment' as const,
    materialId: mat.id,
    materialCode: mat.code,
    materialName: mat.name,
    quantityDelta: parsed.data.quantityDelta,
    balanceAfter: nextBalance,
    reference: 'MANUAL-ADJ',
    actor: actor.name,
    notes: parsed.data.notes,
  };
  db.inventoryTransactions.unshift(tx);
  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Procurement & Material',
    action: 'INVENTORY_ADJUSTED',
    entityType: 'RawMaterial',
    entityId: mat.id,
    summary: `Adjusted ${mat.code} by ${parsed.data.quantityDelta > 0 ? '+' : ''}${parsed.data.quantityDelta} ${mat.unit}`,
  });
  saveDb();

  sendOk(res, 'Inventory adjusted and logged.', tx);
});

// ============================================================
// MANUFACTURING (Batches, Stages, QR Traceability)
// ============================================================
apiRouter.get('/batches', (req, res) => {
  const db = getDb();
  const search = ((req.query.search as string) || '').toLowerCase().trim();
  const stage = (req.query.stage as string) || '';
  const status = (req.query.status as string) || '';

  const filtered = db.batches.filter((b) => {
    if (status && status !== 'All' && b.status !== status) return false;
    if (stage && stage !== 'All') {
      const hasActiveStage = b.currentStage === stage || b.stageRuns.some((sr) => sr.stage === stage && sr.status !== 'Completed');
      if (!hasActiveStage && b.currentStage !== stage) return false;
    }
    if (search) {
      const hit =
        b.batchCode.toLowerCase().includes(search) ||
        b.poNumber.toLowerCase().includes(search) ||
        b.productName.toLowerCase().includes(search) ||
        (b.qrId || '').toLowerCase().includes(search);
      if (!hit) return false;
    }
    return true;
  });

  sendOk(res, 'Batches retrieved', {
    batches: filtered,
    qrCodes: db.qrCodes,
    productionPlans: db.productionPlans,
    supplierLots: db.supplierLots.filter((l) => l.inspectionStatus === 'Passed'),
    machines: db.machines,
  });
});

apiRouter.post('/batches', (req, res) => {
  const actor = requirePerm(req, res, 'manufacturing:operate');
  if (!actor) return;

  const schema = z.object({
    planId: z.string().min(1),
    plannedQuantity: z.number().int().positive(),
    supervisor: z.string().min(2),
    materialLotNumbers: z.array(z.string()).default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid batch creation payload.', parsed.error.flatten());

  const db = getDb();
  const plan = db.productionPlans.find((p) => p.id === parsed.data.planId);
  if (!plan) return sendErr(res, 404, 'PLAN_NOT_FOUND', 'Production plan not found.');

  const product = db.products.find((p) => p.id === plan.productId);
  if (!product) return sendErr(res, 404, 'PRODUCT_NOT_FOUND', 'Product not found.');

  const batchSeq = 16 + db.batches.length;
  const batchCode = `BATCH-${String(batchSeq).padStart(3, '0')}`;
  const batchId = generateId('batch');
  const qrId = `${db.company.qrPrefix}-2026-${String(db.qrCodes.length + 100).padStart(4, '0')}`;
  const now = new Date().toISOString();

  const stageRuns: ProductionStageRun[] = product.stages.map((st, idx) => {
    const machine = db.machines.find((m) => m.stage === st && m.status === 'Active');
    const dept = db.departments.find((d) => d.name === st);
    return {
      id: generateId('sr'),
      batchId,
      stage: st,
      sequenceOrder: idx + 1,
      department: dept?.name || st,
      assignedEmployee: dept?.supervisorName || parsed.data.supervisor,
      machineName: machine?.name || `${st} Station 01`,
      status: 'Pending',
      inputQuantity: idx === 0 ? parsed.data.plannedQuantity : 0,
      acceptedQuantity: 0,
      rejectedQuantity: 0,
      scrapQuantity: 0,
      lossQuantity: 0,
      wipQuantity: idx === 0 ? parsed.data.plannedQuantity : 0,
      parameters: {},
      checklistCompleted: false,
      remarks: '',
      version: 1,
    };
  });

  const batch: ProductionBatch = {
    id: batchId,
    batchCode,
    planId: plan.id,
    planCode: plan.planCode,
    poId: plan.poId,
    poNumber: plan.poNumber,
    productId: product.id,
    productName: product.name,
    productType: product.type,
    workflowVersion: product.workflowVersion,
    plannedQuantity: parsed.data.plannedQuantity,
    actualAcceptedQuantity: 0,
    currentStage: product.stages[0],
    status: 'Pending',
    supervisor: parsed.data.supervisor,
    materialLotNumbers: parsed.data.materialLotNumbers,
    qrId,
    stageRuns,
    qualityHold: false,
    createdAt: now,
    updatedAt: now,
    version: 1,
  };

  const qr = {
    id: generateId('qr'),
    qrId,
    opaqueToken: generateOpaqueToken(),
    batchId,
    batchCode,
    generatedAt: now,
    generatedBy: actor.name,
    printStatus: 'Not Printed' as const,
    active: true,
    reprintHistory: [],
    scanLogs: [],
  };

  db.batches.unshift(batch);
  db.qrCodes.unshift(qr);
  plan.status = 'In Production';
  plan.updatedAt = now;

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Manufacturing',
    action: 'BATCH_CREATED',
    entityType: 'ProductionBatch',
    entityId: batch.id,
    summary: `Batch ${batch.batchCode} created (${batch.plannedQuantity.toLocaleString()} pcs, QR ${qrId})`,
  });
  saveDb();

  sendOk(res, `Batch ${batchCode} created with unique QR ${qrId}.`, { batch, qr }, undefined, 201);
});

apiRouter.post('/batches/:id/split', (req, res) => {
  const actor = requirePerm(req, res, 'manufacturing:approve');
  if (!actor) return;

  const schema = z.object({
    splitQuantity: z.number().int().positive(),
    reason: z.string().min(3),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid split request.', parsed.error.flatten());

  const db = getDb();
  const parent = db.batches.find((b) => b.id === req.params.id);
  if (!parent) return sendErr(res, 404, 'BATCH_NOT_FOUND', 'Parent batch not found.');
  if (parsed.data.splitQuantity >= parent.plannedQuantity) {
    return sendErr(res, 400, 'INVALID_SPLIT_QTY', 'Split quantity must be smaller than parent batch quantity.');
  }

  const now = new Date().toISOString();
  const childId = generateId('batch');
  const childCode = `${parent.batchCode}-S${Math.floor(Math.random() * 9 + 1)}`;
  const qrId = `${db.company.qrPrefix}-2026-${String(db.qrCodes.length + 200).padStart(4, '0')}`;

  parent.plannedQuantity -= parsed.data.splitQuantity;
  parent.version += 1;
  parent.updatedAt = now;

  const child: ProductionBatch = {
    ...parent,
    id: childId,
    batchCode: childCode,
    parentBatchId: parent.id,
    parentBatchCode: parent.batchCode,
    plannedQuantity: parsed.data.splitQuantity,
    actualAcceptedQuantity: 0,
    qrId,
    status: 'Pending',
    stageRuns: parent.stageRuns.map((sr, i) => ({
      ...sr,
      id: generateId('sr'),
      batchId: childId,
      status: 'Pending',
      startedAt: undefined,
      completedAt: undefined,
      inputQuantity: i === 0 ? parsed.data.splitQuantity : 0,
      acceptedQuantity: 0,
      rejectedQuantity: 0,
      scrapQuantity: 0,
      lossQuantity: 0,
      wipQuantity: i === 0 ? parsed.data.splitQuantity : 0,
      version: 1,
    })),
    createdAt: now,
    updatedAt: now,
    version: 1,
  };

  db.batches.unshift(child);
  db.qrCodes.unshift({
    id: generateId('qr'),
    qrId,
    opaqueToken: generateOpaqueToken(),
    batchId: childId,
    batchCode: childCode,
    generatedAt: now,
    generatedBy: actor.name,
    printStatus: 'Not Printed',
    active: true,
    reprintHistory: [],
    scanLogs: [],
  });

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Manufacturing',
    action: 'BATCH_SPLIT',
    entityType: 'ProductionBatch',
    entityId: child.id,
    summary: `Split ${child.plannedQuantity} pcs from ${parent.batchCode} into ${child.batchCode} (${parsed.data.reason})`,
  });
  saveDb();

  sendOk(res, `Child batch ${childCode} created from ${parent.batchCode}.`, child, undefined, 201);
});

apiRouter.patch('/batches/:id/stages/:stageId', (req, res) => {
  const actor = requirePerm(req, res, 'manufacturing:operate');
  if (!actor) return;

  const schema = z.object({
    action: z.enum(['start', 'update', 'complete']),
    expectedVersion: z.number().int().positive(),
    acceptedQuantity: z.number().int().min(0),
    rejectedQuantity: z.number().int().min(0),
    scrapQuantity: z.number().int().min(0),
    lossQuantity: z.number().int().min(0),
    wipQuantity: z.number().int().min(0),
    checklistCompleted: z.boolean().default(false),
    remarks: z.string().optional().default(''),
    assignedEmployee: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid stage update.', parsed.error.flatten());

  const db = getDb();
  const batch = db.batches.find((b) => b.id === req.params.id);
  if (!batch) return sendErr(res, 404, 'BATCH_NOT_FOUND', 'Batch not found.');

  const idx = batch.stageRuns.findIndex((sr) => sr.id === req.params.stageId);
  if (idx === -1) return sendErr(res, 404, 'STAGE_NOT_FOUND', 'Stage run not found.');

  const stageRun = batch.stageRuns[idx];

  // Optimistic concurrency guard
  if (stageRun.version !== parsed.data.expectedVersion) {
    return sendErr(
      res,
      409,
      'CONCURRENT_UPDATE',
      'This operation was updated by another user. Refresh and try again.'
    );
  }

  // Enforce sequential stage workflow (cannot skip!)
  if (idx > 0 && batch.stageRuns[idx - 1].status !== 'Completed') {
    return sendErr(
      res,
      400,
      'INVALID_WORKFLOW_TRANSITION',
      `Cannot operate on ${stageRun.stage} before completing ${batch.stageRuns[idx - 1].stage}.`
    );
  }

  const now = new Date().toISOString();

  if (parsed.data.action === 'start') {
    stageRun.status = 'In Progress';
    stageRun.startedAt = stageRun.startedAt || now;
    stageRun.version += 1;
    batch.status = 'In Progress';
    batch.currentStage = stageRun.stage;
  } else {
    // STRICT Quantity Reconciliation invariant
    const sum =
      parsed.data.acceptedQuantity +
      parsed.data.rejectedQuantity +
      parsed.data.scrapQuantity +
      parsed.data.lossQuantity +
      parsed.data.wipQuantity;
    if (sum !== stageRun.inputQuantity) {
      return sendErr(
        res,
        400,
        'QUANTITY_MISMATCH',
        `Quantity reconciliation failed: Input (${stageRun.inputQuantity}) must equal Accepted + Rejected + Scrap + Loss + WIP (${sum}).`
      );
    }

    stageRun.acceptedQuantity = parsed.data.acceptedQuantity;
    stageRun.rejectedQuantity = parsed.data.rejectedQuantity;
    stageRun.scrapQuantity = parsed.data.scrapQuantity;
    stageRun.lossQuantity = parsed.data.lossQuantity;
    stageRun.wipQuantity = parsed.data.wipQuantity;
    stageRun.checklistCompleted = parsed.data.checklistCompleted;
    stageRun.remarks = parsed.data.remarks;
    if (parsed.data.assignedEmployee) stageRun.assignedEmployee = parsed.data.assignedEmployee;
    stageRun.version += 1;

    if (parsed.data.action === 'complete') {
      if (parsed.data.wipQuantity > 0) {
        return sendErr(res, 400, 'WIP_REMAINING', 'WIP quantity must be 0 to complete the stage.');
      }
      if (!parsed.data.checklistCompleted) {
        return sendErr(res, 400, 'CHECKLIST_INCOMPLETE', 'Stage inspection checklist must be completed before sign-off.');
      }
      stageRun.status = 'Completed';
      stageRun.completedAt = now;

      if (idx + 1 < batch.stageRuns.length) {
        const nextStage = batch.stageRuns[idx + 1];
        nextStage.inputQuantity = stageRun.acceptedQuantity;
        nextStage.wipQuantity = stageRun.acceptedQuantity;
        batch.currentStage = nextStage.stage;
        batch.status = 'In Progress';
      } else {
        batch.currentStage = 'In-Process QC';
        batch.actualAcceptedQuantity = stageRun.acceptedQuantity;
        const plan = db.productionPlans.find((p) => p.id === batch.planId);
        if (plan) {
          plan.producedQuantity += stageRun.acceptedQuantity;
          plan.updatedAt = now;
        }
      }
    }
  }

  batch.updatedAt = now;
  batch.version += 1;

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Manufacturing',
    action: parsed.data.action === 'complete' ? 'STAGE_COMPLETED' : 'STAGE_UPDATED',
    entityType: 'ProductionBatch',
    entityId: batch.id,
    summary: `Batch ${batch.batchCode} ${parsed.data.action === 'complete' ? 'completed' : 'updated'} ${stageRun.stage} by ${actor.name}`,
  });
  saveDb();

  sendOk(res, `Stage ${stageRun.stage} ${parsed.data.action}d successfully.`, batch);
});

apiRouter.post('/qr/:id/reprint', (req, res) => {
  const actor = requirePerm(req, res, 'qr:generate');
  if (!actor) return;

  const db = getDb();
  const qr = db.qrCodes.find((q) => q.id === req.params.id || q.qrId === req.params.id);
  if (!qr) return sendErr(res, 404, 'QR_NOT_FOUND', 'QR record not found.');

  const reason = (req.body?.reason as string) || 'Standard label replacement';
  qr.printStatus = 'Reprinted';
  qr.reprintHistory.push({
    reprintedAt: new Date().toISOString(),
    reprintedBy: actor.name,
    reason,
  });
  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Manufacturing',
    action: 'QR_REPRINTED',
    entityType: 'QRCode',
    entityId: qr.id,
    summary: `QR ${qr.qrId} reprinted (${reason})`,
  });
  saveDb();

  sendOk(res, `QR ${qr.qrId} marked for reprint.`, qr);
});

apiRouter.get('/traceability/lookup', (req, res) => {
  const q = ((req.query.q as string) || '').trim().toLowerCase();
  if (!q) return sendErr(res, 400, 'QUERY_REQUIRED', 'Enter a Batch ID, PO Number, or QR ID/Token.');

  const db = getDb();
  const qr = db.qrCodes.find(
    (r) =>
      r.qrId.toLowerCase() === q ||
      r.opaqueToken.toLowerCase() === q ||
      r.batchCode.toLowerCase() === q
  );
  const batch = db.batches.find(
    (b) =>
      (qr && b.id === qr.batchId) ||
      b.batchCode.toLowerCase() === q ||
      b.poNumber.toLowerCase() === q ||
      (b.qrId && b.qrId.toLowerCase() === q)
  );
  if (!batch) {
    return sendErr(res, 404, 'NOT_FOUND', `No batch traceability record found for "${q}".`);
  }

  const qrRecord = qr || db.qrCodes.find((r) => r.batchId === batch.id) || null;
  const lots = db.supplierLots.filter((l) => batch.materialLotNumbers.includes(l.lotNumber));
  const inspections = db.qualityInspections.filter((i) => i.batchId === batch.id);
  const ncrs = db.ncrs.filter((n) => n.batchId === batch.id);
  const reworks = db.reworkOrders.filter((r) => r.originalBatchId === batch.id);
  const dispatches = db.dispatches.filter((d) => d.batchId === batch.id);
  const storage = db.storageRecords.filter((s) => s.batchId === batch.id);
  const customerReports = db.customerReports.filter((c) => c.batchId === batch.id);

  sendOk(res, `Traceability loaded for ${batch.batchCode}.`, {
    batch,
    qrRecord,
    lots,
    inspections,
    ncrs,
    reworks,
    dispatches,
    storage,
    customerReports,
  });
});

apiRouter.post('/qr/scan/:token', (req, res) => {
  const actor = getActor(req);
  const db = getDb();
  const token = req.params.token;
  const qr = db.qrCodes.find((q) => q.opaqueToken === token || q.qrId === token);
  if (!qr) return sendErr(res, 404, 'QR_INVALID', 'Unrecognized QR token.');

  qr.scanLogs.unshift({
    scannedAt: new Date().toISOString(),
    scannedBy: actor.name,
    stage: (req.body?.stage as string) || 'Floor Lookup',
    action: (req.body?.action as string) || 'QR Scanned',
  });
  saveDb();

  const batch = db.batches.find((b) => b.id === qr.batchId);
  sendOk(res, `QR ${qr.qrId} verified.`, { qr, batch });
});

// ============================================================
// QUALITY & STORAGE (QC, Defects, NCR, Rework, Warehouses)
// ============================================================
apiRouter.get('/quality/overview', (_req, res) => {
  const db = getDb();
  sendOk(res, 'Quality & Storage overview retrieved', {
    inspections: db.qualityInspections,
    defects: db.defects,
    ncrs: db.ncrs,
    reworkOrders: db.reworkOrders,
    warehouses: db.warehouses,
    storageRecords: db.storageRecords,
    batches: db.batches,
    machines: db.machines,
  });
});

apiRouter.post('/quality/inspections', (req, res) => {
  const actor = requirePerm(req, res, 'quality:inspect');
  if (!actor) return;

  const schema = z.object({
    type: z.enum(['In-Process QC', 'Final QC']),
    batchId: z.string().min(1),
    stage: z.string().min(2),
    inputQuantity: z.number().int().positive(),
    acceptedQuantity: z.number().int().min(0),
    rejectedQuantity: z.number().int().min(0),
    defectCategory: z.string().optional(),
    checklistPassed: z.boolean(),
    remarks: z.string().optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid QC inspection.', parsed.error.flatten());

  if (parsed.data.acceptedQuantity + parsed.data.rejectedQuantity !== parsed.data.inputQuantity) {
    return sendErr(res, 400, 'QUANTITY_MISMATCH', 'Accepted + Rejected must equal Inspected Input Quantity.');
  }

  const db = getDb();
  const batch = db.batches.find((b) => b.id === parsed.data.batchId);
  if (!batch) return sendErr(res, 404, 'BATCH_NOT_FOUND', 'Batch not found.');

  const result =
    parsed.data.rejectedQuantity === 0 && parsed.data.checklistPassed
      ? 'Passed'
      : parsed.data.acceptedQuantity > 0
      ? 'Conditional Pass'
      : 'Rejected';

  const qc = {
    id: generateId('qc'),
    inspectionCode: `${parsed.data.type === 'Final QC' ? 'QC-FN' : 'QC-IP'}-2026-${104 + db.qualityInspections.length}`,
    type: parsed.data.type,
    batchId: batch.id,
    batchCode: batch.batchCode,
    productName: batch.productName,
    stage: parsed.data.stage,
    inputQuantity: parsed.data.inputQuantity,
    acceptedQuantity: parsed.data.acceptedQuantity,
    rejectedQuantity: parsed.data.rejectedQuantity,
    defectCategory: parsed.data.defectCategory,
    checklistPassed: parsed.data.checklistPassed,
    inspector: actor.name,
    inspectionDate: new Date().toISOString().slice(0, 10),
    result: result as 'Passed' | 'Conditional Pass' | 'Rejected',
    remarks: parsed.data.remarks,
  };
  db.qualityInspections.unshift(qc);

  if (parsed.data.type === 'In-Process QC' && parsed.data.acceptedQuantity > 0) {
    batch.currentStage = 'Storage';
  }
  if (parsed.data.type === 'Final QC' && parsed.data.acceptedQuantity > 0) {
    batch.status = 'Completed';
    batch.qualityHold = false;
  }

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Quality & Storage',
    action: result === 'Passed' ? 'QC_PASSED' : 'QC_FLAGGED',
    entityType: 'QualityInspection',
    entityId: qc.id,
    summary: `QC ${result} for Batch ${batch.batchCode} by ${actor.name} (${qc.acceptedQuantity} accepted, ${qc.rejectedQuantity} rejected)`,
  });
  saveDb();

  sendOk(res, `Inspection ${qc.inspectionCode} recorded (${result}).`, qc, undefined, 201);
});

apiRouter.post('/quality/ncrs', (req, res) => {
  const actor = requirePerm(req, res, 'quality:inspect');
  if (!actor) return;

  const schema = z.object({
    batchId: z.string().min(1),
    defectiveQuantity: z.number().int().positive(),
    defectCategory: z.string().min(2),
    defectDescription: z.string().min(5),
    detectionStage: z.string().min(2),
    originatingStage: z.enum(['Molding', 'Pre-Assembly', 'Welding', 'Printing', 'Unknown']),
    severity: z.enum(['Low', 'Medium', 'High', 'Critical']),
    rootCause: z.string().optional().default(''),
    correctiveAction: z.string().optional().default(''),
    customerReportRef: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid NCR data.', parsed.error.flatten());

  const db = getDb();
  const batch = db.batches.find((b) => b.id === parsed.data.batchId);
  if (!batch) return sendErr(res, 404, 'BATCH_NOT_FOUND', 'Batch not found.');

  const ncr = {
    id: generateId('ncr'),
    ncrNumber: `NCR-2026-${String(db.ncrs.length + 1).padStart(3, '0')}`,
    batchId: batch.id,
    batchCode: batch.batchCode,
    productName: batch.productName,
    defectiveQuantity: parsed.data.defectiveQuantity,
    defectCategory: parsed.data.defectCategory,
    defectDescription: parsed.data.defectDescription,
    detectionStage: parsed.data.detectionStage,
    detectedBy: actor.name,
    detectedAt: new Date().toISOString(),
    originatingStage: parsed.data.originatingStage,
    rootCause: parsed.data.rootCause,
    severity: parsed.data.severity,
    status: parsed.data.originatingStage === 'Unknown' ? ('Under Investigation' as const) : ('Root Cause Identified' as const),
    correctiveAction: parsed.data.correctiveAction,
    customerReportRef: parsed.data.customerReportRef,
  };
  db.ncrs.unshift(ncr);

  if (parsed.data.severity === 'High' || parsed.data.severity === 'Critical') {
    batch.qualityHold = true;
  }

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Quality & Storage',
    action: 'NCR_CREATED',
    entityType: 'NonConformanceReport',
    entityId: ncr.id,
    summary: `NCR ${ncr.ncrNumber} raised on ${batch.batchCode} (${ncr.defectiveQuantity} pcs — ${ncr.defectCategory})`,
  });
  saveDb();

  sendOk(res, `NCR ${ncr.ncrNumber} created.`, ncr, undefined, 201);
});

apiRouter.post('/rework', (req, res) => {
  const actor = requirePerm(req, res, 'rework:approve');
  if (!actor) return;

  const schema = z.object({
    ncrId: z.string().min(1),
    originatingStage: z.enum(['Molding', 'Pre-Assembly', 'Welding', 'Printing']),
    reworkRoute: z.array(z.enum(['Molding', 'Pre-Assembly', 'Welding', 'Printing'])).min(1),
    priority: z.enum(['Low', 'Medium', 'High', 'Urgent']),
    dueDate: z.string().min(8),
    assignedSupervisor: z.string().min(2),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid rework order.', parsed.error.flatten());

  const db = getDb();
  const ncr = db.ncrs.find((n) => n.id === parsed.data.ncrId);
  if (!ncr) return sendErr(res, 404, 'NCR_NOT_FOUND', 'NCR not found.');

  const existingCycles = db.reworkOrders.filter((r) => r.originalBatchId === ncr.batchId).length;
  const now = new Date().toISOString();
  const reworkCode = `RW-2026-${String(db.reworkOrders.length + 1).padStart(3, '0')}`;

  const operations = [
    ...parsed.data.reworkRoute.map((st) => {
      const m = db.machines.find((mc) => mc.stage === st && mc.status === 'Active');
      return {
        id: generateId('rwo'),
        stage: st,
        assignedEmployee: parsed.data.assignedSupervisor,
        machineName: m?.name || `${st} Station`,
        status: 'Pending' as const,
        inputQuantity: ncr.defectiveQuantity,
        acceptedQuantity: 0,
        rejectedQuantity: 0,
        remarks: `Targeted rework routed to ${st}; unaffected batch stock preserved.`,
      };
    }),
    {
      id: generateId('rwo'),
      stage: 'Re-Inspection' as const,
      assignedEmployee: actor.name,
      machineName: 'QA Pull Test Rig',
      status: 'Pending' as const,
      inputQuantity: ncr.defectiveQuantity,
      acceptedQuantity: 0,
      rejectedQuantity: 0,
      remarks: 'Mandatory verification before releasing reworked quantity.',
    },
  ];

  const rw = {
    id: generateId('rw'),
    reworkCode,
    cycleNumber: existingCycles + 1,
    originalBatchId: ncr.batchId,
    originalBatchCode: ncr.batchCode,
    productName: ncr.productName,
    ncrId: ncr.id,
    ncrNumber: ncr.ncrNumber,
    affectedQuantity: ncr.defectiveQuantity,
    defectName: ncr.defectCategory,
    originatingStage: parsed.data.originatingStage,
    reworkRoute: parsed.data.reworkRoute,
    assignedDepartment: parsed.data.originatingStage,
    assignedSupervisor: parsed.data.assignedSupervisor,
    priority: parsed.data.priority,
    dueDate: parsed.data.dueDate,
    status: 'Approved' as const,
    approvedBy: actor.name,
    operations,
    createdAt: now,
    updatedAt: now,
  };

  db.reworkOrders.unshift(rw);
  ncr.originatingStage = parsed.data.originatingStage;
  ncr.status = 'Rework Ordered';
  ncr.approvedBy = actor.name;

  const batch = db.batches.find((b) => b.id === ncr.batchId);
  if (batch) {
    batch.status = 'Rework Required';
    batch.updatedAt = now;
  }

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Quality & Storage',
    action: 'REWORK_APPROVED',
    entityType: 'ReworkOrder',
    entityId: rw.id,
    summary: `Rework ${rw.reworkCode} approved for ${rw.originalBatchCode} (${rw.originatingStage}, ${rw.affectedQuantity} pcs)`,
  });
  saveDb();

  sendOk(res, `Rework order ${reworkCode} approved and routed to ${parsed.data.originatingStage}.`, rw, undefined, 201);
});

apiRouter.patch('/rework/:id/operations/:opId', (req, res) => {
  const actor = requirePerm(req, res, 'quality:inspect');
  if (!actor) return;

  const schema = z.object({
    acceptedQuantity: z.number().int().min(0),
    rejectedQuantity: z.number().int().min(0),
    remarks: z.string().optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid rework operation.', parsed.error.flatten());

  const db = getDb();
  const rw = db.reworkOrders.find((r) => r.id === req.params.id);
  if (!rw) return sendErr(res, 404, 'REWORK_NOT_FOUND', 'Rework order not found.');

  const idx = rw.operations.findIndex((o) => o.id === req.params.opId);
  if (idx === -1) return sendErr(res, 404, 'OP_NOT_FOUND', 'Rework operation not found.');

  const op = rw.operations[idx];
  if (idx > 0 && rw.operations[idx - 1].status !== 'Completed') {
    return sendErr(res, 400, 'INVALID_SEQUENCE', `Complete ${rw.operations[idx - 1].stage} first.`);
  }
  if (parsed.data.acceptedQuantity + parsed.data.rejectedQuantity !== op.inputQuantity) {
    return sendErr(res, 400, 'QUANTITY_MISMATCH', `Accepted + Rejected must equal Input (${op.inputQuantity}).`);
  }

  const now = new Date().toISOString();
  op.acceptedQuantity = parsed.data.acceptedQuantity;
  op.rejectedQuantity = parsed.data.rejectedQuantity;
  op.remarks = parsed.data.remarks;
  op.status = 'Completed';
  op.completedAt = now;
  rw.status = 'In Progress';
  rw.updatedAt = now;

  if (idx + 1 < rw.operations.length) {
    rw.operations[idx + 1].inputQuantity = op.acceptedQuantity;
  } else {
    rw.status = 'Completed';
    const ncr = db.ncrs.find((n) => n.id === rw.ncrId);
    if (ncr) ncr.status = 'Closed';
    const batch = db.batches.find((b) => b.id === rw.originalBatchId);
    if (batch) {
      batch.qualityHold = false;
      batch.status = 'Completed';
    }
    const cqr = db.customerReports.find((c) => c.linkedNcrId === rw.ncrId);
    if (cqr) cqr.status = 'Resolved';
  }

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Quality & Storage',
    action: 'REWORK_OP_COMPLETED',
    entityType: 'ReworkOrder',
    entityId: rw.id,
    summary: `Rework ${rw.reworkCode} completed ${op.stage} (${op.acceptedQuantity} accepted, ${op.rejectedQuantity} rejected)`,
  });
  saveDb();

  sendOk(res, `Rework operation ${op.stage} completed.`, rw);
});

apiRouter.post('/storage', (req, res) => {
  const actor = requirePerm(req, res, 'storage:manage');
  if (!actor) return;

  const schema = z.object({
    warehouseId: z.string().min(1),
    rack: z.string().min(1),
    batchId: z.string().min(1),
    quantity: z.number().int().positive(),
    qcEligible: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid storage entry.', parsed.error.flatten());

  const db = getDb();
  const wh = db.warehouses.find((w) => w.id === parsed.data.warehouseId);
  const batch = db.batches.find((b) => b.id === parsed.data.batchId);
  if (!wh || !batch) return sendErr(res, 404, 'NOT_FOUND', 'Warehouse or batch not found.');

  const rec = {
    id: generateId('st'),
    warehouseId: wh.id,
    warehouseName: wh.name,
    rack: parsed.data.rack,
    batchId: batch.id,
    batchCode: batch.batchCode,
    productName: batch.productName,
    quantity: parsed.data.quantity,
    dispatchedQuantity: 0,
    storedDate: new Date().toISOString().slice(0, 10),
    qcEligible: parsed.data.qcEligible,
    status: parsed.data.qcEligible ? ('Stored' as const) : ('Quality Hold' as const),
  };
  db.storageRecords.unshift(rec);
  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Quality & Storage',
    action: 'STORAGE_RECORDED',
    entityType: 'StorageRecord',
    entityId: rec.id,
    summary: `Stored ${rec.quantity.toLocaleString()} pcs of ${rec.batchCode} in ${wh.code} / ${rec.rack}`,
  });
  saveDb();

  sendOk(res, `Stored ${rec.quantity} pcs at ${rec.rack}.`, rec, undefined, 201);
});

// ============================================================
// DISPATCH & CUSTOMER CLOSURE
// ============================================================
apiRouter.get('/dispatch/overview', (_req, res) => {
  const db = getDb();
  const eligibleBatches = db.batches.map((b) => {
    const stagesComplete = b.stageRuns.every((s) => s.status === 'Completed');
    const finalQcPassed = db.qualityInspections.some(
      (q) => q.batchId === b.id && q.type === 'Final QC' && (q.result === 'Passed' || q.result === 'Conditional Pass')
    );
    const storedAvailable = db.storageRecords
      .filter((s) => s.batchId === b.id && s.qcEligible)
      .reduce((sum, s) => sum + Math.max(0, s.quantity - s.dispatchedQuantity), 0);
    return {
      batchId: b.id,
      batchCode: b.batchCode,
      poId: b.poId,
      poNumber: b.poNumber,
      productName: b.productName,
      stagesComplete,
      finalQcPassed,
      qualityHold: b.qualityHold,
      storedAvailable,
      eligible: stagesComplete && finalQcPassed && !b.qualityHold && storedAvailable > 0,
    };
  });

  sendOk(res, 'Dispatch & Closure data retrieved', {
    dispatches: db.dispatches,
    customerReports: db.customerReports,
    eligibleBatches,
  });
});

apiRouter.post('/dispatch', (req, res) => {
  const actor = requirePerm(req, res, 'dispatch:manage');
  if (!actor) return;

  const cached = checkIdempotency(actor.idempotencyKey);
  if (cached) return res.json(cached);

  const schema = z.object({
    batchId: z.string().min(1),
    dispatchQuantity: z.number().int().positive(),
    dispatchDate: z.string().min(8),
    transporter: z.string().min(2),
    vehicleNumber: z.string().min(3),
    invoiceRef: z.string().min(2),
    remarks: z.string().optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid dispatch payload.', parsed.error.flatten());

  const db = getDb();
  const batch = db.batches.find((b) => b.id === parsed.data.batchId);
  if (!batch) return sendErr(res, 404, 'BATCH_NOT_FOUND', 'Batch not found.');

  const stagesComplete = batch.stageRuns.every((s) => s.status === 'Completed');
  if (!stagesComplete) return sendErr(res, 400, 'STAGES_INCOMPLETE', 'All required manufacturing stages must be completed before dispatch.');
  if (batch.qualityHold) return sendErr(res, 400, 'QUALITY_HOLD', 'Batch is currently on quality hold.');

  const finalQc = db.qualityInspections.some(
    (q) => q.batchId === batch.id && q.type === 'Final QC' && (q.result === 'Passed' || q.result === 'Conditional Pass')
  );
  if (db.company.requireFinalQcApproval && !finalQc) {
    return sendErr(res, 400, 'FINAL_QC_REQUIRED', 'Final QC approval is required before dispatch.');
  }

  const stored = db.storageRecords.find((s) => s.batchId === batch.id && s.qcEligible && s.quantity - s.dispatchedQuantity >= parsed.data.dispatchQuantity);
  if (!stored) {
    return sendErr(res, 400, 'INSUFFICIENT_FG_STOCK', 'Insufficient approved finished-goods stock available for dispatch.');
  }

  stored.dispatchedQuantity += parsed.data.dispatchQuantity;
  stored.status = stored.dispatchedQuantity >= stored.quantity ? 'Fully Dispatched' : 'Partially Dispatched';

  const po = db.purchaseOrders.find((p) => p.id === batch.poId);
  const now = new Date().toISOString();
  const dispatchCode = `DISP-${String(db.dispatches.length + 4).padStart(3, '0')}`;
  const dispatch = {
    id: generateId('disp'),
    dispatchCode,
    poId: batch.poId,
    poNumber: batch.poNumber,
    batchId: batch.id,
    batchCode: batch.batchCode,
    productName: batch.productName,
    customerName: po?.customerName || 'Ferrero Rocher',
    dispatchQuantity: parsed.data.dispatchQuantity,
    dispatchDate: parsed.data.dispatchDate,
    transporter: parsed.data.transporter,
    vehicleNumber: parsed.data.vehicleNumber,
    deliveryDocument: `DN-2026-${String(db.dispatches.length + 4).padStart(3, '0')}`,
    invoiceRef: parsed.data.invoiceRef,
    remarks: parsed.data.remarks,
    status: 'Dispatched' as const,
    authorizedBy: actor.name,
    createdAt: now,
    updatedAt: now,
  };
  db.dispatches.unshift(dispatch);

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Dispatch',
    action: 'DISPATCH_CREATED',
    entityType: 'DispatchOrder',
    entityId: dispatch.id,
    summary: `Dispatch #${dispatch.dispatchCode} sent to ${dispatch.customerName} (${dispatch.dispatchQuantity.toLocaleString()} pcs)`,
  });
  saveDb();

  const payload = { success: true, message: `Dispatch ${dispatchCode} authorized and recorded.`, data: dispatch };
  recordIdempotency(actor.idempotencyKey, payload);
  res.status(201).json(payload);
});

apiRouter.post('/dispatch/:id/customer-qc', (req, res) => {
  const actor = requirePerm(req, res, 'dispatch:manage');
  if (!actor) return;

  const schema = z.object({
    customerReference: z.string().min(2),
    inspectedQuantity: z.number().int().positive(),
    acceptedQuantity: z.number().int().min(0),
    rejectedQuantity: z.number().int().min(0),
    defectCategory: z.string().optional().default('Improper Welding'),
    defectDetails: z.string().optional().default(''),
    customerRemarks: z.string().optional().default(''),
    autoCreateNcr: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid customer QC input.', parsed.error.flatten());

  if (parsed.data.acceptedQuantity + parsed.data.rejectedQuantity !== parsed.data.inspectedQuantity) {
    return sendErr(res, 400, 'QUANTITY_MISMATCH', 'Accepted + Rejected must equal Inspected Quantity.');
  }

  const db = getDb();
  const disp = db.dispatches.find((d) => d.id === req.params.id);
  if (!disp) return sendErr(res, 404, 'DISPATCH_NOT_FOUND', 'Dispatch not found.');

  let linkedNcrId: string | undefined;
  let linkedNcrNumber: string | undefined;
  const reportCode = `CQR-2026-${String(db.customerReports.length + 1).padStart(3, '0')}`;

  if (parsed.data.rejectedQuantity > 0 && parsed.data.autoCreateNcr) {
    const ncr = {
      id: generateId('ncr'),
      ncrNumber: `NCR-2026-${String(db.ncrs.length + 1).padStart(3, '0')}`,
      batchId: disp.batchId,
      batchCode: disp.batchCode,
      productName: disp.productName,
      defectiveQuantity: parsed.data.rejectedQuantity,
      defectCategory: parsed.data.defectCategory,
      defectDescription: parsed.data.defectDetails || 'Defect reported during Ferrero customer QC.',
      detectionStage: 'Customer QC',
      detectedBy: `${disp.customerName} QC`,
      detectedAt: new Date().toISOString(),
      originatingStage: 'Unknown' as const,
      rootCause: 'Pending quality team investigation.',
      severity: 'High' as const,
      status: 'Under Investigation' as const,
      correctiveAction: 'Investigate originating manufacturing stage and create targeted rework order.',
      customerReportRef: reportCode,
    };
    db.ncrs.unshift(ncr);
    linkedNcrId = ncr.id;
    linkedNcrNumber = ncr.ncrNumber;
  }

  const report = {
    id: generateId('cqr'),
    reportCode,
    customerReference: parsed.data.customerReference,
    dispatchId: disp.id,
    dispatchCode: disp.dispatchCode,
    batchId: disp.batchId,
    batchCode: disp.batchCode,
    productName: disp.productName,
    inspectedQuantity: parsed.data.inspectedQuantity,
    acceptedQuantity: parsed.data.acceptedQuantity,
    rejectedQuantity: parsed.data.rejectedQuantity,
    defectCategory: parsed.data.defectCategory,
    defectDetails: parsed.data.defectDetails,
    customerRemarks: parsed.data.customerRemarks,
    inspectionDate: new Date().toISOString().slice(0, 10),
    linkedNcrId,
    linkedNcrNumber,
    status: parsed.data.rejectedQuantity > 0 ? ('Pending Resolution' as const) : ('Resolved' as const),
  };
  db.customerReports.unshift(report);
  disp.status = parsed.data.rejectedQuantity > 0 ? 'Customer Rejected' : 'Customer Accepted';
  disp.updatedAt = new Date().toISOString();

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Dispatch',
    action: 'CUSTOMER_QC_RECORDED',
    entityType: 'CustomerQualityReport',
    entityId: report.id,
    summary: `Customer QC logged for ${disp.dispatchCode}: ${report.acceptedQuantity} accepted, ${report.rejectedQuantity} rejected`,
  });
  saveDb();

  sendOk(res, `Customer QC report ${reportCode} recorded.`, report, undefined, 201);
});

apiRouter.post('/dispatch/:id/close', (req, res) => {
  const actor = requirePerm(req, res, 'dispatch:close');
  if (!actor) return;

  const db = getDb();
  const disp = db.dispatches.find((d) => d.id === req.params.id);
  if (!disp) return sendErr(res, 404, 'DISPATCH_NOT_FOUND', 'Dispatch not found.');

  disp.status = 'Closed';
  disp.updatedAt = new Date().toISOString();

  db.customerReports
    .filter((c) => c.dispatchId === disp.id)
    .forEach((c) => {
      c.status = 'Closed';
    });

  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Dispatch',
    action: 'DELIVERY_CLOSED',
    entityType: 'DispatchOrder',
    entityId: disp.id,
    summary: `Delivery ${disp.dispatchCode} formally closed by ${actor.name}`,
  });
  saveDb();

  sendOk(res, `Delivery ${disp.dispatchCode} closed.`, disp);
});

// ============================================================
// REPORTS
// ============================================================
apiRouter.get('/reports/:type', (req, res) => {
  const db = getDb();
  const type = req.params.type;
  let rows: Record<string, string | number>[] = [];

  switch (type) {
    case 'production':
      rows = db.batches.map((b) => ({
        Batch: b.batchCode,
        PO: b.poNumber,
        Product: b.productName,
        Type: b.productType === 'assembly' ? 'Assembly Based' : 'Direct Finished',
        PlannedQty: b.plannedQuantity,
        AcceptedQty: b.actualAcceptedQuantity,
        CurrentStage: b.currentStage,
        Status: b.status,
      }));
      break;
    case 'purchase-orders':
      rows = db.purchaseOrders.map((p) => ({
        PONumber: p.poNumber,
        Customer: p.customerName,
        Reference: p.customerReference,
        TotalQty: p.items.reduce((s, i) => s + i.quantity, 0),
        PlannedQty: p.items.reduce((s, i) => s + i.plannedQuantity, 0),
        DeliveryDate: p.deliveryDate,
        Status: p.status,
      }));
      break;
    case 'raw-materials':
      rows = db.rawMaterials.map((m) => ({
        Code: m.code,
        Material: m.name,
        Category: m.category,
        CurrentStock: m.currentStock,
        Reserved: m.reservedStock,
        MinStock: m.minimumStock,
        Unit: m.unit,
        Status: m.currentStock <= m.minimumStock ? 'Low Stock' : 'Optimal',
      }));
      break;
    case 'traceability':
      rows = db.qrCodes.map((q) => {
        const b = db.batches.find((x) => x.id === q.batchId);
        return {
          QR_ID: q.qrId,
          Batch: q.batchCode,
          PO: b?.poNumber || '-',
          Product: b?.productName || '-',
          Lots: b?.materialLotNumbers.join(', ') || '-',
          Scans: q.scanLogs.length,
          PrintStatus: q.printStatus,
        };
      });
      break;
    case 'stage-performance': {
      const stages: StageName[] = ['Molding', 'Pre-Assembly', 'Welding', 'Printing'];
      rows = stages.map((st) => {
        const runs = db.batches.flatMap((b) => b.stageRuns.filter((r) => r.stage === st));
        const input = runs.reduce((s, r) => s + r.inputQuantity, 0);
        const acc = runs.reduce((s, r) => s + r.acceptedQuantity, 0);
        const rej = runs.reduce((s, r) => s + r.rejectedQuantity + r.scrapQuantity, 0);
        return {
          Stage: st,
          StageRuns: runs.length,
          TotalInput: input,
          Accepted: acc,
          RejectedAndScrap: rej,
          YieldPct: input > 0 ? Number(((acc / input) * 100).toFixed(1)) : 0,
        };
      });
      break;
    }
    case 'quality':
      rows = db.qualityInspections.map((q) => ({
        Inspection: q.inspectionCode,
        Type: q.type,
        Batch: q.batchCode,
        Stage: q.stage,
        InputQty: q.inputQuantity,
        Accepted: q.acceptedQuantity,
        Rejected: q.rejectedQuantity,
        Inspector: q.inspector,
        Result: q.result,
        Date: q.inspectionDate,
      }));
      break;
    case 'defects':
      rows = db.ncrs.map((n) => ({
        NCR: n.ncrNumber,
        Batch: n.batchCode,
        Defect: n.defectCategory,
        Quantity: n.defectiveQuantity,
        DetectedAt: n.detectionStage,
        OriginStage: n.originatingStage,
        Severity: n.severity,
        Status: n.status,
      }));
      break;
    case 'rework':
      rows = db.reworkOrders.map((r) => ({
        ReworkOrder: r.reworkCode,
        OriginalBatch: r.originalBatchCode,
        NCR: r.ncrNumber,
        Defect: r.defectName,
        OriginStage: r.originatingStage,
        AffectedQty: r.affectedQuantity,
        Priority: r.priority,
        Cycle: r.cycleNumber,
        Status: r.status,
      }));
      break;
    case 'dispatch':
      rows = db.dispatches.map((d) => ({
        Dispatch: d.dispatchCode,
        PO: d.poNumber,
        Batch: d.batchCode,
        Customer: d.customerName,
        Quantity: d.dispatchQuantity,
        Vehicle: d.vehicleNumber,
        Date: d.dispatchDate,
        Status: d.status,
      }));
      break;
    case 'customer-acceptance':
      rows = db.customerReports.map((c) => ({
        Report: c.reportCode,
        CustomerRef: c.customerReference,
        Dispatch: c.dispatchCode,
        Batch: c.batchCode,
        Inspected: c.inspectedQuantity,
        Accepted: c.acceptedQuantity,
        Rejected: c.rejectedQuantity,
        Defect: c.defectCategory,
        Status: c.status,
      }));
      break;
    default:
      return sendErr(res, 404, 'REPORT_NOT_FOUND', `Unknown report type "${type}".`);
  }

  sendOk(res, `Report "${type}" generated.`, { type, rows, generatedAt: new Date().toISOString() });
});

// ============================================================
// SETTINGS
// ============================================================
apiRouter.get('/settings', (_req, res) => {
  const db = getDb();
  sendOk(res, 'Settings retrieved', {
    company: db.company,
    roles: db.roles,
    users: db.users,
    departments: db.departments,
    machines: db.machines,
    products: db.products,
    defects: db.defects,
    warehouses: db.warehouses,
    auditLogs: db.auditLogs,
  });
});

apiRouter.put('/settings/company', (req, res) => {
  const actor = requirePerm(req, res, 'settings:manage');
  if (!actor) return;

  const db = getDb();
  db.company = { ...db.company, ...req.body };
  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Settings',
    action: 'COMPANY_UPDATED',
    entityType: 'CompanySettings',
    entityId: 'company',
    summary: `Company & system settings updated by ${actor.name}`,
  });
  saveDb();
  sendOk(res, 'Company settings saved.', db.company);
});

apiRouter.post('/settings/users', (req, res) => {
  const actor = requirePerm(req, res, 'settings:manage');
  if (!actor) return;

  const schema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
    department: z.string().min(2),
    roleId: z.string().min(2),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid user data.', parsed.error.flatten());

  const db = getDb();
  const user = {
    id: generateId('usr'),
    employeeCode: `EMP-${1060 + db.users.length}`,
    name: parsed.data.name,
    email: parsed.data.email,
    department: parsed.data.department,
    roleId: parsed.data.roleId as RoleId,
    active: true,
  };
  db.users.push(user);
  appendAudit({
    actor: actor.name,
    role: actor.role,
    module: 'Settings',
    action: 'USER_CREATED',
    entityType: 'UserAccount',
    entityId: user.id,
    summary: `Added user ${user.name} (${user.roleId})`,
  });
  saveDb();
  sendOk(res, `User ${user.name} created.`, user, undefined, 201);
});

apiRouter.post('/settings/defects', (req, res) => {
  const actor = requirePerm(req, res, 'settings:manage');
  if (!actor) return;

  const schema = z.object({
    code: z.string().min(2),
    name: z.string().min(2),
    defaultStage: z.enum(['Molding', 'Pre-Assembly', 'Welding', 'Printing', 'Unknown']),
    description: z.string().optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return sendErr(res, 400, 'VALIDATION_ERROR', 'Invalid defect category.');

  const db = getDb();
  const def = {
    id: generateId('def'),
    code: parsed.data.code.toUpperCase(),
    name: parsed.data.name,
    defaultStage: parsed.data.defaultStage,
    description: parsed.data.description,
    active: true,
  };
  db.defects.push(def);
  saveDb();
  sendOk(res, `Defect category ${def.name} added.`, def, undefined, 201);
});

apiRouter.post('/settings/reset-demo', (req, res) => {
  const actor = requirePerm(req, res, 'settings:manage');
  if (!actor) return;
  resetDb();
  sendOk(res, 'Sample manufacturing dataset restored to initial defaults.', { reset: true });
});
