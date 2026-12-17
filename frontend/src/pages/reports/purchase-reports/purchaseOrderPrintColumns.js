// Preview + print columns for every Purchase Order report, keyed by documentType.

const num = (v, d = 2) =>
  v === null || v === undefined || v === ""
    ? ""
    : Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const date = (v) => (v ? String(v).slice(0, 10) : "");
const txt = (v) => (v === null || v === undefined ? "" : String(v));
const sumOf = (key) => (rows = []) => rows.reduce((t, r) => t + Number(r?.[key] || 0), 0);

// width = relative flex weight (preview min-width = width x 70px, print = share of the page), so keep it ~0.4 - 2.
// Same column shape as the other *PrintColumns files: { label, width, value, align, total }.
const W = 9; // the widths below were drafted on a 4-22 scale
const col = (key, label, width, value, extra = {}) => ({ label, width: Math.round((width / W) * 100) / 100, value, ...extra });
const text = (key, label, width) => col(key, label, width, (r) => txt(r[key]));
const dateCol = (key, label, width = 9) => col(key, label, width, (r) => date(r[key]));
const money = (key, label, width = 10, sum = false) =>
  col(key, label, width, (r) => num(r[key]), { align: "flex-end", ...(sum ? { total: sumOf(key) } : {}) });
const qty = (key, label, width = 8, sum = false) =>
  col(key, label, width, (r) => num(r[key], 2), { align: "flex-end", ...(sum ? { total: sumOf(key) } : {}) });
const int = (key, label, width = 6, sum = false) =>
  col(key, label, width, (r) => num(r[key], 0), { align: "flex-end", ...(sum ? { total: sumOf(key) } : {}) });
const pct = (key, label, width = 7) =>
  col(key, label, width, (r) => (r[key] == null ? "" : `${num(r[key])}%`), { align: "flex-end" });
const sl = () => col("slNo", "SL", 3, (r) => txt(r.slNo));

export const PURCHASE_ORDER_PRINT_COLUMNS = {
  // ---- PO tracking / audit ----
  purchase_report_po_detail: [
    sl(), text("poNo", "PO No", 11), dateCol("poDate", "PO Date"), text("vendorName", "Vendor", 14),
    text("productName", "Product", 16), qty("poQty", "PO Qty", 8, true), money("poUnitPrice", "Unit Price", 9),
    money("poItemAmount", "Amount", 10, true), qty("grnReceivedQty", "Received", 8, true),
    qty("pendingDeliveryQty", "Pending", 8, true), text("deliveryState", "Delivery", 11),
    text("prNo", "PR No", 10), text("grnNos", "GRN No", 11), text("invoiceNos", "Invoice No", 11),
    text("poStatus", "Status", 9),
  ],
  purchase_report_po_summary: [
    sl(), text("poNo", "PO No", 11), dateCol("poDate", "PO Date"), text("vendorName", "Vendor", 15),
    text("sectorName", "Sector", 11), text("concernPerson", "PO Concern", 11), int("itemCount", "Items", 5, true), text("itemsPreview", "Items Preview", 18),
    money("poGrandTotal", "PO Total", 11, true), pct("receivedPercentage", "Received"),
    pct("invoicedPercentage", "Invoiced"), pct("paidPercentage", "Paid"), text("poStage", "Current Stage", 11), text("deliveryState", "Delivery", 11),
    int("deliveryDelayDays", "Delay (d)", 6), text("poStatus", "Status", 9),
  ],
  purchase_report_po_delivery: [
    sl(), text("poNo", "PO No", 11), text("scheduleNo", "Sch #", 5), dateCol("scheduledDate", "Scheduled"),
    text("sectorName", "Deliver To", 11), text("productName", "Product", 16), text("vendorName", "Vendor", 14),
    qty("scheduledQty", "Scheduled", 8, true), qty("deliveredQty", "Delivered", 8, true),
    qty("receivedAtSectorQty", "GRN Qty", 8, true), qty("pendingQty", "Pending", 8, true),
    text("deliveryState", "State", 11), int("delayDays", "Delay (d)", 6), text("grnNosAtSector", "GRN No", 11),
  ],
  purchase_report_po_invoice: [
    sl(), text("invoiceNo", "Invoice No", 11), text("poNo", "PO No", 11), text("grnNo", "GRN No", 11),
    text("vendorName", "Vendor", 15), text("matchStatus", "Match", 10), money("qtyVariance", "Qty Var", 8),
    money("priceVariance", "Price Var", 9), money("totalVariance", "Total Var", 9, true),
    dateCol("matchedAt", "Matched"), money("poGrandTotal", "PO Total", 11, true),
    pct("invoicedPercentage", "Invoiced"), pct("paidPercentage", "Paid"),
  ],
  purchase_report_po_exceptions: [
    sl(), text("poNo", "PO No", 11), dateCol("poDate", "PO Date"), text("vendorName", "Vendor", 14),
    text("productName", "Product", 16), text("severity", "Severity", 7), text("exceptionCode", "Rule", 16),
    text("exceptionDescription", "Description", 22), text("exceptionDetail", "Detail", 22),
  ],

  // ---- Purchase analysis ----
  purchase_report_by_product: [
    sl(), text("productName", "Product", 18), text("categoryName", "Category", 11),
    int("poCount", "POs", 5, true), int("vendorCount", "Vendors", 6), qty("totalQty", "Total Qty", 9, true),
    money("totalAmount", "Total Amount", 12, true), pct("sharePct", "Share"), money("avgPrice", "Avg Price", 9),
    money("minPrice", "Lowest", 9), money("maxPrice", "Highest", 9), money("lastPrice", "Last Price", 9),
    text("lowestPriceVendor", "Cheapest Vendor", 14), text("mostFrequentVendor", "Most Used Vendor", 14),
    dateCol("lastPurchaseDate", "Last Bought"),
  ],
  purchase_report_vendor_product: [
    sl(), text("productName", "Product", 18), text("vendorName", "Vendor", 16),
    col("priceRank", "Price Rank", 6, (r) => (r.priceRank ? `${r.priceRank}/${r.vendorsForProduct}` : ""), { align: "flex-end" }),
    col("qtyRank", "Qty Rank", 6, (r) => (r.qtyRank ? `${r.qtyRank}/${r.vendorsForProduct}` : ""), { align: "flex-end" }),
    int("poCount", "POs", 5, true), qty("totalQty", "Total Qty", 9, true), money("avgPrice", "Avg Price", 9),
    money("minPrice", "Lowest", 9), money("lastPrice", "Last Price", 9), pct("priceGapPct", "Above Cheapest"),
    money("totalAmount", "Total Amount", 12, true), dateCol("lastPurchaseDate", "Last Bought"),
  ],
  purchase_report_history: [
    sl(), dateCol("poDate", "Date"), text("poNo", "PO No", 11), text("productName", "Product", 18),
    text("vendorName", "Vendor", 15), qty("qty", "Qty", 8, true), money("unitPrice", "Unit Price", 9),
    money("prevUnitPrice", "Prev Price", 9), money("priceChange", "Change", 8), pct("priceChangePct", "Change %"),
    text("prevVendorName", "Prev Vendor", 14), money("amount", "Amount", 11, true), text("poStatus", "Status", 9),
  ],
  purchase_report_by_vendor: [
    sl(), text("vendorName", "Vendor", 20), int("poCount", "POs", 5, true), col("productBreakdown", "Products (qty - amount)", 24, (r) => txt(r.productBreakdown)),
    money("totalAmount", "Total Amount", 12, true), pct("sharePct", "Share"),
    money("avgPoValue", "Avg PO Value", 11), dateCol("firstPurchaseDate", "First PO"), dateCol("lastPurchaseDate", "Last PO"),
  ],
  purchase_report_by_sector: [
    sl(), text("sectorName", "Sector", 18), int("poCount", "POs", 5, true), col("productBreakdown", "Products (qty - amount)", 24, (r) => txt(r.productBreakdown)),
    int("vendorCount", "Vendors", 7), money("totalAmount", "Total Amount", 12, true),
    pct("sharePct", "Share"), money("avgPoValue", "Avg PO Value", 11),
    dateCol("firstPurchaseDate", "First PO"), dateCol("lastPurchaseDate", "Last PO"),
  ],
  purchase_report_by_company: [
    sl(), col("companyName", "Company", 12, (r) => r.companyName || `Company #${r.companyId}`), int("poCount", "POs", 5, true), col("productBreakdown", "Products (qty - amount)", 24, (r) => txt(r.productBreakdown)),
    int("vendorCount", "Vendors", 7), money("totalAmount", "Total Amount", 12, true),
    pct("sharePct", "Share"), money("avgPoValue", "Avg PO Value", 11),
    dateCol("firstPurchaseDate", "First PO"), dateCol("lastPurchaseDate", "Last PO"),
  ],
};
