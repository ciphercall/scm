export const RepairOrderPrintCols = [
  // Identity
  { key: "code", label: "Repair No", default: true },
  { key: "quarantineCode", label: "Recheck Ref", default: true },
  
  // Logic & Type
  { key: "repairType", label: "Type", default: true }, // internal vs external
  { key: "repairDate", label: "Repair Date", default: true },
  { key: "repairVendorName", label: "Vendor/Workshop", default: true },

  // Financials & Items
  { key: "totalItems", label: "Qty", default: true },
  { key: "estimatedCost", label: "Est. Cost (৳)", default: true },
  { key: "actualCost", label: "Actual Cost (৳)", default: false },

  // Workflow
  { key: "status", label: "Status", default: true },
  { key: "createdByName", label: "Requested By", default: true },
  { key: "expectedReturnDate", label: "Exp. Return", default: false },
];