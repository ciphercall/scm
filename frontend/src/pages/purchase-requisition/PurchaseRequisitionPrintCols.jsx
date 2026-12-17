export const PurchaseRequisitionPrintCols = [
  // Identity
  { key: "id", label: "ID", default: true },
  { key: "prNo", label: "PR Code", default: true },
  { key: "title", label: "Title", default: true },
  
  // Organization & Hierarchy
  { key: "companyId", label: "Company", default: true },
  // Raw `sectorId` is a local row reference, not the cross-project sector code.
  { key: "sectorName", label: "Sector", default: true },
  { key: "sectorCode", label: "Sector Code", default: false },
  { key: "sectorId", label: "Sector ID (internal)", default: false },
  { key: "projectId", label: "Project", default: false },

  // Dates & Priority
  { key: "prDate", label: "PR Date", default: true },
  { key: "priority", label: "Priority", default: true },
  { key: "expiryDate", label: "Expiry Date", default: false },

  // Source Tracking
  { key: "productRequests", label: "Source Requests", default: true }, // Consolidated request numbers
  
  // Financials
  { key: "subTotal", label: "Sub Total", default: false },
  { key: "taxAmount", label: "Tax Amount", default: false },
  { key: "grandTotal", label: "Total Estimate", default: true },

  // Status & Workflow
  { key: "status", label: "Status", default: true },
  { key: "isRfqCreated", label: "RFQ Created", default: false },
  { key: "isPoCreated", label: "PO Created", default: false },
  { key: "remarks", label: "Remarks", default: false },

  // Approval Info
  { key: "approvedBy", label: "Approved By", default: false },
  { key: "approvedAt", label: "Approved At", default: false },
  { key: "rejectedBy", label: "Rejected By", default: false },
  { key: "rejectionReason", label: "Rejection Reason", default: false },

  // Audit / Timestamps
  { key: "createdBy", label: "Created By", default: true },
  { key: "updatedBy", label: "Updated By", default: false },
  { key: "created_at", label: "Created At", default: false },
  { key: "updated_at", label: "Updated At", default: false },
];