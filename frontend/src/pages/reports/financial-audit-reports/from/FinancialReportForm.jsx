import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { InputField, SelectField } from "@/components/ui/FromField";
import Button from "@/components/ui/Button";
import Loading from "@/components/Loading";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import { useGlobalData } from "@/context/GlobalDataContext";
import FinancialAuditReportService from "@/services/FinancialAuditReportService";
import AuthorizationService from "@/services/AuthorizationService";
import permissions from "@/constant/permissions";
import { showErrorToast, showInfoToast } from "@/utils/sweetAlertToast";
import {
  FINANCIAL_AUDIT_REPORT_CONFIG,
  emptyFiltersForTab,
} from "@/pages/reports/financial-audit-reports/config";

const reportService = new FinancialAuditReportService();
const authorizationService = new AuthorizationService();

function preparePrintRows(rows = []) {
  return (rows || []).map((row, index) => ({
    ...row,
    id:
      row.id ??
      row.invoiceId ??
      row.productId ??
      row.projectId ??
      row.vendorId ??
      index + 1,
  }));
}

export default function FinancialReportForm({ activeTab }) {
  const config = FINANCIAL_AUDIT_REPORT_CONFIG[activeTab];
  const user = useSelector((state) => state.auth.user);
  const canPrint = authorizationService.canRender(
    [permissions.scmReport.print],
    user?.permissions || [],
  );

  const {
    fetchData,
    companiesData,
    vendorData,
    productData,
    sectorData,
    loading: selectorsLoading,
  } = useGlobalData();

  const [filters, setFilters] = useState(() => emptyFiltersForTab(activeTab));
  const [showPreview, setShowPreview] = useState(false);
  const [reportRows, setReportRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [searching, setSearching] = useState(false);

  const printView = useDocumentPrintView(config.documentType, {
    canPrint: Boolean(canPrint),
  });

  useEffect(() => {
    fetchData("companies");
    fetchData("vendor");
    fetchData("products");
    fetchData("sectors");
  }, [fetchData]);

  useEffect(() => {
    setFilters(emptyFiltersForTab(activeTab));
    setShowPreview(false);
    setReportRows([]);
    setSummary(null);
    printView.closeSummaryView?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only on tab change
  }, [activeTab]);

  const optionsByType = useMemo(
    () => ({
      company: companiesData || [],
      vendor: vendorData || [],
      product: productData || [],
      sector: sectorData || [],
    }),
    [companiesData, vendorData, productData, sectorData],
  );

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value ?? "" }));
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
      const payload = await reportService.getReport(activeTab, {
        companyId: filters.companyId || undefined,
        vendorId: filters.vendorId || undefined,
        productId: filters.productId || undefined,
        sectorId: filters.sectorId || undefined,
        asOfDate: filters.asOfDate || undefined,
        fromDate: filters.fromDate || undefined,
        toDate: filters.toDate || undefined,
        status: filters.status || undefined,
        documentType: filters.documentType || undefined,
        noteType: filters.noteType || undefined,
      });

      const rows = Array.isArray(payload?.rows) ? payload.rows : [];
      setReportRows(preparePrintRows(rows));
      setSummary(payload?.summary || { rowCount: rows.length });
      setShowPreview(true);
    } catch (err) {
      setShowPreview(false);
      setReportRows([]);
      setSummary(null);
      showErrorToast(
        reportService.getErrorMessage?.(err, "Failed to generate financial audit report") ||
          err?.response?.data?.message ||
          err?.message ||
          "Failed to generate financial audit report",
      );
    } finally {
      setSearching(false);
    }
  };

  const handleReset = () => {
    setFilters(emptyFiltersForTab(activeTab));
    setShowPreview(false);
    setReportRows([]);
    setSummary(null);
  };

  const renderField = (field) => {
    if (field.type === "date") {
      return (
        <div key={field.key} className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            {field.label}
            {field.required ? <span className="text-rose-500"> *</span> : null}
          </label>
          <InputField
            type="date"
            value={filters[field.key] || ""}
            onChange={(e) => updateFilter(field.key, e.target.value)}
            required={field.required}
          />
        </div>
      );
    }

    const options =
      field.type === "select"
        ? field.options || []
        : optionsByType[field.type] || [];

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
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {config.description}
          </p>
        </div>

        <form onSubmit={handleSearch} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {config.fields.map(renderField)}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Button
              type="submit"
              text={searching ? "Generating…" : "Generate Preview"}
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
            {showPreview && canPrint ? (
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
            Set the required filters and click Generate Preview
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            The PDF print preview will appear here after a successful search.
          </p>
        </div>
      ) : null}

      {searching ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900/70">
          <Loading />
        </div>
      ) : null}

      {showPreview && !searching ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {printView.showPrintView !== false ? (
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
                {reportRows.length === 0 ? " — no matching records for these filters." : "."}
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
              No compliance records found for the selected filters. Adjust filters and generate again.
            </div>
          ) : null}

          {/* PDF print preview (same DocumentPdfViewerPanel pattern as Product Request / GRN). No results grid. */}
          {reportRows.length > 0 ? (
            <DocumentPdfViewerPanel
              documentType={config.documentType}
              rows={reportRows}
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
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
