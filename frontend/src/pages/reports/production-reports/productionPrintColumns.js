// Print / preview column layouts for the Production reports.
// Related fields are merged into one multi-line cell (document ref + date,
// quantities with their unit, people), so the table stays compact.
// Footer totals: numeric columns get `total(rows)`; merged columns return a
// multi-line string (GenericSummaryPdf / ReportTablePreview render both).
// Use as: printColumns: PRODUCTION_PRINT_COLUMNS.production_register_report
// in documentPrintRegistry (documentPrintPayloads.js).

const num = (v) => Number(v ?? 0).toLocaleString();
const txt = (v) => (v === null || v === undefined || v === "" ? "-" : String(v));
const withUnit = (v, row) => `${num(v)}${row?.uomName ? ` ${row.uomName}` : ""}`;
const stack = (...lines) => lines.join("\n");
const sum = (rows, key) =>
  Math.round((rows || []).reduce((acc, r) => acc + Number(r?.[key] || 0), 0) * 100) / 100;
// Footer total for a merged column: one "Label: total" line per [label, key] pair.
const totalLines = (pairs) => (rows) =>
  pairs.map(([label, key]) => `${label}: ${num(sum(rows, key))}`).join("\n");
// Per-unit rates (unit cost, cost per unit) are never totalled.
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

export const PRODUCTION_PRINT_COLUMNS = {
  production_register_report: [
    {
      label: "Output / Date / Work Order",
      width: 1.8,
      value: (row) => stack(txt(row?.outputNo), txt(row?.outputDate), txt(row?.workOrderNo)),
    },
    text("batchNo", "Batch No", 1.2),
    text("productName", "Product", 1.8),
    text("productionGroup", "Group", 0.7),
    text("sectorName", "Produced At", 1.4),
    {
      label: "Quantity",
      total: totalLines([["Good", "goodQty"], ["Rejected", "rejectQty"], ["Rework", "reworkQty"]]),
      width: 1.5,
      value: (row) =>
        stack(
          `Good: ${withUnit(row?.goodQty, row)}`,
          `Rejected: ${num(row?.rejectQty)}`,
          `Rework: ${num(row?.reworkQty)}`,
        ),
    },
    money("materialCost", "Material Cost"),
    money("labourTotal", "Labour Cost"),
    money("overheadTotal", "Overhead"),
    money("totalCost", "Total Cost"),
    money("costPerUnit", "Cost per Unit", 1.1, false),
    text("statusLabel", "Status", 0.9),
    {
      label: "Produced / Verified By",
      width: 1.5,
      value: (row) =>
        stack(`Produced: ${txt(row?.producedByName)}`, `Verified: ${txt(row?.verifiedByName)}`),
    },
  ],

  production_work_orders_report: [
    {
      label: "Work Order / Supervisor",
      width: 1.6,
      value: (row) => stack(txt(row?.workOrderNo), txt(row?.supervisorName)),
    },
    text("productName", "Product", 1.8),
    text("productionGroup", "Group", 0.7),
    text("sectorName", "Sector", 1.3),
    {
      label: "Quantity",
      total: totalLines([["Planned", "plannedQty"], ["Done", "completedQty"], ["Rejected", "rejectedQty"], ["Rework", "reworkedQty"], ["Remaining", "remainingQty"]]),
      width: 1.6,
      value: (row) =>
        stack(
          `Planned: ${withUnit(row?.plannedQty, row)}`,
          `Done: ${num(row?.completedQty)} (${num(row?.progressPercent)}%)`,
          `Rejected: ${num(row?.rejectedQty)}`,
          `Rework: ${num(row?.reworkedQty)}`,
          `Remaining: ${num(row?.remainingQty)}`,
        ),
    },
    {
      label: "Schedule",
      width: 1.8,
      value: (row) =>
        stack(
          `Plan: ${txt(row?.plannedStartDate)} to ${txt(row?.plannedEndDate)}`,
          `Actual: ${txt(row?.actualStartDate)} to ${txt(row?.actualEndDate)}`,
          `Delay: ${num(row?.delayDays)} days`,
        ),
    },
    money("standardMaterialCost", "Std Material"),
    money("actualMaterialCost", "Actual Material"),
    money("actualLaborCost", "Labour Cost"),
    money("actualOverheadCost", "Overhead"),
    money("totalActualCost", "Total Actual Cost"),
    text("statusLabel", "Status", 0.9),
  ],

  production_material_consumption_report: [
    {
      label: "Work Order / Date",
      width: 1.4,
      value: (row) => stack(txt(row?.workOrderNo), txt(row?.workOrderDate)),
    },
    text("productName", "Product", 1.8),
    {
      label: "Material",
      width: 2,
      value: (row) =>
        stack(
          txt(row?.materialName),
          [row?.materialCategoryName, row?.materialSubCategoryName].filter(Boolean).join(" / ") || "-",
        ),
    },
    {
      label: "Quantity",
      total: totalLines([["Required", "requiredQty"], ["Issued", "issuedQty"], ["Consumed", "consumedQty"], ["Returned", "returnedQty"], ["Balance", "balanceQty"], ["Variance", "varianceQty"]]),
      width: 1.6,
      value: (row) =>
        stack(
          `Required: ${withUnit(row?.requiredQty, row)}`,
          `Issued: ${num(row?.issuedQty)}`,
          `Consumed: ${num(row?.consumedQty)}`,
          `Returned: ${num(row?.returnedQty)}`,
          `Balance: ${num(row?.balanceQty)}`,
          `Variance: ${num(row?.varianceQty)} (${num(row?.variancePercent)}%)`,
        ),
    },
    money("unitCost", "Unit Cost", 1.1, false),
    {
      label: "Cost",
      total: totalLines([["Consumed", "consumedCost"], ["Returned", "returnedCost"], ["Variance", "varianceCost"]]),
      width: 1.4,
      value: (row) =>
        stack(
          `Consumed: ${num(row?.consumedCost)}`,
          `Returned: ${num(row?.returnedCost)}`,
          `Variance: ${num(row?.varianceCost)}`,
        ),
    },
    text("itemStatusLabel", "Status", 0.9),
  ],

  production_material_batches_report: [
    {
      label: "Output / Date / Work Order",
      width: 1.8,
      value: (row) => stack(txt(row?.outputNo), txt(row?.outputDate), txt(row?.workOrderNo)),
    },
    text("productName", "Product", 1.8),
    {
      label: "Material",
      width: 2,
      value: (row) => stack(txt(row?.materialName), txt(row?.materialCategoryName)),
    },
    text("sourceBatchNo", "Source Batch", 1.3),
    money("qty", "Quantity"),
    money("unitCost", "Unit Cost", 1.1, false),
    money("cost", "Cost"),
  ],

  production_extra_material_report: [
    text("workOrderNo", "Work Order", 1.3),
    text("productName", "Product", 1.8),
    text("materialName", "Material", 1.8),
    text("extraItemReason", "Reason", 1.8),
    {
      label: "Added By / On",
      width: 1.4,
      value: (row) => stack(txt(row?.extraItemAddedByName), txt(row?.addedOn)),
    },
    {
      label: "Quantity",
      total: totalLines([["Issued", "issuedQty"], ["Consumed", "consumedQty"]]),
      width: 1.4,
      value: (row) =>
        stack(`Issued: ${withUnit(row?.issuedQty, row)}`, `Consumed: ${num(row?.consumedQty)}`),
    },
    money("unitCost", "Unit Cost", 1.1, false),
    money("issuedCost", "Issued Cost"),
    {
      label: "Share of WO",
      width: 0.9,
      value: (row) => `${num(row?.shareOfWorkOrderPercent)}%`,
      align: "flex-end",
    },
    text("statusLabel", "Status", 0.9),
  ],

  // Labour shows the total bill (rate x good quantity), not the per-unit rate.
  production_labour_cost_report: [
    {
      label: "Output / Date / Work Order",
      width: 1.8,
      value: (row) => stack(txt(row?.outputNo), txt(row?.outputDate), txt(row?.workOrderNo)),
    },
    text("productName", "Product", 1.8),
    text("labourName", "Labour", 1.8),
    {
      label: "Good Quantity",
      width: 1.2,
      value: (row) => withUnit(row?.goodQty, row),
      align: "flex-end",
      total: (rows) => sum(rows, "goodQty"),
    },
    money("labourAmount", "Total Labour Cost"),
    text("statusLabel", "Status", 0.9),
  ],

  production_cost_analysis_report: [
    text("workOrderNo", "Work Order", 1.3),
    text("productName", "Product", 1.8),
    text("productionGroup", "Group", 0.7),
    {
      label: "Quantity",
      total: totalLines([["Planned", "plannedQty"], ["Completed", "completedQty"]]),
      width: 1.2,
      value: (row) =>
        stack(`Planned: ${num(row?.plannedQty)}`, `Completed: ${num(row?.completedQty)}`),
    },
    {
      label: "Material Cost",
      total: totalLines([["Std", "standardMaterialCost"], ["Actual", "actualMaterialCost"], ["Var", "materialVariance"]]),
      width: 1.4,
      value: (row) =>
        stack(
          `Std: ${num(row?.standardMaterialCost)}`,
          `Actual: ${num(row?.actualMaterialCost)}`,
          `Var: ${num(row?.materialVariance)}`,
        ),
    },
    {
      label: "Labour Cost",
      total: totalLines([["Est", "estimatedLaborCost"], ["Actual", "actualLaborCost"], ["Var", "laborVariance"]]),
      width: 1.4,
      value: (row) =>
        stack(
          `Est: ${num(row?.estimatedLaborCost)}`,
          `Actual: ${num(row?.actualLaborCost)}`,
          `Var: ${num(row?.laborVariance)}`,
        ),
    },
    {
      label: "Overhead Cost",
      total: totalLines([["Est", "estimatedOverheadCost"], ["Actual", "actualOverheadCost"], ["Var", "overheadVariance"]]),
      width: 1.4,
      value: (row) =>
        stack(
          `Est: ${num(row?.estimatedOverheadCost)}`,
          `Actual: ${num(row?.actualOverheadCost)}`,
          `Var: ${num(row?.overheadVariance)}`,
        ),
    },
    {
      label: "Total Cost",
      total: totalLines([["Std", "standardTotalCost"], ["Actual", "totalActualCost"], ["Var", "totalVariance"]]),
      width: 1.5,
      value: (row) =>
        stack(
          `Std: ${num(row?.standardTotalCost)}`,
          `Actual: ${num(row?.totalActualCost)}`,
          `Var: ${num(row?.totalVariance)} (${num(row?.variancePercent)}%)`,
        ),
    },
    {
      label: "Cost per Unit",
      width: 1.2,
      value: (row) =>
        stack(`Std: ${num(row?.standardCostPerUnit)}`, `Actual: ${num(row?.actualCostPerUnit)}`),
    },
  ],

  production_yield_loss_report: [
    text("workOrderNo", "Work Order", 1.3),
    text("productName", "Product", 1.8),
    {
      label: "Quantity",
      total: totalLines([["Completed", "completedQty"], ["Rejected", "rejectedQty"], ["Rework", "reworkedQty"]]),
      width: 1.5,
      value: (row) =>
        stack(
          `Completed: ${withUnit(row?.completedQty, row)}`,
          `Rejected: ${num(row?.rejectedQty)}`,
          `Rework: ${num(row?.reworkedQty)}`,
        ),
    },
    {
      label: "Yield / Reject %",
      width: 1.1,
      value: (row) =>
        stack(`Yield: ${num(row?.yieldPercent)}%`, `Reject: ${num(row?.rejectPercent)}%`),
    },
    {
      label: "Wastage",
      total: totalLines([["Qty", "wastageQty"], ["Value", "wastageValue"]]),
      width: 1.2,
      value: (row) => stack(`Qty: ${num(row?.wastageQty)}`, `Value: ${num(row?.wastageValue)}`),
    },
    {
      label: "By-product",
      total: totalLines([["Qty", "byproductQty"], ["Value", "byproductValue"]]),
      width: 1.2,
      value: (row) => stack(`Qty: ${num(row?.byproductQty)}`, `Value: ${num(row?.byproductValue)}`),
    },
    money("scrapQty", "Scrap Qty"),
    text("statusLabel", "Status", 0.9),
  ],

  production_exceptions_report: [
    {
      label: "Document / Date / Work Order",
      width: 1.8,
      value: (row) => stack(txt(row?.documentNo), txt(row?.documentDate), txt(row?.workOrderNo)),
    },
    text("exceptionType", "Type", 1.1),
    text("productName", "Product", 1.8),
    text("sectorName", "Sector", 1.3),
    {
      label: "Quantity",
      width: 1.1,
      value: (row) => withUnit(row?.quantity, row),
      align: "flex-end",
      total: (rows) => sum(rows, "quantity"),
    },
    money("costImpact", "Cost Impact"),
    text("reason", "Reason", 1.8),
    {
      label: "Action By / At",
      width: 1.4,
      value: (row) => stack(txt(row?.actionByName), txt(row?.actionAt)),
    },
    text("statusLabel", "Status", 0.9),
  ],
};
