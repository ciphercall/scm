import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmFilterBar,
  ScmPageHeader,
  ScmSearchableSelect,
  ScmSectorBadge,
  SCM_DEFAULT_PAGE_SIZE,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import StockCustodyService from "@/services/StockCustodyService";
import useAccessibleSectors from "@/hooks/useAccessibleSectors";
import { allSectorsPlaceholderLabel, sectorLabel } from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";

const custodyService = new StockCustodyService();

const FILTER_LABEL_CLASSNAME =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";
const DATE_INPUT_CLASSNAME =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 text-xs dark:border-gray-700 dark:bg-gray-800";

const formatNumber = (v) =>
  Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

const emptyApplied = () => ({
  dateFrom: "",
  dateTo: "",
  userId: "",
  productId: "",
  categoryId: "",
  sectorId: "",
  includeInactive: "", // "" = active employees only (default), "1" = also show inactive
});

// drop empty values so they aren't sent as ?productId=
const toQueryParams = (filters) =>
  Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v || undefined]));

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate: "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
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

export default function UserStockIndex() {
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);

  // draft values (what the controls show)
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [userFilter, setUserFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  // applied values (what the table and print actually use)
  const [appliedFilters, setAppliedFilters] = useState(emptyApplied);

  const [userOptions, setUserOptions] = useState([]);
  const [productOptions, setProductOptions] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);

  const showInactive = appliedFilters.includeInactive === "1";

  // applies immediately, no need to press Search
  const toggleInactive = (checked) => {
    setAppliedFilters((prev) => ({
      ...prev,
      includeInactive: checked ? "1" : "",
    }));
    setPage(1);
  };

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.stockCustody.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.stockCustody.create],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.stockCustody.print ?? permissions.stockCustody.read],
    user?.permissions || [],
  );

  const printView = useScmSummaryPrint("user_stock_summary_report", {
    canPrint,
    buildListParams: () => toQueryParams(appliedFilters),
    fetchListPage: ({ page, limit, ...filters }) =>
      custodyService.getUserConsumptionSummary({ ...filters, page, per_page: limit }),
  });

  const { sectors } = useAccessibleSectors();
  const sectorPlaceholder = allSectorsPlaceholderLabel(user);
  const sectorOptions = useMemo(
    () =>
      (sectors || []).map((sector) => ({
        value: String(sector.id || sector.value),
        label: sectorLabel(sector, `Sector ${sector.id || sector.value}`),
      })),
    [sectors],
  );

  // product + category dropdowns, loaded once
  useEffect(() => {
    if (!canRead) return undefined;
    let active = true;
    custodyService
      .getUserFilterOptions()
      .then((opts) => {
        if (!active) return;
        setProductOptions(opts.products);
        setCategoryOptions(opts.categories);
      })
      .catch(() => {
        if (!active) return;
        setProductOptions([]);
        setCategoryOptions([]);
      });
    return () => {
      active = false;
    };
  }, [canRead]);

  // employee options follow the selected sector and the inactive toggle
  useEffect(() => {
    if (!canRead) return undefined;
    let active = true;
    custodyService
      .getUserFilterOptions({
        ...(sectorFilter ? { sectorId: sectorFilter } : {}),
        ...(showInactive ? { includeInactive: 1 } : {}),
      })
      .then((opts) => {
        if (!active) return;
        setUserOptions(opts.users);
        setUserFilter((current) =>
          current && !opts.users.some((u) => u.value === current) ? "" : current,
        );
      })
      .catch(() => {
        if (active) setUserOptions([]);
      });
    return () => {
      active = false;
    };
  }, [canRead, sectorFilter, showInactive]);

  const loadRecords = useCallback(
    async ({ showLoading = true } = {}) => {
      if (showLoading) setLoading(true);
      try {
        const result = await custodyService.getUserConsumptionSummary({
          page,
          per_page: perPage,
          ...toQueryParams(appliedFilters),
        });
        setRecords(result.items || []);
        setSummary(result.summary || {});
        setTotalRows(
          resolveServerPaginationTotal({
            meta: result.meta,
            summary: result.summary,
            items: result.items ?? [],
          }),
        );
      } catch (error) {
        toast.error(custodyService.getErrorMessage(error, "Failed to load user stock."));
        setRecords([]);
        setSummary({});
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

  const columns = [
    { name: "Emp ID", selector: (r) => r.holderEmpId || "-", width: "110px" },
    { name: "Employee", selector: (r) => r.holderName || `#${r.holderId}`, grow: 1.5 },
    {
      name: "Sector",
      selector: (r) => r.sectorName || "-",
      cell: (r) => <ScmSectorBadge name={r.sectorName} />,
      width: "160px",
    },
    { name: "Product", selector: (r) => r.productName, grow: 2 },
    { name: "Assigned", selector: (r) => formatNumber(r.consumedQty), right: true, width: "110px" },
    { name: "Returned", selector: (r) => formatNumber(r.returnedQty), right: true, width: "110px" },
    { name: "Balance", selector: (r) => formatNumber(r.balanceQty), right: true, width: "110px" },
    { name: "Value", selector: (r) => formatNumber(r.consumedValue), right: true, width: "120px" },
  ];

  // keeps the current inactive toggle when Search is pressed
  const applyFilters = () => {
    setAppliedFilters((prev) => ({
      dateFrom,
      dateTo,
      userId: userFilter,
      productId: productFilter,
      categoryId: categoryFilter,
      sectorId: sectorFilter,
      includeInactive: prev.includeInactive,
    }));
    setPage(1);
  };

  const resetFilters = () => {
    setDateFrom("");
    setDateTo("");
    setUserFilter("");
    setProductFilter("");
    setCategoryFilter("");
    setSectorFilter("");
    setAppliedFilters(emptyApplied());
    setPage(1);
  };

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="User stock access required"
        message="This account does not have stock custody read permission."
      />
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <ScmPageHeader
        title="Employee Stock"
        subtitle="Products assigned to each employee and the balance for the selected period."
      >
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        <ScmActionButton
          icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
          label={printView.showPrintView ? "Back to Table" : "Print Report"}
          variant="secondary"
          onClick={printView.toggleSummaryView}
        />
        {canCreate && !printView.showPrintView ? (
          <ScmActionButton
            icon="heroicons:plus"
            label="Assign Stock"
            variant="primary"
            onClick={() => navigate("/user-stock-create")}
          />
        ) : null}
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="user_stock_summary_report"
          rows={resolvePrintRows(printView, records)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : records,
              { orientation: printView.printOrientation },
            )
          }
        />
      ) : (
        <>
          <ScmFilterBar
            title="Employee stock filters"
            onSearch={applyFilters}
            onReset={resetFilters}
          >
            <div className="min-w-0">
              <label className={FILTER_LABEL_CLASSNAME}>Sector</label>
              <ScmSearchableSelect
                value={sectorFilter}
                onChange={setSectorFilter}
                options={[{ value: "", label: sectorPlaceholder }, ...sectorOptions]}
                placeholder={sectorPlaceholder}
              />
            </div>
            <div className="min-w-0">
              <label className={FILTER_LABEL_CLASSNAME}>Employee</label>
              <ScmSearchableSelect
                value={userFilter}
                onChange={setUserFilter}
                options={[{ value: "", label: "All employees" }, ...userOptions]}
                placeholder="All employees"
              />
            </div>
            <div className="min-w-0">
              <label className={FILTER_LABEL_CLASSNAME}>Category</label>
              <ScmSearchableSelect
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={[{ value: "", label: "All categories" }, ...categoryOptions]}
                placeholder="All categories"
              />
            </div>
            <div className="min-w-0 col-span-2">
              <label className={FILTER_LABEL_CLASSNAME}>Product</label>
              <ScmSearchableSelect
                value={productFilter}
                onChange={setProductFilter}
                options={[{ value: "", label: "All products" }, ...productOptions]}
                placeholder="All products"
              />
            </div>
            <div className="min-w-0">
              <label className={FILTER_LABEL_CLASSNAME}>From</label>
              <input
                type="date"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(e) => setDateFrom(e.target.value)}
                className={DATE_INPUT_CLASSNAME}
              />
            </div>
            <div className="min-w-0">
              <label className={FILTER_LABEL_CLASSNAME}>To</label>
              <input
                type="date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(e) => setDateTo(e.target.value)}
                className={DATE_INPUT_CLASSNAME}
              />
            </div>
            <div className="min-w-0 flex items-end pb-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-700 dark:text-gray-100">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => toggleInactive(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300"
                />
                Show inactive employee stock
              </label>
            </div>
          </ScmFilterBar>

          <section className="grid gap-4 md:grid-cols-4">
            <SummaryCard label="Total assigned" value={formatNumber(summary.totalConsumedQty)} note="Quantity assigned in the period." />
            <SummaryCard label="Total returned" value={formatNumber(summary.totalReturnedQty)} note="Quantity returned to stock." tone="cyan" />
            <SummaryCard label="Balance qty" value={formatNumber(summary.totalBalanceQty)} note="Still held by users." tone="emerald" />
            <SummaryCard label="Assigned value" value={formatNumber(summary.totalConsumedValue)} note="At unit cost." />
          </section>

          <ScmDataTable
            title="Employee stock consumption"
            columns={columns}
            data={records}
            loading={loading}
            onSync={() => loadRecords({ showLoading: false })}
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
        </>
      )}
    </div>
  );
}