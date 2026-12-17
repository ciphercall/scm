import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmAttributionCell,
  ScmPageHeader,
  ScmFilterBar,
  ScmDataTable,
  ScmStatusBadge,
  SCM_DEFAULT_PAGE_SIZE,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import BomService from "@/services/BomService";
import { Icon } from "@iconify/react";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import { toDateOnly } from "@/utils/dateOnly";
import ScmSearchableSelect from "@/components/scm/ScmSearchableSelect";

const BOM_TYPE_OPTIONS = ["manufacturing", "assembly", "kit", "phantom", "template"];
const BOM_CATEGORY_OPTIONS = ["Finished Feed", "Engineering", "General", "Wood Works", "Interior"];

const BOM_TYPE_SELECT_OPTIONS = BOM_TYPE_OPTIONS.map((opt) => ({
  value: opt,
  label: opt.charAt(0).toUpperCase() + opt.slice(1),
}));

const BOM_CATEGORY_SELECT_OPTIONS = BOM_CATEGORY_OPTIONS.map((opt) => ({
  value: opt,
  label: opt,
}));

const BOM_STATUS_SELECT_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "pending_approval", label: "Pending Approval" },
  { value: "approved", label: "Approved" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const bomService = BomService.forScope("feed"); // Finished Feed category only

const PRINT_BOM_WITH_DETAILS_KEY = "scm:bom:print-with-details";

function renderProductFilterOption(option) {
  const productName = option?.productName || option?.name || option?.label || "Unknown Product";
  const productCode = option?.productCode || option?.productIdLabel || option?.code || "";
  const categoryName = option?.categoryName || option?.category?.name || "";
  const subCategoryName =
    option?.subCategoryName || option?.subCategory?.subCategoryName || option?.subCategory?.name || "";

  return (
    <div className="min-w-0 py-0.5">
      <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
        {productName}
      </div>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
        {productCode && (
          <span className="font-semibold text-sky-600 dark:text-sky-400">Code: {productCode}</span>
        )}
        {categoryName && (
          <span className="font-medium text-violet-600 dark:text-violet-400">Category: {categoryName}</span>
        )}
        {subCategoryName && (
          <span className="font-medium text-amber-600 dark:text-amber-400">
            Subcategory: {subCategoryName}
          </span>
        )}
      </div>
    </div>
  );
}

function DetailStat({ label, value, bold }) {
  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>
      <div className={`mt-0.5 text-sm ${bold ? "font-semibold" : "font-medium"} text-slate-700 dark:text-slate-200 capitalize`}>
        {value ?? "—"}
      </div>
    </div>
  );
}

export default function FeedBomIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);

  // Product hierarchy (Category / Sub-Category / Child-Category / Product) filters.
  // live: false -> selections only take effect once "Apply Filters" is clicked.
  const hierarchyFilters = useProductHierarchyFilters({ live: false });

  // Individual filter inputs (draft values, not yet applied)
  const [bomNoInput, setBomNoInput] = useState("");
  const [bomTypeInput, setBomTypeInput] = useState("");
  const [bomCategoryInput, setBomCategoryInput] = useState("");
  const [statusInput, setStatusInput] = useState("");
  const [startDateInput, setStartDateInput] = useState("");
  const [endDateInput, setEndDateInput] = useState("");

  // Applied filter values — only updated when the user clicks "Apply Filters".
  const [appliedFilters, setAppliedFilters] = useState({
    bomNo: "",
    bomType: "",
    bomCategory: "",
    status: "",
    startDate: "",
    endDate: "",
  });

  // Options for the searchable "BOM No" filter dropdown — loaded once, independent
  // of the current page/filters, so the full set of BOM codes is searchable.
  const [bomNoOptions, setBomNoOptions] = useState([]);
  const [bomProductOptions, setBomProductOptions] = useState([]);

const productFilterOptions = useMemo(() => {
  const hasHierarchy =
    hierarchyFilters.categoryId ||
    hierarchyFilters.subCategoryId ||
    hierarchyFilters.childCategoryId;

  const source = hasHierarchy
    ? hierarchyFilters.productOptions || []
    : [...(hierarchyFilters.productOptions || []), ...bomProductOptions];

  const unique = new Map();
  source.forEach((option) => {
    if (option?.value != null && option.value !== "") {
      unique.set(String(option.value), option);
    }
  });
  return Array.from(unique.values());
}, [
  bomProductOptions,
  hierarchyFilters.productOptions,
  hierarchyFilters.categoryId,
  hierarchyFilters.subCategoryId,
  hierarchyFilters.childCategoryId,
]);

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.bom.feed],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.bom.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.bom.update],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.bom.print],
    user?.permissions || [],
  );
  
  const canViewPrice = authorizationService.canRender(
    [permissions.bom.viewPrice],
    user?.permissions || [],
  );

  const canViewSecretName = authorizationService.canRender(
    [permissions.bom.viewSecretName],
    user?.permissions || [],
  );
  // Page-wide toggle: on by default for permitted users, so secret-coded products show their
  // secretCode until a permitted user explicitly reveals the real productName.
  const [revealSecretNames, setRevealSecretNames] = useState(true);
  // Expanded-row components: "desc" = highest qty first, "asc" = lowest qty first.
  const [qtySortOrder, setQtySortOrder] = useState("name");
  const printView = useScmSummaryPrint("bom_summary_report", {
    canPrint,
    buildListParams: () => ({ ...queryParams, withItems: 1 }),
    fetchListPage: (params) => bomService.getAll(params),
  });
  const [tableSyncing, setTableSyncing] = useState(false);

  // Combined server-side query params: product hierarchy + individual filters.
  // Nothing here is auto-applied on keystroke — appliedFilters (and the hierarchy
  // hook's applied state) only change when the user clicks "Apply Filters".
  const queryParams = useMemo(
    () => ({
      ...hierarchyFilters.queryParams,
      bomNo: appliedFilters.bomNo || undefined,
      bomType: appliedFilters.bomType || undefined,
      bomCategory: appliedFilters.bomCategory || undefined,
      status: appliedFilters.status || undefined,
      startDate: appliedFilters.startDate || undefined,
      endDate: appliedFilters.endDate || undefined,
    }),
    [hierarchyFilters.queryParams, appliedFilters],
  );

  useEffect(() => {
    if (!canRead) {
      return;
    }

    let active = true;

    async function loadBomNoOptions() {
      try {
        const rows = await bomService.getSelector({ limit: 10000 });
        if (!active) return;

        const seen = new Set();
        const seenProducts = new Set();
        const productOpts = [];
        const opts = rows.reduce((acc, item) => {
          const code = item?.bomNo;
          if (code && !seen.has(code)) {
            seen.add(code);
            const details = [item?.productName, item?.version ? `v${item.version}` : ""]
              .filter(Boolean)
              .join(" — ");
            acc.push({ value: code, label: details ? `${code} — ${details}` : code });
          }

          const productId = item?.productId;
          if (productId != null && !seenProducts.has(String(productId))) {
            seenProducts.add(String(productId));
            const productLabel = [item?.productName, item?.productCode]
              .filter(Boolean)
              .join(" — ");
            productOpts.push({
              value: String(productId),
              label: productLabel || `Product #${productId}`,
              productName: item?.productName || `Product #${productId}`,
              productCode: item?.productCode || "",
              categoryName: item?.categoryName || "",
              subCategoryName: item?.subCategoryName || "",
            });
          }
          return acc;
        }, []);

        setBomNoOptions(opts);
        setBomProductOptions(productOpts);
      } catch (err) {
        console.error("Failed to load BOM No options", err);
      }
    }

    loadBomNoOptions();

    return () => {
      active = false;
    };
  }, [canRead]);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadRecords() {
      setLoading(true);
      setError("");

      try {
        const response = await bomService.getAll({ page, limit: perPage, withItems: canViewPrice ? 1 : 0, ...queryParams });

        if (active) {
          setRecords(response.items || []);
          setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
        }
      } catch (loadError) {
        if (active) {
          setError(
            bomService.getErrorMessage(
              loadError,
              "Failed to load BOM records.",
            ),
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadRecords();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canRead, canViewPrice, page, perPage, hierarchyFilters.appliedKey, appliedFilters]);

  async function syncBomRecords() {
    setTableSyncing(true);
    setError("");

    try {
      const response = await bomService.getAll({ page, limit: perPage, withItems: canViewPrice ? 1 : 0, ...queryParams });
      setRecords(response.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    } catch (loadError) {
      setError(
        bomService.getErrorMessage(loadError, "Failed to refresh BOM records."),
      );
    } finally {
      setTableSyncing(false);
    }
  }

  // Only fires on explicit user action — this is the "no auto search" gate.
  const applyFilters = () => {
    hierarchyFilters.apply();
    setAppliedFilters({
      bomNo: bomNoInput.trim(),
      bomType: bomTypeInput,
      bomCategory: bomCategoryInput,
      status: statusInput,
      startDate: startDateInput,
      endDate: endDateInput,
    });
    setPage(1);
  };

  const resetFilters = () => {
    hierarchyFilters.reset();
    setBomNoInput("");
    setBomTypeInput("");
    setBomCategoryInput("");
    setStatusInput("");
    setStartDateInput("");
    setEndDateInput("");
    setAppliedFilters({
      bomNo: "",
      bomType: "",
      bomCategory: "",
      status: "",
      startDate: "",
      endDate: "",
    });
    setPage(1);
  };

  // Status Update Handlers

  const ACTION_MAP = {
    submit: "submit",
    approve: "approve",
    activate: "activate",
    deactivate: "deactivate",
  };

  const STATUS_OPTIONS = [
    { label: "Submit BOM", value: "submit" },
    { label: "Approve BOM", value: "approve" },
    { label: "Activate BOM", value: "activate" },
    { label: "Deactivate BOM", value: "deactivate" },
  ];

  const TRANSITION_RULES = {
    draft: ["submit"],
    pending_approval: ["approve"],
    approved: ["activate"],
    active: ["deactivate"],
    inactive: ["activate"],
  };

  const steps = [
    { key: "draft", label: "Draft" },
    { key: "pending_approval", label: "Pending Approval" },
    { key: "approved", label: "Approved" },
    { key: "active", label: "Active" },
    { key: "inactive", label: "Inactive" },
  ];

  const handleReload = () => {
    syncBomRecords();
  };

  const [selectedForStatus, setSelectedForStatus] = useState(null);

  const [expandedBomIds, setExpandedBomIds] = useState(() => new Set());

  const [printWithDetails, setPrintWithDetails] = useState(() => {
    if (typeof window === "undefined") {
      return false;
    }
    try {
      return window.localStorage.getItem(PRINT_BOM_WITH_DETAILS_KEY) === "true";
    } catch {
      return false;
    }
  });

  const handlePrintWithDetailsChange = (event) => {
    const next = event.target.checked;
    setPrintWithDetails(next);
    try {
      window.localStorage.setItem(PRINT_BOM_WITH_DETAILS_KEY, String(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleRowExpandToggled = (expanded, row) => {
    setExpandedBomIds((prev) => {
      const next = new Set(prev);
      const rowId = row?.id;
      if (rowId === undefined || rowId === null) return prev;
      if (expanded) {
        next.add(String(rowId));
      } else {
        next.delete(String(rowId));
      }
      return next;
    });
  };

  const printExpandedBomIds = useMemo(
    () =>
      printWithDetails
        ? new Set(
            (printView.printRows.length ? printView.printRows : records).map(
              (row) => String(row.id),
            ),
          )
        : expandedBomIds,
    [records, expandedBomIds, printWithDetails, printView.printRows],
  );

  // Expandable row state (must be declared before any callback that reads it).
  const [expandedData, setExpandedData] = useState({});
  const [loadingExpand, setLoadingExpand] = useState({});

  const handleBomSinglePrint = useCallback(
    async (row) => {
      if (!canPrint || !row) {
        return;
      }

      const cached = expandedData[row.id];
      let fullRecord = cached?.data || cached || null;

      if (!fullRecord || !Array.isArray(fullRecord?.items)) {
        try {
          fullRecord = await bomService.getOne(row.id);
          setExpandedData((prev) => ({
            ...prev,
            [row.id]: fullRecord,
          }));
        } catch (err) {
          console.error("Failed to load BOM details for print", err);
          toast.error("Failed to load BOM details for print.");
          return;
        }
      }

      // canViewPrice is threaded through as part of the print `config` —
      // BomSinglePrint reads it as config?.canViewPrice (same pattern it
      // already uses for config?.viewMode) to hide cost/price data for
      // users without the bom.viewPrice permission.
      printView.openSinglePreview(fullRecord, { viewMode: "both", canViewPrice });
    },
    [canPrint, canViewPrice, expandedData, printView],
  );

  // Match the Work Order secret-name behaviour exactly:
  // - non-secret product: show its normal product name
  // - secret-coded product + toggle OFF: show secretCode
  // - secret-coded product + permitted toggle ON: show real productName
  const resolveProductName = (product, fallbackName) => {
    if (!product?.isSecretCode) {
      return fallbackName || product?.productName || "Unknown Product";
    }
    if (canViewSecretName && revealSecretNames) {
      return product?.productName || fallbackName || "Unknown Product";
    }
    return product?.secretCode || "Secret-coded product";
  };

  const finishedProductName = (record) =>
    resolveProductName(
      record?.product,
      record?.product?.productName || record?.productName || record?.product?.name || "",
    );
  const finishedProductCode = (record) =>
    record?.product?.productId || record?.productCode || record?.product?.code || "";

  // Filtering (category/sub/child/product, bomNo, bomType, bomCategory, date range)
  // now happens server-side via queryParams, so the table renders `records` as-is.

  const loadBomDetails = async (id) => {
    if (expandedData[id]) return;

    setLoadingExpand((prev) => ({ ...prev, [id]: true }));

    try {
      const res = await bomService.getOne(id);

      setExpandedData((prev) => ({
        ...prev,
        [id]: res,
      }));
    } catch (err) {
      console.error("Failed to load BOM details", err);
    } finally {
      setLoadingExpand((prev) => ({ ...prev, [id]: false }));
    }
  };

  const formatDate = (value) => toDateOnly(value);

  const formatMoney = (value) => `৳${Number(value || 0).toLocaleString()}`;

  const formatUnitPrice = (totalCost, outputQty) => {
    const qty = Number(outputQty || 0);
    const total = Number(totalCost || 0);
    const perUnit = qty > 0 ? total / qty : 0;
    return perUnit.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const BomExpandedRow = ({ data }) => {
    const full = expandedData[data.id];
    const loading = loadingExpand[data.id];

    const record = full?.data || full || {};
    const itemSortName = (item) =>
      resolveProductName(
        item.product,
        item.product?.productName || item.productName || `Product #${item.productId}`,
      );
    const items = [...(record.items || [])].sort((a, b) => {
      if (qtySortOrder === "name") {
        // Alphabetical by the name actually shown (secret-coded products sort by their secretCode while masked).
        return itemSortName(a).localeCompare(itemSortName(b), undefined, { numeric: true, sensitivity: "base" });
      }
      const diff = (Number(a.quantity) || 0) - (Number(b.quantity) || 0);
      return qtySortOrder === "desc" ? -diff : diff;
    });
    const productName = finishedProductName(record) || finishedProductName(data) || data.name;
    const productCode = finishedProductCode(record) || finishedProductCode(data);
    const outputQtyNum = Number(record.outputQty ?? data.outputQty ?? 0);
    const totalCostNum = Number(record.totalCost ?? data.totalCost ?? 0);
    const runningTotalCostNum = items.reduce((sum, item) => {
      const runningUnitCost = Number(item.product?.basePrice || 0);
      const quantityWithScrap = Number(item.quantityWithScrap || item.quantity || 0);
      return sum + (runningUnitCost * quantityWithScrap);
    }, 0);
    const perUnitCost = outputQtyNum > 0 ? totalCostNum / outputQtyNum : 0;
    const runningPerUnitCost = outputQtyNum > 0 ? runningTotalCostNum / outputQtyNum : 0;

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        {/*  HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {productName || "BOM Details"}
              {productCode ? (
                <span className="ml-2 text-xs font-normal text-slate-400">{productCode}</span>
              ) : null}
            </div>
            <div className="text-xs text-slate-500">
              {record.bomNo || data.code} • {record.name || data.name} {record.version ? `• v${record.version}` : ""}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {record.bomCategory && (
              <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                {record.bomCategory}
              </span>
            )}
            {record.bomType && (
              <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-medium capitalize text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                {record.bomType}
              </span>
            )}
            <div className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              {items.length} Items
            </div>
          </div>
        </div>

        {loading ? (
          <div className="py-6 text-center text-sm text-slate-400">Loading BOM details...</div>
        ) : (
          <>
            {/* SUMMARY STATS */}
            <div className="grid grid-cols-2 gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700 sm:grid-cols-3 lg:grid-cols-6">
              <DetailStat label="Output" value={`${Number(record.outputQty ?? data.outputQty ?? 0)} ${record.outputUom || data.outputUom || ""}`} />
              <DetailStat label="Expected Yield" value={`${Number(record.expectedYield ?? 0)}%`} />
              <DetailStat label="Scrap Rate" value={`${Number(record.scrapRate ?? 0)}%`} />
              <DetailStat label="Standard Hours" value={record.standardHours ?? "—"} />
              <DetailStat label="Overhead Rate" value={record.overheadRate ?? "—"} />
              <DetailStat label="Status" value={record.status || data.status || "—"} />
              <DetailStat label="Effective From" value={formatDate(record.effectiveFrom)} />
              <DetailStat label="Effective To" value={record.effectiveTo ? formatDate(record.effectiveTo) : "Open"} />
              {canViewPrice && <DetailStat label="Material Cost" value={formatMoney(record.materialCost)} />}
              {canViewPrice && <DetailStat label="Labor Cost" value={formatMoney(record.laborCost)} />}
              {canViewPrice && <DetailStat label="Overhead Cost" value={formatMoney(record.overheadCost)} />}
              {canViewPrice && <DetailStat label="Total Cost" value={formatMoney(record.totalCost ?? data.totalCost)} bold />}
              {canViewPrice && <DetailStat label="Per Unit Cost" value={formatMoney(perUnitCost)} />}
              {canViewPrice && <DetailStat label="Running Per Unit Cost" value={formatMoney(runningPerUnitCost)} />}
            </div>

            {(record.description || record.remarks) && (
              <div className="grid gap-3 border-b border-slate-200 px-4 py-3 text-xs dark:border-slate-700 sm:grid-cols-2">
                {record.description && (
                  <div>
                    <div className="mb-0.5 font-semibold uppercase tracking-wide text-slate-400">Description</div>
                    <div className="text-slate-600 dark:text-slate-300">{record.description}</div>
                  </div>
                )}
                {record.remarks && (
                  <div>
                    <div className="mb-0.5 font-semibold uppercase tracking-wide text-slate-400">Remarks</div>
                    <div className="text-slate-600 dark:text-slate-300">{record.remarks}</div>
                  </div>
                )}
              </div>
            )}

            {/*  ITEMS TABLE */}
            <div className="overflow-x-auto p-4">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <Th className="max-w-none text-left">Component</Th>
                    <Th className="text-left">Code</Th>
                    <Th>Qty</Th>
                    <Th>Scrap %</Th>
                    <Th>Qty w/ Scrap</Th>
                    <Th>Unit</Th>
                    {canViewPrice && <Th className="text-right">BOM wise unit cost</Th>}
                    {canViewPrice && <Th className="text-right">BOM wise total cost</Th>}
                    {canViewPrice && <Th className="text-right">Running unit cost</Th>}
                    {canViewPrice && <Th className="text-right">Running total cost</Th>}
                  </tr>
                </thead>

                <tbody>
                  {/*  EMPTY */}
                  {items.length === 0 && (
                    <tr>
                      <Td colSpan={canViewPrice ? 10 : 6} className="py-4 text-center text-slate-400">
                        No BOM items found
                      </Td>
                    </tr>
                  )}

                  {/*  ITEMS */}
                  {items.map((item, index) => {
                    const itemProductName = resolveProductName(
                      item.product,
                      item.product?.productName || item.productName || `Product #${item.productId}`,
                    );
                    const itemIsSecret = !!item?.product?.isSecretCode;
                    const itemIsRevealed = itemIsSecret && canViewSecretName && revealSecretNames;
                    const itemProductCode = item.product?.productId || item.productCode || "";
                    const runningUnitCost = Number(item.product?.basePrice || 0);
                    const quantityWithScrap = Number(item.quantityWithScrap || item.quantity || 0);
                    return (
                      <tr
                        key={item.id || index}
                        className="transition hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Td className="max-w-none text-left">
                          <div className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                            {itemIsSecret && (
                              <Icon
                                icon={itemIsRevealed ? "heroicons:lock-open" : "heroicons:lock-closed"}
                                width={13}
                                className={itemIsRevealed ? "text-emerald-500" : "text-amber-500"}
                                title={itemIsRevealed ? "Real name revealed" : "Secret-coded product"}
                              />
                            )}
                            {itemProductName}
                          </div>
                          {(item.isOptional || item.isPhantom) && (
                            <div className="mt-0.5 flex gap-1">
                              {item.isOptional && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                                  Optional
                                </span>
                              )}
                              {item.isPhantom && (
                                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                                  Phantom
                                </span>
                              )}
                            </div>
                          )}
                        </Td>

                        <Td className="text-left text-xs text-slate-400">{itemProductCode || "—"}</Td>

                        <Td>{item.quantity}</Td>

                        <Td>{Number(item.scrapPercent ?? 0)}%</Td>

                        <Td>{item.quantityWithScrap ?? item.quantity}</Td>

                        <Td>{item.uom}</Td>

                        {canViewPrice && <Td className="text-right">৳{Number(item.unitCost ?? 0).toLocaleString()}</Td>}

                        {canViewPrice && (
                          <Td className="text-right font-semibold">
                            ৳{Number(item.totalCost ?? 0).toLocaleString()}
                          </Td>
                        )}

                        {canViewPrice && (
                          <Td className="text-right text-emerald-600 dark:text-emerald-400">
                            ৳{runningUnitCost.toLocaleString()}
                          </Td>
                        )}

                        {canViewPrice && (
                          <Td className="text-right font-semibold text-emerald-600 dark:text-emerald-400">
                            ৳{(runningUnitCost * quantityWithScrap).toLocaleString()}
                          </Td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                {items.length > 0 && (() => {
                  const totalQty = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
                  const totalQtyWithScrap = items.reduce((sum, item) => sum + (Number(item.quantityWithScrap ?? item.quantity) || 0), 0);
                  const totalBomWiseCost = items.reduce((sum, item) => sum + (Number(item.totalCost) || 0), 0);
                  const totalRunningCost = items.reduce((sum, item) => {
                    const runningUnitCost = Number(item.product?.basePrice || 0);
                    const quantityWithScrap = Number(item.quantityWithScrap || item.quantity || 0);
                    return sum + (runningUnitCost * quantityWithScrap);
                  }, 0);
                  return (
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 text-sm font-semibold dark:border-slate-600">
                        <Td className="max-w-none text-left text-slate-500">Total</Td>
                        <Td></Td>
                        <Td>{totalQty.toLocaleString(undefined, { maximumFractionDigits: 4 })}</Td>
                        <Td></Td>
                        <Td>{totalQtyWithScrap.toLocaleString(undefined, { maximumFractionDigits: 4 })}</Td>
                        <Td></Td>
                        {canViewPrice && <Td className="text-right text-slate-400">—</Td>}
                        {canViewPrice && <Td className="text-right">৳{totalBomWiseCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}</Td>}
                        {canViewPrice && <Td className="text-right text-slate-400">—</Td>}
                        {canViewPrice && <Td className="text-right text-emerald-600 dark:text-emerald-400">৳{totalRunningCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}</Td>}
                      </tr>
                    </tfoot>
                  );
                })()}
              </table>
            </div>
          </>
        )}
      </div>
    );
  };

const finishedProductNames = (record) =>
  resolveProductName(
    record?.product,
    record?.product?.name || record?.product?.productName || record?.productName || "",
  );

const finishedProductCodes = (record) =>
  record?.product?.code || record?.product?.productId || record?.productCode || "";

  const columns = [
    {
      name: "Status",
      width: "150px",
      cell: (row) => (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setSelectedForStatus({ action: "status", data: row });
          }}
          className="cursor-pointer"
        >
          <ScmStatusBadge status={row.status} />
        </div>
      ),
    },
    {
      name: "BOM Code",
      selector: (r) => r.code,
      cell: (r) => (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            handleBomSinglePrint(r);
          }}
          className="font-semibold text-emerald-700 hover:text-emerald-900 hover:underline dark:text-emerald-400 dark:hover:text-emerald-300"
        >
          {r.code}
        </button>
      ),
      sortable: true,
    },
    {
  name: "Finished Product",
  selector: (r) => finishedProductNames(r) || r.name,
  sortable: true,
  grow: 1.4,
  cell: (r) => {
    const prodName = finishedProductNames(r);
    const prodCode = finishedProductCodes(r);
    const bomName = r.name; // This is 'er343', 'fe', 'BOM-987' from API
    const isSecret = !!r?.product?.isSecretCode;
    const isRevealed = isSecret && canViewSecretName && revealSecretNames;

    return (
      <div className="py-1 leading-tight">
        {/* Main Finished Product Name */}
        <div className="flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-100">
          {isSecret && (
            <Icon
              icon={isRevealed ? "heroicons:lock-open" : "heroicons:lock-closed"}
              width={13}
              className={isRevealed ? "text-emerald-500" : "text-amber-500"}
              title={isRevealed ? "Real name revealed" : "Secret-coded product"}
            />
          )}
          {prodName ? prodName : (bomName || "—")}
        </div>

        {/* Subtitle displaying BOM Name and Product Code */}
        <div className="text-xs text-slate-400">
          {prodName && bomName ? `BOM: ${bomName}` : ""}
          {prodCode ? ` • ${prodCode}` : ""}
        </div>
      </div>
    );
  },
},
    { name: "Version", selector: (r) => r.version || "1.0", width: "90px" },
    {
      name: "Components",
      cell: (r) => <span>{r.componentCount || 0}</span>,
      width: "100px",
    },
    {
      name: "Total Cost",
      omit: !canViewPrice,
      cell: (r) => (
        <span className="font-medium">৳{r.totalCost?.toLocaleString()}</span>
      ),
      width: "120px",
    },
    {
      name: "Per Unit Cost",
      omit: !canViewPrice,
      cell: (r) => (
        <span className="font-medium">
          ৳{formatUnitPrice(r.totalCost, r.outputQty)}
          {r.outputUom ? (
            <span className="ml-1 text-[10px] font-normal text-slate-400">/{r.outputUom}</span>
          ) : null}
        </span>
      ),
      width: "140px",
    },
    {
      name: "Running Per Unit Cost",
      omit: !canViewPrice,
      cell: (r) => {
        const outputQtyNum = Number(r.outputQty || 0);
        const runningTotalCostNum = (r.items || []).reduce((sum, item) => {
          const runningUnitCost = Number(item.product?.basePrice || 0);
          const quantityWithScrap = Number(item.quantityWithScrap || item.quantity || 0);
          return sum + (runningUnitCost * quantityWithScrap);
        }, 0);
        const runningPerUnitCost = outputQtyNum > 0 ? runningTotalCostNum / outputQtyNum : 0;
        return (
          <span className="font-medium text-emerald-600 dark:text-emerald-400">
            ৳{runningPerUnitCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            {r.outputUom ? (
              <span className="ml-1 text-[10px] font-normal text-slate-400">/{r.outputUom}</span>
            ) : null}
          </span>
        );
      },
      width: "160px",
    },
    {
      id: "attribution",
      name: "Attribution",
      sortable: false,
      grow: 0,
      minWidth: "160px",
      style: { overflow: "hidden" },
      cell: (row) => <ScmAttributionCell record={row} />,
    },
    {
      name: "Actions",
      cell: (r) => (
        <div className="flex gap-1">
          <button
            onClick={() => prefetchNavigate(`/feed-bom-details/${r.id}`, { source: "action-button" })}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-green-600 dark:hover:bg-slate-700"
          >
            <Icon icon="heroicons:eye" width={16} />
          </button>
          {canUpdate && (
            <button
              onClick={() => navigate(`/feed-bom-update/${r.id}`)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-700"
            >
              <Icon icon="heroicons:pencil-square" width={16} />
            </button>
          )}
        </div>
      ),
      width: "100px",
      ignoreRowClick: true,
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="BOM access required"
        message="This account does not have BOM read permission, so BOM records are hidden."
      />
    );
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        Loading BOM records...
      </div>
    );
  }

  return (
    <div className="min-w-0 w-full">
      <ScmPageHeader
        title="Feed Bill of Materials"
        subtitle="Finished Feed recipes and formulations"
      >
        {/* Print Button */}
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {canPrint && (
          <ScmActionButton
            icon={
              printView.showPrintView
                ? "heroicons:table-cells"
                : "heroicons:printer"
            }
            label={printView.showPrintView ? "Back to Table" : "Print Report"}
            variant="secondary"
            onClick={printView.toggleSummaryView}
          />
        )}

        {/* Secret product name reveal — only rendered for users holding
            bom.viewSecretName. Toggling it back off re-masks every
            secret-coded product on this page immediately. */}
        <ScmActionButton
          icon={qtySortOrder === "desc" ? "heroicons:bars-arrow-down" : qtySortOrder === "asc" ? "heroicons:bars-arrow-up" : "heroicons:bars-3-bottom-left"}
          label={qtySortOrder === "desc" ? "Qty: Highest first" : qtySortOrder === "asc" ? "Qty: Lowest first" : "Material: A → Z"}
          variant="info"
          onClick={() => setQtySortOrder((prev) => (prev === "desc" ? "asc" : prev === "asc" ? "name" : "desc"))}
        />

        {canViewSecretName && (
          <ScmActionButton
            icon={revealSecretNames ? "heroicons:eye-slash" : "heroicons:eye"}
            label={revealSecretNames ? "Hide Secret Names" : "Reveal Secret Names"}
            variant="warning"
            onClick={() => setRevealSecretNames((prev) => !prev)}
          />
        )}

        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="Create BOM"
            variant="primary"
            onClick={() => navigate("/feed-bom-create")}
          />
        )}
      </ScmPageHeader>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Rows</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{totalRows.toLocaleString()}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Active page</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{page}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Rows per page</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{perPage}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Records on page</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{records.length.toLocaleString()}</p>
        </div>
      </div>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="bom_summary_report"
          rows={resolvePrintRows(printView, records)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          filters={queryParams}
          visibleColumnLabels={printView.visibleColumnLabels}
          expandedRowIds={Array.from(printExpandedBomIds)}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : records,
              {
                orientation: printView.printOrientation,
                searchCriteria: queryParams,
                expandedRowIds: Array.from(printExpandedBomIds),
                withDetails: printWithDetails,
              },
            )
          }
        />
      ) : (
        <>
          {error && (
            <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
              {error}
            </div>
          )}
          <ScmFilterBar
            title="BOM filters"
            description="Set the filters you need, then click Apply — nothing here searches automatically."
            onReset={resetFilters}
            onSync={syncBomRecords}
            onSearch={applyFilters}
            syncing={tableSyncing}
            syncDisabled={loading || tableSyncing}
            syncLabel="Sync BOM records"
          >
            <div className="min-w-0">
              <label htmlFor="bomFilterCategory" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Category
              </label>
              <ScmSearchableSelect
                inputId="bomFilterCategory"
                options={hierarchyFilters.categoryOptions}
                value={hierarchyFilters.categoryId}
                onChange={(val) => {
                  hierarchyFilters.setCategoryId(val);
                  hierarchyFilters.setSubCategoryId("");
                  hierarchyFilters.setChildCategoryId("");
                }}
                placeholder="All categories"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="bomFilterSubCategory" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Sub Category
              </label>
              <ScmSearchableSelect
                inputId="bomFilterSubCategory"
                options={hierarchyFilters.subCategoryOptions}
                value={hierarchyFilters.subCategoryId}
                onChange={(val) => {
                  hierarchyFilters.setSubCategoryId(val);
                  hierarchyFilters.setChildCategoryId("");
                }}
                isDisabled={!hierarchyFilters.categoryOptions.length}
                placeholder="All sub categories"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="bomFilterChildCategory" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Child Category
              </label>
              <ScmSearchableSelect
                inputId="bomFilterChildCategory"
                options={hierarchyFilters.childCategoryOptions}
                value={hierarchyFilters.childCategoryId}
                onChange={(val) => hierarchyFilters.setChildCategoryId(val)}
                placeholder="All child categories"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="bomFilterProduct" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Product
              </label>
              <ScmSearchableSelect
                inputId="bomFilterProduct"
                options={productFilterOptions}
                value={hierarchyFilters.productId}
                onChange={(val) => hierarchyFilters.setProductId(val)}
                placeholder="All products"
                formatOptionLabel={renderProductFilterOption}
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="bomFilterBomNo" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                BOM No
              </label>
              <ScmSearchableSelect
                inputId="bomFilterBomNo"
                options={bomNoOptions}
                value={bomNoInput}
                onChange={(val) => setBomNoInput(val)}
                placeholder="e.g. BOM-1024"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="bomFilterBomType" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                BOM Type
              </label>
              <ScmSearchableSelect
                inputId="bomFilterBomType"
                options={BOM_TYPE_SELECT_OPTIONS}
                value={bomTypeInput}
                onChange={(val) => setBomTypeInput(val)}
                placeholder="All types"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="bomFilterStatus" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Status
              </label>
              <ScmSearchableSelect
                inputId="bomFilterStatus"
                options={BOM_STATUS_SELECT_OPTIONS}
                value={statusInput}
                onChange={(val) => setStatusInput(val)}
                placeholder="All statuses"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="bomFilterBomCategory" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                BOM Category
              </label>
              <ScmSearchableSelect
                inputId="bomFilterBomCategory"
                options={BOM_CATEGORY_SELECT_OPTIONS}
                value={bomCategoryInput}
                onChange={(val) => setBomCategoryInput(val)}
                placeholder="All BOM categories"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="bomFilterStartDate" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Effective From
              </label>
              <input
                id="bomFilterStartDate"
                type="date"
                value={startDateInput}
                max={endDateInput || undefined}
                onChange={(e) => setStartDateInput(e.target.value)}
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="bomFilterEndDate" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Effective To
              </label>
              <input
                id="bomFilterEndDate"
                type="date"
                value={endDateInput}
                min={startDateInput || undefined}
                onChange={(e) => setEndDateInput(e.target.value)}
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </div>

            {/* <div className="flex min-w-0 items-end">
              <button
                type="button"
                onClick={applyFilters}
                className="h-[30px] w-full rounded bg-green-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-green-700"
              >
                Apply Filters
              </button>
            </div> */}
          </ScmFilterBar>
          {selectedForStatus && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              service={bomService} // Instance of BomService
              actionMap={ACTION_MAP}
              statusOptions={STATUS_OPTIONS}
              rules={TRANSITION_RULES}
              steps={steps}
              onSuccess={handleReload}
              title="Update BOM Status"
            />
          )}
          <ScmDataTable
            title="Feed BOM list"
            description="Refresh the current BOM page using the active server-side dataset."
            tableKey="bom-index-v2"
            columns={columns}
            data={records}
            onSync={syncBomRecords}
            syncing={tableSyncing}
            syncDisabled={loading || tableSyncing}
            syncLabel="Sync BOM table"
             onRowClicked={(r) => {
                  window.open(
                    `/feed-bom-details/${r.id}`,
                    "_blank",
                    "noopener,noreferrer"
                  );
                }}
            paginationServer

            paginationDefaultPage={page}
            paginationTotalRows={totalRows}
            onChangePage={(p) => setPage(p)}
            onChangeRowsPerPage={(newPerPage, newPage) => {
              setPerPage(newPerPage);
              setPage(newPage);
            }}
            paginationPerPage={perPage}
            expandableRows
            expandableRowsComponent={BomExpandedRow}
            onRowExpandToggled={(expanded, row) => {
              handleRowExpandToggled(expanded, row);
              if (expanded) {
                loadBomDetails(row.id);
              }
            }}
            columnPanelFooter={
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200/80 px-3 py-1.5 text-xs text-slate-700 transition hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-slate-800">
                <input
                  type="checkbox"
                  checked={printWithDetails}
                  onChange={handlePrintWithDetailsChange}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>With details</span>
              </label>
            }
          />
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="bom_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
        visibleColumnLabels={printView.visibleColumnLabels}
        orientation={printView.printOrientation}
        viewMode="both"
      />
    </div>
  );
}
