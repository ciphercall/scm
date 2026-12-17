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
import TransportService from "@/services/TransportService";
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
const transportService = new TransportService();

const FILTER_LABEL_CLASSNAME =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";
const DATE_INPUT_CLASSNAME =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 text-xs dark:border-gray-700 dark:bg-gray-800";

const PERSONAL_USE_ISSUE_TYPE_ID = "38";

const USAGE_OPTIONS = [
  { value: "", label: "All usage" },
  { value: "vehicle", label: "Vehicle Use" },
  { value: "personal", label: "Personal Use" },
];

const formatNumber = (v) =>
  Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

// local-date helpers (toISOString would shift the day in UTC+6)
// const pad = (n) => String(n).padStart(2, "0");
// const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// const defaultFrom = () => {
//   const d = new Date();
//   return toDateStr(new Date(d.getFullYear(), d.getMonth(), 1));
// };
// const defaultTo = () => toDateStr(new Date());

function SummaryCard({ label, value }) {
  return (
    <div className="rounded border border-gray-200 bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-800">
      <div className="text-[11px] text-gray-500 dark:text-gray-300">{label}</div>
      <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">{value}</div>
    </div>
  );
}

export default function VehicleStockIndex() {
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [vehicleFilter, setVehicleFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [usageFilter, setUsageFilter] = useState("");
  const [problemTypeFilter, setProblemTypeFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");

  const [vehicleOptions, setVehicleOptions] = useState([]);
  const [productOptions, setProductOptions] = useState([]);
  const [problemTypeOptions, setProblemTypeOptions] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);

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

// const printView = useScmSummaryPrint("vehicle_stock_summary_report", {
//   canPrint,
//   buildListParams: () => ({
//     dateFrom: dateFrom || undefined,
//     dateTo: dateTo || undefined,
//     vehicleId: vehicleFilter || undefined,
//     productId: productFilter || undefined,
//     categoryId: categoryFilter || undefined,
//     usageType: usageFilter || undefined,
//     problemTypeId: problemTypeFilter || undefined,
//     sectorId: sectorFilter || undefined,
//   }),
//   fetchListPage: ({ page, limit, ...filters }) =>
//     custodyService.getVehicleSummary({ ...filters, page, per_page: limit }),
// });

const printView = useScmSummaryPrint("vehicle_stock_summary_report", {
  canPrint,
  buildListParams: () => toQueryParams(appliedFilters),
  fetchListPage: ({ page, limit, ...filters }) =>
    custodyService.getVehicleSummary({ ...filters, page, per_page: limit }),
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

  // dropdown options, loaded once
  useEffect(() => {
    if (!canRead) return undefined;
    let active = true;
    const safe = (promise, setter) =>
      promise
        .then((opts) => active && setter(Array.isArray(opts) ? opts : []))
        .catch(() => active && setter([]));
    safe(custodyService.getVehicleOptions(), setVehicleOptions);
    safe(custodyService.getVehicleProductOptions(), setProductOptions);
    safe(custodyService.getVehicleCategoryOptions(), setCategoryOptions);
    safe(transportService.getIssueTypeList(), setProblemTypeOptions);
    return () => {
      active = false;
    };
  }, [canRead]);


    const emptyApplied = () => ({
  dateFrom: "",
  dateTo: "",
  vehicleId: "",
  productId: "",
  categoryId: "",
  usageType: "",
  problemTypeId: "",
  sectorId: "",
});

const [appliedFilters, setAppliedFilters] = useState(emptyApplied);

// drop empty values so they aren't sent as ?productId=
const toQueryParams = (filters) =>
  Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v || undefined]));


  const loadRecords = useCallback(
     async ({ showLoading = true } = {}) => {
      if (showLoading) setLoading(true);
      try {
        const result = await custodyService.getVehicleSummary({
          page,
          per_page: perPage,
          ...toQueryParams(appliedFilters),
          // dateFrom: dateFrom || undefined,
          // dateTo: dateTo || undefined,
          // vehicleId: vehicleFilter || undefined,
          // productId: productFilter || undefined,
          // categoryId: categoryFilter || undefined,
          // usageType: usageFilter || undefined,
          // problemTypeId: problemTypeFilter || undefined,
          // sectorId: sectorFilter || undefined,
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
        toast.error(custodyService.getErrorMessage(error, "Failed to load vehicle stock."));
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
    {
      name: "Vehicle No",
      selector: (r) => r.vehicleLabel || "Unlinked vehicle",
      width: "150px",
    },
    {
      name: "Usage",
      cell: (r) => (
        <span
          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
            r.usageType === "personal"
              ? "bg-amber-100 text-amber-800"
              : "bg-blue-100 text-blue-800"
          }`}
        >
          {r.usageType === "personal" ? "Personal Use" : "Vehicle Use"}
        </span>
      ),
      width: "130px",
    },
    {
  name: "Sector",
  selector: (r) => r.sectorName || "-",
  cell: (r) => <ScmSectorBadge name={r.sectorName} />,
  width: "160px",
},
    { name: "Product", selector: (r) => r.productName, grow: 2 },
    { name: "Consumed", selector: (r) => formatNumber(r.consumedQty), right: true, width: "110px" },
    { name: "Returned", selector: (r) => formatNumber(r.returnedQty), right: true, width: "110px" },
    { name: "Balance", selector: (r) => formatNumber(r.balanceQty), right: true, width: "110px" },
    { name: "Value", selector: (r) => formatNumber(r.consumedValue), right: true, width: "120px" },
  ];




 const applyFilters = () => {
  setAppliedFilters({
    dateFrom,
    dateTo,
    vehicleId: vehicleFilter,
    productId: productFilter,
    categoryId: categoryFilter,
    usageType: usageFilter,
    problemTypeId: problemTypeFilter,
    sectorId: sectorFilter,
  });
  setPage(1);
};

const resetFilters = () => {
  setDateFrom("");
  setDateTo("");
  setVehicleFilter("");
  setProductFilter("");
  setCategoryFilter("");
  setUsageFilter("");
  setProblemTypeFilter("");
  setSectorFilter("");
  setAppliedFilters(emptyApplied());
  setPage(1);
};

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Vehicle stock access required"
        message="This account does not have stock custody read permission."
      />
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <ScmPageHeader
  title="Vehicle Stock"
  subtitle="Products consumed by each vehicle and the balance for the selected period."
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
    variant="primary"
    onClick={printView.toggleSummaryView}
  />
  {/* {canCreate && !printView.showPrintView ? (
    <ScmActionButton
      icon="heroicons:plus"
      label="Assign Stock"
      variant="primary"
      onClick={() => navigate("/vehicle-stock-create")}
    />
  ) : null} */}
</ScmPageHeader>

{printView.showPrintView ? (
  <DocumentPdfViewerPanel
    documentType="vehicle_stock_summary_report"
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
        title="Vehicle stock filters"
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
          <label className={FILTER_LABEL_CLASSNAME}>Vehicle</label>
          <ScmSearchableSelect
            value={vehicleFilter}
            onChange={setVehicleFilter}
            options={[{ value: "", label: "All vehicles" }, ...vehicleOptions]}
            placeholder="All vehicles"
          />
        </div>
        <div className="min-w-0">
          <label className={FILTER_LABEL_CLASSNAME}>Usage Type</label>
          <ScmSearchableSelect
            value={usageFilter}
            onChange={setUsageFilter}
            options={USAGE_OPTIONS}
            placeholder="All usage"
          />
        </div>
        <div className="min-w-0">
          <label className={FILTER_LABEL_CLASSNAME}>Problem Type</label>
          <ScmSearchableSelect
            value={problemTypeFilter}
            onChange={setProblemTypeFilter}
            options={[{ value: "", label: "All problem types" }, ...problemTypeOptions]}
            placeholder="All problem types"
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
          <input type="date" value={dateFrom} max={dateTo || undefined}
            onChange={(e) => setDateFrom(e.target.value)} className={DATE_INPUT_CLASSNAME} />
        </div>
        <div className="min-w-0">
          <label className={FILTER_LABEL_CLASSNAME}>To</label>
          <input type="date" value={dateTo} min={dateFrom || undefined}
            onChange={(e) => setDateTo(e.target.value)} className={DATE_INPUT_CLASSNAME} />
        </div>
      </ScmFilterBar>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <SummaryCard label="Total Consumed" value={formatNumber(summary.totalConsumedQty)} />
        <SummaryCard label="Total Returned" value={formatNumber(summary.totalReturnedQty)} />
        <SummaryCard label="Balance" value={formatNumber(summary.totalBalanceQty)} />
        <SummaryCard label="Consumed Value" value={formatNumber(summary.totalConsumedValue)} />
      </div>

      <ScmDataTable
        title="Vehicle stock consumption"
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
