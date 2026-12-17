import { INVENTORY_REPORT_CATEGORIES } from "./config";
import {
  INVENTORY_COLUMNS,
  hasStockValueMixedUom,
  STOCK_VALUE_MIXED_UOM_NOTE,
} from "./inventoryPrintColumns";
export const INVENTORY_PRINT_REGISTRY = Object.fromEntries(
  INVENTORY_REPORT_CATEGORIES.map(({ value, label }) => [
    `inventory_audit_${value}_report`,
    {
      documentLabel: `Inventory ${label}`,
      reportTitle: `Inventory ${label}`,
      documentNumberPrefix: `IA-${value.toUpperCase().replaceAll("_", "-")}`,
      fallbackRecordPrefix: "IA",
      identifierLabel: "Product / Reference",
      identifierValue: (r) => r.referenceNo || r.productCode || r.id,
      orientation: "landscape",
      printComponentKey: "genericSummaryPdf",
      summaryRowLabel: "Total",
      sealFirstPageOnly: true,
      printColumns: INVENTORY_COLUMNS[value],
      ...(value === "stock_value"
        ? {
            summaryStatsPosition: "afterTable",
            summaryStats: (rows) =>
              hasStockValueMixedUom(rows)
                ? [{ label: "Note", value: STOCK_VALUE_MIXED_UOM_NOTE }]
                : [],
          }
        : {}),
    },
  ]),
);
