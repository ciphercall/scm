// Print / preview column layouts for the Procurement Audit reports.
// Same conventions as productionPrintColumns.js: related fields are merged into
// multi-line cells, numeric columns get `total(rows)`, merged columns return a
// multi-line string. Per-unit prices and variances are never totalled.
// No arrow glyphs are used in printed text (PDF fonts may not include them).

const num = (v) => Number(v ?? 0).toLocaleString();
const price = (v) => (v === null || v === undefined ? "-" : Number(v).toLocaleString());
const signed = (v) =>
  v === null || v === undefined ? "-" : `${Number(v) > 0 ? "+" : ""}${Number(v).toLocaleString()}`;
const days = (v) => (v === null || v === undefined ? "-" : `${v} d`);
const txt = (v) => (v === null || v === undefined || v === "" ? "-" : String(v));
const list = (v) => (v ? String(v).split(", ").join("\n") : "-");
const stack = (...lines) => lines.join("\n");
const sum = (rows, key) =>
  Math.round((rows || []).reduce((acc, r) => acc + Number(r?.[key] || 0), 0) * 100) / 100;
const avg = (rows, key) => {
  const vals = (rows || [])
    .map((r) => r?.[key])
    .filter((v) => v !== null && v !== undefined && v !== "")
    .map(Number);
  return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0;
};
const avgLines = (pairs) => (rows) =>
  pairs.map(([label, key]) => `${label}: ${avg(rows, key)}`).join("\n");
const countBy = (rows, key, value) => (rows || []).filter((r) => r?.[key] === value).length;

const money = (key, label, width = 1.1, summable = true) => ({
  label,
  width,
  value: (row) => num(row?.[key]),
  align: "flex-end",
  ...(summable ? { total: (rows) => sum(rows, key) } : {}),
});
const text = (key, label, width = 1.3) => ({
  label,
  width,
  value: (row) => txt(row?.[key]),
});

// Serial number. slNo is stamped on each row by ProcurementAuditReportForm.getReport
// (so numbering is continuous across print pages); falls back to the row index.
const slNo = {
  label: "SL",
  width: 0.45,
  value: (row, rowIndex) =>
    String(row?.slNo ?? (Number.isFinite(rowIndex) ? rowIndex + 1 : "-")),
};

// ---- Shared cells -------------------------------------------------------------
const prCell = {
  label: "PR / Date / Status",
  width: 1.6,
  value: (row) =>
    stack(txt(row?.prNo), txt(row?.prDate), txt(row?.prStatus), txt(row?.departmentName)),
};
const productCell = {
  label: "Product",
  width: 1.8,
  value: (row) => stack(txt(row?.productName), txt(row?.categoryName)),
};
// Request from -> to, Purchase (PR) sector, Delivery sector(s), GRN sector(s)
const sectorFlow = {
  label: "Sector Flow",
  width: 2,
  value: (row) =>
    stack(
      `Request: ${txt(row?.requestFromSectors)} to ${txt(row?.requestToSectors)}`,
      `Purchase: ${txt(row?.sectorName)}`,
      `Delivery: ${txt(row?.deliverySectors)}`,
      `GRN: ${txt(row?.grnSectors)}`,
    ),
};

export const PROCUREMENT_AUDIT_PRINT_COLUMNS = {
  // ---- Request fulfilment: stock transfer OR purchase route per request item ----
  procurement_audit_requests_report: [
    slNo,
    {
      label: "Request / Date / Status",
      width: 1.6,
      value: (row) =>
        stack(
          txt(row?.requestNo),
          txt(row?.requestDate),
          txt(row?.requestStatus),
          `Priority: ${txt(row?.requestPriority)}`,
        ),
    },
    {
      label: "From / To Sector",
      width: 1.7,
      value: (row) =>
        stack(
          `From: ${txt(row?.fromSectorName)}`,
          `To: ${txt(row?.toSectorName)}`,
          row?.vehicleNo ? `Vehicle: ${row.vehicleNo}` : `Type: ${txt(row?.requestType)}`,
        ),
    },
    {
      label: "Product",
      width: 1.8,
      value: (row) => stack(txt(row?.productName), txt(row?.categoryName)),
    },
    {
      label: "Quantity",
      width: 1.3,
      value: (row) =>
        stack(
          `Requested: ${num(row?.requestedQty)}`,
          `Approved: ${num(row?.approvedQty)}`,
          `Covered: ${num(row?.coveredQty)}`,
          `Gap: ${signed(row?.gapQty)}`,
          `In transit: ${num(row?.transferInTransitQty)}`,
        ),
    },
    {
      label: "Fulfilled By",
      width: 1.6,
      value: (row) =>
        stack(txt(row?.fulfilmentRoute), `Delivered to: ${txt(row?.deliveredToSectors)}`),
    },
    {
      label: "Stock Transfer",
      width: 1.9,
      value: (row) =>
        stack(
          list(row?.transferNos),
          `Status: ${txt(row?.transferStatuses)}`,
          `Dispatched: ${num(row?.transferDispatchedQty)} / Received: ${num(row?.transferReceivedQty)}`,
          `Dispatched by: ${txt(row?.transferDispatchedBy)}`,
          `Received by: ${txt(row?.transferReceivedBy)}`,
        ),
    },
    {
      label: "Purchase (PR / PO / GRN)",
      width: 1.9,
      value: (row) =>
        stack(
          `PR: ${txt(row?.prNos)}`,
          `PO: ${txt(row?.poNos)}`,
          `Vendor: ${txt(row?.poVendors)}`,
          `GRN: ${txt(row?.grnNos)}`,
          `PO qty: ${num(row?.poQty)} / Received: ${num(row?.grnReceivedQty)}`,
        ),
    },
    money("transferValue", "Transfer Value"),
    money("poAmount", "PO Amount"),
    money("grnAmount", "GRN Amount"),
    {
      label: "Submitted / Approved By",
      width: 1.5,
      value: (row) =>
        stack(
          `Submitted: ${txt(row?.requestSubmittedByName)}`,
          `Approved: ${txt(row?.requestApprovedByName)}`,
        ),
    },
    {
      label: "Days to Receipt",
      width: 0.9,
      align: "flex-end",
      value: (row) => days(row?.daysRequestToReceipt),
      total: (rows) => `Avg: ${avg(rows, "daysRequestToReceipt")}`,
    },
  ],

  // ---- Trace: Request > PR > RFQ > Quotation > PO > GRN > QC -------------------
  procurement_audit_trace_report: [
    slNo,
    prCell,
    sectorFlow,
    productCell,
    {
      label: "Request",
      width: 1.4,
      value: (row) => stack(list(row?.requestNos), `Qty: ${num(row?.requestedQty)}`),
    },
    {
      label: "RFQ / Quotes",
      width: 1.4,
      value: (row) =>
        stack(
          list(row?.rfqNos),
          `Quotes: ${num(row?.quotationCount)} (${num(row?.quotedVendorCount)} vendors)`,
        ),
    },
    {
      label: "PO / Vendor",
      width: 1.8,
      value: (row) => stack(list(row?.poNos), txt(row?.poVendors), txt(row?.poStatuses)),
    },
    {
      label: "GRN / QC",
      width: 1.4,
      value: (row) => stack(list(row?.grnNos), `QC: ${txt(row?.qcResults)}`),
    },
    {
      label: "Quantity",
      width: 1.4,
      value: (row) =>
        stack(
          `PR: ${num(row?.prQty)}`,
          `PO: ${num(row?.poQty)}`,
          `Received: ${num(row?.grnReceivedQty)}`,
          `Accepted: ${num(row?.grnAcceptedQty)}`,
        ),
    },
    money("poAmount", "PO Amount"),
    money("grnAmount", "GRN Amount"),
    {
      label: "PR Created / Approved By",
      width: 1.5,
      value: (row) =>
        stack(`Created: ${txt(row?.prCreatedByName)}`, `Approved: ${txt(row?.prApprovedByName)}`),
    },
  ],

  // ---- Price & quantity variance -----------------------------------------------
  procurement_audit_price_report: [
    slNo,
    prCell,
    sectorFlow,
    productCell,
    {
      label: "Quantity Chain",
      width: 1.5,
      value: (row) =>
        stack(
          `Requested: ${num(row?.requestedQty)}`,
          `PR: ${num(row?.prQty)}`,
          `PO: ${num(row?.poQty)}`,
          `Received: ${num(row?.grnReceivedQty)}`,
        ),
    },
    {
      label: "Qty Variance",
      width: 1.2,
      value: (row) =>
        stack(
          `PO vs PR: ${signed(row?.poVsPrQtyVariance)}`,
          `GRN vs PO: ${signed(row?.grnVsPoQtyVariance)}`,
        ),
    },
    {
      label: "Unit Price Chain",
      width: 1.5,
      value: (row) =>
        stack(
          `Request est: ${price(row?.requestEstPrice)}`,
          `PR est: ${price(row?.prEstPrice)}`,
          `Lowest quote: ${price(row?.lowestQuotePrice)}`,
          `Awarded quote: ${price(row?.awardedQuotePrice)}`,
          `PO: ${price(row?.poAvgPrice)}`,
          `GRN: ${price(row?.grnAvgPrice)}`,
        ),
    },
    {
      label: "Price Variance",
      width: 1.5,
      value: (row) =>
        stack(
          `PO vs Quote: ${signed(row?.poVsQuotePriceVariance)}`,
          `PO vs PR est: ${signed(row?.poVsPrPriceVariance)}`,
          `GRN vs PO: ${signed(row?.grnVsPoPriceVariance)}`,
        ),
    },
    text("quotedVendorCount", "Vendors Quoted", 0.8),
    money("poAmount", "PO Amount"),
    money("grnAmount", "GRN Amount"),
  ],

  // ---- Cycle time ---------------------------------------------------------------
  procurement_audit_cycle_time_report: [
    slNo,
    prCell,
    sectorFlow,
    productCell,
    {
      label: "Key Dates",
      width: 1.9,
      value: (row) =>
        stack(
          `Request approved: ${txt(row?.firstRequestApprovedAt)}`,
          `PR created: ${txt(row?.prCreatedAt)}`,
          `PR approved: ${txt(row?.prApprovedAt)}`,
          `PO date: ${txt(row?.firstPoDate)}`,
          `GRN date: ${txt(row?.firstGrnDate)}`,
        ),
    },
    {
      label: "Days per Stage",
      width: 1.8,
      total: avgLines([
        ["Req to PR", "daysRequestApprovalToPr"],
        ["PR approval", "daysPrApproval"],
        ["PR to PO", "daysPrApprovedToPo"],
        ["PO to GRN", "daysPoToFirstGrn"],
      ]),
      value: (row) =>
        stack(
          `Request to PR: ${days(row?.daysRequestApprovalToPr)}`,
          `PR approval: ${days(row?.daysPrApproval)}`,
          `PR approved to PO: ${days(row?.daysPrApprovedToPo)}`,
          `PO to first GRN: ${days(row?.daysPoToFirstGrn)}`,
        ),
    },
    {
      label: "PR to GRN (days)",
      width: 1.1,
      align: "flex-end",
      value: (row) => days(row?.daysPrToFirstGrn),
      total: (rows) => avg(rows, "daysPrToFirstGrn"),
    },
  ],

  // ---- Receiving & QC (one row per GRN line) -------------------------------------
  procurement_audit_receiving_qc_report: [
    slNo,
    {
      label: "GRN / Date / Status",
      width: 1.6,
      value: (row) => stack(txt(row?.grnNo), txt(row?.grnDate), txt(row?.grnStatus)),
    },
    {
      label: "PO / PR / Vendor",
      width: 1.8,
      value: (row) => stack(txt(row?.poNo), txt(row?.prNo), txt(row?.vendorName)),
    },
    {
      label: "Sector Flow",
      width: 1.9,
      value: (row) =>
        stack(
          `Request: ${txt(row?.requestFromSectors)} to ${txt(row?.requestToSectors)}`,
          `Purchase: ${txt(row?.prSectorName)}`,
          `Delivery: ${txt(row?.deliverySectors)}`,
          `GRN: ${txt(row?.sectorName)}`,
        ),
    },
    {
      label: "Product / Batch",
      width: 1.8,
      value: (row) =>
        stack(txt(row?.productName), `Batch: ${txt(row?.batchNo)}`, `Lot: ${txt(row?.lotNo)}`),
    },
    {
      label: "Quantity",
      width: 1.4,
      value: (row) =>
        stack(
          `Ordered: ${num(row?.orderedQty)}`,
          `Received: ${num(row?.receivedQty)}`,
          `Accepted: ${num(row?.acceptedQty)}`,
          `Rejected: ${num(row?.rejectedQty)}`,
          `Pending QC: ${num(row?.pendingQcQty)}`,
          `Unaccounted: ${num(row?.unaccountedQty)}`,
        ),
    },
    {
      label: "Unit Price",
      width: 1.2,
      value: (row) =>
        stack(
          `PO: ${price(row?.poUnitPrice)}`,
          `GRN: ${price(row?.grnUnitPrice)}`,
          `Var: ${signed(row?.priceVariance)}`,
        ),
    },
    money("totalAmount", "GRN Amount"),
    {
      label: "QC Inspection",
      width: 1.6,
      value: (row) =>
        stack(
          list(row?.inspectionNos),
          `Result: ${txt(row?.qcResults)}`,
          `Passed: ${num(row?.qcPassedQty)} / Failed: ${num(row?.qcFailedQty)}`,
          `Pending: ${num(row?.qcPendingQty)}`,
          `By: ${txt(row?.inspectors)}`,
        ),
    },
    {
      label: "Failed / Returned",
      width: 1.3,
      total: (rows) => `Failed value: ${num(sum(rows, "failedValue"))}`,
      value: (row) =>
        stack(
          `Failed: ${num(row?.failedItemQty)}`,
          `Returned: ${num(row?.returnedToVendorQty)}`,
          `Value: ${num(row?.failedValue)}`,
          txt(row?.failedItemStatuses),
        ),
    },
    {
      label: "Received By / Stock Posted",
      width: 1.5,
      value: (row) => stack(txt(row?.receivedByName), txt(row?.stockPostedAt)),
    },
  ],

  // ---- Exceptions ------------------------------------------------------------------
  procurement_audit_exceptions_report: [
    slNo,
    {
      label: "PR / Date",
      width: 1.4,
      value: (row) => stack(txt(row?.prNo), txt(row?.prDate)),
    },
    sectorFlow,
    text("productName", "Product", 1.8),
    {
      label: "Severity / Rule",
      width: 1.8,
      total: (rows) =>
        stack(
          `High: ${countBy(rows, "severity", "high")}`,
          `Medium: ${countBy(rows, "severity", "medium")}`,
          `Low: ${countBy(rows, "severity", "low")}`,
        ),
      value: (row) => stack(txt(row?.severity).toUpperCase(), txt(row?.exceptionCode)),
    },
    text("exceptionDescription", "Finding", 2.4),
    text("exceptionDetail", "Detail", 2),
    {
      label: "Documents",
      width: 2,
      value: (row) =>
        stack(
          `Request: ${txt(row?.requestNos)}`,
          `PO: ${txt(row?.poNos)}`,
          `GRN: ${txt(row?.grnNos)}`,
        ),
    },
  ],
};
