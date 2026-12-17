import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import StockTransferService from "@/services/StockTransferService";
import SalesService from "@/services/SalesService";

const stockTransferService = new StockTransferService();
const salesService = new SalesService();

const OUTSIDE_LABOUR_GROUP_ID = 1;

// labourGroupId is stored as unsignedBigInteger on the backend, so compare
// it numerically rather than as a string.
function isOutsideLabourGroup(labourGroupId) {
  return Number(labourGroupId) === OUTSIDE_LABOUR_GROUP_ID;
}

// The transfer API doesn't always include a resolved labourGroupName, so
// fall back to the same fixed labour group labels used on the form.
const LABOUR_GROUP_NAMES = {
  1: "Outside Labour",
  2: "Employee",
  3: "Inside Labour",
};

function getLabourGroupName(record = {}) {
  // if (record.labourGroupName) {
  //   return record.labourGroupName;
  // }

  if (record.labourGroupId) {
    return LABOUR_GROUP_NAMES[Number(record.labourGroupId)] || "-";
  }

  return "-";
}

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan:
      "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber:
      "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
  };

  return (
    <div
      className={`group relative rounded-3xl border px-4 py-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
        toneClasses[tone] || toneClasses.slate
      }`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>

      <p className="mt-2 truncate text-2xl font-semibold text-slate-900 dark:text-white">
        {value}
      </p>

      {/* Tooltip */}
<div className="pointer-events-none absolute left-4 right-4 bottom-[calc(100%+12px)] z-[9999] opacity-0 transition-all duration-200 group-hover:pointer-events-auto group-hover:opacity-100">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-600 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          {note}
        </div>
      </div>
    </div>
  );
}

function ProgressRail({ label, value, tone = "emerald" }) {
  const barClass = {
    emerald: "bg-emerald-500",
    cyan: "bg-cyan-500",
    amber: "bg-amber-500",
  };

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
        <span>{label}</span>
        <span>{value}%</span>
      </div>
      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className={`h-2 rounded-full transition-all ${barClass[tone] || barClass.emerald}`}
          style={{ width: `${Math.max(0, Math.min(Number(value || 0), 100))}%` }}
        />
      </div>
    </div>
  );
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

function formatStatusLabel(value) {
  return String(value || "draft")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

const formatTransferFor = (value) =>
  value ? String(value).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "-";

export default function StockTransferDetails() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [runningAction, setRunningAction] = useState(false);
  const [error, setError] = useState("");
  const [labourInfo, setLabourInfo] = useState([]);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.stockTransfer.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.stockTransfer.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.stockTransfer.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.stockTransfer.print], user?.permissions || []);
  const printView = useDocumentPrintView("stock_transfer_summary_report", { canPrint });

  async function loadRecord({ showLoading = true } = {}) {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const nextRecord = await stockTransferService.getOne(id);
      setRecord(nextRecord);
    } catch (loadError) {
      setError(stockTransferService.getErrorMessage(loadError, "Failed to load the stock transfer."));
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }

  async function syncRecordSections() {
    setRecordSyncing(true);

    try {
      await loadRecord({ showLoading: false });
    } finally {
      setRecordSyncing(false);
    }
  }

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    loadRecord().catch(() => undefined);
  }, [canRead, id]);

  async function refreshRecord() {
    await loadRecord({ showLoading: false });
  }

  async function runAction(action, successMessage) {
    setRunningAction(true);
    setError("");

    try {
      await action();
      await refreshRecord();
      toast.success(successMessage);
    } catch (actionError) {
      const message = stockTransferService.getErrorMessage(actionError, "Transfer action failed.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }


  //  get labour data

  useEffect(() => {
  let active = true;

  const loadLabourInfo = async () => {
    try {
      const labourList = await salesService.getLabourInfoList();

      if (active) {
        setLabourInfo(Array.isArray(labourList) ? labourList : []);
      }
    } catch (error) {
      console.error("Failed to load labour information:", error);

      if (active) {
        setLabourInfo([]);
      }
    }
  };

  loadLabourInfo();

  return () => {
    active = false;
  };
}, []);

const getLoaderName = (loadBy) => {
  if (!loadBy) {
    return "-";
  }

  const labour = labourInfo.find(
    (item) => String(item.value) === String(loadBy)
  );

  return labour?.labourName || labour?.label || "-";
};

  function handleReject() {
    const reason = window.prompt("Enter the rejection reason for this transfer:", record?.remarks || "");

    if (reason === null) {
      return;
    }

    if (!reason.trim()) {
      toast.error("A rejection reason is required.");
      return;
    }

    runAction(() => stockTransferService.reject(record.id, reason.trim()), "Transfer returned to draft.");
  }

  function handleDispatch() {
    const vehicleNo = window.prompt("Vehicle number for this dispatch:", record?.vehicleNo || "");

    if (vehicleNo === null) {
      return;
    }

    const driverName = window.prompt("Driver name for this dispatch:", record?.driverName || "");

    if (driverName === null) {
      return;
    }

    if (!vehicleNo.trim() || !driverName.trim()) {
      toast.error("Vehicle number and driver name are required to dispatch a transfer.");
      return;
    }

    runAction(
      () => stockTransferService.dispatch(record.id, { vehicleNo: vehicleNo.trim(), driverName: driverName.trim() }),
      "Transfer dispatched.",
    );
  }

  function handleReceive() {
    // Receiving goes through the stock receive document so the movement is
    // captured with its invoice, quantities per dispatch line and approval
    // trail — the create page preselects this transfer from the query param.
    navigate(`/stock-receive-create?transferId=${record.id}`);
  }

  const itemColumns = useMemo(
    () => [
      {
        header: "Product",
        accessor: "productName",
        render: (item) => (
          <div className="py-1">
            <p className="font-medium text-slate-900 dark:text-slate-100">{item.productName || "Unknown product"}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {item.sku || "No SKU"}
              {item.batchNo ? ` • Batch ${item.batchNo}` : ""}
              {item.lotNo ? ` • Lot ${item.lotNo}` : ""}
            </p>
          </div>
        ),
      },
      {
        header: "Transfer For",
        accessor: "transferFor",
        render: (item) => formatTransferFor(item.transferFor),
      },
      {
        header: "Status",
        accessor: "status",
        render: (item) => <ScmStatusBadge status={item.status} />,
      },
      {
        header: "Requested",
        accessor: "requestedQty",
        render: (item) => formatQty(item.requestedQty),
      },
      {
        header: "Dispatched",
        accessor: "dispatchedQty",
        render: (item) => formatQty(item.dispatchedQty),
      },
      {
        header: "Received",
        accessor: "receivedQty",
        render: (item) => formatQty(item.receivedQty),
      },
      {
        header: "Remaining",
        accessor: "remainingQty",
        render: (item) => formatQty(item.remainingQty),
      },
      {
        header: "Variance",
        accessor: "varianceQty",
        render: (item) => (
          <span className={Number(item.varianceQty || 0) > 0 ? "font-semibold text-amber-700 dark:text-amber-300" : "text-slate-700 dark:text-slate-200"}>
            {formatQty(item.varianceQty)}
          </span>
        ),
      },
      {
        header: "Unit",
        accessor: "uom",
        render: (item) => item.uomName || "-",
      },
    ],
    [],
  );

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Stock transfer access required"
        message="This account does not have stock-transfer read permission, so the transfer detail screen is hidden."
      />
    );
  }

  if (loading) {
    return (
      <div className="space-y-4 pb-10">
        <div className="h-12 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-700" />
        <div className="h-28 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700" />
        <div className="h-[460px] animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700" />
      </div>
    );
  }

  if (error && !record) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
        {error}
      </div>
    );
  }

  if (!record) {
    return <div className="py-20 text-center text-slate-500">Record not found.</div>;
  }

  return (
    <div className="space-y-5 pb-10">
      <ScmPageHeader
        title={record.code || `Transfer ${record.id}`}
        subtitle={`${record.routeLabel || "Transfer route pending"} • ${formatStatusLabel(record.statusLabel || record.status)}`}
        backLink="/stock-transfers"
      >
        {canUpdate && record.canEdit && (
          <ScmActionButton
            icon="heroicons:pencil-square"
            label="Edit"
            variant="secondary"
            onClick={() => navigate(`/stock-transfer-update/${record.id}`)}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canSubmit && (
          <ScmActionButton
            icon="heroicons:paper-airplane"
            label="Submit"
            variant="primary"
            onClick={() => runAction(() => stockTransferService.submit(record.id), "Transfer submitted for approval.")}
            disabled={runningAction}
          />
        )}
        {canApprove && record.canApprove && (
          <ScmActionButton
            icon="heroicons:check"
            label="Approve"
            variant="primary"
            onClick={() => runAction(() => stockTransferService.approve(record.id), "Transfer approved.")}
            disabled={runningAction}
          />
        )}
        {canApprove && record.canReject && (
          <ScmActionButton
            icon="heroicons:x-mark"
            label="Reject"
            variant="danger"
            onClick={handleReject}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canDispatch && (
          <ScmActionButton
            icon="heroicons:truck"
            label="Dispatch"
            variant="info"
            onClick={handleDispatch}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canReceive && (
          <ScmActionButton
            icon="heroicons:inbox-arrow-down"
            label="Receive"
            variant="info"
            onClick={handleReceive}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canComplete && (
          <ScmActionButton
            icon="heroicons:check-badge"
            label="Complete"
            variant="primary"
            onClick={() => runAction(() => stockTransferService.complete(record.id), "Transfer completed.")}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canCancel && (
          <ScmActionButton
            icon="heroicons:no-symbol"
            label="Cancel"
            variant="danger"
            onClick={() => runAction(() => stockTransferService.cancel(record.id), "Transfer cancelled.")}
            disabled={runningAction}
          />
        )}
        {canPrint && (
          <ScmActionButton
            icon="heroicons:printer"
            label="Print Preview"
            variant="secondary"
            onClick={() => printView.openSinglePreview(record)}
            disabled={runningAction}
          />
        )}
      </ScmPageHeader>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard
          label="Workflow state"
          value={<ScmStatusBadge status={record.status} />}
          note={`Overall completion ${record.progressPercent || 0}%.`}
          tone="slate"
        />
        <SummaryCard
          label="Route"
          value={record.routeLabel || "Pending route"}
          note={record.companyName || "Company pending"}
          tone="cyan"
        />
        <SummaryCard
          label="Requested qty"
          value={formatQty(record.requestedQtyTotal || record.totalQty)}
          note={`${record.totalItems || 0} transfer line${Number(record.totalItems || 0) === 1 ? "" : "s"}.`}
          tone="amber"
        />
        <SummaryCard
          label="Received qty"
          value={formatQty(record.receivedQtyTotal)}
          note={`${record.completedItemsCount || 0} fully received line${Number(record.completedItemsCount || 0) === 1 ? "" : "s"}.`}
          tone="emerald"
        />
        <SummaryCard
          label="Pending receipt"
          value={formatQty(record.pendingQtyTotal)}
          note={`${record.pendingReceiptItemsCount || 0} line${Number(record.pendingReceiptItemsCount || 0) === 1 ? " remains" : "s remain"} open.`}
          tone="rose"
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.95fr]">
        <div className="space-y-5">
          <ScmDetailSection
            title="Transfer overview"
            subtitle="Normalized transfer fields keep company, sector, and workflow details stable even when backend payload shapes vary."
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={recordSyncing || runningAction}
            syncLabel="Sync transfer overview"
          >
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
              <ScmDetailItem label="Transfer code" value={record.code} />
              <ScmDetailItem label="Company" value={record.companyName || "-"} />
              <ScmDetailItem label="Route" value={record.routeLabel || "-"} />
              <ScmDetailItem label="From sector" value={record.fromSectorName || "-"} />
              <ScmDetailItem label="To sector" value={record.toSectorName || "-"} />
              <ScmDetailItem label="Transfer type" value={formatStatusLabel(record.transferType)} />
              <ScmDetailItem label="Transport type" value={record.transportType || "-"} />
             {isOutsideLabourGroup(record.labourGroupId) && (
                <>
                  <ScmDetailItem
                    label="Load By"
                    value={getLoaderName(record.loadBy)}
                  />
                  <ScmDetailItem label="Labour bill" value={`৳${formatQty(record.labourBill)}`} />
                </>
              )}
              <ScmDetailItem label="Labour group" value={getLabourGroupName(record)} />
              <ScmDetailItem label="Account head" value={record.accountHeadName || "-"} />
              <ScmDetailItem 
                label={(record?.quarantineId || record?.quarantine) ? "Recheck No" : "Request No"} 
                value={
                  (record?.quarantineId || record?.quarantine)
                    ? (record?.quarantine?.entryNo || "-")
                    : (record?.product_request?.requestNo || record?.requestNo || "-")
                } 
              />
              <ScmDetailItem label="Transfer date" value={record.transferDate || "-"} />
              <ScmDetailItem label="Expected arrival" value={record.expectedArrivalDate || "-"} />
              <ScmDetailItem label="Actual arrival" value={record.actualArrivalDate || "-"} />
              <ScmDetailItem label="Requested by" value={record.requestedByName || "-"} />
              <ScmDetailItem label="Approved by" value={record.approvedByName || "-"} />
              <ScmDetailItem label="Created by" value={record.createdByName || "-"} />
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Transfer lines"
            subtitle="Each line reflects the normalized requested, dispatched, received, remaining, and variance quantities."
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={recordSyncing || runningAction}
            syncLabel="Sync transfer lines"
          >
            {record.items?.length ? (
              <>
                <ScmItemsTable columns={itemColumns} data={record.items} />
                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Dispatched lines</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{record.dispatchedItemsCount || 0}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Partially received</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{record.partiallyReceivedItemsCount || 0}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Variance qty</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.varianceQtyTotal)}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Total value</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.totalValue)}</p>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No transfer lines are attached to this record.
              </div>
            )}
          </ScmDetailSection>
        </div>

        <div className="space-y-5 min-w-[420px]">
          <ScmDetailSection
            title="Workflow progress"
            subtitle="Dispatch and receipt progress derive from the normalized line-level quantities."
          >
            <div className="space-y-4">
              <ProgressRail label="Overall workflow" value={record.progressPercent || 0} tone="amber" />
              <ProgressRail label="Dispatch progress" value={record.dispatchProgressPercent || 0} tone="cyan" />
              <ProgressRail label="Receipt progress" value={record.receiptProgressPercent || 0} tone="emerald" />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Requested qty</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.requestedQtyTotal || record.totalQty)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Dispatched qty</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.dispatchedQtyTotal)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Received qty</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.receivedQtyTotal)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Pending qty</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.pendingQtyTotal)}</p>
              </div>
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Transport and notes"
            subtitle="Vehicle, driver, and remarks stay grouped with arrival expectations for the receiving team."
          >
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <ScmDetailItem label="Vehicle no" value={record.vehicleNo || "-"} />
              <ScmDetailItem label="Driver name" value={record.driverName || "-"} />
              <ScmDetailItem label="Transfer reason" value={record.transferReason || "-"} />
              <ScmDetailItem label="Workflow status" value={formatStatusLabel(record.statusLabel || record.status)} />
              <ScmDetailItem label="Remarks" value={record.remarks || "-"} className="sm:col-span-2" />
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Audit trail"
            subtitle="Normalized user names and timestamps make approval and receipt ownership visible without relying on raw relation objects."
          >
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <ScmDetailItem label="Approved by" value={record.approvedByName || "-"} />
              <ScmDetailItem label="Dispatched by" value={record.dispatchedByName || "-"} />
              <ScmDetailItem label="Received by" value={record.receivedByName || "-"} />
              <ScmDetailItem label="Created at" value={record.createdAt || "-"} />
              <ScmDetailItem label="Approved at" value={record.approvedAt || "-"} />
              <ScmDetailItem label="Dispatched at" value={record.dispatchedAt || "-"} />
              <ScmDetailItem label="Received at" value={record.receivedAt || "-"} />
              <ScmDetailItem label="Updated at" value={record.updatedAt || "-"} />
            </div>
          </ScmDetailSection>
        </div>
      </div>

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="stock_transfer_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
