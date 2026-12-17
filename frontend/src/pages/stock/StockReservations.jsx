import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmDateRangeFields,
  ScmFilterBar,
  ScmPageHeader,
  ScmSearchableSelect,
  ScmSectionSyncButton,
  SCM_DEFAULT_PAGE_SIZE,
  ScmStatusBadge,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import StockReservationService from "@/services/StockReservationService";
import StockService from "@/services/StockService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import { useNavigate } from "react-router-dom";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import Modal from "@/components/ui/Modal";
import { formatUomLabel } from "@/utils/uomUtils";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import {
  filterSectorOptionsByAccess,
  isSectorAccessBypass,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

import { todayDate } from "@/utils/dateOnly";

const DOCUMENT_TYPE_OPTIONS = [
  { value: "SalesOrder", label: "Sales Order" },
  { value: "WorkOrder", label: "Work Order" },
  { value: "MaterialIssue", label: "Material Issue" },
  { value: "Transfer", label: "Transfer" },
];

const STATUS_FILTER_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "partially_issued", label: "Partially Issued" },
  { value: "fulfilled", label: "Fulfilled" },
  { value: "cancelled", label: "Cancelled" },
];

const FILTER_LABEL_CLASSNAME =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";
const FILTER_CONTROL_CLASSNAME =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

const DOCUMENT_TYPE_STYLES = {
  SalesOrder: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
  WorkOrder:
    "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
  MaterialIssue:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  Transfer:
    "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
};

function today() {
  return todayDate();
}

function formatCount(value) {
  return Number(value || 0).toLocaleString();
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

function formatTypeLabel(value) {
  return String(value || "unknown")
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function buildReservationIdentifier(record = {}) {
  return record?.documentNo || `STR-${record?.id || "RES"}`;
}

function getDocumentTypeClassName(value) {
  return (
    DOCUMENT_TYPE_STYLES[value] ||
    "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
  );
}

function formatWindowLabel(daysAway) {
  if (daysAway === null || daysAway === undefined) {
    return "No date window";
  }

  if (daysAway < 0) {
    return `${Math.abs(daysAway)} day overdue`;
  }

  if (daysAway === 0) {
    return "Due today";
  }

  return `${daysAway.toLocaleString()} day${daysAway === 1 ? "" : "s"}`;
}

function mapSectorToOption(sector) {
  const sectorId = String(sector?.value ?? sector?.id ?? "");
  const sectorName =
    sector?.label ?? sector?.name ?? sector?.sectorName ?? `Sector #${sectorId}`;
  const typeLower = String(sector?.storeType || "").toLowerCase();
  const nameLower = sectorName.toLowerCase();
  const isMainStore =
    typeLower === "main store" ||
    typeLower === "main_store" ||
    Boolean(sector?.isMainInventory) ||
    nameLower.includes("central office") ||
    nameLower.includes("central store");

  return {
    value: sectorId,
    label: sectorName,
    isMainStore,
  };
}

export default function StockReservations() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const { fetchData, sectorData } = useGlobalData();
  const reservationServiceRef = useRef(null);
  const stockServiceRef = useRef(null);
  const createRailRef = useRef(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.stockReservation.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.stockReservation.create],
    user?.permissions || [],
  );

   const canRelease = authorizationService.canRender(
    [permissions.stockReservation.release],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.stockReservation.print],
    user?.permissions || [],
  );

const canViewPrice = authorizationService.canRender(
    [permissions.stockReservation.price],
    user?.permissions || [],
  );

  const [openCreateModal, setOpenCreateModal] = useState(false);
  const handleCloseModal = () => {
    setOpenCreateModal(false);
    setForm((prev) => ({
      ...prev,
      reservedQty: "",
      documentId: "",
      documentNo: "",
      expiryDate: "",
      remarks: "",
    }));
  };
  const [loading, setLoading] = useState(true);
  const [reservationsSyncing, setReservationsSyncing] = useState(false);
  const [contextSyncing, setContextSyncing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [reservations, setReservations] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [documentTypeFilter, setDocumentTypeFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const printView = useScmSummaryPrint("stock_reservations_summary_report", {
    canPrint,
    buildListParams: () => ({
      status: statusFilter || undefined,
      sectorId: sectorFilter || undefined,
      documentType: documentTypeFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      search: search || undefined,
    }),
    fetchListPage: ({ page, limit, ...filters }) =>
      reservationServiceRef.current.getAll({
        ...filters,
        page,
        per_page: limit,
      }),
  });
  const [form, setForm] = useState({
    stockSectorId: "",
    stockId: "",
    reservedQty: "",
    documentType: "MaterialIssue",
    documentId: "",
    documentNo: "",
    requiredDate: today(),
    expiryDate: "",
    remarks: "",
  });

  if (!reservationServiceRef.current) {
    reservationServiceRef.current = new StockReservationService();
  }

  if (!stockServiceRef.current) {
    stockServiceRef.current = new StockService();
  }

  useEffect(() => {
    fetchData("sectors");
  }, [fetchData]);

  const loadReservationsSection = async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }

    try {
      const reservationResponse = await reservationServiceRef.current.getAll({
        page,
        per_page: perPage,
        status: statusFilter || undefined,
        sectorId: sectorFilter || undefined,
        documentType: documentTypeFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        search: search || undefined,
      });

      setReservations(reservationResponse.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: reservationResponse.meta, summary: reservationResponse.summary, items: reservationResponse.items ?? reservationResponse.data ?? [] }));
    } catch (error) {
      toast.error(
        reservationServiceRef.current.getErrorMessage(
          error,
          "Failed to load stock reservations.",
        ),
      );
      setReservations([]);
      setTotalRows(0);
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  const loadStockContextSection = async (sectorId = form.stockSectorId) => {
    if (!sectorId) {
      setStocks([]);
      return;
    }

    try {
      const stockResponse = await stockServiceRef.current.getAll({
        per_page: 250,
        availableOnly: true,
        stockPool: "available",
        sectorId,
      });

      setStocks(stockResponse.items || []);
    } catch (error) {
      toast.error(
        stockServiceRef.current.getErrorMessage(
          error,
          "Failed to load reservation stock context.",
        ),
      );
      setStocks([]);
    }
  };

  const loadData = async ({ showLoading = true } = {}) => {
    try {
      await Promise.all([
        loadReservationsSection({ showLoading }),
        loadStockContextSection(),
      ]);
    } catch {
      return undefined;
    }
  };

  const syncReservationSections = async () => {
    setReservationsSyncing(true);
    try {
      await loadReservationsSection();
    } finally {
      setReservationsSyncing(false);
    }
  };

  const syncReservationContextSection = async () => {
    setContextSyncing(true);
    try {
      await loadStockContextSection();
    } finally {
      setContextSyncing(false);
    }
  };

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    loadReservationsSection();
  }, [
    canRead,
    page,
    perPage,
    sectorFilter,
    statusFilter,
    documentTypeFilter,
    search,
    startDate,
    endDate,
  ]);

  useEffect(() => {
    if (!canRead) {
      return;
    }

    loadStockContextSection();
  }, [canRead, form.stockSectorId]);

  const stockSectorOptions = useMemo(() => {
    // Prefer GlobalData getSectorFilterList (Stage A). Do not build from unscoped snapshot.
    return filterSectorOptionsByAccess(
      (sectorData || [])
        .filter((sector) => sector && (sector.id || sector.value))
        .map(mapSectorToOption),
      user,
    );
  }, [sectorData, user]);

  const defaultStockSectorId = useMemo(() => {
    const mainStoreOption = stockSectorOptions.find(
      (option) => option.isMainStore,
    );
    return mainStoreOption?.value || stockSectorOptions[0]?.value || "";
  }, [stockSectorOptions]);

  useEffect(() => {
    if (!defaultStockSectorId || form.stockSectorId) {
      return;
    }

    setForm((current) => ({
      ...current,
      stockSectorId: String(defaultStockSectorId),
    }));
  }, [form.stockSectorId, defaultStockSectorId]);

   const stockOptions = useMemo(() => {
    return stocks
      .filter((stock) => stock.id && stock.availableQty > 0)
      .map((stock) => {
        const uom = formatUomLabel(stock, "");
        const batch = stock.batchNo ? ` · batch ${stock.batchNo}` : "";
        const price =
          canViewPrice && stock.unitCost != null
            ? ` · ${Number(stock.unitCost).toFixed(2)}`
            : "";
        return {
          value: String(stock.id),
          label: `${stock.sku} · ${stock.productName}${batch} · ${stock.sectorName} · available ${formatQty(stock.availableQty)}${uom ? ` ${uom}` : ""}${price}`,
        };
      });
  }, [stocks, canViewPrice]);

  useEffect(() => {
    if (!stockOptions.length) {
      if (form.stockId) {
        setForm((current) => ({ ...current, stockId: "" }));
      }
      return;
    }

    const hasSelectedStock = stockOptions.some(
      (option) => String(option.value) === form.stockId,
    );

    if (hasSelectedStock) {
      return;
    }

    setForm((current) => ({
      ...current,
      stockId: String(stockOptions[0].value),
    }));
  }, [stockOptions, form.stockId]);

  const selectedStock = useMemo(() => {
    return stocks.find((stock) => String(stock.id) === form.stockId) || null;
  }, [stocks, form.stockId]);

  const sectorOptions = useMemo(() => {
    // Same Stage A catalog as create-form stock sector; do not expand via reservation rows.
    return stockSectorOptions;
  }, [stockSectorOptions]);

  const sectorPlaceholder = isSectorAccessBypass(user)
    ? "All sectors"
    : "All my sectors";

  const filtered = useMemo(() => {
    return reservations;
  }, [reservations]);

  const documentTypeOptions = useMemo(() => {
    const optionMap = new Map(
      DOCUMENT_TYPE_OPTIONS.map((option) => [option.value, option]),
    );

    reservations.forEach((entry) => {
      const value = entry.documentType;

      if (!value || optionMap.has(value)) {
        return;
      }

      optionMap.set(value, {
        value,
        label: entry.documentTypeLabel || formatTypeLabel(value),
      });
    });

    return [...optionMap.values()];
  }, [reservations]);

  const totalReservedQty = filtered.reduce(
    (sum, entry) => sum + Number(entry.reservedQty || 0),
    0,
  );
  const totalIssuedQty = filtered.reduce(
    (sum, entry) => sum + Number(entry.issuedQty || 0),
    0,
  );
  const totalRemainingQty = filtered.reduce(
    (sum, entry) => sum + Number(entry.remainingQty || 0),
    0,
  );
  const activeCount = filtered.filter((entry) => entry.isActive).length;
  const watchCount = filtered.filter(
    (entry) => entry.isExpired || entry.isDueSoon || entry.isOverdue,
  ).length;
  const releasableCount = filtered.filter((entry) => entry.canRelease).length;

  const documentMix = useMemo(() => {
    const byType = filtered.reduce((accumulator, entry) => {
      const key = entry.documentType || "unknown";

      if (!accumulator[key]) {
        accumulator[key] = {
          documentType: key,
          documentTypeLabel: entry.documentTypeLabel || formatTypeLabel(key),
          rowCount: 0,
          reservedQty: 0,
          remainingQty: 0,
        };
      }

      accumulator[key].rowCount += 1;
      accumulator[key].reservedQty += Number(entry.reservedQty || 0);
      accumulator[key].remainingQty += Number(entry.remainingQty || 0);

      return accumulator;
    }, {});

    return Object.values(byType)
      .sort(
        (left, right) =>
          right.remainingQty - left.remainingQty ||
          right.rowCount - left.rowCount,
      )
      .slice(0, 4);
  }, [filtered]);

  const sectorPressure = useMemo(() => {
    const bySector = filtered.reduce((accumulator, entry) => {
      const key = entry.sectorId || entry.sectorName;

      if (!accumulator[key]) {
        accumulator[key] = {
          sectorName: entry.sectorName,
          rowCount: 0,
          reservedQty: 0,
          remainingQty: 0,
        };
      }

      accumulator[key].rowCount += 1;
      accumulator[key].reservedQty += Number(entry.reservedQty || 0);
      accumulator[key].remainingQty += Number(entry.remainingQty || 0);

      return accumulator;
    }, {});

    return Object.values(bySector)
      .sort(
        (left, right) =>
          right.remainingQty - left.remainingQty ||
          right.rowCount - left.rowCount,
      )
      .slice(0, 4);
  }, [filtered]);

  const leadingReservation = useMemo(() => {
    return (
      [...filtered].sort(
        (left, right) =>
          Number(right.remainingQty || 0) - Number(left.remainingQty || 0) ||
          String(left.requiredDate || "9999-12-31").localeCompare(
            String(right.requiredDate || "9999-12-31"),
          ),
      )[0] || null
    );
  }, [filtered]);

  const nextRequiredReservation = useMemo(() => {
    return (
      [...filtered]
        .filter((entry) => Boolean(entry.requiredDate))
        .sort((left, right) =>
          String(left.requiredDate).localeCompare(String(right.requiredDate)),
        )[0] || null
    );
  }, [filtered]);

  const topDocumentLane = documentMix[0] || null;
  const leadingSector = sectorPressure[0] || null;

  const ACTION_MAP = {
    release: "release",
  };

  const STATUS_OPTIONS = [
    { value: "release", label: "Release Hold" },
  ];

  const TRANSITION_RULES = {
    active: ["release"],
    cancelled: [],
  };

  const steps = [
    { key: "active", label: "Active" },
    { key: "cancelled", label: "Released" },
  ];

  const handleReload = () => {
    syncReservationSections();
  };

  const [selectedForStatus, setSelectedForStatus] = useState(null);
  const columns = [
    {
      name: "Status",
      cell: (r) => (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setSelectedForStatus({ action: "status", data: r });
          }}
          className="cursor-pointer hover:opacity-80"
        >
          <ScmStatusBadge status={r.status} />
        </div>
      ),
    },
    {
      name: "Reservation",
      selector: (row) => buildReservationIdentifier(row),
      sortable: true,
      grow: 1.35,
      cell: (row) =>
        printView.renderIdentifierButton({
          ...row,
          code: buildReservationIdentifier(row),
          id: row.id || buildReservationIdentifier(row),
        }),
    },
    {
      name: "Product",
      selector: (row) => row.productName,
      sortable: true,
      grow: 1.9,
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
            {row.productName}
          </p>
          <p className="mt-0.5 truncate text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
            {row.sku}
          </p>
        </div>
      ),
    },
    {
      name: "Sector",
      selector: (row) => row.sectorName,
      sortable: true,
      width: "120px",
    },
    {
      name: "Type",
      selector: (row) => row.documentTypeLabel,
      sortable: true,
      width: "135px",
      cell: (row) => (
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${getDocumentTypeClassName(row.documentType)}`}
        >
          {row.documentTypeLabel || formatTypeLabel(row.documentType)}
        </span>
      ),
    },
    {
      name: "Reserved",
      selector: (row) => row.reservedQty,
      sortable: true,
      width: "95px",
      right: true,
      cell: (row) => (
        <span className="font-medium text-slate-800 dark:text-slate-100">
          {formatQty(row.reservedQty)}
        </span>
      ),
    },
    {
      name: "Issued",
      selector: (row) => row.issuedQty,
      sortable: true,
      width: "90px",
      right: true,
      cell: (row) => <span>{formatQty(row.issuedQty)}</span>,
    },
    {
      name: "Remaining",
      selector: (row) => row.remainingQty,
      sortable: true,
      width: "105px",
      right: true,
      cell: (row) => (
        <span
          className={
            Number(row.remainingQty || 0) > 0
              ? "font-medium text-amber-700 dark:text-amber-300"
              : "font-medium text-slate-700 dark:text-slate-200"
          }
        >
          {formatQty(row.remainingQty)}
        </span>
      ),
    },
    ...(canViewPrice
      ? [
          {
            name: "Unit Price",
            selector: (row) => Number(row.unitCost ?? row.stock?.unitCost ?? 0),
            sortable: true,
            width: "125px",
            right: true,
            cell: (row) => {
              const unitCost = Number(row.unitCost ?? row.stock?.unitCost ?? 0);
              const remaining = Number(row.remainingQty || 0);
              return (
                <div className="text-right">
                  <p className="font-medium text-slate-800 dark:text-slate-100">
                    {unitCost.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Value{" "}
                    {(unitCost * remaining).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                </div>
              );
            },
          },
        ]
      : []),
    {
      name: "Overhead Cost",
      selector: (row) => Number(row.additionalOverheadCost || 0),
      sortable: true,
      width: "125px",
      right: true,
      cell: (row) => (
        <span className="font-medium text-slate-800 dark:text-slate-100">
          {Number(row.additionalOverheadCost || 0).toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </span>
      ),
    },
    {
      name: "Required",
      selector: (row) => row.requiredDate || "-",
      sortable: true,
      width: "115px",
      cell: (row) => (
        <div>
          <p className="text-sm text-slate-800 dark:text-slate-100">
            {row.requiredDate || "-"}
          </p>
          <p className="text-[11px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
            {formatWindowLabel(row.requiredDaysAway)}
          </p>
        </div>
      ),
    },
    {
      name: "Actions",
      width: "170px",
      cell: (row) => (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              prefetchNavigate(`/stock-reservation-details/${row.id}`, {
                source: "action-button",
              });
            }}
            className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-400 hover:text-emerald-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-emerald-500 dark:hover:text-emerald-300"
          >
            Open
          </button>
          {row.canRelease && (
            <button
              type="button"
              disabled={!canRelease || actionLoading}
              onClick={(event) => {
                event.stopPropagation();
                handleReleaseReservation(row);
              }}
              className="rounded-full border border-emerald-300 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-600 dark:text-emerald-300 dark:hover:bg-emerald-900/20"
            >
              Release
            </button>
          )}
        </div>
      ),
    },
  ];

 const handleReleaseReservation = async (row) => {
  if (!canRelease) {
    toast.error(
      "You do not have permission to release stock reservations.",
    );
    return;
  }

  const identifier = buildReservationIdentifier(row);

  const input = window.prompt(
    `Additional overhead cost per KG for ${identifier}:`,
    "0",
  );

  if (input === null) {
    return;
  }

  const additionalOverheadCost = Number(input || 0);

  if (
    !Number.isFinite(additionalOverheadCost) ||
    additionalOverheadCost < 0
  ) {
    toast.error(
      "Additional overhead cost must be a valid positive number.",
    );
    return;
  }

  if (
    !window.confirm(
      `Release reservation ${identifier}?\n\nAdditional overhead: ${additionalOverheadCost} per KG`,
    )
  ) {
    return;
  }

  setActionLoading(true);

  try {
    await reservationServiceRef.current.release(row.id, {
      additionalOverheadCost,
    });

    toast.success(
      `Reservation ${identifier} released successfully.`,
    );

    await loadData({
      showLoading: false,
    });
  } catch (error) {
    toast.error(
      reservationServiceRef.current.getErrorMessage(
        error,
        "Failed to release reservation.",
      ),
    );
  } finally {
    setActionLoading(false);
  }
};

  const handleCreateReservation = async () => {
    if (!canCreate) {
      toast.error("You do not have permission to create stock reservations.");
      return;
    }

    setActionLoading(true);
    try {
      await reservationServiceRef.current.create(form.stockId, form);
      toast.success("Stock reservation created successfully.");
      setForm((current) => ({
        ...current,
        reservedQty: "",
        documentId: "",
        documentNo: "",
        expiryDate: "",
        remarks: "",
      }));
      await loadData({ showLoading: false });
    } catch (error) {
      toast.error(
        reservationServiceRef.current.getErrorMessage(
          error,
          "Failed to create stock reservation.",
        ),
      );
    } finally {
      setActionLoading(false);
    }
  };

  const scrollToCreateRail = () => {
    createRailRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Stock reservations access required"
        message="This account does not have stock read permission, so stock reservations are hidden."
      />
    );
  }

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader
        title="Stock Reservations"
        subtitle="Allocate usable stock against downstream demand"
      >
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="Create "
            onClick={() => setOpenCreateModal(true)}
            disabled={actionLoading} 
            variant="info"
          />
        )}
        <ScmActionButton
          icon={
            printView.showPrintView
              ? "heroicons:table-cells"
              : "heroicons:printer"
          }
          label={printView.showPrintView ? "Back to Table" : "Print Report"}
          variant="primary"
          onClick={printView.toggleSummaryView}
          disabled={!canPrint}
        />
        <ScmActionButton
          icon="heroicons:arrow-path"
          label="Refresh"
          variant="secondary"
          onClick={() => loadData({ showLoading: false })}
          disabled={
            loading || actionLoading || reservationsSyncing || contextSyncing
          }
        />
      </ScmPageHeader>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="stock_reservations_summary_report"
          rows={resolvePrintRows(printView, filtered)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          visibleColumnLabels={printView.visibleColumnLabels}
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
          <section className="rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <div className="inline-flex rounded-full bg-cyan-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300">
                  Reservation index
                </div>

                <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                  Stock pressure by reservation lane
                </h2>

                <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Compact reservation visibility for live demand holds,
                  near-term due dates, and the sectors carrying the most
                  remaining stock commitments.
                </p>
              </div>

              <div className="flex items-start gap-3 lg:justify-end">
                <div className="flex flex-wrap gap-2 lg:max-w-[360px] lg:justify-end">
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {formatCount(totalRows)} server rows
                  </span>

                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {formatCount(documentTypeOptions.length)} document lanes
                  </span>
                </div>

                <ScmSectionSyncButton
                  onClick={syncReservationSections}
                  syncing={loading || reservationsSyncing}
                  disabled={loading || reservationsSyncing || actionLoading}
                  label="Sync reservation index"
                />
              </div>
            </div>

            {/* Cards */}
            <div className="mt-4 grid md:grid-cols-4 lg:grid-cols-7 gap-4">

              {/* Loaded rows */}
              <div className="group relative rounded-[20px] border border-slate-200/80 bg-slate-50/90 p-3.5 dark:border-slate-700/70 dark:bg-slate-950/40">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Loaded rows
                </p>

                <div className="mt-1.5 text-2xl font-black text-slate-900 dark:text-white">
                  {formatCount(filtered.length)}
                </div>

                <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-64 -translate-x-1/2 rounded-xl bg-slate-900 px-3 py-2 text-xs leading-5 text-white shadow-xl group-hover:block dark:bg-slate-800">
                  The current server page after backend reservation filters.
                </div>
              </div>

              {/* Reserved qty */}
              <div className="group relative rounded-[20px] border border-cyan-200/80 bg-cyan-50/90 p-3.5 dark:border-cyan-900/40 dark:bg-cyan-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">
                  Reserved qty
                </p>

                <div className="mt-1.5 text-2xl font-black text-cyan-950 dark:text-cyan-100">
                  {formatQty(totalReservedQty)}
                </div>

                <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-64 -translate-x-1/2 rounded-xl bg-slate-900 px-3 py-2 text-xs leading-5 text-white shadow-xl group-hover:block dark:bg-slate-800">
                  Gross quantity held across the visible reservations.
                </div>
              </div>

              {/* Remaining hold */}
              <div className="group relative rounded-[20px] border border-amber-200/80 bg-amber-50/90 p-3.5 dark:border-amber-900/40 dark:bg-amber-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
                  Remaining hold
                </p>

                <div className="mt-1.5 text-2xl font-black text-amber-950 dark:text-amber-100">
                  {formatQty(totalRemainingQty)}
                </div>

                <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-64 -translate-x-1/2 rounded-xl bg-slate-900 px-3 py-2 text-xs leading-5 text-white shadow-xl group-hover:block dark:bg-slate-800">
                  Open quantity still protecting downstream demand.
                </div>
              </div>

              {/* Active lanes */}
              <div className="group relative rounded-[20px] border border-emerald-200/80 bg-emerald-50/90 p-3.5 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
                  Active lanes
                </p>

                <div className="mt-1.5 text-2xl font-black text-emerald-950 dark:text-emerald-100">
                  {formatCount(activeCount)}
                </div>

                <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-64 -translate-x-1/2 rounded-xl bg-slate-900 px-3 py-2 text-xs leading-5 text-white shadow-xl group-hover:block dark:bg-slate-800">
                  Reservations still protecting stock and eligible for release review.
                </div>
              </div>

              {/* Watch list */}
              <div className="group relative rounded-[20px] border border-rose-200/80 bg-rose-50/90 p-3.5 dark:border-rose-900/40 dark:bg-rose-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-rose-700 dark:text-rose-300">
                  Watch list
                </p>

                <div className="mt-1.5 text-2xl font-black text-rose-950 dark:text-rose-100">
                  {formatCount(watchCount)}
                </div>

                <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-64 -translate-x-1/2 rounded-xl bg-slate-900 px-3 py-2 text-xs leading-5 text-white shadow-xl group-hover:block dark:bg-slate-800">
                  Rows due soon, overdue, or already beyond their reservation window.
                </div>
              </div>

              {/* Lead reservation */}
              <div className="group relative rounded-[20px] border border-slate-200/80 bg-slate-50/90 p-3.5 dark:border-slate-700/70 dark:bg-slate-950/40">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Lead reservation
                </p>

                <div className="mt-1.5 text-lg font-black text-slate-900 dark:text-white">
                  {leadingReservation
                    ? buildReservationIdentifier(leadingReservation)
                    : "No reservation in scope"}
                </div>

                <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-64 -translate-x-1/2 rounded-xl bg-slate-900 px-3 py-2 text-xs leading-5 text-white shadow-xl group-hover:block dark:bg-slate-800">
                  {leadingReservation
                    ? `${leadingReservation.productName} in ${leadingReservation.sectorName}`
                    : "No active reservation rows are available in the current scope."}
                </div>
              </div>

              {/* Next due lane */}
              <div className="group relative rounded-[20px] border border-indigo-200/80 bg-indigo-50/90 p-3.5 dark:border-indigo-900/40 dark:bg-indigo-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-700 dark:text-indigo-300">
                  Next due lane
                </p>

                <div className="mt-1.5 text-lg font-black text-indigo-950 dark:text-indigo-100">
                  {nextRequiredReservation
                    ? nextRequiredReservation.requiredDate
                    : "No required date in scope"}
                </div>

                <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-64 -translate-x-1/2 rounded-xl bg-slate-900 px-3 py-2 text-xs leading-5 text-white shadow-xl group-hover:block dark:bg-slate-800">
                  {nextRequiredReservation
                    ? `${buildReservationIdentifier(nextRequiredReservation)} • ${formatWindowLabel(nextRequiredReservation.requiredDaysAway)}`
                    : "No reservation in the current scope has a required date."}
                </div>
              </div>

            </div>
          </section>


          <ScmFilterBar
            title="Reservation filters"
            description="Use search, sector, document lane, status, and required window to narrow the server-paged reservations."
            onReset={() => {
              setSearch("");
              setStatusFilter("");
              setSectorFilter("");
              setDocumentTypeFilter("");
              setStartDate("");
              setEndDate("");
              setPage(1);
            }}
            onSync={syncReservationSections}
            syncing={loading || reservationsSyncing}
            syncDisabled={loading || reservationsSyncing || actionLoading}
            syncLabel="Sync reservation filters"
          >
            <div className="min-w-0">
              <label
                htmlFor="stockReservationSearch"
                className={FILTER_LABEL_CLASSNAME}
              >
                Search
              </label>
              <input
                id="stockReservationSearch"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search product, document, sector, type, or status..."
                className={FILTER_CONTROL_CLASSNAME}
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="stockReservationStatusFilter"
                className={FILTER_LABEL_CLASSNAME}
              >
                Status
              </label>
              <ScmSearchableSelect
                inputId="stockReservationStatusFilter"
                value={statusFilter}
                onChange={(value) => {
                  setStatusFilter(value);
                  setPage(1);
                }}
                options={STATUS_FILTER_OPTIONS}
                placeholder="All statuses"
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="stockReservationSectorFilter"
                className={FILTER_LABEL_CLASSNAME}
              >
                Sector
              </label>
              <ScmSearchableSelect
                inputId="stockReservationSectorFilter"
                value={sectorFilter}
                onChange={(value) => {
                  setSectorFilter(value);
                  setPage(1);
                }}
                options={sectorOptions}
                placeholder={sectorPlaceholder}
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="stockReservationDocumentTypeFilter"
                className={FILTER_LABEL_CLASSNAME}
              >
                Document type
              </label>
              <ScmSearchableSelect
                inputId="stockReservationDocumentTypeFilter"
                value={documentTypeFilter}
                onChange={(value) => {
                  setDocumentTypeFilter(value);
                  setPage(1);
                }}
                options={documentTypeOptions}
                placeholder="All document types"
              />
            </div>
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
              startLabel="Required from"
              endLabel="Required to"
              startId="stockReservationStartDate"
              endId="stockReservationEndDate"
            />
          </ScmFilterBar>

          <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.55fr)_340px]">
            <div className="min-w-0">
              {selectedForStatus && (
                <ActionUpdateForm
                  selected={selectedForStatus}
                  setSelected={setSelectedForStatus}
                  service={reservationServiceRef.current}
                  actionMap={ACTION_MAP}
                  statusOptions={STATUS_OPTIONS}
                  steps={steps}
                  rules={TRANSITION_RULES}
                  onSuccess={handleReload}
                  title="Update Status"
                />
              )}
              <ScmDataTable
                title="Reservation index"
                description="Server-paged reservation lanes by document, product, sector, held quantity, and required window."
                columns={columns}
                data={filtered}
                loading={loading}
                onSync={syncReservationSections}
                syncing={loading || reservationsSyncing}
                syncDisabled={loading || reservationsSyncing || actionLoading}
                onRowClicked={(row) => {
                  window.open(
                    `/stock-reservation-details/${row.id}`,
                    "_blank",
                    "noopener,noreferrer",
                  );
                }}
                syncLabel="Sync reservation index"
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
            </div>

            <section className="min-w-0 rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <div className="mb-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    Operational context
                  </div>
                  <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">
                    Reservation side rail
                  </h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Track the heaviest lanes, refresh stock context, and create
                    a reservation without leaving the index.
                  </p>
                </div>
                <ScmSectionSyncButton
                  onClick={syncReservationContextSection}
                  syncing={loading || contextSyncing}
                  disabled={loading || contextSyncing || actionLoading}
                  label="Sync reservation context"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-2">
                <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                    Lead sector
                  </p>
                  <div className="mt-1.5 text-base font-black text-slate-900 dark:text-white">
                    {leadingSector
                      ? leadingSector.sectorName
                      : "No sector pressure"}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                    {leadingSector
                      ? `${formatQty(leadingSector.remainingQty)} still held across ${formatCount(leadingSector.rowCount)} lanes.`
                      : "No sector rows are available in the active scope."}
                  </p>
                </div>

                <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
                    Releasable lanes
                  </p>
                  <div className="mt-1.5 text-base font-black text-emerald-950 dark:text-emerald-100">
                    {formatCount(releasableCount)}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-emerald-900/80 dark:text-emerald-100/80">
                    Reservations still carrying remaining quantity and available
                    for release.
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                    Document mix
                  </p>
                  <div className="mt-3 space-y-2.5">
                    {documentMix.length === 0 ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        No document lanes are available for the active scope.
                      </p>
                    ) : (
                      documentMix.map((item) => (
                        <div
                          key={item.documentType}
                          className="rounded-2xl border border-slate-200/70 bg-white/80 p-3 dark:border-slate-700/70 dark:bg-slate-950/35"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-bold text-slate-900 dark:text-white">
                                {item.documentTypeLabel}
                              </p>
                              <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                                {formatCount(item.rowCount)} lanes
                              </p>
                            </div>
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${getDocumentTypeClassName(item.documentType)}`}
                            >
                              {item.documentTypeLabel}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-300">
                            <span>Reserved: {formatQty(item.reservedQty)}</span>
                            <span>
                              Remaining: {formatQty(item.remainingQty)}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* <div ref={createRailRef} className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Create reservation</p>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Reserve available stock against a downstream document without leaving the index.</p>
                    </div>
                    {!canAdjust && <span className="rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">Read only</span>}
                  </div>

                  <div className="mt-3 grid gap-3">
                    <div className="min-w-0">
                      <label htmlFor="reservationStockSector" className={FILTER_LABEL_CLASSNAME}>Stock sector</label>
                      <select
                        id="reservationStockSector"
                        value={form.stockSectorId}
                        onChange={(event) => setForm((current) => ({ ...current, stockSectorId: event.target.value, stockId: "" }))}
                        className={FILTER_CONTROL_CLASSNAME}
                      >
                        <option value="">Select sector</option>
                        {stockSectorOptions.map((option) => (
                          <option key={option.value} value={String(option.value)}>{option.label}</option>
                        ))}
                      </select>
                    </div>

                    <div className="min-w-0">
                      <label htmlFor="reservationStockId" className={FILTER_LABEL_CLASSNAME}>Stock lot</label>
                      <select
                        id="reservationStockId"
                        value={form.stockId}
                        onChange={(event) => setForm((current) => ({ ...current, stockId: event.target.value }))}
                        disabled={!form.stockSectorId}
                        className={FILTER_CONTROL_CLASSNAME}
                      >
                        <option value="">Select stock lot</option>
                        {stockOptions.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="min-w-0">
                        <label htmlFor="reservationQty" className={FILTER_LABEL_CLASSNAME}>Reserved qty</label>
                        <input
                          id="reservationQty"
                          type="number"
                          min="0"
                          step="0.0001"
                          value={form.reservedQty}
                          onChange={(event) => setForm((current) => ({ ...current, reservedQty: event.target.value }))}
                          className={FILTER_CONTROL_CLASSNAME}
                        />
                      </div>
                      <div className="min-w-0">
                        <label htmlFor="reservationDocumentType" className={FILTER_LABEL_CLASSNAME}>Document type</label>
                        <select
                          id="reservationDocumentType"
                          value={form.documentType}
                          onChange={(event) => setForm((current) => ({ ...current, documentType: event.target.value }))}
                          className={FILTER_CONTROL_CLASSNAME}
                        >
                          {DOCUMENT_TYPE_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>{option.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="min-w-0">
                        <label htmlFor="reservationDocumentId" className={FILTER_LABEL_CLASSNAME}>Document id</label>
                        <input
                          id="reservationDocumentId"
                          type="number"
                          min="1"
                          value={form.documentId}
                          onChange={(event) => setForm((current) => ({ ...current, documentId: event.target.value }))}
                          className={FILTER_CONTROL_CLASSNAME}
                        />
                      </div>
                      <div className="min-w-0">
                        <label htmlFor="reservationDocumentNo" className={FILTER_LABEL_CLASSNAME}>Document no</label>
                        <input
                          id="reservationDocumentNo"
                          value={form.documentNo}
                          onChange={(event) => setForm((current) => ({ ...current, documentNo: event.target.value }))}
                          className={FILTER_CONTROL_CLASSNAME}
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="min-w-0">
                        <label htmlFor="reservationRequiredDate" className={FILTER_LABEL_CLASSNAME}>Required date</label>
                        <input
                          id="reservationRequiredDate"
                          type="date"
                          value={form.requiredDate}
                          onChange={(event) => setForm((current) => ({ ...current, requiredDate: event.target.value }))}
                          className={FILTER_CONTROL_CLASSNAME}
                        />
                      </div>
                      <div className="min-w-0">
                        <label htmlFor="reservationExpiryDate" className={FILTER_LABEL_CLASSNAME}>Expiry date</label>
                        <input
                          id="reservationExpiryDate"
                          type="date"
                          value={form.expiryDate}
                          onChange={(event) => setForm((current) => ({ ...current, expiryDate: event.target.value }))}
                          className={FILTER_CONTROL_CLASSNAME}
                        />
                      </div>
                    </div>

                    <div className="min-w-0">
                      <label htmlFor="reservationRemarks" className={FILTER_LABEL_CLASSNAME}>Remarks</label>
                      <textarea
                        id="reservationRemarks"
                        value={form.remarks}
                        onChange={(event) => setForm((current) => ({ ...current, remarks: event.target.value }))}
                        rows={3}
                        className="w-full rounded border border-gray-300 bg-white px-2 py-2 text-xs outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
                      />
                    </div>
                  </div>

                  {selectedStock && (
                    <div className="mt-3 rounded-2xl border border-slate-200/70 bg-white/80 p-3 text-xs text-slate-600 dark:border-slate-700/70 dark:bg-slate-950/35 dark:text-slate-300">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <p className="uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Product</p>
                          <p className="mt-1 font-semibold text-slate-900 dark:text-white">{selectedStock.productName}</p>
                        </div>
                        <div>
                          <p className="uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Sector</p>
                          <p className="mt-1 font-semibold text-slate-900 dark:text-white">{selectedStock.sectorName}</p>
                        </div>
                        <div>
                          <p className="uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Available</p>
                          <p className="mt-1 font-semibold text-slate-900 dark:text-white">{formatQty(selectedStock.availableQty)} {formatUomLabel(selectedStock, "")}</p>
                        </div>
                        <div>
                          <p className="uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Already reserved</p>
                          <p className="mt-1 font-semibold text-slate-900 dark:text-white">{formatQty(selectedStock.reservedQty)}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="mt-3 flex justify-end">
                    <ScmActionButton
                      icon="heroicons:plus"
                      label={actionLoading ? "Processing..." : "Create Reservation"}
                      onClick={handleCreateReservation}
                      disabled={actionLoading || !canAdjust || !form.stockId || !form.reservedQty || !form.documentId || !form.documentNo}
                    />
                  </div>
                </div> */}
              </div>
            </section>
          </div>
        </>
      )}
      <Modal
        activeModal={openCreateModal}
        setActiveModal={setOpenCreateModal}
        onClose={handleCloseModal}
        title="Create Stock Reservation"
        labelClass="hidden"
      >
        <div
          ref={createRailRef}
          className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                Create reservation
              </p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Reserve available stock against a downstream document without
                leaving the index.
              </p>
            </div>
            {!canCreate && (
              <span className="rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                Read only
              </span>
            )}
          </div>

          <div className="mt-3 grid gap-3">
            <div className="min-w-0">
              <label htmlFor="reservationStockSector" className={FILTER_LABEL_CLASSNAME}>
                Stock sector
              </label>
              <ScmSearchableSelect
                inputId="reservationStockSector"
                value={form.stockSectorId}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    stockSectorId: value ? String(value) : "",
                    stockId: "",
                  }))
                }
                options={stockSectorOptions}
                placeholder="Select sector"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="reservationStockId" className={FILTER_LABEL_CLASSNAME}>
                Stock lot
              </label>
              <ScmSearchableSelect
                inputId="reservationStockId"
                value={form.stockId}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    stockId: value ? String(value) : "",
                  }))
                }
                options={stockOptions}
                placeholder="Search stock lot (SKU, product, batch)"
                disabled={!form.stockSectorId}
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="reservationStockId"
                className={FILTER_LABEL_CLASSNAME}
              >
                Stock lot
              </label>
              <select
                id="reservationStockId"
                value={form.stockId}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    stockId: event.target.value,
                  }))
                }
                disabled={!form.stockSectorId}
                className={FILTER_CONTROL_CLASSNAME}
              >
                <option value="">Select stock lot</option>
                {stockOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label
                  htmlFor="reservationQty"
                  className={FILTER_LABEL_CLASSNAME}
                >
                  Reserved qty
                </label>
                <input
                  id="reservationQty"
                  type="number"
                  min="0"
                  step="0.0001"
                  value={form.reservedQty}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      reservedQty: event.target.value,
                    }))
                  }
                  className={FILTER_CONTROL_CLASSNAME}
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="reservationDocumentType"
                  className={FILTER_LABEL_CLASSNAME}
                >
                  Document type
                </label>
                <select
                  id="reservationDocumentType"
                  value={form.documentType}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      documentType: event.target.value,
                    }))
                  }
                  className={FILTER_CONTROL_CLASSNAME}
                >
                  {DOCUMENT_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label
                  htmlFor="reservationDocumentId"
                  className={FILTER_LABEL_CLASSNAME}
                >
                  Document id
                </label>
                <input
                  id="reservationDocumentId"
                  type="number"
                  min="1"
                  value={form.documentId}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      documentId: event.target.value,
                    }))
                  }
                  className={FILTER_CONTROL_CLASSNAME}
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="reservationDocumentNo"
                  className={FILTER_LABEL_CLASSNAME}
                >
                  Document no
                </label>
                <input
                  id="reservationDocumentNo"
                  value={form.documentNo}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      documentNo: event.target.value,
                    }))
                  }
                  className={FILTER_CONTROL_CLASSNAME}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label
                  htmlFor="reservationRequiredDate"
                  className={FILTER_LABEL_CLASSNAME}
                >
                  Required date
                </label>
                <input
                  id="reservationRequiredDate"
                  type="date"
                  value={form.requiredDate}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      requiredDate: event.target.value,
                    }))
                  }
                  className={FILTER_CONTROL_CLASSNAME}
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="reservationExpiryDate"
                  className={FILTER_LABEL_CLASSNAME}
                >
                  Expiry date
                </label>
                <input
                  id="reservationExpiryDate"
                  type="date"
                  value={form.expiryDate}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      expiryDate: event.target.value,
                    }))
                  }
                  className={FILTER_CONTROL_CLASSNAME}
                />
              </div>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="reservationRemarks"
                className={FILTER_LABEL_CLASSNAME}
              >
                Remarks
              </label>
              <textarea
                id="reservationRemarks"
                value={form.remarks}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    remarks: event.target.value,
                  }))
                }
                rows={3}
                className="w-full rounded border border-gray-300 bg-white px-2 py-2 text-xs outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </div>
          </div>

          {selectedStock && (
            <div className="mt-3 rounded-2xl border border-slate-200/70 bg-white/80 p-3 text-xs text-slate-600 dark:border-slate-700/70 dark:bg-slate-950/35 dark:text-slate-300">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    Product
                  </p>
                  <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {selectedStock.productName}
                  </p>
                </div>
                <div>
                  <p className="uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    Sector
                  </p>
                  <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {selectedStock.sectorName}
                  </p>
                </div>
                <div>
                  <p className="uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    Available
                  </p>
                  <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {formatQty(selectedStock.availableQty)}{" "}
                    {formatUomLabel(selectedStock, "")}
                  </p>
                </div>
                <div>
                  <p className="uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    Already reserved
                  </p>
                  <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {formatQty(selectedStock.reservedQty)}
                  </p>
                </div>
                {canViewPrice && (
                  <div>
                    <p className="uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Unit price</p>
                    <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                      {Number(selectedStock.unitCost || 0).toFixed(2)}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="mt-3 flex justify-end">
            <ScmActionButton
              icon="heroicons:plus"
              label={actionLoading ? "Processing..." : "Create Reservation"}
              onClick={handleCreateReservation}
              disabled={
                actionLoading ||
                !canCreate ||
                !form.stockId ||
                !form.reservedQty ||
                !form.documentId ||
                !form.documentNo
              }
            />
          </div>
        </div>
      </Modal>
      {/* <div className="space-y-4"> */}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="stock_reservations_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
        visibleColumnLabels={printView.visibleColumnLabels}
      />
    </div>
  );
}
