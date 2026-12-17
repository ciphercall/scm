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
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import permissions from "@/constant/permissions";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import AuthorizationService from "@/services/AuthorizationService";
import StockService from "@/services/StockService";
import StockValuationService from "@/services/StockValuationService";
import { formatProductOptionLabel } from "@/utils/scmProduct";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import {
  filterSectorOptionsByAccess,
  isSectorAccessBypass,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

import { todayDate } from "@/utils/dateOnly";

function today() {
  return todayDate();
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

const METHOD_OPTIONS = [
  { value: "fifo", label: "FIFO" },
  { value: "lifo", label: "LIFO" },
  { value: "weighted_average", label: "Weighted Average" },
  { value: "standard", label: "Standard Cost" },
];

const PERIOD_FILTER_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
];

const METHOD_STYLES = {
  fifo: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
  lifo: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
  weighted_average: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  standard: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
};

const FILTER_LABEL_CLASSNAME = "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";
const FILTER_CONTROL_CLASSNAME = "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function formatCurrency(value) {
  return `৳${formatNumber(value)}`;
}

function buildValuationIdentifier(record = {}) {
  return [
    record?.sku || record?.productId || record?.id || "VALUATION",
    String(record?.method || "weighted_average").replace(/_/g, "-").toUpperCase(),
    record?.valuationDate || record?.periodEnd || "OPEN",
  ].filter(Boolean).join("-");
}

function getMethodClassName(method) {
  return METHOD_STYLES[method] || "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300";
}

export default function StockValuation() {
  const { user } = useSelector((state) => state.auth);
  const { fetchData, sectorData } = useGlobalData();
  const valuationServiceRef = useRef(null);
  const stockServiceRef = useRef(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.stockManagement.read], user?.permissions || []);
  const canAdjust = authorizationService.canRender([permissions.stockManagement.adjust], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.stockManagement.print], user?.permissions || []);
  const printView = useScmSummaryPrint("stock_valuation_summary_report", {
    canPrint,
    buildListParams: () => ({
      sectorId: sectorFilter || undefined,
      method: methodFilter || undefined,
      periodClosed:
        periodFilter === "" ? undefined : periodFilter === "closed" ? 1 : 0,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      search: search || undefined,
    }),
    fetchListPage: ({ page, limit, ...filters }) =>
      valuationServiceRef.current.getAll({
        ...filters,
        page,
        per_page: limit,
      }),
  });
  const [loading, setLoading] = useState(true);
  const [dataSyncing, setDataSyncing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [valuations, setValuations] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [search, setSearch] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [periodFilter, setPeriodFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [calculationForm, setCalculationForm] = useState({
    productId: "",
    sectorId: "",
    method: "weighted_average",
    date: today(),
  });
  const [closeForm, setCloseForm] = useState({
    productId: "",
    sectorId: "",
    periodEnd: today(),
  });

  if (!valuationServiceRef.current) {
    valuationServiceRef.current = new StockValuationService();
  }

  if (!stockServiceRef.current) {
    stockServiceRef.current = new StockService();
  }

  useEffect(() => {
    fetchData("sectors");
  }, [fetchData]);

  const loadValuationSection = async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }

    try {
      const valuationResponse = await valuationServiceRef.current.getAll({
        page,
        per_page: perPage,
        sectorId: sectorFilter || undefined,
        method: methodFilter || undefined,
        periodClosed: periodFilter === "" ? undefined : periodFilter === "closed" ? 1 : 0,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        search: search || undefined,
      });

      setValuations(valuationResponse.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: valuationResponse.meta, summary: valuationResponse.summary, items: valuationResponse.items ?? valuationResponse.data ?? [] }));
    } catch (error) {
      toast.error(valuationServiceRef.current.getErrorMessage(error, "Failed to load stock valuations."));
      setValuations([]);
      setTotalRows(0);
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  const loadContextSection = async () => {
    try {
      const stockResponse = await stockServiceRef.current.getCurrentSnapshotResult({
        page: 1,
        limit: 250,
      });
      setStocks(stockResponse.items || []);
    } catch (error) {
      toast.error(stockServiceRef.current.getErrorMessage(error, "Failed to load stock valuation context."));
      setStocks([]);
    }
  };

  const loadData = async ({ showLoading = true } = {}) => {
    await Promise.all([
      loadValuationSection({ showLoading }),
      loadContextSection(),
    ]);
  };

  const syncValuationSections = async () => {
    setDataSyncing(true);
    try {
      await loadData({ showLoading: false });
    } finally {
      setDataSyncing(false);
    }
  };

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return undefined;
    }

    loadValuationSection();

    return undefined;
  }, [canRead, endDate, methodFilter, page, perPage, periodFilter, search, sectorFilter, startDate]);

  useEffect(() => {
    if (!canRead) {
      return undefined;
    }

    loadContextSection();

    return undefined;
  }, [canRead]);

  const productOptions = useMemo(() => {
    const source = [...stocks, ...valuations];
    return [...new Map(source
      .filter((entry) => entry.productId)
      .map((entry) => [entry.productId, {
        value: entry.productId,
        label: formatProductOptionLabel({
          productId: entry.sku || entry.productId,
          productName: entry.productName,
          brandName: entry.brandName || entry.productBrand || entry.brand,
        }, { codeFirst: true, separator: " - " }),
      }]))
      .values()];
  }, [stocks, valuations]);

  const sectorOptions = useMemo(() => {
    // Prefer GlobalData getSectorFilterList (Stage A). Do not build from unscoped valuation rows.
    return filterSectorOptionsByAccess(
      (sectorData || [])
        .filter((sector) => sector && (sector.id || sector.value))
        .map(mapSectorToOption),
      user,
    );
  }, [sectorData, user]);

  const sectorPlaceholder = isSectorAccessBypass(user)
    ? "All sectors"
    : "All my sectors";

  const defaultSectorId = useMemo(() => {
    const mainStoreOption = sectorOptions.find((option) => option.isMainStore);
    return mainStoreOption?.value || sectorOptions[0]?.value || "";
  }, [sectorOptions]);

  useEffect(() => {
    if (!productOptions.length || calculationForm.productId || closeForm.productId) {
      return;
    }

    setCalculationForm((current) => ({ ...current, productId: String(productOptions[0].value) }));
    setCloseForm((current) => ({ ...current, productId: String(productOptions[0].value) }));
  }, [productOptions, calculationForm.productId, closeForm.productId]);

  useEffect(() => {
    if (!defaultSectorId || calculationForm.sectorId || closeForm.sectorId) {
      return;
    }

    setCalculationForm((current) => ({ ...current, sectorId: String(defaultSectorId) }));
    setCloseForm((current) => ({ ...current, sectorId: String(defaultSectorId) }));
  }, [defaultSectorId, calculationForm.sectorId, closeForm.sectorId]);

  const filtered = useMemo(() => {
    return valuations;
  }, [valuations]);

  const totalValue = filtered.reduce((sum, entry) => sum + Number(entry.totalValue || 0), 0);
  const totalQuantity = filtered.reduce((sum, entry) => sum + Number(entry.quantity || 0), 0);
  const averageUnitCost = totalQuantity > 0 ? totalValue / totalQuantity : 0;
  const closedPeriods = filtered.filter((entry) => entry.isPeriodClosed).length;
  const openPeriods = filtered.length - closedPeriods;
  const valuationDateCount = new Set(filtered.map((entry) => entry.valuationDate).filter(Boolean)).size;
  const activeMethods = new Set(filtered.map((entry) => entry.method).filter(Boolean)).size;

  const methodMix = useMemo(() => {
    const byMethod = filtered.reduce((accumulator, entry) => {
      const key = entry.method || "weighted_average";

      if (!accumulator[key]) {
        accumulator[key] = {
          method: key,
          methodLabel: entry.methodLabel || key,
          rowCount: 0,
          totalQuantity: 0,
          totalValue: 0,
          closedPeriods: 0,
        };
      }

      accumulator[key].rowCount += 1;
      accumulator[key].totalQuantity += Number(entry.quantity || 0);
      accumulator[key].totalValue += Number(entry.totalValue || 0);
      accumulator[key].closedPeriods += entry.isPeriodClosed ? 1 : 0;

      return accumulator;
    }, {});

    return Object.values(byMethod)
      .sort((left, right) => right.totalValue - left.totalValue || right.rowCount - left.rowCount)
      .slice(0, 4);
  }, [filtered]);

  const sectorPulse = useMemo(() => {
    const bySector = filtered.reduce((accumulator, entry) => {
      const key = entry.sectorId || entry.sectorName;

      if (!accumulator[key]) {
        accumulator[key] = {
          sectorName: entry.sectorName,
          rowCount: 0,
          totalQuantity: 0,
          totalValue: 0,
        };
      }

      accumulator[key].rowCount += 1;
      accumulator[key].totalQuantity += Number(entry.quantity || 0);
      accumulator[key].totalValue += Number(entry.totalValue || 0);

      return accumulator;
    }, {});

    return Object.values(bySector)
      .sort((left, right) => right.totalValue - left.totalValue || right.totalQuantity - left.totalQuantity)
      .slice(0, 4);
  }, [filtered]);

  const leadingValuation = useMemo(() => {
    return [...filtered]
      .sort((left, right) => Number(right.totalValue || 0) - Number(left.totalValue || 0) || Number(right.quantity || 0) - Number(left.quantity || 0))[0] || null;
  }, [filtered]);

  const latestValuationDate = filtered[0]?.valuationDate || valuations[0]?.valuationDate || "No valuation date";
  const topMethod = methodMix[0] || null;
  const leadingSector = sectorPulse[0] || null;

  const columns = [
    { name: "Date", selector: (row) => row.valuationDate, sortable: true, width: "110px" },
    {
      name: "Valuation",
      selector: (row) => buildValuationIdentifier(row),
      sortable: true,
      grow: 1.45,
      cell: (row) => printView.renderIdentifierButton({
        ...row,
        code: buildValuationIdentifier(row),
        id: row.id || buildValuationIdentifier(row),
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
          <p className="mt-0.5 truncate text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">{row.sku}</p>
        </div>
      ),
    },
    { name: "Sector", selector: (row) => row.sectorName, sortable: true, width: "120px" },
    {
      name: "Method",
      selector: (row) => row.methodLabel,
      sortable: true,
      width: "135px",
      cell: (row) => (
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${getMethodClassName(row.method)}`}>
          {row.methodLabel}
        </span>
      ),
    },
    {
      name: "Qty",
      selector: (row) => row.quantity,
      sortable: true,
      right: true,
      width: "90px",
      cell: (row) => <span className="font-medium text-slate-800 dark:text-slate-100">{formatNumber(row.quantity)}</span>,
    },
    {
      name: "Unit Cost",
      selector: (row) => row.unitCost,
      sortable: true,
      right: true,
      width: "120px",
      cell: (row) => <span>{formatCurrency(row.unitCost)}</span>,
    },
    {
      name: "Total Value",
      selector: (row) => row.totalValue,
      sortable: true,
      right: true,
      width: "130px",
      cell: (row) => <span className="font-medium">{formatCurrency(row.totalValue)}</span>,
    },
    {
      name: "Period",
      width: "110px",
      cell: (row) => (
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${row.isPeriodClosed ? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"}`}>
          {row.isPeriodClosed ? "Closed" : "Open"}
        </span>
      ),
    },
  ];

  const handleCalculate = async () => {
    if (!canAdjust) {
      toast.error("You do not have permission to calculate stock valuation.");
      return;
    }

    setActionLoading(true);
    try {
      await valuationServiceRef.current.calculate(calculationForm);
      toast.success("Stock valuation calculated successfully.");
      await loadData({ showLoading: false });
    } catch (error) {
      toast.error(valuationServiceRef.current.getErrorMessage(error, "Failed to calculate stock valuation."));
    } finally {
      setActionLoading(false);
    }
  };

  const handleClosePeriod = async () => {
    if (!canAdjust) {
      toast.error("You do not have permission to close valuation periods.");
      return;
    }

    setActionLoading(true);
    try {
      await valuationServiceRef.current.closePeriod(closeForm);
      toast.success("Valuation period closed successfully.");
      await loadData({ showLoading: false });
    } catch (error) {
      toast.error(valuationServiceRef.current.getErrorMessage(error, "Failed to close valuation period."));
    } finally {
      setActionLoading(false);
    }
  };

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Stock valuation access required"
        message="This account does not have stock read permission, so stock valuation is hidden."
      />
    );
  }

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader title="Stock Valuation" subtitle="Live cost valuation by product and sector">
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
          onClick={syncValuationSections}
          disabled={loading || dataSyncing || actionLoading}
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
          documentType="stock_valuation_summary_report"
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
                <div className="inline-flex rounded-full bg-sky-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-700 dark:bg-sky-900/30 dark:text-sky-300">
                  Valuation index
                </div>
                <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                  Stock valuation at a glance
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Compact cost visibility for live valuation methods, closed periods, and the current product-sector value concentration.
                </p>
              </div>

              <div className="flex items-start gap-3 lg:justify-end">
                <div className="flex flex-wrap gap-2 lg:max-w-[360px] lg:justify-end">
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {formatNumber(totalRows)} server rows
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {valuationDateCount} valuation day{valuationDateCount === 1 ? "" : "s"}
                  </span>
                </div>
                <ScmSectionSyncButton
                  onClick={syncValuationSections}
                  syncing={loading || dataSyncing || actionLoading}
                  disabled={loading || dataSyncing || actionLoading}
                  label="Sync valuation index"
                />
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/90 p-3.5 dark:border-slate-700/70 dark:bg-slate-950/40">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Loaded rows</p>
                <div className="mt-1.5 text-2xl font-black text-slate-900 dark:text-white">{formatNumber(filtered.length)}</div>
                <p className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-300">The current server page after backend valuation filters.</p>
              </div>

              <div className="rounded-[20px] border border-indigo-200/80 bg-indigo-50/90 p-3.5 dark:border-indigo-900/40 dark:bg-indigo-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-700 dark:text-indigo-300">Value in scope</p>
                <div className="mt-1.5 text-2xl font-black text-indigo-950 dark:text-indigo-100">{formatCurrency(totalValue)}</div>
                <p className="mt-1.5 text-xs leading-5 text-indigo-900/80 dark:text-indigo-100/80">Total valuation value inside the active filter horizon.</p>
              </div>

              <div className="rounded-[20px] border border-cyan-200/80 bg-cyan-50/90 p-3.5 dark:border-cyan-900/40 dark:bg-cyan-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Qty in scope</p>
                <div className="mt-1.5 text-2xl font-black text-cyan-950 dark:text-cyan-100">{formatNumber(totalQuantity)}</div>
                <p className="mt-1.5 text-xs leading-5 text-cyan-900/80 dark:text-cyan-100/80">Live valuation quantity across the filtered rows on the page.</p>
              </div>

              <div className="rounded-[20px] border border-emerald-200/80 bg-emerald-50/90 p-3.5 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Avg unit cost</p>
                <div className="mt-1.5 text-2xl font-black text-emerald-950 dark:text-emerald-100">{formatCurrency(averageUnitCost)}</div>
                <p className="mt-1.5 text-xs leading-5 text-emerald-900/80 dark:text-emerald-100/80">Weighted by the quantity currently rendered in the active scope.</p>
              </div>

              <div className="rounded-[20px] border border-amber-200/80 bg-amber-50/90 p-3.5 dark:border-amber-900/40 dark:bg-amber-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Top method</p>
                <div className="mt-1.5 text-lg font-black text-amber-950 dark:text-amber-100">{topMethod ? topMethod.methodLabel : "No method mix"}</div>
                <p className="mt-1.5 text-xs leading-5 text-amber-900/80 dark:text-amber-100/80">
                  {topMethod ? `${formatCurrency(topMethod.totalValue)} across ${formatNumber(topMethod.rowCount)} rows.` : "No valuation rows are available for the active filters."}
                </p>
              </div>
            </div>

            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/90 p-3.5 dark:border-slate-700/70 dark:bg-slate-950/40">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Lead valuation</p>
                <div className="mt-1.5 text-lg font-black text-slate-900 dark:text-white">{leadingValuation ? buildValuationIdentifier(leadingValuation) : "No valuation in scope"}</div>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                  {leadingValuation ? `${leadingValuation.productName} in ${leadingValuation.sectorName}` : "No valuation rows are available in the current scope."}
                </p>
              </div>

              <div className="rounded-[20px] border border-rose-200/80 bg-rose-50/90 p-3.5 dark:border-rose-900/40 dark:bg-rose-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-rose-700 dark:text-rose-300">Period state</p>
                <div className="mt-1.5 text-lg font-black text-rose-950 dark:text-rose-100">{formatNumber(closedPeriods)} closed / {formatNumber(openPeriods)} open</div>
                <p className="mt-1.5 text-sm text-rose-900/80 dark:text-rose-100/80">Latest valuation day: {latestValuationDate}</p>
              </div>
            </div>
          </section>

          <ScmFilterBar
            title="Valuation filters"
            description="Use search, sector, method, period state, and date horizon to narrow the server-paged valuation rows."
            onReset={() => {
              setSearch("");
              setSectorFilter("");
              setMethodFilter("");
              setPeriodFilter("");
              setStartDate("");
              setEndDate("");
              setPage(1);
            }}
            onSync={syncValuationSections}
            syncing={loading || dataSyncing}
            syncDisabled={loading || dataSyncing || actionLoading}
            syncLabel="Sync valuation filters"
          >
            <div className="min-w-0">
              <label htmlFor="stockValuationSearch" className={FILTER_LABEL_CLASSNAME}>Search</label>
              <input
                id="stockValuationSearch"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search product, SKU, sector, method, or date..."
                className={FILTER_CONTROL_CLASSNAME}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="stockValuationSectorFilter" className={FILTER_LABEL_CLASSNAME}>Sector</label>
              <ScmSearchableSelect
                inputId="stockValuationSectorFilter"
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
              <label htmlFor="stockValuationMethodFilter" className={FILTER_LABEL_CLASSNAME}>Method</label>
              <ScmSearchableSelect
                inputId="stockValuationMethodFilter"
                value={methodFilter}
                onChange={(value) => {
                  setMethodFilter(value);
                  setPage(1);
                }}
                options={METHOD_OPTIONS}
                placeholder="All methods"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="stockValuationPeriodFilter" className={FILTER_LABEL_CLASSNAME}>Period state</label>
              <ScmSearchableSelect
                inputId="stockValuationPeriodFilter"
                value={periodFilter}
                onChange={(value) => {
                  setPeriodFilter(value);
                  setPage(1);
                }}
                options={PERIOD_FILTER_OPTIONS}
                placeholder="All period states"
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
              startLabel="Valuation from"
              endLabel="Valuation to"
              startId="stockValuationStartDate"
              endId="stockValuationEndDate"
            />
          </ScmFilterBar>

          <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.55fr)_340px]">
            <div className="min-w-0">
              <ScmDataTable
                title="Valuation table"
                description="Server-paged valuation rows by date, product, method, quantity, and current period state."
                columns={columns}
                data={filtered}
                loading={loading}
                onSync={syncValuationSections}
                syncing={loading || dataSyncing}
                syncDisabled={loading || dataSyncing || actionLoading}
                syncLabel="Sync valuation table"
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
                  <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">Valuation side rail</h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">A compact snapshot of method mix, sector concentration, and the live valuation action queue.</p>
                </div>
                <ScmSectionSyncButton
                  onClick={syncValuationSections}
                  syncing={loading || dataSyncing || actionLoading}
                  disabled={loading || dataSyncing || actionLoading}
                  label="Sync valuation context"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-2">
                <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Latest day</p>
                  <div className="mt-1.5 text-base font-black text-slate-900 dark:text-white">{latestValuationDate}</div>
                  <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">{valuationDateCount} active valuation day{valuationDateCount === 1 ? "" : "s"}</p>
                </div>

                <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Methods in scope</p>
                  <div className="mt-1.5 text-base font-black text-emerald-950 dark:text-emerald-100">{formatNumber(activeMethods)}</div>
                  <p className="mt-1 text-xs leading-5 text-emerald-900/80 dark:text-emerald-100/80">Distinct valuation methods across the current rows.</p>
                </div>

                <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Lead sector</p>
                  <div className="mt-1.5 text-base font-black text-cyan-950 dark:text-cyan-100">{leadingSector ? leadingSector.sectorName : "No sector pulse"}</div>
                  <p className="mt-1 text-xs leading-5 text-cyan-900/80 dark:text-cyan-100/80">{leadingSector ? `${formatCurrency(leadingSector.totalValue)} in scope.` : "No sector rows are available."}</p>
                </div>

                <div className="rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Closed periods</p>
                  <div className="mt-1.5 text-base font-black text-amber-950 dark:text-amber-100">{formatNumber(closedPeriods)}</div>
                  <p className="mt-1 text-xs leading-5 text-amber-900/80 dark:text-amber-100/80">{formatNumber(openPeriods)} valuations remain open in the active view.</p>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Method mix</p>
                  <div className="mt-3 space-y-2.5">
                    {methodMix.length === 0 ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400">No valuation method mix is available for the active scope.</p>
                    ) : methodMix.map((item) => (
                      <div key={item.method} className="rounded-2xl border border-slate-200/70 bg-white/80 p-3 dark:border-slate-700/70 dark:bg-slate-950/35">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold text-slate-900 dark:text-white">{item.methodLabel}</p>
                            <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">{formatNumber(item.rowCount)} rows</p>
                          </div>
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${getMethodClassName(item.method)}`}>
                            {item.methodLabel}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-300">
                          <span>Qty: {formatNumber(item.totalQuantity)}</span>
                          <span>Value: {formatCurrency(item.totalValue)}</span>
                          <span>Closed: {formatNumber(item.closedPeriods)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Calculate valuation</p>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Run a live valuation refresh for a chosen product, sector, and method.</p>
                    </div>
                    {!canAdjust && <span className="rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">Read only</span>}
                  </div>

                  <div className="mt-3 grid gap-3">
                    <div className="min-w-0">
                      <label htmlFor="valuationActionProduct" className={FILTER_LABEL_CLASSNAME}>Product</label>
                      <select id="valuationActionProduct" value={calculationForm.productId} onChange={(event) => setCalculationForm((current) => ({ ...current, productId: event.target.value }))} className={FILTER_CONTROL_CLASSNAME}>
                        <option value="">Select product</option>
                        {productOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label htmlFor="valuationActionSector" className={FILTER_LABEL_CLASSNAME}>Sector</label>
                      <select id="valuationActionSector" value={calculationForm.sectorId} onChange={(event) => setCalculationForm((current) => ({ ...current, sectorId: event.target.value }))} className={FILTER_CONTROL_CLASSNAME}>
                        <option value="">Select sector</option>
                        {sectorOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="min-w-0">
                        <label htmlFor="valuationActionMethod" className={FILTER_LABEL_CLASSNAME}>Method</label>
                        <select id="valuationActionMethod" value={calculationForm.method} onChange={(event) => setCalculationForm((current) => ({ ...current, method: event.target.value }))} className={FILTER_CONTROL_CLASSNAME}>
                          {METHOD_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                      </div>
                      <div className="min-w-0">
                        <label htmlFor="valuationActionDate" className={FILTER_LABEL_CLASSNAME}>Valuation date</label>
                        <input id="valuationActionDate" type="date" value={calculationForm.date} onChange={(event) => setCalculationForm((current) => ({ ...current, date: event.target.value }))} className={FILTER_CONTROL_CLASSNAME} />
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex justify-end">
                    <ScmActionButton
                      icon="heroicons:calculator"
                      label={actionLoading ? "Processing..." : "Calculate"}
                      onClick={handleCalculate}
                      disabled={!canAdjust || actionLoading || !calculationForm.productId || !calculationForm.sectorId}
                    />
                  </div>
                </div>

                <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Close period</p>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Lock a valuation period after the live numbers are reviewed and accepted.</p>
                    </div>
                    {!canAdjust && <span className="rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">Read only</span>}
                  </div>

                  <div className="mt-3 grid gap-3">
                    <div className="min-w-0">
                      <label htmlFor="valuationCloseProduct" className={FILTER_LABEL_CLASSNAME}>Product</label>
                      <select id="valuationCloseProduct" value={closeForm.productId} onChange={(event) => setCloseForm((current) => ({ ...current, productId: event.target.value }))} className={FILTER_CONTROL_CLASSNAME}>
                        <option value="">Select product</option>
                        {productOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label htmlFor="valuationCloseSector" className={FILTER_LABEL_CLASSNAME}>Sector</label>
                      <select id="valuationCloseSector" value={closeForm.sectorId} onChange={(event) => setCloseForm((current) => ({ ...current, sectorId: event.target.value }))} className={FILTER_CONTROL_CLASSNAME}>
                        <option value="">Select sector</option>
                        {sectorOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label htmlFor="valuationClosePeriodEnd" className={FILTER_LABEL_CLASSNAME}>Period end</label>
                      <input id="valuationClosePeriodEnd" type="date" value={closeForm.periodEnd} onChange={(event) => setCloseForm((current) => ({ ...current, periodEnd: event.target.value }))} className={FILTER_CONTROL_CLASSNAME} />
                    </div>
                  </div>

                  <div className="mt-3 flex justify-end">
                    <ScmActionButton
                      icon="heroicons:lock-closed"
                      label={actionLoading ? "Processing..." : "Close Period"}
                      variant="secondary"
                      onClick={handleClosePeriod}
                      disabled={!canAdjust || actionLoading || !closeForm.productId || !closeForm.sectorId || !closeForm.periodEnd}
                    />
                  </div>
                </div>
              </div>
            </section>
          </div>
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="stock_valuation_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
        visibleColumnLabels={printView.visibleColumnLabels}
      />
    </div>
  );
}
