/**
 * SCM Dummy Data — used across all SCM modules until backend wiring.
 * Each module section exports arrays of realistic sample records.
 * Flat convenience fields (vendorName, productName, etc.) are provided so
 * page components can do simple `r.vendorName` reads.
 */

// ─── Helpers ─────────────────────────────────────────────────────
const randomId = (prefix, count) =>
  Array.from({ length: count }, (_, i) => `${prefix}-${String(i + 1).padStart(4, "0")}`);

/** Add flat helper fields to an item that has a `product` reference */
const flatItem = (it) => ({ ...it, productName: it.product?.name, sku: it.product?.code, unit: it.product?.unit, unitCost: it.product?.unitPrice, category: it.product?.category });
/** Add vendorName, sectorName, and flat item helpers to a record */
const flatRec = (r) => ({
  ...r,
  vendorName: r.vendor?.name,
  sectorName: r.sector?.name,
  productName: r.product?.name || r.items?.[0]?.product?.name || r.outputProduct || r.name,
  items: r.items?.map(flatItem),
});

const sectors = [
  { id: 1, name: "Dhaka Central" },
  { id: 2, name: "Chittagong Port" },
  { id: 3, name: "Rajshahi North" },
  { id: 4, name: "Khulna South" },
  { id: 5, name: "Sylhet East" },
];

const vendors = [
  { id: 1, code: "VND-001", name: "ABC Trading Co.", category: "local", type: "supplier", status: "active", contact: "abc@trading.com", phone: "01711-000001" },
  { id: 2, code: "VND-002", name: "Global Imports Ltd.", category: "international", type: "supplier", status: "active", contact: "info@globalimports.com", phone: "01711-000002" },
  { id: 3, code: "VND-003", name: "Delta Services", category: "local", type: "service", status: "active", contact: "service@delta.com", phone: "01711-000003" },
  { id: 4, code: "VND-004", name: "Star Packaging", category: "fixed", type: "supplier", status: "inactive", contact: "star@pack.com", phone: "01711-000004" },
  { id: 5, code: "VND-005", name: "RapidBuild Contractors", category: "contracts", type: "contractor", status: "active", contact: "rapid@build.com", phone: "01711-000005" },
];

const products = [
  { id: 1, code: "PRD-001", name: "Steel Rod 12mm", category: "Raw Material", unit: "KG", unitPrice: 85 },
  { id: 2, code: "PRD-002", name: "Cement (OPC)", category: "Raw Material", unit: "Bag", unitPrice: 520 },
  { id: 3, code: "PRD-003", name: "Office Paper A4", category: "Office Supply", unit: "Ream", unitPrice: 420 },
  { id: 4, code: "PRD-004", name: "Diesel Fuel", category: "Fuel", unit: "Liter", unitPrice: 125 },
  { id: 5, code: "PRD-005", name: "Safety Helmet", category: "Safety Equipment", unit: "Piece", unitPrice: 350 },
  { id: 6, code: "PRD-006", name: "Industrial Gloves", category: "Safety Equipment", unit: "Pair", unitPrice: 120 },
  { id: 7, code: "PRD-007", name: "Copper Wire 2.5mm", category: "Raw Material", unit: "Meter", unitPrice: 45 },
  { id: 8, code: "PRD-008", name: "Toner Cartridge HP", category: "Office Supply", unit: "Piece", unitPrice: 3500 },
];

const users = [
  { id: 1, name: "Md. Rahim Ahmed", role: "Sector Manager" },
  { id: 2, name: "Fatema Khatun", role: "Procurement Officer" },
  { id: 3, name: "Kamal Uddin", role: "Finance Manager" },
  { id: 4, name: "Nusrat Jahan", role: "QC Inspector" },
  { id: 5, name: "Arif Hossain", role: "Sector Supervisor" },
];

// ─── Product Requests ────────────────────────────────────────────
export const productRequests = [
  { id: 1, code: "PR-REQ-0001", title: "Monthly Steel Requirement", requestedBy: users[0], sector: sectors[0], date: "2026-03-01", priority: "high", status: "approved", company: "Demo Group", department: "Engineering", project: "Factory Upgrade", requestType: "regular", requiredDate: "2026-03-15", reason: "Monthly production restock", items: [{ product: products[0], qty: 5000, estimatedCost: 425000 }, { product: products[6], qty: 2000, estimatedCost: 90000 }] },
  { id: 2, code: "PR-REQ-0002", title: "Office Supplies Q1", requestedBy: users[1], sector: sectors[0], date: "2026-03-03", priority: "medium", status: "pending_approval", company: "Demo Group", department: "Admin", project: "Q1 Operations", requestType: "regular", requiredDate: "2026-03-20", reason: "Quarterly office supply replenishment", items: [{ product: products[2], qty: 50, estimatedCost: 21000 }, { product: products[7], qty: 5, estimatedCost: 17500 }] },
  { id: 3, code: "PR-REQ-0003", title: "Fuel for March", requestedBy: users[4], sector: sectors[1], date: "2026-03-05", priority: "high", status: "draft", company: "Demo Group", department: "Logistics", project: "Transport Ops", requestType: "urgent", requiredDate: "2026-03-10", reason: "Fuel stock critically low", items: [{ product: products[3], qty: 1000, estimatedCost: 125000 }] },
  { id: 4, code: "PR-REQ-0004", title: "Safety Equipment", requestedBy: users[0], sector: sectors[2], date: "2026-03-06", priority: "low", status: "fulfilled", company: "Demo Group", department: "Safety", project: "PPE Restock", requestType: "regular", requiredDate: "2026-03-25", reason: "Annual safety gear refresh", items: [{ product: products[4], qty: 100, estimatedCost: 35000 }, { product: products[5], qty: 200, estimatedCost: 24000 }] },
  { id: 5, code: "PR-REQ-0005", title: "Cement for Foundation", requestedBy: users[4], sector: sectors[3], date: "2026-03-08", priority: "high", status: "submitted", company: "Demo Group", department: "Construction", project: "Building Phase II", requestType: "project", requiredDate: "2026-03-18", reason: "Foundation pour scheduled", items: [{ product: products[1], qty: 500, estimatedCost: 260000 }] },
  { id: 6, code: "PR-REQ-0006", title: "Copper Wire Bulk Purchase", requestedBy: users[1], sector: sectors[4], date: "2026-03-10", priority: "medium", status: "rejected", company: "Demo Group", department: "Electrical", project: "Wiring Overhaul", requestType: "bulk", requiredDate: "2026-04-01", reason: "Electrical upgrade project", items: [{ product: products[6], qty: 10000, estimatedCost: 450000 }] },
].map(flatRec);

// ─── Purchase Requisitions ───────────────────────────────────────
export const purchaseRequisitions = [
  { id: 1, code: "PUR-REQ-0001", title: "Consolidated Steel & Wire", createdBy: users[1], date: "2026-03-02", status: "approved", sourceRequests: ["PR-REQ-0001"], sector: sectors[0], totalEstimate: 515000, priority: "high", company: "Demo Group", department: "Procurement", project: "Factory Upgrade", approvedBy: users[2], approvedDate: "2026-03-04", items: [{ product: products[0], qty: 5000, estimatedCost: 425000 }, { product: products[6], qty: 2000, estimatedCost: 90000 }] },
  { id: 2, code: "PUR-REQ-0002", title: "Office Materials Q1", createdBy: users[1], date: "2026-03-04", status: "pending_approval", sourceRequests: ["PR-REQ-0002"], sector: sectors[0], totalEstimate: 38500, priority: "medium", company: "Demo Group", department: "Admin", project: "Q1 Operations", approvedBy: null, approvedDate: null, items: [{ product: products[2], qty: 50, estimatedCost: 21000 }, { product: products[7], qty: 5, estimatedCost: 17500 }] },
  { id: 3, code: "PUR-REQ-0003", title: "Cement Bulk Q1", createdBy: users[1], date: "2026-03-09", status: "draft", sourceRequests: ["PR-REQ-0005"], sector: sectors[3], totalEstimate: 260000, priority: "high", company: "Demo Group", department: "Construction", project: "Building Phase II", approvedBy: null, approvedDate: null, items: [{ product: products[1], qty: 500, estimatedCost: 260000 }] },
  { id: 4, code: "PUR-REQ-0004", title: "Safety Equipment Restock", createdBy: users[1], date: "2026-03-07", status: "rfq_created", sourceRequests: ["PR-REQ-0004"], sector: sectors[2], totalEstimate: 59000, priority: "low", company: "Demo Group", department: "Safety", project: "PPE Restock", approvedBy: users[2], approvedDate: "2026-03-08", items: [{ product: products[4], qty: 100, estimatedCost: 35000 }, { product: products[5], qty: 200, estimatedCost: 24000 }] },
].map(flatRec);

// ─── RFQs ────────────────────────────────────────────────────────
export const rfqs = [
  { id: 1, code: "RFQ-0001", title: "Steel & Wire Supply", prRef: "PUR-REQ-0001", sourcePR: "PUR-REQ-0001", createdBy: users[1], date: "2026-03-05", deadline: "2026-03-12", status: "closed", invitedVendors: [vendors[0], vendors[1]], responses: 2, responsesReceived: 2, items: [{ product: products[0], qty: 5000 }, { product: products[6], qty: 2000 }], notes: "Urgent requirement for factory production" },
  { id: 2, code: "RFQ-0002", title: "Safety Gear Supply", prRef: "PUR-REQ-0004", sourcePR: "PUR-REQ-0004", createdBy: users[1], date: "2026-03-09", deadline: "2026-03-16", status: "open", invitedVendors: [vendors[0], vendors[4]], responses: 1, responsesReceived: 1, items: [{ product: products[4], qty: 100 }, { product: products[5], qty: 200 }], notes: "" },
  { id: 3, code: "RFQ-0003", title: "Office Supplies Q1", prRef: "PUR-REQ-0002", sourcePR: "PUR-REQ-0002", createdBy: users[1], date: "2026-03-10", deadline: "2026-03-17", status: "draft", invitedVendors: [], responses: 0, responsesReceived: 0, items: [{ product: products[2], qty: 50 }, { product: products[7], qty: 5 }], notes: "" },
].map(flatRec);

// ─── Quotations ──────────────────────────────────────────────────
export const quotations = [
  { id: 1, code: "QUO-0001", rfqRef: "RFQ-0001", vendor: vendors[0], date: "2026-03-10", totalAmount: 490000, validUntil: "2026-04-10", status: "accepted", leadTimeDays: 7, paymentTerms: "Net 30", deliveryTerms: "FOB Dhaka", notes: "Best price offered", items: [{ product: products[0], qty: 5000, unitPrice: 82, total: 410000 }, { product: products[6], qty: 2000, unitPrice: 40, total: 80000 }] },
  { id: 2, code: "QUO-0002", rfqRef: "RFQ-0001", vendor: vendors[1], date: "2026-03-11", totalAmount: 525000, validUntil: "2026-04-11", status: "rejected", leadTimeDays: 14, paymentTerms: "Net 45", deliveryTerms: "CIF Dhaka", notes: "Higher price, longer lead time", items: [{ product: products[0], qty: 5000, unitPrice: 87, total: 435000 }, { product: products[6], qty: 2000, unitPrice: 45, total: 90000 }] },
  { id: 3, code: "QUO-0003", rfqRef: "RFQ-0002", vendor: vendors[0], date: "2026-03-14", totalAmount: 55000, validUntil: "2026-04-14", status: "under_review", leadTimeDays: 5, paymentTerms: "Net 30", deliveryTerms: "FOB Dhaka", notes: "", items: [{ product: products[4], qty: 100, unitPrice: 320, total: 32000 }, { product: products[5], qty: 200, unitPrice: 115, total: 23000 }] },
].map(flatRec);

// ─── Purchase Orders ─────────────────────────────────────────────
export const purchaseOrders = [
  { id: 1, code: "PO-0001", vendor: vendors[0], prRef: "PUR-REQ-0001", quotationRef: "QUO-0001", date: "2026-03-12", expectedDelivery: "2026-03-19", status: "partially_received", totalAmount: 490000, sector: sectors[0], paymentTerms: "Net 30", deliveryTerms: "FOB Dhaka", deliveryProgress: 65, items: [{ product: products[0], qty: 5000, received: 3000, receivedQty: 3000, unitPrice: 82, total: 410000 }, { product: products[6], qty: 2000, received: 2000, receivedQty: 2000, unitPrice: 40, total: 80000 }] },
  { id: 2, code: "PO-0002", vendor: vendors[0], prRef: "PUR-REQ-0004", quotationRef: "QUO-0003", date: "2026-03-15", expectedDelivery: "2026-03-20", status: "approved", totalAmount: 55000, sector: sectors[2], paymentTerms: "Net 30", deliveryTerms: "FOB Dhaka", deliveryProgress: 0, items: [{ product: products[4], qty: 100, received: 0, receivedQty: 0, unitPrice: 320, total: 32000 }, { product: products[5], qty: 200, received: 0, receivedQty: 0, unitPrice: 115, total: 23000 }] },
  { id: 3, code: "PO-0003", vendor: vendors[1], prRef: null, quotationRef: null, date: "2026-03-10", expectedDelivery: "2026-03-25", status: "draft", totalAmount: 260000, sector: sectors[3], paymentTerms: "Net 45", deliveryTerms: "CIF Dhaka", deliveryProgress: 0, items: [{ product: products[1], qty: 500, received: 0, receivedQty: 0, unitPrice: 520, total: 260000 }] },
].map(flatRec);

// ─── GRN ─────────────────────────────────────────────────────────
export const grns = [
  { id: 1, code: "GRN-0001", poRef: "PO-0001", vendor: vendors[0], sector: sectors[0], receivedBy: users[4], date: "2026-03-16", receivedDate: "2026-03-16", status: "qc_pending", notes: "Partial delivery - balance expected next week", items: [{ product: products[0], qtyOrdered: 5000, orderedQty: 5000, qtyReceived: 3000, receivedQty: 3000, qtyAccepted: 0, acceptedQty: 0, qtyRejected: 0, rejectedQty: 0, condition: "good" }, { product: products[6], qtyOrdered: 2000, orderedQty: 2000, qtyReceived: 2000, receivedQty: 2000, qtyAccepted: 0, acceptedQty: 0, qtyRejected: 0, rejectedQty: 0, condition: "good" }] },
  { id: 2, code: "GRN-0002", poRef: "PO-0001", vendor: vendors[0], sector: sectors[0], receivedBy: users[4], date: "2026-03-18", receivedDate: "2026-03-18", status: "verified", notes: "50 rods rejected due to sub-standard quality", items: [{ product: products[0], qtyOrdered: 5000, orderedQty: 5000, qtyReceived: 2000, receivedQty: 2000, qtyAccepted: 1950, acceptedQty: 1950, qtyRejected: 50, rejectedQty: 50, condition: "partial_damage" }] },
].map(flatRec);

// ─── Supplier Invoices ───────────────────────────────────────────
export const supplierInvoices = [
  { id: 1, code: "SI-0001", grnRef: "GRN-0001", vendor: vendors[0], poRef: "PO-0001", date: "2026-03-17", dueDate: "2026-04-17", totalAmount: 326000, tax: 48900, status: "pending_verification", threeWayMatch: "pending", items: [{ product: products[0], qty: 3000, unitPrice: 82, total: 246000 }, { product: products[6], qty: 2000, unitPrice: 40, total: 80000 }] },
  { id: 2, code: "SI-0002", grnRef: "GRN-0002", vendor: vendors[0], poRef: "PO-0001", date: "2026-03-19", dueDate: "2026-04-19", totalAmount: 164000, tax: 24600, status: "verified", threeWayMatch: "matched", items: [{ product: products[0], qty: 2000, unitPrice: 82, total: 164000 }] },
].map(flatRec);

// ─── QC Inspections ──────────────────────────────────────────────
export const qcInspections = [
  { id: 1, code: "QC-0001", grnRef: "GRN-0001", inspector: users[3], date: "2026-03-16", status: "in_progress", product: products[0], qtyInspected: 3000, totalChecked: 3000, qtyPassed: 0, qtyFailed: 0, passRate: 0, notes: "Inspection in progress for batch 1", parameters: [{ name: "Diameter", target: "12mm", tolerance: "±0.5mm", actual: "12.1mm", result: "pass" }, { name: "Tensile Strength", target: "500 MPa", tolerance: "±20 MPa", actual: "510 MPa", result: "pass" }], warningAuditTrail: [] },
  { id: 2, code: "QC-0002", grnRef: "GRN-0002", inspector: users[3], date: "2026-03-18", status: "completed", product: products[0], qtyInspected: 2000, totalChecked: 2000, qtyPassed: 1950, qtyFailed: 50, passRate: 97.5, notes: "50 units failed tensile strength check", parameters: [{ name: "Diameter", target: "12mm", tolerance: "±0.5mm", actual: "11.8mm", result: "pass" }, { name: "Tensile Strength", target: "500 MPa", tolerance: "±20 MPa", actual: "475 MPa", result: "warning", resolutionType: "override", resolutionState: "resolved" }], warningAuditTrail: [{ parameter: "Tensile Strength", action: "override", actionLabel: "Override", tone: "override", note: "Supervisor accepted the lot with note for limited-use release.", by: "Fatema Khatun", date: "2026-03-18 15:20" }] },
].map(flatRec);

// ─── Putaway ─────────────────────────────────────────────────────
export const putaways = [
  { id: 1, code: "PUT-0001", qcRef: "QC-0002", grnRef: "GRN-0002", product: products[0], qty: 1950, sector: sectors[0], location: "Rack A-12", assignedTo: users[4], date: "2026-03-18", status: "completed", items: [{ product: products[0], qty: 1950, location: "Rack A-12" }] },
  { id: 2, code: "PUT-0002", qcRef: "QC-0001", grnRef: "GRN-0001", product: products[6], qty: 2000, sector: sectors[0], location: "Rack B-03", assignedTo: users[4], date: "2026-03-17", status: "pending", items: [{ product: products[6], qty: 2000, location: "Rack B-03" }] },
].map(flatRec);

// ─── Current Stock ───────────────────────────────────────────────
export const currentStock = [
  { id: 1, product: products[0], sector: sectors[0], availableQty: 8500, qty: 8500, reservedQty: 500, pendingQcQty: 3000, reorderLevel: 2000, maxLevel: 15000, lastUpdated: "2026-03-18" },
  { id: 2, product: products[1], sector: sectors[3], availableQty: 120, qty: 120, reservedQty: 0, pendingQcQty: 0, reorderLevel: 50, maxLevel: 500, lastUpdated: "2026-03-15" },
  { id: 3, product: products[2], sector: sectors[0], availableQty: 30, qty: 30, reservedQty: 5, pendingQcQty: 0, reorderLevel: 20, maxLevel: 200, lastUpdated: "2026-03-12" },
  { id: 4, product: products[3], sector: sectors[1], availableQty: 500, qty: 500, reservedQty: 100, pendingQcQty: 0, reorderLevel: 200, maxLevel: 2000, lastUpdated: "2026-03-16" },
  { id: 5, product: products[4], sector: sectors[2], availableQty: 45, qty: 45, reservedQty: 0, pendingQcQty: 0, reorderLevel: 30, maxLevel: 200, lastUpdated: "2026-03-10" },
  { id: 6, product: products[5], sector: sectors[2], availableQty: 80, qty: 80, reservedQty: 10, pendingQcQty: 0, reorderLevel: 50, maxLevel: 300, lastUpdated: "2026-03-10" },
  { id: 7, product: products[6], sector: sectors[0], availableQty: 15000, qty: 15000, reservedQty: 2000, pendingQcQty: 2000, reorderLevel: 5000, maxLevel: 25000, lastUpdated: "2026-03-18" },
  { id: 8, product: products[7], sector: sectors[0], availableQty: 8, qty: 8, reservedQty: 0, pendingQcQty: 0, reorderLevel: 3, maxLevel: 20, lastUpdated: "2026-03-08" },
].map((r) => ({ ...r, productName: r.product.name, sku: r.product.code, category: r.product.category, unit: r.product.unit, unitCost: r.product.unitPrice, location: r.sector.name, sectorName: r.sector.name }));

export const stockAlerts = currentStock
  .filter((row) => row.qty <= (row.reorderLevel || 0) || row.pendingQcQty > 0)
  .map((row, index) => ({
    id: row.id,
    productId: row.product.id,
    productName: row.productName,
    sku: row.sku,
    category: row.category,
    unit: row.unit,
    qty: row.qty,
    availableQty: row.availableQty,
    reservedQty: row.reservedQty,
    pendingQcQty: row.pendingQcQty,
    reorderLevel: row.reorderLevel,
    safetyStock: Math.max(5, Math.round((row.reorderLevel || 0) * 0.35)),
    demandRate: index % 2 === 0 ? 18 : 7,
    projectedCoverDays: index % 2 === 0 ? 6 : 21,
    projectedBreachDate: index % 2 === 0 ? "2026-03-24" : "2026-04-06",
    snoozeState: index === 0 ? "active" : index === 1 ? "snoozed" : "ready_to_review",
    snoozeReason: index === 1 ? "Inbound shipment already committed" : "",
    reviewDate: index === 1 ? "2026-03-22" : index === 2 ? "2026-03-16" : null,
    owner: index === 1 ? "Procurement Desk" : "Store Control",
    sectorName: row.sectorName,
    suggestedQty: Math.max((row.reorderLevel || 0) * 2 - row.qty, 0),
    reorderBreach: row.qty <= (row.reorderLevel || 0),
  }));

// ─── Stock Transfers ─────────────────────────────────────────────
export const stockTransfers = [
  { id: 1, code: "ST-0001", fromSector: sectors[0], toSector: sectors[2], fromLocation: sectors[0].name, toLocation: sectors[2].name, createdBy: users[4], requestedBy: users[4].name, date: "2026-03-14", status: "completed", reason: "Restocking safety equipment at site", items: [{ product: products[4], qty: 50, unit: "Piece" }] },
  { id: 2, code: "ST-0002", fromSector: sectors[0], toSector: sectors[1], fromLocation: sectors[0].name, toLocation: sectors[1].name, createdBy: users[4], requestedBy: users[4].name, date: "2026-03-16", status: "in_transit", reason: "Production material transfer", items: [{ product: products[0], qty: 1000, unit: "KG" }, { product: products[6], qty: 500, unit: "Meter" }] },
  { id: 3, code: "ST-0003", fromSector: sectors[1], toSector: sectors[3], fromLocation: sectors[1].name, toLocation: sectors[3].name, createdBy: users[4], requestedBy: users[4].name, date: "2026-03-17", status: "draft", reason: "Fuel redistribution", items: [{ product: products[3], qty: 200, unit: "Liter" }] },
].map(flatRec);

// ─── Stock Issues ────────────────────────────────────────────────
export const stockIssues = [
  { id: 1, code: "ISS-0001", sector: sectors[0], department: sectors[0].name, issuedTo: "Production Line A", issuedBy: users[4], date: "2026-03-15", status: "issued", purpose: "Monthly production material", items: [{ product: products[0], qty: 500, unit: "KG" }] },
  { id: 2, code: "ISS-0002", sector: sectors[2], department: sectors[2].name, issuedTo: "Construction Site B", issuedBy: users[4], date: "2026-03-16", status: "pending_approval", purpose: "PPE for new workers", items: [{ product: products[4], qty: 20, unit: "Piece" }, { product: products[5], qty: 40, unit: "Pair" }] },
].map(flatRec);

// ─── Material Returns ────────────────────────────────────────────
export const materialReturns = [
  { id: 1, code: "MR-0001", issueRef: "ISS-0001", returnedBy: "Production Line A", sector: sectors[0], date: "2026-03-16", status: "approved", reason: "Excess material issued", condition: "good", items: [{ product: products[0], qty: 50, reason: "Excess issued", condition: "good" }] },
].map(flatRec);

// ─── Wastage ─────────────────────────────────────────────────────
export const wastages = [
  { id: 1, code: "WST-0001", sector: sectors[0], reportedBy: users[4], date: "2026-03-14", status: "approved", productName: products[0].name, qty: 25, unit: "KG", reason: "Rust damage", valueLost: 2125, notes: "Storage area exposed to moisture", items: [{ product: products[0], qty: 25, reason: "Rust damage", estimatedLoss: 2125, unit: "KG" }] },
  { id: 2, code: "WST-0002", sector: sectors[1], reportedBy: users[4], date: "2026-03-17", status: "pending_approval", productName: products[3].name, qty: 15, unit: "Liter", reason: "Spillage", valueLost: 1875, notes: "Spillage during transfer", items: [{ product: products[3], qty: 15, reason: "Spillage", estimatedLoss: 1875, unit: "Liter" }] },
].map(flatRec);

// ─── Vendor Returns (RTV) ────────────────────────────────────────
export const vendorReturns = [
  { id: 1, code: "RTV-0001", vendor: vendors[0], grnRef: "GRN-0002", sector: sectors[0], date: "2026-03-19", status: "dispatched", reason: "QC Failure - below tensile strength", totalValue: 4250, items: [{ product: products[0], qty: 50, reason: "QC Failure - below tensile strength", value: 4250 }] },
].map(flatRec);

// ─── Warranty Claims ─────────────────────────────────────────────
export const warrantyClaims = [
  { id: 1, code: "WC-0001", vendor: vendors[2], product: products[7], sector: sectors[0], date: "2026-03-10", status: "submitted", description: "Toner leaking after 200 prints", expectedResolution: "Replacement", warrantyExpiry: "2027-03-10", claimType: "Defect", notes: "Vendor notified via email" },
].map(flatRec);

// ─── Disposal ────────────────────────────────────────────────────
export const disposals = [
  { id: 1, code: "DSP-0001", sector: sectors[0], date: "2026-03-12", status: "completed", approvedBy: users[2], method: "recovery_in_progress", bookValue: 1200, salvageValue: 0, productName: products[5].name, qty: 10, reason: "Worn beyond repair", items: [{ product: products[5], qty: 10, reason: "Worn beyond repair", salvageValue: 0 }] },
].map(flatRec);

// ─── BOM ─────────────────────────────────────────────────────────
export const bomRecords = [
  { id: 1, code: "BOM-0001", name: "Steel Frame Assembly", productName: "Steel Frame Assembly", outputProduct: "Steel Frame Unit", status: "active", version: 1, yieldQty: 1, totalCost: 1925, components: [{ product: products[0], qty: 20, unit: "KG", materialName: products[0].name, unitCost: products[0].unitPrice }, { product: products[6], qty: 5, unit: "Meter", materialName: products[6].name, unitCost: products[6].unitPrice }] },
  { id: 2, code: "BOM-0002", name: "Safety Kit", productName: "Safety Kit", outputProduct: "Safety Kit Pack", status: "draft", version: 1, yieldQty: 1, totalCost: 590, components: [{ product: products[4], qty: 1, unit: "Piece", materialName: products[4].name, unitCost: products[4].unitPrice }, { product: products[5], qty: 2, unit: "Pair", materialName: products[5].name, unitCost: products[5].unitPrice }] },
];

// ─── Work Orders ─────────────────────────────────────────────────
export const workOrders = [
  { id: 1, code: "WO-0001", bomRef: "BOM-0001", productName: "Steel Frame Unit", sector: sectors[0], date: "2026-03-14", startDate: "2026-03-14", dueDate: "2026-03-20", endDate: "2026-03-20", status: "in_progress", qty: 50, plannedQty: 50, completedQty: 30, producedQty: 30, progress: 60, assignedTo: users[4], materials: [{ name: "Steel Rod 12mm", required: 1000, consumed: 600 }, { name: "Copper Wire 2.5mm", required: 250, consumed: 150 }] },
  { id: 2, code: "WO-0002", bomRef: "BOM-0002", productName: "Safety Kit Pack", sector: sectors[2], date: "2026-03-16", startDate: "2026-03-16", dueDate: "2026-03-22", endDate: "2026-03-22", status: "released", qty: 100, plannedQty: 100, completedQty: 0, producedQty: 0, progress: 0, assignedTo: users[4], materials: [{ name: "Safety Helmet", required: 100, consumed: 0 }, { name: "Industrial Gloves", required: 200, consumed: 0 }] },
].map(flatRec);

// ─── Production Output ───────────────────────────────────────────
export const productionOutputs = [
  { id: 1, code: "PO-OUT-0001", workOrderRef: "WO-0001", productName: "Steel Frame Unit", date: "2026-03-18", qty: 30, actualQty: 30, plannedQty: 50, byProductQty: 2, scrapQty: 1, status: "posted", sector: sectors[0] },
].map(flatRec);

// ─── Cycle Count ─────────────────────────────────────────────────
export const cycleCounts = [
  { id: 1, code: "CC-0001", sector: sectors[0], location: sectors[0].name, plannedDate: "2026-03-20", countDate: "2026-03-20", status: "planned", countedBy: null, counter: "—", totalItems: 2, discrepancies: 0, items: [{ product: products[0], systemQty: 8500, countedQty: null, variance: null, note: "" }, { product: products[6], systemQty: 15000, countedQty: null, variance: null, note: "" }] },
  { id: 2, code: "CC-0002", sector: sectors[1], location: sectors[1].name, plannedDate: "2026-03-15", countDate: "2026-03-15", status: "completed", countedBy: users[4], counter: users[4].name, totalItems: 1, discrepancies: 1, items: [{ product: products[3], systemQty: 500, countedQty: 495, variance: -5, note: "Minor shortage, possible spillage" }] },
].map(flatRec);

// ─── Payable Queue ───────────────────────────────────────────────
export const payableQueue = [
  { id: 1, invoiceRef: "SI-0001", vendor: vendors[0], amount: 326000, dueDate: "2026-04-17", overdueDays: 0, priority: 1, systemPriority: 1, manualPriority: null, status: "scheduled", paymentStatus: "scheduled", scheduledDate: "2026-04-15", dueDateRule: "GRN 2026-03-17 + Net 30 for raw material", approvalContext: "Approved on time", productType: "Raw material" },
  { id: 2, invoiceRef: "SI-0002", vendor: vendors[0], amount: 164000, dueDate: "2026-04-19", overdueDays: 0, priority: 2, systemPriority: 2, manualPriority: 1, status: "pending", paymentStatus: "pending", scheduledDate: null, dueDateRule: "GRN 2026-03-19 + Net 30 with finance approval lag", approvalContext: "Manual priority override by AP", productType: "Raw material" },
].map(flatRec);

export const vendorProductScorecards = [
  {
    vendorId: 1,
    productId: 1,
    totalScore: 89,
    scoreDate: "2026-03-16",
    trend: [78, 84, 89],
    factors: [
      { name: "AVL", score: 95, weight: 20 },
      { name: "Lead-time reliability", score: 88, weight: 20 },
      { name: "QC pass rate", score: 90, weight: 20 },
      { name: "RTV history", score: 82, weight: 15 },
      { name: "Service quality", score: 87, weight: 15 },
      { name: "Manual rating", score: 91, weight: 10 },
    ],
  },
  {
    vendorId: 2,
    productId: 1,
    totalScore: 72,
    scoreDate: "2026-03-16",
    trend: [76, 75, 72],
    factors: [
      { name: "AVL", score: 80, weight: 20 },
      { name: "Lead-time reliability", score: 62, weight: 20 },
      { name: "QC pass rate", score: 77, weight: 20 },
      { name: "RTV history", score: 68, weight: 15 },
      { name: "Service quality", score: 70, weight: 15 },
      { name: "Manual rating", score: 75, weight: 10 },
    ],
  },
  {
    vendorId: 1,
    productId: 5,
    totalScore: 93,
    scoreDate: "2026-03-16",
    trend: [88, 90, 93],
    factors: [
      { name: "AVL", score: 96, weight: 20 },
      { name: "Lead-time reliability", score: 92, weight: 20 },
      { name: "QC pass rate", score: 95, weight: 20 },
      { name: "RTV history", score: 89, weight: 15 },
      { name: "Service quality", score: 94, weight: 15 },
      { name: "Manual rating", score: 92, weight: 10 },
    ],
  },
];

// ─── SCM Dashboard Stats ─────────────────────────────────────────
export const scmDashboardStats = {
  totalProductRequests: 6,
  pendingApprovals: 3,
  activePurchaseOrders: 2,
  pendingGrn: 1,
  lowStockAlerts: 2,
  totalStockValue: 12500000,
  pendingPayables: 490000,
  qcPendingCount: 1,
};

// ─── Status Color Maps ───────────────────────────────────────────
export const scmStatusColors = {
  draft: "bg-slate-500",
  submitted: "bg-blue-500",
  pending_approval: "bg-amber-500",
  approved: "bg-emerald-500",
  rejected: "bg-red-500",
  cancelled: "bg-slate-400",
  fulfilled: "bg-green-600",
  open: "bg-blue-400",
  closed: "bg-slate-600",
  partially_received: "bg-amber-400",
  received: "bg-green-500",
  qc_pending: "bg-orange-500",
  qc_passed: "bg-emerald-500",
  qc_failed: "bg-red-600",
  verified: "bg-teal-500",
  pending_verification: "bg-amber-500",
  matched: "bg-emerald-500",
  in_progress: "bg-blue-500",
  completed: "bg-green-600",
  in_transit: "bg-blue-400",
  issued: "bg-teal-500",
  pending: "bg-amber-500",
  dispatched: "bg-blue-500",
  submitted: "bg-amber-500",
  active: "bg-emerald-500",
  inactive: "bg-slate-400",
  planned: "bg-blue-400",
  posted: "bg-green-500",
  scheduled: "bg-blue-500",
  released: "bg-cyan-500",
  accepted: "bg-emerald-500",
  under_review: "bg-amber-500",
  accept_with_note: "bg-emerald-500",
  hold: "bg-slate-500",
  escalate: "bg-sky-500",
  override: "bg-violet-500",
  ready_to_review: "bg-amber-500",
  snoozed: "bg-slate-500",
  restored: "bg-emerald-500",
  replacement_pending: "bg-amber-500",
  replacement_received: "bg-emerald-500",
  recovery_in_progress: "bg-sky-500",
  written_off: "bg-rose-600",
  restocked: "bg-emerald-500",
  scrapped: "bg-rose-500",
  partially_returned: "bg-amber-500",
};

export const scmPriorityColors = {
  low: "bg-slate-400",
  medium: "bg-amber-500",
  high: "bg-red-500",
  critical: "bg-red-700",
};

export { sectors, vendors, products, users };
