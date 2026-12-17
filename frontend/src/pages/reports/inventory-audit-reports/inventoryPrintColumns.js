const fmt = (v) =>
  v === null || v === undefined || v === ""
    ? "—"
    : Number(v).toLocaleString("en-IN", { maximumFractionDigits: 4 });
const txt = (v) =>
  v === null || v === undefined || v === ""
    ? "—"
    : String(v).replaceAll("_", " ");
const sum = (rows, k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
const text = (key, label, width = 1) => ({
  label,
  width,
  value: (r) => txt(r[key]),
});
const badge = (key, label, width = 1) => ({
  ...text(key, label, width),
  badgeKey: key,
});
const usageRank = {
  label: "Usage rank (BDT)",
  width: 0.9,
  align: "flex-end",
  badgeKey: "usageRank",
  value: (r) =>
    r.usageRank != null
      ? `#${r.usageRank}`
      : Number(r.issueQty) > 0
        ? "Unranked"
        : "No issue",
};
const money = (key, label, width = 1) => ({
  label,
  width,
  align: "flex-end",
  price: true,
  value: (r) => fmt(r[key]),
  total: (rows) => Math.round(sum(rows, key) * 100) / 100,
});

export const groupUnitTotals = (rows, keys) => {
  const groups = new Map();
  rows.forEach((r) => {
    const u = r.uomName || `UOM #${r.unitId ?? "unknown"}`;
    const g = groups.get(u) || {};
    keys.forEach(([_, k]) => {
      g[k] = (g[k] || 0) + Number(r[k] || 0);
    });
    groups.set(u, g);
  });
  return [...groups].sort(([a], [b]) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
};
const quantities = (label, keys, width = 1.4) => ({
  label,
  width,
  quantityKeys: keys,
  value: (r) =>
    keys
      .map(([l, k]) => `${l}: ${fmt(r[k])}${r.uomName ? " " + r.uomName : ""}`)
      .join("\n"),
});
// Stock Value Reports only: show a compact numeric sum, explicitly flagging
// mixed units. This is an arithmetic total, not a converted physical quantity.
export const STOCK_VALUE_MIXED_UOM_NOTE =
  "* Quantity totals contain mixed units of measure (UOM). They are arithmetic sums only, not a single physical quantity.";

const stockValueUnitKey = (r) =>
  r.unitId != null && r.unitId !== ""
    ? `id:${r.unitId}`
    : `name:${String(r.uomName || "unknown")
        .trim()
        .toLowerCase()}`;

export const hasStockValueMixedUom = (rows = []) =>
  new Set(rows.map(stockValueUnitKey)).size > 1;

const stockValueQty = (key, label) => ({
  label,
  width: 0.9,
  align: "flex-end",
  stockValueQuantity: true,
  value: (r) => fmt(r[key]),
  total: (rows) => {
    const total = fmt(sum(rows, key));
    if (!rows.length) return total;
    if (hasStockValueMixedUom(rows)) return `${total}*`;
    const unit = rows[0].uomName || `UOM #${rows[0].unitId ?? "unknown"}`;
    return `${total} ${unit}`;
  },
});
const stockValueRate = (key, label) => ({
  label,
  width: 1,
  align: "flex-end",
  price: true,
  value: (r) => fmt(r[key]),
});
const product = {
  label: "Product / UOM",
  width: 2,
  value: (r) =>
    [r.productName, r.productCode, r.uomName || `UOM #${r.unitId ?? "unknown"}`]
      .filter(Boolean)
      .join("\n"),
};
const ref = {
  label: "Reference / Date",
  width: 1.5,
  value: (r) => `${txt(r.referenceNo)}\n${txt(r.transactionDate)}`,
};
const batch = {
  label: "Batch / Lot",
  width: 1.1,
  value: (r) => `${txt(r.batchNo)}\n${txt(r.lotNo)}`,
};
const location = {
  label: "Company / Sector",
  width: 1.2,
  value: (r) =>
    `${txt(r.companyName || r.companyId)}\n${txt(r.sectorName || r.sectorId)}`,
};
const available = quantities("Stock", [
  ["Available", "availableQty"],
  ["Usable", "usableQty"],
  ["Custody", "custodyQty"],
]);
const usage = quantities(
  "Issue / Return",
  [
    ["Issue", "issueQty"],
    ["Return", "returnQty"],
    ["Reversal", "reversalQty"],
    ["Net", "netIssueQty"],
  ],
  1.7,
);
const purchase = quantities("Receipts", [
  ["Receipt", "purchaseQty"],
  ["Vendor return", "vendorReturnQty"],
]);
const stockDetail = [
  product,
  location,
  batch,
  badge("stockPool", "Pool"),
  badge("stockCondition", "Condition"),
  quantities("Quantity", [
    ["Qty", "quantity"],
    ["Available", "availableQty"],
    ["Reserved", "reservedQty"],
  ]),
  money("totalValue", "Recorded value (BDT)"),
  money("bookValue", "Book value (BDT)"),
];
const movement = [
  ref,
  product,
  location,
  batch,
  {
    ...badge("movementClass", "Movement class", 1.4),
    value: (r) =>
      ({
        production_issue_return: "Production Issue Return",
        repair_return: "Repair Return",
        opening_balance: "Opening Balance",
        production_out_candidate:
          "Production Out Candidate\nNote: Cancel Material Return",
      })[r.movementClass] ?? txt(r.movementClass),
  },
  text("transactionType", "Transaction", 1.3),
  quantities("Posting qty", [
    ["In", "inQty"],
    ["Out", "outQty"],
  ]),
  money("inValue", "In value (BDT)"),
  money("outValue", "Out value (BDT)"),
];
const reportColumns = {
  stock_value: [
    product,
    stockValueQty("openingQty", "Opening Qty"),
    money("openingValue", "Opening Value (BDT)"),
    stockValueQty("closingQty", "Closing Qty"),
    money("closingValue", "Closing Value (BDT)"),
    stockValueQty("goodQty", "Opening Good Qty"),
    money("goodValue", "Opening Good Value (BDT)"),
    stockValueQty("usedQty", "Opening Used Qty"),
    money("usedValue", "Opening Used Value (BDT)"),
    stockValueRate("averageUnitPrice", "Period Avg Unit Price (BDT)"),
    stockValueRate("closingUnitPrice", "Closing Unit Price (BDT)"),
  ],
  overview: [
    product,
    badge("activityStatus", "Stock activity", 1.3),
    text("lastActivityDate", "Last activity"),
    text("inactiveDays", "Inactive days"),
    money("idleStockValue", "Idle value (BDT)"),
    money("expiredValue", "Expired value (BDT)"),
    money("expiringValue", "Expiring 30d (BDT)"),
    badge("usageType", "Usage"),
    usageRank,
    badge("calculatedAbc", "Calculated ABC"),
    purchase,
    usage,
    available,
    money("inventoryValue", "Recorded value (BDT)"),
    money("purchaseValue", "Receipt value (BDT)"),
    money("netIssueValue", "Net issue value (BDT)"),
    badge("movementStatus", "Movement"),
    badge("stockStatus", "Stock status"),
  ],
  movement,
  transfer: movement,
  usage: [
    product,
    usageRank,
    badge("calculatedAbc", "Calculated ABC"),
    usage,
    money("issueValue", "Gross issue (BDT)"),
    money("returnValue", "Return (BDT)"),
    money("reversalValue", "Reversal (BDT)"),
    money("netIssueValue", "Net issue (BDT)"),
    text("issueFrequency", "Issue docs"),
    text("lastIssueDate", "Last issue"),
    text("idleDays", "Idle days"),
    available,
    badge("usageType", "Usage"),
    badge("movementStatus", "FSN"),
    text("usedMovementCount", "Use movements"),
    badge("displayClass", "Movement class", 1.4),
    text("lastUsedDate", "Last used"),
  ],
  purchase: [
    product,
    purchase,
    money("purchaseValue", "Receipt value (BDT)"),
    money("vendorReturnValue", "Vendor return (BDT)"),
    { ...text("averageReceiptCost", "Avg receipt cost"), price: true },
    text("purchaseFrequency", "Receipt docs"),
    text("lastPurchaseDate", "Last receipt"),
    usage,
    text("purchaseUsageRatio", "Receipt / net issue"),
    available,
  ],
  stock_level: [
    product,
    available,
    quantities("Recorded inbound", [
      ["Transit", "recordedTransitQty"],
      ["On order", "recordedOnOrderQty"],
    ]),
    text("effectiveReorderQty", "Reorder"),
    text("effectiveMaxQty", "Maximum"),
    text("averageDailyIssue", "Daily net issue"),
    text("coverageDays", "Coverage days"),
    text("excessQty", "Excess qty"),
    text("purchaseGapQty", "Indicative gap"),
    money("availableValue", "Good pool value (BDT)"),
    badge("stockStatus", "Status"),
  ],
  aging: [
    product,
    badge("activityStatus", "Stock activity", 1.3),
    text("lastActivityDate", "Last activity"),
    text("inactiveDays", "Inactive days"),
    money("idleStockValue", "Idle value (BDT)"),
    available,
    text("lastIssueDate", "Last issue"),
    text("oldestAvailableDate", "Oldest acquisition"),
    text("idleDays", "Issue inactivity days"),
    money("availableValue", "Good pool value (BDT)"),
    money("deadStockValue", "Idle candidate (BDT)"),
    badge("movementStatus", "Movement"),
  ],
  expiry: [
    ...stockDetail,
    text("manufactureDate", "Manufactured"),
    text("expiryDate", "Expiry"),
    text("daysToExpiry", "Days left"),
    badge("expiryStatus", "Expiry status"),
  ],
  custody: [
    ...stockDetail,
    text("acquiredAt", "Acquired"),
    text("lastMovementAt", "Last movement"),
  ],
  quarantine: [
    ...stockDetail,
    text("lastMovementAt", "Last movement"),
    text("expiryDate", "Expiry"),
  ],
  classification: [
    product,
    usageRank,
    usage,
    money("issueValue", "Gross issue (BDT)"),
    money("inventoryValue", "Recorded value (BDT)"),
    badge("abcClass", "Master ABC"),
    badge("calculatedAbc", "Calculated ABC"),
    badge("movementStatus", "FSN"),
    text("idleDays", "Idle days"),
  ],
  exceptions: [
    ...stockDetail,
    text("expiryDate", "Expiry"),
    text("ledgerNetQty", "Ledger net qty"),
    text("ledgerDifference", "Net gap"),
    badge("exceptionType", "Primary flag", 1.5),
  ],
};

const serialColumn = {
  label: "SL",
  width: 0.45,
  align: "flex-end",
  value: (_row, index) => (Number.isInteger(index) ? index + 1 : "—"),
};
export const INVENTORY_COLUMNS = Object.fromEntries(
  Object.entries(reportColumns).map(([tab, columns]) => [
    tab,
    [serialColumn, ...columns],
  ]),
);
