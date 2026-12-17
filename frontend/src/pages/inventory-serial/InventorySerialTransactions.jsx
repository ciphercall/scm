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
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import InventorySerialService from "@/services/InventorySerialService";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { filterSectorOptionsByAccess } from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import TransportService from "@/services/TransportService";
import {
  TRANSACTION_TYPE_LABEL,
  REFERENCE_TYPE_LABEL,
  holderTypeLabel,
} from "./inventorySerialConstants";

const FILTER_LABEL_CLASSNAME =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";

const FILTER_CONTROL_CLASSNAME =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

const TRANSACTION_TYPE_STYLES = {
  qc_received:
    "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
  qc_passed:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  qc_rejected:
    "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  grn_received:
    "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
  stock_in:
    "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300",
  transfer_out:
    "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
  transfer_receive:
    "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300",
  issue:
    "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  return:
    "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  custody_assign:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  warranty_claim:
    "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300",
  warranty_sent:
    "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300",
  warranty_received:
    "bg-lime-100 text-lime-700 dark:bg-lime-900/30 dark:text-lime-300",
  repair_sent:
    "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300",
  repair_received:
    "bg-lime-100 text-lime-700 dark:bg-lime-900/30 dark:text-lime-300",
  adjustment:
    "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300",
  damaged:
    "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  lost:
    "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  disposed:
    "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300",
};

function formatDateTime(value) {
  if (!value) return "-";

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) {
    return value;
  }

  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatTypeLabel(value) {
  return String(value || "unknown")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function transactionTypeLabel(value) {
  return TRANSACTION_TYPE_LABEL?.[value] || formatTypeLabel(value);
}

function referenceTypeLabel(value) {
  return REFERENCE_TYPE_LABEL?.[value] || formatTypeLabel(value);
}

function transactionTypeClass(value) {
  return (
    TRANSACTION_TYPE_STYLES[value] ||
    "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
  );
}

function serialDisplay(row = {}) {
  return row.serial_no || row.serialNo || row.serial?.serial_no || "-";
}

function productDisplay(row = {}) {
  return (
    row.product_name ||
    row.productName ||
    row.product?.productName ||
    `Product #${row.productId || "-"}`
  );
}

function sectorDisplay(row = {}, side = "current") {
  if (side === "from") {
    return (
      row.from_sector_name ||
      row.fromSectorName ||
      row.fromSector?.name ||
      "-"
    );
  }

  if (side === "to") {
    return (
      row.to_sector_name ||
      row.toSectorName ||
      row.toSector?.name ||
      "-"
    );
  }

  return row.sector_name || row.sectorName || row.serial?.sector_name || "-";
}

function holderDisplay(row = {}, side = "from") {
  if (side === "from") {
    const name = row.from_holder_name || row.fromHolderName;
    if (!name) return "";
    const type = row.fromHolderType;
    return type ? `${holderTypeLabel(type)} · ${name}` : name;
  }

  const name = row.to_holder_name || row.toHolderName;
  if (!name) return "";
  const type = row.display_to_holder_type || row.toHolderType;
  return type ? `${holderTypeLabel(type)} · ${name}` : name;
}

function referenceDisplay(row = {}) {
  return (
    row.reference_no ||
    row.referenceNo ||
    `${referenceTypeLabel(row.referenceType)} #${row.referenceId || "-"}`
  );
}

export default function InventorySerialTransactions() {
  const { user } = useSelector((state) => state.auth);

  const serviceRef = useRef(null);

  if (!serviceRef.current) {
    serviceRef.current = new InventorySerialService();
  }

  const authorizationService = useMemo(() => new AuthorizationService(), []);

  const canRead = authorizationService.canRender(
    [permissions.stockManagement.read],
    user?.permissions || [],
  );

  const canPrint = authorizationService.canRender(
    [permissions.stockManagement.print],
    user?.permissions || [],
  );

  const {
    fetchData,
    productData = [],
    sectorData = [],
  } = useGlobalData() || {};

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [filterSyncing, setFilterSyncing] = useState(false);

  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({});

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);

  const [search, setSearch] = useState("");
  const [serialSearch, setSerialSearch] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [vehicleFilter, setVehicleFilter] = useState("");
  const [vehicleOptions, setVehicleOptions] = useState([]);   
  const [typeFilter, setTypeFilter] = useState("");
  const [referenceTypeFilter, setReferenceTypeFilter] = useState("");
  const [referenceId, setReferenceId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  useEffect(() => {
    if (!fetchData) return;

    fetchData("products");
    fetchData("sectors");
  }, [fetchData]);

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
  

  const loadVehicleOptions = async () => {
  try {
    const options = await new TransportService().getVehicleActiveList();
    setVehicleOptions(options);
  } catch (error) {
    toast.error("Failed to load vehicles.");
    setVehicleOptions([]);
  }
};

useEffect(() => {
  loadVehicleOptions();
}, []);

  const productOptions = useMemo(
    () =>
      (productData || []).map((item) => {
        const value = item.value ?? item.id;
        const name =
          item.productName ??
          item.name ??
          item.label ??
          `Product #${value}`;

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

  const typeOptions = useMemo(
    () =>
      Object.entries(TRANSACTION_TYPE_LABEL || {}).map(([value, label]) => ({
        value,
        label,
      })),
    [],
  );

  const referenceTypeOptions = useMemo(
    () =>
      Object.entries(REFERENCE_TYPE_LABEL || {}).map(([value, label]) => ({
        value,
        label,
      })),
    [],
  );

  const printView = useScmSummaryPrint(
    "inventory_serial_transaction_summary_report",
    {
      canPrint,
      buildListParams: () => ({
        search: search || undefined,
        serial: serialSearch || undefined,
        productId: productFilter || undefined,
        sectorId: sectorFilter || undefined,
        vehicleId: vehicleFilter || undefined,
        transactionType: typeFilter || undefined,
        referenceType: referenceTypeFilter || undefined,
        referenceId: referenceId || undefined,
        startDate: dateFrom || undefined,
        endDate: dateTo || undefined,
      }),
      fetchListPage: ({ page: printPage, limit, ...printFilters }) =>
        serviceRef.current.getTransactionList({
          ...printFilters,
          page: printPage,
          per_page: limit,
        }),
    },
  );

  const buildParams = () => ({
    page,
    per_page: perPage,

    search: search || undefined,
    serial: serialSearch || undefined,

    productId: productFilter || undefined,
    sectorId: sectorFilter || undefined,
    vehicleId: vehicleFilter || undefined,


    transactionType: typeFilter || undefined,
    referenceType: referenceTypeFilter || undefined,
    referenceId: referenceId || undefined,

    startDate: dateFrom || undefined,
    endDate: dateTo || undefined,
  });

  const loadTransactions = async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }

    try {
      const response = await serviceRef.current.getTransactionList(buildParams());

      setRows(response?.items || []);

      setSummary(response?.summary || {});

      setTotalRows(
        resolveServerPaginationTotal({
          meta: response?.meta,
          summary: response?.summary,
          items: response?.items || [],
        }),
      );
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          "Failed to load serial transactions.",
      );

      setRows([]);
      setSummary({});
      setTotalRows(0);
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    loadTransactions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canRead, page, perPage]);

  const handleSearch = () => {
    setPage(1);
    loadTransactions();
  };

  const handleReset = () => {
    setSearch("");
    setSerialSearch("");
    setProductFilter("");
    setSectorFilter("");
    setVehicleFilter("");
    setTypeFilter("");
    setReferenceTypeFilter("");
    setReferenceId("");
    setDateFrom("");
    setDateTo("");
    setPage(1);

    setTimeout(() => {
      loadTransactions();
    }, 0);
  };

  const handleSync = async () => {
    setSyncing(true);

    try {
      await loadTransactions({ showLoading: false });
    } finally {
      setSyncing(false);
    }
  };

  const handleSyncFilters = async () => {
    if (!fetchData) return;

    setFilterSyncing(true);

    try {
      await Promise.all([
        fetchData("products", { force: true }),
        fetchData("sectors", { force: true }),
         loadVehicleOptions(),
      ]);
    } finally {
      setFilterSyncing(false);
    }
  };

  const totalTransactions =
    summary.totalTransactions ??
    summary.total ??
    totalRows ??
    0;

  const serialCount =
    summary.serialCount ??
    summary.uniqueSerials ??
    0;

  const productCount =
    summary.productCount ??
    summary.uniqueProducts ??
    0;

  const referenceCount =
    summary.referenceCount ??
    summary.uniqueReferences ??
    0;

  const latestTransaction =
    summary.latestTransactionDate ||
    rows?.[0]?.transactionDate ||
    null;

  const columns = [
    {
      name: "Date",
      selector: (row) => row.transactionDate,
      sortable: true,
      width: "160px",
      cell: (row) => (
        <span className="text-xs text-slate-700 dark:text-slate-300">
          {formatDateTime(row.transactionDate)}
        </span>
      ),
    },
    {
      name: "Transaction",
      selector: (row) => row.transactionType,
      sortable: true,
      width: "150px",
      cell: (row) => (
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${transactionTypeClass(
            row.transactionType,
          )}`}
        >
          {row.transactionTypeLabel ||
            transactionTypeLabel(row.transactionType)}
        </span>
      ),
    },
    {
      name: "Serial No",
      selector: (row) => serialDisplay(row),
      sortable: true,
      grow: 1.2,
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-sm font-semibold text-slate-900 dark:text-white">
            {serialDisplay(row)}
          </p>

          {row.barcode_no || row.barcodeNo ? (
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              Barcode: {row.barcode_no || row.barcodeNo}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      name: "Product",
      selector: (row) => productDisplay(row),
      sortable: true,
      grow: 1.6,
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
            {productDisplay(row)}
          </p>

          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            ID: {row.product_code || row.productCode || row.productId || "-"}
          </p>
        </div>
      ),
    },
    {
      name: "Reference",
      selector: (row) => referenceDisplay(row),
      sortable: true,
      grow: 1.35,
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-sky-700 dark:text-sky-300">
            {referenceDisplay(row)}
          </p>

          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {row.referenceTypeLabel ||
              referenceTypeLabel(row.referenceType)}{" "}
            · ID {row.referenceId}
          </p>
        </div>
      ),
    },
    {
      name: "From",
      selector: (row) => sectorDisplay(row, "from"),
      sortable: true,
      width: "150px",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-xs text-slate-700 dark:text-slate-300">
            {sectorDisplay(row, "from")}
          </p>
          {holderDisplay(row, "from") ? (
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {holderDisplay(row, "from")}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      name: "To",
      selector: (row) => sectorDisplay(row, "to"),
      sortable: true,
      width: "150px",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-xs text-slate-700 dark:text-slate-300">
            {sectorDisplay(row, "to")}
          </p>
          {holderDisplay(row, "to") ? (
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {holderDisplay(row, "to")}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      name: "Status",
      selector: (row) => row.status,
      sortable: true,
      width: "105px",
      cell: (row) => (
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            row.status === "completed"
              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
              : "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
          }`}
        >
          {formatTypeLabel(row.status || "completed")}
        </span>
      ),
    },
    {
      name: "Remarks",
      selector: (row) => row.remarks || "",
      sortable: false,
      grow: 1.2,
      cell: (row) => (
        <span
          className="block max-w-[260px] truncate text-xs text-slate-600 dark:text-slate-300"
          title={row.remarks || ""}
        >
          {row.remarks || "—"}
        </span>
      ),
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Serial transaction access required"
        message="This account does not have stock read permission, so serial transaction history is hidden."
      />
    );
  }

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader
        title="Inventory Serial Transactions"
        subtitle="Complete lifecycle history for serialized inventory items"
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
          variant="primary"
          onClick={printView.toggleSummaryView}
        />
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="inventory_serial_transaction_summary_report"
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
          <section className="rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <div className="inline-flex rounded-full bg-sky-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-700 dark:bg-sky-900/30 dark:text-sky-300">
                  Serial lifecycle ledger
                </div>

                <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                  Serial transaction overview
                </h2>

                <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Track QC, GRN, stock, transfer, receive, issue, return,
                  warranty, repair, adjustment and disposal history.
                </p>
              </div>

              <ScmSectionSyncButton
                onClick={handleSync}
                syncing={loading || syncing}
                disabled={loading || syncing}
                label="Sync serial transactions"
              />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <SummaryCard
                title="Transactions"
                value={totalTransactions}
                tone="slate"
              />

              <SummaryCard
                title="Unique serials"
                value={serialCount}
                tone="cyan"
              />

              <SummaryCard
                title="Products"
                value={productCount}
                tone="emerald"
              />

              <SummaryCard
                title="References"
                value={referenceCount}
                tone="amber"
              />

              <SummaryCard
                title="Latest activity"
                value={latestTransaction ? formatDateTime(latestTransaction) : "-"}
                tone="indigo"
                compact
              />
            </div>
          </section>

          <ScmFilterBar
            title="Transaction filters"
            onReset={handleReset}
            onSearch={handleSearch}
            onSync={handleSyncFilters}
            syncing={filterSyncing}
            syncDisabled={filterSyncing}
            syncLabel="Sync serial filters"
          >
            <div>
              <label className={FILTER_LABEL_CLASSNAME}>Search</label>

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className={FILTER_CONTROL_CLASSNAME}
                placeholder="Reference / remarks..."
              />
            </div>

            <div>
              <label className={FILTER_LABEL_CLASSNAME}>Serial No</label>

              <input
                value={serialSearch}
                onChange={(event) => setSerialSearch(event.target.value)}
                className={FILTER_CONTROL_CLASSNAME}
                placeholder="Serial number..."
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
                options={productOptions}
                placeholder="All products"
                formatOptionLabel={(option) => (
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="text-slate-800 dark:text-slate-100">
                      {option.productName ?? option.label}
                    </span>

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
              <label className={FILTER_LABEL_CLASSNAME}>Sector</label>

              <ScmSearchableSelect
                value={sectorFilter}
                onChange={(value) => {
                  setSectorFilter(value);
                  setPage(1);
                }}
                options={sectorOptions}
                placeholder="All sectors"
              />
            </div>

            <div>
      <label className={FILTER_LABEL_CLASSNAME}>Vehicle</label>

      <ScmSearchableSelect
        value={vehicleFilter}
        onChange={(value) => {
          setVehicleFilter(value);
          setPage(1);
        }}
        options={vehicleOptions}
        placeholder="All vehicles"
      />
    </div>

            <div>
              <label className={FILTER_LABEL_CLASSNAME}>Transaction Type</label>

              <ScmSearchableSelect
                value={typeFilter}
                onChange={(value) => {
                  setTypeFilter(value);
                  setPage(1);
                }}
                options={typeOptions}
                placeholder="All transaction types"
              />
            </div>

            <div>
              <label className={FILTER_LABEL_CLASSNAME}>Reference Type</label>

              <ScmSearchableSelect
                value={referenceTypeFilter}
                onChange={(value) => {
                  setReferenceTypeFilter(value);
                  setPage(1);
                }}
                options={referenceTypeOptions}
                placeholder="All reference types"
              />
            </div>

            <div>
              <label className={FILTER_LABEL_CLASSNAME}>Reference ID</label>

              <input
                type="number"
                min="1"
                value={referenceId}
                onChange={(event) => {
                  setReferenceId(event.target.value);
                  setPage(1);
                }}
                className={FILTER_CONTROL_CLASSNAME}
                placeholder="Main document ID"
              />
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
              startId="serialTransactionDateFrom"
              endId="serialTransactionDateTo"
            />
          </ScmFilterBar>

          <ScmDataTable
            title="Serial transaction ledger"
            description="Server-paged serialized inventory lifecycle by transaction, serial, product, reference and sector."
            columns={columns}
            data={rows}
            loading={loading}
            onSync={handleSync}
            syncing={loading || syncing}
            syncDisabled={loading || syncing}
            syncLabel="Sync transaction table"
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
    </div>
  );
}

function SummaryCard({ title, value, tone = "slate", compact = false }) {
  const tones = {
    slate:
      "border-slate-200/80 bg-slate-50/90 text-slate-900 dark:border-slate-700/70 dark:bg-slate-950/40 dark:text-white",
    cyan:
      "border-cyan-200/80 bg-cyan-50/90 text-cyan-950 dark:border-cyan-900/40 dark:bg-cyan-950/20 dark:text-cyan-100",
    emerald:
      "border-emerald-200/80 bg-emerald-50/90 text-emerald-950 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-100",
    amber:
      "border-amber-200/80 bg-amber-50/90 text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-100",
    indigo:
      "border-indigo-200/80 bg-indigo-50/90 text-indigo-950 dark:border-indigo-900/40 dark:bg-indigo-950/20 dark:text-indigo-100",
  };

  return (
    <div
      className={`rounded-[20px] border p-3.5 ${tones[tone] || tones.slate}`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] opacity-70">
        {title}
      </p>

      <div
        className={`mt-1.5 font-black ${
          compact ? "text-sm" : "text-2xl"
        }`}
      >
        {typeof value === "number" ? value.toLocaleString() : value}
      </div>
    </div>
  );
}