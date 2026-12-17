import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  SCM_DEFAULT_PAGE_SIZE,
  SCM_FILTER_CONTROL_CLASSNAME,
  ScmAccessScopeNotice,
  ScmFilterBar,
  ScmFilterField,
  ScmPageHeader,
  ScmPageSkeleton,
  ScmProductHierarchyFields,
  ScmSearchableSelect,
} from "@/components/scm";
import Icon from "@/components/ui/Icon";
import permissions from "@/constant/permissions";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import AuthorizationService from "@/services/AuthorizationService";
import SectorService from "@/services/SectorService";
import StockInsightsService from "@/services/StockInsightsService";
import StockService from "@/services/StockService";
import {
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
  toSectorSelectOptions,
} from "@/utils/scmSectorAccess";
import {
  CATEGORY_TAB_ICONS,
  MOVEMENT_GROUPS,
  MOVEMENT_GROUP_OPTIONS,
  STOCK_CONDITION_OPTIONS,
  buildProductColorMap,
  expandMovementGroups,
  fmtNumber,
} from "./stockInsightsUtils";
import StockInsightsAllStock from "./StockInsightsAllStock";
import StockInsightsCategoryTab from "./StockInsightsCategoryTab";
import StockInsightsFlow from "./StockInsightsFlow";
import StockInsightsMovements from "./StockInsightsMovements";
import StockInsightsOverview from "./StockInsightsOverview";

const service = new StockInsightsService();
const sectorService = new SectorService();
const stockService = new StockService();

const TABS = [
  { key: "overview", label: "Overview", icon: "heroicons:chart-pie" },
  { key: "movements", label: "Movement Trace", icon: "heroicons:list-bullet" },
  { key: "flow", label: "Flow Map", icon: "heroicons:share" },
];

const ALL_STOCK_TAB = { key: "all-stock", label: "All Stock", icon: "heroicons:table-cells" };

function defaultDateRange() {
  const end = new Date();
  const start = new Date(end.getTime() - 29 * 24 * 60 * 60 * 1000);

  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

export default function StockInsights() {
  const { user } = useSelector((state) => state.auth);

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.stockManagement.read],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.stockManagement.print],
    user?.permissions || [],
  );

  const hierarchy = useProductHierarchyFilters();

  const initialRange = useMemo(() => defaultDateRange(), []);

  const [sectorFilter, setSectorFilter] = useState([]);
  const [sectorOptions, setSectorOptions] = useState([]);
  const [conditionFilter, setConditionFilter] = useState("");
  const [movementGroups, setMovementGroups] = useState([]);
  const [batchFilter, setBatchFilter] = useState("");
  const [batchOptions, setBatchOptions] = useState([]);
  const [dateFrom, setDateFrom] = useState(initialRange.start);
  const [dateTo, setDateTo] = useState(initialRange.end);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [refreshToken, setRefreshToken] = useState(0);

  const [tab, setTab] = useState("overview");
  const [error, setError] = useState("");

  const [overviewPool, setOverviewPool] = useState("");
  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  const [movements, setMovements] = useState({ items: [], meta: null });
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [focus, setFocus] = useState(null);

  const [flow, setFlow] = useState(null);
  const [flowLoading, setFlowLoading] = useState(false);
  const [pickedProducts, setPickedProducts] = useState([]);
  const [categorySummary, setCategorySummary] = useState([]);
  const [categorySummaryLoading, setCategorySummaryLoading] = useState(false);
  const categorySummaryRequestRef = useRef(0);

  const [allStock, setAllStock] = useState(null);
  const [allStockLoading, setAllStockLoading] = useState(false);
  const [allStockPage, setAllStockPage] = useState(1);
  const [allStockPerPage, setAllStockPerPage] = useState(Math.min(SCM_DEFAULT_PAGE_SIZE, 100));
  const allStockRequestRef = useRef(0);

  const overviewRequestRef = useRef(0);
  const movementsRequestRef = useRef(0);
  const flowRequestRef = useRef(0);

  useEffect(() => {
    if (!canRead) {
      return undefined;
    }

    let active = true;

    sectorService
      .getSectorFilterList()
      .then((list) => {
        if (active) {
          setSectorOptions(filterSectorOptionsByAccess(toSectorSelectOptions(list), user));
        }
      })
      .catch(() => {
        if (active) {
          setSectorOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, [canRead, user]);

  useEffect(() => {
    if (!canRead) {
      return undefined;
    }

    let active = true;

    stockService
      .getBatchNumberSelector({})
      .then((list) => {
        if (!active) {
          return;
        }

        const options = (Array.isArray(list) ? list : [])
          .map((entry) => ({
            value: String(entry?.value ?? entry?.batchNo ?? ""),
            label: entry?.label || entry?.batchNo || String(entry?.value ?? ""),
          }))
          .filter((option) => option.value);

        setBatchOptions(options);
      })
      .catch(() => {
        if (active) {
          setBatchOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, [canRead]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchInput.trim();
      setSearch((current) => (current === next ? current : next));
      setPage(1);
    }, 400);

    return () => clearTimeout(timer);
  }, [searchInput]);

  const baseParams = useMemo(
    () => ({
      ...hierarchy.queryParams,
      sectorIds: sectorFilter.length ? sectorFilter.join(",") : undefined,
      stockCondition: conditionFilter || undefined,
      transactionTypes: movementGroups.length
        ? expandMovementGroups(movementGroups).join(",")
        : undefined,
      batchNo: batchFilter || undefined,
      startDate: dateFrom || undefined,
      endDate: dateTo || undefined,
      search: search || undefined,
    }),
    [
      hierarchy.queryParams,
      sectorFilter,
      conditionFilter,
      movementGroups,
      batchFilter,
      dateFrom,
      dateTo,
      search,
    ],
  );

  const loadOverview = useCallback(async () => {
    const requestId = overviewRequestRef.current + 1;
    overviewRequestRef.current = requestId;
    setOverviewLoading(true);

    try {
      const data = await service.getOverview({
        ...baseParams,
        stockPool: overviewPool || undefined,
      });

      if (requestId !== overviewRequestRef.current) {
        return;
      }

      setOverview(data);
      setError("");
    } catch (loadError) {
      if (requestId !== overviewRequestRef.current) {
        return;
      }

      const message = service.getErrorMessage(loadError, "Failed to load the stock overview");
      setError(message);
      toast.error(message);
    } finally {
      if (requestId === overviewRequestRef.current) {
        setOverviewLoading(false);
      }
    }
  }, [baseParams, overviewPool, refreshToken]);

  const loadMovements = useCallback(async () => {
    const requestId = movementsRequestRef.current + 1;
    movementsRequestRef.current = requestId;
    setMovementsLoading(true);

    try {
      const result = await service.getMovements({
        ...baseParams,
        productIds: pickedProducts.length ? pickedProducts.join(",") : undefined,
        ...(focus
          ? {
              productId: focus.productId || baseParams.productId,
              sectorIds: focus.sectorIds.length ? focus.sectorIds.join(",") : baseParams.sectorIds,
              transactionTypes: focus.types.length ? focus.types.join(",") : baseParams.transactionTypes,
            }
          : {}),
        page,
        per_page: perPage,
      });

      if (requestId !== movementsRequestRef.current) {
        return;
      }

      setMovements(result);
      setError("");
    } catch (loadError) {
      if (requestId !== movementsRequestRef.current) {
        return;
      }

      const message = service.getErrorMessage(loadError, "Failed to load movement rows");
      setError(message);
      toast.error(message);
    } finally {
      if (requestId === movementsRequestRef.current) {
        setMovementsLoading(false);
      }
    }
  }, [baseParams, focus, page, perPage, pickedProducts, refreshToken]);

  const loadFlow = useCallback(async () => {
    const requestId = flowRequestRef.current + 1;
    flowRequestRef.current = requestId;
    setFlowLoading(true);

    try {
      const data = await service.getFlow({
        ...baseParams,
        productIds: pickedProducts.length ? pickedProducts.join(",") : undefined,
      });

      if (requestId !== flowRequestRef.current) {
        return;
      }

      setFlow(data);
      setError("");
    } catch (loadError) {
      if (requestId !== flowRequestRef.current) {
        return;
      }

      const message = service.getErrorMessage(loadError, "Failed to load the product flow map");
      setError(message);
      toast.error(message);
    } finally {
      if (requestId === flowRequestRef.current) {
        setFlowLoading(false);
      }
    }
  }, [baseParams, pickedProducts, refreshToken]);

  const loadAllStock = useCallback(async () => {
    const requestId = allStockRequestRef.current + 1;
    allStockRequestRef.current = requestId;
    setAllStockLoading(true);

    try {
      const data = await service.getAllStock({
        ...baseParams,
        productIds: pickedProducts.length ? pickedProducts.join(",") : undefined,
        page: allStockPage,
        per_page: allStockPerPage,
      });

      if (requestId !== allStockRequestRef.current) {
        return;
      }

      setAllStock(data);
      setError("");
    } catch (loadError) {
      if (requestId !== allStockRequestRef.current) {
        return;
      }

      const message = service.getErrorMessage(loadError, "Failed to load the all stock board");
      setError(message);
      toast.error(message);
    } finally {
      if (requestId === allStockRequestRef.current) {
        setAllStockLoading(false);
      }
    }
  }, [baseParams, pickedProducts, allStockPage, allStockPerPage, refreshToken]);

  const loadCategorySummary = useCallback(async () => {
    if (!movementGroups.length) {
      categorySummaryRequestRef.current += 1;
      setCategorySummary([]);
      setCategorySummaryLoading(false);
      return;
    }

    const requestId = categorySummaryRequestRef.current + 1;
    categorySummaryRequestRef.current = requestId;
    setCategorySummaryLoading(true);

    try {
      const categories = await service.getCategorySummary({
        ...baseParams,
        categories: movementGroups.join(","),
        productIds: pickedProducts.length ? pickedProducts.join(",") : undefined,
      });

      if (requestId !== categorySummaryRequestRef.current) {
        return;
      }

      setCategorySummary(categories);
    } catch (loadError) {
      if (requestId !== categorySummaryRequestRef.current) {
        return;
      }

      setCategorySummary([]);
      toast.error(
        service.getErrorMessage(loadError, "Failed to load the movement category counts"),
      );
    } finally {
      if (requestId === categorySummaryRequestRef.current) {
        setCategorySummaryLoading(false);
      }
    }
  }, [baseParams, movementGroups, pickedProducts, refreshToken]);

  useEffect(() => {
    if (!canRead) {
      return;
    }

    loadCategorySummary();
  }, [loadCategorySummary, canRead]);

  useEffect(() => {
    if (!canRead) {
      return;
    }

    if (tab === "overview") {
      loadOverview();
    } else if (tab === "movements") {
      loadMovements();
    } else if (tab === "flow") {
      loadFlow();
    } else if (tab === "all-stock") {
      loadAllStock();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, loadOverview, loadMovements, loadFlow, loadAllStock, canRead]);

  const buildMovementsListParams = useCallback(
    () => ({
      ...baseParams,
      // Flow-map product picks scope the trace (and its print) so the printed
      // document always agrees with the dynamic tab cards.
      productIds: pickedProducts.length ? pickedProducts.join(",") : undefined,
      ...(focus
        ? {
            productId: focus.productId || baseParams.productId,
            sectorIds: focus.sectorIds.length ? focus.sectorIds.join(",") : baseParams.sectorIds,
            transactionTypes: focus.types.length ? focus.types.join(",") : baseParams.transactionTypes,
          }
        : {}),
    }),
    [baseParams, focus, pickedProducts],
  );

  const fetchMovementsPage = useCallback(
    async ({ page: nextPage, limit, ...params } = {}) =>
      service.getMovements({ ...params, page: nextPage, per_page: limit }),
    [],
  );

  const buildAllStockListParams = useCallback(
    () => ({
      ...baseParams,
      productIds: pickedProducts.length ? pickedProducts.join(",") : undefined,
    }),
    [baseParams, pickedProducts],
  );

  const fetchAllStockPage = useCallback(
    async ({ page: nextPage, limit, ...params } = {}) =>
      service.getAllStock({ ...params, page: nextPage, per_page: limit }),
    [],
  );

  const handleFilterChange = useCallback((setter, value) => {
    setFocus(null);
    setPage(1);
    setAllStockPage(1);
    setter(value);
  }, []);

  const handleSearch = useCallback(() => {
    hierarchy.apply();
    setFocus(null);
    setPage(1);
    setAllStockPage(1);
    setRefreshToken((token) => token + 1);
  }, [hierarchy]);

  const handleReset = useCallback(() => {
    const range = defaultDateRange();

    hierarchy.reset();
    setSectorFilter([]);
    setConditionFilter("");
    setMovementGroups([]);
    setBatchFilter("");
    setDateFrom(range.start);
    setDateTo(range.end);
    setSearchInput("");
    setSearch("");
    setOverviewPool("");
    setPickedProducts([]);
    setFocus(null);
    setPage(1);
    setAllStockPage(1);
    setRefreshToken((token) => token + 1);
  }, [hierarchy]);

  const handleOpenMovements = useCallback((link) => {
    const endpointKeys = [link?.from, link?.to].filter(Boolean);
    const sectorIds = endpointKeys
      .filter((key) => String(key).startsWith("sector:"))
      .map((key) => String(key).split(":")[1]);
    const types = (link?.breakdown || []).map((entry) => entry.type).filter(Boolean);

    setFocus({
      label: `${link?.fromLabel || link?.from} → ${link?.toLabel || link?.to}`,
      productId: link?.productId ? String(link.productId) : "",
      sectorIds,
      types,
    });
    setPage(1);
    setTab("movements");
  }, []);

  const sectorPlaceholder = allSectorsPlaceholderLabel(user);

  const dynamicTabs = useMemo(
    () =>
      movementGroups
        .map((key) => MOVEMENT_GROUPS.find((group) => group.key === key))
        .filter(Boolean)
        .map((group) => {
          const summary = categorySummary.find((entry) => entry.key === group.key);

          return {
            key: `category:${group.key}`,
            label: group.label,
            icon: CATEGORY_TAB_ICONS[group.key] || "heroicons:chart-bar",
            count: summary?.totals?.count ?? null,
          };
        }),
    [movementGroups, categorySummary],
  );

  useEffect(() => {
    if (tab.startsWith("category:") && !movementGroups.includes(tab.slice("category:".length))) {
      setTab("overview");
    }
  }, [tab, movementGroups]);

  // Product selection the dynamic category tabs count against: flow picks win,
  // then the hierarchy product, then the category breadcrumb, else all products.
  const productScope = useMemo(() => {
    if (pickedProducts.length) {
      const flowProducts = Array.isArray(flow?.products) ? flow.products : [];
      const byId = new Map(flowProducts.map((product) => [String(product.id), product]));
      const { colorFor } = buildProductColorMap(flowProducts, pickedProducts);

      return {
        mode: "picks",
        products: pickedProducts.map((id) => ({
          id,
          label: byId.get(String(id))?.name || `Product #${id}`,
          color: colorFor(id),
        })),
      };
    }

    if (hierarchy.productId) {
      const option = (hierarchy.productOptions || []).find(
        (entry) => String(entry.value) === String(hierarchy.productId),
      );

      return {
        mode: "filter",
        products: [
          { id: hierarchy.productId, label: option?.label || `Product #${hierarchy.productId}` },
        ],
      };
    }

    const breadcrumb = [
      [hierarchy.categoryId, hierarchy.categoryOptions],
      [hierarchy.subCategoryId, hierarchy.subCategoryOptions],
      [hierarchy.childCategoryId, hierarchy.childCategoryOptions],
    ]
      .map(([id, options]) =>
        id ? (options || []).find((entry) => String(entry.value) === String(id))?.label : null,
      )
      .filter(Boolean);

    if (breadcrumb.length) {
      return { mode: "hierarchy", products: [], summary: breadcrumb.join(" › ") };
    }

    return { mode: "all", products: [] };
  }, [
    pickedProducts,
    flow,
    hierarchy.productId,
    hierarchy.productOptions,
    hierarchy.categoryId,
    hierarchy.categoryOptions,
    hierarchy.subCategoryId,
    hierarchy.subCategoryOptions,
    hierarchy.childCategoryId,
    hierarchy.childCategoryOptions,
  ]);

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Stock visibility required"
        message="This account does not have stock read permission, so the stock insights workspace is hidden."
      />
    );
  }

  const activeLoading =
    (tab === "overview" && overviewLoading && !overview) ||
    (tab === "movements" && movementsLoading && !movements.items.length) ||
    (tab === "flow" && flowLoading && !flow) ||
    (tab === "all-stock" && allStockLoading && !allStock) ||
    (tab.startsWith("category:") && categorySummaryLoading && !categorySummary.length);

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader
        title="Stock Insights"
        subtitle="Bird's-eye view of stock conditions, product movement trace and flow across sectors"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <Icon icon="heroicons:calendar-days" className="text-sm" />
          {dateFrom || "…"} → {dateTo || "…"}
        </span>
      </ScmPageHeader>

      <ScmFilterBar
        title="Insight filters"
        description="Cascade the product hierarchy, pick sectors, movement categories, condition and dates, then inspect the overview, trace table, flow map or the all stock board."
        fieldsLayout="stack"
        onSearch={handleSearch}
        onReset={handleReset}
        onSync={handleSearch}
        syncing={overviewLoading || movementsLoading || flowLoading || categorySummaryLoading || allStockLoading}
        syncLabel="Sync insights"
      >
        <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-7">
          <ScmFilterField label="Search" htmlFor="stockInsightsSearch">
            <input
              id="stockInsightsSearch"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Reference, product or SKU…"
              className={SCM_FILTER_CONTROL_CLASSNAME}
            />
          </ScmFilterField>

          <ScmFilterField label="Sectors" htmlFor="stockInsightsSectorFilter">
            <ScmSearchableSelect
              inputId="stockInsightsSectorFilter"
              isMulti
              options={sectorOptions}
              value={sectorFilter}
              onChange={(value) => handleFilterChange(setSectorFilter, Array.isArray(value) ? value : [])}
              placeholder={sectorPlaceholder}
            />
          </ScmFilterField>

          <ScmFilterField label="Stock condition" htmlFor="stockInsightsCondition">
            <ScmSearchableSelect
              inputId="stockInsightsCondition"
              options={STOCK_CONDITION_OPTIONS.slice(1)}
              value={conditionFilter}
              onChange={(value) => handleFilterChange(setConditionFilter, value || "")}
              placeholder="All conditions"
            />
          </ScmFilterField>

          <ScmFilterField label="Movement categories" htmlFor="stockInsightsGroups">
            <ScmSearchableSelect
              inputId="stockInsightsGroups"
              isMulti
              options={MOVEMENT_GROUP_OPTIONS}
              value={movementGroups}
              onChange={(value) => handleFilterChange(setMovementGroups, Array.isArray(value) ? value : [])}
              placeholder="All movement types"
            />
          </ScmFilterField>

          <ScmFilterField label="Batch No." htmlFor="stockInsightsBatch">
            <ScmSearchableSelect
              inputId="stockInsightsBatch"
              options={batchOptions}
              value={batchFilter}
              onChange={(value) => handleFilterChange(setBatchFilter, value || "")}
              placeholder="All batches"
            />
          </ScmFilterField>

          <ScmFilterField label="Date from" htmlFor="stockInsightsDateFrom">
            <input
              id="stockInsightsDateFrom"
              type="date"
              value={dateFrom}
              onChange={(event) => handleFilterChange(setDateFrom, event.target.value)}
              className={SCM_FILTER_CONTROL_CLASSNAME}
            />
          </ScmFilterField>

          <ScmFilterField label="Date to" htmlFor="stockInsightsDateTo">
            <input
              id="stockInsightsDateTo"
              type="date"
              value={dateTo}
              onChange={(event) => handleFilterChange(setDateTo, event.target.value)}
              className={SCM_FILTER_CONTROL_CLASSNAME}
            />
          </ScmFilterField>
        </div>

        <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-3 lg:grid-cols-5">
          <ScmProductHierarchyFields
            hierarchy={hierarchy}
            onChange={() => {
              setPage(1);
              setAllStockPage(1);
            }}
          />
        </div>
      </ScmFilterBar>

      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      ) : null}

      {focus ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800 dark:border-sky-900/40 dark:bg-sky-950/30 dark:text-sky-200">
          <Icon icon="heroicons:bolt" className="text-sm" />
          <span className="font-semibold">Focused on flow</span>
          <span>{focus.label}</span>
          <button
            type="button"
            onClick={() => {
              setFocus(null);
              setPage(1);
            }}
            className="ml-1 inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 font-semibold text-sky-700 hover:bg-sky-200 dark:bg-sky-900/50 dark:text-sky-200"
          >
            <Icon icon="heroicons:x-mark" className="text-xs" />
            Clear focus
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-700">
        {[...TABS, ...dynamicTabs, ALL_STOCK_TAB].map((entry) => {
          const isActive = entry.key === tab;
          const hasCount = entry.count !== null && entry.count !== undefined;

          return (
            <button
              key={entry.key}
              type="button"
              onClick={() => setTab(entry.key)}
              className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition ${
                isActive
                  ? "border-emerald-500 text-emerald-700 dark:text-emerald-300"
                  : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <Icon icon={entry.icon} className="text-base" />
              {entry.label}
              {hasCount ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    isActive
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                      : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                  }`}
                >
                  {fmtNumber(entry.count)}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {activeLoading ? (
        <ScmPageSkeleton variant="table" />
      ) : (
        <>
          {tab === "overview" ? (
            <StockInsightsOverview
              data={overview}
              loading={overviewLoading}
              pool={overviewPool}
              onPoolChange={(value) => {
                setOverviewPool(value);
                setPage(1);
              }}
              onRefresh={handleSearch}
            />
          ) : null}

          {tab === "movements" ? (
            <StockInsightsMovements
              items={movements.items}
              meta={movements.meta}
              loading={movementsLoading}
              page={page}
              perPage={perPage}
              canPrint={canPrint}
              categorySummary={categorySummary}
              onPageChange={setPage}
              onRowsPerPageChange={(nextPerPage) => {
                setPerPage(nextPerPage);
                setPage(1);
              }}
              buildListParams={buildMovementsListParams}
              fetchListPage={fetchMovementsPage}
            />
          ) : null}

          {tab === "flow" ? (
            <StockInsightsFlow
              data={flow}
              loading={flowLoading}
              pickedProducts={pickedProducts}
              onPickedChange={(ids) => setPickedProducts(Array.isArray(ids) ? ids : [])}
              onOpenMovements={handleOpenMovements}
            />
          ) : null}

          {tab.startsWith("category:") ? (
            <StockInsightsCategoryTab
              summary={
                categorySummary.find((entry) => entry.key === tab.slice("category:".length)) || null
              }
              loading={categorySummaryLoading}
              productScope={productScope}
            />
          ) : null} 

          {tab === "all-stock" ? (
            <StockInsightsAllStock
              data={allStock}
              loading={allStockLoading}
              page={allStockPage}
              perPage={allStockPerPage}
              canPrint={canPrint}
              onPageChange={setAllStockPage}
              onRowsPerPageChange={(nextPerPage) => {
                setAllStockPerPage(Math.min(Number(nextPerPage) || 100, 100));
                setAllStockPage(1);
              }}
              onSync={handleSearch}
              buildListParams={buildAllStockListParams}
              fetchListPage={fetchAllStockPage}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
