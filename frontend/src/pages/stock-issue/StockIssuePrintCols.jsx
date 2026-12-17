export const StockIssuePrintCols = [
  // Identity
  { key: "code", label: "Issue Code", default: true },
  { key: "issueDate", label: "Issue Date", default: true },

  // Origin & Destination
  { key: "sectorName", label: "Sector", default: true },
  { key: "sectorCode", label: "Sector Code", default: false },
  { key: "departmentName", label: "Department", default: true },
  { key: "projectName", label: "Project", default: false },
  
  // People
  { key: "requestedByName", label: "Requested By", default: true },
  { key: "issuedByName", label: "Issued By", default: false },

  // Metrics
  { key: "totalItems", label: "No. of Items", default: true },
  { key: "totalQuantity", label: "Total Qty", default: false },

  // Status
  { key: "status", label: "Status", default: true },
  { key: "remarks", label: "Remarks", default: false },
];