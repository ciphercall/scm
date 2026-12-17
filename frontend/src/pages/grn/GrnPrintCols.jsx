export const GrnPrintCols = [
  // Identity
  { key: "id", label: "ID", default: true },
  { key: "code", label: "GRN Code", default: true },
  { key: "poRef", label: "PO Reference", default: true },

  // Vendor & Origin
  { key: "vendorName", label: "Vendor", default: true },
  { key: "chalanNo", label: "Chalan/Invoice No", default: false },
  
  // Logistics & Date
  { key: "receivedDate", label: "Received Date", default: true },
  { key: "receivedBy", label: "Received By", default: false },
  { key: "carrierName", label: "Carrier/Vehicle", default: false },

  // Organization
  { key: "sectorName", label: "Sector", default: true },
  { key: "sectorCode", label: "Sector Code", default: false },
  { key: "warehouseName", label: "Warehouse/Location", default: false },

  // Items & QC
  { key: "itemCount", label: "Total Items", default: true },
  { key: "qcStatus", label: "QC Status", default: false },

  // Status & Workflow
  { key: "status", label: "Status", default: true },
  { key: "remarks", label: "Remarks", default: false },

  // Audit
  { key: "createdBy", label: "Created By", default: true },
  { key: "created_at", label: "Created At", default: false },
];