import { SUPPLIER_INVOICE_PRINT_COLUMNS } from "./supplierInvoicePrintColumns";

// Tabs mirror SupplierInvoiceReportService::TABS (backend) one-to-one.
export const SUPPLIER_INVOICE_CATEGORIES = [
  { label: "Invoice Details", value: "inv_detail" },
  { label: "Paid Invoices", value: "inv_payment" },
  { label: "Payable (Outstanding)", value: "inv_payable" },
  { label: "Payable Aging", value: "inv_aging" },
  { label: "Vendor Wise Payable", value: "inv_vendor_payable" },
  { label: "Vendor Ledger Summary", value: "inv_vendor_ledger" },
];

const f = {
  company: { key: "companyId", label: "Company", type: "company" },
  sector: (label = "Sector") => ({ key: "sectorId", label, type: "sector" }),
  from: (label) => ({ key: "fromDate", label, type: "date", required: true }),
  to: (label) => ({ key: "toDate", label, type: "date", required: true }),
  invoiceNo: {
    key: "invoiceNo",
    label: "Invoice No",
    type: "text",
    dynamicOptions: "invoiceNo",
  },
  poNo: { key: "poNo", label: "PO No", type: "text", dynamicOptions: "poNo" },
  grnNo: {
    key: "grnNo",
    label: "GRN No",
    type: "text",
    dynamicOptions: "grnNo",
  },
  vendor: {
    key: "vendor",
    label: "Vendor",
    type: "text",
    dynamicOptions: "vendor",
  },
  invoiceStatus: {
    key: "status",
    label: "Invoice Status",
    type: "select",
    options: [
      { label: "All", value: "" },
      { label: "Draft", value: "draft" },
      { label: "Verified", value: "verified" },
      { label: "Approved", value: "approved" },
      { label: "Scheduled for payment", value: "scheduled" },
      { label: "Posted", value: "posted" },
      { label: "Cancelled", value: "cancelled" },
    ],
  },
  vendorType: {
    key: "vendorType",
    label: "Vendor Type",
    type: "select",
    options: [
      { label: "Local", value: "local" },
      { label: "Fixed", value: "fixed" },
      { label: "Foreign", value: "foreign" },
    ],
  },
  zeroRows: {
    key: "zeroRows",
    label: "Vendors with no balance / activity",
    type: "select",
    options: [
      { label: "Hide", value: "" },
      { label: "Show all", value: "all" },
    ],
  },
  paymentState: {
    key: "paymentState",
    label: "Payment State",
    type: "select",
    options: [
      { label: "All", value: "" },
      { label: "Unpaid", value: "Unpaid" },
      { label: "Partially paid", value: "Partially paid" },
      { label: "Fully paid", value: "Fully paid" },
    ],
  },
  dueState: {
    key: "dueState",
    label: "Due State",
    type: "select",
    options: [
      { label: "All", value: "" },
      { label: "Not due", value: "Not due" },
      { label: "Due today", value: "Due today" },
      { label: "Overdue", value: "Overdue" },
    ],
  },
};

const DATES = ["fromDate", "toDate"];

export const SUPPLIER_INVOICE_CONFIG = {
  inv_detail: {
    title: "Supplier Invoice Details",
    description:
      "One row per supplier invoice: PO / GRN, vendor, subtotal, charges, grand total, match and approval status, paid amount and balance.",
    documentType: "supplier_invoice_report_detail",
    required: DATES,
    fields: [
      f.company,
      f.sector(),
      f.vendor,
      f.invoiceNo,
      f.poNo,
      f.grnNo,
      f.invoiceStatus,
      f.paymentState,
      f.dueState,
      f.from("Invoice From Date"),
      f.to("Invoice To Date"),
    ],
  },
  inv_payment: {
    title: "Paid Supplier Invoices",
    description:
      "Invoices that have been paid in full or in part: invoice total, paid amount, balance, payment type and payment head.",
    documentType: "supplier_invoice_report_payment",
    required: DATES,
    fields: [
      f.company,
      f.sector(),
      f.vendor,
      f.invoiceNo,
      f.poNo,
      f.grnNo,
      f.paymentState,
      f.from("Invoice From Date"),
      f.to("Invoice To Date"),
    ],
  },
  inv_payable: {
    title: "Supplier Payable (Outstanding Invoices)",
    description:
      "Invoices with an unpaid balance: invoice total, paid, balance, due date, days overdue and the scheduled payment date.",
    documentType: "supplier_invoice_report_payable",
    required: DATES,
    fields: [
      f.company,
      f.sector(),
      f.vendor,
      f.invoiceNo,
      f.poNo,
      f.grnNo,
      f.invoiceStatus,
      f.paymentState,
      f.dueState,
      f.from("Invoice From Date"),
      f.to("Invoice To Date"),
    ],
  },
  inv_aging: {
    title: "Supplier Payable Aging",
    description:
      "Outstanding balance per vendor split into Not due, 1-30, 31-60, 61-90 and 90+ days overdue, as on the 'To Date'.",
    documentType: "supplier_invoice_report_aging",
    required: DATES,
    fields: [
      f.company,
      f.sector(),
      f.vendor,
      f.invoiceNo,
      f.poNo,
      f.grnNo,
      f.from("Invoice From Date"),
      f.to("As On Date"),
    ],
  },
  inv_vendor_payable: {
    title: "Vendor Wise Payable",
    description:
      "Per vendor: invoices, invoiced, paid, balance payable, overdue amount, last invoice date.",
    documentType: "supplier_invoice_report_vendor_payable",
    required: DATES,
    fields: [
      f.company,
      f.sector(),
      f.vendor,
      f.invoiceNo,
      f.poNo,
      f.grnNo,
      f.from("Invoice From Date"),
      f.to("Invoice To Date"),
    ],
  },
  // Built on the front end from the Sales vendor-ledger API (see SupplierInvoiceReportForm.jsx).
  inv_vendor_ledger: {
    title: "Vendor Ledger Summary (Company Wise)",
    description:
      "Per company and vendor from the vendor payable ledger: opening balance, previous debit / credit / balance, period debit / credit and closing balance.",
    documentType: "supplier_invoice_report_vendor_ledger",
    required: DATES,
    fields: [
      f.company,
      f.vendorType,
      f.vendor,
      f.zeroRows,
      f.from("From Date"),
      f.to("To Date"),
    ],
  },
};

Object.values(SUPPLIER_INVOICE_CONFIG).forEach((cfg) => {
  cfg.tablePreview = true;
  cfg.previewColumns = SUPPLIER_INVOICE_PRINT_COLUMNS[cfg.documentType] || [];
  cfg.summaryRowLabel = "Total";
});

export function emptySupplierInvoiceFilters(tab) {
  const config = SUPPLIER_INVOICE_CONFIG[tab];
  if (!config) return {};
  return config.fields.reduce((acc, field) => {
    acc[field.key] = field.multiple ? [] : "";
    return acc;
  }, {});
}
