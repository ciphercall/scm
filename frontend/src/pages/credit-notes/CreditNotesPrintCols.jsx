export const CreditNotesPrintCols = [
  { key: "id", label: "ID", default: true },
  { key: "creditNoteNo", label: "Credit Note No", default: true },
  { key: "creditNoteDate", label: "Date", default: true },
  { key: "vendor.display_name", label: "Vendor", default: true },
  { key: "company.nameEn", label: "Company", default: true },
  { key: "invoice.vendorInvoiceNo", label: "Supplier Invoice", default: false },
  { key: "grn.grnNo", label: "GRN", default: false },
  { key: "reason", label: "Reason", default: true },
  { key: "amount", label: "Amount", default: true },
  { key: "taxAmount", label: "Tax Amount", default: true },
  { key: "totalAmount", label: "Total Amount", default: true },
  { key: "balanceAmount", label: "Balance Amount", default: false },
  { key: "description", label: "Description", default: false },

  { key: "status", label: "Status", default: true },
  { key: "created_by", label: "Created By", default: false },
  { key: "created_at", label: "Created At", default: false },
];