import React, { useCallback, useEffect, useMemo, useState } from "react";
import ScmTabbedPdfReportForm from "@/components/reports/ScmTabbedPdfReportForm";
import ProductionReportService from "@/services/ProductionReportService";
import SalesService from "@/services/SalesService";
import { useGlobalData } from "@/context/GlobalDataContext";
import {
  PRODUCTION_REPORT_CONFIG,
  emptyProductionFilters,
} from "@/pages/reports/production-reports/config";

const reportService = new ProductionReportService();
const salesService = new SalesService();

// Labour names live in the Sales system (outputs only store labourId),
// so the list is fetched once and shared by the dropdown and the report rows.
let laboursPromise = null;
function loadLabours() {
  if (!laboursPromise) {
    laboursPromise = salesService.getLabourInfoList().catch(() => {
      laboursPromise = null; // allow a retry next time
      return [];
    });
  }
  return laboursPromise;
}

// Fill in labourName on labour report rows from labourId.
function withLabourNames(rows, labours) {
  if (!Array.isArray(rows)) return rows;
  const names = new Map(labours.map((l) => [String(l.id), l.labourName]));
  return rows.map((row) => {
    // Grouped rows have no labourId, only a "Labour #<id>" placeholder.
    const id = row.labourId ?? /^Labour #(\d+)$/.exec(row.labourName || "")?.[1];
    const name = id != null ? names.get(String(id)) : null;
    return name ? { ...row, labourName: name } : row;
  });
}

export default function ProductionReportForm({ activeTab, productionGroup }) {
  const [labours, setLabours] = useState([]);
  const { productData } = useGlobalData();

  // Labour list is only needed on the Labour Cost tab.
  useEffect(() => {
    if (activeTab !== "labour_cost") return undefined;
    let alive = true;
    loadLabours().then((list) => alive && setLabours(list));
    return () => {
      alive = false;
    };
  }, [activeTab]);

  // Fill the Labour dropdown options into the static config.
  const reportConfig = useMemo(() => {
    const base = PRODUCTION_REPORT_CONFIG.labour_cost;
    const options = [
      { label: "All Labour", value: "" },
      ...labours.map((l) => ({
        value: l.value,
        label: l.depotName ? `${l.labourName} (${l.depotName})` : l.labourName,
      })),
    ];
    return {
      ...PRODUCTION_REPORT_CONFIG,
      labour_cost: {
        ...base,
        fields: base.fields.map((field) =>
          field.key === "labourId" ? { ...field, options } : field,
        ),
      },
    };
  }, [labours]);

  // productionGroup ("feed" | "other") is fixed by the page-level switch,
  // so it is merged into every request instead of being a user filter.
  const getReport = useCallback(
    async (tab, filters) => {
      // Category is filtered by the backend on the view's category column.
      // Sub-category has no view column, so it is turned into a list of product
      // ids; a sub-category with no products must return nothing (-1 placeholder).
      // productId is a multi-select (array); it is sent as a comma list in productIds.
      const { subCategoryId, productId, ...rest } = filters;
      const pickedIds = (Array.isArray(productId) ? productId : productId ? [productId] : []).filter(Boolean);
      let productIds = pickedIds.length ? pickedIds.join(",") : undefined;
      if (!productIds && subCategoryId) {
        const ids = (productData || [])
          .filter(
            (p) =>
              String(p.subCategoryId) === String(subCategoryId) &&
              (!rest.categoryId || String(p.categoryId) === String(rest.categoryId)),
          )
          .map((p) => p.value);
        productIds = (ids.length ? ids : [-1]).join(",");
      }

      const result = await reportService.getReport(tab, {
        ...rest,
        ...(productIds ? { productIds } : {}),
        productionGroup,
      });
      if (tab !== "labour_cost") return result;

      // Attach labour names. Handles both { rows } and { data: { rows } } shapes.
      const list = await loadLabours();
      if (Array.isArray(result?.rows)) {
        return { ...result, rows: withLabourNames(result.rows, list) };
      }
      if (Array.isArray(result?.data?.rows)) {
        return {
          ...result,
          data: { ...result.data, rows: withLabourNames(result.data.rows, list) },
        };
      }
      return result;
    },
    [productionGroup, productData],
  );

  const selectorTypes = useMemo(
    () => ["companies", "products", "sectors", "categories", "subCategories"],
    [],
  );

  return (
    <ScmTabbedPdfReportForm
      key={productionGroup}
      activeTab={activeTab}
      reportConfig={reportConfig}
      emptyFiltersForTab={emptyProductionFilters}
      reportService={reportService}
      getReport={getReport}
      selectorTypes={selectorTypes}
    />
  );
}