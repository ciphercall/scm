import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import PutawayService from "@/services/PutawayService";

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

export default function PutawayDetails() {
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [itemActionId, setItemActionId] = useState(null);
  const [error, setError] = useState("");
  const serviceRef = useRef(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.putaway.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.putaway.update], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.putaway.print], user?.permissions || []);

  if (!serviceRef.current) {
    serviceRef.current = new PutawayService();
  }

  const printView = useDocumentPrintView("putaway_summary_report", { canPrint });

  async function loadRecord({ showLoading = true } = {}) {
    if (!canRead) {
      setRecord(null);
      setLoading(false);
      return;
    }

    if (showLoading) {
      setLoading(true);
    } else {
      setRecordSyncing(true);
    }
    setError("");

    try {
      setRecord(await serviceRef.current.getOne(id));
    } catch (requestError) {
      setError(
        serviceRef.current.getErrorMessage(
          requestError,
          "Failed to load putaway",
        ),
      );
      setRecord(null);
    } finally {
      if (showLoading) {
        setLoading(false);
      } else {
        setRecordSyncing(false);
      }
    }
  }

  useEffect(() => {
    loadRecord().catch(() => undefined);
  }, [canRead, id]);

  async function runHeaderAction(action, successMessage) {
    setActionLoading(true);

    try {
      await action();
      toast.success(successMessage);
      await loadRecord({ showLoading: false });
    } catch (requestError) {
      toast.error(
        serviceRef.current.getErrorMessage(
          requestError,
          "Putaway action failed",
        ),
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function runItemAction(itemId, action, successMessage) {
    setItemActionId(itemId);

    try {
      await action();
      toast.success(successMessage);
      await loadRecord({ showLoading: false });
    } catch (requestError) {
      toast.error(
        serviceRef.current.getErrorMessage(
          requestError,
          "Putaway item action failed",
        ),
      );
    } finally {
      setItemActionId(null);
    }
  }

  function promptQuantity(item) {
    const defaultQty = Number(item.remainingQty || item.quantity || 0);
    const input = window.prompt(
      `Confirm placed quantity for ${item.productName}`,
      String(defaultQty || 0),
    );

    if (input === null) {
      return null;
    }

    const parsed = Number(input);

    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error("Enter a valid placed quantity greater than zero.");
      return null;
    }

    return parsed;
  }

  function handleConfirmItem(item) {
    const putawayQty = promptQuantity(item);

    if (putawayQty === null) {
      return;
    }

    runItemAction(
      item.id,
      () =>
        serviceRef.current.confirmItem(record.id, item.id, {
          productId: item.productId,
          grnItemId: item.grnItemId,
          qcInspectionId: item.qcInspectionId,
          quantity: item.quantity,
          putawayQty,
        }),
      `${item.productName} moved into sector stock`,
    );
  }

  function handleSkipItem(item) {
    const reason = window.prompt(
      `Skip reason for ${item.productName}`,
      item.skipReason || "Waiting on location correction",
    );

    if (!reason?.trim()) {
      return;
    }

    runItemAction(
      item.id,
      () => serviceRef.current.skipItem(record.id, item.id, reason.trim()),
      `${item.productName} skipped`,
    );
  }

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Putaway access required"
        message="This account does not have putaway read permission, so the putaway detail screen is hidden."
      />
    );
  }

  if (loading) {
    return <div className="py-20 text-center text-slate-500">Loading putaway...</div>;
  }

  if (!record) {
    return <div className="py-20 text-center text-slate-500">Record not found.</div>;
  }

  const totalItems = Number(record.totalItems || record.items?.length || 0);
  const completedCount = Number(record.completedItemsCount || 0);
  const skippedCount = Number(record.skippedItemsCount || 0);
  const pendingCount = Math.max(totalItems - completedCount - skippedCount, 0);
  const progressPercent = Number(record.progressPercent || 0);
  const releasableQty = Number(record.totalQty || 0);
  const releasedQty = Number(record.releasedQty || 0);

  return (
    <div>
      <ScmPageHeader
        title={record.code}
        subtitle={`${record.grnRef || "No GRN"} • ${progressPercent}% queue progress • ${releasedQty}/${releasableQty} units released`}
        backLink="/putaway"
      >
        {record.status === "pending" && canUpdate && (
          <ScmActionButton
            icon="heroicons:play"
            label={actionLoading ? "Working..." : "Start Putaway"}
            variant="info"
            onClick={() => runHeaderAction(() => serviceRef.current.start(record.id), "Putaway started")}
            disabled={actionLoading}
          />
        )}
        {record.status === "in_progress" && canUpdate && (
          <>
            <ScmActionButton
              icon="heroicons:check"
              label={actionLoading ? "Working..." : "Complete"}
              variant="primary"
              onClick={() => runHeaderAction(() => serviceRef.current.complete(record.id), "Putaway completed")}
              disabled={actionLoading}
            />
            <ScmActionButton
              icon="heroicons:x-mark"
              label={actionLoading ? "Working..." : "Cancel"}
              variant="danger"
              onClick={() => runHeaderAction(() => serviceRef.current.cancel(record.id), "Putaway cancelled")}
              disabled={actionLoading}
            />
          </>
        )}
        {canPrint && (
          <ScmActionButton
            icon="heroicons:printer"
            label="Print Preview"
            variant="secondary"
            onClick={() => printView.openSinglePreview(record)}
          />
        )}
      </ScmPageHeader>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      )}

      <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard
          label="Workflow"
          value={record.status.replaceAll("_", " ")}
          note="Current lifecycle state for this placement batch."
          tone={record.status === "completed" ? "emerald" : record.status === "cancelled" ? "red" : record.status === "in_progress" ? "cyan" : "amber"}
        />
        <SummaryCard
          label="Queue progress"
          value={`${progressPercent}%`}
          note={`${completedCount + skippedCount} of ${totalItems} lines processed.`}
          tone="cyan"
        />
        <SummaryCard
          label="Released qty"
          value={releasedQty}
          note={`Released ${releasedQty} of ${releasableQty} units into stock.`}
          tone="emerald"
        />
        <SummaryCard
          label="Pending lines"
          value={pendingCount}
          note={pendingCount > 0 ? "Items still waiting for confirm or skip actions." : "No pending item actions remain."}
          tone={pendingCount > 0 ? "amber" : "slate"}
        />
        <SummaryCard
          label="Destination"
          value={record.sectorName || "Unassigned"}
          note={record.completedAt ? `Completed at ${record.completedAt}` : `Assigned to ${record.assignedToName || "queue owner pending"}`}
          tone="slate"
        />
      </section>

      <ScmDetailSection
        title="Putaway brief"
        subtitle="Release context, assignment, and downstream stock-placement posture"
        className="mb-6"
        onSync={() => loadRecord({ showLoading: false })}
        syncing={recordSyncing}
        syncDisabled={actionLoading || Boolean(itemActionId)}
        syncLabel="Refresh putaway brief"
      >
        <div className="mb-4 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60 md:grid-cols-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Placement posture</p>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              {record.status === "completed"
                ? "All releasable stock has been processed for this putaway batch."
                : record.status === "cancelled"
                  ? "This batch was cancelled before full stock placement finished."
                  : "Operators can continue confirming or skipping released lines from this queue."}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Document chain</p>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{record.grnRef || "No GRN reference"} • {record.companyName || "Unknown company"}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Queue health</p>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{pendingCount > 0 ? `${pendingCount} line${pendingCount > 1 ? "s" : ""} still require action` : "All queued lines have been processed"}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
          <ScmDetailItem label="Putaway code" value={record.code} />
          <ScmDetailItem label="GRN reference" value={record.grnRef || "—"} />
            <ScmDetailItem label="Company" value={record.companyName || "Unknown company"} />
          <ScmDetailItem label="Putaway date" value={record.date || "—"} />
          <ScmDetailItem label="Destination sector" value={record.sectorName || "—"} />
          <ScmDetailItem label="Assigned to" value={record.assignedToName || "Unassigned"} />
          <ScmDetailItem label="Completed by" value={record.completedByName || "—"} />
          <ScmDetailItem label="Completed at" value={record.completedAt || "—"} />
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
        </div>
      </ScmDetailSection>

      <ScmDetailSection
        title="Placement queue"
        subtitle="Confirm each line into stock or skip it with an explicit reason"
        className="mb-6"
        onSync={() => loadRecord({ showLoading: false })}
        syncing={recordSyncing}
        syncDisabled={actionLoading || Boolean(itemActionId)}
        syncLabel="Refresh placement queue"
      >
        <div className="mb-4 rounded-2xl border border-cyan-200 bg-cyan-50/80 px-4 py-3 text-sm text-cyan-900 dark:border-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-100">
          Confirm actions write placed quantity into stock; skip actions preserve the line with an audit reason so the batch can be reviewed later.
        </div>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
          <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
            <thead className="bg-slate-100 dark:bg-slate-700/50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Product</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">QC trace</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Released qty</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Placed qty</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Remaining</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Target sector</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">State</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
              {(record.items || []).length > 0 ? (
                record.items.map((item) => {
                  const busy = itemActionId === item.id;
                  const targetSector = item.actualSectorName || item.suggestedSectorName || record.sectorName || "—";

                  return (
                    <tr key={item.id}>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{item.productName}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{item.qcInspectionCode || "No QC link"}</span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">{item.qcInspectionResult || "No result"}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700 dark:text-slate-200">{item.quantity}</td>
                      <td className="px-4 py-3 text-right font-medium text-emerald-600">{item.putawayQty || 0}</td>
                      <td className="px-4 py-3 text-right text-slate-500 dark:text-slate-400">{item.remainingQty || 0}</td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{targetSector}</td>
                      <td className="px-4 py-3"><ScmStatusBadge status={item.status} /></td>
                      <td className="px-4 py-3 text-right">
                        {record.status === "in_progress" && !["completed", "skipped"].includes(item.status) && canUpdate ? (
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleConfirmItem(item)}
                              disabled={busy}
                              className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {busy ? "Working..." : "Confirm"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSkipItem(item)}
                              disabled={busy}
                              className="rounded-xl bg-amber-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Skip
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">{item.remarks || item.skipReason || "—"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="8" className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    No placement lines were returned for this putaway.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </ScmDetailSection>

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
