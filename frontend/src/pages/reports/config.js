export const INVENTORY_REPORT_CATEGORIES = [
  { label: "Stock Accuracy", value: "stock_accuracy" },
  { label: "Stock Aging", value: "stock_aging" },
  { label: "ABC Analysis", value: "abc_analysis" },
  { label: "Vendor Performance", value: "vendor_performance" },
  { label: "Transfers", value: "transfers" },
  { label: "Turnover", value: "turnover" },
  { label: "Expiry & Reorder", value: "expiry_reorder" },
  { label: "Issue & Return", value: "issue_return" },
  { label: "Valuation", value: "valuation" },
  { label: "Recheck", value: "quarantine" },
];

const company = { key: "companyId", label: "Company", type: "company" };
const sector = { key: "sectorId", label: "Sector", type: "sector" };
const product = { key: "productId", label: "Product", type: "product" };
const category = { key: "categoryId", label: "Category", type: "category" };
const unit = { key: "unitId", label: "Unit", type: "unit" };
const fromDate = { key: "fromDate", label: "From Date", type: "date" };
const toDate = { key: "toDate", label: "To Date", type: "date" };

export const INVENTORY_REPORT_CONFIG = {
  stock_accuracy: {
    title: "Stock Accuracy Report",
    description: "Cycle-count system vs counted quantities and variance.",
    documentType: "inventory_stock_accuracy_report",
    // required: ["companyId"],
    fields: [
      company,
      sector,
      product,
      category,
      unit,
      { key: "asOfDate", label: "Date", type: "date" },
      { key: "cycleCountId", label: "Cycle Count Plan Id", type: "text" },
      {
        key: "varianceStatus",
        label: "Variance Status",
        type: "select",
        options: [
          { value: "counted", label: "Counted" },
          { value: "recount_required", label: "Recount Required" },
          { value: "variance_approved", label: "Variance Approved" },
        ],
      },
    ],
  },
  stock_aging: {
    title: "Stock Aging Report",
    documentType: "inventory_stock_aging_report",
    // required: ["companyId"],
    fields: [company, sector, category, product, fromDate, toDate],
  },
  abc_analysis: {
    title: "ABC Analysis Report",
    documentType: "inventory_abc_analysis_report",
    // required: ["companyId"],
    fields: [company, sector, category, product],
  },
  vendor_performance: {
    title: "Vendor Performance Report",
    documentType: "inventory_vendor_performance_report",
    // required: ["companyId"],
    fields: [
      { key: "vendorId", label: "Vendor", type: "vendor" },
      company,
      sector,
      product,
      fromDate,
      toDate,
    ],
  },
  transfers: {
    title: "Stock Transfer Report", 
    documentType: "inventory_transfers_report", 
    fields: [
      company, 
      category, 
      product, 
      unit, 
      { key: "fromSectorId", label: "From Sector", type: "sector" }, 
      { key: "toSectorId", label: "To Sector", type: "sector" }, 
      {
        key: "transferStatus",
        label: "Transfer Status",
        type: "select",
        options: [
          { value: "draft", label: "Draft" }, 
          { value: "in_transit", label: "In Transit" }, 
          { value: "completed", label: "Completed" }, 
          { value: "received", label: "Received" }, 
        ],
      },
      fromDate, 
      toDate,   
    ],
  },

  turnover: {
    title: "Inventory Turnover Report",
    documentType: "inventory_turnover_report",
    // required: ["companyId"],
    fields: [company, sector, category, product],
  },
  expiry_reorder: {
    title: "Expiry & Reorder Report",
    documentType: "inventory_expiry_reorder_report",
    // required: ["companyId"],
    fields: [company, sector, category, product],
  },
  issue_return: {
    title: "Stock Issue & Return Report",
    documentType: "inventory_issue_return_report",
    // required: ["companyId"],
    fields: [
      company,
      sector,
      { key: "departmentId", label: "Department", type: "department" },
      fromDate,
      toDate,
    ],
  },
  valuation: {
    title: "Stock Valuation Report",
    documentType: "inventory_valuation_report",
    // required: ["companyId"],
    fields: [company, sector, category, product, fromDate, toDate],
  },
  quarantine: {
    title: "Recheck Stock Report",
    documentType: "inventory_quarantine_report",
    // required: ["companyId"],
    fields: [company, sector, category, product, fromDate, toDate],
  },
};

export function emptyInventoryFilters(tab) {
  const config = INVENTORY_REPORT_CONFIG[tab];
  if (!config) return {};
  return config.fields.reduce((acc, f) => {
    acc[f.key] = "";
    return acc;
  }, {});
}
