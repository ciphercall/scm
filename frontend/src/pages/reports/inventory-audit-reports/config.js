import { INVENTORY_COLUMNS } from "./inventoryPrintColumns";
export const INVENTORY_GROUPS = [
  { value: "all", label: "All Inventory", subtitle: "All product types" },
  {
    value: "consumables",
    label: "Consumables",
    subtitle: "Master consumable flag",
  },
  { value: "assets", label: "Assets", subtitle: "Master asset flag" },
  {
    value: "raw",
    label: "Raw Materials",
    subtitle: "Master raw material flag",
  },
];
export const INVENTORY_REPORT_CATEGORIES = [
  ["overview", "Overall Summary"],
  ["movement", "Movement Register"],
  ["usage", "Usage Analysis"],
  ["purchase", "Purchase Analysis"],
  ["stock_level", "Stock Level"],
  ["stock_value", "Stock Value Reports"],
  ["aging", "Idle Stock & Aging"],
  ["expiry", "Expiry Analysis"],
  ["transfer", "Stock Transfer"],
  ["custody", "Custody"],
  ["quarantine", "Quarantine & Held"],
  ["classification", "ABC & FSN"],
  ["exceptions", "Audit Exceptions"],
].map(([value, label]) => ({ value, label }));
const select = (key, label, opts) => ({
  key,
  label,
  type: "select",
  options: [
    { label: "All", value: "" },
    ...opts.map((v) => ({ value: v, label: v.replaceAll("_", " ") })),
  ],
});
const common = [
  { key: "companyId", label: "Company", type: "company" },
  {
    key: "sectorId",
    label: "Sector",
    type: "sector",
    optionFilters: { companyId: "companyId" },
  },
  { key: "categoryId", label: "Category", type: "category" },
  {
    key: "subCategoryId",
    label: "Sub Category",
    type: "subCategory",
    optionFilters: { categoryId: "categoryId" },
  },
  {
    key: "productId",
    label: "Product",
    type: "product",
    optionFilters: { categoryId: "categoryId", subCategoryId: "subCategoryId" },
  },
  { key: "unitId", label: "Base UOM", type: "unit" },
  { key: "fromDate", label: "Movement From", type: "date", required: true },
  { key: "toDate", label: "Movement To", type: "date", required: true },
];
const usageFilter = {
  key: "usageFilter",
  label: "Product Usage",
  type: "select",
  options: [
    { label: "All Products", value: "" },
    { label: "Used (issue / transfer / production)", value: "used" },
    { label: "Unused (in stock, no movement)", value: "unused" },
  ],
};
const activityFilter = {
  key: "activityFilter",
  label: "Stock Activity / Risk",
  type: "select",
  options: [
    { label: "All Products", value: "" },
    { label: "Idle — no recorded movement, in stock", value: "idle_in_period" },
    { label: "Active — recorded movement", value: "active" },
    { label: "180+ Days Inactive", value: "dead_candidate" },
    { label: "Expired Stock", value: "expired" },
    { label: "Expiring within 30 days", value: "expiring" },
    { label: "History Needs Review", value: "review_history" },
    { label: "No Warehouse Stock", value: "no_warehouse_stock" },
  ],
};
const usageTabs = [
  "overview",
  "usage",
  "purchase",
  "stock_level",
  "aging",
  "classification",
];
const ranks = {
  key: "rankBy",
  label: "Ranking by",
  type: "select",
  options: [
    { label: "Value", value: "value" },
    { label: "Document frequency", value: "frequency" },
    { label: "Quantity (same UOM only)", value: "quantity" },
  ],
};
const status = {
  usage: ["never_issued", "fast", "normal", "slow", "non_moving", "no_history"],
  purchase: ["purchased", "not_purchased", "purchase_without_issue"],
  stock_level: [
    "low_stock",
    "overstock",
    "out_of_stock",
    "healthy",
    "policy_incomplete",
    "invalid_policy",
  ],
  aging: ["dead", "slow", "non_moving", "normal", "fast"],
  expiry: ["expired", "expiring", "valid", "missing_expiry"],
  transfer: ["transfer_out", "transfer_in", "transfer_return_in"],
  movement: [
    "issue",
    "issue_reversal",
    "material_return",
    "custody_movement",
    "transfer_out",
    "transfer_in",
    "transfer_return_in",
    "purchase_receipt",
    "vendor_return",
    "vendor_replacement",
    "quarantine_movement",
    "repair_movement",
    "production_in",
    "production_out_candidate",
    "adjustment",
    "qc_failed",
    "loss_candidate",
    "production_issue",
    "production_issue_return",
    "repair_return",
    "opening_balance",
    "issue_used_in",
    "unmapped",
  ],
  classification: ["A", "B", "C", "Unclassified"],
  exceptions: [
    "negative_stock",
    "invalid_pool",
    "available_mismatch",
    "missing_expiry",
    "expired_available",
    "no_ledger_history",
    "ledger_net_gap",
  ],
};
const descriptions = {
  overview:
    "Idle stock, inactivity, expiry risk and blocked investment; supporting movement and usage analytics.",
  movement:
    "Posted ledger register; internal posting legs are not consumption.",
  usage: "Most / least / never issued, with gross and net issues separated.",
  purchase: "Ledger-mapped supplier receipts; paid and FOC not yet split.",
  stock_level:
    "Current usable balance vs product master policy; inbound gap is indicative.",
  stock_value:
    "Historical opening and closing stock quantities and values; Good/Used split and stock-weighted period average unit price. Reconstructed from stock and ledger postings.",
  aging:
    "Current warehouse stock with all-movement inactivity and idle investment; not FIFO age.",
  expiry:
    "Current positive batch / pool stock, expiry windows and missing dates.",
  transfer: "Actual transfer ledger posting legs and sector movement.",
  custody:
    "Current custody pool balances; holder attribution not yet included.",
  quarantine:
    "Current held stock across quarantine, repair, recheck and QC pools.",
  classification:
    "Calculated ABC by period gross issue value and FSN by issue history.",
  exceptions: "Current system stock flags; not a physical stocktaking report.",
};
export const INVENTORY_AUDIT_REPORT_CONFIG = Object.fromEntries(
  INVENTORY_REPORT_CATEGORIES.map(({ value, label }) => [
    value,
    {
      title: label,
      description: descriptions[value],
      documentType: `inventory_audit_${value}_report`,
      required: ["fromDate", "toDate"],
      fields: [
        ...common.map((f) =>
          value === "stock_value" && ["fromDate", "toDate"].includes(f.key)
            ? { ...f, label: f.key === "fromDate" ? "From Date" : "To Date" }
            : f,
        ),
        ...(["overview", "aging"].includes(value) ? [activityFilter] : []),
        ...(usageTabs.includes(value) ? [usageFilter] : []),
        ...(status[value] ? [select("status", "Status", status[value])] : []),
        ...(["usage", "purchase"].includes(value) ? [ranks] : []),
        ...(value === "expiry"
          ? [
              {
                key: "expiryDays",
                label: "Expiry window",
                type: "select",
                options: [30, 60, 90].map((n) => ({
                  label: `Next ${n} days`,
                  value: n,
                })),
              },
            ]
          : []),
      ],
      tablePreview: true,
      previewColumns: INVENTORY_COLUMNS[value],
      summaryRowLabel: "Total",
    },
  ]),
);
export function emptyInventoryFilters(tab) {
  const cfg = INVENTORY_AUDIT_REPORT_CONFIG[tab];
  const f = Object.fromEntries((cfg?.fields || []).map((x) => [x.key, ""]));

  // Every Inventory Audit & Movement report starts with empty dates.
  return {
    ...f,
    fromDate: "",
    toDate: "",
    ...(tab === "expiry" ? { expiryDays: 30 } : {}),
    ...(["usage", "purchase"].includes(tab) ? { rankBy: "value" } : {}),
  };
}
