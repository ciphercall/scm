export const VendorReturnPrintCols = [
  // Identity
  { key: "code", label: "RTV Code", default: true },
  { key: "returnDate", label: "Date", default: true },

  // Vendor & Origin
  { key: "vendorName", label: "Vendor", default: true },
  { key: "sectorName", label: "Sector", default: true },
  { key: "sectorCode", label: "Sector Code", default: false },

  // Reason & Resolution
  { key: "returnReason", label: "Reason", default: true },
  { key: "expectedResolution", label: "Expected Res.", default: false },

  // Quantities & Value
  { key: "totalQty", label: "Qty", default: true },
  { key: "totalValue", label: "Total (৳)", default: true },

  // Workflow
  { key: "status", label: "Status", default: true },
  { key: "createdByName", label: "Requested By", default: false },
];