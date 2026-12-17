import React, { useCallback, useEffect, useMemo, useState } from "react";
import ScmTabbedPdfReportForm from "@/components/reports/ScmTabbedPdfReportForm";
import PurchaseOrderReportService from "@/services/PurchaseOrderReportService";
import { useGlobalData } from "@/context/GlobalDataContext";
import {
  PURCHASE_ORDER_CONFIG,
  PURCHASE_ANALYSIS_GROUPS,
  emptyPurchaseOrderFilters,
} from "@/pages/reports/purchase-reports/config";
// Charts and flows reuse the audit analytics panel (data builders know the po_* tabs).
import ProcurementAuditAnalytics from "@/pages/reports/audit-reports/procurement-audit/charts/ProcurementAuditAnalytics";

const reportService = new PurchaseOrderReportService();

const VIEWS = [
  { value: "table", label: "Report Table", subtitle: "Filters, table preview and PDF print" },
  { value: "charts", label: "Charts & Graphs", subtitle: "Bar, pie and line charts with print" },
  { value: "flows", label: "Flows", subtitle: "PO flow and sector flow with print" },
];

// Filters whose values come from the data (searchable dropdowns); falls back to a text box if loading fails.
const OPTION_FIELDS = ["poNo", "prNo", "requestNo", "grnNo", "invoiceNo", "vendor", "concern"];

export default function PurchaseOrderReportForm({ activeTab: uiTab }) {
  const { productData } = useGlobalData();
  // "Purchase Analysis" is one tab with a Product / Vendor / Sector / Company switch.
  const [groupBy, setGroupBy] = useState("product");
  const activeTab =
    uiTab === "purchase_analysis"
      ? PURCHASE_ANALYSIS_GROUPS.find((g) => g.value === groupBy)?.tab || "purchase_by_product"
      : uiTab;

  const [dynamicOptions, setDynamicOptions] = useState({});
  useEffect(() => {
    let cancelled = false;
    Promise.allSettled(OPTION_FIELDS.map((k) => reportService.getOptions(k))).then((results) => {
      if (cancelled) return;
      const next = {};
      results.forEach((r, i) => {
        if (r.status === "fulfilled" && Array.isArray(r.value)) next[OPTION_FIELDS[i]] = r.value;
      });
      setDynamicOptions(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Same config, but the document-number / vendor / concern fields become searchable dropdowns.
  const reportConfig = useMemo(() => {
    const out = {};
    Object.entries(PURCHASE_ORDER_CONFIG).forEach(([tab, cfg]) => {
      out[tab] = {
        ...cfg,
        fields: cfg.fields.map((field) => {
          const values = field.dynamicOptions ? dynamicOptions[field.dynamicOptions] : null;
          if (!values) return field;
          return {
            ...field,
            type: "select",
            searchable: true,
            options: [{ label: "All", value: "" }, ...values.map((v) => ({ label: v, value: v }))],
          };
        }),
      };
    });
    return out;
  }, [dynamicOptions]);
  const [view, setView] = useState("table");
  // Charts / flows only know the po_* audit tabs; the purchase analysis tabs are tables.
  const chartsAvailable = String(activeTab).startsWith("po_");
  const activeView = chartsAvailable ? view : "table";
  // Rows of the last successful search per tab, captured so charts / flows match the table.
  const [loaded, setLoaded] = useState({});

  const getReport = useCallback(
    async (tab, filters) => {
      // Sub-category has no view column, so it becomes a product id list (-1 = none => no rows).
      // productId is a multi-select array, sent as a comma list in productIds.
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

      // Serial number stored on the row (slNo) so it stays continuous across print pages.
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
      <div className={`mb-5 flex flex-wrap gap-2 ${chartsAvailable ? "" : "hidden"}`}>
        {VIEWS.map((v) => (
          <button
            key={v.value}
            type="button"
            onClick={() => setView(v.value)}
            className={`rounded-xl border px-5 py-3 text-left transition-all ${
              activeView === v.value
                ? "border-teal-500 bg-teal-500/10 text-teal-600 dark:text-teal-400"
                : "border-slate-200 text-slate-500 hover:border-teal-300 dark:border-slate-800"
            }`}
          >
            <div className="text-sm font-semibold">{v.label}</div>
            <div className="text-xs opacity-70">{v.subtitle}</div>
          </button>
        ))}
      </div>

      {uiTab === "purchase_analysis" && (
        <div className="mb-5 flex flex-wrap gap-2">
          {PURCHASE_ANALYSIS_GROUPS.map((g) => (
            <button
              key={g.value}
              type="button"
              onClick={() => setGroupBy(g.value)}
              className={`rounded-xl border px-5 py-2.5 text-sm font-semibold transition-all ${
                groupBy === g.value
                  ? "border-teal-500 bg-teal-500/10 text-teal-600 dark:text-teal-400"
                  : "border-slate-200 text-slate-500 hover:border-teal-300 dark:border-slate-800"
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      )}

      {/* The table form stays mounted (just hidden) so filters and loaded rows survive view switches. */}
      <div className={activeView === "table" ? "" : "hidden"}>
        <ScmTabbedPdfReportForm
          activeTab={activeTab}
          reportConfig={reportConfig}
          emptyFiltersForTab={emptyPurchaseOrderFilters}
          reportService={reportService}
          getReport={getReport}
          selectorTypes={selectorTypes}
        />
      </div>

      {activeView !== "table" && (
        <ProcurementAuditAnalytics
          tab={activeTab}
          tabTitle={PURCHASE_ORDER_CONFIG[activeTab]?.title || activeTab}
          reportTitle="Purchase Order Report"
          view={activeView}
          data={loaded[activeTab]}
          onBackToTable={() => setView("table")}
        />
      )}
    </div>
  );
}
