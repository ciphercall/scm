import { PURCHASE_ORDER_PRINT_COLUMNS } from "./purchaseOrderPrintColumns";

// Tabs mirror PurchaseOrderReportService::TABS (backend) one-to-one.
export const PURCHASE_ORDER_CATEGORIES = [
  { label: "PO Details (1st to Last)", value: "po_detail" },
  { label: "PO Summary", value: "po_summary" },
  { label: "Delivery Schedule", value: "po_delivery" },
  { label: "Invoice & 3-Way Match", value: "po_invoice" },
  { label: "PO Exceptions", value: "po_exceptions" },
  // Purchase analysis
  // One tab; the form picks Product / Vendor / Sector / Company wise (see PURCHASE_ANALYSIS_GROUPS).
  { label: "Purchase Analysis", value: "purchase_analysis" },
  { label: "Vendor Price Comparison", value: "purchase_vendor_product" },
  { label: "Product Purchase History", value: "purchase_history" },
];

// "Purchase Analysis" tab: group type -> real report tab (backend + config + print).
export const PURCHASE_ANALYSIS_GROUPS = [
  { value: "product", label: "Product Wise", tab: "purchase_by_product" },
  { value: "vendor", label: "Vendor Wise", tab: "purchase_by_vendor" },
  { value: "sector", label: "Sector Wise", tab: "purchase_by_sector" },
  { value: "company", label: "Company Wise", tab: "purchase_by_company" },
];

const EXCEPTION_OPTIONS = [
  { label: "All", value: "" },
  { label: "PO without requisition", value: "PO_WITHOUT_REQUISITION" },
  { label: "PO without quotation", value: "PO_WITHOUT_QUOTATION" },
  { label: "PO price above quote", value: "PO_PRICE_ABOVE_QUOTE" },
  { label: "PO price above PR estimate", value: "PO_PRICE_ABOVE_PR_ESTIMATE" },
  { label: "PO before PR approval", value: "PO_BEFORE_PR_APPROVAL" },
  { label: "GRN before PO approval", value: "GRN_BEFORE_PO_APPROVAL" },
  { label: "GRN without PO approval", value: "GRN_WITHOUT_PO_APPROVAL" },
  { label: "Self-approved PO", value: "SELF_APPROVED_PO" },
  { label: "Over receipt", value: "OVER_RECEIPT" },
  { label: "Overdue delivery", value: "OVERDUE_DELIVERY" },
  { label: "Late delivery", value: "LATE_DELIVERY" },
  { label: "Rejected goods", value: "REJECTED_GOODS" },
  { label: "QC pending", value: "QC_PENDING" },
  { label: "Invoiced more than received", value: "INVOICED_MORE_THAN_RECEIVED" },
  { label: "Receipt on cancelled PO", value: "CANCELLED_PO_RECEIPT" },
  { label: "GRN price mismatch", value: "GRN_PRICE_MISMATCH" },
];

const f = {
  company: { key: "companyId", label: "Company", type: "company" },
  sector: (label = "Sector (any stage)") => ({ key: "sectorId", label, type: "sector" }),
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
  from: (label) => ({ key: "fromDate", label, type: "date", required: true }),
  to: (label) => ({ key: "toDate", label, type: "date", required: true }),

  // Document-number searches (ILIKE on the backend)
  poNo: { key: "poNo", label: "PO No", type: "text", dynamicOptions: "poNo" },
  prNo: { key: "prNo", label: "PR No", type: "text", dynamicOptions: "prNo" },
  requestNo: { key: "requestNo", label: "Request No", type: "text", dynamicOptions: "requestNo" },
  grnNo: { key: "grnNo", label: "GRN No", type: "text", dynamicOptions: "grnNo" },
  invoiceNo: { key: "invoiceNo", label: "Invoice No", type: "text", dynamicOptions: "invoiceNo" },
  vendor: { key: "vendor", label: "Vendor", type: "text", dynamicOptions: "vendor" },
  concern: { key: "concern", label: "PO Concern Person", type: "text", dynamicOptions: "concern" },
  poStage: {
    key: "poStage",
    label: "Current Stage",
    type: "select",
    options: [
      { label: "All", value: "" },
      { label: "PO approval", value: "PO approval" },
      { label: "GRN / receiving", value: "GRN / receiving" },
      { label: "QC", value: "QC" },
      { label: "In stock (invoice not started)", value: "In stock" },
      { label: "Supplier invoice (in progress)", value: "Supplier invoice" },
      { label: "All done", value: "All done" },
      { label: "Draft", value: "Draft" },
      { label: "Cancelled", value: "Cancelled" },
      { label: "Rejected", value: "Rejected" },
    ],
  },

  poStatus: {
    key: "status",
    label: "PO Status",
    type: "select",
    options: [
      { label: "All", value: "" },
      { label: "Draft", value: "draft" },
      { label: "Pending", value: "pending" },
      { label: "Approved", value: "approved" },
      { label: "Sent", value: "sent" },
      { label: "Partially Received", value: "partially_received" },
      { label: "Fully Received", value: "fully_received" },
      { label: "Closed", value: "closed" },
      { label: "Rejected", value: "rejected" },
      { label: "Cancelled", value: "cancelled" },
    ],
  },
  matchStatus: { key: "status", label: "Match Status (exact)", type: "text" },
  purchaseType: {
    key: "purchaseType",
    label: "Purchase Type",
    type: "select",
    options: [
      { label: "All", value: "" },
      { label: "Local", value: "local" },
      { label: "Import", value: "import" },
    ],
  },
  deliveryState: {
    key: "deliveryState",
    label: "Delivery State",
    type: "select",
    options: [
      { label: "All", value: "" },
      { label: "Delivered on time", value: "Delivered on time" },
      { label: "Delivered late", value: "Delivered late" },
      { label: "Partially delivered", value: "Partially delivered" },
      { label: "Partial - overdue", value: "Partial - overdue" },
      { label: "Overdue", value: "Overdue" },
      { label: "Awaiting delivery", value: "Awaiting delivery" },
      { label: "Cancelled", value: "Cancelled" },
    ],
  },
  scheduleState: {
    key: "deliveryState",
    label: "Delivery State",
    type: "select",
    options: [
      { label: "All", value: "" },
      { label: "Received on time", value: "Received on time" },
      { label: "Received late", value: "Received late" },
      { label: "Partly received", value: "Partly received" },
      { label: "Partial - overdue", value: "Partial - overdue" },
      { label: "Overdue", value: "Overdue" },
      { label: "Scheduled", value: "Scheduled" },
      { label: "Cancelled", value: "Cancelled" },
    ],
  },
};

const rankBy = (withQty) => ({
  key: "rankBy",
  label: "Rank by",
  type: "select",
  options: [
    { label: "Total amount", value: "" },
    ...(withQty ? [{ label: "Total quantity", value: "qty" }] : []),
    { label: "Number of POs", value: "orders" },
  ],
});

const DATES = ["fromDate", "toDate"];

// Purchase analysis filters: draft / cancelled / rejected POs are never counted (backend view).
const analysisFields = (extra = []) => [
  f.company,
  f.sector("PO Sector"),
  f.category,
  f.subCategory,
  f.product,
  f.vendor,
  f.concern,
  f.poNo,
  f.poStatus,
  f.purchaseType,
  ...extra,
  f.from("PO From Date"),
  f.to("PO To Date"),
];
const detailFields = [
  f.company,
  f.sector(),
  f.category,
  f.subCategory,
  f.product,
  f.poNo,
  f.prNo,
  f.requestNo,
  f.grnNo,
  f.invoiceNo,
  f.vendor,
  f.poStatus,
  f.purchaseType,
  f.deliveryState,
  f.from("PO From Date"),
  f.to("PO To Date"),
];

export const PURCHASE_ORDER_CONFIG = {
  po_detail: {
    title: "Purchase Order Details (1st to Last)",
    description:
      "One row per PO item, following it end to end: request, PR, RFQ, quotation, PO approval, delivery schedule, GRN, QC, invoice and payment.",
    documentType: "purchase_report_po_detail",
    required: DATES,
    fields: detailFields,
  },
  po_summary: {
    title: "Purchase Order Summary",
    description:
      "One row per PO: items, amounts, approvals, current stage (PO approval, GRN, QC, stock, supplier invoice, all done), delivery state, GRN / QC, invoice and payment progress, and cycle time.",
    documentType: "purchase_report_po_summary",
    required: DATES,
    fields: [
      f.company, f.sector(), f.category, f.subCategory, f.product,
      f.poNo, f.prNo, f.requestNo, f.grnNo, f.invoiceNo, f.vendor,
      f.concern, f.poStatus, f.poStage, f.purchaseType, f.deliveryState,
      f.from("PO From Date"), f.to("PO To Date"),
    ],
  },
  po_delivery: {
    title: "PO Delivery Schedule",
    description:
      "One row per delivery schedule: scheduled vs delivered quantity, what the GRNs booked at the scheduled sector, dispatch details and delay.",
    documentType: "purchase_report_po_delivery",
    required: DATES,
    fields: [
      f.company, f.sector("Sector (delivery or PO sector)"), f.category, f.subCategory, f.product,
      f.poNo, f.grnNo, f.vendor, f.poStatus, f.scheduleState,
      f.from("Scheduled From Date"), f.to("Scheduled To Date"),
    ],
  },
  po_invoice: {
    title: "Invoice & 3-Way Match",
    description:
      "One row per three-way match: invoice, PO and GRN, match result, variances, who matched it and the PO's invoiced / paid progress.",
    documentType: "purchase_report_po_invoice",
    required: DATES,
    fields: [
      f.company, f.sector("PO Sector"),
      f.poNo, f.grnNo, f.invoiceNo, f.vendor, f.matchStatus,
      f.from("Matched From Date"), f.to("Matched To Date"),
    ],
  },
  po_exceptions: {
    title: "PO Exceptions",
    description:
      "Rule-based red flags on PO items: direct purchases, price above quote, approval order, overdue or late delivery, rejected goods, over-invoicing and more.",
    documentType: "purchase_report_po_exceptions",
    required: DATES,
    fields: [
      f.company, f.sector(), f.category, f.subCategory, f.product,
      f.poNo, f.prNo, f.requestNo, f.grnNo, f.vendor, f.poStatus,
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
      f.from("PO From Date"), f.to("PO To Date"),
    ],
  },
  purchase_by_product: {
    title: "Product Wise Purchase",
    description:
      "Which items are purchased most: quantity, amount, number of POs, average / lowest / highest / last price, cheapest vendor and most frequent vendor.",
    documentType: "purchase_report_by_product",
    required: DATES,
    fields: analysisFields([rankBy(true)]),
  },
  purchase_vendor_product: {
    title: "Vendor Price Comparison (Product x Vendor)",
    description:
      "For each product, every vendor it was bought from: quantity, average / lowest / last price, price rank (1 = cheapest), quantity rank (1 = most bought) and the gap to the cheapest vendor.",
    documentType: "purchase_report_vendor_product",
    required: DATES,
    fields: analysisFields(),
  },
  purchase_history: {
    title: "Product Purchase History",
    description:
      "Every purchase of a product in date order with vendor, quantity, price, the previous price and the price change. Pick a product to follow its price over time.",
    documentType: "purchase_report_history",
    required: DATES,
    fields: analysisFields(),
  },
  purchase_by_vendor: {
    title: "Vendor Wise Purchase",
    description: "Spend per vendor: POs, items, distinct products, total and average PO value, share of spend, first and last purchase.",
    documentType: "purchase_report_by_vendor",
    required: DATES,
    fields: analysisFields([rankBy(false)]),
  },
  purchase_by_sector: {
    title: "Sector Wise Purchase",
    description: "Spend per PO sector: POs, items, products, vendors, total and average PO value and share of spend.",
    documentType: "purchase_report_by_sector",
    required: DATES,
    fields: analysisFields([rankBy(false)]),
  },
  purchase_by_company: {
    title: "Company Wise Purchase",
    description: "Spend per company: POs, items, products, vendors, total and average PO value and share of spend.",
    documentType: "purchase_report_by_company",
    required: DATES,
    fields: analysisFields([rankBy(false)]),
  },
};

// Every PO report previews as a table (column picker + totals footer)
// and prints the same columns via PURCHASE_ORDER_PRINT_COLUMNS.
Object.values(PURCHASE_ORDER_CONFIG).forEach((cfg) => {
  cfg.tablePreview = true;
  cfg.previewColumns = PURCHASE_ORDER_PRINT_COLUMNS[cfg.documentType] || [];
  cfg.summaryRowLabel = "Total";
});

export function emptyPurchaseOrderFilters(tab) {
  const config = PURCHASE_ORDER_CONFIG[tab];
  if (!config) return {};
  return config.fields.reduce((acc, field) => {
    acc[field.key] = field.multiple ? [] : "";
    return acc;
  }, {});
}
