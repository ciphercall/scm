import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmFilterBar,
  ScmFilterField,
  ScmPageHeader,
  ScmSearchableSelect,
  ScmSectorBadge,
  ScmStatusBadge,
  SCM_DEFAULT_PAGE_SIZE,
  SCM_FILTER_CONTROL_CLASSNAME,
  SCM_PAGE_SIZE_OPTIONS,
} from "@/components/scm";
import DatePicker from "@/components/scm/DatePicker";
import permissions from "@/constant/permissions";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import AuthorizationService from "@/services/AuthorizationService";
import DepartmentService from "@/services/DepartmentService";
import FlockService from "@/services/FlockService";
import ProjectService from "@/services/ProjectService";
import StockService from "@/services/StockService";
import TransportService from "@/services/TransportService";
import EmployeeService from "@/services/EmployeeService";
import UsedStockDetailsService, {
  USED_STOCK_ISSUE_TYPE_OPTIONS,
} from "@/services/UsedStockDetailsService";
import { allSectorsPlaceholderLabel } from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import UsedStockDetailsExpandedRows from "./UsedStockDetailsExpandedRows";

const usedStockDetailsService = new UsedStockDetailsService();
const stockService = new StockService();
const transportService = new TransportService();
const employeeService = new EmployeeService();
const departmentService = new DepartmentService();
const projectService = new ProjectService();
const flockService = new FlockService();

const DEFAULT_USED_STOCK_FILTERS = {
  issueTypes: [],
  sectorFilter: "",
  categoryFilter: "",
  subcategoryFilter: "",
  productFilter: "",
  employeeFilter: "",
  vehicleFilter: "",
  departmentFilter: "",
  projectFilter: "",
  flockFilter: "",
  batchFilter: "",
  lotFilter: "",
  startDate: "",
  endDate: "",
  search: "",
};

function sanitizeUsedStockFilters(source = {}) {
  return {
    issueTypes: Array.isArray(source.issueTypes)
      ? source.issueTypes.map(String).filter(Boolean)
      : [],
    sectorFilter: String(source.sectorFilter || ""),
    categoryFilter: String(source.categoryFilter || ""),
    subcategoryFilter: String(source.subcategoryFilter || ""),
    productFilter: String(source.productFilter || ""),
    employeeFilter: String(source.employeeFilter || ""),
    vehicleFilter: String(source.vehicleFilter || ""),
    departmentFilter: String(source.departmentFilter || ""),
    projectFilter: String(source.projectFilter || ""),
    flockFilter: String(source.flockFilter || ""),
    batchFilter: String(source.batchFilter || ""),
    lotFilter: String(source.lotFilter || "").trim(),
    startDate: String(source.startDate || ""),
    endDate: String(source.endDate || ""),
    search: String(source.search || "").trim(),
  };
}

function areUsedStockFiltersEqual(left, right) {
  return (
    JSON.stringify(sanitizeUsedStockFilters(left)) ===
    JSON.stringify(sanitizeUsedStockFilters(right))
  );
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function formatCurrency(value) {
  return `৳${formatNumber(value)}`;
}

function clampDateValue(value) {
  return value ? String(value).slice(0, 10) : "";
}

// Department/Project/Flock selector payloads aren't option-shaped
// ({value,label}) out of the box, so normalize whatever comes back.
function mapToSelectOptions(list, { valueKey = "id", labelKey = "name" } = {}) {
  const source = Array.isArray(list) ? list : list?.data || [];

  return source.map((item) => ({
    value: String(item?.[valueKey] ?? item?.id ?? ""),
    label:
      item?.[labelKey] ??
      item?.name ??
      item?.title ??
      item?.projectName ??
      item?.flockName ??
      String(item?.id ?? ""),
  }));
}


// show employees by sectors.
function buildSectorEmployeeOption(emp = {}) {
  const id = emp.id ?? emp.employeeId ?? emp.value;
  const name =
    emp.employeeName ||
    emp.fullName ||
    emp.name ||
    `${emp.first_name || ""} ${emp.last_name || ""}`.trim() ||
    `Employee #${id}`;
  const empNo = emp.empNo || emp.emp_id || emp.empId || "";
  const sectorName = emp.sectorName || emp.sector_name || "";

  const withEmpNo = empNo ? `${name} (${empNo})` : name;

  return {
    value: String(id),
    label: sectorName ? `${withEmpNo} - ${sectorName}` : withEmpNo,
  };
}

const ISSUE_TYPE_BADGE_TONES = {
  sector:
    "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200",
  department:
    "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200",
  employee:
    "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200",
  vehicle:
    "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  project:
    "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200",
  flock:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
};

function IssueTypeBadge({ record }) {
  const tone =
    ISSUE_TYPE_BADGE_TONES[record?.issueType] ||
    "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200";

  return (
    <span
      className={`inline-flex min-w-[92px] justify-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}
    >
      {record?.issueTypeLabel || record?.issueType || "-"}
    </span>
  );
}

function SmallBadge({ children }) {
  if (!children) return null;
  return (
    <span className="inline-flex max-w-full items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      <span className="truncate">{children}</span>
    </span>
  );
}

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    sky: "border-sky-200 bg-sky-50/70 dark:border-sky-500/20 dark:bg-sky-500/10",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    violet:
      "border-violet-200 bg-violet-50/70 dark:border-violet-500/20 dark:bg-violet-500/10",
  };

  return (
    <div
      className={`rounded-3xl border px-4 py-4 shadow-sm ${toneClasses[tone] || toneClasses.slate}`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 truncate text-2xl font-semibold text-slate-900 dark:text-white">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
    </div>
  );
}

export default function UsedStockDetailsIndex() {
  const { user } = useSelector((state) => state.auth);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataSyncing, setDataSyncing] = useState(false);
  const [summary, setSummary] = useState({
    totalQty: 0,
    totalValue: 0,
    productCount: 0,
    holderCount: 0,
    issueCount: 0,
  });
  const [filters, setFilters] = useState({ ...DEFAULT_USED_STOCK_FILTERS });
  const [appliedFilters, setAppliedFilters] = useState({
    ...DEFAULT_USED_STOCK_FILTERS,
  });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  // Page is visible to anyone who can read stock OR stock custody.
  const canRead = authorizationService.canShowAny([
    permissions.stockManagement.read,
    permissions.stockCustody.read,
  ]);

  const {
    fetchData,
    sectorData,
    categoryData,
    subCategoryData,
    productData,
  } = useGlobalData();


  const [batchOptions, setBatchOptions] = useState([]);
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [vehicleOptions, setVehicleOptions] = useState([]);
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [projectOptions, setProjectOptions] = useState([]);
  const [flockOptions, setFlockOptions] = useState([]);

  const loadBatchOptions = useCallback(async () => {
    try {
      const options = await stockService.getBatchNumberSelector();
      setBatchOptions(Array.isArray(options) ? options : []);
    } catch (error) {
      console.error("Failed to load batch number options:", error);
      setBatchOptions([]);
    }
  }, []);

  // Employees are loaded per-sector .
  const loadEmployeeOptions = useCallback(
    async (sectorId) => {
      const sectorRecord = (sectorData || []).find(
        (s) => String(s.id || s.value) === String(sectorId),
      );
      const sectorNameForApi = sectorId
        ? sectorRecord?.name || sectorRecord?.label || sectorRecord?.salesPointName || ""
        : "";

      setEmployeesLoading(true);
      try {
        const groups = await employeeService.getBySector(sectorNameForApi || null);
        const flatEmployees = (groups || []).flatMap((group) => group.employees || []);
        const options = flatEmployees.map(buildSectorEmployeeOption);
        setEmployeeOptions(options);

        // Drop a previously-picked employee that no longer belongs to the
        // now-selected sector's scope.
        setFilters((current) =>
          current.employeeFilter && !options.some((o) => o.value === current.employeeFilter)
            ? { ...current, employeeFilter: "" }
            : current,
        );
      } catch (error) {
        console.error("Failed to load employee options:", error);
        setEmployeeOptions([]);
      } finally {
        setEmployeesLoading(false);
      }
    },
    [sectorData],
  );

  const loadVehicleOptions = useCallback(async () => {
    try {
      const options = await transportService.getVehicleActiveList();
      setVehicleOptions(Array.isArray(options) ? options : []);
    } catch (error) {
      console.error("Failed to load vehicle options:", error);
      setVehicleOptions([]);
    }
  }, []);

  const loadDepartmentOptions = useCallback(async () => {
    try {
      const departments = await departmentService.getSelector();
      setDepartmentOptions(mapToSelectOptions(departments));
    } catch (error) {
      console.error("Failed to load department options:", error);
      setDepartmentOptions([]);
    }
  }, []);

  const loadProjectOptions = useCallback(async () => {
    try {
      const projects = await projectService.getSelector();
      setProjectOptions(mapToSelectOptions(projects));
    } catch (error) {
      console.error("Failed to load project options:", error);
      setProjectOptions([]);
    }
  }, []);

  const loadFlockOptions = useCallback(async () => {
    try {
      const result = await flockService.getFlocks({ perPage: 10000 });
      const list = Array.isArray(result) ? result : result?.data || [];
      setFlockOptions(
        list.map((flock) => ({
          value: String(flock?.id ?? ""),
          label:
            flock?.flockName ||
            flock?.name ||
            `Flock ${flock?.id ?? ""}`,
        })),
      );
    } catch (error) {
      console.error("Failed to load flock options:", error);
      setFlockOptions([]);
    }
  }, []);

  useEffect(() => {
    fetchData("sectors");
    fetchData("categories");
    fetchData("subCategories");
    fetchData("products");
    loadBatchOptions();
    loadVehicleOptions();
    loadDepartmentOptions();
    loadProjectOptions();
    loadFlockOptions();
  }, [
    fetchData,
    loadBatchOptions,
    loadVehicleOptions,
    loadDepartmentOptions,
    loadProjectOptions,
    loadFlockOptions,
  ]);

  //  sector-scoped employee list .
  useEffect(() => {
    loadEmployeeOptions(filters.sectorFilter);
  }, [filters.sectorFilter, loadEmployeeOptions]);

  const sectorOptions = useMemo(
    () =>
      (sectorData || [])
        .filter((sector) => sector && (sector.id || sector.value))
        .map((sector) => ({
          value: String(sector.id || sector.value),
          label:
            sector.name || sector.label || `Sector ${sector.id || sector.value}`,
        })),
    [sectorData],
  );
  const sectorPlaceholder = allSectorsPlaceholderLabel(user);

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
      (productData || []).map((product) => {
        const value = String(product.value ?? product.id);
        const productName =
          product.label ?? product.name ?? product.productName ?? "Product";
        // Human-readable unique product code (e.g. "P266416") — distinct
        // from `value`, which is the internal numeric id.
        const productCode = product.productId ?? value;
        return {
          value,
          label: `${productName}  |  ID: ${productCode}`,
          productName,
          productIdLabel: productCode,
          categoryId: product.categoryId,
          subCategoryId: product.subCategoryId,
        };
      }),
    [productData],
  );

  const filteredSubCategories = useMemo(() => {
    if (!filters.categoryFilter) {
      return subCategoryOptions;
    }

    return subCategoryOptions.filter(
      (item) => String(item.categoryId) === String(filters.categoryFilter),
    );
  }, [subCategoryOptions, filters.categoryFilter]);

  const filteredProducts = useMemo(() => {
    let data = productOptions;

    if (filters.categoryFilter) {
      data = data.filter(
        (product) =>
          String(product.categoryId) === String(filters.categoryFilter),
      );
    }

    if (filters.subcategoryFilter) {
      data = data.filter(
        (product) =>
          String(product.subCategoryId) === String(filters.subcategoryFilter),
      );
    }

    return data;
  }, [productOptions, filters.categoryFilter, filters.subcategoryFilter]);

  const loadRecords = useCallback(
    async ({ showLoading = true } = {}) => {
      if (showLoading) setLoading(true);

      try {
        const result = await usedStockDetailsService.getDetails({
          page,
          per_page: perPage,
          issueType: appliedFilters.issueTypes.length
            ? appliedFilters.issueTypes.join(",")
            : undefined,
          sectorId: appliedFilters.sectorFilter || undefined,
          productId: appliedFilters.productFilter || undefined,
          categoryId: appliedFilters.categoryFilter || undefined,
          subcategoryId: appliedFilters.subcategoryFilter || undefined,
          employeeId: appliedFilters.employeeFilter || undefined,
          vehicleId: appliedFilters.vehicleFilter || undefined,
          departmentId: appliedFilters.departmentFilter || undefined,
          projectId: appliedFilters.projectFilter || undefined,
          flockId: appliedFilters.flockFilter || undefined,
          batchNo: appliedFilters.batchFilter || undefined,
          lotNo: appliedFilters.lotFilter || undefined,
          startDate: appliedFilters.startDate || undefined,
          endDate: appliedFilters.endDate || undefined,
          search: appliedFilters.search || undefined,
        });

        setRecords(result.items || []);
        setSummary(result.summary || {});
        setTotalRows(
          resolveServerPaginationTotal({
            meta: result.meta,
            summary: result.summary,
            items: result.items || [],
          }),
        );
      } catch (error) {
        toast.error(
          usedStockDetailsService.getErrorMessage(
            error,
            "Failed to load used stock details.",
          ),
        );
        setRecords([]);
        setSummary({
          totalQty: 0,
          totalValue: 0,
          productCount: 0,
          holderCount: 0,
          issueCount: 0,
        });
        setTotalRows(0);
      } finally {
        if (showLoading) setLoading(false);
      }
    },
    [page, perPage, appliedFilters],
  );

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return undefined;
    }

    loadRecords();
    return undefined;
  }, [canRead, loadRecords]);

  const syncRecords = useCallback(async () => {
    setDataSyncing(true);
    try {
      await loadRecords({ showLoading: false });
    } finally {
      setDataSyncing(false);
    }
  }, [loadRecords]);

  const handleFilterChange = (patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const handleSearch = () => {
    const nextFilters = sanitizeUsedStockFilters(filters);
    setFilters(nextFilters);
    setAppliedFilters(nextFilters);
    if (page === 1 && areUsedStockFiltersEqual(appliedFilters, nextFilters)) {
      loadRecords();
      return;
    }
    setPage(1);
  };

  const handleResetFilters = () => {
    const nextFilters = { ...DEFAULT_USED_STOCK_FILTERS };
    setFilters(nextFilters);
    setAppliedFilters(nextFilters);
    if (page === 1 && areUsedStockFiltersEqual(appliedFilters, nextFilters)) {
      loadRecords();
      return;
    }
    setPage(1);
  };

  const columns = [
    {
      id: "issue-type",
      name: "Type",
      cell: (record) => <IssueTypeBadge record={record} />,
      minWidth: "120px",
      center: true,
    },
    {
      id: "holder",
      name: "Holder",
      selector: (record) => record.holderName,
      grow: 2,
      minWidth: "170px",
      cell: (record) => (
        <div className="flex min-w-0 flex-col py-1">
          <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
            {record.holderName || "-"}
          </span>
          {record.holderCode ? (
            <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {record.holderCode}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      id: "product",
      name: "Product",
      selector: (record) => record.productName,
      sortable: true,
      grow: 2,
      minWidth: "190px",
      cell: (record) => (
        <div className="flex min-w-0 flex-col py-1">
          <span className="truncate text-sm font-semibold text-emerald-700 dark:text-emerald-400">
            {record.productName}
          </span>
          <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            {record.sku || "-"}
          </span>
        </div>
      ),
    },
    {
      id: "category-subcategory",
      name: "Category / Subcategory",
      grow: 1,
      minWidth: "170px",
      cell: (record) => (
        <div className="flex min-w-0 flex-col items-start gap-1 py-1">
          <SmallBadge>{record.categoryName}</SmallBadge>
          <SmallBadge>{record.subcategoryName}</SmallBadge>
          {!record.categoryName && !record.subcategoryName ? (
            <span className="text-xs text-slate-400 dark:text-slate-500">-</span>
          ) : null}
        </div>
      ),
    },
    {
      id: "sector",
      name: "Sector",
      selector: (record) => record.sectorName,
      cell: (record) => <ScmSectorBadge name={record.sectorName} />,
      minWidth: "130px",
    },
    {
      id: "batch-lot",
      name: "Batch / Lot",
      minWidth: "110px",
      cell: (record) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {record.batchNo || "-"}
          {record.lotNo ? ` / ${record.lotNo}` : ""}
        </span>
      ),
    },
    {
      id: "uom",
      name: "UOM",
      selector: (record) => record.uom,
      center: true,
      width: "80px",
    },
    {
      id: "qty",
      name: "Qty",
      selector: (record) => record.qty,
      sortable: true,
      right: true,
      width: "90px",
      cell: (record) => (
        <span className="text-sm font-bold text-sky-700 dark:text-sky-400">
          {formatNumber(record.qty)}
        </span>
      ),
    },
    {
      id: "unit-cost",
      name: "Unit Cost",
      selector: (record) => record.unitCost,
      sortable: true,
      right: true,
      minWidth: "110px",
      cell: (record) => (
        <span className="text-sm">{formatCurrency(record.unitCost)}</span>
      ),
    },
    {
      id: "total-value",
      name: "Total Value",
      selector: (record) => record.totalValue,
      sortable: true,
      right: true,
      minWidth: "120px",
      cell: (record) => (
        <span className="text-sm font-bold text-slate-900 dark:text-white">
          {formatCurrency(record.totalValue)}
        </span>
      ),
    },
    {
      id: "issue-count",
      name: "Issues",
      selector: (record) => record.issueCount,
      sortable: true,
      center: true,
      width: "90px",
      cell: (record) => (
        <span className="text-sm font-semibold">
          {formatNumber(record.issueCount)}
        </span>
      ),
    },
    {
      id: "last-issue",
      name: "Last Issue",
      selector: (record) => record.lastIssueAt,
      sortable: true,
      center: true,
      minWidth: "110px",
      cell: (record) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {record.lastIssueAt || "-"}
        </span>
      ),
    },
    {
      id: "status",
      name: "Status",
      cell: (record) => <ScmStatusBadge status={record.status} />,
      center: true,
      width: "120px",
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Used stock access required"
        message="This account does not have stock or stock custody read permission."
      />
    );
  }

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader
        title="Used Stock Details"
        subtitle="All used-condition stock by issue destination."
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <SummaryCard
          label="Total Used Qty"
          value={formatNumber(summary.totalQty)}
          note="Issued units still tracked as used."
          tone="sky"
        />
        <SummaryCard
          label="Total Used Value"
          value={formatCurrency(summary.totalValue)}
          note="Value of used stock in scope."
          tone="emerald"
        />
        <SummaryCard
          label="Products"
          value={formatNumber(summary.productCount)}
          note="Distinct products issued."
          tone="slate"
        />
        <SummaryCard
          label="Holders"
          value={formatNumber(summary.holderCount)}
          note="Distinct issue destinations."
          tone="violet"
        />
        <SummaryCard
          label="Issue Lines"
          value={formatNumber(summary.issueCount)}
          note={`${totalRows} summary rows`}
          tone="cyan"
        />
      </section>

      <ScmFilterBar
        title="Used stock filters"
        description="Set filters, then click Search to load matching used stock rows from the server."
        fieldsLayout="stack"
        onSearch={handleSearch}
        onReset={handleResetFilters}
      >
        <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <ScmFilterField
            label="Issue Type"
            htmlFor="usedStockIssueTypeFilter"
          >
            <ScmSearchableSelect
              inputId="usedStockIssueTypeFilter"
              isMulti
              value={filters.issueTypes}
              onChange={(values) =>
                handleFilterChange({
                  issueTypes: Array.isArray(values) ? values : [],
                })
              }
              options={USED_STOCK_ISSUE_TYPE_OPTIONS}
              placeholder="All issue types"
            />
          </ScmFilterField>
          <ScmFilterField label="Sector" htmlFor="usedStockSectorFilter">
            <ScmSearchableSelect
              inputId="usedStockSectorFilter"
              value={filters.sectorFilter}
              onChange={(value) =>
                handleFilterChange({ sectorFilter: value })
              }
              options={[
                { value: "", label: sectorPlaceholder },
                ...sectorOptions,
              ]}
              placeholder={sectorPlaceholder}
            />
          </ScmFilterField>
          <ScmFilterField label="Category" htmlFor="usedStockCategoryFilter">
            <ScmSearchableSelect
              inputId="usedStockCategoryFilter"
              value={filters.categoryFilter}
              onChange={(value) =>
                handleFilterChange({
                  categoryFilter: value,
                  subcategoryFilter: "",
                  productFilter: "",
                })
              }
              options={categoryOptions}
              placeholder="All categories"
            />
          </ScmFilterField>
          <ScmFilterField
            label="Subcategory"
            htmlFor="usedStockSubcategoryFilter"
          >
            <ScmSearchableSelect
              inputId="usedStockSubcategoryFilter"
              value={filters.subcategoryFilter}
              onChange={(value) =>
                handleFilterChange({
                  subcategoryFilter: value,
                  productFilter: "",
                })
              }
              options={filteredSubCategories}
              placeholder="All subcategories"
            />
          </ScmFilterField>
          <ScmFilterField label="Product" htmlFor="usedStockProductFilter">
            <ScmSearchableSelect
              inputId="usedStockProductFilter"
              value={filters.productFilter}
              onChange={(value) =>
                handleFilterChange({ productFilter: value })
              }
              options={filteredProducts}
              placeholder="All products"
              formatOptionLabel={(option) => (
                <span className="flex items-center gap-1.5 truncate">
                  <span className="text-slate-800 dark:text-slate-100">
                    {option.productName ?? option.label}
                  </span>
                  {option.productIdLabel && (
                    <span className="text-sky-600 dark:text-sky-400 font-medium text-xs whitespace-nowrap">
                      ID: {option.productIdLabel}
                    </span>
                  )}
                </span>
              )}
            />
          </ScmFilterField>
        </div>

        <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <ScmFilterField label="Employee" htmlFor="usedStockEmployeeFilter">
            <ScmSearchableSelect
              inputId="usedStockEmployeeFilter"
              value={filters.employeeFilter}
              onChange={(value) =>
                handleFilterChange({ employeeFilter: value })
              }
              options={employeeOptions}
              isLoading={employeesLoading}
              placeholder={
                employeesLoading
                  ? "Loading employees…"
                  : filters.sectorFilter
                    ? "All employees in sector"
                    : "All employees"
              }
            />
          </ScmFilterField>
          <ScmFilterField label="Vehicle" htmlFor="usedStockVehicleFilter">
            <ScmSearchableSelect
              inputId="usedStockVehicleFilter"
              value={filters.vehicleFilter}
              onChange={(value) =>
                handleFilterChange({ vehicleFilter: value })
              }
              options={vehicleOptions}
              placeholder="All vehicles"
            />
          </ScmFilterField>
          <ScmFilterField
            label="Department"
            htmlFor="usedStockDepartmentFilter"
          >
            <ScmSearchableSelect
              inputId="usedStockDepartmentFilter"
              value={filters.departmentFilter}
              onChange={(value) =>
                handleFilterChange({ departmentFilter: value })
              }
              options={departmentOptions}
              placeholder="All departments"
            />
          </ScmFilterField>
          <ScmFilterField label="Project" htmlFor="usedStockProjectFilter">
            <ScmSearchableSelect
              inputId="usedStockProjectFilter"
              value={filters.projectFilter}
              onChange={(value) =>
                handleFilterChange({ projectFilter: value })
              }
              options={projectOptions}
              placeholder="All projects"
            />
          </ScmFilterField>
          <ScmFilterField label="Flock" htmlFor="usedStockFlockFilter">
            <ScmSearchableSelect
              inputId="usedStockFlockFilter"
              value={filters.flockFilter}
              onChange={(value) =>
                handleFilterChange({ flockFilter: value })
              }
              options={flockOptions}
              placeholder="All flocks"
            />
          </ScmFilterField>
        </div>

        <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <ScmFilterField label="Batch No." htmlFor="usedStockBatchFilter">
            <ScmSearchableSelect
              inputId="usedStockBatchFilter"
              value={filters.batchFilter}
              onChange={(value) =>
                handleFilterChange({ batchFilter: value })
              }
              options={batchOptions}
              placeholder="All batch numbers"
            />
          </ScmFilterField>
          <ScmFilterField label="Lot No." htmlFor="usedStockLotFilter">
            <input
              id="usedStockLotFilter"
              value={filters.lotFilter}
              onChange={(event) =>
                handleFilterChange({ lotFilter: event.target.value })
              }
              placeholder="Lot number..."
              className={SCM_FILTER_CONTROL_CLASSNAME}
            />
          </ScmFilterField>
          <ScmFilterField label="Issued from" htmlFor="usedStockStartDate">
            <DatePicker
              id="usedStockStartDate"
              value={clampDateValue(filters.startDate)}
              placeholder="DD/MM/YYYY"
              onChange={(dateStr) =>
                handleFilterChange({ startDate: dateStr })
              }
            />
          </ScmFilterField>
          <ScmFilterField label="Issued to" htmlFor="usedStockEndDate">
            <DatePicker
              id="usedStockEndDate"
              value={clampDateValue(filters.endDate)}
              placeholder="DD/MM/YYYY"
              onChange={(dateStr) =>
                handleFilterChange({ endDate: dateStr })
              }
            />
          </ScmFilterField>
          <ScmFilterField label="Search" htmlFor="usedStockSearch">
            <input
              id="usedStockSearch"
              value={filters.search}
              onChange={(event) =>
                handleFilterChange({ search: event.target.value })
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  handleSearch();
                }
              }}
              placeholder="Product, SKU, holder, batch..."
              className={SCM_FILTER_CONTROL_CLASSNAME}
            />
          </ScmFilterField>
        </div>
      </ScmFilterBar>

      <ScmDataTable
        title="Used stock details"
        tableKey="used-stock-details-table"
        columns={columns}
        data={records}
        keyField="id"
        expandableRows
        expandableRowsComponent={UsedStockDetailsExpandedRows}
        loading={loading}
        onSync={syncRecords}
        syncing={loading || dataSyncing}
        syncDisabled={loading || dataSyncing}
        syncLabel="Sync used stock details"
        paginationServer
        paginationDefaultPage={page}
        paginationTotalRows={totalRows}
        onChangePage={setPage}
        onChangeRowsPerPage={(nextPerPage, nextPage) => {
          setPerPage(nextPerPage);
          setPage(nextPage);
        }}
        paginationPerPage={perPage}
        paginationRowsPerPageOptions={SCM_PAGE_SIZE_OPTIONS}
      />
    </div>
  );
}