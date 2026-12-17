import React, { useState, useEffect, useRef } from "react";
import { InputField, SelectField } from "@/components/ui/FromField";
import ReportCard from "@/pages/reports/ReportCard";
import { useGlobalData } from "@/context/GlobalDataContext";
import ProductionMainPrint from "@/pages/reports/production-reports/print/ProductionMainPrint";
import ProductionReportCharts from "@/pages/reports/production-reports/print/ProductionReportCharts";
import ProductionReportService from "@/services/ProductionReportChartService";
import { todayDate } from "@/utils/dateOnly";
import { fmtMoney, fmtValue, varianceClass } from "@/pages/reports/production-reports/utils/format";

const productionReportService = new ProductionReportService();

// ---------------------------------------------------------------- options

const GROUPS = [
  { value: "all", label: "All" },
  { value: "feed", label: "Feed" },
  { value: "other", label: "Other" },
];

const OUTPUT_STATUS = [
  { value: "posted", label: "Posted" },
  { value: "draft", label: "Draft" },
  { value: "cancelled", label: "Cancelled" },
  { value: "reversed", label: "Reversed" },
  { value: "all", label: "All statuses" },
];

// ⚠ Work order status values: confirm against your work_orders.status values.
const WORK_ORDER_STATUS = [
  { value: "draft", label: "Draft" },
  { value: "approved", label: "Approved" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const EXCEPTION_TYPES = [
  { value: "all", label: "All types" },
  { value: "cancelled_output", label: "Cancelled output" },
  { value: "reversed_output", label: "Reversed output" },
  { value: "cancelled_work_order", label: "Cancelled work order" },
  { value: "rejected_quantity", label: "Rejected quantity" },
];

// One entry per filter field. `param` is the query-string name the API expects.
const FIELD_DEFS = {
  company: { label: "Company", param: "companyId", kind: "company" },
  sector: { label: "Produced At", param: "sectorId", kind: "options", optionKey: "sector" },
  destinationSector: { label: "Stored In", param: "destinationSectorId", kind: "options", optionKey: "destinationSector" },
  product: { label: "Finished Product", param: "productId", kind: "options", optionKey: "product" },
  status: { label: "Status", param: "status", kind: "status" },
  material: { label: "Material", param: "materialSearch", kind: "text", placeholder: "Type a material name" },
  labour: { label: "Labour", param: "labourSearch", kind: "text", placeholder: "Type a labour name or ID" },
  exceptionType: { label: "Type", param: "exceptionType", kind: "exceptionType" },
  fromDate: { label: "From Date", param: "fromDate", kind: "date" },
  toDate: { label: "To Date", param: "toDate", kind: "date" },
};

const LOOKUP_FIELDS = ["sector", "destinationSector", "product"];

// Per-tab setup. `qtyTotals` = quantity columns that are safe to add up in the totals row.
const TAB_CONFIG = {
  register: {
    title: "Production",
    description: "Every production output with batch, quantity and cost.",
    fields: ["company", "sector", "destinationSector", "product", "status", "fromDate", "toDate"],
    statusOptions: OUTPUT_STATUS,
    qtyTotals: ["goodQty", "rejectQty", "reworkQty"],
  },
  work_orders: {
    title: "Work Order Summary",
    description: "Planned vs produced quantity, delays and cost for each work order.",
    fields: ["company", "sector", "product", "status", "fromDate", "toDate"],
    statusOptions: WORK_ORDER_STATUS,
    qtyTotals: ["plannedQty", "completedQty", "rejectedQty", "reworkedQty"],
  },
  material_consumption: {
    title: "Raw Material Consumption",
    description: "Required, issued, consumed and returned material for each work order, with cost.",
    fields: ["company", "sector", "product", "material", "status", "fromDate", "toDate"],
    statusOptions: WORK_ORDER_STATUS,
    qtyTotals: [],
    groupBy: [
      { value: "", label: "Item detail" },
      { value: "material", label: "By material" },
      { value: "product", label: "By finished product" },
      { value: "work_order", label: "By work order" },
      { value: "sector", label: "By sector" },
      { value: "month", label: "By month" },
      { value: "batches", label: "Stock batch detail (FIFO)" },
    ],
  },
  extra_material: {
    title: "Extra Material Usage",
    description: "Material added to a work order beyond its recipe (BOM), with reason and cost.",
    fields: ["company", "sector", "product", "material", "fromDate", "toDate"],
    qtyTotals: [],
    groupBy: [
      { value: "", label: "Item detail" },
      { value: "work_order", label: "By work order" },
      { value: "material", label: "By material" },
      { value: "user", label: "By user" },
    ],
  },
  labour_cost: {
    title: "Labour Cost",
    description: "Labour amount for each production output.",
    fields: ["company", "sector", "product", "labour", "fromDate", "toDate"],
    qtyTotals: ["goodQty"],
    groupBy: [
      { value: "", label: "Output detail" },
      { value: "labour", label: "By labour" },
      { value: "product", label: "By product" },
      { value: "month", label: "By month" },
    ],
  },
  cost_analysis: {
    title: "Production Cost Analysis",
    description: "Standard (recipe) cost against actual cost, with over / (under) amounts.",
    fields: ["company", "sector", "product", "status", "fromDate", "toDate"],
    statusOptions: WORK_ORDER_STATUS,
    qtyTotals: ["plannedQty", "completedQty"],
    groupBy: [
      { value: "", label: "Work order detail" },
      { value: "product", label: "By product" },
      { value: "sector", label: "By sector" },
      { value: "month", label: "By month" },
    ],
  },
  yield_loss: {
    title: "Yield & Loss",
    description: "Good, rejected and rework quantity with wastage and by-products.",
    fields: ["company", "sector", "product", "status", "fromDate", "toDate"],
    statusOptions: WORK_ORDER_STATUS,
    qtyTotals: ["completedQty", "rejectedQty", "reworkedQty"],
  },
  exceptions: {
    title: "Cancelled / Rejected / Reversed",
    description: "Cancelled and reversed outputs, cancelled work orders and rejected quantity, with reasons.",
    fields: ["company", "sector", "product", "exceptionType", "fromDate", "toDate"],
    qtyTotals: [],
  },
};

const monthStart = () => `${todayDate().slice(0, 8)}01`;
const defaultFormState = () => ({ fromDate: monthStart(), toDate: todayDate() });

// ----------------------------------------------------- small UI components

// Self-contained type-to-filter dropdown (same approach as the procurement form).
function FilterSearchableSelect({ options, value, onChange, placeholder, loading }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) setOpen(false);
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

function Segmented({ options, value, onChange }) {
  return (
    <div className="inline-flex overflow-hidden rounded-md border border-slate-700">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={`px-4 py-1.5 text-sm font-medium transition ${
            value === opt.value ? "bg-orange-600 text-white" : "bg-slate-800 text-gray-300 hover:bg-slate-700"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function SummaryCards({ cards }) {
  if (!cards?.length) return null;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      {cards.map((card) => (
        <div key={card.key} className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{card.label}</div>
          <div className={`mt-1 text-lg font-bold ${varianceClass(card.key, card.value) || "text-gray-100"}`}>
            {card.type === "money" ? fmtMoney(card.value, { symbol: true }) : fmtValue(card.type, card.value)}
          </div>
        </div>
      ))}
    </div>
  );
}

// --------------------------------------------------------------- main form

export default function ProductionReportForm({ activeTab }) {
  const { fetchData, companiesData, loading: contextLoading } = useGlobalData();

  const config = TAB_CONFIG[activeTab] || TAB_CONFIG.register;

  const [formState, setFormState] = useState(defaultFormState);
  const [group, setGroup] = useState("all");
  const [groupBy, setGroupBy] = useState("");
  const [viewMode, setViewMode] = useState("table"); // "table" | "chart": both read the same rows
  const [landscape, setLandscape] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null); // { rows, summary, columns, tab, filtersSummary, barcodeValue, ... }
  const [visibleColumns, setVisibleColumns] = useState({});

  const [lookup, setLookup] = useState({});
  const [lookupLoading, setLookupLoading] = useState(false);

  useEffect(() => {
    fetchData("companies");
  }, [fetchData]);

  // New tab -> clean slate
  useEffect(() => {
    setResult(null);
    setError("");
    setFormState(defaultFormState());
    setGroupBy("");
    setViewMode("table");
    setVisibleColumns({});
  }, [activeTab]);

  // Sector / product dropdowns: only values that really exist in production data.
  useEffect(() => {
    let cancelled = false;
    setLookupLoading(true);
    Promise.all(
      LOOKUP_FIELDS.map((field) =>
        productionReportService.getFilterOptions("register", field).catch((err) => {
          console.error(`Failed to load ${field} options:`, err);
          return [];
        }),
      ),
    )
      .then((lists) => {
        if (!cancelled) setLookup(Object.fromEntries(LOOKUP_FIELDS.map((f, i) => [f, lists[i]])));
      })
      .finally(() => {
        if (!cancelled) setLookupLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const getOptions = (fieldKey) => {
    const def = FIELD_DEFS[fieldKey];
    if (def.kind === "company") return companiesData || [];
    if (def.kind === "options") return lookup[def.optionKey] || [];
    if (def.kind === "status") return config.statusOptions || [];
    if (def.kind === "exceptionType") return EXCEPTION_TYPES;
    return [];
  };

  const setField = (fieldKey, value) => setFormState((prev) => ({ ...prev, [fieldKey]: value }));

  const toggleColumn = (key) =>
    setVisibleColumns((prev) => ({ ...prev, [key]: prev[key] === false ? true : false }));

  // Short unique code printed as a barcode on every report run.
  const generateBarcodeValue = (tab) => {
    const stamp = new Date().toISOString().replace(/[-:T.Z]/g, "").slice(2, 14);
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `PROD-${tab.toUpperCase().slice(0, 4)}-${stamp}-${rand}`;
  };

  const buildFiltersSummary = () => {
    const items = [{ label: "Group", value: GROUPS.find((g) => g.value === group)?.label || "All" }];
    config.fields.forEach((fieldKey) => {
      const def = FIELD_DEFS[fieldKey];
      const raw = formState[fieldKey];
      if (!raw) return;
      if (def.kind === "date" || def.kind === "text") {
        items.push({ label: def.label, value: raw });
        return;
      }
      const match = getOptions(fieldKey).find((o) => String(o.value) === String(raw));
      items.push({ label: def.label, value: match?.label || raw });
    });
    if (groupBy) {
      items.push({ label: "View", value: config.groupBy?.find((g) => g.value === groupBy)?.label || groupBy });
    }
    return items;
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (!formState.fromDate || !formState.toDate) {
      setError("Please choose both From Date and To Date.");
      return;
    }
    if (formState.fromDate > formState.toDate) {
      setError("From Date cannot be after To Date.");
      return;
    }
    setError("");

    // "Stock batch detail" is a separate backend report, not a group-by.
    const effectiveTab = activeTab === "material_consumption" && groupBy === "batches" ? "material_batches" : activeTab;

    const params = { productionGroup: group };
    config.fields.forEach((fieldKey) => {
      const def = FIELD_DEFS[fieldKey];
      params[def.param] = formState[fieldKey];
    });
    if (groupBy && groupBy !== "batches") params.groupBy = groupBy;

    setSearching(true);
    try {
      const data = await productionReportService.getReport(effectiveTab, params);
      setVisibleColumns(Object.fromEntries(data.columns.map((c) => [c.key, true])));
      setResult({
        ...data,
        tab: effectiveTab,
        filtersSummary: buildFiltersSummary(),
        barcodeValue: generateBarcodeValue(effectiveTab),
        sectorLabel: getOptions("sector").find((o) => String(o.value) === String(formState.sector))?.label,
        companyLabel: (companiesData || []).find((c) => String(c.value) === String(formState.company))?.label,
        titleSuffix: groupBy ? config.groupBy?.find((g) => g.value === groupBy)?.label : "",
      });
    } catch (err) {
      console.error("Production report search failed:", err);
      setResult(null);
      setError(err?.response?.data?.message || "Could not load the report. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  const handleReset = () => {
    setFormState(defaultFormState());
    setGroup("all");
    setGroupBy("");
    setResult(null);
    setError("");
  };

  // Plain-language notices shown above the report and printed with it.
  const notes = [];
  if (result?.summary?.truncated) {
    notes.push("Showing the first 2,000 rows. Narrow the date range to see the rest.");
  }
  if (result?.summary?.labourCostBasis === "total") {
    notes.push("Labour amount is shown as saved on each output.");
  }
  if (result?.summary?.labourCostBasis === "rate_per_unit") {
    notes.push("Labour amount = labour rate × good quantity.");
  }

  const meta = result && {
    title: result.titleSuffix ? `${config.title}: ${result.titleSuffix}` : config.title,
    description: config.description,
    company: result.companyLabel || "Supply Chain",
    sector: result.sectorLabel ? `Sector: ${result.sectorLabel}` : "All Production Sectors",
    date: todayDate(),
    columns: result.columns,
    activeTab: result.tab,
    filtersSummary: result.filtersSummary,
    barcodeValue: result.barcodeValue,
    cards: result.summary?.cards || [],
    notes,
    qtyTotals: config.qtyTotals,
    topCostDrivers: result.summary?.topCostDrivers || [],
  };

  // Excel-friendly export of exactly what is on screen (visible columns, same rows).
  const exportCsv = () => {
    if (!result) return;
    const cols = result.columns.filter((c) => visibleColumns[c.key] !== false);
    const esc = (v) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      cols.map((c) => esc(c.label)).join(","),
      ...result.rows.map((r) => cols.map((c) => esc(r[c.key])).join(",")),
    ];
    const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${meta.title}-${todayDate()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <ReportCard title={config.title} activeTab={activeTab}>
        <p className="mb-4 text-xs text-gray-400">{config.description}</p>

        <div className="mb-4 flex items-center gap-3">
          <span className="text-xs font-semibold text-gray-400">Production Group</span>
          <Segmented options={GROUPS} value={group} onChange={setGroup} />
        </div>

        <form onSubmit={handleSearch} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {config.fields.map((fieldKey) => {
              const def = FIELD_DEFS[fieldKey];
              const value = formState[fieldKey] || "";

              return (
                <div key={fieldKey} className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-gray-400">{def.label}</label>

                  {def.kind === "date" && (
                    <InputField
                      type="date"
                      value={value}
                      onChange={(e) => setField(fieldKey, e.target.value)}
                      className="focus:ring-orange-200"
                    />
                  )}

                  {def.kind === "text" && (
                    <InputField
                      type="text"
                      value={value}
                      placeholder={def.placeholder}
                      onChange={(e) => setField(fieldKey, e.target.value)}
                      className="focus:ring-orange-200"
                    />
                  )}

                  {def.kind === "options" && (
                    <FilterSearchableSelect
                      options={getOptions(fieldKey)}
                      value={value}
                      onChange={(v) => setField(fieldKey, v)}
                      placeholder={`Search ${def.label}`}
                      loading={lookupLoading}
                    />
                  )}

                  {["company", "status", "exceptionType"].includes(def.kind) && (
                    <SelectField
                      placeholder={`Select ${def.label}`}
                      options={getOptions(fieldKey)}
                      value={value}
                      onChange={(e) => setField(fieldKey, e?.target ? e.target.value : e)}
                      className="focus:ring-orange-200"
                    />
                  )}
                </div>
              );
            })}

            {config.groupBy && (
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-gray-400">View</label>
                <SelectField
                  placeholder="Select view"
                  options={config.groupBy}
                  value={groupBy}
                  onChange={(e) => setGroupBy(e?.target ? e.target.value : e)}
                  className="focus:ring-orange-200"
                />
              </div>
            )}
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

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

      {/* --- Result panel: summary + table (print preview) or chart --- */}
      {(searching || result) && (
        <div className="space-y-4 rounded-lg border border-slate-800 bg-slate-900 p-4 shadow-xl">
          {searching || contextLoading ? (
            <div className="py-10 text-center text-gray-400">Loading production figures...</div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Segmented
                  options={[
                    { value: "table", label: "Table" },
                    { value: "chart", label: "Chart" },
                  ]}
                  value={viewMode}
                  onChange={setViewMode}
                />
                <button
                  type="button"
                  onClick={exportCsv}
                  className="rounded-md bg-slate-700 px-4 py-1.5 text-sm font-medium text-gray-200 transition hover:bg-slate-600"
                >
                  Export to Excel (CSV)
                </button>
              </div>

              {notes.length > 0 && (
                <div className="space-y-0.5 rounded-md border border-amber-900/50 bg-amber-950/30 px-3 py-2 text-xs text-amber-300">
                  {notes.map((n) => (
                    <p key={n}>{n}</p>
                  ))}
                </div>
              )}

              {viewMode === "chart" ? (
                <div className="space-y-4">
                  <SummaryCards cards={result.summary?.cards} />
                  <ProductionReportCharts
                    tab={result.tab}
                    rows={result.rows}
                    topCostDrivers={result.summary?.topCostDrivers || []}
                  />
                </div>
              ) : (
                <ProductionMainPrint
                  data={result.rows}
                  selectedSector={meta}
                  landscape={landscape}
                  setLandscape={setLandscape}
                  visibleColumns={visibleColumns}
                  onToggleColumn={toggleColumn}
                />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
