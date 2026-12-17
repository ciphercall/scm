import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import {
  ScmEmptyState,
  ScmSectionSyncButton,
} from "@/components/scm";
import { LabelField, SearchableSelect } from "@/components/ui/FromField";
import Icon from "@/components/ui/Icon";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import useScmRowLevelAccess from "@/hooks/useScmRowLevelAccess";
import PurchaseRequisitionService from "@/services/PurchaseRequisitionService";
import ChildCategoryService from "@/services/ChildCategoryService";
import ProductService from "@/services/ProductService";
import {
  formatQty,
  getScopedIds,
  directProductKey,
  nextBucketOrder,
} from "./purchaseRequisitionPlannerUtils";
import {
  filterSectorOptionsByAccess,
  resolveAccessibleSectorIdSet,
} from "@/utils/scmSectorAccess";

const menuPortal =
  typeof document !== "undefined" ? document.body : undefined;

/** Multipage product filter: page size + ceiling for "all approved products". */
const PRODUCT_FILTER_PAGE_SIZE = 1000;
const PRODUCT_FILTER_MAX_PAGES = 100;

function filterOptionsByScope(options = [], allowedIds) {
  if (!allowedIds.size) return options;
  return options.filter((option) => allowedIds.has(Number(option.value)));
}

function withSelectionSector(product, sectorMeta, sectorId) {
  return {
    ...product,
    sourceSectorId: sectorMeta?.sectorId ?? sectorMeta?.id ?? sectorId ?? null,
    sourceSectorName: sectorMeta?.sectorName ?? sectorMeta?.name ?? "",
  };
}

function toSelectOption(record = {}, labelKeys = []) {
  const id = record?.id ?? record?.value;
  const labelKey = labelKeys.find((key) => record?.[key]);
  const label = labelKey
    ? record[labelKey]
    : record?.label || record?.name || record?.id;

  return {
    ...record,
    value: id === undefined || id === null ? "" : String(id),
    label: label === undefined || label === null ? "" : String(label),
  };
}

function toProductSelectOption(product = {}) {
  const id = product?.id ?? product?.value;
  const name = product?.productName || product?.label || product?.name || "";
  const code = product?.productCode || product?.productId || "";
  const label = code ? `${name} (${code})` : name;

  return {
    ...product,
    value: id === undefined || id === null ? "" : String(id),
    label: label || String(id ?? ""),
  };
}

function isFarmOrMainInventorySector(sector = {}) {
  if (sector.isFarm === 1 || sector.isFarm === true) return true;
  if (sector.isMainInventory === 1 || sector.isMainInventory === true) {
    return true;
  }
  const storeType = String(sector.storeType || "").toLowerCase();
  return storeType === "farm" || storeType === "main store";
}

function buildSectorOption(sector = {}) {
  let storeType = "Store";
  let isMainStore = false;

  if (sector.storeType) {
    storeType = sector.storeType;
    if (sector.storeType.toLowerCase() === "main store") {
      isMainStore = true;
    }
  } else if (sector.isFarm) {
    storeType = "Farm";
  } else if (sector.isMainInventory) {
    storeType = "Main Store";
    isMainStore = true;
  }

  return {
    value: String(sector.id),
    // Plain string so react-select's default filter can match typed text.
    label: `${sector.name} ${storeType}`,
    sectorName: sector.name,
    storeType,
    isMainStore,
    searchLabel: `${sector.name} ${storeType}`,
    raw: sector,
  };
}

function formatSectorOption(option, { context }) {
  if (!option) return "";
  if (context === "value") {
    return option.raw?.name ?? option.sectorName ?? "";
  }
  return (
    <div className="flex items-center gap-2">
      <span>{option.sectorName}</span>
      <span
        className={`rounded px-2 py-[2px] text-[10px] font-semibold ${
          option.isMainStore
            ? "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300"
            : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
        }`}
      >
        {option.storeType}
      </span>
    </div>
  );
}

const DIRECT_FILTER_SELECT_STYLES = {
  control: (base) => ({
    ...base,
    minHeight: "28px",
    height: "28px",
  }),
  valueContainer: (base) => ({
    ...base,
    padding: "0 4px",
    minHeight: "26px",
    height: "26px",
  }),
  indicatorsContainer: (base) => ({
    ...base,
    minHeight: "26px",
    height: "26px",
  }),
  placeholder: (base) => ({
    ...base,
    fontSize: "11px",
  }),
  singleValue: (base) => ({
    ...base,
    fontSize: "11px",
    maxWidth: "100%",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  }),
};

function stockStatusBadge(product = {}) {
  if (product.isOutOfStock) {
    return {
      label: "Out",
      className:
        "bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300",
    };
  }
  if (product.isLowStock) {
    return {
      label: "Low",
      className:
        "bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
    };
  }
  return {
    label: "OK",
    className:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
  };
}

function rowHighlightClass(product = {}) {
  if (product.isOutOfStock) {
    return "bg-rose-50/70 dark:bg-rose-950/20";
  }
  if (product.isLowStock) {
    return "bg-amber-50/60 dark:bg-amber-950/15";
  }
  return "bg-white dark:bg-slate-900";
}

const EMPTY_DIRECT_FILTERS = {
  sectorId: "",
  categoryId: "",
  subCategoryId: "",
  childCategoryId: "",
  productId: "",
  showLowStock: false,
  showOutOfStock: false,
};

export default function DirectRequisitionPanel({
  directProductPlans = {},
  onDirectProductPlansChange,
  onDirectProductSnapshotChange,
  onClearDirectStagedSelections,
  onSectorMetaChange,
  canLoad = true,
}) {
  const serviceRef = useRef(null);
  const childCategoryServiceRef = useRef(null);
  const {
    user,
    records,
    status: rowAccessStatus,
    isAdminBypass,
  } = useScmRowLevelAccess();
  const {
    fetchData,
    sectorData,
    categoryData,
    subCategoryData,
  } = useGlobalData();

  const [filters, setFilters] = useState({ ...EMPTY_DIRECT_FILTERS });
  const [filterResetKey, setFilterResetKey] = useState(0);
  const [productFilterOptions, setProductFilterOptions] = useState([]);
  const [productFilterLoading, setProductFilterLoading] = useState(false);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [childCategoryOptions, setChildCategoryOptions] = useState([]);

  if (!serviceRef.current) {
    serviceRef.current = new PurchaseRequisitionService();
  }
  if (!childCategoryServiceRef.current) {
    childCategoryServiceRef.current = new ChildCategoryService();
  }
  const purchaseRequisitionService = serviceRef.current;
  const childCategoryService = childCategoryServiceRef.current;

  const loadChildCategoryOptions = useCallback(async () => {
    try {
      const rows = await childCategoryService.getChildActiveList();
      setChildCategoryOptions(
        (Array.isArray(rows) ? rows : []).map((childCategory) =>
          toSelectOption(childCategory, ["childCategoryName", "label", "name"]),
        ),
      );
    } catch {
      setChildCategoryOptions([]);
    }
  }, [childCategoryService]);

  useEffect(() => {
    loadChildCategoryOptions();
  }, [loadChildCategoryOptions]);

  const scope = useMemo(
    () => ({
      companyIds: getScopedIds(records, "company"),
      sectorIds: resolveAccessibleSectorIdSet(user, records),
      enforced: rowAccessStatus === "scoped" && !isAdminBypass,
    }),
    [isAdminBypass, records, rowAccessStatus, user],
  );

  useEffect(() => {
    fetchData("sectors");
    fetchData("categories");
    fetchData("subCategories");
  }, [fetchData]);

  const loadAllProductFilterOptions = useCallback(async () => {
    setProductFilterLoading(true);
    try {
      const productService = new ProductService();
      const allRows = [];
      let page = 1;
      let lastPage = 1;

      do {
        const result = await productService.getSelector({
          status: "approved",
          limit: PRODUCT_FILTER_PAGE_SIZE,
          page,
        });
        const rows = Array.isArray(result?.data)
          ? result.data
          : Array.isArray(result)
            ? result
            : [];
        allRows.push(...rows);
        lastPage = Math.max(
          1,
          Number(result?.meta?.lastPage ?? result?.meta?.last_page) || 1,
        );
        page += 1;
      } while (page <= lastPage && page <= PRODUCT_FILTER_MAX_PAGES);

      // setProductFilterOptions(
      //   allRows.map((product) =>
      //     toSelectOption(product, ["productName", "label", "name", "productId"]),
      //   ),
      setProductFilterOptions(
  allRows.map((product) => toProductSelectOption(product)),
);
    
    } catch (error) {
      console.error("Failed to load product filter options:", error);
      setProductFilterOptions([]);
    } finally {
      setProductFilterLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllProductFilterOptions();
  }, [loadAllProductFilterOptions]);

  const sectorOptions = useMemo(() => {
    const scoped = filterSectorOptionsByAccess(
      (sectorData || [])
        .filter((sector) => isFarmOrMainInventorySector(sector))
        .map((sector) => buildSectorOption(sector)),
      user,
      records,
    );

    if (!scope.companyIds.size) return scoped;

    return scoped.filter((option) => {
      const companyId = Number(option.raw?.companyId);
      return !Number.isFinite(companyId) || scope.companyIds.has(companyId);
    });
  }, [scope.companyIds, sectorData, user, records]);

  const categoryOptions = useMemo(
    () =>
      (categoryData || []).map((category) =>
        toSelectOption(category, ["label", "name", "categoryName"]),
      ),
    [categoryData],
  );

  const subCategoryOptions = useMemo(
    () =>
      (subCategoryData || []).map((subCategory) =>
        toSelectOption(subCategory, ["label", "subCategoryName", "name"]),
      ),
    [subCategoryData],
  );

  const productOptions = productFilterOptions;

  const selectedSectorMeta = useMemo(() => {
    const match = sectorOptions.find(
      (option) => String(option.value) === String(filters.sectorId),
    );
    if (!match) return null;
    return {
      sectorId: match.value,
      sectorName: match.raw?.name || match.searchLabel || "",
    };
  }, [filters.sectorId, sectorOptions]);

  useEffect(() => {
    onSectorMetaChange?.(selectedSectorMeta);
  }, [onSectorMetaChange, selectedSectorMeta]);

  const handleSectorFilterChange = (nextSectorId) => {
    const prevSectorId = filters.sectorId;
    if (
      prevSectorId &&
      nextSectorId &&
      String(prevSectorId) !== String(nextSectorId)
    ) {
      onClearDirectStagedSelections?.();
    }
    setFilters((prev) => ({
      ...prev,
      sectorId: nextSectorId,
    }));
  };

  const loadProducts = useCallback(
    async ({ showSpinner = true } = {}) => {
      if (!canLoad || !filters.sectorId) {
        setProducts([]);
        return;
      }

      if (showSpinner) setLoading(true);
      setError("");

      try {
        const result = await purchaseRequisitionService.getPlannerDirectProducts(
          {
            sectorId: filters.sectorId,
            categoryId: filters.categoryId || undefined,
            subCategoryId: filters.subCategoryId || undefined,
            childCategoryId: filters.childCategoryId || undefined,
            productId: filters.productId || undefined,
            showLowStock: filters.showLowStock || undefined,
            showOutOfStock: filters.showOutOfStock || undefined,
            limit: 100,
          },
        );
        const items = result?.items || [];
        setProducts(items);
      } catch (loadError) {
        const message = purchaseRequisitionService.getErrorMessage(
          loadError,
          "Failed to load direct requisition products",
        );
        setError(message);
        setProducts([]);
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [
      canLoad,
      filters,
      purchaseRequisitionService,
    ],
  );

  useEffect(() => {
    if (!filters.sectorId) {
      setProducts([]);
      return;
    }
    loadProducts();
  }, [filters.sectorId, filters.categoryId, filters.subCategoryId, filters.childCategoryId, filters.productId, filters.showLowStock, filters.showOutOfStock, loadProducts]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await Promise.all([
        fetchData("sectors", { force: true }),
        fetchData("categories", { force: true }),
        fetchData("subCategories", { force: true }),
        loadAllProductFilterOptions(),
        loadChildCategoryOptions(),
      ]);
      await loadProducts({ showSpinner: false });
    } finally {
      setSyncing(false);
    }
  };

  const toggleProductSelection = (product, selected) => {
    const productId = directProductKey(product);
    if (!productId) return;

    onDirectProductPlansChange?.((prev) => {
      const next = { ...prev };
      if (selected) {
        next[productId] = {
          ...prev[productId],
          selected: true,
          action: "purchase",
          purchaseQty: prev[productId]?.purchaseQty ?? "1",
          bucketOrder:
            prev[productId]?.bucketOrder ?? nextBucketOrder(),
        };
      } else {
        delete next[productId];
      }
      return next;
    });
    onDirectProductSnapshotChange?.(
      productId,
      selected ? withSelectionSector(product, selectedSectorMeta, filters.sectorId) : null,
    );
  };

  const allVisibleSelected =
    products.length > 0 &&
    products.every((product) =>
      Boolean(directProductPlans[directProductKey(product)]?.selected),
    );

  const handleSelectAll = (selected) => {
    onDirectProductPlansChange?.((prev) => {
      const next = { ...prev };
      products.forEach((product) => {
        const productId = directProductKey(product);
        if (!productId) return;
        if (selected) {
          next[productId] = {
            ...prev[productId],
            selected: true,
            action: "purchase",
            purchaseQty: prev[productId]?.purchaseQty ?? "1",
            bucketOrder:
              prev[productId]?.bucketOrder ?? nextBucketOrder(),
          };
        } else {
          delete next[productId];
        }
      });
      return next;
    });
    products.forEach((product) => {
      const productId = directProductKey(product);
      if (!productId) return;
      onDirectProductSnapshotChange?.(
        productId,
        selected ? withSelectionSector(product, selectedSectorMeta, filters.sectorId) : null,
      );
    });
  };

  const handleClearFilters = () => {
    setFilters({ ...EMPTY_DIRECT_FILTERS });
    setProducts([]);
    setError("");
    setFilterResetKey((key) => key + 1);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-slate-200/70 px-3 py-3 dark:border-slate-700/70">
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-2.5 dark:border-slate-700/80 dark:bg-slate-950/40">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
              Direct product filters
            </p>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <ScmSectionSyncButton
                onClick={handleSync}
                syncing={syncing}
                disabled={syncing || !canLoad}
                label="Reload direct product grid"
              />
              <button
                type="button"
                onClick={handleClearFilters}
                title="Clear filters"
                aria-label="Clear filters"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-gradient-to-r from-rose-500 to-rose-600 px-2 py-1 text-[10px] font-semibold text-white shadow-sm transition hover:from-rose-600 hover:to-rose-700 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
              >
                <XMarkIcon className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                Clear filters
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            <div className="min-w-0">
              <LabelField className="mb-1 text-[10px]" required>
                Sector
              </LabelField>
              <SearchableSelect
                key={`direct-sector-${filterResetKey}`}
                placeholder="Select sector"
                options={sectorOptions}
                value={filters.sectorId}
                onChange={(event) =>
                  handleSectorFilterChange(event.target.value)
                }
                formatOptionLabel={formatSectorOption}
                menuPortalTarget={menuPortal}
                className="text-xs"
                styles={DIRECT_FILTER_SELECT_STYLES}
              />
            </div>
            <div className="min-w-0">
              <LabelField className="mb-1 text-[10px]">Category</LabelField>
              <SearchableSelect
                key={`direct-category-${filterResetKey}`}
                placeholder="All"
                options={categoryOptions}
                value={filters.categoryId}
                onChange={(event) =>
                  setFilters((prev) => ({
                    ...prev,
                    categoryId: event.target.value,
                  }))
                }
                menuPortalTarget={menuPortal}
                className="text-xs"
                styles={DIRECT_FILTER_SELECT_STYLES}
              />
            </div>
            <div className="min-w-0">
              <LabelField className="mb-1 text-[10px]">Sub-category</LabelField>
              <SearchableSelect
                key={`direct-subcategory-${filterResetKey}`}
                placeholder="All"
                options={subCategoryOptions}
                value={filters.subCategoryId}
                onChange={(event) =>
                  setFilters((prev) => ({
                    ...prev,
                    subCategoryId: event.target.value,
                  }))
                }
                menuPortalTarget={menuPortal}
                className="text-xs"
                styles={DIRECT_FILTER_SELECT_STYLES}
              />
            </div>
            <div className="min-w-0">
              <LabelField className="mb-1 text-[10px]">Child category</LabelField>
              <SearchableSelect
                key={`direct-childcategory-${filterResetKey}`}
                placeholder="All"
                options={childCategoryOptions}
                value={filters.childCategoryId}
                onChange={(event) =>
                  setFilters((prev) => ({
                    ...prev,
                    childCategoryId: event.target.value,
                  }))
                }
                menuPortalTarget={menuPortal}
                className="text-xs"
                styles={DIRECT_FILTER_SELECT_STYLES}
              />
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-[1_1_220px]">
              <LabelField className="mb-1 text-[10px]">Product</LabelField>
              <SearchableSelect
                key={`direct-product-${filterResetKey}`}
                placeholder={
                  productFilterLoading ? "Loading products..." : "All"
                }
                options={productOptions}
                value={filters.productId}
                onChange={(event) =>
                  setFilters((prev) => ({
                    ...prev,
                    productId: event.target.value,
                  }))
                }
                isLoading={productFilterLoading}
                menuPortalTarget={menuPortal}
                className="text-xs"
                styles={DIRECT_FILTER_SELECT_STYLES}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 shadow-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={filters.showLowStock}
                  onChange={(event) =>
                    setFilters((prev) => ({
                      ...prev,
                      showLowStock: event.target.checked,
                    }))
                  }
                  className="h-3 w-3 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                Show low stock
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 shadow-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={filters.showOutOfStock}
                  onChange={(event) =>
                    setFilters((prev) => ({
                      ...prev,
                      showOutOfStock: event.target.checked,
                    }))
                  }
                  className="h-3 w-3 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                Show out of stock
              </label>
            </div>
          </div>
        </div>
      </div>

      {!filters.sectorId ? (
        <div className="flex min-h-[12rem] flex-1 flex-col items-center justify-center p-8">
          <ScmEmptyState
            icon="heroicons:building-office-2"
            title="Select a sector"
            description="Choose a farm or main inventory sector to load products with stock context."
          />
        </div>
      ) : loading ? (
        <div className="flex min-h-[12rem] flex-1 items-center justify-center p-8 text-sm text-slate-500">
          Loading products…
        </div>
      ) : error ? (
        <div className="flex min-h-[12rem] flex-1 flex-col items-center justify-center p-8">
          <ScmEmptyState
            icon="heroicons:exclamation-triangle"
            title="Could not load products"
            description={error}
          />
        </div>
      ) : !products.length ? (
        <div className="flex min-h-[12rem] flex-1 flex-col items-center justify-center p-8">
          <ScmEmptyState
            icon="heroicons:cube"
            title="No matching products"
            description="Adjust filters or stock toggles to find products for direct requisition."
          />
        </div>
      ) : (
        <div
          className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-2"
          style={{
            scrollbarWidth: "thin",
            WebkitOverflowScrolling: "touch",
          }}
        >
          <div className="overflow-hidden rounded-xl border border-slate-200/60 shadow-sm dark:border-slate-700/60">
            <div className="overflow-x-auto" style={{ scrollbarWidth: "thin" }}>
              <table
                className="w-full text-left text-[12px]"
                style={{ minWidth: "680px" }}
              >
                <colgroup>
                  <col style={{ width: "28px" }} />
                  <col style={{ width: "28%" }} />
                  <col style={{ width: "22%" }} />
                  <col style={{ width: "12%" }} />
                  <col style={{ width: "12%" }} />
                  <col style={{ width: "10%" }} />
                </colgroup>
                <thead className="border-b border-slate-200 bg-slate-50 text-[12px] uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                  <tr>
                    <th className="px-1.5 py-1.5">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={(event) =>
                          handleSelectAll(event.target.checked)
                        }
                        className="h-3 w-3 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        title="Select all visible products"
                      />
                    </th>
                    <th className="px-2 py-1.5 font-bold">Product</th>
                    <th className="px-2 py-1.5 font-bold">Category</th>
                    <th className="px-2 py-1.5 font-bold">Stock</th>
                    <th className="px-2 py-1.5 font-bold">Status</th>
                    <th className="px-2 py-1.5 font-bold">Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {products.map((product) => {
                    const productId = directProductKey(product);
                    const selected = Boolean(
                      directProductPlans[productId]?.selected,
                    );
                    const badge = stockStatusBadge(product);
                    const code = product.productCode || "";
                    const categoryText = [
                      product.category,
                      product.subCategory,
                      product.childCategory,
                    ]
                      .filter(Boolean)
                      .join(" / ");

                    return (
                      <tr
                        key={productId}
                        className={`transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${rowHighlightClass(product)}`}
                      >
                        <td className="px-1.5 py-1.5 align-middle">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={(event) =>
                              toggleProductSelection(
                                product,
                                event.target.checked,
                              )
                            }
                            className="h-3 w-3 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                        </td>
                        <td className="px-2 py-1.5 align-middle">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {product.productName || "Unknown product"}
                          </div>
                          {code ? (
                            <div className="text-[10px] text-slate-400">
                              {code}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-2 py-1.5 align-middle text-slate-600 dark:text-slate-300">
                          {categoryText || "—"}
                        </td>
                        <td className="px-2 py-1.5 align-middle font-semibold text-slate-700 dark:text-slate-200">
                          {formatQty(product.sectorStockQty ?? 0)}
                        </td>
                        <td className="px-2 py-1.5 align-middle">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 align-middle text-slate-600 dark:text-slate-300">
                          {product.unit || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-2 flex items-center gap-1 px-1 text-[10px] text-slate-400">
            <Icon icon="heroicons:information-circle" className="text-xs" />
            {products.length} product{products.length === 1 ? "" : "s"} at{" "}
            {selectedSectorMeta?.sectorName || "selected sector"}
          </p>
        </div>
      )}
    </div>
  );
}