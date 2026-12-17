export const StockReservationPrintCols = [
  // Document Reference
  { key: "documentNo", label: "Ref No", default: true },
  { key: "documentType", label: "Type", default: true },

  // Product & Origin
  { key: "productName", label: "Product", default: true },
  { key: "sku", label: "SKU", default: false },
  { key: "sectorName", label: "Sector", default: true },
  { key: "sectorCode", label: "Sector Code", default: false },

  // Quantities
  { key: "reservedQty", label: "Reserved", default: true },
  { key: "issuedQty", label: "Issued", default: true },
  { key: "remainingQty", label: "Remaining", default: true },

  // Dates & Status
  { key: "requiredDate", label: "Required By", default: true },
  { key: "expiryDate", label: "Expiry", default: false },
  { key: "status", label: "Status", default: true },

  // Remarks
  { key: "remarks", label: "Remarks", default: false },
];