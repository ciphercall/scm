import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Icon } from "@iconify/react";
import {
  ScmAccessScopeNotice,
  ScmAttributionCell,
  ScmDateRangeFields,
  ScmPageHeader,
  ScmFilterBar,
  SCM_DEFAULT_PAGE_SIZE,
  ScmDataTable,
  ScmSectorBadge,
  ScmStatusBadge,
  ScmMultiColumnList,
  ScmProductHierarchyFields,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import QcInspectionService from "@/services/QcInspectionService";
import SectorService from "@/services/SectorService";
import PurchaseOrderService from "@/services/PurchaseOrderService";
import VendorService from "@/services/VendorService";
import {
  loadAccessibleSectors,
  resolveAccessibleSectorIdSet,
  sectorIdIsAllowed,
  allSectorsPlaceholderLabel,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import QcChunkEditModal from "./QcChunkEditModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import Tooltip from "@/components/ui/Tooltip";
import {
  InputField,
  LabelField,
  SearchableSelect,
} from "@/components/ui/FromField";
import useSidebar from "@/hooks/useSidebar";

function buildPoGroupsFromInspections(records = []) {
  const map = new Map();

  records.forEach((record) => {
    const poKey = record.poId || record.poRef || `no-po-${record.id}`;
    const poRefLabel =
      record.poRef || (record.poId ? `PO #${record.poId}` : "No PO Ref");

    if (!map.has(poKey)) {
      map.set(poKey, {
        poKey,
        poRef: poRefLabel,
        poId: record.poId || null,
        sectorName: record.sectorName || record.sector?.name || "",
        items: [],
      });
    }
    map.get(poKey).items.push(record);
  });

  return Array.from(map.values())
    .map((group) => {
      const items = group.items;
      const totalQcCount = items.length;
      // const qcQtyFor = (r) =>
      //   r.inspectedQty != null
      //     ? Number(r.inspectedQty)
      //     : Number(r.passedQty || 0) + Number(r.failedQty || 0);

      // Per-QC qty = what this QC actually processed (passed + failed).
      // sampleQty is the PO-line qty, so it repeats on every QC of the same
      // PO line and double counts in the total.
      const qcQtyFor = (r) => {
        if (r.status === "cancelled") return 0;
        const processed =
          Number(r.passedQty || 0) + Number(r.failedQty || 0);
        // Not processed yet (pending / in progress): show the expected qty
        if (processed === 0 && ["pending", "in_progress"].includes(r.status)) {
          return Number(r.sampleQty || 0);
        }
        return processed;
      };
      const totalQcQty = items.reduce((sum, r) => sum + qcQtyFor(r), 0);

      const paramSet = new Set();
      items.forEach((r) => {
        const detailsList = r.details || r.parameters || r.qcDetails || [];
        if (Array.isArray(detailsList)) {
          detailsList.forEach((d) => {
            const paramName =
              d.name ||
              d.parameterName ||
              d.parameter_name ||
              d.parameter?.parameterName ||
              d.parameter?.name;
            if (paramName) paramSet.add(paramName);
          });
        }

        if (Array.isArray(r.chunkLogs)) {
          r.chunkLogs.forEach((chunk) => {
            if (Array.isArray(chunk.parameterResults)) {
              chunk.parameterResults.forEach((p) => {
                const pName = p.parameterName || p.name || p.parameter?.name;
                if (pName) paramSet.add(pName);
              });
            }
          });
        }
      });

      const parameterNames = Array.from(paramSet).join(", ");
      const parametersChecked = items.reduce(
        (sum, r) => sum + Number(r.totalChecked || 0),
        0,
      );

      const creatorSet = new Set();
      items.forEach((r) => {
        const name = r.creator?.name || r.createdBy?.name;
        if (name) creatorSet.add(name);
      });
      const createdByNames = Array.from(creatorSet).join(", ");

      const vendorName =
        items[0]?.purchaseOrder?.vendor?.display_name ||
        items[0]?.purchaseOrder?.vendor?.legal_name ||
        items[0]?.vendorName ||
        "";

      const avgPassRate = totalQcCount
        ? Math.round(
            items.reduce((sum, r) => sum + Number(r.passRate || 0), 0) /
              totalQcCount,
          )
        : 0;
      const pendingCount = items.filter((r) =>
        ["pending", "in_progress"].includes(r.status),
      ).length;
      const completedCount = items.filter((r) =>
        ["completed", "received"].includes(r.status),
      ).length;
      const cancelledCount = items.filter((r) => r.status === "cancelled")
        .length;
      const progressPercent = totalQcCount
        ? Math.round((completedCount / totalQcCount) * 100)
        : 0;

      const itemsSummary = items.map((r) => ({
        id: r.id,
        code: r.code || r.inspectionNo || "-",
        productName: r.productName || r.product?.productName || "Product",
        qty: qcQtyFor(r),
        uomName: r.uomName || r.purchaseOrderItem?.uomName || "",
        status: r.status || "pending",
        grnId: r.grnId ?? null,
      }));

      return {
        ...group,
        vendorName,
        createdByNames,
        totalQcCount,
        totalQcQty,
        parametersChecked,
        parameterNames,
        avgPassRate,
        pendingCount,
        completedCount,
        cancelledCount,
        progressPercent,
        itemsSummary,
      };
    })
    .sort((a, b) => {
      const maxCreatedAt = (group) =>
        Math.max(
          ...group.items.map((r) => {
            if (!r.created_at) return 0;
            const t = new Date(r.created_at).getTime();
            return Number.isFinite(t) ? t : 0;
          }),
          0,
        );
      return maxCreatedAt(b) - maxCreatedAt(a);
    });
}

// Maps the `source` discriminator on a deduction entry to a human-readable
// reason label. The source is set by the create page when a deduction is
// auto-generated for a specific reading (packaging weight, moisture excess,
// fungus excess) vs. a manual entry.
const DEDUCTION_SOURCE_LABEL = {
  packaging: "Package",
  moisture: "Moisture",
  fungus: "Fungus",
};

// Labels a deduction entry by checking the `source` field first (authoritative
// when present), then falls back to amount-matching against the param's own
// moisture/fungus/packagesWeight values for legacy records saved before
// `source` was persisted.
function labelDeductionReason(entry, param) {
  if (entry?.source && DEDUCTION_SOURCE_LABEL[entry.source]) {
    return DEDUCTION_SOURCE_LABEL[entry.source];
  }

  const amount =
    entry?.deductionType === "percentage"
      ? entry?.deductionQtyPercentage
      : entry?.deductionQtyFlat;
  const amountNum =
    amount !== null && typeof amount !== "undefined" && amount !== "" ? Number(amount) : null;

  const candidates = [
    // packagesWeight is a flat weight; a percentage entry is never packaging
    // even when its number happens to equal the weight.
    ...(entry?.deductionType === "percentage"
      ? []
      : [{ label: "Package", value: param?.packagesWeight }]),
    { label: "Fungus", value: param?.fungus },
    { label: "Moisture", value: param?.moisture },
  ];

  if (amountNum !== null && Number.isFinite(amountNum)) {
    const match = candidates.find((c) => {
      const cv =
        c.value !== null && typeof c.value !== "undefined" && c.value !== "" ? Number(c.value) : null;
      return cv !== null && Number.isFinite(cv) && Math.abs(cv - amountNum) < 0.005;
    });
    if (match) return match.label;
  }

  // Percentage deductions with no exact value match are conventionally the
  // moisture-excess charge — it's the only percentage-based reading here.
  if (entry?.deductionType === "percentage") return "Moisture";

  return param?.parameterName || param?.name || "Deduction";
}

// Pulls per-parameter deduction entries for a chunk row. Prefers the chunk's
// own parameterResults snapshot (each parameter can carry a `deductions`
// array with multiple flat/percentage entries); falls back to the
// inspection's aggregate `details` rows when no chunk snapshot exists.
// Also tolerates the older single deductionType/deductionQtyFlat/
// deductionQtyPercentage shape by wrapping it into a one-entry list.
function getDeductionEntries(chunk, details = []) {
  const hasChunkParams =
    chunk && Array.isArray(chunk.parameterResults) && chunk.parameterResults.length > 0;
  const source = hasChunkParams ? chunk.parameterResults : details;
  const entries = [];

  (source || []).forEach((param) => {
    const list = Array.isArray(param?.deductions)
      ? param.deductions
      : param?.deductionType
        ? [
            {
              deductionType: param.deductionType,
              deductionQtyFlat: param.deductionQtyFlat,
              deductionQtyPercentage: param.deductionQtyPercentage,
              source: param?.source ?? null,
            },
          ]
        : [];

    list.forEach((d) => {
      const flat = d?.deductionQtyFlat;
      const pct = d?.deductionQtyPercentage;
      const hasFlat = flat !== null && typeof flat !== "undefined" && flat !== "";
      const hasPct = pct !== null && typeof pct !== "undefined" && pct !== "";
      if (!hasFlat && !hasPct) return;

      entries.push({
        source: d?.source ?? null,
        parameterName: labelDeductionReason(d, param),
        type: d?.deductionType || (hasPct ? "percentage" : "flat"),
        flat: hasFlat ? Number(flat) : null,
        pct: hasPct ? Number(pct) : null,
      });
    });
  });

  return entries;
}

export default function QcInspectionIndex() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [sectorOptions, setSectorOptions] = useState([]);
  const [vendorFilter, setVendorFilter] = useState("");
  const [vendorOptions, setVendorOptions] = useState([]);
  const [poOptions, setPoOptions] = useState([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const hierarchy = useProductHierarchyFilters();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [tableSyncing, setTableSyncing] = useState(false);
  // Anchored from the URL (?poId=) when the page is opened from a specific
  // PO, but also directly controllable from the PO No dropdown below.
  const [poIdFilter, setPoIdFilter] = useState(
    () => searchParams.get("poId") || "",
  );
  const serviceRef = useRef(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.qcInspection.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.qcInspection.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.qcInspection.update],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.qcInspection.print],
    user?.permissions || [],
  );
   const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  // Default the sidebar to collapsed when landing on Recheck, and restore
  // whatever it was before once the user navigates away from this page.
  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!serviceRef.current) {
    serviceRef.current = new QcInspectionService();
  }
  const qcInspectionService = serviceRef.current;

  const sectorServiceRef = useRef(null);
  if (!sectorServiceRef.current) {
    sectorServiceRef.current = new SectorService();
  }

  // Stage A, client-side: the sector filter dropdown only offers sectors
  // this user manages (admin/super admin bypass sees every sector).
  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const list = await loadAccessibleSectors(sectorServiceRef.current, user);
        if (!active) return;
        setSectorOptions(
          (list || []).map((sector) => ({
            value: String(sector.id ?? sector.value ?? sector.sectorId ?? ""),
            label:
              sector.name ||
              sector.label ||
              sector.sectorName ||
              `Sector #${sector.id ?? sector.value ?? ""}`,
          })),
        );
      } catch (err) {
        if (active) setSectorOptions([]);
      }
    })();

    return () => {
      active = false;
    };
  }, [user]);

  const purchaseOrderServiceRef = useRef(null);
  if (!purchaseOrderServiceRef.current) {
    purchaseOrderServiceRef.current = new PurchaseOrderService();
  }
  const vendorServiceRef = useRef(null);
  if (!vendorServiceRef.current) {
    vendorServiceRef.current = new VendorService();
  }

  // PO No: PurchaseOrderService has no /selector endpoint, so pull the full
  // list via getAll (normalized records: { items, meta, summary }).
  // Vendor: uses the dedicated /vendors/selector endpoint.
  useEffect(() => {
    let active = true;

    purchaseOrderServiceRef.current
      .getAll({ limit: 500 })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.items) ? res.items : [];
        setPoOptions(
          list.map((po) => ({
            value: String(po.id),
            label: po.poNo || po.code || po.requestNo || `PO #${po.id}`,
          })),
        );
      })
      .catch(() => {
        if (active) setPoOptions([]);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    vendorServiceRef.current
      .getSelector()
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : res?.data || [];
        setVendorOptions(
          list.map((vendor) => {
            const name =
              vendor.display_name ||
              vendor.displayName ||
              vendor.legal_name ||
              vendor.name ||
              `Vendor ${vendor.id}`;
            return {
              value: String(vendor.id),
              label: vendor.vendor_code ? `${vendor.vendor_code} - ${name}` : name,
            };
          }),
        );
      })
      .catch(() => {
        if (active) setVendorOptions([]);
      });

    return () => {
      active = false;
    };
  }, []);

  // Same Stage A set, used to scope table rows client-side below — belt and
  // braces on top of the dropdown, in case a row ever arrives for a sector
  // this user doesn't manage.
  const accessibleSectorIds = useMemo(
    () => resolveAccessibleSectorIdSet(user),
    [user],
  );

  async function loadRecords({ showLoading = true } = {}) {
    if (!canRead) {
      setRecords([]);
      setLoading(false);
      return;
    }

    if (showLoading) {
      setLoading(true);
    } else {
      setTableSyncing(true);
    }
    setError("");

    try {
      const response = await serviceRef.current.getAll({
        limit: perPage,
        page,
        status: statusFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        search: search || undefined,
        poId: poIdFilter || undefined,
        vendorId: vendorFilter || undefined,
        ...hierarchy.queryParams,
      });
      setRecords(response.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    } catch (err) {
      setError(
        serviceRef.current.getErrorMessage(
          err,
          "Failed to load QC inspections",
        ),
      );

      if (showLoading) {
        setRecords([]);
        setTotalRows(0);
      }
    } finally {
      if (showLoading) {
        setLoading(false);
      } else {
        setTableSyncing(false);
      }
    }
  }

  useEffect(() => {
    loadRecords().catch(() => undefined);
    return () => {
    };
  }, [canRead, search, statusFilter, startDate, endDate, page, perPage, poIdFilter, vendorFilter, hierarchy.appliedKey]);

  // staus update handler

  const ACTION_MAP = {
    start: "start",
    complete: "complete",
    receive: "receive",
    waive: "waive",
    cancel: "cancel",
  };

  const ACTION_OPTIONS = [
    { label: "Start", value: "start" },
    { label: "Complete", value: "complete" },
    { label: "Receive", value: "receive" },
    { label: "Waive", value: "waive" },
    { label: "Cancel", value: "cancel" },
  ];

  const TRANSITION_RULES = {
    pending: ["start", "waive", "cancel"],
    in_progress: ["complete", "cancel"],
    completed: [ "cancel"],
    receive: [ "cancel"],
    cancelled: [],
  };

  const steps = [
    { key: "pending", label: "Pending" },
    { key: "in_progress", label: "In Progress" },
    { key: "completed", label: "Completed" },
    { key: "receive", label: "Receive" },
    { key: "cancelled", label: "Cancelled" },
  ];

  const handleReload = () => {
    loadRecords();
  };

  const [selectedForStatus, setSelectedForStatus] = useState(null);

  // Mirrors the server-side guard in QcService::cancelInspection() — a GRN
  // has already been created (grnId set) or the inspection is already at the
  // terminal "received" status, so the only allowed next step for it is
  // "Cancel", and that step is blocked until the GRN itself is cancelled.
  // This is a client-side pre-check for instant feedback only; the backend
  // remains the source of truth and still enforces this on submit.
  // const isBlockedFromCancelByGrn = (item) =>
  //   Boolean(item?.grnId) || item?.status === "received";

 const openStatusUpdate = (item) => {
  setSelectedForStatus({ action: "status", data: item });
};



// const isBlockedFromCancelByGrn = (item) => item?.status === "received";

// const openStatusUpdate = (item) => {
//   if (isBlockedFromCancelByGrn(item)) {
//     window.alert(
//       "This QC inspection is already received. Please cancel its GRN first before cancelling this QC inspection.",
//     );
//     return;
//   }
//   setSelectedForStatus({ action: "status", data: item });
// };

  const filtered = useMemo(() => {
    return records.filter((record) => {
      if (!sectorIdIsAllowed(record?.sectorId, accessibleSectorIds)) {
        return false;
      }
      if (sectorFilter && String(record?.sectorId || "") !== String(sectorFilter)) {
        return false;
      }
      if (
        vendorFilter &&
        String(record?.purchaseOrder?.vendorId ?? record?.vendorId ?? "") !==
          String(vendorFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [records, accessibleSectorIds, sectorFilter, vendorFilter]);

  const statusOptions = useMemo(
    () => [
      { value: "pending", label: "Pending" },
      { value: "in_progress", label: "In Progress" },
      { value: "completed", label: "Completed" },
      { value: "received", label: "Receive" },
      { value: "waived", label: "Waived" },
      { value: "fully_pass", label: "Fully Pass" },
      { value: "partial_pass", label: "Partial Pass" },
      { value: "pass_with_deduct", label: "Pass with Deduct" },
      { value: "pass_with_reject", label: "Pass with Reject" },
      { value: "cancelled", label: "Cancelled" },
    ],
    []
  );

  const poGroups = useMemo(
    () => buildPoGroupsFromInspections(filtered),
    [filtered],
  );

  const printView = useScmSummaryPrint("qc_inspection_summary_report", {
    canPrint,
    buildListParams: () => ({
      status: statusFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      search: search || undefined,
      poId: poIdFilter || undefined,
      vendorId: vendorFilter || undefined,
      ...hierarchy.queryParams,
    }),
    fetchListPage: (params) => serviceRef.current.getAll(params),
    applyClientFilter: (rows) =>
      rows.filter((record) => {
        if (!sectorIdIsAllowed(record?.sectorId, accessibleSectorIds)) {
          return false;
        }
        if (
          sectorFilter &&
          String(record?.sectorId || "") !== String(sectorFilter)
        ) {
          return false;
        }
        if (
          vendorFilter &&
          String(record?.purchaseOrder?.vendorId ?? record?.vendorId ?? "") !==
            String(vendorFilter)
        ) {
          return false;
        }
        return true;
      }),
    transformRows: (rows) => buildPoGroupsFromInspections(rows),
  });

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

  const activeFilterCount = [search, statusFilter, sectorFilter, vendorFilter, poIdFilter, startDate, endDate].filter(Boolean).length;
  const warningTotal = filtered.reduce((sum, record) => sum + Number(record.warningCount || 0), 0);
  const activeWorkflowCount = filtered.filter((record) => ["pending", "in_progress"].includes(record.status)).length;
  const warningFreeCount = filtered.filter((record) => Number(record.warningCount || 0) === 0).length;
  const averagePassRate = filtered.length ? Math.round(filtered.reduce((sum, record) => sum + Number(record.passRate || 0), 0) / filtered.length) : 0;

  // Expandable row state
  const [expandedData, setExpandedData] = useState({});
  const [loadingExpand, setLoadingExpand] = useState({});
  const [chunkEditOpen, setChunkEditOpen] = useState(false);
  const [chunkEditContext, setChunkEditContext] = useState(null);

  const refreshQcInspectionDetails = async (id) => {
    setLoadingExpand((prev) => ({ ...prev, [id]: true }));

    try {
      const res = await qcInspectionService.getOne(id);
      setExpandedData((prev) => ({
        ...prev,
        [id]: res,
      }));
    } catch (err) {
      console.error("Failed to refresh QC Inspection details", err);
    } finally {
      setLoadingExpand((prev) => ({ ...prev, [id]: false }));
    }
  };

  const loadQcInspectionDetails = async (id) => {
    if (expandedData[id]) return;
    await refreshQcInspectionDetails(id);
  };

  const openChunkEdit = (inspectionRow, chunk, inspectionStatus) => {
    setChunkEditContext({
      inspectionId: inspectionRow.id,
      chunk,
      inspectionStatus,
    });
    setChunkEditOpen(true);
  };

  const QcInspectionExpandedRow = ({ data }) => {
    const full = expandedData[data.id];
    const loading = loadingExpand[data.id];
    const detailsUrl = `/qc-inspection-details/${data.id}`;

    const record = full?.data || full || data || {};
    const details = record?.details || [];
    const chunkLogs = Array.isArray(record?.chunkLogs) ? record.chunkLogs : [];

    const productName = record?.productName || record?.product?.productName || "Product";
    const productCode = record?.productCode || record?.product?.productId || "";
    const orderedQty = Number(record?.receivedQty || record?.sampleQty || 0);
    const totalAccepted = Number(record?.passedQty || 0);
    const totalRejected = Number(record?.failedQty || 0);

    const sortedChunks = chunkLogs
      .slice()
      .sort((a, b) => String(a.recordedAt).localeCompare(String(b.recordedAt)));

    return (
      <div className="w-full border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {productName}
              {productCode ? <span className="ml-2 text-xs font-mono text-slate-400">({productCode})</span> : null}
            </div>
            <div className="text-xs text-slate-500">
              {record?.inspectionNo || data?.inspectionNo || "Loading..."} •
              {" "}Ordered {orderedQty} • Accepted {totalAccepted} • Rejected {totalRejected}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              {sortedChunks.length} Chunk{sortedChunks.length === 1 ? "" : "s"}
            </div>
            <a
              href={detailsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-400"
            >
              <span>For Quick Details</span>
              <Icon icon="heroicons:arrow-top-right-on-square" className="text-sm" />
            </a>
          </div>
        </div>

        <div className="p-4 space-y-4">
          {loading && (
            <div className="py-4 text-center text-slate-400 text-sm">Loading QC Inspection chunks...</div>
          )}

          {!loading && sortedChunks.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-800">
              No chunks recorded yet for this inspection.
            </div>
          )}

          {!loading &&
            sortedChunks.map((chunk, index) => {
              const sequence = index + 1;
              const params = Array.isArray(chunk.parameterResults) && chunk.parameterResults.length > 0
                ? chunk.parameterResults
                : details;
              const usingFallback = !(Array.isArray(chunk.parameterResults) && chunk.parameterResults.length > 0);
              const chunkEditable =
                canUpdate &&
                ["pending", "in_progress"].includes(
                  record?.status || data?.status || "",
                );

              return (
                <div
                  key={chunk.id || `chunk-${sequence}`}
                  className="flex gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800"
                >
                  <div className="min-w-0 flex-1">
                  <div className="grid grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300 sm:grid-cols-11">
                    <div>
                      <div className="font-semibold text-slate-500">Sequence</div>
                      <div className="text-slate-800 dark:text-slate-100">#{sequence}</div>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-500">Challan</div>
                      <div className="font-mono">{chunk.challanNo || "—"}</div>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-500">Lot</div>
                      <div className="font-mono">{chunk.lotNo || "—"}</div>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-500">Batch</div>
                      <div className="font-mono">{chunk.batchNo || "—"}</div>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-500">Serial</div>
                      <div className="max-w-[180px] whitespace-normal break-words font-mono" title={chunk.serialNo || ""}>
                        {chunk.serialNo || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-500">Expiry</div>
                      <div>{chunk.expiryDate || "—"}</div>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-500">Recorded At</div>
                      <div>{chunk.recordedAt || "—"}</div>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-500">Recorded By</div>
                      <div>{chunk.recordedByName || "—"}</div>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-500">Challan Qty</div>
                      <div className="text-slate-700 dark:text-slate-200">
                        {Number(chunk.challanQty || 0)}
                      </div>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-500">Passed Qty</div>
                      <div className="text-emerald-600 dark:text-emerald-400">
                        {Number(chunk.passedQtyDelta || 0)}
                      </div>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-500">Failed Qty</div>
                      <div className="text-rose-600 dark:text-rose-400">
                        {Number(chunk.failedQtyDelta || 0)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr>
                          <Th className="text-left">
                            Parameter{usingFallback ? <span className="ml-1 text-[10px] text-amber-500">(latest)</span> : null}
                          </Th>
                          <Th>Specification</Th>
                          <Th>Actual</Th>
                          <Th>Min</Th>
                          <Th>Max</Th>
                          <Th>Status</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {params.length === 0 ? (
                          <tr>
                            <Td colSpan={6} className="py-3 text-center text-slate-400">
                              No parameter snapshot recorded for this chunk.
                            </Td>
                          </tr>
                        ) : (
                          params.map((param, paramIndex) => {
                            const min = param?.minValue ?? param?.min ?? "";
                            const max = param?.maxValue ?? param?.max ?? "";
                            const spec = param?.specification
                              || [min, max].filter((v) => v !== null && typeof v !== "undefined" && v !== "").join(" - ")
                              || "—";
                            return (
                              <tr key={param?.id || param?.parameterId || `${param?.parameterName || "param"}-${paramIndex}`}>
                                <Td>{param?.parameterName || param?.name || "Parameter"}</Td>
                                <Td>{spec}</Td>
                                <Td>{param?.actualValue || param?.actual || "—"}</Td>
                                <Td>{min !== "" ? min : "—"}</Td>
                                <Td>{max !== "" ? max : "—"}</Td>
                                <Td>
                                  {param?.isPassed === false
                                    ? <span className="text-rose-500 font-semibold">Failed</span>
                                    : <span className="text-emerald-600 font-semibold">Passed</span>}
                                </Td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-center justify-start pt-1">
                    <span className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Actions
                    </span>
                    {chunkEditable ? (
                      <button
                        type="button"
                        onClick={() =>
                          openChunkEdit(data, chunk, record?.status || data?.status)
                        }
                        className="rounded-md bg-orange-100 p-2 text-orange-600 shadow-sm transition-all hover:bg-orange-600 hover:text-white"
                        title="Correct chunk"
                      >
                        <Icon icon="heroicons:pencil-square" width={16} />
                      </button>
                    ) : (
                      <span className="text-[10px] text-slate-400">—</span>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    );
  };

  const PoQcExpandedRow = ({ data }) => {
    const items = Array.isArray(data?.items) ? data.items : [];
    const anyLoading = items.some((item) => loadingExpand[item.id]);

    const flatRows = items.flatMap((item) => {
      const full = expandedData[item.id];
      const record = full?.data || full;
      const chunks = Array.isArray(record?.chunkLogs) ? record.chunkLogs : [];
      const details = Array.isArray(record?.details) ? record.details : [];

      if (chunks.length === 0) {
        return [
          {
            key: `${item.id}-summary`,
            qc: item,
            chunk: null,
            details,
          },
        ];
      }

      return chunks
        .slice()
        .sort((a, b) => String(a.recordedAt).localeCompare(String(b.recordedAt)))
        .map((chunk, idx) => ({
          key: chunk.id || `${item.id}-chunk-${idx}`,
          qc: item,
          chunk,
          details,
        }));
    });

    return (
      <div className="w-full border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {data?.poRef}
            </div>
            <div className="text-xs text-slate-500">
              {data?.totalQcCount} QC inspection
              {data?.totalQcCount === 1 ? "" : "s"} • {data?.completedCount}{" "}
              completed • {data?.pendingCount} in workflow •{" "}
              {data?.avgPassRate}% avg pass rate
            </div>
          </div>
        </div>

        <div className="overflow-x-auto p-4">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <Th className="max-w-none text-left">Status</Th>
                <Th className="max-w-none text-left">QC Code</Th>
                <Th className="max-w-none text-left">Product</Th>
                <Th>Challan</Th>
                <Th>Lot / Batch</Th>
                <Th>Serial</Th>
                <Th>Expiry / Recorded</Th>
                <Th className="text-right">Challan Qty</Th>
                <Th className="text-right">Passed Qty</Th>
                <Th className="text-right">Failed Qty</Th>
                <Th className="text-left">Deductions</Th>
                <Th>Pass Rate</Th>
                <Th>Result</Th>
                <Th>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {flatRows.length === 0 && !anyLoading && (
                <tr>
                  <Td colSpan={14} className="py-4 text-center text-slate-400">
                    No QC inspections found for this PO.
                  </Td>
                </tr>
              )}
              {flatRows.map(({ key, qc: item, chunk, details }) => {
                const passRate = Number(item.passRate || 0);
                const toneClasses =
                  passRate >= 90
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                    : passRate >= 70
                      ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
                      : "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200";
                const rowLoading = loadingExpand[item.id] && !chunk;

                return (
                  <tr
                    key={key}
                    className="cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800/50"
                    onClick={() =>
                      window.open(
                        `/qc-inspection-details/${item.id}`,
                        "_blank",
                        "noopener,noreferrer",
                      )
                    }
                  >
                    <Td className="font-medium">
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          openStatusUpdate(item);
                        }}
                        className="inline-block cursor-pointer"
                      >
                        <ScmStatusBadge status={item.status} />
                      </div>
                    </Td>
                    <Td className="font-mono text-xs font-medium">
                      {item.code}
                    </Td>
                    <Td className="font-medium">{item.productName}</Td>
                    <Td className="font-mono text-xs">
                      {rowLoading ? "…" : chunk?.challanNo || "—"}
                    </Td>
                    <Td className="font-mono text-xs">
                      {rowLoading ? (
                        "…"
                      ) : (
                        <div className="flex flex-col leading-tight">
                          <span title="Lot No"className="text-blue-400">{chunk?.lotNo || "—"}</span>
                          <span className="text-purple-400" title="Batch No">
                            {chunk?.batchNo || "—"}
                          </span>
                        </div>
                      )}
                    </Td>
                    <Td
                      className="max-w-[180px] whitespace-normal break-words font-mono text-xs"
                      title={chunk?.serialNo || ""}
                    >
                      {rowLoading ? "…" : chunk?.serialNo || "—"}
                    </Td>
                    <Td>
                      {rowLoading ? (
                        "…"
                      ) : (
                        <div className="flex flex-col leading-tight text-xs text-red-400">
                          <span title="Expiry date">
                           Ex: {chunk?.expiryDate || "—"}
                          </span>
                          <span className="text-green-400" title="Recorded at">
                            Cr:{chunk?.recordedAt || "—"}
                          </span>
                        </div>
                      )}
                    </Td>
                    <Td className="text-right">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {chunk ? Number(chunk.challanQty ?? 0) : "—"}
                      </span>
                    </Td>
                    <Td className="text-right">
                      {chunk ? (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {Number(chunk.passedQtyDelta || 0)}
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {item.passedQty ?? "—"}
                        </span>
                      )}
                    </Td>
                    <Td className="text-right">
                      {chunk ? (
                        <span className="text-rose-600 dark:text-rose-400">
                          {Number(chunk.failedQtyDelta || 0)}
                        </span>
                      ) : (
                        <span className="text-rose-600 dark:text-rose-400">
                          {item.failedQty ?? "—"}
                        </span>
                      )}
                    </Td>
                    <Td>
                      <div onClick={(e) => e.stopPropagation()} className="flex min-w-[180px] flex-col gap-1">
                      {(() => {
                        const deductions = getDeductionEntries(chunk, details);
                        if (deductions.length === 0) {
                          return <span className="text-slate-400">—</span>;
                        }
                        return deductions.map((d, i) => (
                          <span
                            key={i}
                            className="inline-flex w-fit items-center gap-1 whitespace-normal rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-left text-xs font-semibold text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                          >
                            <Icon icon="heroicons:minus-circle" width={13} className="shrink-0" />
                            <span>
                              {d.parameterName}
                              {": "}
                              {d.type === "percentage"
                                ? `${d.pct}% deduction`
                                : `${d.flat} qty deduction (flat)`}
                            </span>
                          </span>
                        ));
                      })()}
                      </div>
                    </Td>
                    <Td>
                      <span
                        className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${toneClasses}`}
                      >
                        {passRate}%
                      </span>
                    </Td>
                    <Td>
                      <ScmStatusBadge
                        status={
                          item.status === "completed"
                            ? item.result
                            : item.status
                        }
                      />
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            prefetchNavigate(
                              `/qc-inspection-details/${item.id}`,
                              { source: "po-expanded-row" },
                            );
                          }}
                          className="rounded-md p-2 text-blue-600 font-semibold bg-blue-100 hover:bg-blue-600 hover:text-white shadow-sm transition-all"
                          title="View details"
                        >
                          <Icon icon="heroicons:eye" width={16} />
                        </button>
                        {chunk &&
                        canUpdate &&
                        ["pending", "in_progress"].includes(item.status) ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openChunkEdit(item, chunk, item.status);
                            }}
                            className="rounded-md p-2 text-orange-600 bg-orange-100 hover:bg-orange-600 hover:text-white shadow-sm transition-all"
                            title="Correct chunk"
                          >
                            <Icon icon="heroicons:pencil-square" width={16} />
                          </button>
                        ) : null}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };
  
 const poColumns = [
   {
    name: "QC Code | Status",
    width: "200px",
    grow: 1.9,
    cell: (g) => (
      <ScmMultiColumnList
        items={g.itemsSummary}
        rowHeight="h-8"
        renderRow={(it) => (
          <div className="grid w-full grid-cols-[95px_1fr] items-center gap-2">
            <span className="min-w-0 truncate font-mono text-[11px] leading-none text-indigo-500 dark:text-indigo-400">
              {it.code}
            </span>
            <div
              onClick={(e) => {
                e.stopPropagation();
                openStatusUpdate(it);
              }}
              className="flex h-full min-w-0 cursor-pointer items-center"
            >
              <ScmStatusBadge status={it.status} />
            </div>
          </div>
        )}
      />
    ),
  },
  {
    name: "Items | QC Qty",
    width: "300px",
    grow: 1.9,
    cell: (g) => (
      <ScmMultiColumnList
        items={g.itemsSummary}
        rowHeight="h-8"
        renderRow={(it) => (
          <div className="grid w-full grid-cols-[1fr_80px] items-center gap-2">
            <span className="min-w-0 truncate text-left text-xs font-bold leading-none text-slate-700 dark:text-green-600">
              {it.productName}
            </span>
            <span className="whitespace-nowrap text-right font-medium text-xs leading-none text-slate-700 dark:text-slate-200">
              {it.qty} {it.uomName}
            </span>
          </div>
        )}
      />
    ),
  },
    {
      name: "PO Ref",
      selector: (g) => g.poRef,
      sortable: true,
      grow: 1.2,
      cell: (g) => (
        <div className="flex flex-col gap-0.5 py-1 text-[11px] font-bold ">
          {printView.renderIdentifierButton({
            ...g,
            id: g.poId || g.poKey,
            code: g.poRef,
          })}
          {g.vendorName ? (
            <span className="text-xs font-bold text-slate-400" title="Vendor">
              {g.vendorName}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      name: "Sector Name",
      selector: (g) => g.sectorName,
      sortable: true,
      grow: 1,
      cell: (g) => <ScmSectorBadge name={g.sectorName} />,
    },
    {
      name: "QC Count",
      selector: (g) => g.totalQcCount,
      sortable: true,
      width: "100px",
      cell: (g) => <span className="font-semibold">{g.totalQcCount}</span>,
    },
    {
      name: "Total QC Qty",
      selector: (g) => g.totalQcQty,
      sortable: true,
      width: "120px",
    },
    {
      name: "Parameters",
      selector: (g) => g.parameterNames,
      sortable: true,
      width: "240px",
      allowOverflow: true,
      wrap: true,
      cell: (g) => (
        <div
          className="flex w-full flex-wrap gap-1 whitespace-normal py-1 text-left text-xs text-slate-700 dark:text-slate-200"
          title={g.parameterNames || `${g.parametersChecked} Checked`}
        >
          {g.parameterNames
            ? g.parameterNames.split(", ").map((n, i) => (
                <span
                  key={`${n}-${i}`}
                  className="break-words rounded-md bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800"
                >
                  {n}
                </span>
              ))
            : "—"}
        </div>
      ),
    },
    
    // {
    //   name: "Status",
    //   width: "210px",
    //   cell: (g) => (
    //     <div className="flex flex-wrap gap-1 text-[11px]">
    //       <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
    //         {g.pendingCount} pending
    //       </span>
    //       <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
    //         {g.completedCount} done
    //       </span>
    //       {g.cancelledCount > 0 && (
    //         <span className="rounded-full bg-slate-200 px-2 py-0.5 font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
    //           {g.cancelledCount} cancelled
    //         </span>
    //       )}
    //     </div>
    //   ),
    // },
    {
      name: "Pass Rate",
      selector: (g) => g.avgPassRate,
      sortable: true,
      width: "120px",
      cell: (g) => {
        const passRate = g.avgPassRate;
        const toneClasses =
          passRate >= 90
            ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
            : passRate >= 70
              ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200";

        return (
          <span
            className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${toneClasses}`}
          >
            {passRate}%
          </span>
        );
      },
    },

  {
  name: "Created By",
  selector: (g) => g.createdByNames,
  sortable: true,
  width: "180px",
  cell: (g) => {
    // Find timestamps from the underlying items if not directly on group `g`
    const firstItem = g.items?.[0] || {};
    const createdAt = g.created_at || firstItem.created_at;
    const updatedAt = g.updated_at || firstItem.updated_at;

    return (
      <div
        className="flex flex-col w-full text-left text-xs text-slate-700 dark:text-slate-200"
        title={g.createdByNames || ""}
      >
        <div className="truncate font-medium">
          {g.createdByNames || "—"}
        </div>

        <div className="text-[10px] text-slate-500 dark:text-slate-400">
          Created:{" "}
          {createdAt
            ? new Date(createdAt).toLocaleDateString("en-GB")
            : "—"}
        </div>

        <div className="text-[10px] text-slate-500 dark:text-slate-400">
          Updated:{" "}
          {updatedAt
            ? new Date(updatedAt).toLocaleDateString("en-GB")
            : "—"}
        </div>
      </div>
    );
  },
}
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="QC inspection access required"
        message="This account does not have QC-inspection read permission, so the live QC workspace is hidden."
      />
    );
  }

  return (
    <div className="min-w-0 w-full">
      <ScmPageHeader
        title="QC Inspections"
        subtitle={poIdFilter ? `PO-anchored QC queue for PO #${poIdFilter}` : "Track warning pressure, pass-rate health, and live inspection workflow"}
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
            variant="primary"
            onClick={printView.toggleSummaryView}
          />
        )}

        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="New Inspection"
            variant="info"
            onClick={() => navigate("/qc-inspection-create")}
          />
        )}
      </ScmPageHeader>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="qc_inspection_summary_report"
          rows={resolvePrintRows(printView, poGroups)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : poGroups,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
      ) : (
        <>
          <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70" title="Inspection rows visible in the current working set.">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Visible inspections</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{filtered.length}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{totalRows} total rows across the live QC queue.</p>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70" title="Warnings currently visible on this page.">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Warning load</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{warningTotal}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Open attention points across the current view.</p>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70" title="Inspections still moving through start or completion steps.">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">In workflow</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{activeWorkflowCount}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Pending or in-progress inspections needing follow-up.</p>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70" title="Average pass-rate signal across the visible inspection rows.">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Average pass rate</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{averagePassRate}%</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Blended quality score for the current page.</p>
            </div>
            <div className="rounded-3xl border border-cyan-200 bg-cyan-50/70 px-4 py-4 shadow-sm dark:border-cyan-500/20 dark:bg-cyan-500/10" title="Inspection rows with no warnings plus the current filter footprint.">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-cyan-700 dark:text-cyan-300">Warning free</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{warningFreeCount}</p>
              <p className="mt-1 text-xs text-cyan-700/80 dark:text-cyan-200/80">{activeFilterCount} active filters in this working view.</p>
            </div>
          </section>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
              {error}
            </div>
          )}

          <ScmFilterBar
            title={
              <span className="grid grid-cols-5 gap-4">
                Inspection Filters
                <InfoTooltip content="Search, result, and inspection-date filters stay aligned with the server-paged QC queue." />
              </span>
            }
            onReset={() => {
              setSearch("");
              setStatusFilter("");
              setSectorFilter("");
              setVendorFilter("");
              setPoIdFilter("");
              setStartDate("");
              setEndDate("");
              hierarchy.reset();
              setPage(1);
            }}
            onSearch={() => {
              hierarchy.apply();
              setPage(1);
            }}
          >
            <div className="min-w-0">
              <label htmlFor="qcInspectionSearch" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">Search</label>
              <input
                id="qcInspectionSearch"
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
                placeholder="Search by code, PO, or product..."
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                    <LabelField htmlFor="status" className="mb-0">
                      Status
                    </LabelField>
                    <InfoTooltip
                      content={
                        <>
                          <div className="mb-2 font-semibold">Status Guide</div>
                          <div className="max-h-72 overflow-y-auto">
                            <ul className="space-y-1 text-xs leading-5">
                              <li>
                                <strong>Pending</strong> – Item is created but work has not started yet.
                              </li>
                              <li>
                                <strong>In Progress</strong> – QC has started and is currently ongoing.
                              </li>
                              <li>
                                <strong>Completed</strong> – QC has been successfully finished.
                              </li>
                              <li>
                                <strong>Receive</strong> – QC has been successfully Receive in GRN.
                              </li>
                              <li>
                                <strong>Waived</strong> – Requirement has been skipped or exempted from processing.
                              </li>
                              <li>
                                <strong>Cancelled</strong> – Process has been stopped and will not continue.
                              </li>
                            </ul>
                          </div>
                        </>
                      }
                    />
                  </div>
              <SearchableSelect
                inputId="qcInspectionResult"
                value={statusFilter}
                onChange={(event) => {
                  setPage(1);
                  setStatusFilter(event.target.value);
                }}
                options={statusOptions}
                placeholder="All statuses"
              />
            </div>
            <div className="min-w-0">
              <LabelField htmlFor="qcInspectionSector" className="mb-0">
                Sector
              </LabelField>
              <SearchableSelect
                inputId="qcInspectionSector"
                value={sectorFilter}
                onChange={(event) => {
                  setPage(1);
                  setSectorFilter(event.target.value);
                }}
                options={sectorOptions}
                placeholder={allSectorsPlaceholderLabel(user)}
              />
            </div>
            <div className="min-w-0">
              <LabelField htmlFor="qcInspectionPoNo" className="mb-0">
                PO No
              </LabelField>
              <SearchableSelect
                inputId="qcInspectionPoNo"
                value={poIdFilter}
                onChange={(event) => {
                  setPage(1);
                  setPoIdFilter(event.target.value);
                }}
                options={poOptions}
                placeholder="All purchase orders"
              />
            </div>
            <div className="min-w-0">
              <LabelField htmlFor="qcInspectionVendor" className="mb-0">
                Vendor
              </LabelField>
              <SearchableSelect
                inputId="qcInspectionVendor"
                value={vendorFilter}
                onChange={(event) => {
                  setPage(1);
                  setVendorFilter(event.target.value);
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
                setPage(1);
                setStartDate(value);
              }}
              onEndDateChange={(value) => {
                setPage(1);
                setEndDate(value);
              }}
              startDateLabel="Inspection Date From"
              endDateLabel="Inspection Date To"
              startDateId="qc-inspection-start-date"
              endDateId="qc-inspection-end-date"
            />
          </ScmFilterBar>
          {selectedForStatus && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              service={qcInspectionService}
              actionMap={ACTION_MAP}
              statusOptions={ACTION_OPTIONS}
              rules={TRANSITION_RULES}
              steps={steps}
              onSuccess={handleReload}
              title="Update QC Inspection Status"
              workflowKind="qc-inspection"
            />
          )}

          {loading ? (
            <div className="py-20 text-center text-slate-500">
              Loading QC inspections...
            </div>
          ) : (
            <ScmDataTable
              tableKey="qc-inspections-index-v3-by-po"
              title="QC Inspection Queue (by PO)"
              description="Grouped by purchase order. Expand a PO to see every QC inspection recorded against it on the current page."
              columns={poColumns}
              data={poGroups}
              onSync={() => loadRecords({ showLoading: false })}
              syncing={tableSyncing}
              syncLabel="Refresh QC inspection list"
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
              expandableRowsComponent={PoQcExpandedRow}
              onRowExpandToggled={(expanded, group) => {
                if (!expanded) return;
                (group.items || []).forEach((item) =>
                  loadQcInspectionDetails(item.id),
                );
              }}
            />
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="qc_inspection_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />

      <QcChunkEditModal
        open={chunkEditOpen}
        onClose={() => {
          setChunkEditOpen(false);
          setChunkEditContext(null);
        }}
        inspectionId={chunkEditContext?.inspectionId}
        chunk={chunkEditContext?.chunk}
        onSaved={() => {
          const inspectionId = chunkEditContext?.inspectionId;
          if (inspectionId) {
            refreshQcInspectionDetails(inspectionId);
            loadRecords({ showLoading: false });
          }
        }}
      />
    </div>
  );
}