export const PurchaseOrderPrintCols = [
  // Identity & Title
  { key: "id", label: "ID", default: false },
  { key: "code", label: "PO Code", default: true },
  { key: "title", label: "Title", default: true },

  // Vendor Information
  { key: "vendorName", label: "Vendor", default: true },
  { key: "vendorAddress", label: "Vendor Address", default: false },
  { key: "vendorContact", label: "Contact Person", default: false },

  // Schedule & Timeline
  { key: "date", label: "PO Date", default: true },
  { key: "expectedDelivery", label: "Exp. Delivery", default: true },
  { key: "actualDeliveryDate", label: "Actual Delivery", default: false },

  // Source Tracking
  { key: "quotationRef", label: "Quotation Ref", default: true },
  { key: "rfqCode", label: "Source RFQ", default: false },
  { key: "prCode", label: "Source PR", default: false },

  // Financials
  { key: "totalAmount", label: "Total Amount", default: true },
  { key: "taxAmount", label: "Tax", default: false },
  { key: "discountAmount", label: "Discount", default: false },
  { key: "netAmount", label: "Net Amount", default: false },
  { key: "currency", label: "Currency", default: false },

  // Logistics & Terms
  { key: "deliveryLocation", label: "Delivery Location", default: false },
  { key: "paymentTerms", label: "Payment Terms", default: false },
  { key: "shippingMethod", label: "Shipping Method", default: false },

  // Status & Metrics
  { key: "status", label: "Status", default: true },
  { key: "itemCount", label: "Items", default: true },
  { key: "isInvoiced", label: "Invoiced", default: false },
  { key: "paymentStatus", label: "Payment Status", default: false },

  // Audit / Timestamps
  { key: "createdBy", label: "Created By", default: true },
  { key: "approvedBy", label: "Approved By", default: false },
  { key: "updatedBy", label: "Updated By", default: false },
  { key: "created_at", label: "Created At", default: false },
  { key: "updated_at", label: "Updated At", default: false },
];