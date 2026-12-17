import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmAttributionCell,
  ScmDateRangeFields,
  ScmPageHeader,
  ScmFilterBar,
  SCM_DEFAULT_PAGE_SIZE,
  ScmDataTable,
  ScmStatusBadge,
  ScmProductHierarchyFields,
} from "@/components/scm";
import {
  resolveAccessibleSectorIdSet,
  sectorIdIsAllowed,
  loadAccessibleSectors,
  allSectorsPlaceholderLabel,
  sectorLabel,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import SectorService from "@/services/SectorService";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import { SUPPLIER_INVOICE_THREE_WAY_MATCH_ENABLED } from "@/constant/scmWorkflowFlags";
import AuthorizationService from "@/services/AuthorizationService";
import SupplierInvoiceService from "@/services/SupplierInvoiceService";
import GrnService from "@/services/GrnService";
import VendorService from "@/services/VendorService";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import { SearchableSelect } from "@/components/ui/FromField";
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
import Tooltip from "@/components/ui/Tooltip";

export default function SupplierInvoiceIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  // const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [vendorOptions, setVendorOptions] = useState([]);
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

  const user = useSelector((state) => state.auth?.user);
  const [sectorId, setSectorId] = useState("");
  const [sectorOptions, setSectorOptions] = useState([]);
  const sectorServiceRef = useRef(null);

  if (!sectorServiceRef.current) {
    sectorServiceRef.current = new SectorService();
  }

  // 1. Resolve accessible sector ID set for the logged-in user
  const allowedSectorIds = useMemo(() => {
    return resolveAccessibleSectorIdSet(user, user?.dataAccess || []);
  }, [user]);

  // 2. Load accessible sectors for the sector filter dropdown
  useEffect(() => {
    let active = true;
    loadAccessibleSectors(
      sectorServiceRef.current,
      user,
      user?.dataAccess || [],
    )
      .then((list) => {
        if (!active) return;
        setSectorOptions(
          (list || []).map((sec) => ({
            value: String(sec.id || sec.value),
            label: sectorLabel(sec, `Sector #${sec.id}`),
          })),
        );
      })
      .catch(() => {
        if (active) setSectorOptions([]);
      });

    return () => {
      active = false;
    };
  }, [user]);

  if (!serviceRef.current) {
    serviceRef.current = new SupplierInvoiceService();
  }

  const vendorServiceRef = useRef(null);
  if (!vendorServiceRef.current) {
    vendorServiceRef.current = new VendorService();
  }

  const grnServiceRef = useRef(null);
  if (!grnServiceRef.current) {
    grnServiceRef.current = new GrnService();
  }
  const grnService = grnServiceRef.current;
  // Challan qty isn't persisted on supplier_invoice_items yet (see
  // supplier-invoice memory notes � needs a migration/model/resource
  // change not shared here), so until that lands, the Index fetches the
  // real value straight from the parent GRN's chunks the same way the
  // create/edit Form does (chunk.qcChunkLog.challanQty), keyed by grnId so
  // multiple invoices sharing one parent GRN only fetch it once.
  const [grnChunksByGrnId, setGrnChunksByGrnId] = useState({});
  const [grnChunksLoading, setGrnChunksLoading] = useState({});

  const loadGrnChunksFor = async (grnId) => {
    if (!grnId || grnChunksByGrnId[grnId] || grnChunksLoading[grnId]) return;

    setGrnChunksLoading((prev) => ({ ...prev, [grnId]: true }));
    try {
      const record = await grnService.getOne(grnId);
      const chunks = Array.isArray(record?.chunks) ? record.chunks : [];
      setGrnChunksByGrnId((prev) => ({ ...prev, [grnId]: chunks }));
    } catch (err) {
      console.error("Failed to load GRN chunks for challan qty", err);
      setGrnChunksByGrnId((prev) => ({ ...prev, [grnId]: [] }));
    } finally {
      setGrnChunksLoading((prev) => ({ ...prev, [grnId]: false }));
    }
  };

  const supplierInvoiceService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.supplierInvoice.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.supplierInvoice.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.supplierInvoice.update],
    user?.permissions || [],
  );
  const canUpdateVerified =
    user?.isSuperAdmin == 1 ||
    authorizationService.canRender(
      [permissions.supplierInvoice.approve],
      user?.permissions || [],
    );
  const canPrint = authorizationService.canRender(
    [permissions.supplierInvoice.print],
    user?.permissions || [],
  );
  const canDelete = authorizationService.canRender(
    [permissions.supplierInvoice.delete],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("supplier_invoice_summary_report", {
    canPrint,
    buildListParams: () => ({
      status: statusFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      search: search || undefined,
      vendorId: vendorId || undefined,
      sectorId: sectorId || undefined,
      ...hierarchy.queryParams,
    }),
    fetchListPage: (params) => supplierInvoiceService.getAll(params),
    applyClientFilter: (rows) =>
      allowedSectorIds === null
        ? rows
        : rows.filter((rec) =>
            sectorIdIsAllowed(rec?.sectorId, allowedSectorIds),
          ),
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

  async function loadRecords({ showLoading = true } = {}) {
    if (!canRead) {
      setRecords([]);
      setLoading(false);
      setError("");
      return;
    }

    if (showLoading) {
      setLoading(true);
    } else {
      setTableSyncing(true);
    }
    setError("");

    try {
      const response = await supplierInvoiceService.getAll({
        limit: perPage,
        page,
        status: statusFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        search: search || undefined,
        vendorId: vendorId || undefined,
        sectorId: sectorId || undefined, // Send selected sector filter
        ...hierarchy.queryParams,
      });
      setRecords(response.items || []);
      setSelectedIds((prev) =>
        prev.filter((id) => (response.items || []).some((r) => r.id === id)),
      );
      setTotalRows(
        resolveServerPaginationTotal({
          meta: response.meta,
          summary: response.summary,
          items: response.items ?? response.data ?? [],
        }),
      );
    } catch (err) {
      setError(
        supplierInvoiceService.getErrorMessage(
          err,
          "Failed to load supplier invoices",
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
    let isMounted = true;

    loadRecords().catch(() => undefined);

    return () => {
      isMounted = false;
    };
  }, [
    canRead,
    supplierInvoiceService,
    statusFilter,
    search,
    vendorId,
    sectorId,
    startDate,
    endDate,
    page,
    perPage,
    hierarchy.appliedKey,
  ]);

  useEffect(() => {
    let active = true;

    vendorServiceRef.current
      .getSelector()
      .then((res) => {
        if (!active) {
          return;
        }

        const list = Array.isArray(res) ? res : res?.data || [];
        setVendorOptions(
          list.map((vendor) => ({
            value: String(vendor.id),
            label:
              vendor.display_name ||
              vendor.displayName ||
              vendor.legal_name ||
              vendor.name ||
              `Vendor ${vendor.id}`,
          })),
        );
      })
      .catch(() => {
        if (active) {
          setVendorOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  // staus update handler

  const ACTION_MAP = {
    verify: "verify",
    match: "performThreeWayMatch",
    approve: "approve",
    schedule: "scheduleForPayment",
    pay: "recordPayment",
    cancel: "cancel",
  };

  const STATUS_OPTIONS = useMemo(() => {
    const options = [
      { label: "Verify Invoice", value: "verify" },
      { label: "Approve for Payment", value: "approve" },
      { label: "Schedule Payment", value: "schedule" },
      { label: "Record Payment", value: "pay" },
      { label: "Cancel Invoice", value: "cancel" },
    ];

    if (SUPPLIER_INVOICE_THREE_WAY_MATCH_ENABLED) {
      options.splice(1, 0, { label: "Run 3-Way Match", value: "match" });
    }

    return options;
  }, []);

  // An invoice can be cancelled any time before it reaches "approved" �
  // once approved (or beyond), cancellation is no longer offered.
  const TRANSITION_RULES = useMemo(() => {
    const rules = {
      draft: ["verify", "cancel"],
      pending_verification: ["verify", "cancel"],
      verified: [
        ...(SUPPLIER_INVOICE_THREE_WAY_MATCH_ENABLED ? ["match"] : ["approve"]),
        "cancel",
      ],
      three_way_match_pending: [
        ...(SUPPLIER_INVOICE_THREE_WAY_MATCH_ENABLED ? ["match"] : ["approve"]),
        "cancel",
      ],
      matched: ["approve", "cancel"],
      mismatch: [
        ...(SUPPLIER_INVOICE_THREE_WAY_MATCH_ENABLED ? ["match"] : ["approve"]),
        "cancel",
      ],
      pending_approval: ["approve", "cancel"],
      approved: ["schedule"],
      scheduled_for_payment: ["pay"],
      partially_paid: ["pay"],
      fully_paid: [],
      cancelled: [],
    };

    return rules;
  }, []);

  const steps = [
    { key: "draft", label: "Draft" },
    {
      key: "verify",
      label: "Verify",
      aliases: ["pending_verification", "verified"],
    },
    {
      key: "three_way_match_pending",
      label: "3 Way Match",
      aliases: ["matched", "mismatch"],
    },
    { key: "approved", label: "Approve", aliases: ["pending_approval"] },
    { key: "scheduled_for_payment", label: "Schedule Payment" },
    {
      key: "decision",
      label: "Partial / Full Paid",
      aliases: ["partially_paid", "fully_paid"],
    },
    { key: "cancelled", label: "Cancel" },
  ];

  const handleReload = () => {
    loadRecords();
  };

  const [selectedForStatus, setSelectedForStatus] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkAction, setBulkAction] = useState(null); // "verify" | "approve" | null
  const [bulkResult, setBulkResult] = useState(null);

  const handleDelete = async (row) => {
    if (!row?.id) return;

    const confirmed = window.confirm(
      `Delete invoice ${row.code || row.invoiceNo || `#${row.id}`}? This cannot be undone.`,
    );
    if (!confirmed) return;

    setDeletingId(row.id);
    try {
      await supplierInvoiceService.delete(row.id);
      // Remove immediately so the row doesn't linger in the table while
      // the background refresh (below) round-trips.
      setRecords((prev) => prev.filter((rec) => rec.id !== row.id));
      setTotalRows((prev) => Math.max(0, prev - 1));
      loadRecords({ showLoading: false });
    } catch (err) {
      setError(
        supplierInvoiceService.getErrorMessage(
          err,
          "Failed to delete supplier invoice",
        ),
      );
    } finally {
      setDeletingId(null);
    }
  };

  const getDueDateSeverity = (days) => {
    if (days === null) return "gray";
    if (days < 0) return "red"; // Overdue
    if (days < 7) return "orange"; // Due soon
    return "green"; // Safe
  };

  const dueToneClasses = {
    gray: "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
    red: "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200",
    orange:
      "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200",
    green:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200",
  };

  const filtered = useMemo(() => {
    if (!Array.isArray(records)) return [];
    if (allowedSectorIds === null) return records;

    return records.filter((rec) =>
      sectorIdIsAllowed(rec?.sectorId, allowedSectorIds),
    );
  }, [records, allowedSectorIds]);

  const selectedRows = useMemo(
    () => filtered.filter((r) => selectedIds.includes(r.id)),
    [filtered, selectedIds],
  );
  const verifiableRows = selectedRows.filter((r) =>
    TRANSITION_RULES[r.status]?.includes("verify"),
  );
  const approvableRows = selectedRows.filter((r) =>
    TRANSITION_RULES[r.status]?.includes("approve"),
  );
  const allSelected =
    filtered.length > 0 && filtered.every((r) => selectedIds.includes(r.id));

  const toggleRow = (id) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const toggleAll = () =>
    setSelectedIds(allSelected ? [] : filtered.map((r) => r.id));

  const handleBulkAction = async (action) => {
    const rows = action === "verify" ? verifiableRows : approvableRows;
    if (!rows.length || bulkAction) return;

    const skipped = selectedRows.length - rows.length;
    const verb = action === "verify" ? "Verify" : "Approve";
    const confirmed = window.confirm(
      `${verb} ${rows.length} invoice(s)?` +
        (skipped > 0
          ? `\n${skipped} selected invoice(s) are not eligible and will be skipped.`
          : ""),
    );
    if (!confirmed) return;

    setBulkAction(action);
    setBulkResult(null);
    try {
      const ids = rows.map((r) => r.id);
      const result =
        action === "verify"
          ? await supplierInvoiceService.bulkVerify(ids)
          : await supplierInvoiceService.bulkApprove(ids);

      setBulkResult({ action, ...result });
      setSelectedIds([]);
      await loadRecords({ showLoading: false });
    } catch (err) {
      setError(
        supplierInvoiceService.getErrorMessage(
          err,
          `Failed to ${action} invoices`,
        ),
      );
    } finally {
      setBulkAction(null);
    }
  };

  const statusOptions = useMemo(
    () => [
      { value: "draft", label: "Draft" },
      { value: "pending_verification", label: "Pending Verification" },
      { value: "verified", label: "Verified" },
      { value: "three_way_match_pending", label: "3-Way Match Pending" },
      { value: "matched", label: "Matched" },
      { value: "mismatch", label: "Mismatch" },
      { value: "pending_approval", label: "Pending Approval" },
      { value: "approved", label: "Approved" },
      { value: "scheduled_for_payment", label: "Scheduled For Payment" },
      { value: "partially_paid", label: "Partially Paid" },
      { value: "fully_paid", label: "Fully Paid" },
      { value: "cancelled", label: "Cancelled" },
    ],
    [],
  );

  const activeFilterCount = [
    search,
    statusFilter,
    vendorId,
    sectorId,
    startDate,
    endDate,
    hierarchy.queryParams.categoryId,
    hierarchy.queryParams.subCategoryId,
    hierarchy.queryParams.childCategoryId,
    hierarchy.queryParams.productId,
  ].filter(Boolean).length;
  const visibleBalanceAmount = useMemo(
    () =>
      filtered.reduce(
        (total, record) => total + Number(record.balanceAmount || 0),
        0,
      ),
    [filtered],
  );
  const dueSoonCount = useMemo(
    () =>
      filtered.filter(
        (record) =>
          Number(record.balanceAmount || 0) > 0 &&
          record.dueInDays !== null &&
          record.dueInDays >= 0 &&
          record.dueInDays <= 7,
      ).length,
    [filtered],
  );
  const overdueCount = useMemo(
    () =>
      filtered.filter(
        (record) =>
          Number(record.balanceAmount || 0) > 0 &&
          record.dueInDays !== null &&
          record.dueInDays < 0,
      ).length,
    [filtered],
  );
  const matchedCount = useMemo(
    () =>
      filtered.filter(
        (record) =>
          record.isPoMatched &&
          record.isGrnMatched &&
          record.isQtyMatched &&
          record.isPriceMatched,
      ).length,
    [filtered],
  );

  const getDueDateLabel = (record) => {
    if (record.dueInDays === null) {
      return "No due date";
    }

    if (record.dueInDays < 0) {
      return `${Math.abs(record.dueInDays)}d overdue`;
    }

    if (record.dueInDays === 0) {
      return "Due today";
    }

    if (record.dueInDays <= 7) {
      return `${record.dueInDays}d left`;
    }

    return "On track";
  };

  const formatInvoiceBalanceDisplay = (record = {}) => {
    const balanceAmount = Number(record?.balanceAmount ?? 0);
    const paidAmount = Number(
      record?.paidAmount ??
        record?.totalPaidAmount ??
        Number(record?.totalAmount ?? 0) - balanceAmount,
    );
    const isFullyPaid =
      String(record?.status || "").toLowerCase() === "fully_paid";
    const isZeroBalance = Number.isFinite(balanceAmount)
      ? Math.abs(balanceAmount) < 0.000001
      : false;

    if (isFullyPaid && isZeroBalance) {
      return `${paidAmount.toLocaleString()} (Paid)`;
    }

    return `${balanceAmount.toLocaleString()}`;
  };

  // Expandable row

  const [expandedData, setExpandedData] = useState({});
  const [loadingExpand, setLoadingExpand] = useState({});

  const loadSupplierInvoiceDetails = async (id) => {
    if (expandedData[id]) return;

    setLoadingExpand((prev) => ({ ...prev, [id]: true }));

    try {
      const res = await supplierInvoiceService.getOne(id);

      setExpandedData((prev) => ({
        ...prev,
        [id]: res,
      }));

      const grnId = res?.data?.grnId ?? res?.grnId ?? null;
      if (grnId) {
        loadGrnChunksFor(grnId);
      }
    } catch (err) {
      console.error("Failed to load Supplier Invoice details", err);
    } finally {
      setLoadingExpand((prev) => ({ ...prev, [id]: false }));
    }
  };

  const SupplierInvoiceExpandedRow = ({ data }) => {
    const full = expandedData[data.id];
    const loading = loadingExpand[data.id];
    const detailsUrl = `/supplier-invoice-details/${data.id}`;

    const items = full?.data?.items || full?.items || [];
    const invoiceChallanQty =
      full?.data?.qcChallanQty ??
      full?.qcChallanQty ??
      data?.qcChallanQty ??
      null;

    // Match each invoice item back to the GRN chunk it was billed from
    // (by grnItemId) so its real challan qty/no can be shown, the same
    // way SupplierInvoiceForm.jsx's GRN preview table does it � since
    // that figure isn't persisted on the invoice item itself yet.
    const grnId = full?.data?.grnId ?? full?.grnId ?? null;
    const grnChunks = (grnId && grnChunksByGrnId[grnId]) || [];
    const challanByGrnItemId = useMemo(() => {
      const map = {};
      grnChunks.forEach((chunk) => {
        (chunk?.items || []).forEach((chunkItem) => {
          if (chunkItem?.id == null) return;
          map[String(chunkItem.id)] = {
            challanQty: chunk?.qcChunkLog?.challanQty ?? null,
            challanNo: chunk?.qcChunkLog?.challanNo ?? null,
          };
        });
      });
      return map;
    }, [grnChunks]);

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        {/*  HEADER */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Supplier Invoice Items
            </div>
            <div className="text-xs text-slate-500">
              {full?.data?.invoiceNo || data?.invoiceNo || "Loading..."} �{" "}
              {items[0]?.productName || "Product"}
            </div>
          </div>

          <div className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            {items.length} Items
          </div>
          <div className="flex items-center justify-between">
            {/* DETAILS LINK */}
            <a
              href={detailsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-400"
            >
              <span>For Quick Details</span>
              <Icon
                icon="heroicons:arrow-top-right-on-square"
                className="text-sm"
              />
            </a>
          </div>
        </div>

        {/*  TABLE */}
        <div className="overflow-x-auto p-4">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <Th className="max-w-none text-left">Status</Th>
                <Th className="max-w-none text-left">Product</Th>
                <Th>Requested Qty</Th>
                <Th>Challan Qty</Th>
                <Th>Deduct Qty</Th>
                <Th>Net Qty</Th>
                <Th>UOM</Th>
                <Th className="text-right">Unit Price</Th>
                <Th className="text-right">Total Est. Amount</Th>
              </tr>
            </thead>

            <tbody>
              {/*  LOADING */}
              {loading && (
                <tr>
                  <Td colSpan={9} className="py-4 text-center text-slate-400">
                    Loading Product Request items...
                  </Td>
                </tr>
              )}

              {/* EMPTY */}
              {!loading && items.length === 0 && (
                <tr>
                  <Td colSpan={9} className="py-4 text-center text-slate-400">
                    No Product Request items found
                  </Td>
                </tr>
              )}

              {/*  ITEMS */}
              {!loading &&
                items.map((item, index) => {
                  const hasDeduction = Number(item.deductQty) > 0;
                  const deductionLabel = hasDeduction
                    ? Number(item.deductQty).toFixed(4)
                    : "-";
                  const netQty = hasDeduction
                    ? Math.max(
                        0,
                        Number(item.quantity || 0) -
                          Number(item.deductQty || 0),
                      ).toFixed(4)
                    : "-";

                  return (
                    <tr
                      key={
                        item.id ||
                        item.grnItemId ||
                        item.poItemId ||
                        item.productId ||
                        `${item.productName || "supplier-invoice-item"}-${index}`
                      }
                      className="hover:bg-slate-100 dark:hover:bg-slate-800/50"
                    >
                      <Td className="font-medium">
                        <ScmStatusBadge status={item.status} />
                      </Td>
                      <Td className="font-medium">
                        {item.productName || "N/A"}
                      </Td>

                      <Td>{item.quantity}</Td>

                      <Td className="font-semibold text-cyan-700 dark:text-cyan-300">
                        {(() => {
                          const grnItemKey =
                            item?.grnItemId != null
                              ? String(item.grnItemId)
                              : null;
                          const chunkMatch = grnItemKey
                            ? challanByGrnItemId[grnItemKey]
                            : null;

                          // An invoice line can merge several chunk GRNs of the
                          // same product (e.g. 2 QC challans billed together), but
                          // only carries the FIRST chunk's grnItemId. Sum challan
                          // qty across every chunk billed on THIS invoice for the
                          // same product so the total matches the requested qty.
                          const billedChunks = grnChunks.filter(
                            (c) =>
                              c?.invoicedInvoiceId != null &&
                              String(c.invoicedInvoiceId) === String(data.id) &&
                              (c?.items || []).some(
                                (ci) =>
                                  String(ci?.productId) ===
                                  String(item?.productId),
                              ),
                          );
                          const summedChallan = billedChunks.length
                            ? billedChunks.reduce(
                                (sum, c) =>
                                  sum + Number(c?.qcChunkLog?.challanQty ?? 0),
                                0,
                              )
                            : null;

                          const rawQty =
                            summedChallan ??
                            chunkMatch?.challanQty ??
                            item?.challanQty ??
                            item?.qcChallanQty ??
                            invoiceChallanQty;

                          if (
                            rawQty === null ||
                            typeof rawQty === "undefined" ||
                            rawQty === ""
                          ) {
                            return "�";
                          }

                          const qty = Number(rawQty);
                          return Number.isFinite(qty)
                            ? qty.toLocaleString(undefined, {
                                maximumFractionDigits: 4,
                              })
                            : String(rawQty);
                        })()}
                      </Td>

                      <Td
                        className={
                          hasDeduction
                            ? "text-amber-600 dark:text-amber-300"
                            : ""
                        }
                      >
                        {deductionLabel}
                      </Td>

                      <Td
                        className={
                          hasDeduction
                            ? "font-semibold text-emerald-600 dark:text-emerald-300"
                            : ""
                        }
                      >
                        {netQty}
                      </Td>

                      <Td>{item.uom || "N/A"}</Td>

                      <Td className="text-right">
                        {Number(item.unitPrice || 0).toLocaleString()}
                      </Td>

                      <Td className="text-right font-semibold">
                        {Number(item.amount || 0).toLocaleString()}
                      </Td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
          {(() => {
            const summary = full?.data || full || data || {};
            const freightCharges = Number(summary.freightCharges || 0);
            const otherCharges = Number(summary.otherCharges || 0);
            const deliveryExpense = Number(summary.deliveryExpense || 0);
            const additionalExpense = Number(summary.additionalExpense || 0);
            const poDiscountPercent = Number(summary.poDiscountPercent || 0);
            const poDiscountAmount = Number(summary.poDiscountAmount || 0);
            const grandTotal = Number(
              summary.grandTotal ?? summary.totalAmount ?? 0,
            );
            const hasCharges =
              freightCharges > 0 ||
              otherCharges > 0 ||
              deliveryExpense > 0 ||
              additionalExpense > 0 ||
              poDiscountAmount > 0 ||
              poDiscountPercent > 0;

            if (!hasCharges) return null;

            return (
              <div className="mt-3 flex justify-end text-sm">
                <div className="w-64 space-y-1">
                  {freightCharges > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Freight</span>
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        ?{freightCharges.toLocaleString()}
                      </span>
                    </div>
                  )}
                  {deliveryExpense > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Delivery Expense</span>
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        ?{deliveryExpense.toLocaleString()}
                      </span>
                    </div>
                  )}
                  {otherCharges > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Other Charges</span>
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        ?{otherCharges.toLocaleString()}
                      </span>
                    </div>
                  )}
                  {additionalExpense > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">
                        Additional Expense
                        {summary.additionalExpenseReason
                          ? ` (${summary.additionalExpenseReason})`
                          : ""}
                      </span>
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        ?{additionalExpense.toLocaleString()}
                      </span>
                    </div>
                  )}
                  {(poDiscountAmount > 0 || poDiscountPercent > 0) && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">
                        PO Discount
                        {poDiscountPercent > 0
                          ? ` (${poDiscountPercent}%)`
                          : ""}
                      </span>
                      <span className="font-medium text-red-600 dark:text-red-300">
                        -?{poDiscountAmount.toLocaleString()}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-1 dark:border-slate-700">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Grand Total
                    </span>
                    <span className="font-bold text-green-600">
                      ?{grandTotal.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    );
  };

  const columns = [
    ...(canUpdate
      ? [
          {
            name: (
              <input
                type="checkbox"
                aria-label="Select all invoices on this page"
                checked={allSelected}
                onChange={toggleAll}
                className="h-4 w-4 cursor-pointer accent-emerald-600"
              />
            ),
            width: "48px",
            ignoreRowClick: true,
            allowOverflow: true,
            cell: (row) => (
              <input
                type="checkbox"
                aria-label={`Select invoice ${row.code}`}
                checked={selectedIds.includes(row.id)}
                onChange={() => toggleRow(row.id)}
                onClick={(e) => e.stopPropagation()}
                className="h-4 w-4 cursor-pointer accent-emerald-600"
              />
            ),
          },
        ]
      : []),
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
      name: "Invoice Code / Vendor",
      selector: (r) => r.code,
      sortable: true,
      grow: 1,
      minWidth: "160px",
      cell: (r) => (
        <div className="flex flex-col py-1 leading-relaxed">
          <span>{printView.renderIdentifierButton(r)}</span>
          {r.companyName && (
            <span
              className="line-clamp-2 whitespace-normal break-words text-xs leading-tight text-gray-500 dark:text-gray-400"
              title={r.companyName}
            >
              {r.companyName}
            </span>
          )}
          <span
            className="break-words text-sm font-bold text-amber-500"
            title={r.vendorName}
          >
            {r.vendorName}
          </span>
        </div>
      ),
    },
    {
      name: "REFS",
      minWidth: "170px",
      grow: 1,
      cell: (r) => (
        <div className="text-xs leading-relaxed">
          <div className="truncate">
            <span className="font-bold">PO:</span> {r.poRef || "�"}
          </div>
          <div className="truncate">
            <span className="font-bold">QC:</span> {r.qcRef || "�"}
          </div>
          <div className="truncate">
            <span className="font-bold">GRN:</span> {r.grnRef || "�"}
          </div>
          <div className="truncate">
            <span className="font-bold">Sector:</span> {r.sectorRef || "�"}
          </div>
        </div>
      ),
    },
    // { name: "Date", selector: (r) => r.date, sortable: true, width: "110px" },
    // {
    //   name: "Due Date / Window",
    //   selector: (r) => r.dueDate,
    //   sortable: true,
    //   width: "150px",
    //   cell: (row) => {
    //     const severity = getDueDateSeverity(row.dueInDays);

    //     return (
    //       <div className="flex flex-col gap-1 py-1">
    //         <span>{row.dueDate}</span>
    //         <span
    //           className={`inline-flex w-fit rounded-full border px-2.5 py-1 text-xs font-semibold ${dueToneClasses[severity]}`}
    //         >
    //           {getDueDateLabel(row)}
    //         </span>
    //       </div>
    //     );
    //   },
    // },

    {
      name: "Date / Due Date",
      selector: (r) => r.date,
      sortable: true,
      width: "170px",
      cell: (row) => {
        const severity = getDueDateSeverity(row.dueInDays);

        return (
          <div className="flex flex-col gap-1 py-1">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {row.date}
            </span>

            <span className="text-xs text-slate-500 dark:text-slate-400">
              Due: {row.dueDate}
            </span>

            <span
              className={`inline-flex w-fit rounded-full border px-2.5 py-1 text-xs font-semibold ${dueToneClasses[severity]}`}
            >
              {getDueDateLabel(row)}
            </span>
          </div>
        );
      },
    },
    {
      name: "Product / Item",
      grow: 1,
      minWidth: "220px",
      cell: (row) => {
        const items = row.items || [];
        if (!items.length) return <span className="text-slate-400">�</span>;

        return (
          <div className="flex flex-col gap-1 py-1 text-left">
            {items.map((item, idx) => {
              const productName = item?.productName || "N/A";
              const qty = item?.quantity ?? "�";
              const uom = item?.uom || "";

              return (
                <div key={idx} className="text-left">
                  <span
                    className="font-medium text-slate-800 dark:text-slate-100"
                    title={productName}
                  >
                    {productName}
                  </span>
                  <span className="ml-1 text-xs text-slate-500 dark:text-slate-400">
                    Qty:{" "}
                    <strong className="font-semibold text-slate-700 dark:text-slate-200">
                      {qty} {uom}
                    </strong>
                  </span>
                </div>
              );
            })}
          </div>
        );
      },
    },
    {
      name: "Balance",
      cell: (r) => (
        <span className="font-medium">{formatInvoiceBalanceDisplay(r)}</span>
      ),
    },
    {
      id: "attribution",
      name: "Attribution",
      sortable: false,
      grow: 1,
      minWidth: "150px",
      cell: (r) => (
        <ScmAttributionCell
          createdBy={r.creator || r.createdBy}
          updatedBy={r.updater || r.updatedBy}
          submittedBy={r.submitter || r.verifiedByUser || r.verifiedBy}
          approvedBy={r.approver || r.approvedBy}
        />
      ),
    },
    {
      name: "Actions",
      minWidth: "150px",
      ignoreRowClick: true,
      cell: (r) => (
        <div className="flex flex-wrap items-center gap-2 py-2">
          <button
            type="button"
            onClick={() =>
              prefetchNavigate(`/supplier-invoice-details/${r.id}`, {
                source: "action-button",
              })
            }
            className="rounded-md bg-blue-100 p-2 font-semibold text-blue-600 shadow-sm transition-all hover:bg-blue-600 hover:text-white"
            title="View"
          >
            <Icon icon="heroicons:eye" width={16} />
          </button>

          {((r.status === "draft" && canUpdate) ||
            (r.status === "verified" && canUpdateVerified)) && (
            <button
              type="button"
              onClick={() => navigate(`/supplier-invoice-update/${r.id}`)}
              className="rounded-md bg-orange-100 p-2 font-semibold text-orange-600 shadow-sm transition-all hover:bg-orange-600 hover:text-white"
              title="Edit"
            >
              <Icon icon="heroicons:pencil-square" className="text-lg" />
            </button>
          )}

          {r.status === "draft" && canDelete && (
            <button
              type="button"
              disabled={deletingId === r.id}
              onClick={() => handleDelete(r)}
              className="rounded-md bg-red-100 p-2 font-semibold text-red-600 shadow-sm transition-all hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              title="Delete"
            >
              <Icon icon="heroicons:trash" className="text-lg" />
            </button>
          )}
        </div>
      ),
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Supplier-invoice access required"
        message="This account does not have supplier-invoice read permission, so the invoice-verification workspace is hidden."
      />
    );
  }

  return (
    <div className="w-full min-w-0">
      <ScmPageHeader
        title="Supplier Invoices"
        subtitle="Track and verify vendor invoices"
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
            label="Create Invoice"
            variant="info"
            onClick={() => navigate("/supplier-invoice-create")}
          />
        )}
      </ScmPageHeader>

      <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div
          className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          title="Invoices currently visible on the paged server result after local search is applied."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Visible invoices
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {filtered.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {totalRows} total rows across the server result.
          </p>
        </div>
        <div
          className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          title="Outstanding payable balance from the invoices visible on this page."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Open balance
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {visibleBalanceAmount.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Current page payable exposure.
          </p>
        </div>
        <div
          className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          title="Invoices that need attention within the next 7 days."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Due soon
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {dueSoonCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Balance-carrying invoices due inside the next week.
          </p>
        </div>
        <div
          className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          title="Invoices already past their due date."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Overdue
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {overdueCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Use this to prioritize match and payment follow-up.
          </p>
        </div>
        <div
          className="rounded-3xl border border-emerald-200 bg-emerald-50/70 px-4 py-4 shadow-sm dark:border-emerald-500/20 dark:bg-emerald-500/10"
          title="Current local-search and server filter footprint."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-emerald-700 dark:text-emerald-300">
            Match clean
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {matchedCount}
          </p>
          <p className="mt-1 text-xs text-emerald-700/80 dark:text-emerald-200/80">
            {activeFilterCount} active filters on this working view.
          </p>
        </div>
      </section>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="supplier_invoice_summary_report"
          rows={resolvePrintRows(printView, filtered)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : filtered,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
      ) : (
        <>
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
              {error}
            </div>
          )}

          <ScmFilterBar
            title={
              <span className="grid grid-cols-5 gap-4">
                Invoice Filters
                <InfoTooltip content="Search, status, and invoice-date filters stay aligned with the server-paged invoice queue." />
              </span>
            }
            onReset={() => {
              setSearch("");
              setStatusFilter("");
              setVendorId("");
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
              <label
                htmlFor="supplierInvoiceSearch"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Search
              </label>
              <input
                id="supplierInvoiceSearch"
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
                placeholder="Search by code or vendor..."
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="supplierInvoiceVendor"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Sector
              </label>
              <SearchableSelect
                value={sectorId}
                onChange={(e) => {
                  setPage(1);
                  setSectorId(e.target.value || "");
                }}
                options={sectorOptions}
                placeholder={allSectorsPlaceholderLabel(user)}
                isClearable
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <label htmlFor="status" className="mb-0">
                  Status
                </label>
                <InfoTooltip
                  content={
                    <>
                      <div className="mb-2 font-semibold">Status Guide</div>

                      <div className="max-h-72 overflow-y-auto">
                        <ul className="space-y-1 text-xs leading-5">
                          <li>
                            <strong>Draft</strong> � Document is created but not
                            yet submitted for processing.
                          </li>

                          <li>
                            <strong>Pending Verification</strong> � Awaiting
                            initial validation of data, documents, or entry
                            accuracy.
                          </li>

                          <li>
                            <strong>Verified</strong> � Information has been
                            checked and confirmed as valid.
                          </li>

                          <li>
                            <strong>3-Way Match Pending</strong> � Waiting for
                            matching between PO, GRN, and Invoice.
                          </li>

                          <li>
                            <strong>Matched</strong> � PO, GRN, and Invoice have
                            been successfully matched.
                          </li>

                          <li>
                            <strong>Mismatch</strong> � Discrepancy found
                            between PO, GRN, and Invoice data.
                          </li>

                          <li>
                            <strong>Pending Approval</strong> � Awaiting
                            approval from authorized personnel.
                          </li>

                          <li>
                            <strong>Approved</strong> � Approved for payment
                            processing.
                          </li>

                          <li>
                            <strong>Scheduled For Payment</strong> � Payment has
                            been scheduled but not yet executed.
                          </li>

                          <li>
                            <strong>Partially Paid</strong> � Payment has been
                            partially completed.
                          </li>

                          <li>
                            <strong>Fully Paid</strong> � Full payment has been
                            completed.
                          </li>

                          <li>
                            <strong>Cancelled</strong> � Process has been
                            cancelled and will not proceed further.
                          </li>
                        </ul>
                      </div>
                    </>
                  }
                />
              </div>
              <SearchableSelect
                inputId="supplierInvoiceStatus"
                value={statusFilter}
                onChange={(event) => {
                  setPage(1);
                  setStatusFilter(event.target.value);
                }}
                options={statusOptions}
                placeholder="Any status"
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="supplierInvoiceVendor"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Vendor
              </label>
              <SearchableSelect
                inputId="supplierInvoiceVendor"
                value={vendorId}
                onChange={(event) => {
                  setPage(1);
                  setVendorId(event.target.value);
                }}
                options={[
                  { value: "", label: "All vendors" },
                  ...vendorOptions,
                ]}
                placeholder="All vendors"
                isClearable={true}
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
              startDateLabel="Invoice Date From"
              endDateLabel="Invoice Date To"
              startDateId="supplier-invoice-start-date"
              endDateId="supplier-invoice-end-date"
            />
          </ScmFilterBar>
          {selectedForStatus && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              service={supplierInvoiceService}
              actionMap={ACTION_MAP}
              statusOptions={STATUS_OPTIONS}
              rules={TRANSITION_RULES}
              steps={steps}
              onSuccess={handleReload}
              title="Update Supplier Invoice Status"
              workflowKind="supplier-invoice"
            />
          )}
          {canUpdate && selectedRows.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {selectedRows.length} selected
              </span>
              <button
                type="button"
                disabled={!verifiableRows.length || !!bulkAction}
                onClick={() => handleBulkAction("verify")}
                className="rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {bulkAction === "verify"
                  ? "Verifying…"
                  : `Verify (${verifiableRows.length})`}
              </button>
              <button
                type="button"
                disabled={!approvableRows.length || !!bulkAction}
                onClick={() => handleBulkAction("approve")}
                className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {bulkAction === "approve"
                  ? "Approving…"
                  : `Approve (${approvableRows.length})`}
              </button>
              <button
                type="button"
                disabled={!!bulkAction}
                onClick={() => setSelectedIds([])}
                className="text-xs font-semibold text-slate-600 underline dark:text-slate-300"
              >
                Clear
              </button>
            </div>
          )}

          {bulkResult && (
            <div className="mb-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  {bulkResult.action === "verify"
                    ? "Bulk verify"
                    : "Bulk approve"}
                  : {bulkResult.succeeded.length} succeeded,{" "}
                  {bulkResult.failed.length} failed
                </p>
                <button
                  type="button"
                  onClick={() => setBulkResult(null)}
                  className="text-xs text-slate-500 underline"
                >
                  Dismiss
                </button>
              </div>
              {bulkResult.failed.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-red-600 dark:text-red-300">
                  {bulkResult.failed.map((f) => (
                    <li key={f.id}>
                      <strong>{f.invoiceNo || `#${f.id}`}</strong> — {f.message}
                    </li>
                  ))}
                </ul>
              )}
              {bulkResult.action === "approve" && (
                <div className="mt-2 space-y-2 text-xs">
                  {bulkResult.succeeded.map((s) => {
                    const sync = s.sales_sync;
                    const posted =
                      sync?.ok === true &&
                      !sync.skipped &&
                      !!sync.transaction_id;
                    const skipped = sync?.ok === true && sync.skipped;
                    return (
                      <div
                        key={s.id}
                        className={
                          posted
                            ? "text-emerald-600"
                            : skipped
                              ? "text-amber-600"
                              : "text-red-600"
                        }
                      >
                        <strong>{s.invoiceNo || `#${s.id}`}</strong> — SCM
                        approved;{" "}
                        {posted
                          ? "Ledger posted"
                          : skipped
                            ? "Ledger skipped"
                            : "Ledger not confirmed"}
                        : {sync?.status ? `HTTP ${sync.status} — ` : ""}
                        {sync?.message ||
                          s.sync_error ||
                          "Sales ledger response missing."}
                        {sync?.transaction_id
                          ? ` (Transaction #${sync.transaction_id})`
                          : ""}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <ScmDataTable
            tableKey="supplier-invoices-index-v2"
            title="Supplier Invoice List"
            description="The current page reflects the live invoice-verification queue with balance visibility, due-window context, and compact actions."
            columns={columns}
            data={filtered}
            loading={loading}
            onSync={() => loadRecords({ showLoading: false })}
            syncing={tableSyncing}
            syncLabel="Refresh supplier invoice list"
            onRowClicked={(r) => {
              window.open(
                `/supplier-invoice-details/${r.id}`,
                "_blank",
                "noopener,noreferrer",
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
            expandableRowsComponent={SupplierInvoiceExpandedRow}
            onRowExpandToggled={(expanded, row) => {
              if (expanded) {
                loadSupplierInvoiceDetails(row.id);
              }
            }}
          />
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="supplier_invoice_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
