import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmActionButton,
  ScmAsyncProductSelect,
  ScmAttributionCell,
  ScmPageHeader,
  ScmFilterBar,
  ScmDataTable,
  ScmDateRangeFields,
  ScmSearchableSelect,
  ScmSectorBadge,
  ScmStatusBadge,
  SCM_DEFAULT_PAGE_SIZE,
} from "@/components/scm";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import WorkOrderService from "@/services/WorkOrderService";
import SectorService, { sectorCodeOf, sectorLabel } from "@/services/SectorService";
import { Icon } from "@iconify/react";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import PriorityUpdateForm from "@/components/common/PriorityUpdateForm";
import clsx from "clsx";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";



const workOrderService = new WorkOrderService();
const sectorService = new SectorService();

// Sorts rows a?z by product name (case-insensitive, natural numeric order).
// Rows with no resolvable name are grouped together (kept in their original
// relative order) after the named rows, instead of being scattered by index.
function sortRowsByProductName(items = [], getName) {
  return items
    .map((item, index) => ({ item, index, name: String(getName(item) || "").trim() }))
    .sort((a, b) => {
      const aHasName = a.name.length > 0;
      const bHasName = b.name.length > 0;
      if (aHasName !== bHasName) {
        return aHasName ? -1 : 1;
      }
      if (!aHasName) {
        return a.index - b.index;
      }
      const cmp = a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
      return cmp !== 0 ? cmp : a.index - b.index;
    })
    .map(({ item }) => item);
}

// Orders rows by quantity: "desc" = highest qty first, "asc" = lowest qty first.
// Ties fall back to the a?z product-name order so the list stays stable.
function sortRowsByQty(items = [], getQty, getName, order = "desc") {
  return sortRowsByProductName(items, getName).sort((a, b) => {
    const diff = (Number(getQty(a)) || 0) - (Number(getQty(b)) || 0);
    return order === "desc" ? -diff : diff;
  });
}

const PRODUCTION_TYPE_OPTIONS = ["Finished Feed", "Engineering", "General", "Wood Works", "Interior"];

const STATUS_FILTER_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "pending_approval", label: "Pending Approval" },
  { value: "approved", label: "Approved" },
  { value: "released", label: "Released" },
  { value: "materials_allocated", label: "Materials Allocated" },
  { value: "in_progress", label: "In Progress" },
  { value: "on_hold", label: "On Hold" },
  { value: "completed", label: "Completed" },
  { value: "closed", label: "Closed" },
  { value: "cancelled", label: "Cancelled" },
];

export default function WorkOrderIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);

  // Product hierarchy (Category / Sub-Category / Child-Category / Product) filters.
  // live: false -> selections only take effect once "Apply Filters" is clicked.
  const hierarchyFilters = useProductHierarchyFilters({ live: false });

  // Individual filter inputs (draft values, not yet applied)
  const [workOrderNoInput, setWorkOrderNoInput] = useState("");
  const [statusInput, setStatusInput] = useState("");
  const [sectorInput, setSectorInput] = useState("");
  const [productionTypeInput, setProductionTypeInput] = useState("");
  const [startDateInput, setStartDateInput] = useState("");
  const [endDateInput, setEndDateInput] = useState("");

  // Applied filter values � only updated when the user clicks "Apply Filters".
  const [appliedFilters, setAppliedFilters] = useState({
    workOrderNo: "",
    status: "",
    sectorId: "",
    productionType: "",
    startDate: "",
    endDate: "",
  });

  const [sectors, setSectors] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.workOrder.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.workOrder.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.workOrder.update],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.workOrder.print],
    user?.permissions || [],
  );
  const canApprove = authorizationService.canRender(
    [permissions.workOrder.approve],
    user?.permissions || [],
  );
  // Gates the "Reveal secret names" toggle � separate from workOrder.read,
  // so someone can see work orders without being able to unmask which real
  // product a secret-coded finished good / material actually is. Requires
  // a `viewSecretName` key under `permissions.workOrder` in
  // @/constant/permissions (and the matching backend permission) � add it
  // there if it doesn't exist yet.
  const canViewSecretName = authorizationService.canRender(
    [permissions.workOrder.viewSecretName],
    user?.permissions || [],
  );
  // Page-wide toggle: on by default for permitted users, so secret-coded products still show
  // their masked productName until a permitted user explicitly reveals them.
  const [revealSecretNames, setRevealSecretNames] = useState(true);
  // Expanded materials list: "desc" = highest required qty first, "asc" = lowest first.
  const [qtySortOrder, setQtySortOrder] = useState("name"); // "name" = A ? Z (default), "desc" = highest qty first, "asc" = lowest qty first
  const printView = useScmSummaryPrint("work_order_summary_report", {
    canPrint,
    buildListParams: () => queryParams,
    fetchListPage: (params) => workOrderService.getAll(params),
  });
  const [tableSyncing, setTableSyncing] = useState(false);

  const sectorOptions = useMemo(
    () => [
      { value: "", label: "All sectors" },
      ...(sectors || []).map((sector) => ({
        value: String(sector.id),
        // `Name (SectorCode)` � the code is HRM-assigned and read-only.
        label: sectorLabel(
          { ...sector, name: sector.name || sector.salesPointName },
          `Sector #${sector.id}`,
        ),
        code: sectorCodeOf(sector),
      })),
    ],
    [sectors],
  );

  // Combined server-side query params: product hierarchy + individual filters.
  // Nothing here is auto-applied on keystroke � appliedFilters (and the hierarchy
  // hook's applied state) only change when the user clicks "Apply Filters".
  const queryParams = useMemo(
    () => ({
      ...hierarchyFilters.queryParams,
      workOrderNo: appliedFilters.workOrderNo || undefined,
      status: appliedFilters.status || undefined,
      sectorId: appliedFilters.sectorId || undefined,
      productionType: appliedFilters.productionType || undefined,
      startDate: appliedFilters.startDate || undefined,
      endDate: appliedFilters.endDate || undefined,
    }),
    [hierarchyFilters.queryParams, appliedFilters],
  );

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
        const [response] = await Promise.all([
          workOrderService.getAll({ limit: perPage, page, ...queryParams }),
          sectorService.getSectorFilterList().then((items) => {
            if (active) {
              setSectors(items || []);
            }
          }),
        ]);

        if (active) {
          setRecords(response.items || []);
          setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
        }
      } catch (loadError) {
        if (active) {
          setError(
            workOrderService.getErrorMessage(
              loadError,
              "Failed to load work orders.",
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
  }, [canRead, page, perPage, hierarchyFilters.appliedKey, appliedFilters]);

  async function syncWorkOrders() {
    setTableSyncing(true);
    setError("");

    try {
      const [response, sectorItems] = await Promise.all([
        workOrderService.getAll({ limit: perPage, page, ...queryParams }),
        sectorService.getSectorFilterList(),
      ]);
      setRecords(response.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
      setSectors(sectorItems || []);
    } catch (loadError) {
      setError(
        workOrderService.getErrorMessage(
          loadError,
          "Failed to refresh work orders.",
        ),
      );
    } finally {
      setTableSyncing(false);
    }
  }

  // Only fires on explicit user action � this is the "no auto search" gate.
  const applyFilters = () => {
    hierarchyFilters.apply();
    setAppliedFilters({
      workOrderNo: workOrderNoInput.trim(),
      status: statusInput,
      sectorId: sectorInput,
      productionType: productionTypeInput,
      startDate: startDateInput,
      endDate: endDateInput,
    });
    setPage(1);
  };

  const resetFilters = () => {
    hierarchyFilters.reset();
    setWorkOrderNoInput("");
    setStatusInput("");
    setSectorInput("");
    setProductionTypeInput("");
    setStartDateInput("");
    setEndDateInput("");
    setAppliedFilters({
      workOrderNo: "",
      status: "",
      sectorId: "",
      productionType: "",
      startDate: "",
      endDate: "",
    });
    setPage(1);
  };

  // status update action map and options
  
  const ACTION_MAP = {
  submit: "submit",
  approve: "approve",
  release: "release",
  releaseMaterials: "releaseMaterials",
  allocateMaterials: "allocateMaterials",
  start: "start",
  // hold: "hold",
  // resume: "resume",
  complete: "complete",
  close: "close",
  cancel: "cancel",
  
};

const STATUS_OPTIONS = [
  { label: "Submit for Approval", value: "submit" },
  { label: "Approve Work Order", value: "approve" },
  { label: "Release to Floor", value: "release" },
  { label: "Release materials (issue to line)", value: "releaseMaterials" },
  { label: "Allocate materials", value: "allocateMaterials" },
  { label: "Start Production", value: "start" },
  // { label: "Hold Work Order", value: "hold" },
  // { label: "Resume Work Order", value: "resume" },
  { label: "Mark as Completed", value: "complete" },
  { label: "Close Work Order", value: "close" },
  { label: "Cancel Work Order", value: "cancel" },
];

const TRANSITION_RULES = {
  draft: ["submit", "cancel"],
  pending_approval: ["approve", "cancel"],
  approved: ["release", "cancel"],
  released: ["allocateMaterials", "start", "cancel"],
  materials_allocated: [ "start", "cancel"],
  in_progress: ["complete", "cancel"],
  // on_hold: ["resume", "cancel"],
  completed: ["close"],
  closed: [],
  cancelled: [],

};

const steps = [
  { key: "draft", label: "Draft" },
  { key: "pending_approval", label: "Pending Approval" },
  { key: "approved", label: "Approved" },
  { key: "released", label: "Released", aliases: ["materials_allocated"] },
  { key: "in_progress", label: "In Progress" },
  // { key: "on_hold", label: "On Hold" },
  { key: "completed", label: "Completed" },
  { key: "closed", label: "Closed" },
  { key: "cancelled", label: "Cancelled" }
];


const priorityOptions = [
  { label: "Low", value: "low" },
  { label: "Normal", value: "normal" },
  { label: "High", value: "high" },
  { label: "Urgent", value: "urgent" },
];


  const handleReload = () => {
        syncWorkOrders(); 
      }

  const [selectedForStatus, setSelectedForStatus] = useState(null);
  const [selectedForPriority, setSelectedForPriority] = useState(null);

  // Filtering (category/sub/child/product, WO No, status, production type,
  // date range) now happens server-side via queryParams, so the table renders
  // `records` as-is.

// Expandable row 

const [expandedData, setExpandedData] = useState({});
const [loadingExpand, setLoadingExpand] = useState({});

const loadWorkOrderDetails = async (id) => {
  if (expandedData[id]) return;

  setLoadingExpand((prev) => ({ ...prev, [id]: true }));

  try {
    const res = await workOrderService.getOne(id);

    setExpandedData((prev) => ({
      ...prev,
      [id]: res,
    }));
  } catch (err) {
    console.error("Failed to load work order details", err);
  } finally {
    setLoadingExpand((prev) => ({ ...prev, [id]: false }));
  }
};


// For a secret-coded product, the masked `secretCode` is what everyone sees
// by default. The real `productName` only surfaces when the viewer holds
// workOrder.viewSecretName AND the page toggle is on. Non-secret products
// always just show their normal name.
const resolveProductName = (product, fallbackName) => {
  if (!product?.isSecretCode) {
    return fallbackName || product?.productName || "Unknown Product";
  }
  if (canViewSecretName && revealSecretNames) {
    return product?.productName || fallbackName || "Unknown Product";
  }
  return product?.secretCode || "Secret-coded product";
};

const WorkOrderExpandedRow = ({ data }) => {
  const full = expandedData[data.id];
  const loading = loadingExpand[data.id];

  // Logic to find the items list regardless of wrapper key
  const items = useMemo(() => {
    if (!full) return [];
    // Check various common API response structures
    const rows = full.items || full.data?.items || (Array.isArray(full.data) ? full.data : []);
    // Sort by the name actually shown (secret-coded products sort by their secretCode while masked).
    const getDisplayName = (item) =>
      resolveProductName(item.product, item.product?.productName || item.productName || item.name);
    if (qtySortOrder === "name") {
      return sortRowsByProductName(rows, getDisplayName);
    }
    return sortRowsByQty(rows, (item) => item.requiredQty, getDisplayName, qtySortOrder);
  }, [full, qtySortOrder, revealSecretNames, canViewSecretName]);

  return (
    <div className="bg-slate-50 dark:bg-slate-900 border-t border-b border-slate-200 dark:border-slate-700">
      {/* ... Header remains the same ... */}

      <div className="p-4 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <Th className="max-w-none text-left">Status</Th>
              <Th className="text-left">Product</Th>
              <Th>Required</Th>
              <Th>Issued</Th>
              <Th>Consumed</Th>
              <Th>Returned</Th>
              <Th>UOM</Th>
              <Th className="text-right">Cost</Th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <Td colSpan={7} className="text-center py-10">
                  <div className="flex justify-center items-center gap-2">
                    <Icon icon="line-md:loading-twotone-loop" width={20} />
                    <span>Fetching material details...</span>
                  </div>
                </Td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <Td colSpan={7} className="text-center text-slate-400 py-8">
                  No materials found for this work order.
                </Td>
              </tr>
            ) : (
              items.map((item, index) => (
                <tr key={item.id || item.workOrderItemId || item.productId || `${item.productName || item.name || "material"}-${index}`} className="hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                  <Td className="font-medium">
                      <ScmStatusBadge status={item.status} />
                    </Td>
                  <Td className="text-left">
                    {(() => {
                      const fallbackName = item.product?.productName || item.productName || item.name || "Unknown Product";
                      const isSecret = !!item?.product?.isSecretCode;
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
                  </Td>
                  <Td>{item.requiredQty ?? 0}</Td>
                  <Td>{item.issuedQty ?? 0}</Td>
                  <Td className="font-medium text-emerald-600">{item.consumedQty ?? 0}</Td>
                  <Td className="text-amber-600">{item.returnedQty ?? 0}</Td>
                  <Td>{item.uom || "pcs"}</Td>
                  <Td className="text-right font-semibold">
                    {(item.totalCost || 0).toLocaleString()}
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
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
          if (!canApprove) {
            toast.info("Work-order approve permission is required to change status from the list.");
            return;
          }
          setSelectedForStatus({ action: "status", data: r });
        }}
        className="cursor-pointer hover:opacity-80"
      >
        <ScmStatusBadge status={r.status} />
      </div>
    ),
  },
    {
      name: "WO Code",
      selector: (r) => r.code,
      cell: (r) => printView.renderIdentifierButton(r),
      sortable: true,
    },
    {
      name: "Product",
      selector: (r) => r.productName,
      sortable: true,
      grow: 1,
      cell: (r) => {
        const isSecret = !!r?.product?.isSecretCode;
        const isRevealed = isSecret && canViewSecretName && revealSecretNames;
        const displayName = resolveProductName(r.product, r.productName);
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
      },
    },
    {
      name: "Sector",
      selector: (r) => r.sectorName,
      sortable: true,
      cell: (r) => <ScmSectorBadge name={r.sectorName} code={r.sectorCode} />,
      width: "160px",
    },
    { name: "BOM Ref", selector: (r) => r.bomCode, width: "120px" },
    // { name: "Planned Qty", selector: (r) => r.plannedQty, width: "110px" },
    {
      name: "Planned Qty",
      selector: (r) => Number(r.plannedQty || 0),
      sortable: true,
      width: "130px",
      cell: (r) => (
        <div className="text-right tabular-nums">
          {Number(r.plannedQty || 0) > 0
            ? `${Number(r.plannedQty).toLocaleString()}${r.uom ? ` ${r.uom}` : ""}`
            : "-"}
        </div>
      ),
    },
    {
      name: "Unit cost",
      selector: (r) => Number(r.unitCost || 0),
      sortable: true,
      right: true,
      width: "150px",
      cell: (r) => (
        <div className="text-right">
          <div className="font-medium tabular-nums text-slate-700 dark:text-slate-200">
            {Number(r.unitCost) > 0
              ? `${Number(r.unitCost).toFixed(2)}${r.uom ? ` / ${r.uom}` : ""}`
              : "-"}
          </div>
          {Number(r.unitCost) > 0 && (
            <div className={clsx(
              "text-[10px] uppercase tracking-wide",
              r.unitCostBasis === "actual" ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400 dark:text-slate-500",
            )}>
              {r.unitCostBasis === "actual" ? "actual" : "estimated"}
            </div>
          )}
        </div>
      ),
    },
    {
      name: "Start Date",
      selector: (r) => r.plannedStartDate,
      sortable: true,
      width: "110px",
    },
    { name: "End Date", selector: (r) => r.plannedEndDate, width: "110px" },

    {
    name: "Priority",
    width: "110px",
    sortable: true,
    selector: (r) => r.priority,
    cell: (r) => (
      <div
        onClick={(e) => {
          e.stopPropagation(); // Prevent row click navigation
          setSelectedForPriority({ action: "priority", data: r });
        }}
        className={clsx(
          "cursor-pointer px-2 py-1 rounded text-[10px] font-bold uppercase border transition-all hover:brightness-95",
          r.priority === "urgent" && "bg-rose-100 text-rose-700 border-rose-200",
          r.priority === "high" && "bg-orange-100 text-orange-700 border-orange-200",
          r.priority === "normal" && "bg-blue-100 text-blue-700 border-blue-200",
          r.priority === "low" && "bg-slate-100 text-slate-700 border-slate-200"
        )}
      >
        {r.priority || "normal"}
      </div>
    ),
  },
    {
      name: "Progress",
      cell: (r) => (
        <div className="flex items-center gap-2">
          <div className="h-2 w-16 rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className="h-2 rounded-full bg-green-500"
              style={{ width: `${r.progress || 0}%` }}
            />
          </div>
          <span className="text-xs">{r.progress || 0}%</span>
        </div>
      ),
    },
    // {
    //   name: "Status",
    //   cell: (r) => <ScmStatusBadge status={r.status} />,
    //   width: "130px",
    // },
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
      name: "",
      cell: (r) => (
        <div className="flex gap-1">
          <button
            onClick={() => prefetchNavigate(`/work-order-details/${r.id}`, { source: "action-button" })}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-green-600 dark:hover:bg-slate-700"
          >
            <Icon icon="heroicons:eye" width={16} />
          </button>
          {canUpdate && (
            <button
              onClick={() => navigate(`/work-order-execution/${r.id}`)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-700"
            >
              <Icon icon="heroicons:play" width={16} />
            </button>
          )}
        </div>
      ),
      width: "80px",
      ignoreRowClick: true,
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Work order access required"
        message="This account does not have work-order read permission, so production work orders are hidden."
      />
    );
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        Loading work orders...
      </div>
    );
  }

  return (
    <div className="min-w-0 w-full">
      <ScmPageHeader title="Work Orders" subtitle="Production work orders">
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
        {/* Secret product name reveal � only rendered for users holding
            workOrder.viewSecretName. Applies to the Product column and the
            expanded materials list below. */}
        <ScmActionButton
          icon={qtySortOrder === "desc" ? "heroicons:bars-arrow-down" : qtySortOrder === "asc" ? "heroicons:bars-arrow-up" : "heroicons:bars-3-bottom-left"}
          label={qtySortOrder === "desc" ? "Qty: Highest first" : qtySortOrder === "asc" ? "Qty: Lowest first" : "Material: A ? Z"}
          variant="secondary"
          onClick={() => setQtySortOrder((prev) => (prev === "name" ? "desc" : prev === "desc" ? "asc" : "name"))}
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
            label="New Work Order"
            variant="primary"
            onClick={() => navigate("/work-order-create")}
          />
        )}
      </ScmPageHeader>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="work_order_summary_report"
          rows={resolvePrintRows(printView, records)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : records,
              {
                orientation: printView.printOrientation,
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
            title="Work-order filters"
            description="Set the filters you need, then click Apply � nothing here searches automatically."
            onReset={resetFilters}
            onSearch={applyFilters}
            onSync={syncWorkOrders}
            syncing={tableSyncing}
            syncDisabled={loading || tableSyncing}
            syncLabel="Sync work orders"
          >
            <div className="min-w-0">
              <label htmlFor="workOrderFilterCategory" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Category
              </label>
              <ScmSearchableSelect
                inputId="workOrderFilterCategory"
                options={hierarchyFilters.categoryOptions}
                value={hierarchyFilters.categoryId ? String(hierarchyFilters.categoryId) : ""}
                onChange={(value) => {
                  hierarchyFilters.setCategoryId(value);
                  hierarchyFilters.setSubCategoryId("");
                  hierarchyFilters.setChildCategoryId("");
                }}
                placeholder="All categories"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="workOrderFilterSubCategory" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Sub Category
              </label>
              <ScmSearchableSelect
                inputId="workOrderFilterSubCategory"
                options={hierarchyFilters.subCategoryOptions}
                value={hierarchyFilters.subCategoryId ? String(hierarchyFilters.subCategoryId) : ""}
                onChange={(value) => {
                  hierarchyFilters.setSubCategoryId(value);
                  hierarchyFilters.setChildCategoryId("");
                }}
                placeholder="All sub categories"
                isDisabled={!hierarchyFilters.categoryOptions.length}
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="workOrderFilterChildCategory" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Child Category
              </label>
              <ScmSearchableSelect
                inputId="workOrderFilterChildCategory"
                options={hierarchyFilters.childCategoryOptions}
                value={hierarchyFilters.childCategoryId ? String(hierarchyFilters.childCategoryId) : ""}
                onChange={(value) => hierarchyFilters.setChildCategoryId(value)}
                placeholder="All child categories"
              />
            </div>

            <div className="min-w-0 col-span-2">
              <label htmlFor="workOrderFilterProduct" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Product
              </label>
              <ScmAsyncProductSelect
                inputId="workOrderFilterProduct"
                searchController={hierarchyFilters.productSearch}
                value={hierarchyFilters.productId ? String(hierarchyFilters.productId) : ""}
                onChange={(value) => hierarchyFilters.setProductId(value)}
                placeholder="All products"
                includeAllOption
                allOptionLabel="All products"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="workOrderFilterNo"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Work Order No
              </label>
              <input
                id="workOrderFilterNo"
                value={workOrderNoInput}
                onChange={(e) => setWorkOrderNoInput(e.target.value)}
                placeholder="e.g. WO-1024"
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="workOrderStatusFilter"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Status
              </label>
              <ScmSearchableSelect
                inputId="workOrderStatusFilter"
                options={STATUS_FILTER_OPTIONS}
                value={statusInput ? String(statusInput) : ""}
                onChange={(value) => setStatusInput(value)}
                placeholder="All Status"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="workOrderFilterSector"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Sector
              </label>
              <ScmSearchableSelect
                inputId="workOrderFilterSector"
                options={sectorOptions}
                value={sectorInput ? String(sectorInput) : ""}
                onChange={(value) => setSectorInput(value)}
                placeholder="All sectors"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="workOrderFilterProductionType"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Production Type
              </label>
              <ScmSearchableSelect
                inputId="workOrderFilterProductionType"
                options={PRODUCTION_TYPE_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
                value={productionTypeInput ? String(productionTypeInput) : ""}
                onChange={(value) => setProductionTypeInput(value)}
                placeholder="All types"
              />
            </div>

            <ScmDateRangeFields
              startDate={startDateInput}
              endDate={endDateInput}
              onStartDateChange={(value) => setStartDateInput(value)}
              onEndDateChange={(value) => setEndDateInput(value)}
              startLabel="Planned from"
              endLabel="Planned to"
              startId="workOrderStartDate"
              endId="workOrderEndDate"
            />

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

                {/* Priority Update Modal */}
    <PriorityUpdateForm
      selected={selectedForPriority}
      setSelected={setSelectedForPriority}
      priorityOptions={priorityOptions}
      service={workOrderService}
      handleReload={handleReload}
      fields={[
  { name: "plannedStartDate", label: "Start Date", type: "date" },
  { name: "plannedEndDate", label: "End Date", type: "date" },
]}
     
    />

          {selectedForStatus && (
      <ActionUpdateForm
        selected={selectedForStatus}
        setSelected={setSelectedForStatus}
        service={workOrderService} 
        actionMap={ACTION_MAP}
        statusOptions={STATUS_OPTIONS}
        rules={TRANSITION_RULES}
        steps={steps}
        onSuccess={syncWorkOrders} 
        title="Update Status"
      />
    )}
          <ScmDataTable
            title="Work-order list"
            description="Refresh the current work-order page using the active server-side dataset."
            tableKey="work-order-index-v2"
            columns={columns}
            data={records}
            onSync={syncWorkOrders}
            syncing={tableSyncing}
            syncDisabled={loading || tableSyncing}
            syncLabel="Sync work-order table"
             onRowClicked={(r) => {
                  window.open(
                    `/work-order-details/${r.id}`,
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
        expandableRowsComponent={WorkOrderExpandedRow}
        onRowExpandToggled={(expanded, row) => {
          if (expanded) {
            loadWorkOrderDetails(row.id);
          }
        }}
          />

     
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="work_order_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
