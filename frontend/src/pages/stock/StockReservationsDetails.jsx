import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import StockReservationService from "@/services/StockReservationService";

const reservationService = new StockReservationService();

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate: "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald: "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber: "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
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

function formatWindowLabel(daysAway) {
  if (daysAway === null || daysAway === undefined) {
    return "No date window";
  }

  if (daysAway < 0) {
    return `${Math.abs(daysAway)} day overdue`;
  }

  if (daysAway === 0) {
    return "Due today";
  }

  return `${daysAway.toLocaleString()} day${daysAway === 1 ? "" : "s"}`;
}

function buildReservationIdentifier(record = {}) {
  return record?.documentNo || `STR-${record?.id || "RES"}`;
}

export default function StockReservationsDetails() {
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [runningAction, setRunningAction] = useState(false);
  const [error, setError] = useState("");
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.stockManagement.read], user?.permissions || []);
  const canAdjust = authorizationService.canRender([permissions.stockManagement.adjust], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.stockManagement.print], user?.permissions || []);
  const printView = useDocumentPrintView("stock_reservations_summary_report", { canPrint });

  async function loadRecord({ showLoading = true } = {}) {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const nextRecord = await reservationService.getOne(id);
      setRecord(nextRecord);
    } catch (loadError) {
      setError(reservationService.getErrorMessage(loadError, "Failed to load the stock reservation."));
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
      const message = reservationService.getErrorMessage(actionError, "Reservation action failed.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }

  function handleRelease() {
    if (!record?.canRelease) {
      toast.info("This reservation is no longer releasable.");
      return;
    }

    if (!window.confirm(`Release reservation ${buildReservationIdentifier(record)}?`)) {
      return;
    }

    runAction(
  () =>
    reservationService.release(record.id, {
      additionalOverheadCost: overheadCost,
    }),
  "Reservation released."
);
  }

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Stock reservation access required"
        message="You do not have permission to view stock reservation details."
      />
    );
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-500">
        Loading reservation details...
      </div>
    );
  }

  if (error && !record) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  if (!record) {
    return <div className="py-20 text-center text-slate-500">Reservation not found.</div>;
  }

  const issuedPercent = record.reservedQty > 0
    ? Math.round((Number(record.issuedQty || 0) / Number(record.reservedQty || 0)) * 100)
    : 0;
  const remainingPercent = record.reservedQty > 0
    ? Math.round((Number(record.remainingQty || 0) / Number(record.reservedQty || 0)) * 100)
    : 0;
  const timelineRows = [
    [
      "Reservation created",
      record.reservationDate || "-",
      record.createdByName ? `By ${record.createdByName}` : "Created in SCM",
    ],
    [
      "Required by",
      record.requiredDate || "-",
      formatWindowLabel(record.requiredDaysAway),
    ],
    [
      "Expires on",
      record.expiryDate || "-",
      formatWindowLabel(record.expiryDaysAway),
    ],
    [
      "Last updated",
      record.updatedAt || "-",
      record.displayStatus || record.status || "-",
    ],
  ];

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader
        title={buildReservationIdentifier(record)}
        subtitle="Stock reservation details"
        backLink="/stock-reservations"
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
        {record.canRelease && canAdjust && (
          <ScmActionButton
            icon="heroicons:arrow-uturn-left"
            label={runningAction ? "Processing..." : "Release"}
            variant="secondary"
            onClick={handleRelease}
            disabled={runningAction}
          />
        )}
      </ScmPageHeader>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <section className="rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="inline-flex rounded-full bg-cyan-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300">
              Reservation command
            </div>
            <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              {record.productName}
            </h2>
            <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
              {record.sectorName} • {record.documentTypeLabel} • {record.sku || "No SKU"}
            </p>
          </div>

          <div className="flex flex-col items-start gap-2 lg:items-end">
            <ScmStatusBadge status={record.displayStatus || record.status} />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {record.canRelease ? "Release is available while remaining stock is still held." : "This reservation is no longer in a releasable state."}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <SummaryCard
            label="Reserved Qty"
            value={formatQty(record.reservedQty)}
            note="Total stock originally protected by this reservation."
            tone="cyan"
          />

          <SummaryCard
            label="Issued Qty"
            value={formatQty(record.issuedQty)}
            note="Quantity already consumed from the reserved stock."
            tone="emerald"
          />

          <SummaryCard
            label="Remaining Qty"
            value={formatQty(record.remainingQty)}
            note="Quantity still on hold and eligible for release review."
            tone="amber"
          />

          <SummaryCard
            label="Overhead Cost"
            value={Number(record.additionalOverheadCost || 0).toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
            note="Additional overhead recorded when released."
            tone="slate"
          />

          <SummaryCard
            label="Required Window"
            value={record.requiredDate || "No date"}
            note={formatWindowLabel(record.requiredDaysAway)}
            tone={record.isOverdue ? "rose" : "slate"}
          />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_320px]">
          <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-700/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Reservation progress</p>
            <div className="mt-3 space-y-3">
              <ProgressRail label="Issued coverage" value={issuedPercent} tone="emerald" />
              <ProgressRail label="Remaining hold" value={remainingPercent} tone="amber" />
            </div>
            <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
              {record.remarks || "No reservation remarks were recorded for this hold."}
            </p>
          </div>

          <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-700/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Quick trace</p>
            <div className="mt-3 space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Created by</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">{record.createdByName || "Unknown user"}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Created at</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">{record.createdAt || "-"}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Expiry watch</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">{formatWindowLabel(record.expiryDaysAway)}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_340px]">
        <div className="space-y-4">
          <ScmDetailSection
            title="Reservation profile"
            onSync={syncRecordSections}
            syncing={loading || recordSyncing}
            syncDisabled={loading || recordSyncing || runningAction}
          >
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              <ScmDetailItem label="Document" value={buildReservationIdentifier(record)} />
              <ScmDetailItem label="Type" value={record.documentTypeLabel} />
              <ScmDetailItem label="Product" value={record.productName} />
              <ScmDetailItem label="SKU" value={record.sku || "-"} />
              <ScmDetailItem label="Sector" value={record.sectorName} />
              <ScmDetailItem label="Reserved Qty" value={formatQty(record.reservedQty)} />
              <ScmDetailItem label="Issued Qty" value={formatQty(record.issuedQty)} />
              <ScmDetailItem label="Remaining Qty" value={formatQty(record.remainingQty)} />
              <ScmDetailItem label="Additional Overhead Cost" value={Number(record.additionalOverheadCost || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2,})}
              />
              <ScmDetailItem label="Required Date" value={record.requiredDate || "-"} />
              <ScmDetailItem label="Expiry Date" value={record.expiryDate || "-"} />
              <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.displayStatus || record.status} />} />
              <ScmDetailItem label="Remarks" value={record.remarks || "-"} />
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Reservation timeline"
            onSync={syncRecordSections}
            syncing={loading || recordSyncing}
            syncDisabled={loading || recordSyncing || runningAction}
          >
            <ScmItemsTable
              headers={["Checkpoint", "Date", "Signal"]}
              rows={timelineRows}
            />
          </ScmDetailSection>
        </div>

        <section className="min-w-0 rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
          <div>
            <div className="mb-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Reservation context
            </div>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">Operational side rail</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">The live reservation trace, batch markers, and the supported action surface for this route.</p>
          </div>

          <div className="mt-4 space-y-3">
            <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Batch markers</p>
              <div className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                <div className="flex items-center justify-between gap-3">
                  <span>Batch</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{record.batchNo || "-"}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>Lot</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{record.lotNo || "-"}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>Unit</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{record.uom || "-"}</span>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Supported workflow</p>
              <p className="mt-2 text-sm leading-6 text-cyan-900/80 dark:text-cyan-100/80">
                This route supports live preview plus release for active reservation holds. Issue, cancel, and expiry extension actions are not exposed by the current backend API surface.
              </p>
            </div>

            <div className="rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Issued snapshot</p>
              <p className="mt-2 text-sm leading-6 text-amber-900/80 dark:text-amber-100/80">
                {formatQty(record.issuedQty)} issued against {formatQty(record.reservedQty)} reserved. {formatQty(record.remainingQty)} remains on hold.
              </p>
            </div>
          </div>
        </section>
      </div>

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="stock_reservations_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
