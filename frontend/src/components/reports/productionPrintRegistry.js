// Registry entries for the 9 production reports. Spread these into
// documentPrintRegistry (documentPrintPayloads.js) and delete the old
// production_bom_cost / output_variance / consumption_efficiency /
// actual_cost / control entries:
//
//   import { PRODUCTION_PRINT_REGISTRY } from "@/pages/reports/production-reports/productionPrintRegistry";
//   export const documentPrintRegistry = { ...existingEntries, ...PRODUCTION_PRINT_REGISTRY };
//
// Without an entry here, Print fails with "Unsupported document print type".

import { PRODUCTION_PRINT_COLUMNS } from "./productionPrintColumns";

const META = {
  production_register_report: ["Production", "PR-REG", "REG", "Output No", "outputNo"],
  production_work_orders_report: ["Work Order Summary", "PR-WO", "WO", "Work Order", "workOrderNo"],
  production_material_consumption_report: ["Raw Material Consumption", "PR-MAT", "MAT", "Work Order", "workOrderNo"],
  production_material_batches_report: ["Material Batch (FIFO) Consumption", "PR-BATCH", "BAT", "Output No", "outputNo"],
  production_extra_material_report: ["Extra Material Report", "PR-EXTRA", "EXT", "Work Order", "workOrderNo"],
  production_labour_cost_report: ["Labour Cost Report", "PR-LAB", "LAB", "Output No", "outputNo"],
  production_cost_analysis_report: ["Production Cost Analysis", "PR-COST", "CST", "Work Order", "workOrderNo"],
  production_yield_loss_report: ["Yield, Wastage & By-products", "PR-YLD", "YLD", "Work Order", "workOrderNo"],
  production_exceptions_report: ["Cancelled / Rejected / Reversed", "PR-EXC", "EXC", "Document", "documentNo"],
};

export const PRODUCTION_PRINT_REGISTRY = Object.fromEntries(
  Object.entries(META).map(([documentType, [label, prefix, fallback, idLabel, idKey]]) => [
    documentType,
    {
      documentLabel: label,
      documentNumberPrefix: prefix,
      reportTitle: label,
      fallbackRecordPrefix: fallback,
      identifierLabel: idLabel,
      identifierValue: (row) => row?.[idKey] || row?.id,
      orientation: "landscape",
      printComponentKey: "genericSummaryPdf",
      summaryRowLabel: "Total",
      sealFirstPageOnly: true, // barcode/seal on page 1 only
      printColumns: PRODUCTION_PRINT_COLUMNS[documentType],
    },
  ]),
);