import { PROCUREMENT_AUDIT_PRINT_COLUMNS } from "./procurementAuditPrintColumns";

// Tabs mirror ProcurementAuditReportService::TABS (backend) one-to-one.
export const PROCUREMENT_AUDIT_CATEGORIES = [
  { label: "Request Fulfilment", value: "requests" },
  { label: "End-to-End Trace", value: "trace" },
  { label: "Price & Variance", value: "price" },
  { label: "Cycle Time", value: "cycle_time" },
  { label: "Receiving & QC", value: "receiving_qc" },
  { label: "Audit Exceptions", value: "exceptions" },
];

const EXCEPTION_OPTIONS = [
  { label: "All", value: "" },
  { label: "PO before PR approval", value: "PO_BEFORE_PR_APPROVAL" },
  { label: "GRN before PO approval", value: "GRN_BEFORE_PO_APPROVAL" },
  { label: "PO qty exceeds PR", value: "PO_QTY_EXCEEDS_PR" },
  { label: "Over receipt", value: "OVER_RECEIPT" },
  { label: "PO price above quote", value: "PO_PRICE_ABOVE_QUOTE" },
  { label: "PO price above request estimate", value: "PO_PRICE_ABOVE_REQUEST_EST" },
  { label: "Not lowest bid", value: "NOT_LOWEST_BID" },
  { label: "Single quotation", value: "SINGLE_QUOTATION" },
  { label: "No quotation", value: "NO_QUOTATION" },
  { label: "GRN price mismatch", value: "GRN_PRICE_MISMATCH" },
  { label: "Accepted exceeds QC passed", value: "ACCEPTED_EXCEEDS_QC_PASSED" },
  { label: "QC pending", value: "QC_PENDING" },
  { label: "Receipt on cancelled PO", value: "CANCELLED_PO_RECEIPT" },
  { label: "Self-approved PR", value: "SELF_APPROVED_PR" },
  { label: "Self-approved PO", value: "SELF_APPROVED_PO" },
  { label: "Approved, not ordered (30d)", value: "APPROVED_NOT_ORDERED" },
  { label: "Ordered, not received (30d)", value: "ORDERED_NOT_RECEIVED" },
];

const f = {
  company: { key: "companyId", label: "Company", type: "company" },

  // Sector filters. "Sector" matches ANY stage on PR-item tabs (request from/to,
  // purchase, delivery, GRN) and the GRN sector on the Receiving tab.
  sector: { key: "sectorId", label: "Sector (any stage)", type: "sector" },
  fromSector: { key: "requestFromSectorId", label: "Request From Sector", type: "sector" },
  toSector: { key: "requestToSectorId", label: "Request To Sector", type: "sector" },
  deliverySector: { key: "deliverySectorId", label: "Delivery Sector", type: "sector" },
  grnSector: { key: "grnSectorId", label: "GRN Sector", type: "sector" },

  category: { key: "categoryId", label: "Category", type: "category" },
  subCategory: {
    key: "subCategoryId",
    label: "Sub Category",
    type: "subCategory",
    optionFilters: { categoryId: "categoryId" },
  },
  product: {
    key: "productId",
    label: "Product",
    type: "product",
    multiple: true,
    optionFilters: { categoryId: "categoryId", subCategoryId: "subCategoryId" },
  },
  from: (label = "From Date") => ({ key: "fromDate", label, type: "date", required: true }),
  to: (label = "To Date") => ({ key: "toDate", label, type: "date", required: true }),

  // Document-number searches (ILIKE on the backend)
  prNo: { key: "prNo", label: "PR No", type: "text" },
  requestNo: { key: "requestNo", label: "Request No", type: "text" },
  poNo: { key: "poNo", label: "PO No", type: "text" },
  grnNo: { key: "grnNo", label: "GRN No", type: "text" },
  vendor: { key: "vendor", label: "Vendor", type: "text" },

  prStatus: {
    key: "status",
    label: "PR Status",
    type: "select",
    options: [
      { label: "All", value: "" },
      { label: "Draft", value: "draft" },
      { label: "Pending", value: "pending" },
      { label: "Approved", value: "approved" },
      { label: "Rejected", value: "rejected" },
      { label: "Closed", value: "closed" },
      { label: "Cancelled", value: "cancelled" },
    ],
  },
  grnStatus: {
    key: "status",
    label: "GRN Status",
    type: "select",
    options: [
      { label: "All", value: "" },
      { label: "Draft", value: "draft" },
      { label: "Partial", value: "partial" },
      { label: "Completed", value: "completed" },
      { label: "Cancelled", value: "cancelled" },
    ],
  },
  transferNo: { key: "transferNo", label: "Transfer No", type: "text" },
  requestStatus: {
    key: "status",
    label: "Request Status",
    type: "select",
    options: [
      { label: "All", value: "" },
      { label: "Draft", value: "draft" },
      { label: "Pending", value: "pending" },
      { label: "Approved", value: "approved" },
      { label: "Partially Fulfilled", value: "partially_fulfilled" },
      { label: "Fulfilled", value: "fulfilled" },
      { label: "Rejected", value: "rejected" },
      { label: "Cancelled", value: "cancelled" },
    ],
  },
  fulfilmentRoute: {
    key: "fulfilmentRoute",
    label: "Fulfilled By",
    type: "select",
    options: [
      { label: "All", value: "" },
      { label: "Stock Transfer", value: "Stock Transfer" },
      { label: "Purchase", value: "Purchase" },
      { label: "Transfer + Purchase", value: "Transfer + Purchase" },
      { label: "Direct Issue", value: "Direct Issue" },
      { label: "Not Fulfilled", value: "Not Fulfilled" },
      { label: "Cancelled / Rejected", value: "Cancelled / Rejected" },
    ],
  },
  exceptionOnly: {
    key: "exceptionOnly",
    label: "Show",
    type: "select",
    options: [
      { label: "All lines", value: "" },
      { label: "Only lines with exceptions", value: "1" },
    ],
  },
};

const DATES = ["fromDate", "toDate"];

const sectorFields = [f.sector, f.fromSector, f.toSector, f.deliverySector, f.grnSector];

const traceFields = [
  f.company, ...sectorFields, f.category, f.subCategory, f.product,
  f.from("PR From Date"), f.to("PR To Date"),
  f.prNo, f.requestNo, f.poNo, f.grnNo, f.vendor, f.prStatus, f.exceptionOnly,
];

export const PROCUREMENT_AUDIT_CONFIG = {
  requests: {
    title: "Request Fulfilment",
    description:
      "One row per requested item: was it fulfilled by a stock transfer, by purchase (PR, PO, GRN), by direct issue, or not at all? Includes requests that never became a PR.",
    documentType: "procurement_audit_requests_report",
    required: DATES,
    fields: [
      f.company, f.sector, f.fromSector, f.toSector,
      f.category, f.subCategory, f.product,
      f.from("Request From Date"), f.to("Request To Date"),
      f.requestNo, f.transferNo, f.prNo, f.poNo, f.grnNo, f.vendor,
      f.requestStatus, f.fulfilmentRoute,
    ],
  },
  trace: {
    title: "End-to-End Procurement Trace",
    description:
      "One row per PR item: Request, PR, RFQ, Quotation, PO, GRN and QC, with document numbers, approvers and the sector flow (request from/to, purchase, delivery, GRN).",
    documentType: "procurement_audit_trace_report",
    required: DATES,
    fields: traceFields,
  },
  price: {
    title: "Price & Quantity Variance",
    description:
      "Request estimate, PR estimate, lowest / awarded quote, PO and GRN price, with quantity variance at each step.",
    documentType: "procurement_audit_price_report",
    required: DATES,
    fields: traceFields,
  },
  cycle_time: {
    title: "Procurement Cycle Time",
    description: "Days spent at each stage from request approval to first GRN.",
    documentType: "procurement_audit_cycle_time_report",
    required: DATES,
    fields: traceFields,
  },
  receiving_qc: {
    title: "Receiving & QC Audit",
    description:
      "One row per GRN line: PO price vs GRN price, quantity reconciliation, QC result, failed / returned items and the sector flow.",
    documentType: "procurement_audit_receiving_qc_report",
    required: DATES,
    fields: [
      f.company,
      { ...f.sector, label: "GRN Sector" },
      f.fromSector, f.toSector,
      f.category, f.subCategory, f.product,
      f.from("GRN From Date"), f.to("GRN To Date"),
      f.prNo, f.poNo, f.grnNo, f.vendor, f.grnStatus,
    ],
  },
  exceptions: {
    title: "Audit Exceptions",
    description:
      "Rule-based red flags: approval order, over-receipt, price above quote, single quotation, self-approval and more.",
    documentType: "procurement_audit_exceptions_report",
    required: DATES,
    fields: [
      f.company, ...sectorFields, f.category, f.subCategory, f.product,
      f.from("PR From Date"), f.to("PR To Date"),
      f.prNo, f.requestNo, f.poNo, f.grnNo,
      {
        key: "severity",
        label: "Severity",
        type: "select",
        options: [
          { label: "All", value: "" },
          { label: "High", value: "high" },
          { label: "Medium", value: "medium" },
          { label: "Low", value: "low" },
        ],
      },
      { key: "exceptionCode", label: "Rule", type: "select", searchable: true, options: EXCEPTION_OPTIONS },
    ],
  },
};

// Every audit report previews as a table (column picker + totals footer)
// and prints the same columns via PROCUREMENT_AUDIT_PRINT_COLUMNS.
Object.values(PROCUREMENT_AUDIT_CONFIG).forEach((cfg) => {
  cfg.tablePreview = true;
  cfg.previewColumns = PROCUREMENT_AUDIT_PRINT_COLUMNS[cfg.documentType] || [];
  cfg.summaryRowLabel = "Total";
});
PROCUREMENT_AUDIT_CONFIG.cycle_time.summaryRowLabel = "Average";

export function emptyProcurementAuditFilters(tab) {
  const config = PROCUREMENT_AUDIT_CONFIG[tab];
  if (!config) return {};
  return config.fields.reduce((acc, field) => {
    acc[field.key] = field.multiple ? [] : "";
    return acc;
  }, {});
}
