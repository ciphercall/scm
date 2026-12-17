import React, { useState, useEffect, useMemo } from "react";
import { toast } from "react-toastify";
import { InputField, SelectField } from "@/components/ui/FromField";
import ReportCard from "@/pages/reports/ReportCard";
import { useGlobalData } from "@/context/GlobalDataContext";
import MainPrint from "@/pages/reports/qc-receving-reports/print/MainPrint";
import QcReceivingReportService from "@/services/QcReceivingReportService";
import { todayDate } from "@/utils/dateOnly";
import { getErrorMessage } from "@/lib/errorEnvelope";

const reportConfig = {
  quality_assurance: {
    title: "Quality Assurance Report",
    fields: [
      "Company",
      "Sector",
      "Product",
      "Inspector",
      "Inspection Status",
      "From Date",
      "To Date",
    ],
    columns: [
      "Inspection ID",
      "Product Name",
      "Sample Size",
      "Passed Qty",
      "Failed Qty",
      "Inspector",
      "Final Decision",
    ],
  },
  qc_failure_analysis: {
    title: "QC Failure Analysis Report",
    fields: [
      "Company",
      "Product",
      "Failure Reason",
      "Production Line",
      "From Date",
      "To Date",
    ],
    columns: [
      "Failure Log #",
      "Product Reference",
      "Defect Category",
      "Rejected Qty",
      "Cost Impact",
      "Action Plan",
    ],
  },
  quality_performance: {
    title: "Quality Performance Report",
    fields: [
      "Company",
      "Vendor",
      "Sector",
      "Evaluation Period",
      "From Date",
      "To Date",
    ],
    columns: [
      "Vendor Name",
      "Lots Audited",
      "Acceptance Rate (%)",
      "Defect PPM",
      "Response Time",
      "Performance Grade",
    ],
  },
  receipt_accuracy: {
    title: "Receipt Accuracy & Discrepancy Report",
    fields: [
      "Company",
      "PO Number",
      "Vendor",
      "Discrepancy Type",
      "From Date",
      "To Date",
    ],
    columns: [
      "Receipt Code",
      "PO Reference",
      "Item",
      "Challan Qty",
      "Received Qty",
      "Discrepancy Qty",
      "Variance Value",
      "Status",
    ],
  },
};

const qcReceivingReportService = new QcReceivingReportService();

// Static option lists for filter fields that don't come from GlobalDataContext.
// Values line up with the status text the qc_*_view migrations produce.
const STATIC_OPTIONS = {
  quality_assurance: {
    inspection_status: [
      { value: "passed", label: "Passed" },
      { value: "failed", label: "Failed" },
      { value: "partial", label: "Partial" },
      { value: "waived", label: "Waived" },
      { value: "pending", label: "Pending" },
    ],
  },
  receipt_accuracy: {
    discrepancy_type: [
      { value: "shortage", label: "Shortage" },
      { value: "overage", label: "Overage" },
      { value: "matched", label: "Matched" },
    ],
  },
};

// Fields with no natural dropdown source (free-text search on the view)
const FREE_TEXT_FIELDS = ["failure reason", "po number", "inspector"];

export default function QCReportForm({ activeTab }) {
  const {
    fetchData,
    companiesData,
    sectorData,
    productData,
    vendorData,
    loading: contextLoading,
  } = useGlobalData();

  const config = reportConfig[activeTab] || {
    title: "Quality Report",
    fields: [],
    columns: ["Data Column"],
  };

  const [formState, setFormState] = useState({});
  const [showReport, setShowReport] = useState(false);
  const [reportData, setReportData] = useState([]);
  const [landscape, setLandscape] = useState(false);
  const [searching, setSearching] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState({});
  const [barcodeValue, setBarcodeValue] = useState("");

  useEffect(() => {
    fetchData("companies");
    fetchData("sectors");
    fetchData("products");
    fetchData("vendor");

    setShowReport(false);
    setReportData([]);
    setFormState({});
    setBarcodeValue("");
    setVisibleColumns(
      Object.fromEntries((config.columns || []).map((col) => [col, true])),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, fetchData]);

  // Short, fixed-width codes for each tab so the barcode prefix stays compact
  // instead of spelling out the full tab name (e.g. QUALITYASSURANCE -> QA).
  const TAB_CODES = {
    quality_assurance: "QA",
    qc_failure_analysis: "FA",
    quality_performance: "QP",
    receipt_accuracy: "RA",
  };

  // Every generated report gets its own barcode so two prints of the same
  // report (even same tab, same day, same filters) never scan as identical.
  const generateBarcodeValue = () => {
    const now = new Date();
    const stamp = now.toISOString().replace(/[-:T.Z]/g, "").slice(2, 14); // YYMMDDHHMMSS
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const tabCode = TAB_CODES[activeTab] || activeTab.toUpperCase().slice(0, 4);
    return `QC-${tabCode}-${stamp}-${rand}`;
  };

  const toggleColumn = (col) => {
    setVisibleColumns((prev) => ({ ...prev, [col]: prev[col] === false ? true : false }));
  };

  const getOptionsForField = (fieldName) => {
    const norm = fieldName.toLowerCase();
    if (norm.includes("company")) return companiesData || [];
    if (norm.includes("sector") || norm.includes("production line")) return sectorData || [];
    if (norm.includes("product")) return productData || [];
    if (norm.includes("vendor")) return vendorData || [];

    const fieldKey = fieldName.toLowerCase().replace(/\s+/g, "_");
    const staticOptions = STATIC_OPTIONS[activeTab]?.[fieldKey];
    if (staticOptions) return staticOptions;

    return [];
  };

  const handleFieldChange = (fieldKey, value) => {
    setFormState((prev) => ({ ...prev, [fieldKey]: value }));
  };

  // Maps the active tab straight to its backing report endpoint
  const fetchReportRows = async (params) => {
    switch (activeTab) {
      case "quality_assurance":
        return qcReceivingReportService.getQualityAssurance(params);
      case "qc_failure_analysis":
        return qcReceivingReportService.getFailureAnalysis(params);
      case "quality_performance":
        return qcReceivingReportService.getQualityPerformance(params);
      case "receipt_accuracy":
        return qcReceivingReportService.getReceiptAccuracy(params);
      default:
        return [];
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setSearching(true);
    try {
      const rows = await fetchReportRows(formState);
      setReportData(Array.isArray(rows) ? rows : []);
      setBarcodeValue(generateBarcodeValue());
      setShowReport(true);
    } catch (error) {
      console.error("QC receiving report search failed:", error);
      toast.error(getErrorMessage(error, "Failed to load the QC & Receiving report. Please try again."));
      setReportData([]);
      setBarcodeValue("");
      setShowReport(true);
    } finally {
      setSearching(false);
    }
  };

  const handleReset = () => {
    setFormState({});
    setReportData([]);
    setBarcodeValue("");
    setShowReport(false);
  };

  const selectedCompObj = companiesData?.find(
    (c) => String(c.value) === String(formState.company),
  );
  const selectedSectorObj = sectorData?.find(
    (s) => String(s.value) === String(formState.sector),
  );

  // Human-readable summary of whichever filters are currently applied
  const filtersSummary = useMemo(
    () =>
      config.fields
        .map((field) => {
          const fieldKey = field.toLowerCase().replace(/\s+/g, "_");
          const rawValue = formState[fieldKey];
          if (!rawValue) return null;

          if (field.toLowerCase().includes("date")) {
            return { label: field, value: rawValue };
          }

          const options = getOptionsForField(field);
          const match = options.find((o) => String(o.value) === String(rawValue));
          return { label: field, value: match?.label || rawValue };
        })
        .filter(Boolean),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [formState, config.fields, companiesData, sectorData, productData, vendorData],
  );

  const metaPrintInfo = {
    company: selectedCompObj
      ? selectedCompObj.label
      : "Supply Chain",
    sector: selectedSectorObj
      ? `Sector: ${selectedSectorObj.label}`
      : "All Operations Sectors",
    date: formState.from_date || todayDate(),
    title: config.title,
    columns: config.columns,
    activeTab: activeTab,
    filtersSummary,
    barcodeValue,
  };

  return (
    <div className="space-y-6">
      <ReportCard title={config.title} activeTab={activeTab}>
        <form onSubmit={handleSearch} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {config.fields.map((field) => {
              const fieldKey = field.toLowerCase().replace(/\s+/g, "_");
              const normField = field.toLowerCase();

              if (normField.includes("date")) {
                return (
                  <div key={field} className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-gray-400">
                      {field}
                    </label>
                    <InputField
                      type="date"
                      value={formState[fieldKey] || ""}
                      onChange={(e) =>
                        handleFieldChange(fieldKey, e.target.value)
                      }
                      className="focus:ring-emerald-200"
                    />
                  </div>
                );
              }

              // "Evaluation Period" has no backing column on the view yet — skip it
              if (normField.includes("period")) {
                return null;
              }

              const options = getOptionsForField(field);
              const isFreeText = FREE_TEXT_FIELDS.some((f) => normField.includes(f));

              if (isFreeText && options.length === 0) {
                return (
                  <div key={field} className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-gray-400">
                      {field}
                    </label>
                    <InputField
                      type="text"
                      value={formState[fieldKey] || ""}
                      onChange={(e) =>
                        handleFieldChange(fieldKey, e.target.value)
                      }
                      placeholder={`Enter ${field}`}
                      className="focus:ring-emerald-200"
                    />
                  </div>
                );
              }

              return (
                <div key={field} className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-gray-400">
                    {field}
                  </label>
                  <SelectField
                    placeholder={`Select ${field}`}
                    options={options}
                    value={formState[fieldKey] || ""}
                    onChange={(e) =>
                      handleFieldChange(
                        fieldKey,
                        e?.target ? e.target.value : e,
                      )
                    }
                    className="focus:ring-emerald-200"
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={searching}
              className="rounded-md bg-emerald-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {searching ? "Searching..." : "Search"}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-md bg-slate-700 px-5 py-2 text-sm font-medium text-gray-200 transition hover:bg-slate-600"
            >
              Reset
            </button>
          </div>
        </form>
      </ReportCard>

      {/* --- Print-style Preview / Print panel --- */}
      {showReport && (
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4 shadow-xl">
          {searching || contextLoading ? (
            <div className="py-10 text-center text-gray-400">
              Loading QC & Receiving Matrices...
            </div>
          ) : (
            <MainPrint
              data={reportData}
              selectedSector={metaPrintInfo}
              poweredBy="qc_receiving"
              landscape={landscape}
              setLandscape={setLandscape}
              visibleColumns={visibleColumns}
              onToggleColumn={toggleColumn}
            />
          )}
        </div>
      )}
    </div>
  );
}