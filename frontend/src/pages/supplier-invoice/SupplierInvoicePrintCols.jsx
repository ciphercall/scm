export const SupplierInvoicePrintCols = [
  // Identity & Title
  { key: "id", label: "ID", default: false },
  { key: "code", label: "Invoice Code", default: true },
  { key: "vendorInvoiceNo", label: "Vendor Inv #", default: true },

  // Vendor Information
  { key: "vendorName", label: "Vendor", default: true },
  { key: "vendorId", label: "Vendor ID", default: false },

  // Schedule & Timeline
  { key: "date", label: "Invoice Date", default: true },
  { key: "dueDate", label: "Due Date", default: true },
  { key: "receivedAt", label: "Received At", default: false },

  // Source Tracking (The 3-Way Match Linkage)
  { key: "grnRef", label: "GRN Ref", default: true },
  { key: "poCode", label: "PO Code", default: false },
  { key: "grnId", label: "GRN ID", default: false },

  // Financials & Balances
  { key: "totalAmount", label: "Total Amount", default: true },
  { key: "taxAmount", label: "Tax", default: false },
  { key: "roundAmount", label: "Round", default: false },
  { key: "discountAmount", label: "Discount", default: false },
  { key: "balanceAmount", label: "Balance", default: true },
  { key: "currency", label: "Currency", default: false },

  // Verification & Status
  { key: "status", label: "Status", default: true },
  { key: "isMatched", label: "3-Way Matched", default: false },
  { key: "isVerified", label: "Verified", default: false },
  { key: "paymentStatus", label: "Payment Status", default: false },

  // Audit / Timestamps
  { key: "createdBy", label: "Created By", default: true },
  { key: "verifiedBy", label: "Verified By", default: false },
  { key: "approvedBy", label: "Approved By", default: false },
  { key: "created_at", label: "Created At", default: false },
  { key: "updated_at", label: "Updated At", default: false },
];