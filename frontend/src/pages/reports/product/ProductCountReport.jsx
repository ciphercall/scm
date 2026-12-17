import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { toDateOnly } from "@/utils/dateOnly";
import { InputField, SelectField } from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext";
import ProductReportService from "@/services/ProductReportService";
import CategoryService from "@/services/CategoryService";
import BrandService from "@/services/BrandService";
import SectorService from "@/services/SectorService";
import UomGroupService from "@/services/UomGroupService";
import ProductCountReportPrint from "./ProductCountReportPrint";


const productReportService = new ProductReportService();
const categoryService = new CategoryService();
const brandService = new BrandService();
const sectorService = new SectorService();
const uomGroupService = new UomGroupService();

const GROUP_OPTIONS = [
  { label: "Category Tree", value: "category" },
  { label: "Brand", value: "brand" },
  { label: "UOM Group", value: "uomGroup" },
  { label: "Sector", value: "sector" },
];

const STATUS_OPTIONS = [
  { label: "All Statuses", value: "" },
  { label: "Available", value: "available" },
  { label: "Recheck", value: "quarantine" },
  { label: "In Repair", value: "in_repair" },
  { label: "Warranty Hold", value: "warranty_hold" },
  { label: "Expiring Soon", value: "expiring" },
  { label: "Expired", value: "expired" },
];


const REFINE_CONFIG = {
  category: { key: "categoryId", label: "Category" },
  brand: { key: "brandId", label: "Brand" },
  uomGroup: { key: "uomGroupId", label: "UOM Group" },
};

const EMPTY_FILTERS = {
  company: "",
  sector: "",
  group_by: "category",
  refine_value: "",
  status: "",
  search: "",
  from_date: "",
  to_date: "",
};

const EMPTY_TOTALS = {
  count: 0,
  baseValue: 0,
  stockValue: 0,
  availableQty: 0,
  inCustodyQty: 0,
  quarantineQty: 0,
  inRepairQty: 0,
  warrantyHoldQty: 0,
  goodQty: 0,
  usedQty: 0,
  expiringQty: 0,
  expiredQty: 0,
};

function collectAllGroupKeys(nodes, acc = []) {
  nodes.forEach((n) => {
    if (n.type !== "product") {
      acc.push(n.key);
      if (n.children) collectAllGroupKeys(n.children, acc);
    }
  });
  return acc;
}

function flattenTree(nodes, depth = 0, acc = []) {
  nodes.forEach((n) => {
    if (n.type === "product") {
      acc.push({ ...n, depth, isGroup: false });
    } else {
      acc.push({ ...n.totals, key: n.key, label: n.label, depth, isGroup: true });
      if (n.children) flattenTree(n.children, depth + 1, acc);
    }
  });
  return acc;
}

function fmtValue(n) {
  return Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtQty(n) {
  return Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
}


function toOptions(list) {
  return (list || []).map((item) => ({
    label: item.label ?? item.name ?? item.subCategoryName ?? String(item.value ?? item.id ?? ""),
    value: item.value ?? item.id,
  }));
}


const GROUP_DIVIDER = "border-l-2 border-slate-300 dark:border-slate-600";

export default function ProductCountReport() {
  
  const { fetchData, companiesData } = useGlobalData();

  const [categoryOptions, setCategoryOptions] = useState([]);
  const [brandOptions, setBrandOptions] = useState([]);
  const [sectorOptions, setSectorOptions] = useState([]);
  const [uomGroupOptions, setUomGroupOptions] = useState([]);

  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);
  const [tree, setTree] = useState([]);
  const [grandTotal, setGrandTotal] = useState(EMPTY_TOTALS);
  const [asOfDate, setAsOfDate] = useState(null);
  const [expanded, setExpanded] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const printRef = useRef(null);
  const printFn = useReactToPrint({
    contentRef: printRef,
    documentTitle: "Product-Count-Report",
  });

  useEffect(() => {
    fetchData("companies");
  }, [fetchData]);

  // Fetch dropdown options directly from their real services.
  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        const [categories, brands, sectors, uomGroups] = await Promise.all([
          categoryService.getSelector(),
          brandService.getSelector(),
          sectorService.getSectorFilterList(),
          uomGroupService.getSelector(),
        ]);
        if (!mounted) return;
        setCategoryOptions(toOptions(categories));
        setBrandOptions(toOptions(brands));
        setSectorOptions(toOptions(sectors));
        setUomGroupOptions(toOptions(uomGroups));
      } catch (e) {
        console.error("Failed to load report filter dropdown options", e);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const fetchReport = useCallback(async (f) => {
    setLoading(true);
    setError(null);
    try {
      const refineConfig = REFINE_CONFIG[f.group_by];
      const payload = await productReportService.getProductCountReport({
        groupBy: f.group_by,
        search: f.search,
        companyId: f.company,
        sectorId: f.sector,
        status: f.status,
        from: f.from_date,
        to: f.to_date,
        ...(refineConfig ? { [refineConfig.key]: f.refine_value } : {}),
      });
      setTree(payload.tree || []);
      setGrandTotal(payload.grandTotal || EMPTY_TOTALS);
      setAsOfDate(payload.asOfDate || null);
      setExpanded(new Set());
    } catch (e) {
      setError(e?.response?.data?.message || "Failed to load report");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReport(appliedFilters);
  }, [appliedFilters, fetchReport]);

  const handleGroupByChange = (value) => {
    setFilters((s) => ({ ...s, group_by: value, refine_value: "" }));
  };

  const handleFieldChange = (fieldKey, value) => setFilters((s) => ({ ...s, [fieldKey]: value }));

  const handleSubmit = (e) => {
    e?.preventDefault?.();
    setAppliedFilters(filters);
  };

  const handleReset = () => {
    setFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
  };

  const toggle = (key) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const expandAll = () => setExpanded(new Set(collectAllGroupKeys(tree)));
  const collapseAll = () => setExpanded(new Set());

  const groupLabel = useMemo(
    () => GROUP_OPTIONS.find((g) => g.value === appliedFilters.group_by)?.label || "Category Tree",
    [appliedFilters.group_by]
  );

  const activeRefineConfig = REFINE_CONFIG[filters.group_by];
  const refineOptions =
    filters.group_by === "category" ? categoryOptions : filters.group_by === "brand" ? brandOptions : uomGroupOptions;

  const printRows = useMemo(() => flattenTree(tree), [tree]);
  const filtersSummary = useMemo(() => {
    const parts = [];
    if (appliedFilters.from_date || appliedFilters.to_date) {
      parts.push(`Period: ${appliedFilters.from_date || "—"} to ${appliedFilters.to_date || "—"}`);
    }
    if (appliedFilters.status) {
      parts.push(`Status: ${STATUS_OPTIONS.find((s) => s.value === appliedFilters.status)?.label}`);
    }
    if (appliedFilters.search) parts.push(`Search: "${appliedFilters.search}"`);
    return parts.join("  |  ");
  }, [appliedFilters]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50 transition-colors duration-300">
      <div className="w-full px-4 py-8 md:px-6 space-y-6">
        {/* Header */}
        <header className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-orange-600 dark:text-orange-400">
              Inventory Reports
            </span>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight md:text-3xl">
              Product Count Report
            </h1>
          </div>
          <button
            type="button"
            onClick={printFn}
            className="rounded-md bg-slate-800 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600"
          >
            🖨 Print Report
          </button>
        </header>

        {/* ---------- Filter bar ---------- */}
        <div className="rounded-2xl border border-orange-200/60 bg-orange-50/20 p-6 shadow-sm dark:border-orange-900/40 dark:bg-slate-900/60 md:p-8 backdrop-blur-xs">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Company</label>
                <SelectField
                  placeholder="Select Company"
                  options={companiesData || []}
                  value={filters.company}
                  onChange={(e) => handleFieldChange("company", e?.target ? e.target.value : e)}
                  className="focus:ring-orange-200"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Sector</label>
                <SelectField
                  placeholder="Select Sector"
                  options={sectorOptions}
                  value={filters.sector}
                  onChange={(e) => handleFieldChange("sector", e?.target ? e.target.value : e)}
                  className="focus:ring-orange-200"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Group By</label>
                <SelectField
                  placeholder="Select Grouping"
                  options={GROUP_OPTIONS}
                  value={filters.group_by}
                  onChange={(e) => handleGroupByChange(e?.target ? e.target.value : e)}
                  className="focus:ring-orange-200"
                />
              </div>

              {/* Drill-down field: swaps to match whatever grouping is selected */}
              {activeRefineConfig && (
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {activeRefineConfig.label}
                  </label>
                  <SelectField
                    placeholder={`Select ${activeRefineConfig.label}`}
                    options={refineOptions}
                    value={filters.refine_value}
                    onChange={(e) => handleFieldChange("refine_value", e?.target ? e.target.value : e)}
                    className="focus:ring-orange-200"
                  />
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Stock Status</label>
                <SelectField
                  placeholder="All Statuses"
                  options={STATUS_OPTIONS}
                  value={filters.status}
                  onChange={(e) => handleFieldChange("status", e?.target ? e.target.value : e)}
                  className="focus:ring-orange-200"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Search</label>
                <InputField
                  type="text"
                  placeholder="Product, category, brand..."
                  value={filters.search}
                  onChange={(e) => handleFieldChange("search", e.target.value)}
                  className="focus:ring-orange-200"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">From Date</label>
                <InputField
                  type="date"
                  value={filters.from_date}
                  onChange={(e) => handleFieldChange("from_date", e.target.value)}
                  className="focus:ring-orange-200"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">To Date</label>
                <InputField
                  type="date"
                  value={filters.to_date}
                  onChange={(e) => handleFieldChange("to_date", e.target.value)}
                  className="focus:ring-orange-200"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                className="rounded-md bg-orange-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-orange-700"
              >
                Search
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="rounded-md bg-slate-700 px-5 py-2 text-sm font-medium text-gray-200 transition hover:bg-slate-600"
              >
                Reset
              </button>

              <div className="flex gap-3 ml-auto text-xs">
                <button type="button" onClick={expandAll} className="text-orange-600 dark:text-orange-400 hover:underline">
                  Expand All
                </button>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <button type="button" onClick={collapseAll} className="text-orange-600 dark:text-orange-400 hover:underline">
                  Collapse All
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* ---------- Report ---------- */}
        <div className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between flex-wrap gap-1">
            <div>
              <span className="text-xs font-semibold uppercase tracking-widest text-orange-600 dark:text-orange-400">
                Product Count Report
              </span>
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Product Count &amp; Valuation by {groupLabel}
              </h3>
            </div>
            {asOfDate && (
              <span className="text-xs text-slate-400 dark:text-slate-500">
                Stock as of: {toDateOnly(asOfDate)}
              </span>
            )}
          </div>

          {error && <div className="text-rose-600 dark:text-rose-400 text-sm text-center py-3">{error}</div>}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 dark:bg-slate-800 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th rowSpan={2} className="px-4 py-2 min-w-[260px] align-bottom">{groupLabel}</th>
                  <th rowSpan={2} className={`px-4 py-2 text-right w-24 align-bottom ${GROUP_DIVIDER}`}>Count</th>
                  <th colSpan={2} className={`px-4 py-1 text-center border-b border-slate-200 dark:border-slate-700 ${GROUP_DIVIDER}`}>
                    Valuation
                  </th>
                  <th colSpan={5} className={`px-4 py-1 text-center border-b border-slate-200 dark:border-slate-700 ${GROUP_DIVIDER}`}>
                    Status (Qty)
                  </th>
                  <th colSpan={2} className={`px-4 py-1 text-center border-b border-slate-200 dark:border-slate-700 ${GROUP_DIVIDER}`}>
                    Condition (Qty)
                  </th>
                  <th colSpan={2} className={`px-4 py-1 text-center border-b border-slate-200 dark:border-slate-700 ${GROUP_DIVIDER}`}>
                    Expiry (Qty)
                  </th>
                </tr>
                <tr className="text-[10px]">
                  <th className={`px-3 py-1.5 text-right ${GROUP_DIVIDER}`}>Base Value</th>
                  <th className="px-3 py-1.5 text-right">Stock Value</th>
                  <th className={`px-3 py-1.5 text-right ${GROUP_DIVIDER}`}>Available</th>
                  <th className="px-3 py-1.5 text-right">In Custody</th>
                  <th className="px-3 py-1.5 text-right">Recheck</th>
                  <th className="px-3 py-1.5 text-right">In Repair</th>
                  <th className="px-3 py-1.5 text-right">Warranty Hold</th>
                  <th className={`px-3 py-1.5 text-right ${GROUP_DIVIDER}`}>Good</th>
                  <th className="px-3 py-1.5 text-right">Used (Custody)</th>
                  <th className={`px-3 py-1.5 text-right ${GROUP_DIVIDER}`}>Expiring</th>
                  <th className="px-3 py-1.5 text-right">Expired</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={13} className="py-10 text-center text-slate-400 dark:text-slate-500">
                      Loading report...
                    </td>
                  </tr>
                ) : tree.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="py-10 text-center font-medium text-slate-400 dark:text-slate-500">
                      ⚠️ No data found matching selection.
                    </td>
                  </tr>
                ) : (
                  tree.map((node) => (
                    <TreeRows key={node.key} node={node} depth={0} expanded={expanded} onToggle={toggle} />
                  ))
                )}
              </tbody>
              {tree.length > 0 && (
                <tfoot>
                  <tr className="bg-orange-50 dark:bg-orange-950/40 font-semibold border-t border-slate-200 dark:border-slate-800">
                    <td className="px-4 py-3">Grand Total</td>
                    <td className={`px-4 py-3 text-right ${GROUP_DIVIDER}`}>{grandTotal.count}</td>
                    <td className={`px-3 py-3 text-right ${GROUP_DIVIDER}`}>{fmtValue(grandTotal.baseValue)}</td>
                    <td className="px-3 py-3 text-right">{fmtValue(grandTotal.stockValue)}</td>
                    <td className={`px-3 py-3 text-right ${GROUP_DIVIDER}`}>{fmtQty(grandTotal.availableQty)}</td>
                    <td className="px-3 py-3 text-right">{fmtQty(grandTotal.inCustodyQty)}</td>
                    <td className="px-3 py-3 text-right">{fmtQty(grandTotal.quarantineQty)}</td>
                    <td className="px-3 py-3 text-right">{fmtQty(grandTotal.inRepairQty)}</td>
                    <td className="px-3 py-3 text-right">{fmtQty(grandTotal.warrantyHoldQty)}</td>
                    <td className={`px-3 py-3 text-right ${GROUP_DIVIDER}`}>{fmtQty(grandTotal.goodQty)}</td>
                    <td className="px-3 py-3 text-right">{fmtQty(grandTotal.usedQty)}</td>
                    <td className={`px-3 py-3 text-right ${GROUP_DIVIDER}`}>{fmtQty(grandTotal.expiringQty)}</td>
                    <td className="px-3 py-3 text-right">{fmtQty(grandTotal.expiredQty)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>

      {/* Hidden printable version */}
      <div style={{ display: "none" }}>
        <ProductCountReportPrint
          ref={printRef}
          rows={printRows}
          groupLabel={groupLabel}
          asOfDate={asOfDate}
          filtersSummary={filtersSummary}
        />
      </div>
    </div>
  );
}

function TreeRows({ node, depth, expanded, onToggle }) {
  if (node.type === "product") {
    return (
      <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
        <td className="px-4 py-2 text-slate-600 dark:text-slate-300" style={{ paddingLeft: `${16 + depth * 20}px` }}>
          {node.label}
        </td>
        <td className={`px-4 py-2 text-right text-slate-600 dark:text-slate-300 ${GROUP_DIVIDER}`}>1</td>
        <Cells row={node} />
      </tr>
    );
  }

  const isOpen = expanded.has(node.key);
  const isGroupRoot = ["category", "brand", "uomGroup", "sector"].includes(node.type);
  const rowBg = isGroupRoot ? "bg-orange-50/60 dark:bg-orange-950/20" : "bg-white dark:bg-slate-900";

  return (
    <>
      <tr className={`${rowBg} font-medium transition`}>
        <td
          className="px-4 py-2 cursor-pointer select-none flex items-center gap-1.5 text-slate-800 dark:text-slate-100"
          style={{ paddingLeft: `${16 + depth * 20}px` }}
          onClick={() => onToggle(node.key)}
        >
          <span className="inline-block w-3 text-orange-500 dark:text-orange-400">{isOpen ? "▼" : "▶"}</span>
          {node.label}
        </td>
        <td className={`px-4 py-2 text-right text-slate-800 dark:text-slate-100 ${GROUP_DIVIDER}`}>{node.totals.count}</td>
        <Cells row={node.totals} />
      </tr>
      {isOpen &&
        node.children?.map((child) => (
          <TreeRows key={child.key} node={child} depth={depth + 1} expanded={expanded} onToggle={onToggle} />
        ))}
    </>
  );
}

function Cells({ row }) {
  return (
    <>
      <td className={`px-3 py-2 text-right text-slate-600 dark:text-slate-300 ${GROUP_DIVIDER}`}>{fmtValue(row.baseValue)}</td>
      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">{fmtValue(row.stockValue)}</td>
      <td className={`px-3 py-2 text-right text-slate-600 dark:text-slate-300 ${GROUP_DIVIDER}`}>{fmtQty(row.availableQty)}</td>
      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">{fmtQty(row.inCustodyQty)}</td>
      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">{fmtQty(row.quarantineQty)}</td>
      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">{fmtQty(row.inRepairQty)}</td>
      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">{fmtQty(row.warrantyHoldQty)}</td>
      <td className={`px-3 py-2 text-right text-slate-600 dark:text-slate-300 ${GROUP_DIVIDER}`}>{fmtQty(row.goodQty)}</td>
      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">{fmtQty(row.usedQty)}</td>
      <td className={`px-3 py-2 text-right ${GROUP_DIVIDER} ${row.expiringQty > 0 ? "text-amber-600 dark:text-amber-400 font-medium" : "text-slate-600 dark:text-slate-300"}`}>
        {fmtQty(row.expiringQty)}
      </td>
      <td className={`px-3 py-2 text-right ${row.expiredQty > 0 ? "text-rose-600 dark:text-rose-400 font-medium" : "text-slate-600 dark:text-slate-300"}`}>
        {fmtQty(row.expiredQty)}
      </td>
    </>
  );
}
