export const RfqPrintCols = [
  // Identity & Title
  { key: "id", label: "ID", default: true },
  { key: "code", label: "RFQ Code", default: true },
  { key: "title", label: "Title", default: true },

  // Schedule & Timeline
  { key: "date", label: "RFQ Date", default: true },
  { key: "deadline", label: "Deadline", default: true },
  { key: "publishedAt", label: "Published At", default: false },

  // Source Tracking
  { key: "sourcePR", label: "Source PR", default: true }, // The originating Purchase Requisition
  { key: "sourcePRId", label: "PR ID", default: false },

  // Vendor & Response Metrics
  { key: "vendorsInvited", label: "Invited Count", default: true },
  { key: "responsesReceived", label: "Responses", default: true },
  { key: "invitedVendorNames", label: "Invited Vendors", default: false },

  // Status & Logic
  { key: "status", label: "Status", default: true },
  { key: "isPublic", label: "Public RFQ", default: false },
  { key: "allowPartialQuote", label: "Partial Quote", default: false },
  { key: "termsAndConditions", label: "Terms", default: false },

  // Evaluation & Results
  { key: "evaluatedAt", label: "Evaluated At", default: false },
  { key: "evaluatedBy", label: "Evaluated By", default: false },
  { key: "winningVendorId", label: "Winning Vendor", default: false },
  { key: "isPoCreated", label: "PO Created", default: false },

  // Audit / Timestamps
  { key: "createdBy", label: "Created By", default: true },
  { key: "updatedBy", label: "Updated By", default: false },
  { key: "created_at", label: "Created At", default: false },
  { key: "updated_at", label: "Updated At", default: false },
];