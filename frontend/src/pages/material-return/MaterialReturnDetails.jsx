import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView.jsx";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import MaterialReturnService from "@/services/MaterialReturnService";

const materialReturnService = new MaterialReturnService();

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

function formatLabel(value) {
  return String(value || "draft")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export default function MaterialReturnDetails() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [runningAction, setRunningAction] = useState(false);
  const [error, setError] = useState("");
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.materialReturn.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.materialReturn.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.materialReturn.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.materialReturn.print], user?.permissions || []);
  const printView = useDocumentPrintView("material_return_summary_report", { canPrint });

  async function loadRecord({ showLoading = true } = {}) {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const nextRecord = await materialReturnService.getOne(id);
      setRecord(nextRecord);
    } catch (loadError) {
      setError(materialReturnService.getErrorMessage(loadError, "Failed to load the material return."));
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
      const message = materialReturnService.getErrorMessage(actionError, "Return action failed.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }

  function handleInspect() {
    const inspectionResults = [];

    for (const item of record?.items || []) {
      const returnedQty = Number(item.returnedQty || 0);

      if (returnedQty <= 0) {
        continue;
      }

      const acceptedResponse = window.prompt(`Accepted quantity for ${item.productName}:`, String(returnedQty));

      if (acceptedResponse === null) {
        return;
      }

      const acceptedQty = Number(acceptedResponse);

      if (!Number.isFinite(acceptedQty) || acceptedQty < 0 || acceptedQty > returnedQty) {
        toast.error(`Accepted quantity for ${item.productName} must be between 0 and ${returnedQty}.`);
        return;
      }

      const rejectedQty = returnedQty - acceptedQty;
      const condition = window.prompt(
        `Condition for ${item.productName}:`,
        item.condition || (rejectedQty > 0 ? "damaged" : "good"),
      );

      if (condition === null) {
        return;
      }

      inspectionResults.push({
        id: item.id,
        acceptedQty,
        rejectedQty,
        condition: condition.trim() || (rejectedQty > 0 ? "damaged" : "good"),
      });
    }

    if (!inspectionResults.length) {
      toast.info("There are no return lines with quantity to inspect.");
      return;
    }

    runAction(() => materialReturnService.inspect(record.id, inspectionResults), "Return inspected.");
  }

  function handleReject() {
    const reason = window.prompt("Enter the rejection reason for this material return:", record?.remarks || "");

    if (reason === null) {
      return;
    }

    if (!reason.trim()) {
      toast.error("A rejection reason is required.");
      return;
    }

    runAction(() => materialReturnService.reject(record.id, reason.trim()), "Material return rejected.");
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
        header: "Status",
        accessor: "status",
        render: (item) => <ScmStatusBadge status={item.status} />,
      },
      {
        header: "Returned",
        accessor: "returnedQty",
        render: (item) => formatQty(item.returnedQty),
      },
      {
        header: "Accepted",
        accessor: "acceptedQty",
        render: (item) => formatQty(item.acceptedQty),
      },
      {
        header: "Rejected",
        accessor: "rejectedQty",
        render: (item) => formatQty(item.rejectedQty),
      },
      {
        header: "Pending",
        accessor: "pendingInspectionQty",
        render: (item) => formatQty(item.pendingInspectionQty),
      },
      {
        header: "Condition",
        accessor: "condition",
        render: (item) => formatLabel(item.condition || "good"),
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
        title="Material return access required"
        message="This account does not have material-return read permission, so the return detail screen is hidden."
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
    <div className="space-y-5 pb-10 ">
      <ScmPageHeader
        title={record.code || `Return ${record.id}`}
        subtitle={`${record.sectorName || "Return sector pending"} • ${formatLabel(record.statusLabel || record.status)}`}
        backLink="/material-returns"
      >
        {canUpdate && record.canEdit && (
          <ScmActionButton
            icon="heroicons:pencil-square"
            label="Edit"
            variant="secondary"
            onClick={() => navigate(`/material-return-update/${record.id}`)}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canSubmit && (
          <ScmActionButton
            icon="heroicons:paper-airplane"
            label="Submit"
            variant="primary"
            onClick={() => runAction(() => materialReturnService.submit(record.id), "Return submitted for inspection.")}
            disabled={runningAction}
          />
        )}
        {canApprove && record.canInspect && (
          <ScmActionButton
            icon="heroicons:clipboard-document-check"
            label="Inspect Items"
            variant="info"
            onClick={handleInspect}
            disabled={runningAction}
          />
        )}
        {canApprove && record.canAccept && (
          <ScmActionButton
            icon="heroicons:check"
            label="Accept"
            variant="primary"
            onClick={() => runAction(() => materialReturnService.accept(record.id), "Material return accepted and restocked.")}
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
            onClick={() => runAction(() => materialReturnService.complete(record.id), "Material return completed.")}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canCancel && (
          <ScmActionButton
            icon="heroicons:no-symbol"
            label="Cancel"
            variant="danger"
            onClick={() => runAction(() => materialReturnService.cancel(record.id), "Material return cancelled.")}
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
          label="Source issue"
          value={record.issueReference || "Direct return"}
          note={record.companyName || "Company pending"}
          tone="cyan"
        />
        <SummaryCard
          label="Returned qty"
          value={formatQty(record.totalReturnedQty)}
          note={`${record.totalItems || 0} return line${Number(record.totalItems || 0) === 1 ? "" : "s"}.`}
          tone="amber"
        />
        <SummaryCard
          label="Accepted qty"
          value={formatQty(record.totalAcceptedQty)}
          note={`${record.acceptedItemsCount || 0} line${Number(record.acceptedItemsCount || 0) === 1 ? "" : "s"} accepted.`}
          tone="emerald"
        />
        <SummaryCard
          label="Pending inspection"
          value={formatQty(record.totalPendingInspectionQty)}
          note={`${record.pendingInspectionItemsCount || 0} line${Number(record.pendingInspectionItemsCount || 0) === 1 ? " remains" : "s remain"} open.`}
          tone="rose"
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,0.95fr)]">
        <div className="space-y-5">
          <ScmDetailSection
            title="Return overview"
            subtitle="Normalized return fields keep company, route, and workflow details stable even when backend payload shapes vary."
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={recordSyncing || runningAction}
            syncLabel="Sync return overview"
          >
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
              <ScmDetailItem label="Return code" value={record.code} />
              <ScmDetailItem label="Company" value={record.companyName || "-"} />
              <ScmDetailItem label="Return sector" value={record.sectorName || "-"} />
              <ScmDetailItem label="Department" value={record.departmentName || "-"} />
              <ScmDetailItem label="Project" value={record.projectName || "-"} />
              <ScmDetailItem label="Return type" value={formatLabel(record.returnType)} />
              <ScmDetailItem label="Return date" value={record.returnDate || "-"} />
              <ScmDetailItem label="Source issue" value={record.issueReference || "Direct return"} />
              <ScmDetailItem label="Issue status" value={record.issueStatus ? formatLabel(record.issueStatus) : "-"} />
              <ScmDetailItem label="Returned by" value={record.returnedByName || "-"} />
              <ScmDetailItem label="Inspected by" value={record.inspectedByName || "-"} />
              <ScmDetailItem label="Accepted by" value={record.acceptedByName || "-"} />
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Return lines"
            subtitle="Each line reflects the normalized returned, accepted, rejected, and pending inspection quantities."
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={recordSyncing || runningAction}
            syncLabel="Sync return lines"
          >
            {record.items?.length ? (
              <>
                <ScmItemsTable columns={itemColumns} data={record.items} />
                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Accepted lines</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{record.acceptedItemsCount || 0}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Rejected lines</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{record.rejectedItemsCount || 0}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Pending inspection</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.totalPendingInspectionQty)}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Total value</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.totalValue)}</p>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No return lines are attached to this record.
              </div>
            )}
          </ScmDetailSection>
        </div>

        <div className="space-y-5">
          <ScmDetailSection
            title="Workflow progress"
            subtitle="Inspection and acceptance progress derive from the normalized line-level quantities."
          >
            <div className="space-y-4">
              <ProgressRail label="Overall workflow" value={record.progressPercent || 0} tone="amber" />
              <ProgressRail label="Inspection progress" value={record.inspectionProgressPercent || 0} tone="cyan" />
              <ProgressRail label="Acceptance progress" value={record.acceptanceProgressPercent || 0} tone="emerald" />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Returned qty</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.totalReturnedQty)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Accepted qty</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.totalAcceptedQty)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Rejected qty</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.totalRejectedQty)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Pending inspection</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.totalPendingInspectionQty)}</p>
              </div>
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Routing and notes"
            subtitle="Department, project, return reason, and remarks stay grouped with the status context for the inventory and consuming teams."
          >
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <ScmDetailItem label="Department" value={record.departmentName || "-"} />
              <ScmDetailItem label="Project" value={record.projectName || "-"} />
              <ScmDetailItem label="Return type" value={formatLabel(record.returnType)} />
              <ScmDetailItem label="Workflow status" value={formatLabel(record.status)} />
              <ScmDetailItem label="Return reason" value={record.returnReason || "-"} />
              <ScmDetailItem label="Remarks" value={record.remarks || "-"} />
            </div>
          </ScmDetailSection>
        </div>
      </div>

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="material_return_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
