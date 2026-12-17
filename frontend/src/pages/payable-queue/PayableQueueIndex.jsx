import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { ScmAccessScopeNotice, ScmAttributionCell, ScmPageHeader, ScmDataTable, ScmDateRangeFields, ScmFilterBar, ScmStatCard, ScmStatusBadge } from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import PayableQueueService from "@/services/PayableQueueService";
import SupplierInvoiceService from "@/services/SupplierInvoiceService";
import useScmMasterData from "@/hooks/useScmMasterData";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import { toast } from "react-toastify";
import { todayDate, isBeforeDateOnly } from "@/utils/dateOnly";

export default function PayableQueueIndex() {
  const { user } = useSelector((state) => state.auth);
  const queueServiceRef = useRef(null);
  const invoiceServiceRef = useRef(null);
  const [queueRows, setQueueRows] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [queueSyncing, setQueueSyncing] = useState(false);
  const [error, setError] = useState("");
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const {
    selectorOptions,
    loading: selectorLoading,
    error: selectorError,
    reload: reloadMasterData,
  } = useScmMasterData({ scope: "form" });

  if (!queueServiceRef.current) {
    queueServiceRef.current = new PayableQueueService();
  }

  if (!invoiceServiceRef.current) {
    invoiceServiceRef.current = new SupplierInvoiceService();
  }

  const payableQueueService = queueServiceRef.current;
  const supplierInvoiceService = invoiceServiceRef.current;
  const canRead = authorizationService.canRender([permissions.payableQueue.read], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.payableQueue.print], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.payableQueue.update], user?.permissions || []);
  const printView = useDocumentPrintView("payable_queue_summary_report", { canPrint });

  async function loadQueue({ showLoader = true } = {}) {
    if (!canRead) {
      setQueueRows([]);
      setError("");
      setLoading(false);
      setQueueSyncing(false);
      return;
    }

    if (showLoader) {
      setLoading(true);
    } else {
      setQueueSyncing(true);
    }
    setError("");

    try {
      const rows = await payableQueueService.getQueue({ companyId, vendorId });
      setQueueRows(rows);
    } catch (err) {
      setQueueRows([]);
      setError(payableQueueService.getErrorMessage(err, "Failed to load the live payable queue."));
    } finally {
      if (showLoader) {
        setLoading(false);
      } else {
        setQueueSyncing(false);
      }
    }
  }

  useEffect(() => {
    loadQueue();
  }, [canRead, companyId, vendorId]);

  const filtered = useMemo(() => {
    let data = queueRows;
    if (search) {
      const s = search.toLowerCase();
      data = data.filter((r) => r.invoiceRef?.toLowerCase().includes(s) || r.vendorName?.toLowerCase().includes(s) || r.dueDateRule?.toLowerCase().includes(s));
    }
    if (statusFilter) data = data.filter((r) => r.paymentStatus === statusFilter || r.status === statusFilter);
    if (startDate) {
      data = data.filter((r) => r.dueDate && r.dueDate >= startDate);
    }
    if (endDate) {
      data = data.filter((r) => r.dueDate && r.dueDate <= endDate);
    }
    return data;
  }, [endDate, queueRows, search, startDate, statusFilter]);

  const summary = useMemo(() => payableQueueService.getQueueSummary(filtered), [filtered, payableQueueService]);

  async function syncQueueSection() {
    await loadQueue({ showLoader: false });
  }

  async function syncFilterSelectors() {
    await reloadMasterData();
  }

  async function togglePriority(row) {
    if (!canUpdate) {
      toast.error("You do not have permission to reprioritize payable items.");
      return;
    }

    setActionLoading(true);

    try {
      if (row.manualPriority !== null) {
        await payableQueueService.clearManualPriority(row.id);
        toast.success(`Manual priority cleared for ${row.invoiceRef}.`);
      } else {
        const manualPriority = window.prompt("Manual rank", "1");
        if (!manualPriority || Number(manualPriority) <= 0) {
          setActionLoading(false);
          return;
        }

        const reason = window.prompt("Priority reason", "Urgent finance release") || "Manual priority override";
        await payableQueueService.setManualPriority(row.id, {
          manualPriority: Number(manualPriority),
          isPinned: true,
          reason,
        });
        toast.success(`Manual priority applied for ${row.invoiceRef}.`);
      }

      await syncQueueSection();
    } catch (err) {
      toast.error(payableQueueService.getErrorMessage(err, "Failed to update manual priority."));
    } finally {
      setActionLoading(false);
    }
  }

  async function refreshSchedule(row) {
    if (!canUpdate) {
      toast.error("You do not have permission to recalculate payable schedules.");
      return;
    }

    setActionLoading(true);

    try {
      await supplierInvoiceService.refreshSchedule(row.id);
      toast.success(`Due date recalculated for ${row.invoiceRef}.`);
      await syncQueueSection();
    } catch (err) {
      toast.error(supplierInvoiceService.getErrorMessage(err, "Failed to recalculate the payable schedule."));
    } finally {
      setActionLoading(false);
    }
  }

  async function queuePayment(row) {
    if (!canUpdate) {
      toast.error("You do not have permission to queue supplier payments.");
      return;
    }

    setActionLoading(true);

    try {
      await supplierInvoiceService.scheduleForPayment(row.id);
      toast.success(`Payment for ${row.invoiceRef} moved into the scheduled queue.`);
      await syncQueueSection();
    } catch (err) {
      toast.error(supplierInvoiceService.getErrorMessage(err, "Failed to queue the payment."));
    } finally {
      setActionLoading(false);
    }
  }

  const columns = [
    { name: "System Rank", selector: (r) => r.systemPriority, sortable: true, right: true, width: "100px" },
    { name: "Manual Rank", selector: (r) => r.manualPriority ?? "-", sortable: true, right: true, width: "100px" },
    {
      name: "Invoice Ref",
      selector: (r) => r.invoiceRef,
      sortable: true,
      cell: (r) => printView.renderIdentifierButton({ ...r, code: r.invoiceRef }),
    },
    { name: "Vendor", selector: (r) => r.vendorName, sortable: true },
    { name: "Amount (?)", selector: (r) => r.amount, sortable: true, right: true, cell: (r) => <span className="font-semibold">?{r.amount?.toLocaleString()}</span> },
    { name: "Due Date", selector: (r) => r.dueDate, sortable: true,
      cell: (r) => {
        const isOverdue = r.dueDate && isBeforeDateOnly(r.dueDate, todayDate()) && r.paymentStatus !== "paid";
        return <span className={isOverdue ? "font-semibold text-red-500" : ""}>{r.dueDate}</span>;
      },
    },
    { name: "Payment Status", cell: (r) => <ScmStatusBadge status={r.paymentStatus} /> },
    {
      name: "Due-Date Rule",
      grow: 1.4,
      cell: (r) => (
        <div className="py-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="font-medium text-slate-700 dark:text-slate-200">{r.productType}</div>
          <div>{r.dueDateRule}</div>
          <div>{r.approvalContext}</div>
        </div>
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
      right: true,
      cell: (r) => (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => togglePriority(r)}
            disabled={!canUpdate || actionLoading}
            className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {r.manualPriority ? "Clear priority" : "Prioritize"}
          </button>
          <button
            type="button"
            onClick={() => refreshSchedule(r)}
            disabled={!canUpdate || actionLoading}
            className="rounded-lg border border-cyan-300 px-2.5 py-2 text-xs font-semibold text-cyan-700 transition hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-cyan-700 dark:text-cyan-200 dark:hover:bg-cyan-900/30"
          >
            Refresh due date
          </button>
          {r.status === "approved" ? (
            <ScmActionButton icon="heroicons:banknotes" label="Queue payment" variant="primary" onClick={() => queuePayment(r)} disabled={!canUpdate || actionLoading} />
          ) : null}
        </div>
      ),
    },
  ];

  if (!canRead) {
    return <ScmAccessScopeNotice title="Payable queue access required" message="This account does not have payable-queue read permission, so the supplier-payables queue is hidden." />;
  }

  return (
    <div className="min-w-0 w-full">
      <ScmPageHeader title="Payable Queue" subtitle="Manage outstanding supplier payments">
        <div className="rounded-lg bg-gradient-to-r from-blue-500 to-blue-600 px-4 py-2 text-white shadow">
          <span className="text-xs uppercase tracking-wide opacity-80">Total Payable</span>
          <div className="text-lg font-bold">?{summary.totalPayable.toLocaleString()}</div>
        </div>
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {canPrint && <ScmActionButton icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"} label={printView.showPrintView ? "Back to Table" : "Print Report"} variant="secondary" onClick={printView.toggleSummaryView} />}
        <ScmActionButton icon="heroicons:arrow-path" label={loading || queueSyncing ? "Refreshing..." : "Refresh queue"} variant="secondary" onClick={syncQueueSection} disabled={loading || queueSyncing || actionLoading} />
      </ScmPageHeader>

      {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">{error}</div>}
      {selectorError && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100">{selectorError}</div>}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ScmStatCard title="Queue Rows" value={loading ? "..." : summary.totalRows} icon="heroicons:list-bullet" iconBg="bg-blue-500/10" iconColor="text-blue-500" trendLabel="Live payable queue" onSync={syncQueueSection} syncing={queueSyncing} syncDisabled={loading || queueSyncing || actionLoading} syncLabel="Sync queue rows" />
        <ScmStatCard title="Overdue" value={loading ? "..." : summary.overdueRows} icon="heroicons:exclamation-circle" iconBg="bg-rose-500/10" iconColor="text-rose-500" trendLabel="Requires finance attention" onSync={syncQueueSection} syncing={queueSyncing} syncDisabled={loading || queueSyncing || actionLoading} syncLabel="Sync overdue payables" />
        <ScmStatCard title="Scheduled" value={loading ? "..." : summary.scheduledRows} icon="heroicons:calendar-days" iconBg="bg-emerald-500/10" iconColor="text-emerald-500" trendLabel="Payment-ready items" onSync={syncQueueSection} syncing={queueSyncing} syncDisabled={loading || queueSyncing || actionLoading} syncLabel="Sync scheduled payables" />
        <ScmStatCard title="Manual Overrides" value={loading ? "..." : summary.manualOverrides} icon="heroicons:hand-raised" iconBg="bg-amber-500/10" iconColor="text-amber-500" trendLabel="Pinned finance decisions" onSync={syncQueueSection} syncing={queueSyncing} syncDisabled={loading || queueSyncing || actionLoading} syncLabel="Sync manual overrides" />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">System scheduling</p>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Default ranking follows the backend-calculated due date, rule metadata, and approval timing.</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">Manual override</p>
          <p className="mt-2 text-sm text-amber-900 dark:text-amber-100">Manual rank stays visible beside system rank so the queue never hides scheduling rationale.</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Payment run readiness</p>
          <p className="mt-2 text-sm text-emerald-900 dark:text-emerald-100">Use refresh due date to recalculate schedules when backend payment-date rules change.</p>
        </div>
      </div>

      <ScmFilterBar title="Queue filters" description="Refresh only the queue selector data without changing the current company, vendor, status, or text filters." search={search} onSearchChange={setSearch} placeholder="Search invoices, vendors, or schedule rules..." onReset={() => { setSearch(""); setStatusFilter(""); setCompanyId(""); setVendorId(""); setStartDate(""); setEndDate(""); }} onSync={syncFilterSelectors} syncing={selectorLoading} syncDisabled={selectorLoading || actionLoading} syncLabel="Sync payable queue filters">
        <div className="min-w-0">
          <label htmlFor="payableQueueCompany" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">Company</label>
          <select id="payableQueueCompany" className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500" value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
            <option value="">All companies</option>
            {(selectorOptions.companies || []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="payableQueueVendor" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">Vendor</label>
          <select id="payableQueueVendor" className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500" value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
            <option value="">All vendors</option>
            {(selectorOptions.vendors || []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="payableQueueStatus" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">Status</label>
          <select id="payableQueueStatus" className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Status</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="scheduled">Scheduled</option>
            <option value="partially_paid">Partially paid</option>
            <option value="overdue">Overdue</option>
          </select>
        </div>
        <ScmDateRangeFields
          startDate={startDate}
          endDate={endDate}
          onStartDateChange={setStartDate}
          onEndDateChange={setEndDate}
          startLabel="Due from"
          endLabel="Due to"
          startId="payableQueueStartDate"
          endId="payableQueueEndDate"
        />
      </ScmFilterBar>
      {loading && <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Loading live payable queue...</p>}
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="payable_queue_summary_report"
          rows={filtered}
          printRecord={printView.generatedPrintRecord}
          loading={printView.printLoading}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(filtered, {
              orientation: printView.printOrientation,
            })
          }
        />
      ) : (
        <ScmDataTable title="Payable queue" description="The queue table refresh re-runs only the live payable queue endpoint with the current company and vendor scope." tableKey="payable-queue-index-v2" columns={columns} data={filtered} onSync={syncQueueSection} syncing={queueSyncing} syncDisabled={loading || queueSyncing || actionLoading} syncLabel="Sync payable queue" />
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="payable_queue_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
