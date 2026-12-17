export const StockPrintCols = [
  // Identity & Tracking
  { key: "id", label: "ID", default: false },
  { key: "sku", label: "SKU", default: true },
  { key: "productName", label: "Product Name", default: true },
  { key: "sectorName", label: "Sector/Warehouse", default: true },
  { key: "sectorCode", label: "Sector Code", default: false },

  // Pool & condition
  { key: "stockPool", label: "Stock Pool", default: true },
  { key: "stockCondition", label: "Stock Condition", default: true },

  // Quantity Metrics
  { key: "unit", label: "UOM", default: true },
  { key: "qty", label: "Total Qty", default: true },
  { key: "availableQty", label: "Available", default: true },
  { key: "reservedQty", label: "Reserved", default: false },
  { key: "inCustodyQty", label: "In Custody", default: false },

  // Valuation
  { key: "unitCost", label: "Avg. Unit Cost", default: true },
  { key: "originalUnitCost", label: "Original Unit Cost", default: false },
  { key: "bookValue", label: "Book Value", default: true },
  { key: "totalValue", label: "Stock Value", default: true },
  { key: "monthlyDepreciationPercent", label: "Monthly Depreciation %", default: false },
  { key: "acquiredAt", label: "Acquired At", default: false },
  { key: "currency", label: "Currency", default: false },

  // Health & Alerts
  { key: "status", label: "Status", default: true },
  { key: "isLowStock", label: "Low Stock Alert", default: false },
  { key: "isExpiringSoon", label: "Expiring Soon", default: false },
  { key: "lastAuditAt", label: "Last Audited", default: false },

  // Batch Tracking (if applicable)
  { key: "batchLotNo", label: "Batch No", default: false },
  { key: "batchNo", label: "Batch Number", default: false },
  { key: "expiryDate", label: "Expiry Date", default: false },

  // Audit / Timestamps
  { key: "updatedBy", label: "Last Managed By", default: true },
  { key: "updated_at", label: "Last Updated", default: false },
];
