import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  SCM_DEFAULT_PAGE_SIZE,
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmDateRangeFields,
  ScmFilterBar,
  ScmPageHeader,
  ScmSectorBadge,
  ScmStatusBadge,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { SearchableSelect } from "@/components/ui/FromField";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import PutawayService from "@/services/PutawayService";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import Icon from "@/components/ui/Icon";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber:
      "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
    red: "border-red-200 bg-red-50/70 dark:border-red-500/20 dark:bg-red-500/10",
  };

  return (
    <div className={`rounded-3xl border px-4 py-4 shadow-sm ${toneClasses[tone] || toneClasses.slate}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
    </div>
  );
}

function WorkflowProgress({ record }) {
  const completed = Number(record.completedItemsCount || 0);
  const skipped = Number(record.skippedItemsCount || 0);
  const total = Number(record.totalItems || 0);
  const progress = Number(record.progressPercent || 0);

  return (
    <div className="min-w-[180px]">
      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>{completed + skipped} / {total || 0} processed</span>
        <span>{progress}%</span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className={`h-2 rounded-full transition-all ${record.status === "completed" ? "bg-emerald-500" : record.status === "cancelled" ? "bg-red-500" : "bg-cyan-500"}`}
          style={{ width: `${Math.max(0, Math.min(progress, 100))}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        Released {Number(record.releasedQty || 0)} of {Number(record.totalQty || 0)} units.
      </p>
    </div>
  );
}

export default function PutawayIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [workflowLoadingId, setWorkflowLoadingId] = useState(null);
  const serviceRef = useRef(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.putaway.read], user?.permissions || []);
  const canCreate = authorizationService.canRender([permissions.putaway.create], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.putaway.update], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.putaway.print], user?.permissions || []);

  if (!serviceRef.current) {
    serviceRef.current = new PutawayService();
  }

  const printView = useScmSummaryPrint("putaway_summary_report", {
    canPrint,
    buildListParams: () => ({
      status: statusFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      search: search || undefined,
    }),
    fetchListPage: (params) => serviceRef.current.getAll(params),
  });
  const statusOptions = useMemo(
    () => [
      { value: "", label: "All workflow states" },
      { value: "pending", label: "Pending" },
      { value: "in_progress", label: "In Progress" },
      { value: "completed", label: "Completed" },
      { value: "cancelled", label: "Cancelled" },
    ],
    [],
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
      const response = await serviceRef.current.getAll({
        limit: perPage,
        page,
        status: statusFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        search: search || undefined,
      });

      setRecords(response.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    } catch (requestError) {
      setError(
        serviceRef.current.getErrorMessage(
          requestError,
          "Failed to load putaway records",
        ),
      );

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
    loadRecords().catch(() => undefined);
  }, [canRead, endDate, page, perPage, search, startDate, statusFilter]);

  const filteredRecords = useMemo(() => {
    return records;
  }, [records]);

  const pendingCount = filteredRecords.filter((record) => record.status === "pending").length;
  const inProgressCount = filteredRecords.filter((record) => record.status === "in_progress").length;
  const completedCount = filteredRecords.filter((record) => record.status === "completed").length;
  const cancelledCount = filteredRecords.filter((record) => record.status === "cancelled").length;
  const releasedQty = filteredRecords.reduce((sum, record) => sum + Number(record.releasedQty || 0), 0);

  async function runWorkflowAction(record, actionName, successMessage) {
    setWorkflowLoadingId(record.id);

    try {
      if (actionName === "start") {
        await serviceRef.current.start(record.id);
      }

      if (actionName === "complete") {
        await serviceRef.current.complete(record.id);
      }

      if (actionName === "cancel") {
        await serviceRef.current.cancel(record.id);
      }

      toast.success(successMessage);
      await loadRecords({ showLoading: false });
    } catch (requestError) {
      toast.error(
        serviceRef.current.getErrorMessage(
          requestError,
          "Putaway workflow update failed",
        ),
      );
    } finally {
      setWorkflowLoadingId(null);
    }
  }

    const [selectedForStatus, setSelectedForStatus] = useState(null);
  

const ACTION_MAP = {
  start: "start",      // pending -> in_progress
  complete: "complete", // in_progress -> completed
  cancel: "cancel",     // pending/in_progress -> cancelled
};

const STATUS_OPTIONS = [
  { label: "Start Putaway", value: "start" },
  { label: "Complete Putaway", value: "complete" },
  { label: "Cancel Putaway", value: "cancel" },
];

const TRANSITION_RULES = {
  pending: ["start", "cancel"],
  in_progress: ["complete", "cancel"],
  completed: [],
  cancelled: [],
};

const steps = [
  { key: "pending", label: "Pending" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

 const handleReload = () => {
    loadRecords({ showLoading: false });
  };

    // Expandable row

  const [expandedData, setExpandedData] = useState({});
  const [loadingExpand, setLoadingExpand] = useState({});

  const loadPutawayDetails = async (id) => {
    if (expandedData[id]) return;

    setLoadingExpand((prev) => ({ ...prev, [id]: true }));

    try {
      const res = await serviceRef.current.getOne(id);

      setExpandedData((prev) => ({
        ...prev,
        [id]: res,
      }));
    } catch (err) {
      console.error("Failed to load Putaway details", err);
    } finally {
      setLoadingExpand((prev) => ({ ...prev, [id]: false }));
    }
  };

  const PutawayExpandedRow = ({ data }) => {
    const full = expandedData[data.id];
    const loading = loadingExpand[data.id];
    const detailsUrl = `/putaway-details/${data.id}`;

    const items = full?.data?.items || full?.items || [];

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        {/*  HEADER */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Putaway Items
            </div>
            <div className="text-xs text-slate-500">
              {/* Using putawayNo from the JSON */}
              {full?.data?.putawayNo || data?.putawayNo || "Loading..."} •{" "}
              {items[0]?.productName || "Product"}
            </div>
          </div>

          <div className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            {items.length} Items
          </div>
          <div className="flex items-center justify-between">
            {/* DETAILS LINK */}
            <a
              href={detailsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-400"
            >
              <span>For Quick Details</span>
              <Icon
                icon="heroicons:arrow-top-right-on-square"
                className="text-sm"
              />
            </a>
          </div>
        </div>

        {/*  TABLE */}
        <div className="w-full overflow-x-auto">
          <div className="min-w-[900px] md:min-w-[1100px] lg:min-w-full">
           <table className="w-full text-sm border-collapse">
            <thead>
              <tr>
                 <Th className="max-w-none text-left">Status</Th>
                <Th className="max-w-none text-left">Product</Th>
                <Th> Qty</Th>
                <Th> Putaway Qty</Th>
                <Th>UOM</Th>
                <Th className="text-right">Unit Price</Th>
                <Th className="text-right">Total Est. Amount</Th>
              </tr>
            </thead>

            <tbody>
              {/*  LOADING */}
              {loading && (
                <tr>
                  <Td colSpan={5} className="py-4 text-center text-slate-400">
                    Loading Putaway items...
                  </Td>
                </tr>
              )}

              {/* EMPTY */}
              {!loading && items.length === 0 && (
                <tr>
                  <Td colSpan={5} className="py-4 text-center text-slate-400">
                    No Putaway items found
                  </Td>
                </tr>
              )}

              {/*  ITEMS */}
              {!loading &&
                items.map((item, index) => (
                  <tr
                    key={index}
                    className="hover:bg-slate-100 dark:hover:bg-slate-800/50"
                  >
                    <Td className="font-medium">
                      <ScmStatusBadge status={item.status} />
                    </Td>
                     <Td className="font-medium">
                      {item.productName || item.product?.productName || "-"}
                    </Td>

                    <Td>{item.quantity ?? 0}</Td>
                    <Td>{item.putawayQty ?? 0}</Td>

                    <Td>{item.uom || "-"}</Td>

                    <Td className="text-right">
                      {item.unitPrice ? `?${item.unitPrice}` : "-"}
                    </Td>

                    <Td className="text-right font-semibold">
                      {item.totalAmount ? `?${item.totalAmount}` : "-"}
                    </Td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
      </div>
    );
  };


 const columns = [
  {
      name: "Workflow",
      width: "150px",
      cell: (record) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedForStatus({ action: "status", data: record });
          }}
          className="cursor-pointer border-0 bg-transparent p-0 transition-opacity hover:opacity-80"
        >
          <ScmStatusBadge status={record.status} />
        </button>
      ),
    },
  {
    name: "Putaway",
    minWidth: "180px", // ?? important
    grow: 1,
    cell: (record) => (
      <div className="py-2 min-w-[160px]">
        {printView.renderIdentifierButton(
          record,
          "text-left text-sm font-semibold text-emerald-700 hover:text-emerald-900 hover:underline"
        )}
        <p className="mt-1 text-xs text-slate-500 truncate">
          {record.date || "No date"}
        </p>
      </div>
    ),
  },
  {
    name: "Receipt chain",
    minWidth: "200px",
    grow: 1.2,
    cell: (record) => (
      <div className="py-2 min-w-[180px]">
        <p className="text-sm font-medium truncate">
          {record.grnRef || "No GRN reference"}
        </p>
        <p className="mt-1 text-xs text-slate-500 truncate">
          {record.companyName || "Unknown company"}
        </p>
      </div>
    ),
  },
  {
    name: "Destination",
    minWidth: "180px",
    grow: 1,
    cell: (record) => (
      <div className="py-2 min-w-[160px]">
        <ScmSectorBadge name={record.sectorName} />
        <p className="mt-1 text-xs text-slate-500 truncate">
          Assigned to {record.assignedToName || "queue owner pending"}
        </p>
      </div>
    ),
  },
  {
    name: "Release progress",
    minWidth: "220px",
    grow: 1.3,
    cell: (record) => <WorkflowProgress record={record} />,
  },
  {
    name: "Actions",
    width: "120px", // ?? reduce from 240px
    ignoreRowClick: true,
    cell: (record) => (
      <div className="flex items-center gap-2 py-2 whitespace-nowrap">
        <button
          type="button"
          onClick={() =>
            prefetchNavigate(`/putaway-details/${record.id}`, {
              source: "action-button",
            })
          }
          className="rounded-md p-2 text-blue-600 font-semibold bg-blue-100 hover:bg-blue-600 hover:text-white shadow-sm transition-all"
          title="View"
        >
          <Icon icon="heroicons:eye" width={16} />
        </button>
      </div>
    ),
  },
];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Putaway access required"
        message="This account does not have putaway read permission, so the stock-placement workspace is hidden."
      />
    );
  }

  return (
    <div>
      <ScmPageHeader
        title="Putaway"
        subtitle="Monitor sector stock placement queues, release velocity, and print-ready batches"
      >
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {canPrint && (
          <ScmActionButton
            icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
            label={printView.showPrintView ? "Back to Table" : "Print Summary"}
            variant="primary"
            onClick={printView.toggleSummaryView}
          />
        )}
        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="New Putaway"
            variant="info"
            onClick={() => navigate("/putaway-create")}
          />
        )}
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="putaway_summary_report"
          rows={resolvePrintRows(printView, filteredRecords)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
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
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
              {error}
            </div>
          )}

          <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <SummaryCard
              label="Matched records"
              value={totalRows}
              note="Server-filtered putaway records for the selected workflow state and date range."
            />
            <SummaryCard
              label="Pending"
              value={pendingCount}
              note="Current-page records waiting to be released into sector stock."
              tone="amber"
            />
            <SummaryCard
              label="In progress"
              value={inProgressCount}
              note="Putaway batches actively being processed by the warehouse team."
              tone="cyan"
            />
            <SummaryCard
              label="Completed"
              value={completedCount}
              note="Current-page batches fully released into inventory."
              tone="emerald"
            />
            <SummaryCard
              label="Released qty"
              value={releasedQty}
              note={cancelledCount > 0 ? `${cancelledCount} cancelled batch${cancelledCount > 1 ? "es" : ""} remain visible on this page.` : "Visible released quantity from the current page."}
              tone="slate"
            />
          </section>

          <ScmFilterBar
            title="Find putaway queues"
            description="Search, workflow state, and putaway date range stay aligned with the server-paged queue."
            onReset={() => {
              setSearch("");
              setStatusFilter("");
              setStartDate("");
              setEndDate("");
              setPage(1);
            }}
          >
            <div className="min-w-0">
              <label htmlFor="putawaySearch" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">Search</label>
              <input
                id="putawaySearch"
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
                placeholder="Search by putaway, GRN, company, or sector..."
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="putawayStatus" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">Workflow state</label>
              <SearchableSelect
                inputId="putawayStatus"
                value={statusFilter}
                onChange={(event) => {
                  setPage(1);
                  setStatusFilter(event.target.value);
                }}
                options={statusOptions}
                placeholder="All workflow states"
              />
            </div>
            <ScmDateRangeFields
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={(event) => {
                setPage(1);
                setStartDate(event.target.value);
              }}
              onEndDateChange={(event) => {
                setPage(1);
                setEndDate(event.target.value);
              }}
              startDateLabel="Putaway date from"
              endDateLabel="Putaway date to"
              startDateId="putaway-start-date"
              endDateId="putaway-end-date"
            />
          </ScmFilterBar>

                {selectedForStatus && (
        <ActionUpdateForm
          selected={selectedForStatus}
          setSelected={setSelectedForStatus}
          service={serviceRef.current}
          actionMap={ACTION_MAP}
          statusOptions={STATUS_OPTIONS}
          steps={steps}
          rules={TRANSITION_RULES}
          onSuccess={handleReload}
          title="Update Putaway Status"
        />
      )}

          {loading ? (
            <div className="py-20 text-center text-slate-500">Loading putaway records...</div>
          ) : (
            <ScmDataTable
              title="Putaway queue"
              description="Server-paged putaway records with direct workflow controls for start, complete, and cancel transitions."
              columns={columns}
              data={filteredRecords}
              onSync={() => loadRecords({ showLoading: false })}
              syncing={tableSyncing}
              syncLabel="Refresh putaway queue"
              onRowClicked={(record) => {
                  window.open(
                    `/putaway-details/${record.id}`,
                    "_blank",
                    "noopener,noreferrer"
                  );
                }}
              paginationServer

              paginationDefaultPage={page}
              paginationTotalRows={totalRows}
              onChangePage={(nextPage) => setPage(nextPage)}
              onChangeRowsPerPage={(nextPerPage, nextPage) => {
                setPerPage(nextPerPage);
                setPage(nextPage);
              }}
              paginationPerPage={perPage}
              expandableRows
                expandableRowsComponent={PutawayExpandedRow}
                onRowExpandToggled={(expanded, row) => {
                  if (expanded) {
                    loadPutawayDetails(row.id);
                  }
                }}
            />
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="putaway_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
