import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Icon } from "@iconify/react";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmAttributionCell,
  ScmDateRangeFields,
  ScmPageHeader,
  ScmFilterBar,
  SCM_DEFAULT_PAGE_SIZE,
  ScmDataTable,
  ScmSectorBadge,
  ScmStatusBadge,
  ScmPageSkeleton,
  ScmProductHierarchyFields,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { SearchableSelect } from "@/components/ui/FromField";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import QcFailedItemService from "@/services/QcFailedItemService";
import CompanyService from "@/services/CompanyService";
import SectorService from "@/services/SectorService";
import VendorService from "@/services/VendorService";
import QcFailedReturnModal from "@/components/scm/qc/QcFailedReturnModal";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import {
  resolveAccessibleSectorIdSet,
  filterSectorOptionsByAccess,
  allSectorsPlaceholderLabel,
  sectorLabel,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

const STATUS_OPTIONS = [
  { label: "All statuses", value: "" },
  { label: "Pending", value: "pending" },
  { label: "Return draft", value: "return_draft" },
  { label: "Return in progress", value: "return_in_progress" },
  { label: "Returned", value: "returned" },
  { label: "Replacement pending", value: "replacement_pending" },
  { label: "Resolved", value: "resolved" },
];

const SUMMARY_CARDS = [
  { key: "pendingQty", label: "Pending qty", tone: "rose" },
  { key: "pendingLines", label: "Pending lines", tone: "amber" },
  { key: "returnDrafts", label: "Return drafts", tone: "sky" },
  { key: "inTransit", label: "In transit", tone: "indigo" },
  { key: "resolved", label: "Resolved", tone: "emerald" },
];

function summaryCardClass(tone) {
  const map = {
    rose: "from-rose-50 to-white border-rose-100 text-rose-700 dark:from-rose-950/40 dark:to-slate-900 dark:border-rose-900/50 dark:text-rose-300",
    amber: "from-amber-50 to-white border-amber-100 text-amber-700 dark:from-amber-950/40 dark:to-slate-900 dark:border-amber-900/50 dark:text-amber-300",
    sky: "from-sky-50 to-white border-sky-100 text-sky-700 dark:from-sky-950/40 dark:to-slate-900 dark:border-sky-900/50 dark:text-sky-300",
    indigo: "from-indigo-50 to-white border-indigo-100 text-indigo-700 dark:from-indigo-950/40 dark:to-slate-900 dark:border-indigo-900/50 dark:text-indigo-300",
    emerald: "from-emerald-50 to-white border-emerald-100 text-emerald-700 dark:from-emerald-950/40 dark:to-slate-900 dark:border-emerald-900/50 dark:text-emerald-300",
  };

  return map[tone] || map.indigo;
}

export default function QcFailedItemsIndex() {
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const companyServiceRef = useRef(new CompanyService());
  const sectorServiceRef = useRef(new SectorService());
  const vendorServiceRef = useRef(new VendorService());

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [vendorFilter, setVendorFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const hierarchy = useProductHierarchyFilters();
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [companies, setCompanies] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [returnTarget, setReturnTarget] = useState(null);
  const [returnRunning, setReturnRunning] = useState(false);

  if (!serviceRef.current) {
    serviceRef.current = new QcFailedItemService();
  }

  const qcFailedItemService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.qcFailedItem.read],
    user?.permissions || [],
  );
  const canReturn = authorizationService.canRender(
    [permissions.qcFailedItem.return],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.qcFailedItem.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("qc_failed_item_summary_report", {
    canPrint,
    tableKey: "qc-failed-items-index-v2",
    buildListParams: () => ({
      search: search || undefined,
      status: statusFilter || undefined,
      companyId: companyFilter || undefined,
      sectorId: sectorFilter || undefined,
      vendorId: vendorFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      ...hierarchy.queryParams,
    }),
    fetchListPage: (params) => qcFailedItemService.getAll(params),
    applyClientFilter: (rows) =>
      accessibleSectorIds === null
        ? rows
        : rows.filter(
            (row) => row.sectorId && accessibleSectorIds.has(Number(row.sectorId)),
          ),
  });
  const hasCachedPageData = records.length > 0 || Object.keys(summary).length > 0;
  const showPageSkeleton = loading && !hasCachedPageData;
const accessibleSectorIds = useMemo(
  () => resolveAccessibleSectorIdSet(user),
  [user]
);

const accessibleSectors = useMemo(
  () => filterSectorOptionsByAccess(sectors, user),
  [sectors, user]
);

const filteredRecords = useMemo(() => {
  if (accessibleSectorIds === null) {
    return records;
  }
  return records.filter((row) => row.sectorId && accessibleSectorIds.has(Number(row.sectorId)));
}, [records, accessibleSectorIds]);

  const filterParams = useMemo(
    () => ({
      limit: perPage,
      page,
      search: search || undefined,
      status: statusFilter || undefined,
      companyId: companyFilter || undefined,
      sectorId: sectorFilter || undefined,
      vendorId: vendorFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      ...hierarchy.queryParams,
    }),
    [
      perPage,
      page,
      search,
      statusFilter,
      companyFilter,
      sectorFilter,
      vendorFilter,
      startDate,
      endDate,
      hierarchy.appliedKey,
      hierarchy.queryParams,
    ],
  );

  async function loadRecords({ showLoading = true } = {}) {
    if (!canRead) {
      setRecords([]);
      setLoading(false);
      return;
    }

    if (showLoading) {
      setLoading(true);
    } else {
      setTableSyncing(true);
    }
    setError("");

    try {
      const [listResponse, summaryResponse] = await Promise.all([
        qcFailedItemService.getAll(filterParams),
        qcFailedItemService.getSummary(filterParams),
      ]);
      setRecords(listResponse.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: listResponse.meta, summary: listResponse.summary, items: listResponse.items ?? listResponse.data ?? [] }));
      setSummary(summaryResponse || {});
    } catch (err) {
      setError(qcFailedItemService.getErrorMessage(err, "Failed to load QC failed items."));
      if (showLoading) {
        setRecords([]);
        setTotalRows(0);
      }
    } finally {
      if (showLoading) {
        setLoading(false);
      } else {
        setTableSyncing(false);
      }
    }
  }

  useEffect(() => {
    let active = true;

    async function loadLookups() {
      try {
        const [companyRows, sectorRows, vendorRows] = await Promise.all([
          companyServiceRef.current.getSelector(),
          sectorServiceRef.current.getSectorFilterList(),
          vendorServiceRef.current.getSelector({ page: 1, limit: 200 }),
        ]);

        if (!active) {
          return;
        }

        setCompanies(companyServiceRef.current.normalizeList(companyRows));
        setSectors(sectorServiceRef.current.normalizeList(sectorRows));
        setVendors(vendorServiceRef.current.normalizeList(vendorRows));
      } catch {
        // Lookup failures should not block the page.
      }
    }

    loadLookups();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    loadRecords();
  }, [canRead, filterParams]);

  async function handleReturnSubmit(payload) {
    if (!returnTarget?.id) {
      return;
    }

    setReturnRunning(true);
    try {
      const result = await qcFailedItemService.returnToVendor(returnTarget.id, payload);
      const vendorReturn = result?.vendorReturn;
      toast.success("Vendor return draft created.");
      setReturnTarget(null);
      await loadRecords({ showLoading: false });

      if (vendorReturn?.id) {
        window.open(`/vendor-return-details/${vendorReturn.id}`, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      toast.error(qcFailedItemService.getErrorMessage(err, "Unable to create vendor return draft."));
    } finally {
      setReturnRunning(false);
    }
  }

  const ExpandedRow = ({ data }) => {
    const params = Array.isArray(data?.chunkLog?.parameterResults)
      ? data.chunkLog.parameterResults
      : [];

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 px-4 py-4 dark:border-slate-700 dark:bg-slate-900">
        <div className="grid gap-3 text-xs sm:grid-cols-4">
          <div>
            <div className="font-semibold text-slate-500">Unit cost</div>
            <div>{data.unitCost || 0}</div>
          </div>
          <div>
            <div className="font-semibold text-slate-500">Challan</div>
            <div className="font-mono">{data.chunkLog?.challanNo || "—"}</div>
          </div>
          <div>
            <div className="font-semibold text-slate-500">Remarks</div>
            <div>{data.chunkLog?.remarks || "—"}</div>
          </div>
          <div>
            <div className="font-semibold text-slate-500">Linked RTV</div>
            <div>{data.vendorReturnNo || "—"}</div>
          </div>
        </div>

        {params.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  <Th className="text-left">Parameter</Th>
                  <Th>Actual</Th>
                  <Th>Min</Th>
                  <Th>Max</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {params.map((param, index) => (
                  <tr key={param?.parameterId || param?.parameterName || index}>
                    <Td>{param?.parameterName || "Parameter"}</Td>
                    <Td>{param?.actualValue ?? "—"}</Td>
                    <Td>{param?.minValue ?? "—"}</Td>
                    <Td>{param?.maxValue ?? "—"}</Td>
                    <Td>
                      {param?.isPassed === false ? (
                        <span className="font-semibold text-rose-500">Failed</span>
                      ) : (
                        <span className="font-semibold text-emerald-600">Passed</span>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    );
  };

  const columns = [
    {
      name: "Status",
      width: "140px",
      cell: (row) => <ScmStatusBadge status={row.status} />,
    },
    {
      name: "QC Code",
      width: "130px",
      cell: (row) =>
        printView.renderIdentifierButton(
          { ...row, code: row.inspectionNo },
          "font-mono text-xs font-semibold text-slate-700 hover:text-sky-600 hover:underline dark:text-slate-200 dark:hover:text-sky-300",
        ),
    },
    {
      name: "PO",
      width: "120px",
      cell: (row) => row.poRef || "—",
    },
    {
      name: "Product",
      grow: 2,
      cell: (row) => (
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
            {row.productName || "—"}
          </div>
          {row.productCode ? (
            <div className="truncate text-[11px] text-slate-400">{row.productCode}</div>
          ) : null}
        </div>
      ),
    },
    {
      name: "Vendor",
      grow: 1.2,
      cell: (row) => row.vendorName || "—",
    },
    {
      name: "Sector",
      width: "120px",
      selector: (row) => row.sectorName || "—",
      cell: (row) => <ScmSectorBadge name={row.sectorName} />,
    },
    {
      name: "Batch / Lot",
      width: "140px",
      cell: (row) => (
        <div className="font-mono text-[11px]">
          <div>{row.batchNo || "—"}</div>
          <div className="text-slate-400">{row.lotNo || ""}</div>
        </div>
      ),
    },
    {
      name: "Failed",
      width: "80px",
      right: true,
      cell: (row) => <span className="font-semibold text-rose-600">{row.failedQty}</span>,
    },
    {
      name: "Remaining",
      width: "90px",
      right: true,
      cell: (row) => row.remainingQty,
    },
    {
      name: "Recorded",
      width: "110px",
      cell: (row) => row.recordedDate || "—",
    },
    {
      name: "RTV",
      width: "110px",
      cell: (row) => row.vendorReturnNo || "—",
    },
    {
      id: "attribution",
      name: "Attribution",
      sortable: false,
      grow: 1,
      minWidth: "150px",
      cell: (row) => <ScmAttributionCell record={row} />,
    },
    {
      name: "Actions",
      width: "110px",
      cell: (row) => (
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="View inspection"
            className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40"
            onClick={(event) => {
              event.stopPropagation();
              window.open(`/qc-inspection-details/${row.qcInspectionId}`, "_blank", "noopener,noreferrer");
            }}
          >
            <Icon icon="heroicons:eye" className="text-lg" />
          </button>
          {canReturn && row.status === "pending" ? (
            <button
              type="button"
              title="Return to vendor"
              className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              onClick={(event) => {
                event.stopPropagation();
                setReturnTarget(row);
              }}
            >
              <Icon icon="heroicons:arrow-uturn-left" className="text-lg" />
            </button>
          ) : null}
        </div>
      ),
    },
  ];

  if (!canRead) {
    return <ScmAccessScopeNotice permissionLabel="QC Failed Items" />;
  }

  return (
    <div className="min-w-0 w-full space-y-4">
      <ScmPageHeader
        title="QC Failed Items"
        subtitle="Isolated failed quantities awaiting vendor return or replacement receipt."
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
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="qc_failed_item_summary_report"
          rows={resolvePrintRows(printView, filteredRecords)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          visibleColumnLabels={printView.visibleColumnLabels}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : filteredRecords,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
      ) : (
      <>
      {showPageSkeleton ? (
        <ScmPageSkeleton variant="hub" cardCount={5} />
      ) : (
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {SUMMARY_CARDS.map((card) => (
          <div
            key={card.key}
            className={`rounded-3xl border bg-gradient-to-br p-4 shadow-sm ${summaryCardClass(card.tone)}`}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
              {card.label}
            </div>
            <div className="mt-2 text-2xl font-bold">
              {summary?.[card.key] ?? 0}
            </div>
          </div>
        ))}
      </div>
      )}

      <ScmFilterBar
        title="Filters"
        description="Search failed QC chunks and narrow by operational status."
        onReset={() => {
          setSearch("");
          setStatusFilter("");
          setCompanyFilter("");
          setSectorFilter("");
          setVendorFilter("");
          setStartDate("");
          setEndDate("");
          hierarchy.reset();
          setPage(1);
        }}
        onSearch={() => {
          hierarchy.apply();
          setPage(1);
        }}
        onSync={() => loadRecords({ showLoading: false })}
        syncing={tableSyncing}
      >
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Search QC, PO, product, vendor, batch..."
          className="h-[30px] w-full min-w-[220px] rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-600 dark:bg-slate-900"
        />
        <SearchableSelect
          value={statusFilter}
          onChange={(e) => {
            const val = e?.target ? e.target.value : (e?.value ?? e ?? "");
            setStatusFilter(val);
            setPage(1);
          }}
          options={STATUS_OPTIONS}
          placeholder="Status"
        />
        <SearchableSelect
          value={companyFilter}
          onChange={(e) => {
            const val = e?.target ? e.target.value : (e?.value ?? e ?? "");
            setCompanyFilter(val);
            setPage(1);
          }}
          options={[
            { label: "All companies", value: "" },
            ...companies.map((company) => ({
              label: company.nameEn || company.name || `Company ${company.id}`,
              value: String(company.id),
            })),
          ]}
          placeholder="Company"
        />
        <SearchableSelect
          value={sectorFilter}
          onChange={(e) => {
            const val = e?.target ? e.target.value : (e?.value ?? e ?? "");
            setSectorFilter(val);
            setPage(1);
          }}
          options={[
            { label: allSectorsPlaceholderLabel(user), value: "" },
            ...accessibleSectors.map((sector) => ({
              label: sectorLabel(sector, `Sector ${sector.id}`),
              value: String(sector.id),
            })),
          ]}
          placeholder="Sector"
        />
        <SearchableSelect
          value={vendorFilter}
          onChange={(e) => {
            const val = e?.target ? e.target.value : (e?.value ?? e ?? "");
            setVendorFilter(val);
            setPage(1);
          }}
          options={[
            { label: "All vendors", value: "" },
            ...vendors.map((vendor) => ({
              label: vendor.display_name || vendor.displayName || vendor.legal_name || `Vendor ${vendor.id}`,
              value: String(vendor.id),
            })),
          ]}
          placeholder="Vendor"
        />

        <ScmProductHierarchyFields
          hierarchy={hierarchy}
          onChange={() => setPage(1)}
        />
        <ScmDateRangeFields
          startDate={startDate}
          endDate={endDate}
          onStartDateChange={(value) => {
            setStartDate(value);
            setPage(1);
          }}
          onEndDateChange={(value) => {
            setEndDate(value);
            setPage(1);
          }}
        />
      </ScmFilterBar>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      <ScmDataTable
        tableKey="qc-failed-items-index-v2"
        columns={columns}
        data={filteredRecords}
        loading={loading}
        paginationServer
        paginationTotalRows={totalRows}
        paginationPerPage={perPage}
        paginationDefaultPage={page}
        onChangePage={setPage}
        onChangeRowsPerPage={(nextPerPage, nextPage) => {
          setPerPage(nextPerPage);
          setPage(nextPage);
        }}
        expandableRows
        expandableRowsComponent={ExpandedRow}
        onSync={() => loadRecords({ showLoading: false })}
        syncing={tableSyncing}
      />

      <QcFailedReturnModal
        open={Boolean(returnTarget)}
        record={returnTarget}
        onClose={() => setReturnTarget(null)}
        onSubmit={handleReturnSubmit}
        running={returnRunning}
      />
      </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="qc_failed_item_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
        visibleColumnLabels={printView.visibleColumnLabels}
      />
    </div>
  );
}
