import { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Icon } from "@iconify/react";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import StockReceiveService from "@/services/StockReceiveService";
import SalesService from "@/services/SalesService";

const stockReceiveService = new StockReceiveService();
const salesService = new SalesService();

const OUTSIDE_LABOUR_UNLOAD_ID = 1;

// unloadBy is an unsignedBigInteger on the backend holding the Unload By
// group id (1: Outside Labour, 2: Employee, 3: Inside Labour), so this
// comparison — and the group label lookup below — are both numeric.
function isOutsideLabourUnload(unloadBy) {
  return Number(unloadBy) === OUTSIDE_LABOUR_UNLOAD_ID;
}

const UNLOAD_BY_GROUP_NAMES = {
  1: "Outside Labour",
  2: "Employee",
  3: "Inside Labour",
};

function getUnloadByGroupName(unloadBy) {
  if (!unloadBy) {
    return "-";
  }

  return UNLOAD_BY_GROUP_NAMES[Number(unloadBy)] || "-";
}

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber:
      "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
    rose: "border-rose-200 bg-rose-50/70 dark:border-rose-500/20 dark:bg-rose-500/10",
  };

  return (
    <div className={`rounded-3xl border px-4 py-4 shadow-sm ${toneClasses[tone] || toneClasses.slate}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{value}</div>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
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

export default function StockReceiveDetails() {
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
  const canRead = authorizationService.canRender([permissions.stockReceive.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.stockReceive.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.stockReceive.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.stockReceive.print], user?.permissions || []);
  
  const printView = useDocumentPrintView("stock_receive_summary_report", { canPrint });

  async function loadRecord({ showLoading = true } = {}) {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const response = await stockReceiveService.getOne(id);

console.log("response", response);
console.log("response.data", response?.data);

setRecord(response);
    } catch (loadError) {
      setError(stockReceiveService.getErrorMessage(loadError, "Failed to load the stock receive."));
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

  const refreshRecord = useCallback(async () => {
    await loadRecord({ showLoading: false });
  }, []);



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

const getLabourName = (labourId) => {
  if (!labourId) {
    return "-";
  }

  const labour = labourInfo.find(
    (item) => String(item.value) === String(labourId)
  );

  return labour?.labourName || labour?.label || "-";
};



  async function runAction(action, successMessage) {
    setRunningAction(true);
    setError("");

    try {
      await action();
      await refreshRecord();
      toast.success(successMessage);
    } catch (actionError) {
      const message = stockReceiveService.getErrorMessage(actionError, "Receive action failed.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }

  const handleReject = useCallback(() => {
    const reason = window.prompt("Enter the rejection reason for this receive:", record?.remarks || "");

    if (reason === null) return;
    if (!reason.trim()) {
      toast.error("A rejection reason is required.");
      return;
    }

    runAction(() => stockReceiveService.reject(record.id, reason.trim()), "Receive returned to draft.");
  }, [record?.remarks, runAction]);

  const itemColumns = useMemo(
    () => [
      {
        header: "Product",
        accessor: "productName",
        render: (item) => (
          <div className="py-1">
            <p className="font-medium text-slate-900 dark:text-slate-100">{item.productName || "Unknown product"}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {item.productCode || "No SKU"}
              {item.batchNo ? ` • Batch ${item.batchNo}` : ""}
              {item.lotNo ? ` • Lot ${item.lotNo}` : ""}
            </p>
          </div>
        ),
      },
      {
        header: "Status",
        accessor: "status",
        render: (item) => <ScmStatusBadge status={item.status} />,
      },
      {
        header: "Dispatched",
        accessor: "transferQty",
        render: (item) => formatQty(item.transferQty || item.quantities?.transferred),
      },
      {
        header: "Received",
        accessor: "receiveQty",
        render: (item) => formatQty(item.receiveQty || item.quantities?.received),
      },
      {
        header: "Deviation",
        accessor: "deviationQty",
        render: (item) => {
          const deviation = Number(item.deviationQty || item.quantities?.deviation || 0);
          return (
            <span className={deviation !== 0 ? "font-semibold text-amber-700 dark:text-amber-300" : "text-slate-700 dark:text-slate-200"}>
              {formatQty(deviation)}
            </span>
          );
        },
      },
      {
        header: "Unit Cost",
        accessor: "unitCost",
        render: (item) => `৳${formatQty(item.unitCost || item.valuation?.unitCost)}`,
      },
      {
        header: "Total Cost",
        accessor: "totalCost",
        render: (item) => `৳${formatQty(item.totalCost || item.valuation?.totalCost)}`,
      },
      {
        header: "Unit",
        accessor: "uom",
        render: (item) => item.uom || "-",
      },
    ],
    [],
  );

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Stock receive access required"
        message="This account does not have stock-receive read permission, so the receive detail screen is hidden."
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
        title={record.invoiceNo || record.code || `Receive ${record.id}`}
        subtitle={`${record.routeLabel || "Receive route pending"} • ${formatStatusLabel(record.statusLabel || record.status)}`}
        backLink="/stock-receives"
      >
        {canUpdate && record.canEdit && (
          <ScmActionButton
            icon="heroicons:pencil-square"
            label="Edit"
            variant="secondary"
            onClick={() => navigate(`/stock-receive-form/${record.id}`)}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canSubmit && (
          <ScmActionButton
            icon="heroicons:paper-airplane"
            label="Submit"
            variant="primary"
            onClick={() => runAction(() => stockReceiveService.submit(record.id), "Receive submitted for approval.")}
            disabled={runningAction}
          />
        )}
        {canApprove && record.canApprove && (
          <ScmActionButton
            icon="heroicons:check"
            label="Approve"
            variant="primary"
            onClick={() => runAction(() => stockReceiveService.approve(record.id), "Receive approved.")}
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
        {canUpdate && record.canComplete && (
          <ScmActionButton
            icon="heroicons:check-badge"
            label="Complete"
            variant="primary"
            onClick={() => runAction(() => stockReceiveService.complete(record.id), "Receive completed.")}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canCancel && (
          <ScmActionButton
            icon="heroicons:no-symbol"
            label="Cancel"
            variant="danger"
            onClick={() => runAction(() => stockReceiveService.cancel(record.id), "Receive cancelled.")}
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
          label="Dispatched qty"
          value={formatQty(record.dispatchedQtyTotal || record.totals?.transferredQty)}
          note={`${record.totalItems || 0} receive line${Number(record.totalItems || 0) === 1 ? "" : "s"}.`}
          tone="amber"
        />
        <SummaryCard
          label="Received qty"
          value={formatQty(record.receivedQtyTotal || record.totals?.receivedQty)}
          note={`${record.completedItemsCount || 0} fully received line${Number(record.completedItemsCount || 0) === 1 ? "" : "s"}.`}
          tone="emerald"
        />
        <SummaryCard
          label="Deviation qty"
          value={formatQty(record.deviationQtyTotal || record.totals?.deviationQty)}
          note={`${record.deviatedItemsCount || 0} line${Number(record.deviatedItemsCount || 0) === 1 ? " has deviation" : "s have deviation"}.`}
          tone={Math.abs(Number(record.deviationQtyTotal || 0)) > 0 ? "rose" : "slate"}
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.95fr]">
        <div className="space-y-5">
          <ScmDetailSection
            title="Receive overview"
            subtitle="Normalized receive fields keep company, sector, and workflow details stable even when backend payload shapes vary."
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={recordSyncing || runningAction}
            syncLabel="Sync receive overview"
          >
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
              <ScmDetailItem
                label="Receive Code"
                value={record.invoiceNo || "-"}
              />

              <ScmDetailItem
                label="Company"
                value={record.companyName || "-"}
              />

              <ScmDetailItem
                label="Source Transfer"
                value={record.transfer?.transferNo || record.transferNo || "-"}
              />

              <ScmDetailItem
                label="Source Sector"
                value={
                  record.source_sector?.name ||
                  record.sourceSector?.name ||
                  record.sourceSectorName ||
                  record.fromSectorName ||
                  "-"
                }
              />

              <ScmDetailItem
                label="Receive Sector"
                value={
                  record.destinationStore?.name ||
                  record.receiveSectorName ||
                  record.toSectorName ||
                  "-"
                }
              />

              {/* <ScmDetailItem
                label="Invoice No"
                value={record.invoiceNo || "-"}
              /> */}

              <ScmDetailItem
                label="Invoice Date"
                value={record.invoiceDate || "-"}
              />

              <ScmDetailItem
                label="Unload By"
                value={getUnloadByGroupName(record.unloadBy)}
              />

              {isOutsideLabourUnload(record.unloadBy) && (
                <>
                  <ScmDetailItem
                    label="Labour ID"
                    value={getLabourName(record.labourId)}
                  />

                  <ScmDetailItem
                    label="Labour Bill"
                    value={`৳${record.labourBill ?? 0}`}
                  />
                </>
              )}

              <ScmDetailItem
                label="Receiver Head"
                value={
                  record.receiverHead?.name ||
                  record.receiveHeadName ||
                  "-"
                }
              />

              <ScmDetailItem
                label="Created By"
                value={
                  record.creator?.name ||
                  record.createdByName ||
                  "-"
                }
              />

              <ScmDetailItem
                label="Approved By"
                value={
                  record.approver?.name ||
                  record.approvedByName ||
                  "-"
                }
              />
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Receive lines"
            subtitle="Each line reflects the normalized dispatched, received, deviation, and valuation quantities."
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={recordSyncing || runningAction}
            syncLabel="Sync receive lines"
          >
            {record.items?.length ? (
              <>
                <ScmItemsTable columns={itemColumns} data={record.items} />
                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Total lines</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{record.totalItems || 0}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">With deviation</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{record.deviatedItemsCount || 0}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Total deviation</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.deviationQtyTotal)}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Total value</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">৳{formatQty(record.totalValue || record.totals?.totalCost)}</p>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No receive lines are attached to this record.
              </div>
            )}
          </ScmDetailSection>
        </div>

        <div className="space-y-5 min-w-[450px]">
          <ScmDetailSection
            title="Workflow progress"
            subtitle="Receive progress derives from the normalized line-level receipt quantities and deviations."
          >
            <div className="space-y-4">
              <ProgressRail label="Overall workflow" value={record.progressPercent || 0} tone="amber" />
              <ProgressRail label="Verification progress" value={record.verificationProgressPercent || record.progressPercent || 0} tone="cyan" />
              <ProgressRail label="Stock posting" value={record.stockPostingProgressPercent || record.receiptProgressPercent || 0} tone="emerald" />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Dispatched qty</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.dispatchedQtyTotal || record.totals?.transferredQty)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Received qty</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.receivedQtyTotal || record.totals?.receivedQty)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Deviation qty</p>
                <p className="mt-1 text-lg font-semibold text-amber-600 dark:text-amber-400">{formatQty(record.deviationQtyTotal)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Labour cost</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">৳{formatQty(record.labourBill)}</p>
              </div>
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Logistics and notes"
            subtitle="Labour details, billing, and administrative remarks stay grouped for receiving team reference."
          >
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <ScmDetailItem label="Unload by" value={getUnloadByGroupName(record.unloadBy)} />
              {isOutsideLabourUnload(record.unloadBy) && (
                <>
                  <ScmDetailItem label="Labour ID" value={getLabourName(record.labourId)} />
                  <ScmDetailItem label="Labour bill" value={`৳${record.labourBill || 0}`} />
                  <ScmDetailItem label="Is labour bill" value={record.isLabourBill ? "Yes" : "No"} />
                </>
              )}
              <ScmDetailItem label="Billing head" value={record.billingHead || "-"} />
              <ScmDetailItem label="Workflow status" value={formatStatusLabel(record.statusLabel || record.status)} />
              <ScmDetailItem label="Remarks" value={record.remarks || "-"} className="sm:col-span-2" />
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Audit trail"
            subtitle="Normalized user names and timestamps make verification and posting ownership visible."
          >
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <ScmDetailItem label="Requested by" value={record.requestedByName || "-"} />
              <ScmDetailItem label="Verified by" value={record.approvedByName || "-"} />
              <ScmDetailItem label="Posted by" value={record.postedByName || "-"} />
              <ScmDetailItem label="Created at" value={record.createdAt || "-"} />
              <ScmDetailItem label="Verified at" value={record.approvedAt || "-"} />
              <ScmDetailItem label="Posted at" value={record.postedAt || "-"} />
              <ScmDetailItem label="Updated at" value={record.updatedAt || "-"} />
            </div>
          </ScmDetailSection>
        </div>
      </div>

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="stock_receive_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
