export const QcInspectionPrintCols = [
  // Identity
  { key: "id", label: "ID", default: true },
  { key: "code", label: "QC Code", default: true },
  { key: "poRef", label: "PO Reference", default: true },
  { key: "grnRef", label: "Legacy GRN Reference", default: false },

  // Subject
  { key: "productName", label: "Product", default: true },
  { key: "batchLotNo", label: "Batch/Lot No", default: false },

  // Inspection Details
  { key: "date", label: "Inspection Date", default: true },
  { key: "inspectorName", label: "Inspector", default: true },
  { key: "location", label: "Inspection Site", default: false },

  // Metrics
  { key: "totalChecked", label: "Qty Checked", default: true },
  { key: "warningCount", label: "Warnings", default: true },
  { key: "defectCount", label: "Defects Found", default: false },

  // Result & Status
  { key: "result", label: "Inspection Result", default: true }, // Passed, Failed, Partial
  { key: "status", label: "Workflow Status", default: true }, // Draft, Completed
  { key: "remarks", label: "Inspector Remarks", default: false },

  // Audit
  { key: "createdBy", label: "Created By", default: true },
  { key: "created_at", label: "Created At", default: false },
];