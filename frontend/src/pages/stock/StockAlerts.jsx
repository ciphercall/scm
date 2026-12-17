import React, { useEffect, useMemo, useRef, useState } from "react";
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
  ScmStatusBadge,
  SCM_DEFAULT_PAGE_SIZE,
} from "@/components/scm";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import { toast } from "react-toastify";
import ReplenishmentService from "@/services/ReplenishmentService";
import StockAlertService from "@/services/StockAlertService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import {
  filterSectorOptionsByAccess,
  isSectorAccessBypass,
} from "@/utils/scmSectorAccess";

import { todayAddDays } from "@/utils/dateOnly";

const FILTER_LABEL_CLASSNAME = "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";
const FILTER_CONTROL_CLASSNAME = "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

const SEVERITY_OPTIONS = [
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
  { value: "info", label: "Info" },
];

const SEVERITY_STYLES = {
  critical: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  high: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  medium: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  low: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300",
  info: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300",
};

const SEVERITY_PRIORITY = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  info: 0,
};

const TABLE_ACTION_CLASSNAME = "rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

function formatDateTime(value) {
  if (!value) {
    return "-";
  }

  return String(value).replace("T", " ").slice(0, 16);
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function formatDays(value) {
  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    return "-";
  }

  if (numericValue >= 9999) {
    return "Stable";
  }

  return `${numericValue.toFixed(numericValue % 1 === 0 ? 0 : 1)} day${numericValue === 1 ? "" : "s"}`;
}

function addDaysFromNow(days) {
  const numericDays = Number(days);

  if (!Number.isFinite(numericDays) || numericDays >= 9999) {
    return "No projected breach";
  }

  return todayAddDays(Math.max(Math.ceil(numericDays), 0));
}

function buildRecommendationKey(productId, sectorId) {
  return `${productId || "na"}:${sectorId || "all"}`;
}

function buildAlertIdentifier(record = {}) {
  return record.alertCode || `SAL-${String(record?.id || 0).padStart(6, "0")}`;
}

function getSeverityClassName(value) {
  return SEVERITY_STYLES[value] || SEVERITY_STYLES.info;
}

export default function StockAlerts() {
  const { user } = useSelector((state) => state.auth);
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { fetchData, sectorData } = useGlobalData();
  const alertServiceRef = useRef(null);
  const replenishmentServiceRef = useRef(null);
  const hasLoadedQueuesRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [planningLoading, setPlanningLoading] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [snoozedAlerts, setSnoozedAlerts] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [activePage, setActivePage] = useState(1);
  const [activePerPage, setActivePerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [activeTotalRows, setActiveTotalRows] = useState(0);
  const [snoozedPage, setSnoozedPage] = useState(1);
  const [snoozedPerPage, setSnoozedPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [snoozedTotalRows, setSnoozedTotalRows] = useState(0);
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const hierarchy = useProductHierarchyFilters();
  const [activeSyncing, setActiveSyncing] = useState(false);
  const [snoozedSyncing, setSnoozedSyncing] = useState(false);
  const [recommendationsSyncing, setRecommendationsSyncing] = useState(false);
  const [processingAlertId, setProcessingAlertId] = useState(null);
  const [modalState, setModalState] = useState({ open: false, alertId: null, reason: "", reviewDate: "", ownerName: "" });
  const [historyState, setHistoryState] = useState({ open: false, loading: false, item: null });
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.stockManagement.read], user?.permissions || []);
  const canAdjust = authorizationService.canRender([permissions.stockManagement.adjust], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.stockManagement.print], user?.permissions || []);
  const canCreateProductRequest = authorizationService.canRender([permissions.productRequest.create], user?.permissions || []);
  const printView = useDocumentPrintView("stock_alerts_summary_report", { canPrint, tableKey: "stock-alerts-snoozed-queue" });

  if (!alertServiceRef.current) {
    alertServiceRef.current = new StockAlertService();
  }

  if (!replenishmentServiceRef.current) {
    replenishmentServiceRef.current = new ReplenishmentService();
  }

  useEffect(() => {
    fetchData("sectors");
  }, [fetchData]);

  const loadActiveAlertsSection = async () => {
    try {
      const activeResponse = await alertServiceRef.current.getAll({
        page: activePage,
        per_page: activePerPage,
        alertType: "low_stock",
        severity: severityFilter || undefined,
        sectorId: sectorFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        search: search || undefined,
        ...hierarchy.queryParams,
      });

      const lastPage = Math.max(1, activeResponse.meta?.lastPage || 1);

      if (activePage > lastPage) {
        setActivePage(lastPage);
        return;
      }

      setAlerts(activeResponse.items || []);
      setActiveTotalRows(activeResponse.meta?.total || 0);
    } catch (error) {
      toast.error(alertServiceRef.current.getErrorMessage(error, "Failed to load active stock alerts."));
      setAlerts([]);
      setActiveTotalRows(0);
    }
  };

  const loadSnoozedAlertsSection = async () => {
    try {
      const snoozedResponse = await alertServiceRef.current.getSnoozed({
        page: snoozedPage,
        per_page: snoozedPerPage,
        alertType: "low_stock",
        severity: severityFilter || undefined,
        sectorId: sectorFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        search: search || undefined,
        ...hierarchy.queryParams,
      });

      const lastPage = Math.max(1, snoozedResponse.meta?.lastPage || 1);

      if (snoozedPage > lastPage) {
        setSnoozedPage(lastPage);
        return;
      }

      setSnoozedAlerts(snoozedResponse.items || []);
      setSnoozedTotalRows(snoozedResponse.meta?.total || 0);
    } catch (error) {
      toast.error(alertServiceRef.current.getErrorMessage(error, "Failed to load snoozed stock alerts."));
      setSnoozedAlerts([]);
      setSnoozedTotalRows(0);
    }
  };

  const loadRecommendationsSection = async () => {
    try {
      const recommendationResponse = await replenishmentServiceRef.current.getRecommendations({
        status: "open",
        companyId: user?.companyId || undefined,
      });
      setRecommendations(recommendationResponse || []);
    } catch (error) {
      toast.error(replenishmentServiceRef.current.getErrorMessage(error, "Failed to load replenishment recommendations."));
      setRecommendations([]);
    }
  };

  const loadAlerts = async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }

    try {
      await Promise.all([
        loadActiveAlertsSection(),
        loadSnoozedAlertsSection(),
        loadRecommendationsSection(),
      ]);
      hasLoadedQueuesRef.current = true;
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    loadAlerts();
  }, [canRead, user?.companyId, hierarchy.appliedKey]);

  useEffect(() => {
    if (!canRead || !hasLoadedQueuesRef.current) {
      return;
    }

    loadActiveAlertsSection();
  }, [activePage, activePerPage, canRead, endDate, search, sectorFilter, severityFilter, startDate, hierarchy.appliedKey]);

  useEffect(() => {
    if (!canRead || !hasLoadedQueuesRef.current) {
      return;
    }

    loadSnoozedAlertsSection();
  }, [canRead, endDate, search, sectorFilter, severityFilter, snoozedPage, snoozedPerPage, startDate, hierarchy.appliedKey]);

  const recommendationMap = useMemo(() => {
    const map = new Map();

    recommendations.forEach((entry) => {
      map.set(buildRecommendationKey(entry.productId, entry.sectorId), entry);

      if (entry.sectorId === null || typeof entry.sectorId === "undefined") {
        map.set(buildRecommendationKey(entry.productId, null), entry);
      }
    });

    return map;
  }, [recommendations]);

  const getRecommendationForAlert = (item, source = recommendationMap) => {
    return (
      source.get(buildRecommendationKey(item.productId, item.sectorId)) ||
      source.get(buildRecommendationKey(item.productId, null)) ||
      null
    );
  };

  const sectorOptions = useMemo(() => {
    // Prefer GlobalData getSectorFilterList (Stage A). Do not build from unscoped alert rows.
    return filterSectorOptionsByAccess(
      (sectorData || []).map((sector) => ({
        value: String(sector.value ?? sector.id),
        label: sector.label ?? sector.name ?? sector.sectorName,
      })),
      user,
    );
  }, [sectorData, user]);

  const sectorPlaceholder = isSectorAccessBypass(user)
    ? "All sectors"
    : "All my sectors";

  const activeRows = useMemo(() => {
    return alerts.map((item) => ({
      ...item,
      recommendation: getRecommendationForAlert(item),
    }));
  }, [alerts, recommendationMap]);

  const snoozedRows = useMemo(() => {
    return snoozedAlerts.map((item) => ({
      ...item,
      recommendation: getRecommendationForAlert(item),
    }));
  }, [recommendationMap, snoozedAlerts]);

  const filteredActive = useMemo(() => activeRows, [activeRows]);
  const filteredSnoozed = useMemo(() => snoozedRows, [snoozedRows]);

  const printableRows = useMemo(() => {
    return filteredActive.map((row) => ({
      ...row,
      stockCoverDays: row.recommendation?.stockCoverDays ?? null,
      leadTimeDays: row.recommendation?.leadTimeDays ?? null,
      recommendedQty: row.recommendation?.recommendedQty ?? null,
      projectedBreachDate: row.recommendation ? addDaysFromNow(row.recommendation.stockCoverDays) : "",
    }));
  }, [filteredActive]);

  const criticalCount = filteredActive.filter((item) => item.severity === "critical").length;
  const highCount = filteredActive.filter((item) => item.severity === "high").length;
  const coveredCount = filteredActive.filter((item) => item.recommendation).length;
  const uncoveredCount = filteredActive.length - coveredCount;
  const queueCoverageRatio = filteredActive.length > 0 ? Math.round((coveredCount / filteredActive.length) * 100) : 0;
  const totalShortfall = filteredActive.reduce((sum, item) => sum + Math.max(Number(item.thresholdQty || 0) - Number(item.currentQty || 0), 0), 0);

  const priorityQueue = useMemo(() => {
    return [...filteredActive]
      .sort((left, right) => (
        (SEVERITY_PRIORITY[right.severity] || 0) - (SEVERITY_PRIORITY[left.severity] || 0)
        || Number(left.currentQty || 0) - Number(right.currentQty || 0)
        || String(left.createdAt || "9999-12-31 23:59").localeCompare(String(right.createdAt || "9999-12-31 23:59"))
      ))
      .slice(0, 4);
  }, [filteredActive]);

  const topPriorityAlert = priorityQueue[0] || null;

  const sectorPressure = useMemo(() => {
    const bySector = filteredActive.reduce((accumulator, item) => {
      const key = item.sectorId || item.sectorName;

      if (!accumulator[key]) {
        accumulator[key] = {
          sectorName: item.sectorName,
          alertCount: 0,
          criticalCount: 0,
          uncoveredCount: 0,
          shortfallQty: 0,
        };
      }

      accumulator[key].alertCount += 1;
      accumulator[key].criticalCount += item.severity === "critical" ? 1 : 0;
      accumulator[key].uncoveredCount += item.recommendation ? 0 : 1;
      accumulator[key].shortfallQty += Math.max(Number(item.thresholdQty || 0) - Number(item.currentQty || 0), 0);

      return accumulator;
    }, {});

    return Object.values(bySector)
      .sort((left, right) => right.criticalCount - left.criticalCount || right.alertCount - left.alertCount || right.shortfallQty - left.shortfallQty)
      .slice(0, 4);
  }, [filteredActive]);

  const leadSector = sectorPressure[0] || null;

  const recommendationHighlights = useMemo(() => {
    return [...recommendations]
      .filter((entry) => !sectorFilter || String(entry.sectorId || "") === sectorFilter)
      .sort((left, right) => Number(left.stockCoverDays || 9999) - Number(right.stockCoverDays || 9999) || Number(right.recommendedQty || 0) - Number(left.recommendedQty || 0))
      .slice(0, 4);
  }, [recommendations, sectorFilter]);

  const nextSnoozedReview = useMemo(() => {
    return [...filteredSnoozed]
      .filter((item) => Boolean(item.reviewDate))
      .sort((left, right) => String(left.reviewDate).localeCompare(String(right.reviewDate)))[0] || null;
  }, [filteredSnoozed]);

  const resetModal = () => setModalState({ open: false, alertId: null, reason: "", reviewDate: "", ownerName: "" });
  const resetHistoryModal = () => setHistoryState({ open: false, loading: false, item: null });
  const interactionLocked = modalState.open || historyState.open || Boolean(processingAlertId);

  const syncActiveAlertSection = async () => {
    setActiveSyncing(true);
    try {
      await Promise.all([
        loadActiveAlertsSection(),
        loadRecommendationsSection(),
      ]);
    } finally {
      setActiveSyncing(false);
    }
  };

  const syncSnoozedAlertSection = async () => {
    setSnoozedSyncing(true);
    try {
      await Promise.all([
        loadSnoozedAlertsSection(),
        loadRecommendationsSection(),
      ]);
    } finally {
      setSnoozedSyncing(false);
    }
  };

  const syncRecommendationSection = async () => {
    setRecommendationsSyncing(true);
    try {
      await loadRecommendationsSection();
    } finally {
      setRecommendationsSyncing(false);
    }
  };

  const runPlanning = async () => {
    if (!canAdjust) {
      toast.error("You do not have permission to run replenishment planning.");
      return {
        queued: false,
        map: new Map(recommendationMap),
      };
    }

    setPlanningLoading(true);

    try {
      const result = await replenishmentServiceRef.current.run({ companyId: user?.companyId || undefined });
      const records = result.items || [];
      setRecommendations(records || []);
      toast.success(result.message || "Lead-time coverage refresh queued successfully.");

      return {
        queued: Boolean(result.queued),
        map: new Map(
          (records || []).flatMap((entry) => {
            const pairs = [[buildRecommendationKey(entry.productId, entry.sectorId), entry]];

            if (entry.sectorId === null || typeof entry.sectorId === "undefined") {
              pairs.push([buildRecommendationKey(entry.productId, null), entry]);
            }

            return pairs;
          })
        ),
      };
    } catch (error) {
      toast.error(replenishmentServiceRef.current.getErrorMessage(error, "Failed to refresh replenishment recommendations."));
      return {
        queued: false,
        map: new Map(recommendationMap),
      };
    } finally {
      setPlanningLoading(false);
    }
  };

  const handleAction = async (action, successMessage) => {
    try {
      await action();
      toast.success(successMessage);
      await loadAlerts({ showLoading: false });
    } catch (error) {
      toast.error(alertServiceRef.current.getErrorMessage(error, "Stock alert action failed."));
    }
  };

  const handleRaiseReplenishment = async (item) => {
    if (!canAdjust || !canCreateProductRequest) {
      toast.error("Stock adjustment and product-request create permissions are required for replenishment conversion.");
      return;
    }

    setProcessingAlertId(item.id);

    try {
      let nextRecommendationState = {
        queued: false,
        map: recommendationMap,
      };
      let recommendation = getRecommendationForAlert(item, nextRecommendationState.map);

      if (!recommendation) {
        nextRecommendationState = await runPlanning();
        recommendation = getRecommendationForAlert(item, nextRecommendationState.map);
      }

      if (!recommendation) {
        if (nextRecommendationState.queued) {
          toast.info(`Replenishment planning was queued for ${item.productName}. Refresh planning after the worker completes to create a request.`);
          return;
        }

        toast.info(`No live replenishment recommendation is available yet for ${item.productName}. Add or refresh reorder policies first.`);
        return;
      }

      if (recommendation.convertedRequestId) {
        prefetchNavigate(`/product-request-details/${recommendation.convertedRequestId}`, { source: "workflow-action" });
        return;
      }

      const requestRecord = await replenishmentServiceRef.current.convertToRequest(recommendation.id, {
        sectorId: recommendation.sectorId || item.sectorId || undefined,
        priority: "high",
        reason: recommendation.reason,
        justification: `Raised from stock alert ${item.id} for ${item.productName}.`,
      });

      toast.success(`Replenishment request created for ${item.productName}.`);
      prefetchNavigate(`/product-request-details/${requestRecord.id}`, { source: "workflow-action" });
    } catch (error) {
      toast.error(replenishmentServiceRef.current.getErrorMessage(error, "Failed to convert replenishment recommendation to a product request."));
    } finally {
      setProcessingAlertId(null);
    }
  };

  const openSnoozeModal = (item) => {
    setModalState({
      open: true,
      alertId: item.id,
      reason: item.snoozeReason || "",
      reviewDate: item.reviewDate || "",
      ownerName: user?.name || user?.username || "Current operator",
    });
  };

  const handleOpenHistory = async (item) => {
    setHistoryState({ open: true, loading: true, item: null });

    try {
      const detail = await alertServiceRef.current.get(item.id);
      setHistoryState({ open: true, loading: false, item: detail });
    } catch (error) {
      toast.error(alertServiceRef.current.getErrorMessage(error, "Failed to load stock alert history."));
      resetHistoryModal();
    }
  };

  const activeColumns = [
    {
      name: "Severity",
      selector: (row) => row.severityLabel || row.severity,
      sortable: true,
      width: "120px",
      cell: (row) => (
        <span className={`inline-flex min-w-[88px] justify-center rounded-full px-2.5 py-1 text-xs font-semibold ${getSeverityClassName(row.severity)}`}>
          {row.severityLabel || row.severity}
        </span>
      ),
    },
    {
      name: "Alert",
      selector: (row) => buildAlertIdentifier(row),
      sortable: true,
      grow: 1.2,
      cell: (row) => printView.renderIdentifierButton({
        ...row,
        code: buildAlertIdentifier(row),
        id: row.id || buildAlertIdentifier(row),
      }),
    },
    {
      name: "Product",
      selector: (row) => row.productName,
      sortable: true,
      grow: 2,
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{row.productName}</p>
          <p className="mt-0.5 truncate text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">{row.sku} · {row.typeLabel}</p>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{row.message}</p>
        </div>
      ),
    },
    { name: "Sector", selector: (row) => row.sectorName, sortable: true, width: "120px" },
    {
      name: "Levels",
      width: "150px",
      cell: (row) => (
        <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
          <div>Current: <span className="font-semibold">{formatNumber(row.currentQty)}</span></div>
          <div>Threshold: <span className="font-semibold">{formatNumber(row.thresholdQty)}</span></div>
          <div>Reorder: <span className="font-semibold">{formatNumber(row.reorderQty)}</span></div>
        </div>
      ),
    },
    {
      name: "Coverage",
      width: "170px",
      cell: (row) => row.recommendation ? (
        <div>
          <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">{formatDays(row.recommendation.stockCoverDays)} / {formatDays(row.recommendation.leadTimeDays)}</p>
          <p className="mt-0.5 text-[11px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Breach {addDaysFromNow(row.recommendation.stockCoverDays)}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Request {formatNumber(row.recommendation.recommendedQty)}</p>
        </div>
      ) : (
        <div>
          <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">Policy needed</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">No live lead-time recommendation is available for this row yet.</p>
        </div>
      ),
    },
    {
      name: "Raised",
      selector: (row) => row.createdAt,
      sortable: true,
      width: "145px",
      cell: (row) => (
        <div>
          <p className="text-sm text-slate-800 dark:text-slate-100">{formatDateTime(row.createdAt)}</p>
          <p className="mt-1"><ScmStatusBadge status={row.displayStatus || row.status} /></p>
        </div>
      ),
    },
    {
      name: "Actions",
      width: "300px",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          {row.canSnooze && (
            <button
              type="button"
              disabled={!canAdjust}
              onClick={(event) => {
                event.stopPropagation();
                openSnoozeModal(row);
              }}
              className={`${TABLE_ACTION_CLASSNAME} border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-500/40 dark:text-amber-300 dark:hover:bg-amber-500/10`}
            >
              Snooze
            </button>
          )}
          {row.canAcknowledge && (
            <button
              type="button"
              disabled={!canAdjust}
              onClick={(event) => {
                event.stopPropagation();
                handleAction(() => alertServiceRef.current.acknowledge(row.id), `Alert for ${row.productName} acknowledged.`);
              }}
              className={`${TABLE_ACTION_CLASSNAME} border-sky-300 text-sky-700 hover:bg-sky-50 dark:border-sky-500/40 dark:text-sky-300 dark:hover:bg-sky-500/10`}
            >
              Acknowledge
            </button>
          )}
          {row.canResolve && (
            <button
              type="button"
              disabled={!canAdjust}
              onClick={(event) => {
                event.stopPropagation();
                handleAction(() => alertServiceRef.current.resolve(row.id), `Alert for ${row.productName} resolved.`);
              }}
              className={`${TABLE_ACTION_CLASSNAME} border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/40 dark:text-emerald-300 dark:hover:bg-emerald-500/10`}
            >
              Resolve
            </button>
          )}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              handleOpenHistory(row);
            }}
            className={`${TABLE_ACTION_CLASSNAME} border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700`}
          >
            History
          </button>
          <button
            type="button"
            disabled={!canAdjust || !canCreateProductRequest || processingAlertId === row.id}
            onClick={(event) => {
              event.stopPropagation();
              handleRaiseReplenishment(row);
            }}
            className="rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {processingAlertId === row.id ? "Opening request..." : "Raise request"}
          </button>
        </div>
      ),
    },
  ];

  const snoozedColumns = [
    {
      name: "Severity",
      selector: (row) => row.severityLabel || row.severity,
      sortable: true,
      width: "120px",
      cell: (row) => (
        <span className={`inline-flex min-w-[88px] justify-center rounded-full px-2.5 py-1 text-xs font-semibold ${getSeverityClassName(row.severity)}`}>
          {row.severityLabel || row.severity}
        </span>
      ),
    },
    {
      name: "Alert",
      selector: (row) => buildAlertIdentifier(row),
      sortable: true,
      grow: 1.1,
      cell: (row) => printView.renderIdentifierButton({
        ...row,
        code: buildAlertIdentifier(row),
        id: row.id || buildAlertIdentifier(row),
      }),
    },
    {
      name: "Product",
      selector: (row) => row.productName,
      sortable: true,
      grow: 1.9,
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{row.productName}</p>
          <p className="mt-0.5 truncate text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">{row.sku} · {row.sectorName}</p>
        </div>
      ),
    },
    {
      name: "Review",
      selector: (row) => row.reviewDate || row.snoozedUntil,
      sortable: true,
      width: "140px",
      cell: (row) => (
        <div>
          <p className="text-sm text-slate-800 dark:text-slate-100">{row.reviewDate || formatDateTime(row.snoozedUntil)}</p>
          <p className="mt-0.5 text-[11px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">{row.snoozedByName || "Pending owner"}</p>
        </div>
      ),
    },
    {
      name: "Reason",
      selector: (row) => row.snoozeReason,
      sortable: true,
      grow: 1.5,
      cell: (row) => <span className="text-sm text-slate-600 dark:text-slate-300">{row.snoozeReason || "Active queue"}</span>,
    },
    {
      name: "Actions",
      width: "200px",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          {row.canReEnable && (
            <button
              type="button"
              disabled={!canAdjust}
              onClick={(event) => {
                event.stopPropagation();
                handleAction(() => alertServiceRef.current.reEnable(row.id), `Alert for ${row.productName} re-enabled.`);
              }}
              className={`${TABLE_ACTION_CLASSNAME} border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/40 dark:text-emerald-300 dark:hover:bg-emerald-500/10`}
            >
              Re-enable
            </button>
          )}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              handleOpenHistory(row);
            }}
            className={`${TABLE_ACTION_CLASSNAME} border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700`}
          >
            History
          </button>
        </div>
      ),
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Stock alerts access required"
        message="This account does not have stock read permission, so the alert queue is hidden."
      />
    );
  }

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader title="Stock Alerts" subtitle="Low-stock pressure, snooze governance, and replenishment readiness">
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        <ScmActionButton
          icon="heroicons:arrow-path"
          label="Refresh"
          variant="secondary"
          onClick={() => loadAlerts({ showLoading: false })}
          disabled={interactionLocked || loading || activeSyncing || snoozedSyncing || recommendationsSyncing || planningLoading}
        />
        <ScmActionButton
          icon="heroicons:chart-bar-square"
          label={planningLoading ? "Refreshing planning..." : "Refresh planning"}
          variant="secondary"
          onClick={runPlanning}
          disabled={!canAdjust || planningLoading || interactionLocked || activeSyncing || snoozedSyncing || recommendationsSyncing}
        />
        <ScmActionButton
          icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
          label={printView.showPrintView ? "Back to Table" : "Print Report"}
          variant="secondary"
          onClick={printView.toggleSummaryView}
          disabled={!canPrint}
        />
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="stock_alerts_summary_report"
          rows={printableRows}
          printRecord={printView.generatedPrintRecord}
          loading={printView.printLoading}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          visibleColumnLabels={printView.visibleColumnLabels}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(printableRows, {
              orientation: printView.printOrientation,
            })
          }
        />
      ) : (
        <>
          <section className="rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <div className="inline-flex rounded-full bg-rose-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
                  Alert index
                </div>
                <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                  Stock alert posture at a glance
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Compact reporting for live low-stock pressure, governed snoozes, and the replenishment recommendations already available for action.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 lg:max-w-[360px] lg:justify-end">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {formatNumber(activeTotalRows)} live queue rows
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {formatNumber(snoozedTotalRows)} snoozed rows
                </span>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                  {queueCoverageRatio}% queue covered
                </span>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/90 p-3.5 dark:border-slate-700/70 dark:bg-slate-950/40">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Visible alerts</p>
                <div className="mt-1.5 text-2xl font-black text-slate-900 dark:text-white">{formatNumber(filteredActive.length)}</div>
                <p className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-300">The active low-stock rows currently visible after backend search and filters.</p>
              </div>

              <div className="rounded-[20px] border border-rose-200/80 bg-rose-50/90 p-3.5 dark:border-rose-900/40 dark:bg-rose-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-rose-700 dark:text-rose-300">Critical queue</p>
                <div className="mt-1.5 text-2xl font-black text-rose-950 dark:text-rose-100">{formatNumber(criticalCount)}</div>
                <p className="mt-1.5 text-xs leading-5 text-rose-900/80 dark:text-rose-100/80">{formatNumber(highCount)} more high-severity rows remain in the current scope.</p>
              </div>

              <div className="rounded-[20px] border border-cyan-200/80 bg-cyan-50/90 p-3.5 dark:border-cyan-900/40 dark:bg-cyan-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Shortfall qty</p>
                <div className="mt-1.5 text-2xl font-black text-cyan-950 dark:text-cyan-100">{formatNumber(totalShortfall)}</div>
                <p className="mt-1.5 text-xs leading-5 text-cyan-900/80 dark:text-cyan-100/80">Units missing versus current thresholds across the visible queue.</p>
              </div>

              <div className="rounded-[20px] border border-emerald-200/80 bg-emerald-50/90 p-3.5 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Coverage-ready</p>
                <div className="mt-1.5 text-2xl font-black text-emerald-950 dark:text-emerald-100">{formatNumber(coveredCount)}</div>
                <p className="mt-1.5 text-xs leading-5 text-emerald-900/80 dark:text-emerald-100/80">Active rows already matched to an open lead-time recommendation.</p>
              </div>

              <div className="rounded-[20px] border border-amber-200/80 bg-amber-50/90 p-3.5 dark:border-amber-900/40 dark:bg-amber-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Open planning rows</p>
                <div className="mt-1.5 text-2xl font-black text-amber-950 dark:text-amber-100">{formatNumber(recommendations.length)}</div>
                <p className="mt-1.5 text-xs leading-5 text-amber-900/80 dark:text-amber-100/80">{formatNumber(uncoveredCount)} visible alerts still need refreshed policy coverage.</p>
              </div>
            </div>

            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/90 p-3.5 dark:border-slate-700/70 dark:bg-slate-950/40">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Top priority alert</p>
                <div className="mt-1.5 text-lg font-black text-slate-900 dark:text-white">{topPriorityAlert ? buildAlertIdentifier(topPriorityAlert) : "No active alert in scope"}</div>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                  {topPriorityAlert ? `${topPriorityAlert.productName} in ${topPriorityAlert.sectorName}` : "No active low-stock alert remains in the current scope."}
                </p>
              </div>

              <div className="rounded-[20px] border border-indigo-200/80 bg-indigo-50/90 p-3.5 dark:border-indigo-900/40 dark:bg-indigo-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-700 dark:text-indigo-300">Lead sector pressure</p>
                <div className="mt-1.5 text-lg font-black text-indigo-950 dark:text-indigo-100">{leadSector ? leadSector.sectorName : "No sector pressure"}</div>
                <p className="mt-1.5 text-sm text-indigo-900/80 dark:text-indigo-100/80">
                  {leadSector ? `${formatNumber(leadSector.alertCount)} alerts with ${formatNumber(leadSector.criticalCount)} critical lanes.` : "No sector rows are visible in the active queue."}
                </p>
              </div>
            </div>
          </section>

          <ScmFilterBar
            title="Alert filters"
            description="Use search, severity, sector, and created window to narrow the server-paged active and snoozed queues."
            onReset={() => {
              setSearch("");
              setSeverityFilter("");
              setSectorFilter("");
              setStartDate("");
              setEndDate("");
              hierarchy.reset();
              setActivePage(1);
              setSnoozedPage(1);
            }}
            onSearch={() => {
              hierarchy.apply();
              setActivePage(1);
              setSnoozedPage(1);
              loadAlerts();
            }}
            onSync={() => loadAlerts()}
            syncing={loading || activeSyncing || snoozedSyncing || recommendationsSyncing}
            syncDisabled={loading || activeSyncing || snoozedSyncing || recommendationsSyncing || interactionLocked || planningLoading}
            syncLabel="Sync alert filters"
          >
            <div className="min-w-0">
              <label htmlFor="stockAlertSearch" className={FILTER_LABEL_CLASSNAME}>Search</label>
              <input
                id="stockAlertSearch"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setActivePage(1);
                  setSnoozedPage(1);
                }}
                placeholder="Search product, sector, message, status, severity, or alert code..."
                className={FILTER_CONTROL_CLASSNAME}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="stockAlertSeverityFilter" className={FILTER_LABEL_CLASSNAME}>Severity</label>
              <ScmSearchableSelect
                inputId="stockAlertSeverityFilter"
                value={severityFilter}
                onChange={(value) => {
                  setSeverityFilter(value);
                  setActivePage(1);
                  setSnoozedPage(1);
                }}
                options={SEVERITY_OPTIONS}
                placeholder="All severities"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="stockAlertSectorFilter" className={FILTER_LABEL_CLASSNAME}>Sector</label>
              <ScmSearchableSelect
                inputId="stockAlertSectorFilter"
                value={sectorFilter}
                onChange={(value) => {
                  setSectorFilter(value);
                  setActivePage(1);
                  setSnoozedPage(1);
                }}
                options={sectorOptions}
                placeholder={sectorPlaceholder}
              />
            </div>
            <ScmDateRangeFields
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={(value) => {
                setStartDate(value);
                setActivePage(1);
                setSnoozedPage(1);
              }}
              onEndDateChange={(value) => {
                setEndDate(value);
                setActivePage(1);
                setSnoozedPage(1);
              }}
              startLabel="Created from"
              endLabel="Created to"
              startId="stockAlertStartDate"
              endId="stockAlertEndDate"
            />
            <ScmProductHierarchyFields
              hierarchy={hierarchy}
              onChange={() => {
                setActivePage(1);
                setSnoozedPage(1);
              }}
            />
          </ScmFilterBar>

          <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.55fr)_340px]">
            <div className="min-w-0 space-y-4">
              <ScmDataTable
                title="Active alert queue"
                description="Server-paged low-stock alerts by severity, sector, threshold posture, and lead-time coverage readiness."
                columns={activeColumns}
                data={filteredActive}
                loading={loading}
                onSync={syncActiveAlertSection}
                syncing={loading || activeSyncing}
                syncDisabled={loading || activeSyncing || interactionLocked || planningLoading || snoozedSyncing || recommendationsSyncing}
                syncLabel="Sync active alert queue"
                paginationServer

                paginationDefaultPage={page}
                paginationTotalRows={activeTotalRows}
                paginationPerPage={activePerPage}
                onChangePage={(nextPage) => setActivePage(nextPage)}
                onChangeRowsPerPage={(nextPerPage, nextPage) => {
                  setActivePerPage(nextPerPage);
                  setActivePage(nextPage);
                }}
              />

              <ScmDataTable
                title="Snoozed queue"
                description="Governed low-stock alerts currently parked behind a reason, review date, and operator ownership trail."
                columns={snoozedColumns}
                data={filteredSnoozed}
                loading={loading}
                onSync={syncSnoozedAlertSection}
                syncing={loading || snoozedSyncing}
                syncDisabled={loading || snoozedSyncing || interactionLocked || planningLoading || activeSyncing || recommendationsSyncing}
                syncLabel="Sync snoozed queue"
                paginationServer
                paginationTotalRows={snoozedTotalRows}
                paginationPerPage={snoozedPerPage}
                onChangePage={(nextPage) => setSnoozedPage(nextPage)}
                onChangeRowsPerPage={(nextPerPage, nextPage) => {
                  setSnoozedPerPage(nextPerPage);
                  setSnoozedPage(nextPage);
                }}
                tableKey="stock-alerts-snoozed-queue"
              />
            </div>

            <div className="min-w-0 space-y-4">
              <ScmDetailSection
                title="Queue posture"
                subtitle="The quickest pressure points inside the current alert scope."
                onSync={syncRecommendationSection}
                syncing={loading || recommendationsSyncing}
                syncDisabled={loading || recommendationsSyncing || interactionLocked || planningLoading || activeSyncing || snoozedSyncing}
                syncLabel="Sync alert context"
              >
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-2">
                  <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Top alert</p>
                    <div className="mt-1.5 text-base font-black text-slate-900 dark:text-white">{topPriorityAlert ? buildAlertIdentifier(topPriorityAlert) : "No active row"}</div>
                    <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">{topPriorityAlert ? `${topPriorityAlert.severityLabel} · ${topPriorityAlert.sectorName}` : "The current filter set has no visible active alerts."}</p>
                  </div>

                  <div className="rounded-[18px] border border-rose-200/80 bg-rose-50/90 p-3 dark:border-rose-900/40 dark:bg-rose-950/20">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-rose-700 dark:text-rose-300">Uncovered alerts</p>
                    <div className="mt-1.5 text-base font-black text-rose-950 dark:text-rose-100">{formatNumber(uncoveredCount)}</div>
                    <p className="mt-1 text-xs leading-5 text-rose-900/80 dark:text-rose-100/80">Rows still missing an open planning recommendation.</p>
                  </div>

                  <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Lead sector</p>
                    <div className="mt-1.5 text-base font-black text-cyan-950 dark:text-cyan-100">{leadSector ? leadSector.sectorName : "No sector pulse"}</div>
                    <p className="mt-1 text-xs leading-5 text-cyan-900/80 dark:text-cyan-100/80">{leadSector ? `${formatNumber(leadSector.shortfallQty)} units short across ${formatNumber(leadSector.alertCount)} alerts.` : "No sector pressure in scope."}</p>
                  </div>

                  <div className="rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Next review</p>
                    <div className="mt-1.5 text-base font-black text-amber-950 dark:text-amber-100">{nextSnoozedReview ? nextSnoozedReview.reviewDate : "No review date"}</div>
                    <p className="mt-1 text-xs leading-5 text-amber-900/80 dark:text-amber-100/80">{nextSnoozedReview ? `${buildAlertIdentifier(nextSnoozedReview)} · ${nextSnoozedReview.snoozedByName || "Pending owner"}` : "No snoozed review is currently scheduled."}</p>
                  </div>
                </div>
              </ScmDetailSection>

              <ScmDetailSection title="Recommendation board" subtitle="The replenishment lanes already closest to breaching lead-time coverage.">
                <div className="space-y-2.5">
                  {recommendationHighlights.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">No open replenishment recommendations are available for the current sector scope.</p>
                  ) : recommendationHighlights.map((item) => (
                    <div key={item.id} className="rounded-2xl border border-slate-200/70 bg-white/80 p-3 dark:border-slate-700/70 dark:bg-slate-950/35">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">{item.productName}</p>
                          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">{item.productCode} · {item.sectorName}</p>
                        </div>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                          {formatDays(item.stockCoverDays)} cover
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-300">
                        <span>Lead time: {formatDays(item.leadTimeDays)}</span>
                        <span>Recommended: {formatNumber(item.recommendedQty)}</span>
                        <span>Breach: {addDaysFromNow(item.stockCoverDays)}</span>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{item.reason}</p>
                    </div>
                  ))}
                </div>
              </ScmDetailSection>

              <ScmDetailSection title="Priority queue" subtitle="The most urgent active alert rows after the current filter pass.">
                <div className="space-y-2.5">
                  {priorityQueue.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">No active alerts remain in scope.</p>
                  ) : priorityQueue.map((item) => (
                    <div key={item.id} className="rounded-2xl border border-slate-200/70 bg-white/80 p-3 dark:border-slate-700/70 dark:bg-slate-950/35">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">{item.productName}</p>
                          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">{buildAlertIdentifier(item)} · {item.sectorName}</p>
                        </div>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${getSeverityClassName(item.severity)}`}>{item.severityLabel}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-300">
                        <span>Current: {formatNumber(item.currentQty)}</span>
                        <span>Threshold: {formatNumber(item.thresholdQty)}</span>
                        <span>{item.recommendation ? `Cover ${formatDays(item.recommendation.stockCoverDays)}` : "Policy needed"}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </ScmDetailSection>
            </div>
          </div>
        </>
      )}

      {modalState.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-800">
            <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-700">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Snooze stock alert</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Capture a governed reason and review date. Snooze is temporary, not deletion.</p>
            </div>
            <div className="space-y-4 px-6 py-5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Owner
                <input value={modalState.ownerName} readOnly className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300" />
              </label>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Reason
                <input value={modalState.reason} onChange={(event) => setModalState((current) => ({ ...current, reason: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
              </label>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Review date
                <input type="date" value={modalState.reviewDate} onChange={(event) => setModalState((current) => ({ ...current, reviewDate: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
              </label>
            </div>
            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-700">
              <button type="button" onClick={resetModal} className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600">Cancel</button>
              <button type="button" onClick={async () => {
                if (!canAdjust) {
                  toast.error("You do not have permission to adjust stock alert controls.");
                  return;
                }

                if (!modalState.reason || !modalState.reviewDate) {
                  toast.error("Reason and review date are required to snooze a stock alert.");
                  return;
                }

                try {
                  await alertServiceRef.current.snooze(modalState.alertId, {
                    reason: modalState.reason,
                    reviewDate: modalState.reviewDate,
                  });
                  toast.success("Stock alert snoozed successfully.");
                  resetModal();
                  await loadAlerts({ showLoading: false });
                } catch (error) {
                  toast.error(alertServiceRef.current.getErrorMessage(error, "Failed to snooze stock alert."));
                }
              }} disabled={!canAdjust} className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50">Save snooze</button>
            </div>
          </div>
        </div>
      )}

      {historyState.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-800">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-700">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Stock alert history</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Review previous snoozes, manual re-enables, and auto-restores for this alert.</p>
              </div>
              <button type="button" onClick={resetHistoryModal} className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600">Close</button>
            </div>

            <div className="space-y-5 px-6 py-5">
              {historyState.loading ? <p className="text-sm text-slate-500 dark:text-slate-400">Loading alert history...</p> : null}

              {historyState.item ? (
                <>
                  <div className="grid gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700 lg:grid-cols-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Product</p>
                      <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{historyState.item.productName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{historyState.item.sku} · {historyState.item.sectorName}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Current state</p>
                      <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{historyState.item.isSnoozed ? "Snoozed" : "Active"}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Reason: {historyState.item.snoozeReason || "Active queue"}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Window</p>
                      <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">Until {formatDateTime(historyState.item.snoozedUntil)}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Owner: {historyState.item.snoozedByName || "-"}</p>
                    </div>
                  </div>

                  {historyState.item.history?.length ? (
                    <div className="space-y-3">
                      {historyState.item.history.map((entry) => (
                        <div key={entry.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                            <div>
                              <div className="flex flex-wrap gap-2 text-[11px] font-semibold uppercase tracking-[0.18em]">
                                <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">{formatTimelineState(entry.timelineState)}</span>
                                <span className="rounded-full bg-sky-100 px-2 py-1 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300">{entry.status}</span>
                              </div>
                              <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{entry.reason || "No reason recorded"}</p>
                              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Snoozed by {entry.snoozedByName || "-"}</p>
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 lg:text-right">
                              <div>Start: {entry.startDate || "-"}</div>
                              <div>Review: {entry.reviewDate || "-"}</div>
                              <div>End: {entry.endDate || "-"}</div>
                              <div>Ended at: {formatDateTime(entry.endedAt)}</div>
                              <div>Ended by: {entry.endedByName || "System"}</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400">No snooze history has been recorded for this alert yet.</p>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="stock_alerts_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
        visibleColumnLabels={printView.visibleColumnLabels}
      />
    </div>
  );
}
