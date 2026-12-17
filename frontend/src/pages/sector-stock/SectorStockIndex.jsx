import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmFilterBar,
  ScmFilterField,
  ScmPageHeader,
  ScmSearchableSelect,
  SCM_DEFAULT_PAGE_SIZE,
  SCM_FILTER_CONTROL_CLASSNAME,
} from "@/components/scm";
import DatePicker from "@/components/scm/DatePicker";
import Button from "@/components/ui/Button";
import permissions from "@/constant/permissions";
import { STOCK_CONDITION_OPTIONS } from "@/constant/stockDomain";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import AuthorizationService from "@/services/AuthorizationService";
import SectorStockService from "@/services/SectorStockService";
import { sectorCodeOf, sectorLabel } from "@/services/SectorService";
import SectorStockPolicyForm from "./SectorStockPolicyForm";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";

const sectorStockService = new SectorStockService();

const VIEW_TABS = [
  { value: "stock", label: "Stock lines" },
  { value: "policies", label: "Policies" },
];

const STOCK_POOL_TABS = [
  { value: "available", label: "Available" },
  { value: "in_custody", label: "In Custody" },
  { value: "quarantine", label: "Recheck" },
  { value: "in_repair", label: "In Repair" },
  { value: "warranty_hold", label: "Warranty Hold" },
];

function clampDateValue(value) {
  return value ? String(value).slice(0, 10) : "";
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function formatCurrency(value) {
  return `৳${formatNumber(value)}`;
}

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate: "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber:
      "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    indigo:
      "border-indigo-200 bg-indigo-50/70 dark:border-indigo-500/20 dark:bg-indigo-500/10",
  };

  return (
    <div className={`rounded-3xl border px-4 py-4 shadow-sm ${toneClasses[tone] || toneClasses.slate}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{value}</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
    </div>
  );
}

export default function SectorStockIndex() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSectorId = searchParams.get("sectorId") || "";
  const { user } = useSelector((state) => state.auth);
  const { fetchData, sectorData, categoryData, subCategoryData, productData } =
    useGlobalData();
  const [sectorId, setSectorId] = useState(initialSectorId);
  const [overview, setOverview] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [stockPool, setStockPool] = useState("available");
  const [stockConditionFilter, setStockConditionFilter] = useState("all");
  const [includeZeroStock, setIncludeZeroStock] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [subcategoryFilter, setSubcategoryFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [batchFilter, setBatchFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [batchOptions, setBatchOptions] = useState([]);
  const [activeView, setActiveView] = useState("stock");
  const [policies, setPolicies] = useState([]);
  const [editingPolicy, setEditingPolicy] = useState(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.sectorStock.read],
    user?.permissions || [],
  );
  const canUpdatePolicies = authorizationService.canRender(
    [permissions.sectorStock.update],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.sectorStock.read],
    user?.permissions || [],
  );
  const printView = useDocumentPrintView("sector_stock_summary_report", {
    canPrint,
    tableKey: "sector-stock-lines",
  });

  useEffect(() => {
    fetchData("sectors");
    fetchData("categories");
    fetchData("subCategories");
    fetchData("products");
  }, [fetchData]);

  useEffect(() => {
    const loadBatchOptions = async () => {
      try {
        const options = await sectorStockService.stockService.getBatchNumberSelector();
        setBatchOptions(Array.isArray(options) ? options : []);
      } catch (error) {
        console.error("Failed to load batch number options:", error);
        setBatchOptions([]);
      }
    };
    loadBatchOptions();
  }, []);

  useEffect(() => {
    if (initialSectorId) {
      setSectorId(initialSectorId);
    }
  }, [initialSectorId]);

  const loadSectorStock = async ({ showLoading = true } = {}) => {
    if (!sectorId) {
      setOverview(null);
      setProducts([]);
      setTotalRows(0);
      return;
    }

    if (showLoading) setLoading(true);

    try {
      const isUsedCondition = stockConditionFilter === "used";
      const effectiveStockPool = isUsedCondition ? "in_custody" : stockPool;
      const effectiveStockCondition = isUsedCondition
        ? undefined
        : stockPool === "available" && stockConditionFilter !== "all"
          ? stockConditionFilter
          : undefined;

      const [overviewResult, productResult] = await Promise.all([
        sectorStockService.getOverview(sectorId),
        sectorStockService.getProducts(sectorId, {
          page,
          limit: perPage,
          stockPool: effectiveStockPool,
          stockCondition: effectiveStockCondition,
          includeZeroStock: includeZeroStock ? 1 : undefined,
          search: search || undefined,
          categoryId: categoryFilter || undefined,
          subcategoryId: subcategoryFilter || undefined,
          productId: productFilter || undefined,
          batchNo: batchFilter || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        }),
      ]);
      setOverview(overviewResult);
      setProducts(productResult.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: productResult.meta, summary: productResult.summary, items: productResult.items ?? productResult.data ?? [] }));
    } catch (error) {
      toast.error(sectorStockService.getErrorMessage(error, "Failed to load sector stock."));
      setOverview(null);
      setProducts([]);
      setTotalRows(0);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const loadPolicies = async () => {
    if (!sectorId) {
      setPolicies([]);
      return;
    }

    try {
      const rows = await sectorStockService.getPolicies(sectorId);
      setPolicies(rows || []);
    } catch (error) {
      toast.error(sectorStockService.getErrorMessage(error, "Failed to load sector policies."));
      setPolicies([]);
    }
  };

  useEffect(() => {
    if (!canRead) return undefined;
    if (activeView === "stock") {
      loadSectorStock();
    } else {
      loadPolicies();
    }
    return undefined;
  }, [
    canRead,
    sectorId,
    page,
    perPage,
    stockPool,
    stockConditionFilter,
    includeZeroStock,
    search,
    categoryFilter,
    subcategoryFilter,
    productFilter,
    batchFilter,
    startDate,
    endDate,
    activeView,
  ]);

  useEffect(() => {
    setPage(1);
  }, [stockPool, stockConditionFilter]);

  const categoryOptions = useMemo(
    () =>
      (categoryData || []).map((category) => ({
        value: String(category.value ?? category.id),
        label: category.label ?? category.name,
      })),
    [categoryData],
  );

  const subCategoryOptions = useMemo(
    () =>
      (subCategoryData || []).map((subCategory) => ({
        value: String(subCategory.value ?? subCategory.id),
        label:
          subCategory.label ??
          subCategory.name ??
          subCategory.subCategoryName ??
          `Subcategory ${subCategory.id}`,
        categoryId: subCategory.categoryId,
      })),
    [subCategoryData],
  );

  const productOptions = useMemo(
    () =>
      (productData || []).map((product) => ({
        value: String(product.value ?? product.id),
        label: product.label ?? product.name ?? product.productName,
        categoryId: product.categoryId,
        subCategoryId: product.subCategoryId,
      })),
    [productData],
  );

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
        (product) => String(product.categoryId) === String(categoryFilter),
      );
    }
    if (subcategoryFilter) {
      data = data.filter(
        (product) => String(product.subCategoryId) === String(subcategoryFilter),
      );
    }
    return data;
  }, [productOptions, categoryFilter, subcategoryFilter]);

  const sectorOptions = useMemo(
    () =>
      (sectorData || []).map((sector) => {
        const code = sectorCodeOf(sector);

        return {
          value: String(sector.value ?? sector.id),
          label: sectorLabel(sector, sector.label ?? sector.name ?? ""),
          code: code === "" ? "" : String(code),
        };
      }),
    [sectorData],
  );

  // The selected sector, resolved from the same catalog the picker uses so the
  // read-only code can be shown in the overview card and the print header.
  const selectedSector = useMemo(() => {
    if (!sectorId) {
      return null;
    }

    const match = (sectorData || []).find(
      (sector) => String(sector.value ?? sector.id) === String(sectorId),
    );

    if (match) {
      return match;
    }

    return overview?.sector || null;
  }, [sectorData, sectorId, overview]);

  const selectedSectorLabel = useMemo(() => {
    const label = sectorLabel(
      selectedSector || overview?.sector || null,
      "",
    );

    return label || "Sector";
  }, [selectedSector, overview]);

  const selectedSectorCode = useMemo(() => {
    const code = sectorCodeOf(selectedSector || overview?.sector || null);
    return code === "" ? "" : String(code);
  }, [selectedSector, overview]);

  const policyColumns = [
    { name: "SKU", selector: (record) => record.sku, width: "110px" },
    { name: "Product", selector: (record) => record.productName, grow: 2 },
    {
      name: "Min",
      selector: (record) => formatNumber(record.minQty),
      right: true,
      width: "90px",
    },
    {
      name: "Reorder",
      selector: (record) => formatNumber(record.reorderLevel),
      right: true,
      width: "100px",
    },
    {
      name: "Max",
      selector: (record) => formatNumber(record.maxQty),
      right: true,
      width: "90px",
    },
    {
      name: "Safety",
      selector: (record) => formatNumber(record.safetyStock),
      right: true,
      width: "90px",
    },
    {
      name: "Status",
      cell: (record) => (
        <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold uppercase dark:bg-slate-800">
          {record.isActive ? "active" : "inactive"}
        </span>
      ),
      width: "100px",
    },
    {
      name: "Actions",
      cell: (record) =>
        canUpdatePolicies ? (
          <button
            type="button"
            className="text-sm font-semibold text-cyan-700 dark:text-cyan-300"
            onClick={() => setEditingPolicy(record)}
          >
            Edit
          </button>
        ) : (
          "-"
        ),
      width: "90px",
    },
  ];

  const columns = [
    { name: "SKU", selector: (record) => record.sku, width: "110px" },
    { name: "Product", selector: (record) => record.productName, grow: 2 },
    { name: "Batch", selector: (record) => record.batchNo || "-", width: "110px" },
    {
      name: "Type",
      cell: (record) =>
        record.hasStock === false ? (
          <span className="rounded-full bg-red-50 px-2 py-1 text-xs font-semibold uppercase text-red-600 dark:bg-red-500/10 dark:text-red-300">
            No stock
          </span>
        ) : (
          <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold uppercase dark:bg-slate-800">
            {record.stockCondition === "used"
              ? "Custody"
              : record.stockCondition || record.stockPool}
          </span>
        ),
      width: "110px",
    },
    {
      name: "Available",
      cell: (record) => (
        <span className={record.hasStock === false ? "text-slate-400 dark:text-slate-500" : ""}>
          {formatNumber(record.availableQty)}
        </span>
      ),
      right: true,
      width: "110px",
    },
    {
      name: "Book Value",
      cell: (record) => (
        <span className={record.hasStock === false ? "text-slate-400 dark:text-slate-500" : ""}>
          {formatCurrency(record.bookValue)}
        </span>
      ),
      right: true,
      width: "120px",
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Sector stock access required"
        message="This account does not have sector stock read permission."
      />
    );
  }

  return (
    <>
      <div className="space-y-4 pb-6">
      <ScmPageHeader
        title="Sector Stock"
        subtitle="Sector-level stock overview, pool breakdown, and product lines."
      />



      <div className="flex flex-wrap gap-2">
        {VIEW_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setActiveView(tab.value);
              setPage(1);
            }}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              activeView === tab.value
                ? "bg-cyan-600 text-white"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {overview ? (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label={selectedSectorLabel}
            value={formatNumber(overview.totalQty)}
            note={
              selectedSectorCode
                ? `Sector code ${selectedSectorCode} · Total value ${formatCurrency(overview.totalValue)}`
                : `Total value ${formatCurrency(overview.totalValue)}`
            }
            tone="slate"
          />
          <SummaryCard label="Good qty" value={formatNumber(overview.goodQty)} note="Available good stock." tone="emerald" />
          <SummaryCard label="Used qty (custody)" value={formatNumber(overview.usedQty)} note="Used stock — always held in custody." tone="cyan" />
          <SummaryCard
            label="Custody out"
            value={formatNumber(overview.custodyOutQty)}
            note={`${overview.lowStockCount} low-stock policies`}
            tone="amber"
          />
          <SummaryCard label="In custody" value={formatNumber(overview.inCustodyQty)} note="Assigned to custody." tone="indigo" />
          <SummaryCard label="Recheck" value={formatNumber(overview.quarantineQty)} note="Held for review." tone="amber" />
          <SummaryCard label="In repair" value={formatNumber(overview.inRepairQty)} note="Repair pool quantity." tone="cyan" />
          <SummaryCard
            label="Warranty hold"
            value={formatNumber(overview.warrantyHoldQty)}
            note="Claim-related stock."
            tone="slate"
          />
        </section>
      ) : null}

            <ScmFilterBar
        title="Sector selection"
        description="Set filters, then click Search to load matching stock rows for this sector."
        fieldsLayout="stack"
        onSearch={() => {
          setSearchParams(sectorId ? { sectorId } : {});
          setPage(1);
          loadSectorStock();
        }}
        onReset={() => {
          setSectorId("");
          setSearchParams({});
          setStockPool("available");
          setStockConditionFilter("all");
          setIncludeZeroStock(false);
          setSearch("");
          setCategoryFilter("");
          setSubcategoryFilter("");
          setProductFilter("");
          setBatchFilter("");
          setStartDate("");
          setEndDate("");
          setOverview(null);
          setProducts([]);
        }}
      >
        <div className="flex flex-wrap items-end gap-x-2 gap-y-1.5 xl:flex-nowrap">
          <ScmFilterField
            label="Stock pool"
            className="min-w-[140px] flex-1 lg:min-w-[160px]"
          >
            <ScmSearchableSelect
              value={stockPool}
              onChange={(value) => {
                setStockPool(value);
                if (value !== "available") {
                  setStockConditionFilter("all");
                }
              }}
              options={STOCK_POOL_TABS}
              placeholder="Select pool"
            />
          </ScmFilterField>
          {stockPool === "available" ? (
            <div className="flex shrink-0 items-end pb-[3px]">
              <div className="inline-flex rounded-full border border-slate-200 p-0.5 dark:border-slate-700">
                {STOCK_CONDITION_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      if (option.value === "used") {
                        setStockPool("in_custody");
                        setStockConditionFilter("used");
                      } else {
                        setStockPool("available");
                        setStockConditionFilter(option.value);
                      }
                    }}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                      stockConditionFilter === option.value
                        ? "bg-emerald-600 text-white"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <ScmFilterField
            label="Sector"
            htmlFor="sectorStockSectorFilter"
            className="min-w-[128px] flex-[2] lg:min-w-[300px]"
          >
            <ScmSearchableSelect
              inputId="sectorStockSectorFilter"
              value={sectorId}
              onChange={setSectorId}
              options={sectorOptions}
              placeholder="Select sector"
            />
          </ScmFilterField>
          <ScmFilterField
            label="Category"
            className="min-w-[128px] flex-1 lg:min-w-[150px]"
          >
            <ScmSearchableSelect
              value={categoryFilter}
              onChange={(value) => {
                setCategoryFilter(value);
                setSubcategoryFilter("");
                setProductFilter("");
              }}
              options={categoryOptions}
              placeholder="All categories"
            />
          </ScmFilterField>
          <ScmFilterField
            label="Subcategory"
            className="min-w-[128px] flex-1 lg:min-w-[150px]"
          >
            <ScmSearchableSelect
              value={subcategoryFilter}
              onChange={(value) => {
                setSubcategoryFilter(value);
                setProductFilter("");
              }}
              options={filteredSubCategories}
              placeholder="All subcategories"
            />
          </ScmFilterField>
          <ScmFilterField
            label="Search"
            htmlFor="sectorStockSearch"
            className="min-w-[128px] flex-1 lg:min-w-[150px]"
          >
            <input
              id="sectorStockSearch"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by product or SKU..."
              className={SCM_FILTER_CONTROL_CLASSNAME}
            />
          </ScmFilterField>
        </div>

        <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(140px,1fr)_minmax(200px,2fr)_minmax(130px,1fr)_minmax(130px,1fr)]">
          <ScmFilterField label="Batch No." htmlFor="sectorStockBatchFilter">
            <ScmSearchableSelect
              inputId="sectorStockBatchFilter"
              value={batchFilter}
              onChange={setBatchFilter}
              options={batchOptions}
              placeholder="All batch numbers"
            />
          </ScmFilterField>
          <ScmFilterField label="Product" htmlFor="sectorStockProductFilter">
            <ScmSearchableSelect
              inputId="sectorStockProductFilter"
              value={productFilter}
              onChange={setProductFilter}
              options={filteredProducts}
              placeholder="All products"
            />
          </ScmFilterField>
          <ScmFilterField label="Expiry from" htmlFor="sectorStockStartDate">
            <DatePicker
              id="sectorStockStartDate"
              value={clampDateValue(startDate)}
              placeholder="DD/MM/YYYY"
              onChange={(dateStr) => setStartDate(dateStr)}
            />
          </ScmFilterField>
          <ScmFilterField label="Expiry to" htmlFor="sectorStockEndDate">
            <DatePicker
              id="sectorStockEndDate"
              value={clampDateValue(endDate)}
              placeholder="DD/MM/YYYY"
              onChange={(dateStr) => setEndDate(dateStr)}
            />
          </ScmFilterField>
        </div>

        <label className="flex w-fit items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-100">
          <input
            type="checkbox"
            checked={includeZeroStock}
            onChange={(event) => {
              setIncludeZeroStock(event.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
          />
          Show 0-stock products
        </label>
      </ScmFilterBar>

      {activeView === "stock" ? (
        <div className="space-y-3">
          {canPrint ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {printView.showPrintView ? (
                <PrintOrientationToggle
                  value={printView.printOrientation}
                  onChange={printView.setPrintOrientation}
                />
              ) : null}
              <Button
                text={printView.showPrintView ? "Back to Table" : "Print Report"}
                icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
                className="btn-sm bg-slate-900 text-white dark:bg-slate-700"
                onClick={printView.toggleSummaryView}
              />
            </div>
          ) : null}

          {printView.showPrintView ? (
            <DocumentPdfViewerPanel
              documentType="sector_stock_summary_report"
              rows={products}
              printRecord={printView.generatedPrintRecord}
              loading={printView.printLoading}
              fetchProgress={printView.printFetchProgress}
              orientation={printView.printOrientation}
              filters={{
                ...(sectorId ? { Sector: selectedSectorLabel } : {}),
                ...(selectedSectorCode
                  ? { "Sector code": selectedSectorCode }
                  : {}),
                "Stock pool": stockPool,
                ...(stockConditionFilter && stockConditionFilter !== "all"
                  ? { "Stock condition": stockConditionFilter }
                  : {}),
              }}
              onGenerateBarcode={() =>
                printView.generateSummaryBarcode(products, {
                  orientation: printView.printOrientation,
                })
              }
            />
          ) : (
            <ScmDataTable
              title="Sector stock lines"
              tableKey="sector-stock-lines"
              columns={columns}
              data={products}
              loading={loading}
              onSync={() => loadSectorStock({ showLoading: false })}
              syncing={loading}
              paginationServer
              paginationDefaultPage={page}
              paginationTotalRows={totalRows}
              onChangePage={setPage}
              onChangeRowsPerPage={(nextPerPage, nextPage) => {
                setPerPage(nextPerPage);
                setPage(nextPage);
              }}
              paginationPerPage={perPage}
            />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {canUpdatePolicies ? (
            <SectorStockPolicyForm
              sectorId={sectorId}
              companyId={user?.companyId || overview?.sector?.companyId}
              policy={editingPolicy}
              onSaved={() => {
                setEditingPolicy(null);
                loadPolicies();
                loadSectorStock({ showLoading: false });
              }}
              onCancel={() => setEditingPolicy(null)}
            />
          ) : null}
          <ScmDataTable
            title="Sector stock policies"
            columns={policyColumns}
            data={policies}
            loading={loading}
            onSync={loadPolicies}
            syncing={loading}
          />
        </div>
      )}
    </div>
    <DocumentSinglePreviewModal
      open={printView.singlePreviewOpen}
      onClose={printView.closeSinglePreview}
      documentType="sector_stock_summary_report"
      sourceRecord={printView.singlePreviewSource}
      printRecord={printView.singlePreviewRecord}
      loading={printView.singlePreviewLoading}
      fetchProgress={printView.printFetchProgress}
    />
    </>
  );
}
