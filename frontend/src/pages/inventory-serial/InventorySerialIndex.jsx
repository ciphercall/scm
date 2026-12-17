import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ClockIcon,
  PencilSquareIcon,
  PlusIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import {
  SCM_DEFAULT_PAGE_SIZE,
  SCM_FILTER_CONTROL_CLASSNAME,
  SCM_FILTER_LABEL_CLASSNAME,
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmFilterBar,
  ScmPageHeader,
  ScmSearchableSelect,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import InventorySerialService from "@/services/InventorySerialService";
import { useGlobalData } from "@/context/GlobalDataContext";
import { filterSectorOptionsByAccess } from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import InventorySerialHistory from "./InventorySerialHistory";
import TransportService from "@/services/TransportService";
import FlockService from "@/services/FlockService";
import EmployeeService from "@/services/EmployeeService";
import ProjectService from "@/services/ProjectService";
import {
  HOLDER_TYPES,
  SERIAL_STATUSES,
  TONE_CLASSES,
  formatDate,
  holderTypeLabel,
  statusMeta,
  warrantyState,
} from "./inventorySerialConstants";

const NO_FILTERS = { search: "", productId: "", sectorId: "", status: "", holderType: "", holderId: "" };
const Badge = ({ tone, children }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE_CLASSES[tone]}`}>
    {children}
  </span>
);

const iconBtn = "rounded p-1.5 focus-visible:outline-none focus-visible:ring-2";

export default function InventorySerialIndex() {
  const { user } = useSelector((state) => state.auth);
  const service = useMemo(() => new InventorySerialService(), []);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const navigate = useNavigate();
  const { productData = [], sectorData = [], fetchData } = useGlobalData() || {};

  const canRead = authorizationService.canRender(
    [permissions.inventorySerial.read],
    user?.permissions || [],
  );

  // Print falls back to the read permission when no dedicated print permission exists.
  const canPrint = authorizationService.canRender(
    [permissions.inventorySerial.print ?? permissions.inventorySerial.read],
    user?.permissions || [],
  );

  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [filterSyncing, setFilterSyncing] = useState(false);
  const [error, setError] = useState("");

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [filters, setFilters] = useState(NO_FILTERS);

  const [historyFor, setHistoryFor] = useState(null);

  const sectorOptions = useMemo(
    () =>
      filterSectorOptionsByAccess(
        (sectorData || []).map((item) => ({
          value: item.value ?? item.id,
          label: item.label ?? item.name,
        })),
        user,
      ),
    [sectorData, user],
  );

  const productOptions = useMemo(
    () =>
      (productData || []).map((item) => {
        const value = item.value ?? item.id;
        const name = item.productName ?? item.name ?? item.label ?? `Product #${value}`;
        const code = item.productId ?? value;

        return {
          value,
          label: `${name} | ID: ${code}`,
          productName: name,
          productIdLabel: code,
        };
      }),
    [productData],
  );



const [holderOptions, setHolderOptions] = useState([]);
const [holderLoading, setHolderLoading] = useState(false);
const [holderTargets, setHolderTargets] = useState({});

const selectedSectorName = useMemo(
  () =>
    sectorOptions.find((o) => String(o.value) === String(filters.sectorId))?.label || "",
  [sectorOptions, filters.sectorId],
);

// load holder targets (departments, assets, vehicles...) once
useEffect(() => {
  service
    .getOptions()
    .then((data) => setHolderTargets(data?.holderTargets || {}))
    .catch(() => setHolderTargets({}));
}, [service]);

// reload the holder dropdown when type / sector changes
useEffect(() => {
  const type = filters.holderType;

  if (!type) {
    setHolderOptions([]);
    return;
  }

  let cancelled = false;

  const targetOptions = (key) =>
    (holderTargets?.[key] || []).map((r) => ({
      value: String(r.id),
      label: r.name,
    }));

  const loadHolders = async () => {
    setHolderLoading(true);
    try {
      let options = [];

      switch (type) {
        case "vehicle": {
          const fromOptions = targetOptions("vehicle");
          options = fromOptions.length
            ? fromOptions
            : await new TransportService().getVehicleActiveList();
          break;
        }

        case "department":
        case "asset":
          options = targetOptions(type);
          break;

        case "flock":
          options = await new FlockService().getFlockOptions(
            filters.sectorId ? { sectorId: filters.sectorId } : {},
          );
          break;

        case "employee": {
          const groups = await new EmployeeService().getBySector(selectedSectorName || null);
          const seen = new Set();
          groups.forEach((group) =>
            (group.employees || []).forEach((emp) => {
              if (seen.has(emp.value)) return;
              seen.add(emp.value);
              options.push({
                value: emp.value,
                label:
                  selectedSectorName || !emp.sectorName
                    ? emp.label
                    : `${emp.label} (${emp.sectorName})`,
              });
            }),
          );
          break;
        }

        case "project": {
          const res = await new ProjectService().getSelector();
          const list = res?.data ?? res ?? [];
          options = (Array.isArray(list) ? list : []).map((p) => ({
            value: String(p.id),
            label: p.projectName || p.name || p.title || `Project #${p.id}`,
          }));
          break;
        }

        case "sector":
          options = sectorOptions;
          break;

        default:
          options = [];
      }

      if (cancelled) return;
      setHolderOptions(options);
      setFilters((prev) =>
        prev.holderId && !options.some((o) => String(o.value) === String(prev.holderId))
          ? { ...prev, holderId: "" }
          : prev,
      );
    } catch (err) {
      if (!cancelled) {
        toast.error("Could not load the holder list.");
        setHolderOptions([]);
      }
    } finally {
      if (!cancelled) setHolderLoading(false);
    }
  };

  loadHolders();
  return () => {
    cancelled = true;
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [filters.holderType, filters.sectorId, selectedSectorName, holderTargets]);


  const printView = useScmSummaryPrint("inventory_serial_summary_report", {
    canPrint,
    buildListParams: () => ({
      search: filters.search || undefined,
      productId: filters.productId || undefined,
      sectorId: filters.sectorId || undefined,
      status: filters.status || undefined,
      holderType: filters.holderType || undefined,
      holderId: filters.holderId || undefined,
    }),
    fetchListPage: ({ page: printPage, limit, ...printFilters }) =>
      service.getAll({
        ...printFilters,
        page: printPage,
        per_page: limit,
      }),
  });

  const buildParams = useCallback(
    (overrides = {}) => {
      const next = { ...filters, ...overrides };

      return {
        page: overrides.page ?? page,
        per_page: overrides.per_page ?? perPage,
        search: next.search || undefined,
        productId: next.productId || undefined,
        sectorId: next.sectorId || undefined,
        status: next.status || undefined,
        holderType: next.holderType || undefined,
        holderId: next.holderId || undefined,
      };
    },
    [filters, page, perPage],
  );

  const load = useCallback(
    async (options = {}) => {
      if (!canRead) return;

      setLoading(true);
      setError("");

      try {
        const response = await service.getAll(buildParams(options));
        setRows(response?.items || []);
        setSummary(response?.summary || {});
        setTotalRows(
          resolveServerPaginationTotal({
            meta: response?.meta,
            summary: response?.summary,
            items: response?.items || [],
          }),
        );
      } catch (err) {
        setError(getErrorMessage(err, "Could not load serial numbers. Please try again."));
        setRows([]);
        setSummary({});
        setTotalRows(0);
      } finally {
        setLoading(false);
      }
    },
    [canRead, service, buildParams],
  );

  useEffect(() => {
    fetchData?.("products");
    fetchData?.("sectors");
  }, [fetchData]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canRead, page, perPage]);

  const setFilter = (key) => (value) => setFilters((previous) => ({ ...previous, [key]: value }));

  const handleSearch = () => {
    setPage(1);
    load({ page: 1 });
  };

  const handleReset = () => {
    setFilters(NO_FILTERS);
    setPage(1);
    load({ ...NO_FILTERS, page: 1 });
  };

  const handleSync = async () => {
    await load();
  };

  const handleSyncFilters = async () => {
    if (!fetchData) return;

    setFilterSyncing(true);
    try {
      await Promise.all([
        fetchData("products", { force: true }),
        fetchData("sectors", { force: true }),
      ]);
    } finally {
      setFilterSyncing(false);
    }
  };

  const handleDelete = async (row) => {
    if (!window.confirm(`Delete serial number ${row.serial_no}?`)) return;

    try {
      await service.delete(row.id);
      toast.success("Serial number deleted.");
      load();
    } catch (err) {
      const data = err?.response?.data;
      toast.error(data?.errors?.status?.[0] || data?.message || "Could not delete this serial number.");
    }
  };

  const columns = useMemo(() => {
    const productName = (row) =>
      row.product_name ||
      productData.find((product) => String(product.value) === String(row.productId))?.label ||
      `#${row.productId}`;

    const stats = [
      { label: "Total", value: summary.total },
      { label: "In stock", value: summary.inStock },
      { label: "With entities", value: summary.withEntities },
      { label: "Warranty ending ≤ 30 days", value: summary.warrantyExpiring30d },
    ];

    return {
      stats,
      columns: [
        {
          name: "Serial number",
          selector: (row) => row.serial_no,
          sortable: true,
          grow: 1.3,
          cell: (row) => (
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate font-mono text-sm font-semibold text-slate-900 dark:text-white">{row.serial_no}</span>
                {row.isSoftGen ? <Badge tone="slate">System</Badge> : null}
              </div>
              {row.barcode_no ? (
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">Barcode: {row.barcode_no}</p>
              ) : null}
            </div>
          ),
        },
        {
          name: "Product",
          selector: (row) => productName(row),
          sortable: true,
          grow: 1.6,
          cell: (row) => (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {row.product_name || `Product #${row.productId}`}
              </p>
            </div>
          ),
        },
        {
          name: "Sector",
          selector: (row) => row.sector_name || String(row.sectorId || ""),
          sortable: true,
          grow: 1,
          cell: (row) => (
            <span className="truncate text-xs text-slate-700 dark:text-slate-300">{row.sector_name || "—"}</span>
          ),
        },
        {
          name: "Status",
          selector: (row) => row.status,
          sortable: true,
          width: "120px",
          cell: (row) => {
            const meta = statusMeta(row.status);
            return <Badge tone={meta.tone}>{meta.label}</Badge>;
          },
        },
        {
          name: "Held by",
          selector: (row) => row.holder_name || "",
          sortable: false,
          grow: 1.2,
          cell: (row) => {
            const isQuarantine = row.status === "quarantine";
            const hasHolder = Boolean(row.holderType && row.holderId);
            return (
              <div className="min-w-0 text-xs">
                {hasHolder ? (
                  <>
                    <p className="truncate font-semibold text-slate-800 dark:text-slate-200">
                      {row.holder_name || `${holderTypeLabel(row.holderType)} #${row.holderId}`}
                    </p>
                    <p className="text-slate-500">{holderTypeLabel(row.holderType)}{row.holderType === "vehicle" ? ` · external #${row.holderId}` : ""}</p>
                  </>
                ) : (
                  <p className="text-amber-700">{isQuarantine ? "Holder unverified (legacy)" : "—"}</p>
                )}
                {isQuarantine && (
                  <>
                    <p className="font-medium text-amber-700">Quarantine{row.current_quarantine_no ? ` · ${row.current_quarantine_no}` : ""}</p>
                    {!hasHolder && row.previous_holder_name && (
                      <p className="truncate text-slate-500">Historical: {row.previous_holder_name}</p>
                    )}
                  </>
                )}
              </div>
            );
          },
        },
        {
          name: "Batch",
          selector: (row) => row.batchId || "",
          sortable: false,
          width: "110px",
          cell: (row) => (
            <span className="truncate text-xs text-slate-600 dark:text-slate-300">{row.batchId || "—"}</span>
          ),
        },
        {
          name: "Warranty",
          selector: (row) => row.expiry_date || "",
          sortable: true,
          width: "150px",
          cell: (row) => {
            const state = warrantyState(row.expiry_date);
            return (
              <div>
                {row.expiry_date ? (
                  <p className="text-xs text-slate-700 dark:text-slate-300">{formatDate(row.expiry_date)}</p>
                ) : null}
                <Badge tone={state.tone}>{state.label}</Badge>
              </div>
            );
          },
        },
        {
          name: "Actions",
          right: true,
          width: "130px",
          cell: (row) => (
            <div className="flex items-center">
              <button
                onClick={() => setHistoryFor(row)}
                aria-label={`History of ${row.serial_no}`}
                title="History"
                className={`${iconBtn} text-slate-600 hover:bg-slate-100 focus-visible:ring-slate-500 dark:text-slate-300 dark:hover:bg-slate-700/50`}
              >
                <ClockIcon className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                onClick={() => navigate(`/inventory-serial-update/${row.id}`)}
                aria-label={`Edit ${row.serial_no}`}
                title="Edit"
                className={`${iconBtn} ml-1 text-emerald-700 hover:bg-emerald-50 focus-visible:ring-emerald-600 dark:text-emerald-400 dark:hover:bg-emerald-500/10`}
              >
                <PencilSquareIcon className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                onClick={() => handleDelete(row)}
                aria-label={`Delete ${row.serial_no}`}
                title="Delete"
                className={`${iconBtn} ml-1 text-red-600 hover:bg-red-50 focus-visible:ring-red-500 dark:text-red-400 dark:hover:bg-red-500/10`}
              >
                <TrashIcon className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          ),
        },
      ],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary, productData, navigate]);

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Serial number access required"
        message="This account does not have serial-number read permission, so the serial register is hidden."
      />
    );
  }

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader
        title="Serial numbers"
        subtitle="Every serialised item with its current sector, holder, status and warranty."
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
          variant="info"
          onClick={printView.toggleSummaryView}
        />
        <button
          type="button"
          onClick={() => navigate("/inventory-serial-create")}
          className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
        >
          <PlusIcon className="h-4 w-4" aria-hidden="true" />
          Assign serial numbers
        </button>
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="inventory_serial_summary_report"
          rows={resolvePrintRows(printView, rows)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          visibleColumnLabels={printView.visibleColumnLabels}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : rows,
              { orientation: printView.printOrientation },
            )
          }
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {columns.stats.map((stat) => (
              <div
                key={stat.label}
                className="rounded-[20px] border border-slate-200/80 bg-white/95 p-3.5 shadow-[0_18px_40px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  {stat.label}
                </p>
                <p className="mt-1.5 text-2xl font-black tabular-nums text-slate-900 dark:text-white">
                  {loading ? "—" : Number(stat.value || 0).toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          {error && (
            <p role="alert" className="flex items-center justify-between gap-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
              <span>{error}</span>
              <button onClick={() => load()} className="font-medium underline focus-visible:outline-none">Retry</button>
            </p>
          )}

          <ScmFilterBar
            title="Serial filters"
            description="Search and narrow the serial register. Sector options follow your data-access scope."
            onSearch={handleSearch}
            onReset={handleReset}
            onSync={handleSyncFilters}
            syncing={filterSyncing}
            syncDisabled={filterSyncing}
            syncLabel="Sync serial filters"
          >
            <div>
              <label className={SCM_FILTER_LABEL_CLASSNAME}>Search</label>
              <input
                value={filters.search}
                onChange={(event) => setFilter("search")(event.target.value)}
                placeholder="Serial or barcode..."
                className={SCM_FILTER_CONTROL_CLASSNAME}
              />
            </div>

            <div>
              <label className={SCM_FILTER_LABEL_CLASSNAME}>Product</label>
              <ScmSearchableSelect
                inputId="serial-filter-product"
                value={filters.productId}
                onChange={(value) => setFilter("productId")(value)}
                options={productOptions}
                placeholder="All products"
                formatOptionLabel={(option) => (
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="text-slate-800 dark:text-slate-100">{option.productName ?? option.label}</span>
                    {option.productIdLabel ? (
                      <span className="whitespace-nowrap text-xs font-medium text-sky-600 dark:text-sky-400">
                        ID: {option.productIdLabel}
                      </span>
                    ) : null}
                  </span>
                )}
              />
            </div>

            <div>
              <label className={SCM_FILTER_LABEL_CLASSNAME}>Sector</label>
              <ScmSearchableSelect
                inputId="serial-filter-sector"
                value={filters.sectorId}
                onChange={(value) => setFilter("sectorId")(value)}
                options={sectorOptions}
                placeholder="All my sectors"
              />
            </div>

            <div>
              <label className={SCM_FILTER_LABEL_CLASSNAME}>Status</label>
              <select
                value={filters.status}
                onChange={(event) => setFilter("status")(event.target.value)}
                className={SCM_FILTER_CONTROL_CLASSNAME}
              >
                <option value="">All statuses</option>
                {SERIAL_STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>{status.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className={SCM_FILTER_LABEL_CLASSNAME}>Holder type</label>
              <select
                value={filters.holderType}
               onChange={(event) =>
                setFilters((prev) => ({ ...prev, holderType: event.target.value, holderId: "" }))}
                className={SCM_FILTER_CONTROL_CLASSNAME}
              >
                <option value="">All holder types</option>
                {HOLDER_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>{type.label}</option>
                ))}
              </select>
            </div>
            {filters.holderType ? (
              <div>
                <label className={SCM_FILTER_LABEL_CLASSNAME}>
                  {holderTypeLabel(filters.holderType)}
                </label>
                <ScmSearchableSelect
                  inputId="serial-filter-holder"
                  value={filters.holderId}
                  onChange={(value) => setFilter("holderId")(value)}
                  options={holderOptions}
                  isLoading={holderLoading}
                  placeholder={`All ${holderTypeLabel(filters.holderType).toLowerCase()}s`}
                />
              </div>
            ) : null}
          </ScmFilterBar>

          <ScmDataTable
            title="Serial register"
            description="Server-paged serial numbers with current location, holder, status and warranty."
            columns={columns.columns}
            data={rows}
            loading={loading}
            onSync={handleSync}
            syncing={loading}
            syncDisabled={loading}
            syncLabel="Sync serial table"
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
        </>
      )}

      <InventorySerialHistory serial={historyFor} service={service} onClose={() => setHistoryFor(null)} />
    </div>
  );
}