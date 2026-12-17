import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmActionButton,
  ScmAttributionCell,
  ScmPageHeader,
  ScmDataTable,
  ScmDateRangeFields,
  ScmFilterBar,
  ScmSectorBadge,
  ScmStatusBadge,
  SCM_DEFAULT_PAGE_SIZE,
} from "@/components/scm";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import CycleCountPlanService from "@/services/CycleCountPlanService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import { Icon } from "@iconify/react";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

const cycleCountPlanService = new CycleCountPlanService();

function formatScope(scope) {
  return String(scope || "full")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

export default function CycleCountIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.cycleCount.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.cycleCount.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.cycleCount.update],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.cycleCount.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("cycle_count_summary_report", {
    canPrint,
    buildListParams: () => ({
      search: search || undefined,
      status: statusFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    }),
    fetchListPage: (params) => cycleCountPlanService.getAll(params),
  });

  async function fetchCycleCountPlans() {
    return cycleCountPlanService.getAll({
      limit: perPage,
      page,
      search: search || undefined,
      status: statusFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    });
  }

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadRecords() {
      setLoading(true);
      setError("");

      try {
        const response = await fetchCycleCountPlans();
        if (active) {
          setRecords(response.items || []);
          setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
        }
      } catch (loadError) {
        if (active) {
          setError(
            cycleCountPlanService.getErrorMessage(
              loadError,
              "Failed to load cycle-count plans.",
            ),
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadRecords();

    return () => {
      active = false;
    };
  }, [canRead, page, perPage, search, statusFilter, startDate, endDate]);

  const filtered = useMemo(() => {
    let data = [...records];
    if (search) {
      const s = search.toLowerCase();
      data = data.filter(
        (r) =>
          r.code?.toLowerCase().includes(s) ||
          r.name?.toLowerCase().includes(s) ||
          r.sectorName?.toLowerCase().includes(s),
      );
    }
    if (statusFilter) data = data.filter((r) => r.status === statusFilter);
    return data;
  }, [records, search, statusFilter]);

  async function syncCycleCountPlans() {
    setTableSyncing(true);
    setError("");

    try {
      const response = await fetchCycleCountPlans();
      setRecords(response.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    } catch (loadError) {
      setError(
        cycleCountPlanService.getErrorMessage(
          loadError,
          "Failed to refresh cycle-count plans.",
        ),
      );
    } finally {
      setTableSyncing(false);
    }
  }

  const columns = [
    {
      name: "Code",
      selector: (r) => r.code,
      sortable: true,
      cell: (r) => printView.renderIdentifierButton({ ...r, code: r.code }),
    },
    { name: "Plan", selector: (r) => r.name, sortable: true, grow: 1.4 },
    {
      name: "Scope",
      selector: (r) => formatScope(r.countScope),
      sortable: true,
    },
    {
      name: "Sector",
      selector: (r) => r.sectorName,
      sortable: true,
      cell: (r) => <ScmSectorBadge name={r.sectorName} />,
    },
    { name: "Scheduled", selector: (r) => r.scheduledDate, sortable: true },
    {
      name: "Progress",
      selector: (r) => `${r.countedItems}/${r.totalItems}`,
      sortable: true,
      width: "120px",
    },
    {
      name: "Variances",
      right: true,
      cell: (r) => (
        <span
          className={`font-semibold ${r.varianceItems > 0 ? "text-red-500" : "text-green-600"}`}
        >
          {r.varianceItems}
        </span>
      ),
    },
    { name: "Status", cell: (r) => <ScmStatusBadge status={r.status} /> },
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
      width: "120px",
      right: true,
      cell: (r) => (
        <div className="flex gap-1">
          <button
            className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-700"
            onClick={(e) => {
              e.stopPropagation();
              prefetchNavigate(`/cycle-count-details/${r.id}`, {
                source: "action-button",
              });
            }}
          >
            <Icon icon="heroicons:eye" className="h-5 w-5 text-slate-500" />
          </button>
          {canUpdate && (
            <button
              className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-700"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/cycle-count-execution/${r.id}`);
              }}
            >
              <Icon
                icon="heroicons:clipboard-document-check"
                className="h-5 w-5 text-sky-500"
              />
            </button>
          )}
          {r.varianceItems > 0 && (
            <button
              className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-700"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/cycle-count-variance/${r.id}`);
              }}
            >
              <Icon
                icon="heroicons:shield-check"
                className="h-5 w-5 text-amber-500"
              />
            </button>
          )}
        </div>
      ),
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Cycle count access required"
        message="This account does not have cycle-count read permission, so cycle-count records are hidden."
      />
    );
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        Loading cycle-count plans...
      </div>
    );
  }

  return (
    <div className="min-w-0 w-full">
      <ScmPageHeader
        title="Cycle Counts"
        subtitle="Inventory audit and cycle count management"
      >
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {canPrint && (
          <ScmActionButton
            icon={
              printView.showPrintView
                ? "heroicons:table-cells"
                : "heroicons:printer"
            }
            label={printView.showPrintView ? "Back to Table" : "Print Report"}
            variant="secondary"
            onClick={printView.toggleSummaryView}
          />
        )}
        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="New Plan"
            variant="primary"
            onClick={() => navigate("/cycle-count-create")}
          />
        )}
      </ScmPageHeader>
      {error && (
        <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}
      <ScmFilterBar
        title="Cycle-count filters"
        description="Refresh the active cycle-count page without clearing the current search, local status filter, or pagination state."
        onReset={() => {
          setSearch("");
          setStatusFilter("");
          setStartDate("");
          setEndDate("");
          setPage(1);
        }}
        onSync={syncCycleCountPlans}
        syncing={tableSyncing}
        syncDisabled={loading || tableSyncing}
        syncLabel="Sync cycle-count plans"
      >
        <div className="min-w-0">
          <label
            htmlFor="cycleCountSearch"
            className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
          >
            Search
          </label>
          <input
            id="cycleCountSearch"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search cycle-count plans..."
            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
          />
        </div>
        <div className="min-w-0">
          <label
            htmlFor="cycleCountStatusFilter"
            className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
          >
            Status
          </label>
          <select
            id="cycleCountStatusFilter"
            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Status</option>
            <option value="draft">Draft</option>
            <option value="scheduled">Scheduled</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="approved">Approved</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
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
          startLabel="Scheduled from"
          endLabel="Scheduled to"
          startId="cycleCountStartDate"
          endId="cycleCountEndDate"
        />
      </ScmFilterBar>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="cycle_count_summary_report"
          rows={resolvePrintRows(printView, filtered)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : filtered,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
      ) : (
        <ScmDataTable
          title="Cycle-count plan table"
          description="The table refresh calls only the current paged plan endpoint and keeps local search and status filtering intact."
          tableKey="cycle-count-index-v2"
          columns={columns}
          data={filtered}
          onSync={syncCycleCountPlans}
          syncing={tableSyncing}
          syncDisabled={loading || tableSyncing}
          syncLabel="Sync cycle-count table"
           onRowClicked={(r) => {
                  window.open(
                    `/cycle-count-details/${r.id}`,
                    "_blank",
                    "noopener,noreferrer"
                  );
                }}
          paginationServer

          paginationDefaultPage={page}
          paginationTotalRows={totalRows}
          onChangePage={(p) => setPage(p)}
          onChangeRowsPerPage={(newPerPage, newPage) => {
            setPerPage(newPerPage);
            setPage(newPage);
          }}
          paginationPerPage={perPage}
        />
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="cycle_count_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
