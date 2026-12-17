import React, { useEffect, useMemo, useState,useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  ScmStatusBadge,
  ScmWorkflowTimeline,
  StockReturnModal,
} from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import WastageService from "@/services/WastageService";
import SectorService from "@/services/SectorService";
import { toSectorSelectOptions } from "@/utils/scmSectorAccess";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import useSidebar from "@/hooks/useSidebar";

const wastageService = new WastageService();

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
function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatLabel(value, fallback = "-") {
  if (!value) {
    return fallback;
  }

  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function buildSourceLabel(record = {}) {
  if (record.quarantineCode) {
    return record.quarantineCode;
  }

  if (record.sourceReference) {
    return record.sourceReference;
  }

  return record.sectorName || "Manual sector trace";
}

function buildTimelineItems(record = {}) {
  const items = [
    {
      id: "created",
      title: "Wastage recorded",
      actorName: record.reportedByName || "SCM operator",
      date: record.createdAt || record.wastageDate || "-",
      subtitle: `${(record.sectorNames?.length ? record.sectorNames.join(", ") : record.sectorName) || "Sector pending"} • ${formatLabel(record.wastageType, "Type pending")}`,
      variant: "info",
      icon: "heroicons:clipboard-document-list",
    },
  ];

  if (record.status === "pending_approval") {
    items.push({
      id: "pending-approval",
      title: "Awaiting approval",
      actorName: "Approval queue",
      date: record.updatedAt || record.wastageDate || "-",
      subtitle: "Approval will post stock deductions and close the cancellation lane.",
      variant: "warning",
      icon: "heroicons:clock",
    });
  }

  if (record.approvedAt || ["approved", "pending_disposal", "disposed"].includes(record.status)) {
    items.push({
      id: "approved",
      title: "Wastage approved",
      actorName: record.approvedByName || "Approver recorded",
      date: record.approvedAt || record.updatedAt || "-",
      subtitle: "Stock deductions have already been posted for the approved quantities.",
      variant: "success",
      icon: "heroicons:check-badge",
    });
  }

  if (record.disposalId) {
    items.push({
      id: "disposal",
      title: record.status === "disposed" ? "Disposed downstream" : "Disposal draft created",
      actorName: record.disposalCode || `Disposal ${record.disposalId}`,
      date: record.disposal?.created_at || record.updatedAt || "-",
      subtitle: record.status === "disposed"
        ? "The downstream disposal completed and the wastage status is now fully disposed."
        : "The loss has been handed off to a disposal draft for the final write-off workflow.",
      variant: record.status === "disposed" ? "success" : "danger",
      icon: record.status === "disposed" ? "heroicons:archive-box-arrow-down" : "heroicons:arrow-right-circle",
    });
  }

  return items;
}

export default function WastageDetails() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [error, setError] = useState("");
  const [runningAction, setRunningAction] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnHistory, setReturnHistory] = useState([]);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.wastage.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.wastage.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.wastage.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.wastage.print], user?.permissions || []);
  const canCreateDisposal = authorizationService.canRender([permissions.disposal.create], user?.permissions || []);
  const canReadDisposal = authorizationService.canRender([permissions.disposal.read], user?.permissions || []);
  const printView = useDocumentPrintView("wastage_summary_report", { canPrint });

  const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  // Default the sidebar to collapsed
  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadRecord({ showLoading = true } = {}) {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const nextRecord = await wastageService.getOne(id);

      // Multi-sector wastage: if the API did not send every sector name, resolve the ids.
      const idCount = nextRecord.sectorIds?.length || 0;
      if (idCount > (nextRecord.sectorNames?.length || 0)) {
        try {
          const sectorList = await new SectorService().getSectorFilterList();
          const labelById = new Map(
            toSectorSelectOptions(sectorList).map((option) => [String(option.value), option.label])
          );
          nextRecord.sectorNames = nextRecord.sectorIds.map(
            (sectorId) =>
              labelById.get(String(sectorId)) ||
              (String(sectorId) === String(nextRecord.sectorId) ? nextRecord.sectorName : null) ||
              `Sector #${sectorId}`
          );
        } catch (sectorError) {
          console.error("Failed to resolve wastage sector names:", sectorError);
        }
      }

      setRecord(nextRecord);

      // Which item went back to which sector (and when / by whom).
      try {
        setReturnHistory(await wastageService.getReturnHistory(id));
      } catch (historyError) {
        console.error("Failed to load wastage return history:", historyError);
        setReturnHistory([]);
      }
    } catch (loadError) {
      setError(wastageService.getErrorMessage(loadError, "Failed to load wastage details."));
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

    loadRecord();
    return undefined;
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
      const message = wastageService.getErrorMessage(actionError, "Wastage action failed.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }

  async function handleCreateDisposal() {
    setRunningAction(true);
    setError("");

    try {
      const disposal = await wastageService.createDisposal(record.id);
      toast.success("Disposal draft created from wastage.");
      prefetchNavigate(`/disposal-details/${disposal.id}`, { source: "workflow-action" });
    } catch (actionError) {
      const message = wastageService.getErrorMessage(actionError, "Unable to create the disposal draft.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }

  const canReturnToStock = canApprove && Boolean(record?.canReturnToStock);

  // Before approval the line itself shrinks, so the full line qty is returnable.
  const returnPreApproval = ["draft", "pending_approval"].includes(record?.status || "");
  const returnLines = (record?.items || [])
    .map((item) => {
      const remaining = returnPreApproval
        ? Number(item.quantity || 0)
        : Number(item.quantity || 0) - Number(item.returnedQty || 0);
      return {
        id: item.id,
        productName: item.productName,
        maxQty: remaining,
        defaultQty: remaining,
      };
    })
    .filter((line) => line.maxQty > 0);

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Wastage access required"
        message="This account does not have wastage read permission, so the wastage detail screen is hidden."
      />
    );
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        Loading wastage details...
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

  const items = record.items || [];
  const timelineItems = buildTimelineItems(record);
  const sourceEntry = record.referenceQuarantineEntry || null;

  return (
    <div className="space-y-6 pb-6">
      <ScmPageHeader
        title={record.code}
        subtitle="Review loss impact, confirm approval state, and hand approved records into disposal without leaving the audited detail context."
        backLink="/wastage"
      >
        <ScmActionButton
          icon="heroicons:arrow-path"
          label="Refresh"
          variant="secondary"
          onClick={syncRecordSections}
          disabled={loading || recordSyncing || runningAction}
        />
        <ScmActionButton
          icon="heroicons:printer"
          label="Preview Print"
          variant="secondary"
          onClick={() => printView.openSinglePreview(record)}
          disabled={!canPrint || loading || recordSyncing || runningAction}
        />
        {record.disposalId && canReadDisposal && (
          <ScmActionButton
            icon="heroicons:arrow-top-right-on-square"
            label="Open Disposal"
            variant="secondary"
            onClick={() => prefetchNavigate(`/disposal-details/${record.disposalId}`, { source: "action-button" })}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canEdit && (
          <ScmActionButton
            icon="heroicons:pencil-square"
            label="Edit"
            variant="secondary"
            onClick={() => navigate(`/wastage-update/${record.id}`)}
          />
        )}
        {record.canSubmit && canUpdate && (
          <ScmActionButton
            icon="heroicons:paper-airplane"
            label={runningAction ? "Processing..." : "Submit"}
            variant="primary"
            onClick={() => runAction(() => wastageService.submit(record.id), "Wastage submitted for approval.")}
            disabled={runningAction}
          />
        )}
        {record.canApprove && canApprove && (
          <ScmActionButton
            icon="heroicons:check-badge"
            label={runningAction ? "Processing..." : "Approve"}
            variant="primary"
            onClick={() => runAction(() => wastageService.approve(record.id), "Wastage approved.")}
            disabled={runningAction}
          />
        )}
        {canReturnToStock && (
          <ScmActionButton
            icon="heroicons:arrow-uturn-left"
            label={runningAction ? "Processing..." : "Return to Stock"}
            variant="info"
            onClick={() => setReturnOpen(true)}
            disabled={runningAction}
          />
        )}
        {record.canCreateDisposal && canCreateDisposal && (
          <ScmActionButton
            icon="heroicons:arrow-right-circle"
            label={runningAction ? "Processing..." : "Create Disposal"}
            variant="info"
            onClick={handleCreateDisposal}
            disabled={runningAction}
          />
        )}
        {record.canCancel && canUpdate && (
          <ScmActionButton
            icon="heroicons:no-symbol"
            label={runningAction ? "Processing..." : "Cancel"}
            variant="danger"
            onClick={() => runAction(() => wastageService.cancel(record.id), "Wastage cancelled.")}
            disabled={runningAction}
          />
        )}
      </ScmPageHeader>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Workflow State"
          value={formatLabel(record.status)}
          note={record.status === "pending_approval" ? "Approval will deduct stock and close the cancel lane." : record.status === "approved" ? "Approved loss is ready for disposal handoff." : record.status === "pending_disposal" ? "A disposal draft already exists for this loss." : "This record is currently read-only for downstream review."}
          tone={record.status === "approved" || record.status === "pending_disposal" ? "rose" : record.status === "pending_approval" ? "amber" : record.status === "disposed" ? "emerald" : "slate"}
        />
        <SummaryCard
          label="Source Trace"
          value={buildSourceLabel(record)}
          note={sourceEntry ? "Recheck-linked source is attached to this wastage." : "This wastage record was created without a quarantine reference."}
          tone="cyan"
        />
        <SummaryCard
          label="Total Qty"
          value={Number(record.totalQty || 0).toLocaleString("en-BD")}
          note={`${record.totalItems || items.length} lines recorded on this loss document.`}
          tone="slate"
        />
        <SummaryCard
          label="Loss Value"
          value={formatCurrency(record.totalValue)}
          note={`${formatLabel(record.wastageType)} loss booked on ${record.wastageDate || "date pending"}.`}
          tone="emerald"
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_340px]">
        <div className="space-y-6">
          <div className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-600 dark:text-emerald-300">Loss Review Deck</p>
                <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">{record.reason || "Loss reason not recorded"}</h2>
                <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{record.description || record.remarks || "No description was captured for this wastage record."}</p>
              </div>
              <div className="rounded-3xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                <p className="font-semibold">Current status</p>
                <div className="mt-2"><ScmStatusBadge status={record.status} /></div>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Reported by {record.reportedByName || "Unknown"}</p>
              </div>
            </div>
          </div>

          <ScmDetailSection
            title="Header trace"
            subtitle="Core ownership, classification, and approval metadata for this loss record."
            onSync={syncRecordSections}
            syncing={loading || recordSyncing}
            syncDisabled={loading || recordSyncing || runningAction}
            syncLabel="Sync wastage summary"
          >
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
              <ScmDetailItem label="Wastage No" value={record.code} />
              <ScmDetailItem
                label={(record.sectorNames?.length || 0) > 1 ? "Sectors" : "Sector"}
                value={(record.sectorNames?.length ? record.sectorNames : [record.sectorName]).filter(Boolean).join(", ") || "-"}
              />
              <ScmDetailItem label="Type" value={formatLabel(record.wastageType)} />
              <ScmDetailItem label="Wastage Date" value={record.wastageDate} />
              <ScmDetailItem label="Company" value={record.companyName || "-"} />
              <ScmDetailItem label="Source" value={buildSourceLabel(record)} />
              <ScmDetailItem label="Reported By" value={record.reportedByName || "-"} />
              <ScmDetailItem label="Approved By" value={record.approvedByName || "-"} />
              <ScmDetailItem label="Approved At" value={record.approvedAt || "-"} />
              <ScmDetailItem label="Total Qty" value={Number(record.totalQty || 0).toLocaleString("en-BD")} />
              <ScmDetailItem label="Total Value" value={<span className="font-semibold text-rose-600 dark:text-rose-300">{formatCurrency(record.totalValue)}</span>} />
              <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Source trace"
            subtitle="The loss source remains visible here so disposal and audit users do not have to backtrack through quarantine."
            onSync={syncRecordSections}
            syncing={loading || recordSyncing}
            syncDisabled={loading || recordSyncing || runningAction}
            syncLabel="Sync source trace"
          >
            {sourceEntry ? (
              <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                <ScmDetailItem label="Recheck Entry" value={sourceEntry.entryNo || record.quarantineCode || "-"} />
                <ScmDetailItem label="Source Sector" value={sourceEntry.sector?.name || sourceEntry.sectorName || record.sectorName || "-"} />
                <ScmDetailItem label="Source Reference" value={sourceEntry.sourceReference || record.sourceReference || "-"} />
                <ScmDetailItem label="Source Status" value={formatLabel(sourceEntry.status, "-")} />
                <ScmDetailItem label="Description" value={sourceEntry.description || "-"} className="sm:col-span-2" />
              </div>
            ) : (
              <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">No quarantine reference is attached to this wastage record. The loss was captured directly against the selected sector.</p>
            )}
          </ScmDetailSection>

          <ScmDetailSection
            title="Loss items"
            subtitle="Approved quantities here define the exact stock impact and disposal handoff payload."
            onSync={syncRecordSections}
            syncing={loading || recordSyncing}
            syncDisabled={loading || recordSyncing || runningAction}
            syncLabel="Sync wastage items"
          >
            {(() => {
              // Same-product lines are kept together and the Product cell is
              // merged (rowSpan), matching the Wastage register's expanded row.
              const groups = new Map();
              items.forEach((item, idx) => {
                const name = item.productName || "-";
                const key = item.productId != null ? `id-${item.productId}` : `name-${name}`;
                if (!groups.has(key)) groups.set(key, []);
                groups.get(key).push({ item, idx, name });
              });
              const rows = [];
              groups.forEach((entries) => {
                entries.forEach((entry, position) => {
                  rows.push({ ...entry, span: position === 0 ? entries.length : 0 });
                });
              });
              const thBase = "border border-slate-200 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:text-slate-300";
              const tdBase = "border border-slate-200 px-3 py-2 dark:border-slate-700";

              return (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
                  <table className="min-w-full border-collapse text-sm">
                    <thead className="bg-slate-100 dark:bg-slate-700/50">
                      <tr>
                        <th className={`${thBase} text-left`}>Product</th>
                        <th className={`${thBase} text-left`}>Quarantine Ref</th>
                        <th className={`${thBase} text-right`}>Qty</th>
                        <th className={`${thBase} text-left`}>Returned to stock</th>
                        <th className={`${thBase} text-left`}>UOM</th>
                        <th className={`${thBase} text-right`}>Unit Cost</th>
                        <th className={`${thBase} text-right`}>Line Value</th>
                        <th className={`${thBase} text-left`}>Batch</th>
                        <th className={`${thBase} text-left`}>Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-slate-800">
                      {rows.length === 0 ? (
                        <tr>
                          <td colSpan={9} className={`${tdBase} py-3 text-center text-slate-400`}>No items.</td>
                        </tr>
                      ) : (
                        rows.map(({ item, idx, name, span }) => {
                          const code = item.quarantineCode || (items.length === 1 ? record.quarantineCode : "") || "";
                          return (
                            <tr key={item.id || idx}>
                              {span > 0 ? (
                                <td rowSpan={span} className={`${tdBase} align-middle font-semibold text-slate-900 dark:text-white`}>
                                  {name}
                                </td>
                              ) : null}
                              <td className={tdBase}>
                                {code ? (
                                  <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300">{code}</span>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>
                              <td className={`${tdBase} text-right`}>{Number(item.quantity || 0).toLocaleString("en-BD")}</td>
                              <td className={tdBase}>
                                {(() => {
                                  const lineReturns = returnHistory.filter(
                                    (entry) => String(entry.wastageItemId) === String(item.id) && !entry.reducedLine
                                  );
                                  if (!lineReturns.length) return <span className="text-slate-400">-</span>;
                                  return (
                                    <div className="space-y-1">
                                      {lineReturns.map((entry, entryIndex) => (
                                        <p key={entry.id || entryIndex} className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                          {Number(entry.returnQty || 0).toLocaleString("en-BD")} → {entry.returnSector?.name || entry.returnSectorName || entry.returnSector?.salesPointName || `Sector #${entry.returnSectorId}`}
                                        </p>
                                      ))}
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className={tdBase}>{item.uom || "-"}</td>
                              <td className={`${tdBase} text-right`}>{formatCurrency(item.unitCost)}</td>
                              <td className={`${tdBase} text-right font-semibold`}>{formatCurrency(item.totalCost)}</td>
                              <td className={tdBase}>{item.batchNo || "-"}</td>
                              <td className={tdBase}>{item.remarks || "-"}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </ScmDetailSection>

          {returnHistory.length > 0 && (
            <ScmDetailSection
              title="Returned to stock"
              subtitle="Every quantity that went back to inventory: which item, how many, and which sector it returned to."
              onSync={syncRecordSections}
              syncing={loading || recordSyncing}
              syncDisabled={loading || recordSyncing || runningAction}
              syncLabel="Sync return history"
            >
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
                <table className="min-w-full border-collapse text-sm">
                  <thead className="bg-slate-100 dark:bg-slate-700/50">
                    <tr>
                      {["Date", "Product", "Batch", "Qty", "Returned to", "Stage", "By", "Remarks"].map((label) => (
                        <th
                          key={label}
                          className={`border border-slate-200 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:text-slate-300 ${label === "Qty" ? "text-right" : "text-left"}`}
                        >
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white dark:bg-slate-800">
                    {returnHistory.map((entry, entryIndex) => (
                      <tr key={entry.id || entryIndex}>
                        <td className="border border-slate-200 px-3 py-2 dark:border-slate-700">{String(entry.returnedAt || "").slice(0, 10) || "-"}</td>
                        <td className="border border-slate-200 px-3 py-2 font-semibold text-slate-900 dark:border-slate-700 dark:text-white">
                          {entry.wastageItem?.product?.productName || entry.productName || entry.product?.productName || `Product #${entry.productId}`}
                        </td>
                        <td className="border border-slate-200 px-3 py-2 dark:border-slate-700">{entry.batchNo || "-"}</td>
                        <td className="border border-slate-200 px-3 py-2 text-right font-semibold dark:border-slate-700">{Number(entry.returnQty || 0).toLocaleString("en-BD")}</td>
                        <td className="border border-slate-200 px-3 py-2 dark:border-slate-700">
                          <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
                            {entry.returnSector?.name || entry.returnSectorName || entry.returnSector?.salesPointName || `Sector #${entry.returnSectorId}`}
                          </span>
                          <span className="ml-2 text-xs text-slate-500">{formatLabel(entry.returnDestination, "")}</span>
                        </td>
                        <td className="border border-slate-200 px-3 py-2 dark:border-slate-700">{entry.reducedLine ? "Before approval" : "After approval"}</td>
                        <td className="border border-slate-200 px-3 py-2 dark:border-slate-700">{entry.returnedByUser?.name || "-"}</td>
                        <td className="border border-slate-200 px-3 py-2 dark:border-slate-700">{entry.remarks || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ScmDetailSection>
          )}
        </div>

        <div className="space-y-6 xl:sticky xl:top-4 self-start">
          <ScmDetailSection title="Disposal rail" subtitle="Approved loss can move downstream exactly once, and the resulting disposal draft stays linked here.">
            <div className="space-y-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
              {record.disposalId ? (
                <>
                  <p>Disposal draft {record.disposalCode || `#${record.disposalId}`} is already linked to this wastage record.</p>
                  {canReadDisposal && (
                    <ScmActionButton
                      icon="heroicons:arrow-top-right-on-square"
                      label="Open Linked Disposal"
                      variant="info"
                      onClick={() => prefetchNavigate(`/disposal-details/${record.disposalId}`, { source: "action-button" })}
                    />
                  )}
                </>
              ) : record.canCreateDisposal ? (
                <>
                  <p>This record is approved and ready for disposal draft creation.</p>
                  {canCreateDisposal ? (
                    <ScmActionButton
                      icon="heroicons:arrow-right-circle"
                      label="Create Disposal Draft"
                      variant="info"
                      onClick={handleCreateDisposal}
                      disabled={runningAction}
                    />
                  ) : (
                    <p className="text-xs text-rose-600 dark:text-rose-300">Disposal create permission is required to hand this wastage into the disposal module.</p>
                  )}
                </>
              ) : (
                <p>Disposal handoff will appear here after the wastage record is approved.</p>
              )}
            </div>
          </ScmDetailSection>

          <ScmDetailSection title="Workflow timeline" subtitle="Key events for approval and downstream disposal movement.">
            <ScmWorkflowTimeline items={timelineItems} />
          </ScmDetailSection>
        </div>
      </section>

      <StockReturnModal
        open={returnOpen}
        onClose={() => setReturnOpen(false)}
        title="Return wastage to stock"
        subtitle={
          returnPreApproval
            ? "These units are still in quarantine. Choose where they return; returned quantities are removed from this wastage."
            : "Choose whether the units should return to the wastage sector or company main inventory."
        }
        companyId={record?.companyId}
        sourceSectorId={record?.sectorId}
        sourceSectorName={record?.sectorName}
        lines={returnLines}
        running={runningAction}
        onSubmit={async (payload) => {
          await runAction(
            () => wastageService.returnToStock(record.id, payload),
            "Selected quantities returned to stock.",
          );
          setReturnOpen(false);
        }}
      />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="wastage_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}