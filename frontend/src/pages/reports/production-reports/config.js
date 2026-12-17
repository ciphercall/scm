import { PRODUCTION_PRINT_COLUMNS } from "./productionPrintColumns";

// Two reports: Feed (feed raw material + fertilizer) and Other (everything except feed).
// The value is sent to the backend as `productionGroup`.
export const PRODUCTION_GROUPS = [
  { label: "Feed Production", value: "feed", subtitle: "Feed raw material & fertilizer" },
  { label: "Other Production", value: "other", subtitle: "All production except feed" },
];

// Tabs mirror ProductionReportService::TABS (backend) one-to-one.

export const PRODUCTION_REPORT_CATEGORIES = [
  { label: "Production", value: "register" },
  { label: "Work Orders", value: "work_orders" },
  { label: "Raw Material", value: "material_consumption" },
  { label: "Material Batches", value: "material_batches" },
  { label: "Extra Material", value: "extra_material" },
  { label: "Labour Cost", value: "labour_cost" },
  { label: "Cost Analysis", value: "cost_analysis" },
  { label: "Yield & Loss", value: "yield_loss" },
  { label: "Cancel / Reject / Reverse", value: "exceptions" },
];

const f = {
  company: { key: "companyId", label: "Company", type: "company" },
  sector: { key: "sectorId", label: "Production Sector", type: "sector" },
  destSector: {
    key: "destinationSectorId",
    label: "Stored In Sector",
    type: "sector",
  },
  category: { key: "categoryId", label: "Category", type: "category" },
  // Sub-categories are limited to the chosen category (see optionFilters in the form).
  subCategory: {
    key: "subCategoryId",
    label: "Sub Category",
    type: "subCategory",
    optionFilters: { categoryId: "categoryId" },
  },
  // Products are limited to the chosen category / sub-category.
  // multiple: the filter value is an array of product ids (see getReport in ProductionReportForm).
  product: {
    key: "productId",
    label: "Product",
    type: "product",
    multiple: true,
    optionFilters: { categoryId: "categoryId", subCategoryId: "subCategoryId" },
  },
  from: { key: "fromDate", label: "From Date", type: "date", required: true },
  to: { key: "toDate", label: "To Date", type: "date", required: true },
  // Options are loaded from SalesService.getLabourInfoList in ProductionReportForm.
  labour: {
    key: "labourId",
    label: "Labour",
    type: "select",
    searchable: true,
    options: [],
  },
  material: { key: "materialId", label: "Material", type: "product" },
  groupBy: (options) => ({
    key: "groupBy",
    label: "Group By",
    type: "select",
    options: [{ label: "Detailed (no grouping)", value: "" }, ...options],
  }),
  status: (options) => ({
    key: "status",
    label: "Status",
    type: "select",
    options,
  }),
};

const DATES = ["fromDate", "toDate"];

export const PRODUCTION_REPORT_CONFIG = {
  register: {
    title: "Production",
    description: "One row per production output with cost, QC and status.",
    documentType: "production_register_report",
    required: DATES,
    fields: [
      f.company, f.sector, f.destSector, f.category, f.subCategory, f.product, f.from, f.to,
      f.status([
        { label: "Posted (default)", value: "posted" },
        { label: "Draft", value: "draft" },
        { label: "Cancelled", value: "cancelled" },
        { label: "Reversed", value: "reversed" },
        { label: "All", value: "all" },
      ]),
    ],
  },
  work_orders: {
    title: "Work Order Summary",
    description: "Planned vs produced quantity, delay and actual cost.",
    documentType: "production_work_orders_report",
    required: DATES,
    fields: [
      f.company, f.sector, f.category, f.subCategory, f.product, f.from, f.to,
      f.status([
        { label: "All", value: "" },
        { label: "Draft", value: "draft" },
        { label: "In Progress", value: "in_progress" },
        { label: "Completed", value: "completed" },
        { label: "Cancelled", value: "cancelled" },
      ]),
    ],
  },
  material_consumption: {
    title: "Raw Material Consumption",
    description: "Required vs issued vs consumed per work order item, with BOM variance.",
    documentType: "production_material_consumption_report",
    required: DATES,
    fields: [
      f.company, f.sector, f.category, f.subCategory, f.product, f.material, f.from, f.to,
      f.groupBy([
        { label: "Material", value: "material" },
        { label: "Finished Product", value: "product" },
        { label: "Work Order", value: "work_order" },
        { label: "Sector", value: "sector" },
        { label: "Month", value: "month" },
      ]),
    ],
  },
  material_batches: {
    title: "Material Batch (FIFO) Consumption",
    description: "Stock batch layers consumed by each output.",
    documentType: "production_material_batches_report",
    required: DATES,
    fields: [f.company, f.sector, f.category, f.subCategory, f.product, f.material, f.from, f.to],
  },
  extra_material: {
    title: "Extra Material (Beyond Work Order)",
    description: "Items added after work order creation: who, when, why, cost.",
    documentType: "production_extra_material_report",
    required: DATES,
    fields: [
      f.company, f.sector, f.category, f.subCategory, f.product, f.material, f.from, f.to,
      f.groupBy([
        { label: "Work Order", value: "work_order" },
        { label: "Material", value: "material" },
        { label: "Added By", value: "user" },
      ]),
    ],
  },
  labour_cost: {
    title: "Labour Cost Report",
    description: "Labour bill per output, with per-unit labour cost.",
    documentType: "production_labour_cost_report",
    required: DATES,
    fields: [
      f.company, f.sector, f.category, f.subCategory, f.product, f.labour, f.from, f.to,
      f.groupBy([
        { label: "Labour", value: "labour" },
        { label: "Product", value: "product" },
        { label: "Month", value: "month" },
      ]),
    ],
  },
  cost_analysis: {
    title: "Production Cost Analysis",
    description: "Standard vs actual material, labour and overhead, with variance.",
    documentType: "production_cost_analysis_report",
    required: DATES,
    fields: [
      f.company, f.sector, f.category, f.subCategory, f.product, f.from, f.to,
      f.groupBy([
        { label: "Product", value: "product" },
        { label: "Sector", value: "sector" },
        { label: "Month", value: "month" },
      ]),
    ],
  },
  yield_loss: {
    title: "Yield, Wastage & By-products",
    description: "Good / reject / rework, wastage, by-product and scrap per work order.",
    documentType: "production_yield_loss_report",
    required: DATES,
    fields: [f.company, f.sector, f.category, f.subCategory, f.product, f.from, f.to],
  },
  exceptions: {
    title: "Cancelled / Rejected / Reversed",
    description: "Cancelled and reversed outputs, cancelled work orders, rejected quantity.",
    documentType: "production_exceptions_report",
    required: DATES,
    fields: [
      f.company, f.sector, f.category, f.subCategory, f.product, f.from, f.to,
      {
        key: "exceptionType",
        label: "Exception Type",
        type: "select",
        options: [
          { label: "All", value: "all" },
          { label: "Cancelled Output", value: "cancelled_output" },
          { label: "Reversed Output", value: "reversed_output" },
          { label: "Cancelled Work Order", value: "cancelled_work_order" },
          { label: "Rejected Quantity", value: "rejected_quantity" },
        ],
      },
    ],
  },
};

// Every production report previews as a table (with a column picker and a
// totals footer) and prints the same columns via PRODUCTION_PRINT_COLUMNS.
Object.values(PRODUCTION_REPORT_CONFIG).forEach((cfg) => {
  cfg.tablePreview = true;
  cfg.previewColumns = PRODUCTION_PRINT_COLUMNS[cfg.documentType] || [];
  cfg.summaryRowLabel = "Total";
});

export function emptyProductionFilters(tab) {
  const config = PRODUCTION_REPORT_CONFIG[tab];
  if (!config) return {};
  return config.fields.reduce((acc, field) => {
    acc[field.key] = field.multiple ? [] : "";
    return acc;
  }, {});
}