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
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import StockLedgerService from "@/services/StockLedgerService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import Tooltip from "@/components/ui/Tooltip";
import { formatUomLabel } from "@/utils/uomUtils";
import {
  filterSectorOptionsByAccess,
  isSectorAccessBypass,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

const FILTER_LABEL_CLASSNAME =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";
const FILTER_CONTROL_CLASSNAME =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

const STATIC_TRANSACTION_TYPE_OPTIONS = [
  { value: "grn", label: "GRN" },
  { value: "grn_adjust_in", label: "GRN Adjust In" },
  { value: "issue", label: "Issue" },
  { value: "transfer", label: "Transfer" },
  { value: "transfer_in", label: "Transfer In" },
  { value: "transfer_out", label: "Transfer Out" },
  { value: "return", label: "Return" },
  { value: "return_in", label: "Return In" },
  { value: "return_out", label: "Return Out" },
  { value: "return_out_reversal", label: "Return Out Reversal" },
  { value: "qc_failed_in", label: "QC Failed In" },
  {
    value: "vendor_return_replacement_in",
    label: "Vendor Return Replacement In",
  },
  { value: "adjustment", label: "Adjustment" },
  { value: "adjustment_in", label: "Adjustment In" },
  { value: "adjustment_out", label: "Adjustment Out" },
  { value: "production_in", label: "Production In" },
  { value: "production_out", label: "Production Out" },
  { value: "wastage", label: "Wastage" },
];

const TRANSACTION_TYPE_STYLES = {
  grn: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  grn_adjust_in:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  issue: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  transfer: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  transfer_in:
    "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300",
  transfer_out: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
  return:
    "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  return_in: "bg-lime-100 text-lime-700 dark:bg-lime-900/30 dark:text-lime-300",
  return_out:
    "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300",
  return_out_reversal:
    "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  qc_failed_in:
    "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
  vendor_return_replacement_in:
    "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300",
  adjustment:
    "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
  adjustment_in:
    "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/30 dark:text-fuchsia-300",
  adjustment_out:
    "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  production_in:
    "bg-lime-100 text-lime-700 dark:bg-lime-900/30 dark:text-lime-300",
  production_out:
    "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300",
  wastage: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300",
  opening_balance:
    "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300",
};

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function formatCurrency(value) {
  return `৳${formatNumber(value)}`;
}

function formatTypeLabel(value) {
  return String(value || "unknown")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getTransactionTypeClassName(value) {
  return (
    TRANSACTION_TYPE_STYLES[value] ||
    "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
  );
}

function buildLedgerIdentifier(row = {}) {
  return (
    row?.referenceNo ||
    `${row?.documentType || "LEDGER"}-${row?.documentId || row?.id || "ENTRY"}`
  );
}

// Reads the counterpart sector for transfer rows regardless of whether the
// service passes StockLedgerResource's nested `linkedSector` object straight
// through, or flattens it (linkedSectorName / linkedSectorDirection) like it
// does for the other relations on this row.
function resolveLinkedSector(row = {}) {
  if (row?.linkedSector && typeof row.linkedSector === "object") {
    const { name, direction } = row.linkedSector;
    return name ? { name, direction } : null;
  }

  if (row?.linkedSectorName) {
    return { name: row.linkedSectorName, direction: row.linkedSectorDirection };
  }

  return null;
}

// Height of the ledger grid's scroll area; rows scroll inside it and the
// header row stays sticky. Pagination stays below the box.
const LEDGER_TABLE_SCROLL_HEIGHT = "750px";

export default function StockLedger() {
  const { user } = useSelector((state) => state.auth);
  const ledgerServiceRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [searchRevision, setSearchRevision] = useState(0);
  const [filterSyncing, setFilterSyncing] = useState(false);
  const [entries, setEntries] = useState([]);
  const [dailyMovements, setDailyMovements] = useState([]);
  const [openingBalance, setOpeningBalance] = useState(null);
  // good / used / quarantine / recheck split, only when product + sector are set
  const [stockBreakdown, setStockBreakdown] = useState(null);
  // present stock per `${productId}:${sectorId}` from the stock API
  const [stockByPair, setStockByPair] = useState({});
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [subCategoryFilter, setSubCategoryFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [skuFilter, setSkuFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [filters, setFilters] = useState({
    sector: "",
    category: "",
    subCategory: "",
    product: "",
    sku: "",
    type: "",
    dateFrom: "",
    dateTo: "",
  });

  const [draftFilters, setDraftFilters] = useState({
    sector: "",
    category: "",
    subCategory: "",
    product: "",
    sku: "",
    type: "",
    dateFrom: "",
    dateTo: "",
  });

  const { fetchData, sectorData, categoryData, subCategoryData, productData } =
    useGlobalData();

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.stockManagement.read],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.stockManagement.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("stock_ledger_summary_report", {
    canPrint,
    buildListParams: () => ({
      transactionType: typeFilter || undefined,
      sectorId: sectorFilter || undefined,
      categoryId: categoryFilter || undefined,
      subcategoryId: subCategoryFilter || undefined,
      productId: productFilter || undefined,
      sku: skuFilter || undefined,
      startDate: dateFrom || undefined,
      endDate: dateTo || undefined,
      search: search || undefined,
    }),
    fetchListPage: ({ page, limit, ...filters }) =>
      ledgerServiceRef.current.getAll({
        ...filters,
        page,
        per_page: limit,
      }),
  });

  if (!ledgerServiceRef.current) {
    ledgerServiceRef.current = new StockLedgerService();
  }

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

  // Load global data slices on mount just like VendorFilter
  useEffect(() => {
    fetchData("sectors");
    fetchData("categories");
    fetchData("subCategories");
    fetchData("products");
  }, [fetchData]);

  // Synchronize global data slices when filter bar sync button is triggered
  const handleSyncFilters = async () => {
    setFilterSyncing(true);
    try {
      await Promise.all([
        fetchData("sectors", { force: true }),
        fetchData("categories", { force: true }),
        fetchData("subCategories", { force: true }),
        fetchData("products", { force: true }),
      ]);
    } catch (error) {
      console.error("Failed to sync filter dropdown options:", error);
    } finally {
      setFilterSyncing(false);
    }
  };

  const loadLedgerData = async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }

    try {
      const [entryResponse, movementResponse] = await Promise.all([
        ledgerServiceRef.current.getAll({
          page,
          per_page: perPage,
          transactionType: typeFilter || undefined,
          sectorId: sectorFilter || undefined,
          categoryId: categoryFilter || undefined,
          subcategoryId: subCategoryFilter || undefined,
          productId: productFilter || undefined,
          sku: skuFilter || undefined,
          startDate: dateFrom || undefined,
          endDate: dateTo || undefined,
          search: search || undefined,
        }),
        ledgerServiceRef.current.getDailyMovements({
          transactionType: typeFilter || undefined,
          startDate: dateFrom || undefined,
          endDate: dateTo || undefined,
        }),
      ]);

      // The Stock Ledger API already includes each product-sector's liveStockTotal
      // through StockLedgerService::presentStockSubquery(). Reuse that value.
      // Do not fan out one current-snapshot HTTP request per product/sector:
      // it causes 429 rate limits on live hosting with large ledger pages.
      const nextStockByPair = {};
      (entryResponse.items || []).forEach((row) => {
        if (
          row.productId == null ||
          row.sectorId == null ||
          row.stockBalance == null ||
          !Number.isFinite(Number(row.stockBalance))
        ) {
          return;
        }
        nextStockByPair[`${row.productId}:${row.sectorId}`] = Number(
          row.stockBalance,
        );
      });
      setStockByPair(nextStockByPair);

      setEntries(entryResponse.items || []);
      setTotalRows(
        resolveServerPaginationTotal({
          meta: entryResponse.meta,
          summary: entryResponse.summary,
          items: entryResponse.items ?? entryResponse.data ?? [],
        }),
      );
      setDailyMovements(movementResponse || []);
      setOpeningBalance(entryResponse.openingBalance || null);
      setStockBreakdown(entryResponse.stockBreakdown || null);
    } catch (error) {
      toast.error(
        ledgerServiceRef.current.getErrorMessage(
          error,
          "Failed to load stock ledger.",
        ),
      );
      setEntries([]);
      setStockByPair({});
      setDailyMovements([]);
      setTotalRows(0);
      setOpeningBalance(null);
      setStockBreakdown(null);
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  const syncLedgerSections = async () => {
    setTableSyncing(true);
    try {
      await loadLedgerData({ showLoading: false });
    } finally {
      setTableSyncing(false);
    }
  };

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return undefined;
    }

    loadLedgerData();

    return undefined;
  }, [
    canRead,
    // dateFrom,
    // dateTo,
    page,
    perPage,
    searchRevision,
    // search,
    // typeFilter,
    // sectorFilter,
    // categoryFilter,
    // subCategoryFilter,
    // productFilter,
    // skuFilter,
  ]);

  // opening balance = stock - total in + total out (per product+sector, from
  // the stock API); Total Balance = opening balance + running in/out to that
  // row. Falls back to the backend figures if the stock API call failed.
  const filtered = useMemo(() => {
    return entries.map((row) => {
      // Quarantine / recheck balance: same idea as Total Balance, but on the
      // held pools only (live held stock - all-time held in/out + running).
      const heldBalance =
        row.liveHeldTotal != null &&
        row.heldLedgerTotalQty != null &&
        row.heldRunningQty != null
          ? row.liveHeldTotal - row.heldLedgerTotalQty + row.heldRunningQty
          : null;

      // Repair balance (stockPool "in_repair"), same formula.
      const repairBalance =
        row.liveRepairTotal != null &&
        row.repairLedgerTotalQty != null &&
        row.repairRunningQty != null
          ? row.liveRepairTotal -
            row.repairLedgerTotalQty +
            row.repairRunningQty
          : null;

      // Used stock balance (custody / used condition) — a subset of Total
      // Balance, same formula as the held / repair balances.
      const usedBalance =
        row.liveUsedTotal != null &&
        row.usedLedgerTotalQty != null &&
        row.usedRunningQty != null
          ? row.liveUsedTotal - row.usedLedgerTotalQty + row.usedRunningQty
          : null;

      const stock = stockByPair[`${row.productId}:${row.sectorId}`];
      if (
        stock === undefined ||
        row.runningQty === null ||
        row.ledgerTotalQty === null
      ) {
        const fallbackTotal = row.totalBalance ?? row.balanceQty;
        return {
          ...row,
          heldBalance,
          repairBalance,
          usedBalance,
          goodBalance:
            usedBalance === null || fallbackTotal == null
              ? null
              : fallbackTotal - usedBalance,
        };
      }

      const opening = stock - row.ledgerTotalQty;
      const totalBalance = opening + row.runningQty;
      return {
        ...row,
        heldBalance,
        repairBalance,
        usedBalance,
        goodBalance: usedBalance === null ? null : totalBalance - usedBalance,
        impliedOpening: opening,
        totalBalance,
        stockBalance: stock,
        stockBalanceComparable: true,
        inSync: null,
      };
    });
  }, [entries, stockByPair]);

  const sectorOptions = useMemo(() => {
    // Prefer GlobalData getSectorFilterList (Stage A); do not expand via unscoped rows.
    return filterSectorOptionsByAccess(
      (sectorData || []).map((s) => ({
        value: s.value ?? s.id,
        label: s.label ?? s.name,
        storeType: s.storeType,
      })),
      user,
    );
  }, [sectorData, user]);

  const sectorPlaceholder = isSectorAccessBypass(user)
    ? "All sectors"
    : "All my sectors";

  const categoryOptions = useMemo(() => {
    return (categoryData || []).map((c) => ({
      value: c.value ?? c.id,
      label: c.label ?? c.name,
    }));
  }, [categoryData]);

  const subCategoryOptions = useMemo(() => {
    return (subCategoryData || []).map((c) => ({
      value: String(c.value ?? c.id),
      label:
        c.label ??
        c.name ??
        c.subCategoryName ??
        c.nameEn ??
        `Subcategory ${c.id}`,
      categoryId: c.categoryId,
    }));
  }, [subCategoryData]);

  const productOptions = useMemo(() => {
    return (productData || []).map((p) => {
      const value = p.value ?? p.id;
      const productName = p.label ?? p.name ?? p.productName ?? "Product";
      // Human-readable unique product code (e.g. "P266416") — distinct
      // from `value`, which is the internal numeric id.
      const productCode = p.productId ?? value;
      return {
        value,
        label: `${productName}  |  ID: ${productCode}`,
        productName,
        productIdLabel: productCode,
        categoryId: p.categoryId,
        subCategoryId: p.subCategoryId,
      };
    });
  }, [productData]);

  const filteredSubCategories = useMemo(() => {
    if (!categoryFilter) return subCategoryOptions;

    return subCategoryOptions.filter(
      (item) => String(item.categoryId) === String(categoryFilter),
    );
  }, [subCategoryOptions, categoryFilter]);

  const filteredProducts = useMemo(() => {
    let data = productOptions;

    if (categoryFilter) {
      data = data.filter(
        (p) => String(p.categoryId) === String(categoryFilter),
      );
    }

    if (subCategoryFilter) {
      data = data.filter(
        (p) => String(p.subCategoryId) === String(subCategoryFilter),
      );
    }

    return data;
  }, [productOptions, categoryFilter, subCategoryFilter]);

  const typeOptions = useMemo(() => {
    const optionMap = new Map(
      STATIC_TRANSACTION_TYPE_OPTIONS.map((option) => [option.value, option]),
    );

    [...entries, ...dailyMovements].forEach((record) => {
      const value = record?.transactionType;
      if (!value || optionMap.has(value)) {
        return;
      }

      optionMap.set(value, {
        value,
        label: record?.transactionTypeLabel || formatTypeLabel(value),
      });
    });

    return [...optionMap.values()];
  }, [dailyMovements, entries]);

  // Fully derived in the frontend on every render from whatever the API
  // last returned for the current filters — never a fixed/static row.
  // Re-runs whenever the opening balance, the product/sector filters, or
  // the lookup lists change, so it always reflects what's on screen.
  const openingBalanceRow = useMemo(() => {
    if (!openingBalance) {
      return null;
    }

    const productLabel = productFilter
      ? productOptions.find((p) => String(p.value) === String(productFilter))
          ?.productName || "Selected product"
      : "All products";

    const sectorLabel = sectorFilter
      ? sectorOptions.find((s) => String(s.value) === String(sectorFilter))
          ?.label || "Selected sector"
      : "All sectors";

    // Same formula for the range's opening row when one product + sector is
    // selected: stock - total in/out + in/out before the start date.
    const pairStock = stockByPair[`${productFilter}:${sectorFilter}`];
    const rangeOpeningQty =
      productFilter &&
      sectorFilter &&
      pairStock !== undefined &&
      openingBalance.netTotal !== null &&
      openingBalance.netBefore !== null
        ? pairStock - openingBalance.netTotal + openingBalance.netBefore
        : openingBalance.balanceQty;

    return {
      id: "opening-balance",
      isOpeningBalance: true,
      date: openingBalance.asOf,
      transactionType: "opening_balance",
      transactionTypeLabel: "Opening Balance",
      referenceNo: "Opening Balance",
      productName: productLabel,
      sku: sectorLabel,
      sectorName: sectorLabel,
      inQty: null,
      outQty: null,
      balanceQty: rangeOpeningQty,
      heldBalance: openingBalance.heldBalanceQty ?? null,
      repairBalance: openingBalance.repairBalanceQty ?? null,
      balanceValue: openingBalance.balanceValue,
      totalCost: null,
      stockBalance: null,
      inSync: null,
      mixedProducts: openingBalance.mixedProducts,
    };
  }, [
    openingBalance,
    productFilter,
    sectorFilter,
    productOptions,
    sectorOptions,
    stockByPair,
  ]);

  // The opening balance is a running total carried in from before the
  // earliest visible transaction. The ledger's backend order is always
  // "transactionDate desc, id desc" (newest first, not user-sortable), so
  // that earliest transaction only ever sits at the bottom of the LAST
  // page — injecting the row on any earlier page would misplace it.
  const isLastPage = totalRows === 0 || page * perPage >= totalRows;

  const tableRows = useMemo(() => {
    if (!openingBalanceRow || !isLastPage) {
      return filtered;
    }

    return [...filtered, openingBalanceRow];
  }, [filtered, openingBalanceRow, isLastPage]);

  const loadedRowsCount = filtered.length;
  const activeDays = new Set(
    dailyMovements.map((record) => record.date).filter(Boolean),
  ).size;
  const windowInQty = dailyMovements.reduce(
    (sum, record) => sum + Number(record.totalIn || 0),
    0,
  );
  const windowOutQty = dailyMovements.reduce(
    (sum, record) => sum + Number(record.totalOut || 0),
    0,
  );
  const windowValue = dailyMovements.reduce(
    (sum, record) => sum + Number(record.totalValue || 0),
    0,
  );
  const latestEntry = filtered[0] || entries[0] || null;
  const latestReferenceLabel = latestEntry
    ? buildLedgerIdentifier(latestEntry)
    : "No reference in scope";
  const latestMovementDay =
    dailyMovements[0]?.date || latestEntry?.date || "No movement date";

  const movementMix = useMemo(() => {
    const byType = dailyMovements.reduce((accumulator, record) => {
      const key = record.transactionType || "unknown";

      if (!accumulator[key]) {
        accumulator[key] = {
          transactionType: key,
          transactionTypeLabel:
            record.transactionTypeLabel || formatTypeLabel(key),
          transactionCount: 0,
          totalIn: 0,
          totalOut: 0,
          totalValue: 0,
        };
      }

      accumulator[key].transactionCount += Number(record.transactionCount || 0);
      accumulator[key].totalIn += Number(record.totalIn || 0);
      accumulator[key].totalOut += Number(record.totalOut || 0);
      accumulator[key].totalValue += Number(record.totalValue || 0);

      return accumulator;
    }, {});

    return Object.values(byType)
      .sort(
        (left, right) =>
          right.transactionCount - left.transactionCount ||
          right.totalValue - left.totalValue,
      )
      .slice(0, 4);
  }, [dailyMovements]);

  const topMovementType = movementMix[0] || null;

  const columns = [
    {
      name: "Date",
      selector: (row) => row.date,
      sortable: true,
      width: "110px",
    },
    {
      name: "Movement",
      cell: (row) => (
        <div className="flex min-w-0 flex-col items-start gap-1 py-1">
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-medium ${getTransactionTypeClassName(row.transactionType)}`}
          >
            {row.transactionTypeLabel}
          </span>
          {row.batchNos ? (
            <span
              title={`Batch No: ${row.batchNos}`}
              className="max-w-full break-words text-[10px] leading-4 text-slate-500 dark:text-slate-400"
            >
              Batch: {row.batchNos}
            </span>
          ) : null}
        </div>
      ),
      sortable: true,
      width: "165px",
    },
    {
      name: "Reference",
      selector: (row) => row.referenceNo || buildLedgerIdentifier(row),
      sortable: true,
      grow: 1.3,
      cell: (row) =>
        row.isOpeningBalance ? (
          <span className="text-sm font-semibold italic text-indigo-700 dark:text-indigo-300">
            Opening Balance
          </span>
        ) : (
          printView.renderIdentifierButton({
            ...row,
            code: buildLedgerIdentifier(row),
            id: row.id || row.documentId || buildLedgerIdentifier(row),
          })
        ),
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
      name: "To / From",
      selector: (row) => resolveLinkedSector(row)?.name || "",
      sortable: false,
      width: "150px",
      cell: (row) => {
        const linked = resolveLinkedSector(row);

        if (!linked) {
          return <span className="text-slate-300 dark:text-slate-600">—</span>;
        }

        const isOutbound = linked.direction === "to";

        return (
          <span
            className={`inline-flex max-w-full items-center gap-1 truncate text-xs font-medium ${
              isOutbound
                ? "text-sky-700 dark:text-sky-300"
                : "text-cyan-700 dark:text-cyan-300"
            }`}
            title={`${isOutbound ? "Transferred to" : "Transferred from"} ${linked.name}`}
          >
            <span aria-hidden="true">{isOutbound ? "→" : "←"}</span>
            <span className="truncate">{linked.name}</span>
          </span>
        );
      },
    },
    {
      name: "In",
      selector: (row) => row.inQty,
      sortable: true,
      right: true,
      width: "95px",
      cell: (row) =>
        row.isOpeningBalance ? (
          <span className="text-slate-300 dark:text-slate-600">—</span>
        ) : (
          <span
            className={`text-base font-semibold ${
              row.isHeldPool || row.isRepairPool
                ? "text-amber-600 dark:text-amber-300"
                : "text-emerald-600 dark:text-emerald-300"
            }`}
            title={
              row.isHeldPool || row.isRepairPool
                ? "Quarantine / recheck / repair movement — not counted in Total Balance"
                : undefined
            }
          >
            {row.inQty > 0 ? `+${formatNumber(row.inQty)}` : "-"}
          </span>
        ),
    },
    {
      name: "Out",
      selector: (row) => row.outQty,
      sortable: true,
      right: true,
      width: "95px",
      cell: (row) =>
        row.isOpeningBalance ? (
          <span className="text-slate-300 dark:text-slate-600">—</span>
        ) : (
          <span
            className={`text-base font-semibold ${
              row.isHeldPool || row.isRepairPool
                ? "text-amber-600 dark:text-amber-300"
                : "text-rose-600 dark:text-rose-300"
            }`}
            title={
              row.isHeldPool || row.isRepairPool
                ? "Quarantine / recheck / repair movement — not counted in Total Balance"
                : undefined
            }
          >
            {row.outQty > 0 ? `-${formatNumber(row.outQty)}` : "-"}
          </span>
        ),
    },
    {
      name: "Value",
      selector: (row) =>
        row.isOpeningBalance ? row.balanceValue : row.totalCost,
      sortable: true,
      right: true,
      width: "120px",
      cell: (row) => (
        <span className="text-base font-semibold">
          {formatCurrency(
            row.isOpeningBalance ? row.balanceValue : row.totalCost,
          )}
        </span>
      ),
    },
    {
      name: "Total Balance",
      selector: (row) => row.totalBalance ?? row.balanceQty,
      sortable: true,
      right: true,
      width: "115px",
      cell: (row) => {
        const usingTotal =
          row.totalBalance !== null && row.totalBalance !== undefined;
        const value = row.isOpeningBalance
          ? row.balanceQty
          : usingTotal
            ? row.totalBalance
            : row.balanceQty;

        let tooltip;
        if (row.isOpeningBalance) {
          tooltip = row.mixedProducts
            ? "Spans multiple products with different units — quantity total is indicative only, use Value for a reliable figure"
            : undefined;
        } else if (usingTotal) {
          tooltip =
            "Total balance (good + used) — running sum of in/out for this product+sector, excluding quarantine / recheck / repair movements";
        } else {
          tooltip =
            "Ledger's own running balance (pool-scoped) — Total Balance wasn't available for this row";
        }

        return (
          <span
            className={`text-base font-semibold ${row.isOpeningBalance ? "text-indigo-700 dark:text-indigo-300" : "text-slate-800 dark:text-slate-100"}`}
            title={tooltip}
          >
            {formatNumber(value)}
            {row.isOpeningBalance && row.mixedProducts ? " *" : ""}
          </span>
        );
      },
    },
    {
      name: "Good",
      selector: (row) => row.goodBalance,
      sortable: true,
      right: true,
      width: "110px",
      cell: (row) => {
        if (
          row.isOpeningBalance ||
          row.goodBalance === null ||
          row.goodBalance === undefined
        ) {
          return <span className="text-slate-300 dark:text-slate-600">—</span>;
        }

        return (
          <span
            className="text-base font-semibold text-emerald-600 dark:text-emerald-300"
            title="Good stock after this row — Total Balance minus Used"
          >
            {formatNumber(row.goodBalance)}
          </span>
        );
      },
    },
    {
      name: "Used",
      selector: (row) => row.usedBalance,
      sortable: true,
      right: true,
      width: "110px",
      cell: (row) => {
        if (
          row.isOpeningBalance ||
          row.usedBalance === null ||
          row.usedBalance === undefined
        ) {
          return <span className="text-slate-300 dark:text-slate-600">—</span>;
        }

        return (
          <span
            className="text-base font-semibold text-sky-600 dark:text-sky-300"
            title="Used stock (in custody / in use) after this row — part of Total Balance"
          >
            {formatNumber(row.usedBalance)}
          </span>
        );
      },
    },
    {
      name: "Recheck",
      selector: (row) => row.heldBalance,
      sortable: true,
      right: true,
      width: "150px",
      cell: (row) => {
        if (row.heldBalance === null || row.heldBalance === undefined) {
          return <span className="text-slate-300 dark:text-slate-600">—</span>;
        }

        return (
          <span
            className={`text-base font-semibold ${
              row.isHeldPool
                ? "text-amber-700 dark:text-amber-300"
                : "text-slate-500 dark:text-slate-400"
            }`}
            title="Quarantine + recheck stock after this row — separate from Total Balance"
          >
            {formatNumber(row.heldBalance)}
          </span>
        );
      },
    },
    {
      name: "Repair",
      selector: (row) => row.repairBalance,
      sortable: true,
      right: true,
      width: "110px",
      cell: (row) => {
        if (row.repairBalance === null || row.repairBalance === undefined) {
          return <span className="text-slate-300 dark:text-slate-600">—</span>;
        }

        return (
          <span
            className={`text-base font-semibold ${
              row.isRepairPool
                ? "text-amber-700 dark:text-amber-300"
                : "text-slate-500 dark:text-slate-400"
            }`}
            title="Stock in repair after this row — separate from Total Balance"
          >
            {formatNumber(row.repairBalance)}
          </span>
        );
      },
    },
    {
      name: "Stock Balance",
      selector: (row) => row.stockBalance,
      sortable: true,
      right: true,
      width: "150px",
      cell: (row) => {
        if (row.stockBalance === null || row.stockBalance === undefined) {
          return <span className="text-slate-300 dark:text-slate-600">—</span>;
        }

        const synced = row.inSync !== false;

        return (
          <span
            className={`inline-flex items-center gap-1 text-base font-semibold ${
              synced
                ? "text-slate-800 dark:text-slate-100"
                : "text-rose-600 dark:text-rose-400"
            }`}
            title={
              synced
                ? "Present stock for this product + sector (same as Current Stock)"
                : `Out of sync — ledger's Total Balance is ${formatNumber(row.totalBalance ?? row.balanceQty)}, live stock total is ${formatNumber(row.stockBalance)}`
            }
          >
            {formatNumber(row.stockBalance)}
            {!synced && <span aria-hidden="true">⚠</span>}
          </span>
        );
      },
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Stock ledger access required"
        message="This account does not have stock read permission, so the movement ledger is hidden."
      />
    );
  }

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader
        title="Stock Ledger"
        subtitle="Detailed stock movement history"
      >
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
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
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="stock_ledger_summary_report"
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
                  Ledger index
                </div>
                <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                  Stock ledger at a glance
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Compact movement reporting for live stock in-flow, out-flow,
                  running balance, and the current transaction mix.
                </p>
              </div>

              <div className="flex items-start gap-3 lg:justify-end">
                <div className="flex flex-wrap gap-2 lg:max-w-[320px] lg:justify-end">
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {formatNumber(totalRows)} server rows
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {activeDays} active day{activeDays === 1 ? "" : "s"}
                  </span>
                </div>
                <ScmSectionSyncButton
                  onClick={syncLedgerSections}
                  syncing={loading || tableSyncing}
                  disabled={loading || tableSyncing}
                  label="Sync stock ledger index"
                />
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
              <div className="group relative min-w-0 rounded-[20px] border border-slate-200/80 bg-slate-50/90 p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-lg dark:border-slate-700/70 dark:bg-slate-950/40">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Loaded rows
                </p>

                <div className="mt-1.5 break-words text-xl font-black text-slate-900 dark:text-white">
                  {formatNumber(loadedRowsCount)}
                </div>

                <div className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 w-64 -translate-x-1/2 rounded-xl bg-slate-900 px-3 py-2 text-xs leading-5 text-white opacity-0 shadow-2xl transition-all duration-200 group-hover:opacity-100 dark:bg-slate-800">
                  The current server page after local search refinement.
                </div>
              </div>

              <div className="group relative min-w-0 rounded-[20px] border border-cyan-200/80 bg-cyan-50/90 p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-lg dark:border-cyan-900/40 dark:bg-cyan-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">
                  Window in
                </p>

                <div className="mt-1.5 break-words text-xl font-black text-cyan-950 dark:text-cyan-100">
                  {formatNumber(windowInQty)}
                </div>

                <div className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 w-64 -translate-x-1/2 rounded-xl bg-cyan-950 px-3 py-2 text-xs leading-5 text-white opacity-0 shadow-2xl transition-all duration-200 group-hover:opacity-100">
                  All incoming units inside the active ledger window.
                </div>
              </div>

              <div className="group relative min-w-0 rounded-[20px] border border-rose-200/80 bg-rose-50/90 p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-lg dark:border-rose-900/40 dark:bg-rose-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-rose-700 dark:text-rose-300">
                  Window out
                </p>

                <div className="mt-1.5 break-words text-xl font-black text-rose-950 dark:text-rose-100">
                  {formatNumber(windowOutQty)}
                </div>

                <div className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 w-64 -translate-x-1/2 rounded-xl bg-rose-950 px-3 py-2 text-xs leading-5 text-white opacity-0 shadow-2xl transition-all duration-200 group-hover:opacity-100">
                  All outgoing units across the filtered reporting window.
                </div>
              </div>

              <div className="group relative min-w-0 rounded-[20px] border border-indigo-200/80 bg-indigo-50/90 p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-lg dark:border-indigo-900/40 dark:bg-indigo-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-700 dark:text-indigo-300">
                  Movement value
                </p>

                <div className="mt-1.5 break-words text-xl font-black text-indigo-950 dark:text-indigo-100">
                  {formatCurrency(windowValue)}
                </div>

                <div className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 w-64 -translate-x-1/2 rounded-xl bg-indigo-950 px-3 py-2 text-xs leading-5 text-white opacity-0 shadow-2xl transition-all duration-200 group-hover:opacity-100">
                  Total ledger value recorded inside the active horizon.
                </div>
              </div>

              <div className="group relative min-w-0 rounded-[20px] border border-amber-200/80 bg-amber-50/90 p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-lg dark:border-amber-900/40 dark:bg-amber-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
                  Top movement
                </p>

                <div className="mt-1.5 break-words text-lg font-black text-amber-950 dark:text-amber-100">
                  {topMovementType
                    ? topMovementType.transactionTypeLabel
                    : "No movement mix"}
                </div>

                <div className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 w-72 -translate-x-1/2 rounded-xl bg-amber-950 px-3 py-2 text-xs leading-5 text-white opacity-0 shadow-2xl transition-all duration-200 group-hover:opacity-100">
                  {topMovementType
                    ? `${formatNumber(topMovementType.transactionCount)} transactions in the current window.`
                    : "No movement rows are available for the active filters."}
                </div>
              </div>

              <div className="min-w-0 rounded-[20px] border border-slate-200/80 bg-slate-50/90 p-3.5 dark:border-slate-700/70 dark:bg-slate-950/40">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Latest reference
                </p>
                <div className="mt-1.5 break-words text-lg font-black text-slate-900 dark:text-white">
                  {latestReferenceLabel}
                </div>
                <p className="mt-1.5 break-words text-xs leading-5 text-slate-600 dark:text-slate-300">
                  {latestEntry
                    ? `${latestEntry.productName} in ${latestEntry.sectorName}`
                    : "No movement rows are available in the current scope."}
                </p>
              </div>

              <div className="min-w-0 rounded-[20px] border border-emerald-200/80 bg-emerald-50/90 p-3.5 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
                  Balance snapshot
                </p>
                <div className="mt-1.5 break-words text-lg font-black text-emerald-950 dark:text-emerald-100">
                  {latestEntry
                    ? `${formatNumber(latestEntry.totalBalance ?? latestEntry.balanceQty)} ${formatUomLabel(latestEntry, "")}`.trim()
                    : "No balance snapshot"}
                </div>
                <p className="mt-1.5 break-words text-xs leading-5 text-emerald-900/80 dark:text-emerald-100/80">
                  Latest movement day: {latestMovementDay}
                </p>
              </div>
            </div>
          </section>

          <section className="min-w-0 rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="mb-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  Operational context
                </div>
                <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">
                  Ledger context
                </h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  A compact view of the strongest movement types in the current
                  window.
                </p>
              </div>
              <ScmSectionSyncButton
                onClick={syncLedgerSections}
                syncing={loading || tableSyncing}
                disabled={loading || tableSyncing}
                label="Sync ledger context"
              />
            </div>

            {productFilter && sectorFilter && stockBreakdown && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                <div className="rounded-[18px] border border-indigo-200/80 bg-indigo-50/90 p-3 dark:border-indigo-900/40 dark:bg-indigo-950/20">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-700 dark:text-indigo-300">
                    Total stock
                  </p>
                  <div className="mt-1.5 text-base font-black text-indigo-950 dark:text-indigo-100">
                    {formatNumber(stockBreakdown.total)}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-indigo-900/80 dark:text-indigo-100/80">
                    Good + used (matches Stock Balance)
                  </p>
                </div>

                <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
                    Good stock
                  </p>
                  <div className="mt-1.5 text-base font-black text-emerald-950 dark:text-emerald-100">
                    {formatNumber(stockBreakdown.good)}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-emerald-900/80 dark:text-emerald-100/80">
                    Available, not in use
                  </p>
                </div>

                <div className="rounded-[18px] border border-sky-200/80 bg-sky-50/90 p-3 dark:border-sky-900/40 dark:bg-sky-950/20">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-700 dark:text-sky-300">
                    Used stock
                  </p>
                  <div className="mt-1.5 text-base font-black text-sky-950 dark:text-sky-100">
                    {formatNumber(stockBreakdown.used)}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-sky-900/80 dark:text-sky-100/80">
                    In custody / in use
                  </p>
                </div>

                <div className="rounded-[18px] border border-rose-200/80 bg-rose-50/90 p-3 dark:border-rose-900/40 dark:bg-rose-950/20">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-rose-700 dark:text-rose-300">
                    Recheck stock
                  </p>
                  <div className="mt-1.5 text-base font-black text-rose-950 dark:text-rose-100">
                    {formatNumber(
                      stockBreakdown.quarantine + stockBreakdown.recheck,
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-rose-900/80 dark:text-rose-100/80">
                    Held for recheck (not in total)
                  </p>
                </div>

                <div className="rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
                    Repair stock
                  </p>
                  <div className="mt-1.5 text-base font-black text-amber-950 dark:text-amber-100">
                    {formatNumber(stockBreakdown.repair ?? 0)}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-amber-900/80 dark:text-amber-100/80">
                    In repair (not in total)
                  </p>
                </div>
              </div>
            )}

            <div className="mt-4 space-y-3">
              <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Top movement types
                </p>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                  {movementMix.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No movement mix is available for the active ledger window.
                    </p>
                  ) : (
                    movementMix.map((item) => (
                      <div
                        key={item.transactionType}
                        className="rounded-2xl border border-slate-200/70 bg-white/80 p-3 dark:border-slate-700/70 dark:bg-slate-950/35"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                              {item.transactionTypeLabel}
                            </p>
                            <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                              {formatNumber(item.transactionCount)} transactions
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${getTransactionTypeClassName(item.transactionType)}`}
                          >
                            {item.transactionTypeLabel}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-300">
                          <span>In: {formatNumber(item.totalIn)}</span>
                          <span>Out: {formatNumber(item.totalOut)}</span>
                          <span>Value: {formatCurrency(item.totalValue)}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </section>

          <ScmFilterBar
            title={
              <span className="grid grid-cols-5 gap-4">
                Ledger filters
                <InfoTooltip content="Use search, filters, and date horizon to narrow ledger rows." />
              </span>
            }
            onReset={() => {
              setSearch("");
              setSectorFilter("");
              setCategoryFilter("");
              setSubCategoryFilter("");
              setProductFilter("");
              setSkuFilter("");
              setTypeFilter("");
              setDateFrom("");
              setDateTo("");
              setPage(1);
              setSearchRevision((previous) => previous + 1);
            }}
            onSearch={() => {
              setPage(1);
              setSearchRevision((previous) => previous + 1);
            }}
            onSync={handleSyncFilters}
            syncing={filterSyncing}
            syncDisabled={filterSyncing}
            syncLabel="Sync ledger filters"
          >
            <div>
              <label className={FILTER_LABEL_CLASSNAME}>Sector</label>
              <ScmSearchableSelect
                value={sectorFilter}
                onChange={(value) => {
                  setSectorFilter(value);
                  setPage(1);
                }}
                options={sectorOptions}
                placeholder={sectorPlaceholder}
              />
            </div>

            <div>
              <label className={FILTER_LABEL_CLASSNAME}>Category</label>
              <ScmSearchableSelect
                value={categoryFilter}
                onChange={(value) => {
                  setCategoryFilter(value);
                  setSubCategoryFilter("");
                  setProductFilter("");
                  setPage(1);
                }}
                options={categoryOptions}
                placeholder="All categories"
              />
            </div>

            <div>
              <label className={FILTER_LABEL_CLASSNAME}>Subcategory</label>
              <ScmSearchableSelect
                value={subCategoryFilter}
                onChange={(value) => {
                  setSubCategoryFilter(value);
                  setProductFilter("");
                  setPage(1);
                }}
                options={filteredSubCategories}
                placeholder="All subcategories"
              />
            </div>

            <div>
              <label className={FILTER_LABEL_CLASSNAME}>Product</label>
              <ScmSearchableSelect
                value={productFilter}
                onChange={(value) => {
                  setProductFilter(value);
                  setPage(1);
                }}
                options={filteredProducts}
                placeholder="All products"
                formatOptionLabel={(option) => (
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="text-slate-800 dark:text-slate-100">
                      {option.productName ?? option.label}
                    </span>
                    {option.productIdLabel && (
                      <span className="whitespace-nowrap text-xs font-medium text-sky-600 dark:text-sky-400">
                        ID: {option.productIdLabel}
                      </span>
                    )}
                  </span>
                )}
              />
            </div>

            <div>
              <label className={FILTER_LABEL_CLASSNAME}>SKU</label>
              <input
                value={skuFilter}
                onChange={(e) => {
                  setSkuFilter(e.target.value);
                  setPage(1);
                }}
                className={FILTER_CONTROL_CLASSNAME}
                placeholder="Search SKU..."
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <label
                  htmlFor="stockLedgerTypeFilter"
                  className={FILTER_LABEL_CLASSNAME}
                >
                  Movement Type
                </label>

                <InfoTooltip
                  content={
                    <>
                      <div className="mb-2 font-semibold">
                        Movement Type Guide
                      </div>

                      <div className="overflow-y-auto">
                        <ul className="space-y-1 text-xs leading-5">
                          <li>
                            <strong>Receive</strong> – Stock received into
                            inventory (e.g., through GRN).
                          </li>

                          <li>
                            <strong>Issue</strong> – Stock issued from inventory
                            to a department, project, or work order.
                          </li>

                          <li>
                            <strong>Transfer In</strong> – Stock received from
                            another warehouse or store.
                          </li>

                          <li>
                            <strong>Transfer Out</strong> – Stock transferred to
                            another warehouse or store.
                          </li>

                          <li>
                            <strong>Return In</strong> – Stock returned to
                            inventory from a department or customer.
                          </li>

                          <li>
                            <strong>Return Out</strong> – Stock returned to a
                            supplier or vendor.
                          </li>

                          <li>
                            <strong>Adjustment In</strong> – Inventory increased
                            due to a positive stock adjustment.
                          </li>

                          <li>
                            <strong>Adjustment Out</strong> – Inventory
                            decreased due to a negative stock adjustment.
                          </li>

                          <li>
                            <strong>Production In</strong> – Finished goods
                            added to inventory after production.
                          </li>

                          <li>
                            <strong>Production Out</strong> – Raw materials
                            consumed during production.
                          </li>

                          <li>
                            <strong>Wastage</strong> – Stock removed due to
                            damage, spoilage, or scrap.
                          </li>

                          <li>
                            <strong>Opening</strong> – Initial stock balance
                            entered into the system.
                          </li>

                          <li>
                            <strong>Disposal</strong> – Stock permanently
                            removed from inventory.
                          </li>

                          <li>
                            <strong>Reserved</strong> – Stock reserved for a
                            specific order or purpose.
                          </li>

                          <li>
                            <strong>Unreserved</strong> – Previously reserved
                            stock released back to available inventory.
                          </li>
                        </ul>
                      </div>
                    </>
                  }
                />
              </div>
              <ScmSearchableSelect
                inputId="stockLedgerTypeFilter"
                value={typeFilter}
                onChange={(value) => {
                  setTypeFilter(value);
                  setPage(1);
                }}
                options={typeOptions}
                placeholder="All movement types"
              />{" "}
            </div>

            <ScmDateRangeFields
              startDate={dateFrom}
              endDate={dateTo}
              onStartDateChange={(value) => {
                setDateFrom(value);
                setPage(1);
              }}
              onEndDateChange={(value) => {
                setDateTo(value);
                setPage(1);
              }}
              startLabel="Date from"
              endLabel="Date to"
              startId="stockLedgerDateFrom"
              endId="stockLedgerDateTo"
            />
          </ScmFilterBar>

          <div className="min-w-0">
            <div className="min-w-0">
              <ScmDataTable
                title="Ledger table"
                description={
                  productFilter && sectorFilter
                    ? "Server-paged movement rows. Balance shows the true Total Balance for this product + sector, checked against live stock."
                    : "Server-paged movement rows for live stock by reference, sector, quantity, and running balance. Total Balance starts from each product+sector's real opening balance; Stock Balance is present stock."
                }
                columns={columns}
                data={tableRows}
                fixedHeaderScrollHeight={LEDGER_TABLE_SCROLL_HEIGHT}
                loading={loading}
                onSync={syncLedgerSections}
                syncing={loading || tableSyncing}
                syncDisabled={loading || tableSyncing}
                syncLabel="Sync ledger table"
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
          </div>
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="stock_ledger_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
        visibleColumnLabels={printView.visibleColumnLabels}
      />
    </div>
  );
}
