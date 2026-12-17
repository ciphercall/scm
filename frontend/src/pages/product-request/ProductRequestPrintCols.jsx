export const ProductRequestPrintCols = [
  // Identity & Type
  { key: "id", label: "ID", default: true },
  { key: "requestNo", label: "Request No", default: true },
  { key: "requestType", label: "Request Type", default: true },
  { key: "priority", label: "Priority", default: true },

  // Organization & Hierarchy
  { key: "companyId", label: "Company", default: true },
  // Raw `sectorId` is a local row reference, not the cross-project sector code.
  { key: "sectorName", label: "Sector", default: true },
  { key: "sectorCode", label: "Sector Code", default: false },
  { key: "sectorId", label: "Sector ID (internal)", default: false },
  { key: "toSectorName", label: "To Sector", default: false },
  { key: "toSectorCode", label: "To Sector Code", default: false },
  { key: "departmentId", label: "Department", default: false },
  { key: "costCenterId", label: "Cost Center", default: false },
  { key: "projectId", label: "Project", default: false },
  { key: "sbuId", label: "SBU", default: false },

  // Schedule & Purpose
  { key: "requiredDate", label: "Required Date", default: true },
  { key: "reason", label: "Reason", default: false },
  { key: "justification", label: "Justification", default: false },

  // Financials & Budget
  { key: "totalAmount", label: "Total Amount", default: true },
  { key: "budgetLimit", label: "Budget Limit", default: false },
  { key: "budgetExceeded", label: "Budget Exceeded", default: false },

  // Status & Fulfillment
  { key: "status", label: "Status", default: true },
  { key: "isLinkedToPr", label: "Linked to PR", default: false },
  { key: "isDirectIssue", label: "Direct Issue", default: false },
  { key: "rejectionReason", label: "Rejection Reason", default: false },

  // Workflow & Approval
  { key: "submittedBy", label: "Submitted By", default: false },
  { key: "submittedAt", label: "Submitted At", default: false },
  { key: "approvedBy", label: "Approved By", default: false },
  { key: "approvedAt", label: "Approved At", default: false },
  { key: "rejectedBy", label: "Rejected By", default: false },
  { key: "rejectedAt", label: "Rejected At", default: false },

  // Audit / Timestamps
  { key: "createdBy", label: "Created By", default: true },
  { key: "updatedBy", label: "Updated By", default: false },
  { key: "created_at", label: "Created At", default: false },
  { key: "updated_at", label: "Updated At", default: false },
];