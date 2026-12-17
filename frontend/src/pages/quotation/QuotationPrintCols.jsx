export const QuotationPrintCols = [
  // Identity
  { key: "id", label: "ID", default: true },
  { key: "code", label: "Quote Code", default: true },
  { key: "rfqRef", label: "RFQ Reference", default: true },

  // Vendor Info
  { key: "vendorName", label: "Vendor", default: true },
  { key: "vendorContact", label: "Contact", default: false },

  // Dates & Validity
  { key: "date", label: "Quote Date", default: true },
  { key: "validUntil", label: "Valid Until", default: true },
  
  // Financials
  { key: "totalAmount", label: "Total Amount", default: true },
  { key: "currency", label: "Currency", default: false },
  { key: "deliveryCharge", label: "Delivery Charge", default: false },

  // Workflow & Status
  { key: "status", label: "Status", default: true },
  { key: "paymentTerms", label: "Payment Terms", default: false },
  { key: "deliveryTimeline", label: "Delivery Timeline", default: false },

  // Audit
  { key: "createdBy", label: "Created By", default: true },
  { key: "created_at", label: "Created At", default: false },
];