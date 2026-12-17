import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { InputField, SelectField } from "@/components/ui/FromField";
import Button from "@/components/ui/Button";
import Loading from "@/components/Loading";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import ReportTablePreview from "@/components/reports/ReportTablePreview";
import MultiSelectField from "@/components/ui/MultiSelectField";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import usePdfWorker from "@/hooks/usePdfWorker";
import { useGlobalData } from "@/context/GlobalDataContext";
import AuthorizationService from "@/services/AuthorizationService";
import permissions from "@/constant/permissions";
import { showErrorToast, showInfoToast } from "@/utils/sweetAlertToast";

const authorizationService = new AuthorizationService();

function preparePrintRows(rows = []) {
  return (rows || []).map((row, index) => ({
    ...row,
    id: row.id ?? row.vendorId ?? row.productId ?? index + 1,
  }));
}

/**
 * Shared Financial-Audit-style tabbed report form:
 * typed filters → Search → DocumentPdfViewerPanel (no results grid).
 */
export default function ScmTabbedPdfReportForm({
  activeTab,
  reportConfig,
  emptyFiltersForTab,
  reportService,
  getReport,
  selectorTypes = ["companies", "vendor", "products", "sectors"],
}) {
  const config = reportConfig[activeTab];
  const user = useSelector((state) => state.auth.user);
  const canPrint = authorizationService.canRender(
    [permissions.scmReport.print],
    user?.permissions || [],
  );

  const global = useGlobalData();
  const { fetchData, loading: selectorsLoading } = global;

  const [filters, setFilters] = useState(() => emptyFiltersForTab(activeTab));
  const [showPreview, setShowPreview] = useState(false);
  const [reportRows, setReportRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [searching, setSearching] = useState(false);
  // Table-preview mode (opt-in per report via config.tablePreview + config.previewColumns):
  // results show in an on-screen table first; the PDF print preview opens on demand
  // and only prints the columns that are still ticked.
  const tableMode = Boolean(config?.tablePreview && Array.isArray(config?.previewColumns));
  const [visibleLabels, setVisibleLabels] = useState([]);
  const [printing, setPrinting] = useState(false);
  // Tracks one Print click: waits for the barcode record, then prints the sealed PDF.
  const printAttemptRef = useRef(null);
  const lastPrintedUrlRef = useRef("");
  const workerErrorShownRef = useRef("");

  // The sealed PDF is rendered off the main thread; blobUrl arriving means it is ready to print.
  const pdfWorker = usePdfWorker();

  const printView = useDocumentPrintView(config?.documentType, {
    canPrint: Boolean(canPrint),
  });

  useEffect(() => {
    selectorTypes.forEach((t) => fetchData(t));
  }, [fetchData, selectorTypes]);

  useEffect(() => {
    setFilters(emptyFiltersForTab(activeTab));
    setShowPreview(false);
    setReportRows([]);
    setSummary(null);
    printView.closeSummaryView?.();
    // Drop any in-flight worker render so the previous tab's PDF can't print here.
    printAttemptRef.current = null;
    setPrinting(false);
    pdfWorker.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  useEffect(() => {
    const attempt = printAttemptRef.current;
    if (!attempt) return;
    if (printView.printLoading) {
      attempt.sawLoading = true;
      return;
    }
    const record = printView.generatedPrintRecord;
    if (record && record !== attempt.prevRecord) {
      printAttemptRef.current = null;
      printSealedPdf(record);
    } else if (attempt.sawLoading) {
      printAttemptRef.current = null; // generation finished without a new record
      setPrinting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [printView.printLoading, printView.generatedPrintRecord]);

  // The worker finished the sealed PDF: open the print dialog with a hidden iframe.
  useEffect(() => {
    const url = pdfWorker.blobUrl;
    if (!url || url === lastPrintedUrlRef.current) return;
    lastPrintedUrlRef.current = url;

    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    iframe.src = url;
    iframe.onload = () => {
      setTimeout(() => {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        } catch {
          window.open(url, "_blank"); // fallback: open the PDF in a new tab
        }
      }, 300);
    };
    document.body.appendChild(iframe);
    setTimeout(() => {
      iframe.remove();
      URL.revokeObjectURL(url);
    }, 180000);
    setPrinting(false);
  }, [pdfWorker.blobUrl]);

  useEffect(() => {
    if (!pdfWorker.error) {
      workerErrorShownRef.current = "";
      return;
    }
    if (workerErrorShownRef.current === pdfWorker.error) return;
    workerErrorShownRef.current = pdfWorker.error;
    if (!printing) return;
    showErrorToast(pdfWorker.error);
    setPrinting(false);
  }, [pdfWorker.error, printing]);

  const optionsByType = useMemo(
    () => ({
      company: global.companiesData || [],
      vendor: global.vendorData || [],
      product: global.productData || [],
      sector: global.sectorData || [],
      category: global.categoryData || [],
      subCategory: global.subCategoryData || [],
      unit: global.unitData || [],
      department: global.departmentsData || [],
    }),
    [
      global.companiesData,
      global.vendorData,
      global.productData,
      global.sectorData,
      global.categoryData,
      global.subCategoryData,
      global.unitData,
      global.departmentsData,
    ],
  );

  if (!config) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100">
        Unknown report tab.
      </div>
    );
  }

  const updateFilter = (key, value) => {
    setFilters((prev) => {
      const next = { ...prev, [key]: value ?? "" };
      // Clear dependent dropdowns (e.g. sub-category, product) when their parent changes.
      config.fields.forEach((field) => {
        if (Object.values(field.optionFilters || {}).includes(key)) {
          next[field.key] = field.multiple ? [] : "";
        }
      });
      return next;
    });
  };

  // Narrow a dropdown's options by other filters (field.optionFilters = { optionProp: filterKey }).
  const applyOptionFilters = (field, options) => {
    const rules = Object.entries(field.optionFilters || {});
    if (!rules.length) return options;
    return options.filter((o) =>
      rules.every(([prop, filterKey]) => !filters[filterKey] || String(o?.[prop]) === String(filters[filterKey])),
    );
  };

  const validateFilters = () => {
    for (const key of config.required || []) {
      if (!filters[key]) {
        const field = config.fields.find((f) => f.key === key);
        showInfoToast(`Please select ${field?.label || key} before searching.`);
        return false;
      }
    }
    if (filters.fromDate && filters.toDate && filters.fromDate > filters.toDate) {
      showInfoToast("From Date must be on or before To Date.");
      return false;
    }
    return true;
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!validateFilters()) return;

    setSearching(true);
    try {
      const payload = await getReport(activeTab, filters);
      const rows = Array.isArray(payload?.rows) ? payload.rows : [];
      setReportRows(preparePrintRows(rows));
      setSummary(payload?.summary || { rowCount: rows.length });
      setVisibleLabels((config.previewColumns || []).map((c) => c.label));
        setShowPreview(true);
    } catch (err) {
      setShowPreview(false);
      setReportRows([]);
      setSummary(null);
      showErrorToast(
        reportService.getErrorMessage?.(err, "Failed to generate report") ||
          err?.response?.data?.message ||
          err?.message ||
          "Failed to generate report",
      );
    } finally {
      setSearching(false);
    }
  };

  const handleReset = () => {
    printAttemptRef.current = null;
    setPrinting(false);
    pdfWorker.reset();
    setFilters(emptyFiltersForTab(activeTab));
    setShowPreview(false);
    setReportRows([]);
    setSummary(null);
  };

  const printCards = (summary?.cards || []).map((card) => ({
    label: card.label,
    value: Number.isFinite(Number(card.value))
      ? Number(card.value).toLocaleString()
      : String(card.value ?? "-"),
  }));

  // Hands the sealed PDF render to the background worker; the blobUrl effect prints the result.
  const printSealedPdf = (record) => {
    const snapshotRows = Array.isArray(record?.snapshot?.rows) ? record.snapshot.rows : [];

    try {
      pdfWorker.generate({
        documentType: config.documentType,
        useSnapshotRows: snapshotRows.length > 0,
        rows: snapshotRows.length ? [] : reportRows,
        printRecord: record,
        visibleColumnLabels: visibleLabels,
        orientation: printView.printOrientation,
        filters: printFilters,
        summaryCards: printCards,
        configOverrides: {
          reportTitle: config.title,
          documentLabel: config.title,
          documentNumberPrefix: config.documentType,
          summaryRowLabel: config.summaryRowLabel,
          sealFirstPageOnly: true,
        },
        // Passed straight to GenericSummaryPdf as props (reliable even if the worker
        // ignores configOverrides): barcode on page 1 only, columns sized to their content.
        extraProps: { sealFirstPageOnly: true, autoFitColumns: true },
      });
    } catch (err) {
      showErrorToast(err?.message || "Failed to prepare the print PDF");
      setPrinting(false);
    }
  };

  // Print click: generate the barcode record first, then print the sealed PDF.
  const handlePrint = async () => {
    if (printing || reportRows.length === 0) return;
    setPrinting(true);
    printAttemptRef.current = { prevRecord: printView.generatedPrintRecord, sawLoading: false };
    try {
      await printView.generateSummaryBarcode(reportRows, {
        ...printFilters,
        orientation: printView.printOrientation,
      });
    } catch (err) {
      printAttemptRef.current = null;
      setPrinting(false);
      showErrorToast(err?.message || "Failed to generate barcode");
    }
  };

  // Human-readable "Label: value" pairs for the print sheet's Applied Filters box.
  const hasFilterValue = (v) => (Array.isArray(v) ? v.length > 0 : Boolean(v));
  const appliedFilters = (config.fields || [])
    .filter((field) => hasFilterValue(filters[field.key]))
    .map((field) => {
      const options =
        field.type === "select" ? field.options || [] : optionsByType[field.type] || [];
      const labelOf = (val) => {
        const match = options.find((o) => String(o?.value ?? o?.id) === String(val));
        return match?.label ?? match?.name ?? String(val);
      };
      if (Array.isArray(filters[field.key])) {
        const names = filters[field.key].map(labelOf);
        // Keep the print sheet's filter box short when many items are picked.
        const value =
          names.length > 3 ? `${names.slice(0, 3).join(", ")} +${names.length - 3} more` : names.join(", ");
        return { label: field.label, value };
      }
      return { label: field.label, value: labelOf(filters[field.key]) };
    });

  const printFilters = appliedFilters.reduce((acc, f) => {
    acc[f.label] = f.value;
    return acc;
  }, {});

  const renderField = (field) => {
    if (field.type === "date" || field.type === "text") {
      return (
        <div key={field.key} className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            {field.label}
            {field.required ? <span className="text-rose-500"> *</span> : null}
          </label>
          <InputField
            type={field.type === "text" ? "text" : "date"}
            value={filters[field.key] || ""}
            onChange={(e) => updateFilter(field.key, e.target.value)}
            required={field.required}
            placeholder={field.type === "text" ? field.label : undefined}
          />
        </div>
      );
    }

    const options = applyOptionFilters(
      field,
      field.type === "select" ? field.options || [] : optionsByType[field.type] || [],
    );

    if (field.multiple) {
      return (
        <div key={field.key} className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            {field.label}
            {field.required ? <span className="text-rose-500"> *</span> : null}
          </label>
          <MultiSelectField
            placeholder={`Select ${field.label}`}
            options={options}
            value={Array.isArray(filters[field.key]) ? filters[field.key] : []}
            onChange={(vals) => updateFilter(field.key, vals)}
          />
        </div>
      );
    }

    return (
      <div key={field.key} className="space-y-1.5">
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          {field.label}
          {field.required ? <span className="text-rose-500"> *</span> : null}
        </label>
        <SelectField
          placeholder={`Select ${field.label}`}
          options={options}
          value={filters[field.key] || null}
          onChange={(val) => {
            const extracted = val?.value ?? val?.target?.value ?? val ?? "";
            updateFilter(field.key, extracted);
          }}
        />
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/70 md:p-6">
        <div className="mb-5 flex flex-col gap-1 border-b border-slate-100 pb-4 dark:border-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {config.title}
          </h2>
          {config.description ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {config.description}
            </p>
          ) : null}
        </div>

        <form onSubmit={handleSearch} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {config.fields.map(renderField)}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Button
              type="submit"
              text={searching ? "Searching…" : "Search"}
              className="btn-sm bg-teal-600"
              disabled={searching || selectorsLoading}
            />
            <Button
              type="button"
              text="Reset"
              className="btn-sm bg-slate-600"
              onClick={handleReset}
              disabled={searching}
            />
            {showPreview && canPrint && !tableMode ? (
              <Button
                type="button"
                text="Generate Barcode"
                className="btn-sm bg-emerald-600"
                onClick={() => printView.generateSummaryBarcode(reportRows, filters)}
                disabled={printView.printLoading || reportRows.length === 0}
              />
            ) : null}
          </div>
        </form>
      </section>

      {!showPreview && !searching ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900/40">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Set the required filters and click Search
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {tableMode
              ? "The report table will appear here after a successful search."
              : "The PDF print preview will appear here after a successful search. There is no results grid."}
          </p>
        </div>
      ) : null}

      {searching ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900/70">
          <Loading />
        </div>
      ) : null}

      {showPreview && !searching && tableMode ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Report preview
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {summary?.rowCount ?? reportRows.length} row
                {(summary?.rowCount ?? reportRows.length) === 1 ? "" : "s"} loaded
                {reportRows.length === 0 ? " — no matching records for these filters." : "."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {reportRows.length > 0 ? (
                <>
                  <PrintOrientationToggle
                    value={printView.printOrientation}
                    onChange={printView.setPrintOrientation}
                    className=""
                  />
                  <Button
                    type="button"
                    text={
                      printing
                        ? pdfWorker.loading
                          ? `Preparing… ${pdfWorker.progress}%`
                          : "Preparing…"
                        : "Print"
                    }
                    className="btn-sm bg-emerald-600"
                    onClick={handlePrint}
                    disabled={!canPrint || printing || pdfWorker.loading}
                  />
                </>
              ) : null}
              <Button
                type="button"
                text="Hide Preview"
                className="btn-sm bg-slate-500"
                onClick={() => setShowPreview(false)}
              />
            </div>
          </div>

          {reportRows.length === 0 ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-6 py-10 text-center text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100">
              No records found for the selected filters. Adjust filters and search again.
            </div>
          ) : (
            <ReportTablePreview
              columns={config.previewColumns}
              rows={reportRows}
              visibleLabels={visibleLabels}
              onVisibleLabelsChange={setVisibleLabels}
              summaryRowLabel={config.summaryRowLabel}
              cards={summary?.cards || []}
            />
          )}
        </section>
      ) : null}

      {showPreview && !searching && !tableMode ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {showPreview ? (
              <PrintOrientationToggle
                value={printView.printOrientation}
                onChange={printView.setPrintOrientation}
                className=""
              />
            ) : null}
            <div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Print preview
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {summary?.rowCount ?? reportRows.length} row
                {(summary?.rowCount ?? reportRows.length) === 1 ? "" : "s"} loaded
                {reportRows.length === 0
                  ? " — no matching records for these filters."
                  : "."}
              </p>
            </div>
            <Button
              type="button"
              text="Hide Preview"
              className="btn-sm bg-slate-500"
              onClick={() => setShowPreview(false)}
            />
          </div>

          {reportRows.length === 0 ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-6 py-10 text-center text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100">
              No records found for the selected filters. Adjust filters and search again.
            </div>
          ) : (
            <DocumentPdfViewerPanel
              documentType={config.documentType}
              rows={reportRows}
              filters={filters}
              summaryCards={summary?.cards || []}
              printRecord={printView.generatedPrintRecord}
              loading={printView.printLoading}
              fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
              onGenerateBarcode={
                canPrint
                  ? () => printView.generateSummaryBarcode(reportRows, { ...filters, orientation: printView.printOrientation })
                  : undefined
              }
            />
          )}
        </section>
      ) : null}
    </div>
  );
}
