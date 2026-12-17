export const WarrantyPrintCols = [
  // Asset Identity
  { key: "productName", label: "Product", default: true },
  { key: "serialNo", label: "Serial Number", default: true },
  { key: "batchNo", label: "Batch No", default: false },

  // Vendor & Support
  { key: "vendorName", label: "Vendor/Supplier", default: true },
  { key: "contactPerson", label: "Vendor Contact", default: false },

  // Coverage Dates
  { key: "warrantyStartDate", label: "Start Date", default: true },
  { key: "warrantyEndDate", label: "Expiry Date", default: true },
  { key: "warrantyType", label: "Coverage Type", default: true },

  // Activity
  { key: "totalClaims", label: "Claims Made", default: true },
  { key: "status", label: "Status", default: true },
];