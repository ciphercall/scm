export const PutawayPrintCols = [
  // Identity
  { key: "id", label: "ID", default: true },
  { key: "code", label: "Putaway Code", default: true },
  { key: "grnRef", label: "GRN Reference", default: true },

  // Logistics
  { key: "date", label: "Putaway Date", default: true },
  { key: "sectorName", label: "Sector", default: true },
  { key: "sectorCode", label: "Sector Code", default: false },
  { key: "warehouseName", label: "Warehouse", default: false },
  
  // Execution
  { key: "operatorName", label: "Operator/Picker", default: true },
  { key: "itemCount", label: "Items Count", default: true },

  // Status & Workflow
  { key: "status", label: "Status", default: true },
  { key: "remarks", label: "Remarks", default: false },

  // Audit
  { key: "createdBy", label: "Created By", default: true },
  { key: "created_at", label: "Created At", default: false },
];