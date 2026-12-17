import React, { useState, useEffect, useMemo, useRef } from "react";
import { InputField, SelectField } from "@/components/ui/FromField";
import ReportCard from "@/pages/reports/ReportCard";
import { useGlobalData } from "@/context/GlobalDataContext";
import MainPrint from "@/pages/reports/procurement-reports/print/MainPrint";
import ProcurementReportService from "@/services/ProcurementReportService";
import UserService from "@/services/UserService";
import { todayDate } from "@/utils/dateOnly";

const reportConfig = {
  pr_po_cycle: {
    title: "PR to PO Cycle & Progress",
    fields: [
      "Company",
      "Department",
      "Requester",
      "PO Number",
      "PR Number",
      "Status",
      "From Date",
      "To Date",
    ],
    columns: [
      "PR Number",
      "PO Number",
      "Department",
      "Requester",
      "Requisition Date",
      "PO Amount",
      "Status",
    ],
  },
  quotation_comparison: {
    title: "Quotation Comparison Report",
    fields: [
      "Company",
      "Vendor",
      "Quotation No",
      "PR Number",
      "Comparison Status",
      "From Date",
      "To Date",
    ],
    columns: [
      "Quotation No",
      "PR Number",
      "Vendor Name",
      "Total Items",
      "Items",
      "Quoted Value",
      "Evaluation Status",
    ],
  },
  outstanding_po: {
    title: "Outstanding & Overdue PO",
    fields: [
      "Company",
      "Vendor",
      "PO Number",
      "PO Status",
      "Due Status",
      "From Date",
      "To Date",
    ],
    columns: [
      "PO Number",
      "Vendor Name",
      "Order Date",
      "Delivery Due Date",
      "Ordered Value",
      "Overdue Days",
      "Status",
    ],
  },
  pr_aging: {
    title: "PR Aging Report",
    fields: [
      "Company",
      "Department",
      "PR Number",
      "Age Bucket",
      "Status",
      "From Date",
      "To Date",
    ],
    columns: [
      "PR Number",
      "Department",
      "Date Created",
      "Pending Days",
      "Current Handler",
      "Age Bucket",
      "Status",
    ],
  },
};

const procurementReportService = new ProcurementReportService();
const userService = new UserService();

// Static option lists for filter fields that don't come from GlobalDataContext.
// Values line up with the status text the procurement_*_view migrations produce.
const STATIC_OPTIONS = {
  pr_po_cycle: {
    status: [
      { value: "PR Pending", label: "PR Pending" },
      { value: "PO Draft", label: "PO Draft" },
      { value: "PO Submitted", label: "PO Submitted" },
      { value: "PO Approved", label: "PO Approved" },
      { value: "PO Sent", label: "PO Sent" },
      { value: "Completed", label: "Completed" },
      { value: "Cancelled", label: "Cancelled" },
    ],
  },
  quotation_comparison: {
    comparison_status: [
      { value: "Recommended", label: "Recommended" },
      { value: "Draft", label: "Draft" },
      { value: "Submitted", label: "Submitted" },
      { value: "Selected", label: "Selected" },
      { value: "Rejected", label: "Rejected" },
    ],
  },
  outstanding_po: {
    po_status: [
      { value: "approved", label: "Approved" },
      { value: "sent", label: "Sent" },
      { value: "acknowledged", label: "Acknowledged" },
      { value: "submitted", label: "Submitted" },
    ],
    due_status: [
      { value: "overdue", label: "Overdue" },
      { value: "upcoming", label: "Upcoming / On Track" },
    ],
  },
  pr_aging: {
    age_bucket: [
      { value: "0-2 Days", label: "0-2 Days" },
      { value: "3-7 Days", label: "3-7 Days" },
      { value: "8-15 Days", label: "8-15 Days" },
      { value: "15+ Days", label: "15+ Days" },
    ],
    status: [
      { value: "draft", label: "Draft" },
      { value: "submitted", label: "Submitted" },
      { value: "approved", label: "Approved" },
    ],
  },
};

// Fields that can't be satisfied by GlobalDataContext or STATIC_OPTIONS —
// they need a real, dynamically-fetched value list.
// "users"  -> shared UserService.getSelector() list (same set for every tab)
// "report" -> ProcurementReportService.getFilterOptions(activeTab, field), a
//             distinct-values lookup against the same Postgres view the
//             report itself queries, so the dropdown only ever shows values
//             that actually exist.
const DYNAMIC_FIELDS = {
  pr_po_cycle: { requester: "users", po_number: "report", pr_number: "report" },
  quotation_comparison: { pr_number: "report", quotation_no: "report" },
  outstanding_po: { po_number: "report" },
  pr_aging: { pr_number: "report" },
};

// Lightweight, self-contained searchable combobox (type-to-filter over an
// already-loaded option list). Kept local to this file rather than assuming
// a shared SearchableSelect component's prop signature.
function FilterSearchableSelect({ options, value, onChange, placeholder, loading }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const safeOptions = Array.isArray(options) ? options : [];
  const selected = safeOptions.find((o) => String(o.value) === String(value));
  const filtered = query
    ? safeOptions.filter((o) => String(o.label ?? "").toLowerCase().includes(query.toLowerCase()))
    : safeOptions;

  return (
    <div className="relative" ref={containerRef}>
      <input
        type="text"
        className="w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
        placeholder={loading ? "Loading..." : placeholder}
        value={open ? query : selected?.label || ""}
        disabled={loading}
        onChange={(e) => {
          setQuery(e.target.value);
          if (!open) setOpen(true);
        }}
        onFocus={() => {
          setQuery("");
          setOpen(true);
        }}
      />

      {selected && !open && (
        <button
          type="button"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-200"
          onClick={() => onChange("")}
          aria-label="Clear selection"
        >
          ×
        </button>
      )}

      {open && !loading && (
        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-slate-700 bg-slate-800 text-sm shadow-lg">
          {filtered.length === 0 ? (
            <li className="px-3 py-2 italic text-gray-500">No matches</li>
          ) : (
            filtered.map((opt) => (
              <li
                key={opt.value}
                className={`cursor-pointer px-3 py-2 hover:bg-slate-700 ${
                  String(opt.value) === String(value) ? "bg-slate-700 text-orange-400" : "text-gray-100"
                }`}
                onClick={() => {
                  onChange(opt.value);
                  setQuery("");
                  setOpen(false);
                }}
              >
                {opt.label}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

export default function ProcurementReportForm({ activeTab }) {
  const { fetchData, companiesData, departmentsData, vendorData, loading: contextLoading } =
    useGlobalData();

  const config = reportConfig[activeTab] || {
    title: "Procurement Report",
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

  // Dynamic dropdown data: shared users list + per-tab report-derived lists.
  const [usersOptions, setUsersOptions] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [reportFieldOptions, setReportFieldOptions] = useState({}); // { [tab]: { [field]: [...] } }
  const [reportOptionsLoading, setReportOptionsLoading] = useState(false);

  useEffect(() => {
    fetchData("companies");
    fetchData("department");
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

  // Shared users list for the "Requester" field — fetched once, reused across tabs.
  useEffect(() => {
    let cancelled = false;
    setUsersLoading(true);
    userService
      .getSelector()
      .then((list) => {
        if (cancelled) return;
        setUsersOptions(
          Array.isArray(list)
            ? list.map((u) => ({
                value: u.value ?? u.id,
                label: u.label ?? u.name ?? u.employeeName ?? u.username ?? String(u.value ?? u.id),
              }))
            : [],
        );
      })
      .catch((error) => {
        console.error("Failed to load users for Requester filter:", error);
        if (!cancelled) setUsersOptions([]);
      })
      .finally(() => {
        if (!cancelled) setUsersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Per-tab report-derived option lists (PR Number / PO Number / Quotation No) —
  // distinct real values pulled from the same view the report itself queries.
  useEffect(() => {
    const fieldsForTab = DYNAMIC_FIELDS[activeTab] || {};
    const reportFields = Object.entries(fieldsForTab)
      .filter(([, source]) => source === "report")
      .map(([field]) => field);

    if (reportFields.length === 0) return;

    let cancelled = false;
    setReportOptionsLoading(true);

    Promise.all(
      reportFields.map((field) =>
        procurementReportService
          .getFilterOptions(activeTab, field)
          .catch((error) => {
            console.error(`Failed to load ${field} options for ${activeTab}:`, error);
            return [];
          }),
      ),
    )
      .then((results) => {
        if (cancelled) return;
        setReportFieldOptions((prev) => ({
          ...prev,
          [activeTab]: Object.fromEntries(reportFields.map((field, idx) => [field, results[idx]])),
        }));
      })
      .finally(() => {
        if (!cancelled) setReportOptionsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  // Short, fixed-width codes for each tab so the barcode prefix stays compact
  // instead of spelling out the full tab name.
  const TAB_CODES = {
    pr_po_cycle: "PRPO",
    quotation_comparison: "QUOT",
    outstanding_po: "OPO",
    pr_aging: "PRAG",
  };

  // Every generated report gets its own barcode so two prints of the same
  // report (even same tab, same day, same filters) never scan as identical.
  const generateBarcodeValue = () => {
    const now = new Date();
    const stamp = now.toISOString().replace(/[-:T.Z]/g, "").slice(2, 14); // YYMMDDHHMMSS
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const tabCode = TAB_CODES[activeTab] || activeTab.toUpperCase().slice(0, 4);
    return `PROC-${tabCode}-${stamp}-${rand}`;
  };

  const toggleColumn = (col) => {
    setVisibleColumns((prev) => ({ ...prev, [col]: prev[col] === false ? true : false }));
  };

  const getOptionsForField = (fieldName) => {
    const norm = fieldName.toLowerCase();
    if (norm.includes("company")) return companiesData || [];
    if (norm.includes("department")) return departmentsData || [];
    if (norm.includes("vendor")) return vendorData || [];

    const fieldKey = fieldName.toLowerCase().replace(/\s+/g, "_");

    const dynamicSource = DYNAMIC_FIELDS[activeTab]?.[fieldKey];
    if (dynamicSource === "users") return usersOptions;
    if (dynamicSource === "report") return reportFieldOptions[activeTab]?.[fieldKey] || [];

    const staticOptions = STATIC_OPTIONS[activeTab]?.[fieldKey];
    if (staticOptions) return staticOptions;

    return [];
  };

  const isDynamicField = (fieldKey) => Boolean(DYNAMIC_FIELDS[activeTab]?.[fieldKey]);

  const isFieldLoading = (fieldKey) => {
    const source = DYNAMIC_FIELDS[activeTab]?.[fieldKey];
    if (source === "users") return usersLoading;
    if (source === "report") return reportOptionsLoading;
    return false;
  };

  const handleFieldChange = (fieldKey, value) => {
    setFormState((prev) => ({ ...prev, [fieldKey]: value }));
  };

  // Maps the active tab straight to its backing report endpoint
  const fetchReportRows = async (params) => {
    switch (activeTab) {
      case "pr_po_cycle":
        return procurementReportService.getPrPoCycle(params);
      case "quotation_comparison":
        return procurementReportService.getQuotationComparison(params);
      case "outstanding_po":
        return procurementReportService.getOutstandingPo(params);
      case "pr_aging":
        return procurementReportService.getPrAging(params);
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
      console.error("Procurement report search failed:", error);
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
  const selectedDeptObj = departmentsData?.find(
    (d) => String(d.value) === String(formState.department),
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
    [formState, config.fields, companiesData, departmentsData, vendorData, usersOptions, reportFieldOptions],
  );

  const metaPrintInfo = {
    company: selectedCompObj
      ? selectedCompObj.label
      : "Supply Chain",
    sector: selectedDeptObj
      ? `Department: ${selectedDeptObj.label}`
      : "All Operations Departments",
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

              if (field.toLowerCase().includes("date")) {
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
                      className="focus:ring-orange-200"
                    />
                  </div>
                );
              }

              if (isDynamicField(fieldKey)) {
                return (
                  <div key={field} className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-gray-400">
                      {field}
                    </label>
                    <FilterSearchableSelect
                      options={getOptionsForField(field)}
                      value={formState[fieldKey] || ""}
                      onChange={(value) => handleFieldChange(fieldKey, value)}
                      placeholder={`Search ${field}`}
                      loading={isFieldLoading(fieldKey)}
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
                    options={getOptionsForField(field)}
                    value={formState[fieldKey] || ""}
                    onChange={(e) =>
                      handleFieldChange(
                        fieldKey,
                        e?.target ? e.target.value : e,
                      )
                    }
                    className="focus:ring-orange-200"
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={searching}
              className="rounded-md bg-orange-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-orange-700 disabled:opacity-60"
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
              Loading Procurement Matrices...
            </div>
          ) : (
            <MainPrint
              data={reportData}
              selectedSector={metaPrintInfo}
              poweredBy="procurement"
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