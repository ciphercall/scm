import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmAttributionCell,
  ScmDataTable,
  ScmFilterBar,
  ScmPageHeader,
  ScmSearchableSelect,
  ScmSectorBadge,
  ScmStatusBadge,
  SCM_DEFAULT_PAGE_SIZE,
} from "../../components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import {
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
  sectorLabel,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import AuthorizationService from "@/services/AuthorizationService";
import StockAlertConfigurationService from "@/services/StockAlertConfigurationService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

const service = new StockAlertConfigurationService();

const FILTER_LABEL_CLASSNAME =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";
const FILTER_CONTROL_CLASSNAME =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" },
];

function formatNumber(value) {
  if (value === null || value === undefined || value === "") return "-";
  return Number(value).toLocaleString(undefined, { maximumFractionDigits: 4 });
}

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate: "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber:
      "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
    rose: "border-rose-200 bg-rose-50/70 dark:border-rose-500/20 dark:bg-rose-500/10",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
  };

  return (
    <div
      className={`rounded-3xl border px-4 py-4 shadow-sm ${
        toneClasses[tone] || toneClasses.slate
      }`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{value}</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
    </div>
  );
}

export default function StockAlertConfigurationIndex() {
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const { fetchData, sectorData, productData } = useGlobalData();
  const authorizationService = useMemo(() => new AuthorizationService(), []);

  const canRead = authorizationService.canRender(
    [permissions.sectorStock.read],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.sectorStock.update],
    user?.permissions || [],
  );

  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    lowStock: 0,
  });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [draftFilters, setDraftFilters] = useState({
    search: "",
    sectorId: "",
    productId: "",
    isActive: "",
  });
  const [appliedFilters, setAppliedFilters] = useState(draftFilters);

  useEffect(() => {
    fetchData("sectors");
    fetchData("products");
  }, [fetchData]);

  const loadData = useCallback(
    async ({ showLoading = true } = {}) => {
      if (!canRead) return;

      if (showLoading) setLoading(true);
      try {
        const params = {
          page,
          per_page: perPage,
          search: appliedFilters.search || undefined,
          sectorId: appliedFilters.sectorId || undefined,
          productId: appliedFilters.productId || undefined,
          isActive:
            appliedFilters.isActive === ""
              ? undefined
              : appliedFilters.isActive,
        };

        const [listResult, summaryResult] = await Promise.all([
          service.getAll(params),
          service.getSummary({}),
        ]);

        setRows(listResult.items || []);
        setTotalRows(resolveServerPaginationTotal({ meta: listResult.meta, summary: listResult.summary, items: listResult.items ?? listResult.data ?? [] }));
        setSummary(summaryResult);
      } catch (error) {
        toast.error(
          service.getErrorMessage(error, "Failed to load stock alert configurations."),
        );
        setRows([]);
        setTotalRows(0);
      } finally {
        if (showLoading) setLoading(false);
      }
    },
    [appliedFilters, canRead, page, perPage],
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const sectorPlaceholder = allSectorsPlaceholderLabel(user);
  const sectorOptions = useMemo(
    () =>
      filterSectorOptionsByAccess(
        (sectorData || []).map((sector) => ({
          value: String(sector.id || sector.value),
          label: sectorLabel(sector),
        })),
        user,
      ),
    [sectorData, user],
  );

  const productOptions = useMemo(
    () =>
      (productData || []).map((product) => ({
        value: String(product.id || product.value),
        label: product.productName || product.name || product.label,
      })),
    [productData],
  );

  const handleDeactivate = async (record) => {
    if (!canUpdate || !record?.id) return;
    try {
      await service.deactivate(record.id);
      toast.success("Configuration deactivated.");
      loadData({ showLoading: false });
    } catch (error) {
      toast.error(service.getErrorMessage(error, "Failed to deactivate."));
    }
  };

  const handleActivate = async (record) => {
    if (!canUpdate || !record?.id) return;
    try {
      await service.update(record.id, { isActive: true });
      toast.success("Configuration activated.");
      loadData({ showLoading: false });
    } catch (error) {
      toast.error(service.getErrorMessage(error, "Failed to activate."));
    }
  };

  const columns = [
    {
      name: "Sector",
      selector: (row) => row.sectorName,
      grow: 1.2,
      wrap: true,
      cell: (row) => <ScmSectorBadge name={row.sectorName} />,
    },
    {
      name: "Product",
      selector: (row) => row.productName,
      grow: 1.5,
      wrap: true,
      cell: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">{row.productName || "-"}</p>
          <p className="text-[11px] text-slate-500">{row.sku || ""}</p>
        </div>
      ),
    },
    {
      name: "Min Qty",
      selector: (row) => row.minQty,
      width: "100px",
      cell: (row) => formatNumber(row.minQty),
    },
    {
      name: "Max Qty",
      selector: (row) => row.maxQty,
      width: "100px",
      cell: (row) => formatNumber(row.maxQty),
    },
    {
      name: "Reorder",
      selector: (row) => row.reorderLevel,
      width: "100px",
      cell: (row) => formatNumber(row.reorderLevel),
    },
    {
      name: "Status",
      selector: (row) => row.isActive,
      width: "110px",
      cell: (row) => (
        <ScmStatusBadge
          status={row.isActive ? "active" : "inactive"}
          label={row.isActive ? "Active" : "Inactive"}
        />
      ),
    },
    {
      id: "attribution",
      name: "Attribution",
      sortable: false,
      grow: 0,
      minWidth: "160px",
      style: { overflow: "hidden" },
      cell: (row) => <ScmAttributionCell record={row} />,
    },
    {
      name: "Actions",
      width: "220px",
      cell: (row) => (
        <div className="flex flex-wrap gap-1.5 py-1">
          <button
            type="button"
            className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            onClick={() => prefetchNavigate(`/stock-alert-configuration-details/${row.id}`)}
          >
            View
          </button>
          {canUpdate ? (
            <>
              <button
                type="button"
                className="rounded-full border border-cyan-200 px-2.5 py-1 text-[11px] font-semibold text-cyan-700 hover:bg-cyan-50 dark:border-cyan-800 dark:text-cyan-300"
                onClick={() => prefetchNavigate(`/stock-alert-configuration-edit/${row.id}`)}
              >
                Edit
              </button>
              {row.isActive ? (
                <button
                  type="button"
                  className="rounded-full border border-amber-200 px-2.5 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300"
                  onClick={() => handleDeactivate(row)}
                >
                  Deactivate
                </button>
              ) : (
                <button
                  type="button"
                  className="rounded-full border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300"
                  onClick={() => handleActivate(row)}
                >
                  Activate
                </button>
              )}
            </>
          ) : null}
        </div>
      ),
    },
  ];

  if (!canRead) {
    return (
      <div className="min-w-0 w-full space-y-4">
        <ScmPageHeader
          title="Stock Alert Configuration"
          description="Configure min/max stock thresholds per product and sector."
        />
        <ScmAccessScopeNotice message="You do not have permission to view stock alert configurations." />
      </div>
    );
  }

  return (
    <div className="min-w-0 w-full space-y-5">
      <ScmPageHeader
        title="Stock Alert Configuration"
        description="Manage sector-level min/max thresholds used for stock alerts. Runtime alert events remain under Inventory → Stock Alerts."
        actions={
          canUpdate ? (
            <ScmActionButton
              label="New Configuration"
              onClick={() => prefetchNavigate("/stock-alert-configuration-create")}
            />
          ) : null
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Total"
          value={formatNumber(summary.total)}
          note="Configured product–sector pairs"
          tone="slate"
        />
        <SummaryCard
          label="Active"
          value={formatNumber(summary.active)}
          note="Used by alert generation"
          tone="emerald"
        />
        <SummaryCard
          label="Inactive"
          value={formatNumber(summary.inactive)}
          note="Paused configurations"
          tone="amber"
        />
        <SummaryCard
          label="Below Min"
          value={formatNumber(summary.lowStock)}
          note="Active policies under min qty"
          tone="rose"
        />
      </div>

      <ScmFilterBar
        title="Filters"
        description="Filter by sector, product, status, or search text."
        onSearch={() => {
          setPage(1);
          setAppliedFilters({ ...draftFilters });
        }}
        onReset={() => {
          const empty = { search: "", sectorId: "", productId: "", isActive: "" };
          setDraftFilters(empty);
          setAppliedFilters(empty);
          setPage(1);
        }}
      >
        <div>
          <label className={FILTER_LABEL_CLASSNAME}>Search</label>
          <input
            className={FILTER_CONTROL_CLASSNAME}
            value={draftFilters.search}
            onChange={(event) =>
              setDraftFilters((current) => ({ ...current, search: event.target.value }))
            }
            placeholder="Product or sector name"
          />
        </div>
        <div>
          <label className={FILTER_LABEL_CLASSNAME}>Sector</label>
          <ScmSearchableSelect
            value={draftFilters.sectorId}
            onChange={(value) =>
              setDraftFilters((current) => ({ ...current, sectorId: value }))
            }
            options={[{ value: "", label: sectorPlaceholder }, ...sectorOptions]}
          />
        </div>
        <div>
          <label className={FILTER_LABEL_CLASSNAME}>Product</label>
          <ScmSearchableSelect
            value={draftFilters.productId}
            onChange={(value) =>
              setDraftFilters((current) => ({ ...current, productId: value }))
            }
            options={[{ value: "", label: "All products" }, ...productOptions]}
          />
        </div>
        <div>
          <label className={FILTER_LABEL_CLASSNAME}>Status</label>
          <select
            className={FILTER_CONTROL_CLASSNAME}
            value={draftFilters.isActive}
            onChange={(event) =>
              setDraftFilters((current) => ({
                ...current,
                isActive: event.target.value,
              }))
            }
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value || "all"} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </ScmFilterBar>

      <ScmDataTable
        columns={columns}
        data={rows}
        progressPending={loading}
        pagination
        paginationServer
        paginationTotalRows={totalRows}
        paginationDefaultPage={page}
        paginationPerPage={perPage}
        tableKey="stock-alert-configuration-index-v2"
        onChangePage={setPage}
        onChangeRowsPerPage={(nextPerPage, nextPage) => {
          setPerPage(nextPerPage);
          setPage(nextPage);
        }}
      />
    </div>
  );
}
