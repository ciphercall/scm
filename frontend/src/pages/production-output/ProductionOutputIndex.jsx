import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmActionButton,
  ScmAsyncProductSelect,
  ScmAttributionCell,
  ScmDataTable,
  ScmDateRangeFields,
  ScmFilterBar,
  ScmPageHeader,
  ScmSearchableSelect,
  ScmSectorBadge,
  ScmStatusBadge,
  SCM_DEFAULT_PAGE_SIZE,
} from "@/components/scm";
import { LabelField } from "@/components/ui/FromField";
import Icon from "@/components/ui/Icon";
import Tooltip from "@/components/ui/Tooltip";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import ProductionOutputService from "@/services/ProductionOutputService";
import SectorService, { sectorLabel } from "@/services/SectorService";
import WorkOrderService from "@/services/WorkOrderService";
import SalesService from "@/services/SalesService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import { toast } from "react-toastify";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";

const productionOutputService = new ProductionOutputService();
const sectorService = new SectorService();
const workOrderService = new WorkOrderService();
const salesService = new SalesService();

// One status-update modal, but every action calls its own service/API method.
const PRODUCTION_ACTION_MAP = {
  post: "post",
  cancel: "cancel",
};

const PRODUCTION_STATUS_OPTIONS = [
  { label: "Post Production Output", value: "post" },
  { label: "Cancel Draft", value: "cancel" },
];

const PRODUCTION_TRANSITION_RULES = {
  draft: ["post", "cancel"],
  posted: [],
  cancelled: [],
  reversed: [],
};

const PRODUCTION_STEPS = [
  { key: "draft", label: "Draft" },
  { key: "posted", label: "Posted" },
  { key: "cancelled", label: "Cancelled" },
  { key: "reversed", label: "Reversed" },
];

function leftoverProductName(item = {}) {
  return item?.product?.productName || item?.product?.name || item?.productName || `Product #${item?.productId || ""}`;
}

const DEFAULT_FILTERS = {
  search: "",
  status: "",
  sectorId: "",
  destinationSectorId: "",
  productId: "",
  labourId: "",
  categoryId: "",
  subCategoryId: "",
  childCategoryId: "",
  startDate: "",
  endDate: "",
};

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "draft", label: "Draft" },
  { value: "posted", label: "Posted" },
  { value: "cancelled", label: "Cancelled" },
  { value: "reversed", label: "Reversed" },
];

function sanitizeFilters(source = {}) {
  return {
    search: String(source?.search || "").trim(),
    status: String(source?.status || ""),
    sectorId: String(source?.sectorId || ""),
    destinationSectorId: String(source?.destinationSectorId || ""),
    productId: String(source?.productId || ""),
    labourId: String(source?.labourId || ""),
    categoryId: String(source?.categoryId || ""),
    subCategoryId: String(source?.subCategoryId || ""),
    childCategoryId: String(source?.childCategoryId || ""),
    startDate: String(source?.startDate || ""),
    endDate: String(source?.endDate || ""),
  };
}

function resolveYieldPct(row = {}) {
  const planned = Number(row?.plannedQty || 0);
  const good = Number(row?.goodQty || 0);
  return planned ? Math.round((good / planned) * 100) : 0;
}

function isCrossSector(row = {}) {
  const productionSectorId = String(row?.sectorId || "");
  const destinationSectorId = String(row?.destinationSectorId || row?.sectorId || "");
  return Boolean(productionSectorId && destinationSectorId && productionSectorId !== destinationSectorId);
}

function resolveProductionQty(row = {}) {
  return Number(row?.goodQty ?? row?.quantity ?? row?.actualQty ?? 0);
}

function resolveLabourBill(row = {}) {
  const labourCost = Number(row?.labourCost || 0);
  const qty = resolveProductionQty(row);
  return labourCost * qty;
}

function formatCurrency(value) {
  const num = Number(value || 0);
  return num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatRangeLabel(startDate, endDate) {
  if (startDate && endDate) return `${startDate} to ${endDate}`;
  if (startDate) return `From ${startDate}`;
  if (endDate) return `Up to ${endDate}`;
  return "All dates";
}

function AverageUnitCostModal({ open, onClose, loading, items, rangeLabel, hasFilters, onPrint }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/60 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Average unit cost by product"
        className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <div>
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">Average Unit Cost by Product</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {rangeLabel}
              {hasFilters ? "" : " · no filters applied"} · posted outputs only
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrint}
              disabled={loading || items.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Icon icon="heroicons-outline:printer" className="h-4 w-4" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Icon icon="heroicons-outline:x-mark" className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-auto px-5 py-4">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <th className="px-3 py-2 font-semibold">#</th>
                <th className="px-3 py-2 font-semibold">Product</th>
                <th className="px-3 py-2 text-right font-semibold">Outputs</th>
                <th className="px-3 py-2 text-right font-semibold">Actual Qty</th>
                <th className="px-3 py-2 text-right font-semibold">Total Cost</th>
                <th className="px-3 py-2 text-right font-semibold">Avg Unit Cost</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">Calculating average…</td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No posted production outputs for this selection.
                  </td>
                </tr>
              ) : (
                items.map((item, index) => (
                  <tr key={item.key} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <td className="px-3 py-2 text-slate-400">{index + 1}</td>
                    <td className="px-3 py-2 font-medium text-slate-700 dark:text-slate-200">{item.name}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{item.outputsCount.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {item.totalQty.toLocaleString()}
                      {item.uom ? ` ${item.uom}` : ""}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(item.totalCost)}</td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(item.avgUnitCost)}
                      {item.uom ? ` / ${item.uom}` : ""}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {/* <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Average unit cost = total cost ÷ total actual qty (good + reject + rework), across all pages of the applied filters.
          </p> */}
        </div>
      </div>
    </div>
  );
}

function InfoTooltip({ content }) {
  return (
    <Tooltip content={content} theme="dark" animation="shift-away" placement="top">
      <span className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5">
          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM8.94 6.94a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm-.25 2.56a.75.75 0 10-1.5 0v3a.75.75 0 001.5 0v-3z" clipRule="evenodd" />
        </svg>
      </span>
    </Tooltip>
  );
}

export default function ProductionOutputIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(DEFAULT_FILTERS);
  // Category / Sub Category / Child Category cascading options + draft selection.
  // We drive Search/Reset ourselves (see handleSearch/handleReset below), so this
  // page doesn't rely on the hook's own apply()/reset()/live behavior.
  const hierarchyFilters = useProductHierarchyFilters();
  const [records, setRecords] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [filterSyncing, setFilterSyncing] = useState(false);
  const [expandedData, setExpandedData] = useState({});
  const [loadingExpand, setLoadingExpand] = useState({});
    const [reversingId, setReversingId] = useState(null);
  const [selectedForStatus, setSelectedForStatus] = useState(null);
  const [shortfallPrompt, setShortfallPrompt] = useState(null); // { row, preview }
const [postingShort, setPostingShort] = useState(false);
  const [leftovers, setLeftovers] = useState([]);
  const [leftoversLoading, setLeftoversLoading] = useState(false);
  const [returningWorkOrderId, setReturningWorkOrderId] = useState(null);
  const [labourMap, setLabourMap] = useState({}); // labourId -> labour name
  const [labourOptions, setLabourOptions] = useState([]);
  const [avgCostRows, setAvgCostRows] = useState([]);
  const [avgCostLoading, setAvgCostLoading] = useState(false);
  const [avgCostOpen, setAvgCostOpen] = useState(false);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.productionOutput.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.productionOutput.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.productionOutput.update],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.productionOutput.print],
    user?.permissions || [],
  );
  const canReturnLeftovers = authorizationService.canRender(
    [permissions.workOrder.approve],
    user?.permissions || [],
  );
  // Gates the "Reveal secret names" toggle — separate from
  // productionOutput.read, so someone can see production outputs without
  // being able to unmask which real product a secret-coded finished good
  // actually is. Requires a `viewSecretName` key under
  // `permissions.productionOutput` in @/constant/permissions (and the
  // matching backend permission) — add it there if it doesn't exist yet.
  const canViewSecretName = authorizationService.canRender(
    [permissions.productionOutput.viewSecretName],
    user?.permissions || [],
  );
  // Page-wide toggle: on by default for permitted users, so secret-coded products still show
  // their masked productName until a permitted user explicitly reveals them.
  const [revealSecretNames, setRevealSecretNames] = useState(true);
  // Unused-materials (leftovers) list: "desc" = highest unused qty first, "asc" = lowest first.
  const [qtySortOrder, setQtySortOrder] = useState("desc");
  const printView = useScmSummaryPrint("production_output_summary_report", {
    canPrint,
    buildListParams: () => {
      const sanitized = sanitizeFilters(appliedFilters);
      return {
        search: sanitized.search || undefined,
        status: sanitized.status || undefined,
        sectorId: sanitized.sectorId || undefined,
        destinationSectorId: sanitized.destinationSectorId || undefined,
        productId: sanitized.productId || undefined,
        labourId: sanitized.labourId || undefined,
        categoryId: sanitized.categoryId || undefined,
        subCategoryId: sanitized.subCategoryId || undefined,
        childCategoryId: sanitized.childCategoryId || undefined,
        startDate: sanitized.startDate || undefined,
        endDate: sanitized.endDate || undefined,
      };
    },
    fetchListPage: (params) => productionOutputService.getAll(params),
  });


  const openStatusFlow = async (row) => {
  if (row.status === "draft") {
    try {
      const preview = await productionOutputService.getPostPreview(row.id);
      if (Number(preview?.shortQty) > 0.0001) {
        setShortfallPrompt({ row, preview });
        return;
      }
    } catch {
      // preview failed: fall back to the normal status modal
    }
  }
  setSelectedForStatus({ action: "status", data: row });
};

const handlePostWithShortfall = async (completeWorkOrder) => {
  if (!shortfallPrompt) return;
  setPostingShort(true);
  try {
    await productionOutputService.post(shortfallPrompt.row.id, { completeWorkOrder });
    toast.success(completeWorkOrder ? "Output posted and work order completed." : "Output posted.");
    setShortfallPrompt(null);
    await handleStatusWorkflowSuccess();
  } catch (err) {
    toast.error(productionOutputService.getErrorMessage(err, "Failed to post production output."));
  } finally {
    setPostingShort(false);
  }
};

  const sectorOptions = useMemo(
    () => [
      { value: "", label: "All sectors" },
      ...(sectors || []).map((sector) => ({
        value: String(sector.id),
        label: sectorLabel(sector, `Sector #${sector.id}`),
      })),
    ],
    [sectors],
  );

  const activeFilterCount = useMemo(
    () => Object.values(sanitizeFilters(appliedFilters)).filter(Boolean).length,
    [appliedFilters],
  );

  const statCards = useMemo(() => {
    const draftCount = records.filter((row) => row.status === "draft").length;
    const postedCount = records.filter((row) => row.status === "posted").length;
    const reversedCount = records.filter((row) => row.status === "reversed").length;
    const cancelledCount = records.filter((row) => row.status === "cancelled").length;
    const goodQty = records
      .filter((row) => row.status === "posted")
      .reduce((sum, row) => sum + Number(row.goodQty || 0), 0);
    const postedRows = records.filter((row) => row.status === "posted");
    const plannedQty = postedRows.reduce(
      (sum, row) => sum + Number(row.plannedQty || 0),
      0,
    );
    const crossSectorCount = postedRows.filter(isCrossSector).length;
    const yieldPct = plannedQty ? Math.round((goodQty / plannedQty) * 100) : 0;

    return [
      { label: "Matching", value: totalRows.toLocaleString(), tooltip: "Server-side rows matching the applied filters.", icon: "heroicons:clipboard-document-list", iconBg: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" },
      { label: "Draft", value: draftCount.toLocaleString(), tooltip: "Editable production-output drafts on the current page.", icon: "heroicons:document-text", iconBg: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
      { label: "Posted", value: postedCount.toLocaleString(), tooltip: "Final posted outputs on the current page.", icon: "heroicons:check-circle", iconBg: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
     { label: "Reversed", value: reversedCount.toLocaleString(), tooltip: "Reversed outputs on the current page.", icon: "heroicons:arrow-uturn-left", iconBg: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
      { label: "Cancelled", value: cancelledCount.toLocaleString(), tooltip: "Cancelled production-output drafts on the current page.", icon: "heroicons:x-circle", iconBg: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
      { label: "Good qty", value: goodQty.toLocaleString(), tooltip: "Posted good finished-goods quantity on the current page.", icon: "heroicons:cube", iconBg: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" },
      { label: "Cross-sector", value: crossSectorCount.toLocaleString(), tooltip: "Posted outputs where destination sector differs from production sector.", icon: "heroicons:arrows-right-left", iconBg: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" },
      { label: "Yield", value: `${yieldPct}%`, tooltip: "Posted good qty / planned qty for the current page.", icon: "heroicons:chart-bar", iconBg: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" },
    ];
  }, [records, totalRows]);

  const loadRecords = useCallback(async (nextFilters = appliedFilters, nextPage = page, nextPerPage = perPage) => {
    const sanitized = sanitizeFilters(nextFilters);
    const response = await productionOutputService.getAll({
      limit: nextPerPage,
      page: nextPage,
      search: sanitized.search || undefined,
      status: sanitized.status || undefined,
      sectorId: sanitized.sectorId || undefined,
      destinationSectorId: sanitized.destinationSectorId || undefined,
      productId: sanitized.productId || undefined,
      labourId: sanitized.labourId || undefined,
      categoryId: sanitized.categoryId || undefined,
      subCategoryId: sanitized.subCategoryId || undefined,
      childCategoryId: sanitized.childCategoryId || undefined,
      startDate: sanitized.startDate || undefined,
      endDate: sanitized.endDate || undefined,
    });
    setRecords(response.items || []);
    setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    return response;
  }, [appliedFilters, page, perPage]);

  const loadLeftovers = useCallback(async () => {
    setLeftoversLoading(true);
    try {
      const items = await workOrderService.getLocalStockLeftovers();
      setLeftovers(Array.isArray(items) ? items : []);
      return items;
    } catch (loadError) {
      toast.error(workOrderService.getErrorMessage(loadError, "Failed to load unused local-stock leftovers."));
      setLeftovers([]);
      return [];
    } finally {
      setLeftoversLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return undefined;
    }

    let active = true;

    async function boot() {
      setLoading(true);
      setError("");

      try {
        const [, response] = await Promise.all([
          sectorService.getSectorFilterList().then((items) => {
            if (active) {
              setSectors(items || []);
            }
          }),
          loadRecords(appliedFilters, page, perPage),
          loadLeftovers(),
        ]);

        if (!active) {
          return;
        }

        setRecords(response.items || []);
        setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
      } catch (loadError) {
        if (active) {
          setError(productionOutputService.getErrorMessage(loadError, "Failed to load production outputs."));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    boot();

    return () => {
      active = false;
    };
  }, [appliedFilters, canRead, loadLeftovers, loadRecords, page, perPage]);

  // Labour names for the Labour Bill column (outputs only store labourId).
  useEffect(() => {
    if (!canRead) return undefined;
    let active = true;
    salesService
      .getLabourInfoList()
      .then((items) => {
        if (!active) return;
        const map = {};
        (items || []).forEach((labour) => {
          map[String(labour.id)] = labour.labourName || labour.label || `Labour #${labour.id}`;
        });
        setLabourMap(map);
        setLabourOptions(
          (items || []).map((labour) => ({
            value: String(labour.id),
            label: labour.labourName || labour.label || `Labour #${labour.id}`,
          })),
        );
      })
      .catch(() => {
        // names are a nicety; the column falls back to "Labour #id"
      });
    return () => {
      active = false;
    };
  }, [canRead]);

  // Average unit cost per product — loaded when the modal is opened, for the applied filters.
  const hasAvgFilters = Boolean(
    appliedFilters.startDate || appliedFilters.endDate || appliedFilters.productId || appliedFilters.labourId,
  );

  useEffect(() => {
    if (!canRead || !avgCostOpen) {
      setAvgCostRows([]);
      return undefined;
    }
    let active = true;
    const sanitized = sanitizeFilters(appliedFilters);
    setAvgCostLoading(true);
    productionOutputService
      .getAverageCost({
        search: sanitized.search || undefined,
        sectorId: sanitized.sectorId || undefined,
        destinationSectorId: sanitized.destinationSectorId || undefined,
        productId: sanitized.productId || undefined,
        labourId: sanitized.labourId || undefined,
        categoryId: sanitized.categoryId || undefined,
        subCategoryId: sanitized.subCategoryId || undefined,
        childCategoryId: sanitized.childCategoryId || undefined,
        startDate: sanitized.startDate || undefined,
        endDate: sanitized.endDate || undefined,
      })
      .then((rows) => {
        if (active) setAvgCostRows(rows);
      })
      .catch((err) => {
        if (active) {
          setAvgCostRows([]);
          toast.error(productionOutputService.getErrorMessage(err, "Failed to load average unit cost."));
        }
      })
      .finally(() => {
        if (active) setAvgCostLoading(false);
      });
    return () => {
      active = false;
    };
  }, [appliedFilters, canRead, avgCostOpen]);

  async function syncProductionOutputs() {
    setTableSyncing(true);
    setError("");

    try {
      await Promise.all([
        loadRecords(appliedFilters, page, perPage),
        loadLeftovers(),
      ]);
    } catch (loadError) {
      setError(productionOutputService.getErrorMessage(loadError, "Failed to refresh production outputs."));
    } finally {
      setTableSyncing(false);
    }
  }

  async function handleFilterSync() {
    setFilterSyncing(true);
    setError("");

    try {
      const [nextSectors] = await Promise.all([
        sectorService.getSectorFilterList(),
        loadRecords(appliedFilters, page, perPage),
        loadLeftovers(),
      ]);
      setSectors(nextSectors || []);
    } catch (loadError) {
      setError(productionOutputService.getErrorMessage(loadError, "Failed to refresh production-output filters."));
    } finally {
      setFilterSyncing(false);
    }
  }

  async function handleReturnLeftover(workOrderId) {
    if (!canReturnLeftovers || !workOrderId) {
      return;
    }

    setReturningWorkOrderId(workOrderId);
    try {
      await workOrderService.returnUnusedLocalStock(workOrderId);
      toast.success("Unused local stock returned to sector.");
      await loadLeftovers();
    } catch (actionError) {
      toast.error(workOrderService.getErrorMessage(actionError, "Failed to return unused local stock."));
    } finally {
      setReturningWorkOrderId(null);
    }
  }

  const handleSearch = () => {
    setAppliedFilters(
      sanitizeFilters({
        ...filters,
        categoryId: hierarchyFilters.categoryId,
        subCategoryId: hierarchyFilters.subCategoryId,
        childCategoryId: hierarchyFilters.childCategoryId,
        productId: hierarchyFilters.productId, 
      }),
    );
    setPage(1);
  };

  const handleReset = () => {
    setFilters(DEFAULT_FILTERS);
    hierarchyFilters.reset();
    setAppliedFilters(DEFAULT_FILTERS);
    setPage(1);
  };

  const loadProductionOutputDetails = async (id) => {
    if (expandedData[id]) {
      return;
    }

    setLoadingExpand((prev) => ({ ...prev, [id]: true }));

    try {
      const res = await productionOutputService.getOne(id);
      setExpandedData((prev) => ({
        ...prev,
        [id]: res,
      }));
    } catch (err) {
      toast.error(productionOutputService.getErrorMessage(err, "Failed to load production output details."));
    } finally {
      setLoadingExpand((prev) => ({ ...prev, [id]: false }));
    }
  };

   const handleReverseOutput = async (row) => {
      if (!canUpdate || !row?.id || row.status === "reversed") {
        return;
      }
  
      setReversingId(row.id);
      try {
        const nextRecord = await productionOutputService.reverse(row.id, "Reversed from production output list");
        setExpandedData((prev) => ({
          ...prev,
          [row.id]: nextRecord,
        }));
        await loadRecords(appliedFilters, page, perPage);
        toast.success("Production output reversed successfully.");
      } catch (actionError) {
        toast.error(productionOutputService.getErrorMessage(actionError, "Failed to reverse production output."));
      } finally {
        setReversingId(null);
      }
    };
  
  const handleStatusWorkflowSuccess = async () => {
    setExpandedData({});
    await loadRecords(appliedFilters, page, perPage);
  };

  // For a secret-coded product, the masked `secretCode` is what everyone
  // sees by default. The real `productName` only surfaces when the viewer
  // holds productionOutput.viewSecretName AND the page toggle is on.
  // Non-secret products always just show their normal name.
  const resolveProductName = (product, fallbackName) => {
    if (!product?.isSecretCode) {
      return fallbackName || product?.productName || "Unknown Product";
    }
    if (canViewSecretName && revealSecretNames) {
      return product?.productName || fallbackName || "Unknown Product";
    }
    return product?.secretCode || "Secret-coded product";
  };

  // Rows for the Average Unit Cost modal / print (names respect the secret-name toggle).
  const avgCostItems = avgCostRows.map((row) => ({
    key: String(row.productId),
    name: resolveProductName(row.product, row.productName),
    uom: records.find((r) => String(r.productId) === String(row.productId))?.uomName || "",
    outputsCount: row.outputsCount,
    totalQty: row.totalQty,
    totalCost: row.totalCost,
    avgUnitCost: row.avgUnitCost,
  }));

  const handlePrintAvgCost = () => {
    if (avgCostItems.length === 0) return;
    const esc = (value) =>
      String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
    const rangeLabel = formatRangeLabel(appliedFilters.startDate, appliedFilters.endDate);
    const bodyRows = avgCostItems
      .map(
        (item, index) => `<tr>
          <td class="c">${index + 1}</td>
          <td>${esc(item.name)}</td>
          <td class="r">${item.outputsCount.toLocaleString()}</td>
          <td class="r">${item.totalQty.toLocaleString()}${item.uom ? ` ${esc(item.uom)}` : ""}</td>
          <td class="r">${esc(formatCurrency(item.totalCost))}</td>
          <td class="r b">${esc(formatCurrency(item.avgUnitCost))}${item.uom ? ` / ${esc(item.uom)}` : ""}</td>
        </tr>`,
      )
      .join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Average Unit Cost</title>
      <style>
        @page { size: A4 portrait; margin: 14mm; }
        body { font-family: Arial, NotoSansBengali, sans-serif; color: #0f172a; font-size: 11px; }
        h1 { font-size: 16px; margin: 0 0 4px; }
        .meta { color: #475569; margin-bottom: 12px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; }
        th { background: #f1f5f9; text-align: left; font-size: 10px; text-transform: uppercase; }
        .r { text-align: right; } .c { text-align: center; width: 28px; } .b { font-weight: bold; }
        .note { margin-top: 10px; color: #64748b; font-size: 10px; }
        .letterhead { width: 100%; border-bottom: 1px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; text-align: center; }
        .letterhead .company { font-size: 20px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; margin: 0; }
        .letterhead .addr { font-size: 11px; margin: 6px 0 0; }
        .letterhead .addr + .addr { margin-top: 3px; }
        .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 32px; margin-top: 64px; text-align: center; font-size: 11px; page-break-inside: avoid; }
        .signatures .line { width: 130px; margin: 0 auto 6px; border-top: 1px solid #9ca3af; }
        .signatures .label { font-weight: 600; color: #374151; margin: 0; }
      </style></head><body>
      <div class="letterhead">
        <p class="company">Supply Chain</p>
        <p class="addr"><b>OFFICE:</b> 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217. <b>Phone:</b> 01705-478819 (Office), 09611-525236 (IP)</p>
        <p class="addr"><b>FEED MILL:</b> Soling Bazar, Garobazar, Ghatail, Tangail. <b>Mobile:</b> 01705-463366</p>
      </div>
      <h1>Average Unit Cost by Product</h1>
      <div class="meta">Period: ${esc(rangeLabel)} &nbsp;|&nbsp; 
      </div>
      <table>
        <thead><tr><th class="c">#</th><th>Product</th><th class="r">Outputs</th><th class="r">Actual Qty</th><th class="r">Total Cost</th><th class="r">Avg Unit Cost</th></tr></thead>
        <tbody>${bodyRows}</tbody>
      </table>
      
      <div class="signatures">
        <div><div class="line"></div><p class="label">Prepared By</p></div>
        <div><div class="line"></div><p class="label">Checked By</p></div>
        <div><div class="line"></div><p class="label">Approved By</p></div>
      </div>
      </body></html>`;

    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    document.body.appendChild(frame);
    const doc = frame.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();
    frame.onload = () => {
      frame.contentWindow.focus();
      frame.contentWindow.print();
      setTimeout(() => frame.remove(), 1000);
    };
  };

  const ProductionOutputExpandedRow = ({ data }) => {
    const full = expandedData[data.id] || data;
    const loadingRow = loadingExpand[data.id];
    const detailsUrl = `/production-output-details/${data.id}`;
    const items = full ? [full] : [];
    const canManageDraft = canUpdate && full?.status === "draft";
    const canShowReverse = canUpdate && full?.status !== "reversed";

    return (
      <div className="min-w-0 max-w-full border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-start gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Production Output Items
            </div>
            <div className="truncate text-xs text-slate-500">
              {full?.code || full?.outputNo || "Loading..."} • {full?.productName || full?.product?.productName || "Product"}
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
             {canShowReverse ? (
                          <button
                            type="button"
                            disabled={reversingId === data.id}
                            onClick={() => handleReverseOutput(full)}
                            className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <Icon icon={reversingId === data.id ? "heroicons:arrow-path" : "heroicons:arrow-uturn-left"} className={reversingId === data.id ? "animate-spin text-sm" : "text-sm"} />
                            {reversingId === data.id ? "Reversing…" : "Reverse"}
                          </button>
                        ) : null}
            {canManageDraft ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    prefetchNavigate(`/production-output-edit/${data.id}`, {
                      source: "action-button",
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Icon icon="heroicons:pencil-square" className="text-sm" />
                  Edit draft
                </button>

                <button
                  type="button"
                  // onClick={() =>
                  //   setSelectedForStatus({
                  //     action: "status",
                  //     data: full,
                  //   })
                  // }
                  onClick={() => openStatusFlow(full)}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                  <Icon icon="heroicons:arrows-right-left" className="text-sm" />
                  Update Status
                </button>
              </>
            ) : null}

            <div className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              {items.length} Item{items.length === 1 ? "" : "s"}
            </div>

            <a
              href={detailsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex max-w-full items-center gap-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-400"
            >
              <span>For Quick Details</span>
              <Icon icon="heroicons:arrow-top-right-on-square" className="text-sm" />
            </a>
          </div>
        </div>

        <div className="overflow-x-auto p-4">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <Th className="max-w-none text-left">Product</Th>
                <Th>Production sector</Th>
                <Th>Destination sector</Th>
                <Th>Good Qty</Th>
                <Th className="text-right">Reject Qty</Th>
                <Th className="text-right">Rework Qty</Th>
                <Th className="text-right">Labour Bill</Th>
              </tr>
            </thead>
            <tbody>
              {loadingRow && (
                <tr>
                  <Td colSpan={7} className="py-10 text-center">
                    <div className="flex items-center justify-center gap-2 text-slate-400">
                      <Icon icon="heroicons:arrow-path" className="animate-spin" width={20} />
                      <span>Fetching production details...</span>
                    </div>
                  </Td>
                </tr>
              )}
              {!loadingRow && items.length === 0 && (
                <tr>
                  <Td colSpan={7} className="py-8 text-center text-slate-400">
                    No production output records found.
                  </Td>
                </tr>
              )}
              {!loadingRow &&
                items.map((item) => (
                  <tr key={item.id || item.code} className="transition hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Td className="max-w-none text-left">
                      <div className="font-medium text-slate-700 dark:text-slate-200">
                        {(() => {
                          const fallbackName = item.productName || item.product?.productName || "N/A";
                          const isSecret = !!item.product?.isSecretCode;
                          const isRevealed = isSecret && canViewSecretName && revealSecretNames;
                          const displayName = resolveProductName(item.product, fallbackName);
                          return (
                            <span className="inline-flex items-center gap-1">
                              {isSecret && (
                                <Icon
                                  icon={isRevealed ? "heroicons:lock-open" : "heroicons:lock-closed"}
                                  width={13}
                                  className={isRevealed ? "text-emerald-500" : "text-amber-500"}
                                  title={isRevealed ? "Real name revealed" : "Secret-coded product"}
                                />
                              )}
                              {displayName}
                            </span>
                          );
                        })()}
                      </div>
                      <div className="text-[10px] uppercase text-slate-400">
                        Batch: {item.batchNo || "No Batch"}
                      </div>
                    </Td>
                    <Td>
                      <ScmSectorBadge
                        name={item.sectorName || item.sector?.name}
                        variant="source"
                      />
                    </Td>
                    <Td>
                      <ScmSectorBadge
                        name={
                          item.destinationSectorName ||
                          item.destination_sector?.name ||
                          item.destinationSector?.name ||
                          item.sectorName
                        }
                        variant="destination"
                      />
                    </Td>
                    <Td>{item.goodQty}</Td>
                    <Td className="text-right text-slate-500">{item.rejectQty}</Td>
                    <Td className="text-right font-bold text-emerald-600">{item.reworkQty}</Td>
                    <Td className="text-right font-medium text-slate-700 dark:text-slate-200">
                      {formatCurrency(resolveLabourBill(item))}
                    </Td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {Array.isArray(full?.extraItems) && full.extraItems.length > 0 && (
          <div className="border-t border-slate-200 px-4 pb-4 dark:border-slate-700">
            <div className="mb-2 mt-3 flex items-center gap-2">
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                Extra material items
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {full.extraItems.length} item{full.extraItems.length === 1 ? "" : "s"} added beyond BOM
              </span>
            </div>
            <div className="overflow-x-auto rounded-xl border border-amber-200 bg-amber-50/60 dark:border-amber-500/30 dark:bg-amber-500/5">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-amber-200/70 text-left text-xs uppercase tracking-wide text-amber-800/80 dark:border-amber-500/20 dark:text-amber-300/80">
                    <th className="px-3 py-2 font-semibold">Product</th>
                    <th className="px-3 py-2 font-semibold text-right">Required Qty</th>
                    <th className="px-3 py-2 font-semibold">UOM</th>
                    <th className="px-3 py-2 font-semibold">Reason</th>
                    <th className="px-3 py-2 font-semibold text-right">Issued</th>
                    <th className="px-3 py-2 font-semibold">Added by</th>
                    <th className="px-3 py-2 font-semibold">Added on</th>
                  </tr>
                </thead>
                <tbody>
                  {full.extraItems.map((extra, index) => (
                    <tr key={extra.id || index} className="border-b border-amber-100 last:border-0 dark:border-amber-500/10">
                      <td className="px-3 py-2 font-medium text-slate-700 dark:text-slate-200">{extra.productName}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-200">{Number(extra.requiredQty || 0).toLocaleString()}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{extra.uomName || "-"}</td>
                      <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">{extra.reason || "-"}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-200">{Number(extra.issuedQty || 0).toLocaleString()}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{extra.addedBy || "-"}</td>
                      <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">{extra.addedAt || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  };

  const columns = [

     {
        name: "Status",
        cell: (r) => (
          <div 
            onClick={(e) => {
              e.stopPropagation();
              if (!canUpdate && !isDraft) {
                toast.info("Production output update permission is required to change status from the list.");
                return;
              }
              openStatusFlow(r);          // was: setSelectedForStatus({ action: "status", data: r })
            }}
            className="cursor-pointer hover:opacity-80"
          >
            <ScmStatusBadge status={r.status} />
          </div>
        ),
      },
    {
      name: "Code / Date",
      selector: (r) => r.outputDate,
      sortable: true,
      width: "150px",
      cell: (r) => (
        <div className="flex flex-col items-start gap-0.5 py-1">
          {printView.renderIdentifierButton(r)}
          <span className="text-[11px] text-slate-500 dark:text-slate-400">{r.outputDate || "-"}</span>
        </div>
      ),
    },
    { name: "Work Order", selector: (r) => r.workOrderCode, sortable: true },
    {
      name: "Product",
      selector: (r) => r.productName,
      sortable: true,
      cell: (r) => {
        const isSecret = !!r.product?.isSecretCode;
        const isRevealed = isSecret && canViewSecretName && revealSecretNames;
        const displayName = resolveProductName(r.product, r.productName);
        return (
        <div className="flex min-w-0 items-center gap-1.5">
          {isSecret && (
            <Icon
              icon={isRevealed ? "heroicons:lock-open" : "heroicons:lock-closed"}
              width={13}
              className={isRevealed ? "text-emerald-500" : "text-amber-500"}
              title={isRevealed ? "Real name revealed" : "Secret-coded product"}
            />
          )}
          <span className="truncate">{displayName}</span>
        </div>
        );
      },
    },
    {
      name: "Production → Destination",
      selector: (r) => r.sectorName,
      sortable: true,
      minWidth: "190px",
      cell: (r) => (
        <div className="flex flex-col items-start gap-1 py-1">
          <ScmSectorBadge name={r.sectorName} variant="source" />
          <ScmSectorBadge name={r.destinationSectorName || r.sectorName} variant="destination" />
        </div>
      ),
    },
    {
      name: "Planned Qty",
      selector: (r) => r.plannedQty,
      sortable: true,
      right: true,
      width: "120px",
    },
    {
      name: "Actual Qty",
      selector: (r) => r.actualQty,
      sortable: true,
      right: true,
      width: "120px",
    },
    {
      name: "Yield %",
      width: "110px",
      right: true,
      cell: (r) => {
        const pct = resolveYieldPct(r);
        return (
          <span className={`font-semibold ${pct >= 95 ? "text-green-600" : pct >= 80 ? "text-yellow-500" : "text-red-500"}`}>
            {pct}%
          </span>
        );
      },
    },
    {
      name: "Extra Items",
      selector: (r) => r.extraItemsCount || 0,
      sortable: true,
      minWidth: "190px",
      cell: (r) => {
        const extras = Array.isArray(r.extraItems) ? r.extraItems : [];
        if (extras.length === 0) {
          return <span className="text-slate-400">-</span>;
        }
        const tooltip = extras
          .map(
            (extra) =>
              `${extra.productName} - ${Number(extra.requiredQty || 0).toLocaleString()}${extra.uomName ? ` ${extra.uomName}` : ""}${extra.reason ? ` (${extra.reason})` : ""}${extra.addedBy ? ` — added by ${extra.addedBy}` : ""}${extra.addedAt ? ` on ${extra.addedAt}` : ""}`,
          )
          .join("\n");
        return (
          <div className="flex flex-col items-start gap-0.5 py-1" title={tooltip}>
            <span className="rounded-full border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300">
              {extras.length} extra item{extras.length === 1 ? "" : "s"}
            </span>
            {extras.slice(0, 2).map((extra, index) => (
              <span key={extra.id || index} className="max-w-[170px] truncate text-[11px] text-slate-600 dark:text-slate-300">
                {extra.productName} · {Number(extra.requiredQty || 0).toLocaleString()}
                {extra.uomName ? ` ${extra.uomName}` : ""}
              </span>
            ))}
            {extras.length > 2 ? (
              <span className="text-[11px] text-slate-400">+{extras.length - 2} more</span>
            ) : null}
          </div>
        );
      },
    },
    {
      name: "Unit cost",
      selector: (r) => Number(r.unitCost || 0),
      sortable: true,
      right: true,
      width: "140px",
      cell: (r) => (
        <span className="font-medium text-slate-700 dark:text-slate-200">
          {Number(r.unitCost) > 0
            ? `${formatCurrency(r.unitCost)}${r.uomName ? ` / ${r.uomName}` : ""}`
            : "-"}
        </span>
      ),
    },
    // {
    //   name: "Status",
    //   cell: (r) =>
    //     canUpdate && r.status === "draft" ? (
    //       <button
    //         type="button"
    //         onClick={(e) => {
    //           e.stopPropagation();
    //           setSelectedForStatus({ action: "status", data: r });
    //         }}
    //         className="border-0 bg-transparent p-0 text-left transition-opacity hover:opacity-80"
    //         title="Update production output status"
    //       >
    //         <ScmStatusBadge status={r.status} />
    //       </button>
    //     ) : (
    //       <ScmStatusBadge status={r.status} />
    //     ),
    // },
    {
      name: "Labour Bill",
      selector: (r) => resolveLabourBill(r),
      sortable: true,
      right: true,
      width: "170px",
      cell: (r) => {
        const labourName = r.labourId ? labourMap[String(r.labourId)] || `Labour #${r.labourId}` : "";
        return (
          <div className="flex flex-col items-end py-1 leading-tight">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {formatCurrency(resolveLabourBill(r))}
            </span>
            {labourName ? (
              <span className="max-w-[150px] truncate text-[11px] text-slate-500 dark:text-slate-400" title={labourName}>
                {labourName}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      id: "attribution",
      name: "Attribution",
      sortable: false,
      grow: 0,
      minWidth: "160px",
      style: { overflow: "hidden" },
      cell: (row) => (
        <ScmAttributionCell
          record={row}
          submittedBy={row.submitter ?? row.producedBy}
          approvedBy={row.approver ?? row.verifiedBy}
        />
      ),
    },
    {
      name: "Actions",
      width: "190px",
      right: true,
      cell: (r) => {
        const isDraft = r.status === "draft";

        return (
          <div className="flex items-center justify-end gap-1">
            <button
              title="View"
              className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-700"
              onClick={(e) => {
                e.stopPropagation();
                prefetchNavigate(`/production-output-details/${r.id}`, {
                  source: "action-button",
                });
              }}
            >
              <Icon icon="heroicons:eye" className="h-5 w-5 text-slate-500" />
            </button>

            {canUpdate && isDraft ? (
              <>
                <button
                  title="Edit draft"
                  className="rounded p-1 hover:bg-sky-50 disabled:opacity-50 dark:hover:bg-sky-900/20"
                  onClick={(e) => {
                    e.stopPropagation();
                    prefetchNavigate(`/production-output-update/${r.id}`, {
                      source: "action-button",
                    });
                  }}
                >
                  <Icon
                    icon="heroicons:pencil-square"
                    className="h-5 w-5 text-sky-600"
                  />
                </button>

                <button
                  title="Update status"
                  className="rounded p-1 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
                  // onClick={(e) => {
                  //   e.stopPropagation();
                  //   setSelectedForStatus({
                  //     action: "status",
                  //     data: r,
                  //   });
                  // }}
                  onClick={(e) => {
                    e.stopPropagation();
                    openStatusFlow(r);          // was: setSelectedForStatus({ action: "status", data: r })
                  }}
                >
                  <Icon
                    icon="heroicons:arrows-right-left"
                    className="h-5 w-5 text-emerald-600"
                  />
                </button>
              </>
            ) : null}
          </div>
        );
      },
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Production output access required"
        message="This account does not have production-output read permission, so output postings are hidden."
      />
    );
  }

  return (
    <div className="min-w-0 w-full space-y-5 pb-8">
      <ScmPageHeader
        title="Production Output"
        subtitle="Save outputs as drafts, then post them to stock when finalized"
      >
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {canPrint && (
          <ScmActionButton
            icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
            label={printView.showPrintView ? "Back to Table" : "Print Report"}
            variant="info"
            onClick={printView.toggleSummaryView}
          />
        )}
        {/* Secret product name reveal — only rendered for users holding
            productionOutput.viewSecretName. Applies to the Product column
            and the expanded items row below. */}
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
            label="Record Output"
            variant="primary"
            onClick={() => navigate("/production-output-create")}
          />
        )}
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="production_output_summary_report"
          rows={resolvePrintRows(printView, records)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          filters={appliedFilters}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : records,
              {
                orientation: printView.printOrientation,
                searchCriteria: appliedFilters,
              },
            )
          }
        />
      ) : (
        <>
          {error && (
            <div className="mb-4 flex items-start gap-3 rounded-lg border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 p-3 dark:border-red-800 dark:from-red-950/40 dark:to-rose-950/40">
              <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
            </div>
          )}

          <section className="rounded-[28px] border border-slate-200/80 bg-slate-50/95 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/90">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
              <div className="space-y-2">
                <div className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  Production posting
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                    Output queue
                  </h3>
                  <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200">
                    <span className="text-[10px] uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                      Filters
                    </span>
                    {activeFilterCount} active
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              {statCards.map((card) => (
                <Tooltip key={card.label} content={card.tooltip} theme="dark" animation="shift-away" placement="top">
                  <div className="overflow-hidden rounded-[22px] border border-slate-200/80 bg-white/90 p-3 shadow-sm dark:border-slate-700/80 dark:bg-slate-950/40">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                          {card.label}
                        </p>
                        <p className="mt-1 truncate text-lg font-black leading-tight text-slate-800 dark:text-slate-100">
                          {card.value}
                        </p>
                      </div>
                      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${card.iconBg}`}>
                        <Icon icon={card.icon} className="text-base" />
                      </div>
                    </div>
                  </div>
                </Tooltip>
              ))}
            </div>
          </section>

          <section className="rounded-[28px] border border-slate-200/80 bg-white/95 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/90">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                  Local stock
                </div>
                <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                  Unused materials on completed work orders
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Return leftover funded local stock to the sector after work-order completion.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQtySortOrder((prev) => (prev === "desc" ? "asc" : "desc"))}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Icon icon={qtySortOrder === "desc" ? "heroicons:bars-arrow-down" : "heroicons:bars-arrow-up"} className="text-sm" />
                {qtySortOrder === "desc" ? "Qty: Highest first" : "Qty: Lowest first"}
              </button>
              <button
                type="button"
                onClick={() => loadLeftovers()}
                disabled={leftoversLoading || Boolean(returningWorkOrderId)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Icon icon={leftoversLoading ? "heroicons:arrow-path" : "heroicons:arrow-path"} className={leftoversLoading ? "animate-spin text-sm" : "text-sm"} />
                Refresh
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {leftoversLoading && leftovers.length === 0 ? (
                <div className="rounded-[22px] border border-dashed border-slate-200 bg-slate-50/80 px-4 py-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-950/30 dark:text-slate-400">
                  Loading leftovers…
                </div>
              ) : leftovers.length === 0 ? (
                <div className="rounded-[22px] border border-dashed border-slate-200 bg-slate-50/80 px-4 py-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-950/30 dark:text-slate-400">
                  No unused local-stock leftovers on completed work orders.
                </div>
              ) : (
                leftovers.map((row) => {
                  const workOrderId = row.workOrderId || row.id;
                  const items = [...(Array.isArray(row.leftoverItems) ? row.leftoverItems : [])].sort((a, b) => {
                    const diff = (Number(a.unusedReturnableQty) || 0) - (Number(b.unusedReturnableQty) || 0);
                    return qtySortOrder === "desc" ? -diff : diff;
                  });
                  const returning = returningWorkOrderId === workOrderId;

                  return (
                    <div
                      key={workOrderId || row.workOrderNo}
                      className="rounded-[22px] border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-700/80 dark:bg-slate-950/40"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                              {row.workOrderNo || row.code || `WO #${workOrderId}`}
                            </p>
                            <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                              {row.status || "completed"}
                            </span>
                          </div>
                          <ul className="space-y-1">
                            {items.map((item) => (
                              <li key={item.id || item.productId} className="text-sm text-slate-600 dark:text-slate-300">
                                <span className="font-medium text-slate-800 dark:text-slate-100">{leftoverProductName(item)}</span>
                                <span className="text-slate-400"> · </span>
                                unused {Number(item.unusedReturnableQty || 0).toLocaleString()}
                              </li>
                            ))}
                          </ul>
                        </div>
                        {canReturnLeftovers ? (
                          <button
                            type="button"
                            disabled={returning || leftoversLoading}
                            onClick={() => handleReturnLeftover(workOrderId)}
                            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <Icon icon={returning ? "heroicons:arrow-path" : "heroicons:arrow-uturn-left"} className={returning ? "animate-spin text-sm" : "text-sm"} />
                            {returning ? "Returning…" : "Return to sector"}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <div className="min-w-0 space-y-6">
            <div className="rounded-[30px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-slate-900/90">
              <ScmFilterBar
                title={
                  <span className="inline-flex items-center gap-2">
                    Production Output Filters
                    <InfoTooltip content="Server filtering is applied when you click Search. Production sector is where work happened. Destination sector is where finished goods are received." />
                  </span>
                }
                onSearch={handleSearch}
                onReset={handleReset}
                onSync={handleFilterSync}
                syncing={filterSyncing || tableSyncing || loading}
              >
                <div>
                  <LabelField htmlFor="productionOutputSearch">Search</LabelField>
                  <input
                    id="productionOutputSearch"
                    value={filters.search}
                    onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
                    placeholder="Code, work order, product..."
                    className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50"
                  />
                </div>
                <div>
                  <LabelField htmlFor="productionOutputStatus">Status</LabelField>
                  <ScmSearchableSelect
                    id="productionOutputStatus"
                    options={STATUS_OPTIONS}
                    value={filters.status}
                    onChange={(value) => setFilters((current) => ({ ...current, status: value }))}
                    placeholder="All statuses"
                  />
                </div>
                <div>
                  <LabelField htmlFor="productionOutputSector">Production sector</LabelField>
                  <ScmSearchableSelect
                    id="productionOutputSector"
                    options={sectorOptions}
                    value={filters.sectorId}
                    onChange={(value) => setFilters((current) => ({ ...current, sectorId: value }))}
                    placeholder="All sectors"
                  />
                </div>
                <div>
                  <LabelField htmlFor="productionOutputDestination">Destination sector</LabelField>
                  <ScmSearchableSelect
                    id="productionOutputDestination"
                    options={sectorOptions}
                    value={filters.destinationSectorId}
                    onChange={(value) => setFilters((current) => ({ ...current, destinationSectorId: value }))}
                    placeholder="All destination sectors"
                  />
                </div>
                <div>
                  <LabelField htmlFor="productionOutputCategory">Category</LabelField>
                  <ScmSearchableSelect
                    id="productionOutputCategory"
                    options={[{ value: "", label: "All categories" }, ...hierarchyFilters.categoryOptions]}
                    value={hierarchyFilters.categoryId}
                    onChange={(value) => {
                      hierarchyFilters.setCategoryId(value);
                      hierarchyFilters.setSubCategoryId("");
                      hierarchyFilters.setChildCategoryId("");
                    }}
                    placeholder="All categories"
                  />
                </div>
                {/* Category sits beside Destination sector; Sub / Child stay compact and Product gets the extra room. */}
                <div className="col-span-full flex w-full basis-full flex-col gap-3 sm:flex-row sm:gap-2">
                    <div className="min-w-0 sm:flex-[0.7_1_0%]">
                      <LabelField htmlFor="productionOutputSubCategory">Sub Category</LabelField>
                      <ScmSearchableSelect
                        id="productionOutputSubCategory"
                        options={[{ value: "", label: "All sub categories" }, ...hierarchyFilters.subCategoryOptions]}
                        value={hierarchyFilters.subCategoryId}
                        onChange={(value) => {
                          hierarchyFilters.setSubCategoryId(value);
                          hierarchyFilters.setChildCategoryId("");
                        }}
                        placeholder="All sub categories"
                      />
                    </div>
                    <div className="min-w-0 sm:flex-[0.7_1_0%]">
                      <LabelField htmlFor="productionOutputChildCategory">Child Category</LabelField>
                      <ScmSearchableSelect
                        id="productionOutputChildCategory"
                        options={[{ value: "", label: "All child categories" }, ...hierarchyFilters.childCategoryOptions]}
                        value={hierarchyFilters.childCategoryId}
                        onChange={(value) => hierarchyFilters.setChildCategoryId(value)}
                        placeholder="All child categories"
                      />
                    </div>
                    <div className="min-w-0 sm:flex-[2_1_0%]">
                      <LabelField htmlFor="productionOutputProduct">Product</LabelField>
                      <ScmAsyncProductSelect
                        id="productionOutputProduct"
                        searchController={hierarchyFilters.productSearch}
                        value={hierarchyFilters.productId ? String(hierarchyFilters.productId) : ""}
                        onChange={(value) => hierarchyFilters.setProductId(value)}
                        placeholder="All products"
                        includeAllOption
                        allOptionLabel="All products"
                      />
                    </div>
                </div>
                <div>
                  <LabelField htmlFor="productionOutputLabour">Labour</LabelField>
                  <ScmSearchableSelect
                    id="productionOutputLabour"
                    options={[{ value: "", label: "All labours" }, ...labourOptions]}
                    value={filters.labourId}
                    onChange={(value) => setFilters((current) => ({ ...current, labourId: value }))}
                    placeholder="All labours"
                  />
                </div>
                <ScmDateRangeFields
                  startDate={filters.startDate}
                  endDate={filters.endDate}
                  onStartDateChange={(value) => setFilters((current) => ({ ...current, startDate: value }))}
                  onEndDateChange={(value) => setFilters((current) => ({ ...current, endDate: value }))}
                  startLabel="Output from"
                  endLabel="Output to"
                  startId="productionOutputStartDate"
                  endId="productionOutputEndDate"
                />
              </ScmFilterBar>
            </div>

            <section className="relative rounded-[30px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-slate-900/90">
              {/* Sits in the table toolbar, just left of the "Columns" button.
                  Positioned over ScmDataTable's header because the table has no slot for extra toolbar buttons. */}
              <button
                type="button"
                onClick={() => setAvgCostOpen(true)}
                disabled={!canRead}
                title="Average unit cost by product for the applied filters"
                className="absolute right-[170px] top-[29px] z-10 inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Icon icon="heroicons-outline:calculator" className="h-4 w-4" />
                Avg Cost
              </button>
              <ScmDataTable
                title={
                  <span className="inline-flex items-center gap-1.5">
                    Production Output List
                    <InfoTooltip content="Use the chevron on any row to preview the finished-goods line. Reverse is available only with production-output update permission. Use View to open details in a new tab." />
                  </span>
                }
                description="Refresh the current production-output page using the active server-side dataset."
                tableKey="production-output-index-v3"
                columns={columns}
                data={records}
                loading={loading}
                onSync={syncProductionOutputs}
                syncing={tableSyncing}
                syncDisabled={loading || tableSyncing}
                syncLabel="Sync production-output table"
                onRowClicked={(r) => {
                  window.open(`/production-output-details/${r.id}`, "_blank", "noopener,noreferrer");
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
                expandableRowsComponent={ProductionOutputExpandedRow}
                onRowExpandToggled={(expanded, row) => {
                  if (expanded) {
                    loadProductionOutputDetails(row.id);
                  }
                }}
              />
            </section>
          </div>
        </>
      )}

      {shortfallPrompt && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
        <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-slate-800">
          <h3 className="mb-2 text-base font-semibold text-slate-800 dark:text-slate-100">
            Output is less than the work order quantity
          </h3>
          <p className="mb-1 text-sm text-slate-600 dark:text-slate-300">
            {shortfallPrompt.preview.workOrderNo}: planned {shortfallPrompt.preview.plannedQty}, produced after this post{" "}
            {shortfallPrompt.preview.producedQty} {shortfallPrompt.preview.uom}.
          </p>
          <p className="mb-3 text-sm font-semibold text-red-600 dark:text-red-400">
            Short by {shortfallPrompt.preview.shortQty} {shortfallPrompt.preview.uom}
          </p>
          <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">
            Do you want to post this output and complete the work order? A completed work order no longer accepts production output.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={postingShort}
              onClick={() => { const row = shortfallPrompt.row; setShortfallPrompt(null); setSelectedForStatus({ action: "status", data: row }); }}
              className="rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              More options
            </button>
            <button
              type="button"
              disabled={postingShort}
              onClick={() => handlePostWithShortfall(false)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:text-slate-200"
            >
              Post only
            </button>
            <button
              type="button"
              disabled={postingShort}
              onClick={() => handlePostWithShortfall(true)}
              className="rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
            >
              Post &amp; complete work order
            </button>
          </div>
        </div>
      </div>
    )}

      {selectedForStatus && (
        <ActionUpdateForm
          selected={selectedForStatus}
          setSelected={setSelectedForStatus}
          service={productionOutputService}
          actionMap={PRODUCTION_ACTION_MAP}
          statusOptions={PRODUCTION_STATUS_OPTIONS}
          steps={PRODUCTION_STEPS}
          rules={PRODUCTION_TRANSITION_RULES}
          onSuccess={handleStatusWorkflowSuccess}
          title="Update Production Status"
        />
      )}

      <AverageUnitCostModal
        open={avgCostOpen}
        onClose={() => setAvgCostOpen(false)}
        loading={avgCostLoading}
        items={avgCostItems}
        rangeLabel={formatRangeLabel(appliedFilters.startDate, appliedFilters.endDate)}
        hasFilters={hasAvgFilters}
        onPrint={handlePrintAvgCost}
      />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="production_output_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}