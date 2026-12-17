import React, { useEffect, useMemo, useState , useRef} from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmDateRangeFields,
  ScmFilterBar,
  ScmPageHeader,
  ScmProductHierarchyFields,
  ScmSearchableSelect,
  ScmSectorBadge,
  ScmStatusBadge,
  SCM_DEFAULT_PAGE_SIZE,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import RepairOrderService from "@/services/RepairOrderService";
import VendorService from "@/services/VendorService";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import { Icon } from "@iconify/react";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import Tooltip from "@/components/ui/Tooltip";
import useSidebar from "@/hooks/useSidebar";
import SectorService from "@/services/SectorService"; 
import {
  loadAccessibleSectors,
  toSectorSelectOptions,
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";


const repairOrderService = new RepairOrderService();
const vendorService = new VendorService();

function unwrapVendorSelector(result) {
  if (Array.isArray(result)) {
    return result;
  }

  if (Array.isArray(result?.data)) {
    return result.data;
  }

  return [];
}

const FILTER_LABEL_CLASSNAME =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";
const FILTER_CONTROL_CLASSNAME =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

const STATUS_FILTER_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "pending_approval", label: "Pending Approval" },
  { value: "approved", label: "Approved" },
  { value: "in_repair", label: "In Repair" },
  { value: "completed", label: "Completed" },
  { value: "returned_to_stock", label: "Returned to Stock" },
  { value: "failed", label: "Failed" },
  { value: "cancelled", label: "Cancelled" },
];

const REPAIR_TYPE_OPTIONS = [
  { value: "internal", label: "Internal Workshop" },
  { value: "external", label: "External Vendor" },
];

const ACTION_MAP = {
  submit: "submit",
  approve: "approve",
  start: "startRepair",
  stock: "returnToStock",
  cancel: "cancel",
};

const WORKFLOW_ACTION_OPTIONS = [
  { label: "Submit for Approval", value: "submit" },
  { label: "Approve Repair Order", value: "approve" },
  { label: "Start Repair Work", value: "start" },
  { label: "Return Repaired Stock", value: "stock" },
  { label: "Cancel Order", value: "cancel" },
];

const TRANSITION_RULES = {
  draft: ["submit", "cancel"],
  pending_approval: ["approve", "cancel"],
  approved: ["start", "cancel"],
  in_repair: [],
  completed: ["stock", "cancel"],
  returned_to_stock: [],
  failed: [],
  cancelled: [],
};

const WORKFLOW_STEPS = [
  { key: "draft", label: "Draft" },
  { key: "pending_approval", label: "Pending Approval" },
  { key: "approved", label: "Approved" },
  { key: "in_repair", label: "In Repair" },
  { key: "completed", label: "Completed" },
  { key: "returned_to_stock", label: "Returned" },
  { key: "failed", label: "Failed" },
  { key: "cancelled", label: "Cancelled" },
];

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber:
      "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
  };

  return (
    <div
      className={`group relative rounded-3xl border px-4 py-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
        toneClasses[tone] || toneClasses.slate
      }`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>

      <p className="mt-2 truncate text-2xl font-semibold text-slate-900 dark:text-white">
        {value}
      </p>

      {/* Tooltip */}
      <div className="pointer-events-none absolute bottom-[calc(100%+12px)] left-4 right-4 z-[9999] opacity-0 transition-all duration-200 group-hover:pointer-events-auto group-hover:opacity-100">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-600 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          {note}
        </div>
      </div>
    </div>
  );
}

function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString()}`;
}

function formatRepairTypeLabel(value) {
  return value === "external" ? "External Vendor" : "Internal Workshop";
}

function buildWorkshopLabel(record = {}) {
  if (record.repairType === "external") {
    return record.repairVendorName || "Vendor / workshop pending";
  }

  return "Internal workshop";
}

function getRepairTypeTone(value) {
  return value === "external"
    ? "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300"
    : "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300";
}

const OUTCOME_BADGES = {
  pending: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  repaired: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  partially_repaired: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  scrap_sale: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300",
  wastage: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  unrepairable: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
};

const MATERIAL_STATUS_BADGES = {
  reserved: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
  consumed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  cancelled: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
};

const FAILED_DISPOSITION_LABELS = {
  scrap_sale: "Scrap sale",
  wastage: "Wastage",
  return_to_sector: "Return to sector",
};

const COST_STATUSES = ["reserved", "consumed"];

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

function formatOutcomeLabel(value) {
  return String(value || "pending")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

// Material cost per repair line (keyed by repair item id).
function buildMaterialCostMap(materials = []) {
  const map = {};

  (materials || []).forEach((material) => {
    if (material.status && !COST_STATUSES.includes(material.status)) return;

    const total = Number(material.totalCost ?? Number(material.quantity || 0) * Number(material.unitCost || 0));
    const itemId = material.repairOrderItemId ?? material.repair_order_item_id;

    if (itemId) {
      map[itemId] = (map[itemId] || 0) + total;
    }
  });

  return map;
}

function ExpandIcon({ expanded }) {
  return (
    <span
      className={`flex h-6 w-6 items-center justify-center rounded-full border transition-colors duration-150 ${
        expanded
          ? "border-emerald-300 bg-emerald-50 text-emerald-600 dark:border-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
          : "border-slate-200 bg-white text-slate-400 hover:border-emerald-300 hover:text-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500"
      }`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        className={`h-3.5 w-3.5 transition-transform duration-150 ${expanded ? "rotate-90" : ""}`}
      >
        <path
          fillRule="evenodd"
          d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
          clipRule="evenodd"
        />
      </svg>
    </span>
  );
}

export default function RepairOrderIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [repairTypeFilter, setRepairTypeFilter] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [vendorOptions, setVendorOptions] = useState([]);
   const [sectorId, setSectorId] = useState("");
  const [sectorOptions, setSectorOptions] = useState([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const hierarchy = useProductHierarchyFilters();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [selectedForStatus, setSelectedForStatus] = useState(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.repairOrder.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.repairOrder.create],
    user?.permissions || [],
  );
   const canReadPrice = authorizationService.canRender(
    [permissions.repairOrder.price],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.repairOrder.update],
    user?.permissions || [],
  );
  const canApprove = authorizationService.canRender(
    [permissions.repairOrder.approve],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.repairOrder.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("repair_order_summary_report", {
    canPrint,
    buildListParams: () => ({
      search: search || undefined,
      status: statusFilter || undefined,
      repairType: repairTypeFilter || undefined,
      vendorId: vendorId || undefined,
      sectorId: sectorId || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      ...hierarchy.queryParams,
    }),
    fetchListPage: (params) => repairOrderService.getAll(params),
  });

  const sectorService = new SectorService();


 useEffect(() => {
    let active = true;

    sectorService
      .getSectorFilterList()
      .then((list) => {
        if (!active) {
          return;
        }

        setSectorOptions(
          filterSectorOptionsByAccess(toSectorSelectOptions(list), user),
        );
      })
      .catch((loadError) => {
        console.error("Failed to load sector options:", loadError);
        if (active) {
          setSectorOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, [user]);


  const InfoTooltip = ({ content }) => (
    <Tooltip
      content={content}
      theme="dark"
      animation="shift-away"
      placement="top"
    >
      <span className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-3.5 w-3.5"
        >
          <path
            fillRule="evenodd"
            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM8.94 6.94a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm-.25 2.56a.75.75 0 10-1.5 0v3a.75.75 0 001.5 0v-3z"
            clipRule="evenodd"
          />
        </svg>
      </span>
    </Tooltip>
  );

  const workflowOptions = useMemo(() => {
    return WORKFLOW_ACTION_OPTIONS.filter((option) => {
      if (["submit", "start"].includes(option.value)) {
        return canUpdate;
      }

      return canApprove;
    });
  }, [canApprove, canUpdate]);

  const canExecuteWorkflowAction = (action) => {
    if (["submit", "start"].includes(action)) {
      return canUpdate;
    }

    return canApprove;
  };

  const loadRecords = async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const response = await repairOrderService.getAll({
        limit: perPage,
        page,
        search: search || undefined,
        status: statusFilter || undefined,
        repairType: repairTypeFilter || undefined,
        vendorId: vendorId || undefined,
        sectorId: sectorId || undefined, 
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        ...hierarchy.queryParams,
      });
      setRecords(response.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    } catch (loadError) {
      setError(
        repairOrderService.getErrorMessage(
          loadError,
          "Failed to load repair orders.",
        ),
      );
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  const syncRepairOrders = async () => {
    setTableSyncing(true);
    try {
      await loadRecords({ showLoading: false });
    } finally {
      setTableSyncing(false);
    }
  };

  useEffect(() => {
    let active = true;

    vendorService
      .getSelector()
      .then((result) => {
        if (!active) {
          return;
        }

        setVendorOptions(
          unwrapVendorSelector(result).map((vendor) => ({
            value: String(vendor.id),
            label:
              vendor.display_name ||
              vendor.legal_name ||
              vendor.vendorName ||
              vendor.companyName ||
              vendor.name ||
              `Vendor ${vendor.id}`,
          })),
        );
      })
      .catch((loadError) => {
        console.error("Failed to load vendor options:", loadError);
        if (active) {
          setVendorOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    loadRecords();
    return undefined;
  }, [
    canRead,
    page,
    perPage,
    search,
    statusFilter,
    repairTypeFilter,
    vendorId,
     sectorId,
    startDate,
    endDate,
    hierarchy.appliedKey,
  ]);

  const approvalLaneCount = records.filter((record) =>
    ["draft", "pending_approval", "approved"].includes(record.status),
  ).length;
  const activeRepairCount = records.filter(
    (record) => record.status === "in_repair",
  ).length;
  const returnReadyCount = records.filter(
    (record) => record.status === "completed",
  ).length;
  const returnedCount = records.filter(
    (record) => record.status === "returned_to_stock",
  ).length;
  const estimatedPipelineCost = records.reduce(
    (sum, record) => sum + Number(record.estimatedCost || 0),
    0,
  );
  const actualRepairCost = records.reduce(
    (sum, record) => sum + Number(record.actualCost || 0),
    0,
  );



    const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
    const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);
  

    useEffect(() => {
      setSidebarCollapsed(true);
  
      return () => {
        setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

  const typeMix = useMemo(() => {
    const groups = records.reduce((accumulator, record) => {
      const key = record.repairType || "internal";

      if (!accumulator[key]) {
        accumulator[key] = {
          repairType: key,
          rowCount: 0,
          quantity: 0,
          estimatedCost: 0,
        };
      }

      accumulator[key].rowCount += 1;
      accumulator[key].quantity += Number(record.totalQty || 0);
      accumulator[key].estimatedCost += Number(record.estimatedCost || 0);
      return accumulator;
    }, {});

    return Object.values(groups).sort(
      (left, right) => right.rowCount - left.rowCount,
    );
  }, [records]);

  const nextWorkflowRecord = useMemo(() => {
    const priority = {
      in_repair: 5,
      approved: 4,
      pending_approval: 3,
      draft: 2,
      completed: 1,
      returned_to_stock: 0,
      failed: 0,
      cancelled: 0,
    };

    return (
      [...records].sort(
        (left, right) =>
          (priority[right.status] || 0) - (priority[left.status] || 0) ||
          Number(right.totalQty || 0) - Number(left.totalQty || 0) ||
          String(left.repairDate || "9999-12-31").localeCompare(
            String(right.repairDate || "9999-12-31"),
          ),
      )[0] || null
    );
  }, [records]);

  const returnReadyOrders = useMemo(() => {
    return records
      .filter((record) => record.status === "completed")
      .slice(0, 4);
  }, [records]);

  const RepairOrderExpandedRow = ({ data }) => {
    const items = Array.isArray(data?.items) ? data.items : [];
    const materials = Array.isArray(data?.materials) ? data.materials : [];
    const materialCostMap = buildMaterialCostMap(materials);
    const itemNameById = Object.fromEntries(
      items.map((item) => [String(item.id), item.productName || item.product?.productName || "—"]),
    );
    const headClass = "border-b border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400";
    const rowClass = "border-b border-slate-100 hover:bg-slate-100/50 dark:border-slate-800 dark:hover:bg-slate-800/50";

    return (
      <div className="space-y-5 border-b border-t border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Repair Items ({items.length})
            </h4>
            <a
              href={`/repair-order-details/${data.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
            >
              View Full Details →
            </a>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className={headClass}>
                  <th className="px-3 py-2">Product Name</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2">UOM</th>
                  {canReadPrice && <th className="px-3 py-2 text-right">Est. Cost</th>}
                  {canReadPrice && <th className="px-3 py-2 text-right">Material Cost</th>}
                  {canReadPrice && <th className="px-3 py-2 text-right">Actual Cost</th>}
                  <th className="px-3 py-2">Outcome</th>
                  <th className="px-3 py-2 text-right">Repaired</th>
                  <th className="px-3 py-2 text-right">Failed</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={canReadPrice ? 9 : 6} className="py-3 text-center text-slate-400">
                      No item details found.
                    </td>
                  </tr>
                ) : (
                  items.map((item, index) => {
                    const estimated = Number(item.estimatedRepairCost || 0);
                    const materialCost = round2(materialCostMap[item.id] || 0);
                    const actual = Number(item.actualRepairCost || 0) > 0
                      ? Number(item.actualRepairCost)
                      : round2(estimated + materialCost);
                    const outcome = item.repairOutcome || "pending";
                    const failedQty = Number(item.failedQty || 0);

                    return (
                      <tr key={item.id || index} className={rowClass}>
                        <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                          {item.productName || item.product?.productName || "—"}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">{Number(item.quantity || 0).toLocaleString()}</td>
                        <td className="px-3 py-2 text-slate-500">{item.uom || item.unit?.name || "—"}</td>
                        {canReadPrice && <td className="px-3 py-2 text-right text-amber-600">{formatCurrency(estimated)}</td>}
                        {canReadPrice && <td className="px-3 py-2 text-right text-sky-600">{formatCurrency(materialCost)}</td>}
                        {canReadPrice && <td className="px-3 py-2 text-right font-semibold text-emerald-600 dark:text-emerald-400">{formatCurrency(actual)}</td>}
                        <td className="px-3 py-2">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${OUTCOME_BADGES[outcome] || OUTCOME_BADGES.pending}`}>
                            {formatOutcomeLabel(outcome)}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">{Number(item.repairedQty || 0).toLocaleString()}</td>
                        <td className="px-3 py-2 text-right">
                          {failedQty.toLocaleString()}
                          {failedQty > 0 && FAILED_DISPOSITION_LABELS[item.failedDisposition] ? (
                            <span className="block text-[10px] text-slate-400">→ {FAILED_DISPOSITION_LABELS[item.failedDisposition]}</span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {canReadPrice && items.length > 0 && (
                <tfoot>
                  <tr className="border-t border-slate-200 dark:border-slate-700">
                    <td colSpan={3} className="px-3 py-2 text-right text-slate-500 dark:text-slate-400">Totals</td>
                    <td className="px-3 py-2 text-right font-semibold text-amber-600">{formatCurrency(data.estimatedCost)}</td>
                    <td className="px-3 py-2 text-right font-semibold text-sky-600">{formatCurrency(data.materialCost)}</td>
                    <td className="px-3 py-2 text-right font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(data.actualCost)}</td>
                    <td colSpan={3} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        <div>
          <h4 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
            Repair Materials ({materials.length})
          </h4>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className={headClass}>
                  <th className="px-3 py-2">Material</th>
                  <th className="px-3 py-2">Used On</th>
                  <th className="px-3 py-2">Stock Sector</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2">UOM</th>
                  {canReadPrice && <th className="px-3 py-2 text-right">Unit Cost</th>}
                  {canReadPrice && <th className="px-3 py-2 text-right">Total</th>}
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {materials.length === 0 ? (
                  <tr>
                    <td colSpan={canReadPrice ? 8 : 6} className="py-3 text-center text-slate-400">
                      No materials added.
                    </td>
                  </tr>
                ) : (
                  materials.map((material, index) => {
                    const status = material.status || "reserved";

                    return (
                      <tr key={material.id || index} className={rowClass}>
                        <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                          {material.productName || material.product?.productName || "—"}
                        </td>
                        <td className="px-3 py-2 text-slate-500">
                          {itemNameById[String(material.repairOrderItemId)] || "Whole order"}
                        </td>
                        <td className="px-3 py-2 text-slate-500">{material.sector?.name || "—"}</td>
                        <td className="px-3 py-2 text-right font-semibold">{Number(material.quantity || 0).toLocaleString()}</td>
                        <td className="px-3 py-2 text-slate-500">{material.uom || material.unit?.name || "—"}</td>
                        {canReadPrice && <td className="px-3 py-2 text-right">{formatCurrency(material.unitCost)}</td>}
                        {canReadPrice && <td className="px-3 py-2 text-right font-semibold text-sky-600">{formatCurrency(material.totalCost)}</td>}
                        <td className="px-3 py-2">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${MATERIAL_STATUS_BADGES[status] || MATERIAL_STATUS_BADGES.reserved}`}>
                            {formatOutcomeLabel(status)}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {canReadPrice && materials.length > 0 && (
                <tfoot>
                  <tr className="border-t border-slate-200 dark:border-slate-700">
                    <td colSpan={6} className="px-3 py-2 text-right text-slate-500 dark:text-slate-400">Material Total</td>
                    <td className="px-3 py-2 text-right font-bold text-sky-600">{formatCurrency(data.materialCost)}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>
    );
  };

  const columns = [
    {
      name: "Workflow",
      width: "130px",
      cell: (row) => {
        const allowedActions = (TRANSITION_RULES[row.status] || []).filter(
          (action) => canExecuteWorkflowAction(action),
        );
        const canOpenActions = allowedActions.length > 0;

        return (
          <button
            type="button"
            className={canOpenActions ? "cursor-pointer" : "cursor-default"}
            onClick={(event) => {
              event.stopPropagation();
              if (canOpenActions) {
                setSelectedForStatus({ action: "status", data: row });
              }
            }}
          >
            <ScmStatusBadge status={row.status} />
          </button>
        );
      },
    },
    {
      name: "Repair order",
      selector: (row) => row.code,
      sortable: true,
      grow: 1.2,
      cell: (row) => printView.renderIdentifierButton(row),
    },
    {
      name: "Source trace",
      grow: 1.5,
      cell: (row) => (
        <div className="min-w-0 py-2">
          <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
            {row.quarantineCode || "Manual repair intake"}
          </p>
          <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
            {row.repairDate || "No repair date"} •{" "}
            {row.createdByName || "No creator"}
          </p>
        </div>
      ),
    },
    {
      name: "Repair lane",
      grow: 1.5,
      cell: (row) => (
        <div className="min-w-0 py-2">
          <span
            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${getRepairTypeTone(row.repairType)}`}
          >
            {formatRepairTypeLabel(row.repairType)}
          </span>
          <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
            {buildWorkshopLabel(row)}
          </p>
        </div>
      ),
    },
    {
      name: "Return sector",
      selector: (row) => row.return_sector?.name,
      sortable: true,
      width: "145px",
      cell: (row) => <ScmSectorBadge name={row.return_sector} />,
    },
    {
      name: "Qty",
      selector: (row) => row.totalQty,
      sortable: true,
      width: "90px",
      right: true,
      cell: (row) => (
        <span className="font-medium text-slate-700 dark:text-slate-200">
          {Number(row.totalQty || 0).toLocaleString()}
        </span>
      ),
    },
    {
      name: "Items",
      minWidth: "240px",
      grow: 1.6,
      cell: (row) => {
        const items = Array.isArray(row.items) ? row.items : [];
        if (!items.length) {
          return <span className="text-xs text-slate-400 dark:text-slate-500">No items</span>;
        }

        return (
          <div className="min-w-0 space-y-1 py-1.5">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {row.totalItems || items.length} item{(row.totalItems || items.length) === 1 ? "" : "s"}
              <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                {Number(row.totalQty || 0).toLocaleString()} qty
              </span>
            </p>
            <ul className="space-y-0.5">
              {items.map((item, index) => (
                <li
                  key={item.id ?? `${row.id}-${index}`}
                  className="break-words text-xs text-slate-500 dark:text-slate-400"
                >
                  • {item.productName || item.product?.productName || "—"}
                </li>
              ))}
            </ul>
          </div>
        );
      },
    },
    {
      name: "Materials",
      minWidth: "240px",
      grow: 1.6,
      cell: (row) => {
        const materials = (Array.isArray(row.materials) ? row.materials : []).filter(
          (material) => material.status !== "cancelled",
        );

        if (!materials.length) {
          return <span className="text-xs text-slate-400 dark:text-slate-500">No materials</span>;
        }

        const uniqueNames = Array.from(
          new Set(materials.map((material) => material.productName || material.product?.productName || "—")),
        );

        return (
          <div className="min-w-0 space-y-1 py-1.5">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {materials.length} material{materials.length === 1 ? "" : "s"}
              {canReadPrice && Number(row.materialCost || 0) > 0 ? (
                <span className="ml-2 text-xs font-semibold text-amber-600">{formatCurrency(row.materialCost)}</span>
              ) : null}
            </p>
            <ul className="space-y-0.5">
              {uniqueNames.slice(0, 3).map((name) => (
                <li key={name} className="truncate text-xs text-slate-500 dark:text-slate-400">• {name}</li>
              ))}
              {uniqueNames.length > 3 ? (
                <li className="text-xs text-slate-400 dark:text-slate-500">+{uniqueNames.length - 3} more</li>
              ) : null}
            </ul>
          </div>
        );
      },
    },
  ...(canReadPrice
  ? [
    {
      name: "Cost posture",
      grow: 1.3,
      cell: (row) => (
        <div className="min-w-0 py-2 text-right">
          <p className="text-sm font-semibold text-amber-600">
            Est. {formatCurrency(row.estimatedCost)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Actual {formatCurrency(row.actualCost)}
          </p>
        </div>
      ),
    },
    ]
  : []),
    {
      name: "Auth",
      grow: 1.5,
      cell: (row) => (
        <div className="min-w-0 space-y-0.5 py-2 text-[10px] leading-5 text-slate-600 dark:text-slate-300">
          <p className="truncate">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Created By:
            </span>{" "}
            {row.createdByName || row.creator?.name || "—"}
          </p>
          <p className="truncate">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Updated By:
            </span>{" "}
            {row.updatedByName || row.updater?.name || "—"}
          </p>
          <p className="truncate">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Approve By:
            </span>{" "}
            {row.approvedByName || row.approver?.name || "—"}
          </p>
          <p className="truncate">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Decide By:
            </span>{" "}
            {row.completedByName || row.completer?.name || "—"}
          </p>
        </div>
      ),
    },
    {
      name: "Actions",
      width: "110px",
      ignoreRowClick: true,
      cell: (row) => (
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() =>
              prefetchNavigate(`/repair-order-details/${row.id}`, {
                source: "action-button",
              })
            }
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-green-600 dark:hover:bg-slate-700"
          >
            <Icon icon="heroicons:eye" width={16} />
          </button>
          {canUpdate && row.canEdit && (
            <button
              type="button"
              onClick={() => navigate(`/repair-order-update/${row.id}`)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-700"
            >
              <Icon icon="heroicons:pencil-square" width={16} />
            </button>
          )}
        </div>
      ),
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Repair order access required"
        message="This account does not have repair order read permission."
      />
    );
  }

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader
        title="Repair Orders"
        subtitle="Track quarantine recovery work through approval, execution, completion, and stock return"
      >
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
        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="New Repair Order"
            variant="primary"
            onClick={() => navigate("/repair-order-create")}
          />
        )}
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="repair_order_summary_report"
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
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
              {error}
            </div>
          )}

          <section className="rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <div className="inline-flex rounded-full bg-cyan-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300">
                  Recovery execution workspace
                </div>
                <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                  Repair queue posture across approval, execution, and return
                </h2>
                {/* <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Keep the approval lane, active repair work, and return-to-stock backlog visible together so recovery teams can move repairable stock out of quarantine without losing source trace or cost visibility.
                </p> */}
              </div>

              <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/90 px-4 py-3 text-sm dark:border-slate-700/70 dark:bg-slate-950/40 lg:max-w-[320px]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Next workflow lane
                </p>
                <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
                  {nextWorkflowRecord
                    ? nextWorkflowRecord.code
                    : "No live order selected"}
                </p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {nextWorkflowRecord
                    ? `${formatRepairTypeLabel(nextWorkflowRecord.repairType)} • ${buildWorkshopLabel(nextWorkflowRecord)} • ${Number(nextWorkflowRecord.totalQty || 0).toLocaleString()} units`
                    : "The current filter scope has no repair order waiting for the next workflow action."}
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <SummaryCard
                label="Matched orders"
                value={totalRows}
                note="Server-filtered repair orders for the current status, type, and repair-date window."
                tone="slate"
              />
              <SummaryCard
                label="Approval lane"
                value={approvalLaneCount}
                note="Draft, pending-approval, and approved orders still waiting to enter active repair work."
                tone="amber"
              />
              <SummaryCard
                label="In repair"
                value={activeRepairCount}
                note="Orders currently being worked and waiting for line-level outcome capture."
                tone="rose"
              />
              <SummaryCard
                label="Return ready"
                value={returnReadyCount}
                note={`${returnedCount} order${returnedCount === 1 ? "" : "s"} already posted back into stock.`}
                tone={returnReadyCount > 0 ? "emerald" : "slate"}
              />
              {canReadPrice && (
                  <>
              <SummaryCard
                label="Pipeline estimate"
                value={formatCurrency(estimatedPipelineCost)}
                note={`Actual repair cost visible in the current page scope: ${formatCurrency(actualRepairCost)}.`}
                tone="cyan"
              />
              </>
              )}
            </div>
          </section>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.9fr)_290px]">
            <div className="space-y-4">
              <ScmFilterBar
                title={
                  <span className="grid grid-cols-5 gap-4">
                    Repair order filters
                    <InfoTooltip content="Scope the repair queue by workflow state, repair lane, and execution window before opening line-level details." />
                  </span>
                }
                onReset={() => {
                  setSearch("");
                  setStatusFilter("");
                  setRepairTypeFilter("");
                  setVendorId("");
                   setSectorId(""); 
                  setStartDate("");
                  setEndDate("");
                  hierarchy.reset();
                  setPage(1);
                }}
                onSearch={() => {
                  hierarchy.apply();
                  setPage(1);
                }}
                onSync={syncRepairOrders}
                syncing={loading || tableSyncing}
                syncDisabled={loading || tableSyncing}
                syncLabel="Sync repair filters"
              >
                <div>
                  <label
                    className={FILTER_LABEL_CLASSNAME}
                    htmlFor="repairOrderSearch"
                  >
                    Lookup
                  </label>
                  <input
                    id="repairOrderSearch"
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setPage(1);
                    }}
                    placeholder="Search by repair no, quarantine ref, vendor, or creator..."
                    className={FILTER_CONTROL_CLASSNAME}
                  />
                </div>

                     {/* Sector Filter Control */}
  <div>
    <label className={FILTER_LABEL_CLASSNAME} htmlFor="repairOrderSectorFilter">
      Sector
    </label>
    <ScmSearchableSelect
      inputId="repairOrderSectorFilter"
      value={sectorId}
      onChange={(value) => {
        setSectorId(value);
        setPage(1);
      }}
      options={sectorOptions}
      placeholder={allSectorsPlaceholderLabel(user)}
    />
  </div>


                <div>
                  <div className="flex items-center gap-1">
                    <label htmlFor="status" className="mb-0">
                      Status
                    </label>
                    <InfoTooltip
                      content={
                        <>
                          <div className="mb-2 font-semibold">
                            Workflow State Guide
                          </div>

                          <div className="overflow-y-auto">
                            <ul className="space-y-1 text-xs leading-5">
                              <li>
                                <strong>Draft</strong> – Repair request has been
                                created but not yet submitted for approval.
                              </li>

                              <li>
                                <strong>Pending Approval</strong> – Waiting for
                                authorization before repair work can begin.
                              </li>

                              <li>
                                <strong>Approved</strong> – Repair request has
                                been approved and is ready to proceed.
                              </li>

                              <li>
                                <strong>In Repair</strong> – The item is
                                currently undergoing repair or maintenance.
                              </li>

                              <li>
                                <strong>Completed</strong> – Repair work has
                                been successfully completed.
                              </li>

                              <li>
                                <strong>Returned to Stock</strong> – The
                                repaired item has been returned to inventory and
                                is available for use.
                              </li>

                              <li>
                                <strong>Failed</strong> – The repair could not
                                be completed successfully or the item was deemed
                                beyond repair.
                              </li>

                              <li>
                                <strong>Cancelled</strong> – The repair request
                                has been cancelled and no further action will be
                                taken.
                              </li>
                            </ul>
                          </div>
                        </>
                      }
                    />{" "}
                  </div>
                  <ScmSearchableSelect
                    inputId="repairOrderStatusFilter"
                    value={statusFilter}
                    onChange={(value) => {
                      setStatusFilter(value);
                      setPage(1);
                    }}
                    options={STATUS_FILTER_OPTIONS}
                    placeholder="All workflow states"
                  />
                </div>

                <div>
                  <label
                    className={FILTER_LABEL_CLASSNAME}
                    htmlFor="repairOrderTypeFilter"
                  >
                    Repair lane
                  </label>
                  <ScmSearchableSelect
                    inputId="repairOrderTypeFilter"
                    value={repairTypeFilter}
                    onChange={(value) => {
                      setRepairTypeFilter(value);
                      setPage(1);
                    }}
                    options={REPAIR_TYPE_OPTIONS}
                    placeholder="All repair lanes"
                  />
                </div>

                <div>
                  <label
                    className={FILTER_LABEL_CLASSNAME}
                    htmlFor="repairOrderVendorFilter"
                  >
                    Vendor
                  </label>
                  <ScmSearchableSelect
                    inputId="repairOrderVendorFilter"
                    value={vendorId}
                    onChange={(value) => {
                      setVendorId(value);
                      setPage(1);
                    }}
                    options={vendorOptions}
                    placeholder="All vendors"
                  />
                </div>

                <ScmProductHierarchyFields
                  hierarchy={hierarchy}
                  onChange={() => setPage(1)}
                />

                <ScmDateRangeFields
                  startDate={startDate}
                  endDate={endDate}
                  onStartDateChange={(value) => {
                    setStartDate(value);
                    setPage(1);
                  }}
                  onEndDateChange={(value) => {
                    setEndDate(value);
                    setPage(1);
                  }}
                  startLabel="Repair from"
                  endLabel="Repair to"
                  startId="repairOrderStartDate"
                  endId="repairOrderEndDate"
                />
              </ScmFilterBar>

              {selectedForStatus && (
                <ActionUpdateForm
                  selected={selectedForStatus}
                  setSelected={setSelectedForStatus}
                  service={repairOrderService}
                  actionMap={ACTION_MAP}
                  statusOptions={workflowOptions}
                  rules={TRANSITION_RULES}
                  steps={WORKFLOW_STEPS}
                  onSuccess={syncRepairOrders}
                  title="Update Repair Order Status"
                />
              )}

              {loading ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  Loading repair orders...
                </div>
              ) : (
                <ScmDataTable
                  title="Repair queue"
                  description="Server-paged repair orders by workflow state, repair lane, source trace, and cost posture."
                  columns={columns}
                  data={records}
                  onRowClicked={(record) => {
                    window.open(
                      `/repair-order-details/${record.id}`,
                      "_blank",
                      "noopener,noreferrer",
                    );
                  }}
                  onSync={syncRepairOrders}
                  syncing={loading || tableSyncing}
                  syncDisabled={loading || tableSyncing}
                  syncLabel="Sync repair queue"
                  expandableRows
                  expandableRowsComponent={RepairOrderExpandedRow}
                  expandableIcon={{
                    collapsed: <ExpandIcon expanded={false} />,
                    expanded: <ExpandIcon expanded />,
                  }}
                  paginationServer

                  paginationDefaultPage={page}
                  paginationTotalRows={totalRows}
                  paginationPerPage={perPage}
                  onChangePage={(nextPage) => setPage(nextPage)}
                  onChangeRowsPerPage={(nextPerPage, nextPage) => {
                    setPerPage(nextPerPage);
                    setPage(nextPage);
                  }}
                />
              )}
            </div>

            <section className="min-w-0 rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90 xl:sticky xl:top-4 xl:self-start">
              <div>
                <div className="mb-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  Operational side rail
                </div>
                <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">
                  Repair command rail
                </h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Use this rail to see where repair work is clustering, which
                  lane holds the next execution load, and which completed orders
                  are waiting to post repaired stock back into inventory.
                </p>
              </div>

              <div className="mt-4 space-y-3">
                <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">
                    Type mix
                  </p>
                  <div className="mt-3 space-y-3 text-sm text-cyan-900/80 dark:text-cyan-100/80">
                    {typeMix.length ? (
                      typeMix.map((entry) => (
                        <div
                          key={entry.repairType}
                          className="flex items-start justify-between gap-3"
                        >
                          <div>
                            <p className="font-semibold text-cyan-900 dark:text-cyan-100">
                              {formatRepairTypeLabel(entry.repairType)}
                            </p>
                            <p className="text-xs text-cyan-700/80 dark:text-cyan-200/70">
                              {entry.rowCount} order
                              {entry.rowCount === 1 ? "" : "s"} •{" "}
                              {Number(entry.quantity || 0).toLocaleString()}{" "}
                              units
                            </p>
                          </div>
                          <span className="text-xs font-semibold text-cyan-700 dark:text-cyan-200">
                            {formatCurrency(entry.estimatedCost)}
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-cyan-900/80 dark:text-cyan-100/80">
                        No repair orders are visible for the current filter
                        scope.
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                    Return-ready orders
                  </p>
                  <div className="mt-3 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                    {returnReadyOrders.length ? (
                      returnReadyOrders.map((record) => (
                        <div
                          key={record.id}
                          className="flex items-start justify-between gap-3"
                        >
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {record.code}
                            </p>
                            <div className="text-xs">
                              <ScmSectorBadge name={record.returnSectorName || record.return_sector} />
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {Number(record.totalQty || 0).toLocaleString()}{" "}
                            units
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        No completed orders are waiting for return-to-stock in
                        the current page scope.
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
                    Workflow hint
                  </p>
                  <p className="mt-2 text-sm leading-6 text-amber-900/80 dark:text-amber-100/80">
                    Completion is intentionally managed from the details page
                    because each line needs repaired and failed quantities
                    before the backend will close the order. The list surface
                    only exposes workflow actions that do not require per-item
                    repair outcomes.
                  </p>
                </div>
              </div>
            </section>
          </div>
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="repair_order_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
