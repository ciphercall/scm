import React, { useCallback, useMemo, useState } from "react";
import ScmTabbedPdfReportForm from "@/components/reports/ScmTabbedPdfReportForm";
import ProcurementAuditReportService from "@/services/ProcurementAuditReportService";
import { useGlobalData } from "@/context/GlobalDataContext";
import {
  PROCUREMENT_AUDIT_CONFIG,
  emptyProcurementAuditFilters,
} from "@/pages/reports/audit-reports/procurement-audit/config";
import ProcurementAuditAnalytics from "@/pages/reports/audit-reports/procurement-audit/charts/ProcurementAuditAnalytics";

const reportService = new ProcurementAuditReportService();

const VIEWS = [
  { value: "table", label: "Report Table", subtitle: "Filters, table preview and PDF print" },
  { value: "charts", label: "Charts & Graphs", subtitle: "Bar, pie and line charts with print" },
  { value: "flows", label: "Flows", subtitle: "Process flow and sector flow with print" },
];

export default function ProcurementAuditReportForm({ activeTab }) {
  const { productData } = useGlobalData();
  const [view, setView] = useState("table");
  // Rows of the last successful search per tab, captured from getReport so the
  // charts and flows are built from exactly the same data as the table.
  const [loaded, setLoaded] = useState({});

  const getReport = useCallback(
    async (tab, filters) => {
      // Category is filtered by the backend on categoryId. Sub-category has no view
      // column, so it becomes a product id list (-1 = no products => no rows).
      // productId is a multi-select array, sent as a comma list in productIds.
      // All sector filters (sectorId, requestFromSectorId, ...) pass through in `rest`.
      const { subCategoryId, productId, fromDate, toDate, ...rest } = filters;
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
        dateFrom: fromDate,
        dateTo: toDate,
        ...(productIds ? { productIds } : {}),
        per_page: 5000,
      });

      // Serial number: stored on the row (slNo) so it stays correct across print pages.
      const rows = Array.isArray(result?.rows)
        ? result.rows.map((row, index) => ({ ...row, slNo: index + 1 }))
        : [];

      setLoaded((prev) => ({ ...prev, [tab]: { rows, filters: { ...filters } } }));
      return { ...result, rows };
    },
    [productData],
  );

  const selectorTypes = useMemo(
    () => ["companies", "products", "sectors", "categories", "subCategories"],
    [],
  );

  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <button
            key={v.value}
            type="button"
            onClick={() => setView(v.value)}
            className={`rounded-xl border px-5 py-3 text-left transition-all ${
              view === v.value
                ? "border-teal-500 bg-teal-500/10 text-teal-600 dark:text-teal-400"
                : "border-slate-200 text-slate-500 hover:border-teal-300 dark:border-slate-800"
            }`}
          >
            <div className="text-sm font-semibold">{v.label}</div>
            <div className="text-xs opacity-70">{v.subtitle}</div>
          </button>
        ))}
      </div>

      {/* The table form stays mounted (just hidden) so filters and loaded rows survive view switches. */}
      <div className={view === "table" ? "" : "hidden"}>
        <ScmTabbedPdfReportForm
          activeTab={activeTab}
          reportConfig={PROCUREMENT_AUDIT_CONFIG}
          emptyFiltersForTab={emptyProcurementAuditFilters}
          reportService={reportService}
          getReport={getReport}
          selectorTypes={selectorTypes}
        />
      </div>

      {view !== "table" && (
        <ProcurementAuditAnalytics
          tab={activeTab}
          tabTitle={PROCUREMENT_AUDIT_CONFIG[activeTab]?.title || activeTab}
          view={view}
          data={loaded[activeTab]}
          onBackToTable={() => setView("table")}
        />
      )}
    </div>
  );
}
