export const StockLedgerPrintCols = [
  // Identity & Time
  { key: "id", label: "ID", default: false },
  { key: "date", label: "Date", default: true },
  
  // Product & Location
  { key: "productName", label: "Product", default: true },
  { key: "sectorName", label: "Sector/Location", default: true },
  { key: "sectorCode", label: "Sector Code", default: false },
  { key: "warehouseName", label: "Warehouse", default: false },

  // Transaction Details
  { key: "transactionTypeLabel", label: "Type", default: true },
  { key: "referenceNo", label: "Reference", default: true },
  
  // Quantities (The "Movement" Logic)
  { key: "openingQty", label: "Opening", default: false },
  { key: "inQty", label: "In (+)", default: true },
  { key: "outQty", label: "Out (-)", default: true },
  { key: "balanceQty", label: "Balance", default: true },

  // Audit
  { key: "createdBy", label: "Action By", default: false },
  { key: "created_at", label: "Logged At", default: false },
];