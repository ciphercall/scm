import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import QcInspectionService from "@/services/QcInspectionService";
import QcBlockedBanner from "@/components/scm/qc/QcBlockedBanner";
import WarningAuditTrail from "@/components/scm/qc/WarningAuditTrail";
import WarningBadge from "@/components/scm/qc/WarningBadge";
import WarningResolutionModal from "@/components/scm/qc/WarningResolutionModal";
import useSidebar from "@/hooks/useSidebar";

const DEDUCTION_SOURCE_LABEL = {
  packaging: "Package",
  moisture: "Moisture",
  fungus: "Fungus",
};

const hasValue = (v) => v !== null && typeof v !== "undefined" && v !== "";
const fmtNum = (v) => (hasValue(v) && Number.isFinite(Number(v)) ? Number(v).toLocaleString() : "—");

// Labels a deduction: `source` first, then amount-matching against the
// parameter's own readings (legacy records), then percentage => Moisture.
function labelDeduction(entry, param) {
  if (entry?.source && DEDUCTION_SOURCE_LABEL[entry.source]) {
    return DEDUCTION_SOURCE_LABEL[entry.source];
  }
  const amount = entry?.deductionType === "percentage" ? entry?.deductionQtyPercentage : entry?.deductionQtyFlat;
  const amountNum = hasValue(amount) ? Number(amount) : null;
  const candidates = [
    { label: "Package", value: param?.packagesWeight },
    { label: "Fungus", value: param?.fungus },
    { label: "Moisture", value: param?.moisture },
  ];
  if (amountNum !== null && Number.isFinite(amountNum)) {
    const match = candidates.find(
      (cd) => hasValue(cd.value) && Number.isFinite(Number(cd.value)) && Math.abs(Number(cd.value) - amountNum) < 0.005
    );
    if (match) return match.label;
  }
  if (entry?.deductionType === "percentage") return "Moisture";
  return param?.parameterName || param?.name || "Deduction";
}

// Deduction entries from a list of parameter rows (each may carry `deductions`,
// or the older single deductionType/deductionQty* shape).
function getDeductionEntries(params = []) {
  const entries = [];
  (Array.isArray(params) ? params : []).forEach((param) => {
    const list = Array.isArray(param?.deductions)
      ? param.deductions
      : param?.deductionType
        ? [{
            deductionType: param.deductionType,
            deductionQtyFlat: param.deductionQtyFlat,
            deductionQtyPercentage: param.deductionQtyPercentage,
          }]
        : [];
    list.forEach((d) => {
      const hasFlat = hasValue(d?.deductionQtyFlat);
      const hasPct = hasValue(d?.deductionQtyPercentage);
      if (!hasFlat && !hasPct) return;
      entries.push({
        label: labelDeduction(d, param),
        type: d?.deductionType || (hasPct ? "percentage" : "flat"),
        flat: hasFlat ? Number(d.deductionQtyFlat) : null,
        pct: hasPct ? Number(d.deductionQtyPercentage) : null,
      });
    });
  });
  return entries;
}

const deductionText = (d) => (d.type === "percentage" ? `${d.pct}%` : `${d.flat} (flat)`);

function DeductionChips({ entries }) {
  if (!entries || entries.length === 0) return <span className="text-slate-400">—</span>;
  return (
    <div className="flex flex-col gap-1">
      {entries.map((d, i) => (
        <span
          key={i}
          className="inline-flex w-fit items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
        >
          {d.label}: {deductionText(d)}
        </span>
      ))}
    </div>
  );
}

export default function QcInspectionDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [error, setError] = useState("");
  const [selectedWarning, setSelectedWarning] = useState(null);
  const [pendingResult, setPendingResult] = useState("");
  const serviceRef = useRef(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.qcInspection.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.qcInspection.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.qcInspection.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.qcInspection.print], user?.permissions || []);

 const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  // Default the sidebar to collapsed when landing on Recheck, and restore
  // whatever it was before once the user navigates away from this page.
  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!serviceRef.current) {
    serviceRef.current = new QcInspectionService();
  }

  function getBlockingWarningsForResult(result, warnings = record?.warningAuditTrail || []) {
    return warnings.filter((entry) => {
      const status = entry?.resolutionStatus || "open";

      if (["accepted_with_note", "overridden", "auto_cleared"].includes(status)) {
        return false;
      }

      if (status === "rejected") {
        return result === "passed";
      }

      return ["open", "escalated"].includes(status);
    });
  }

  async function loadRecord() {
    if (!canRead) {
      setRecord(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      setRecord(await serviceRef.current.getOne(id));
    } catch (err) {
      setError(serviceRef.current.getErrorMessage(err, "Failed to load QC inspection"));
      setRecord(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRecord();
  }, [canRead, id]);

  const syncRecordSections = async () => {
    if (!canRead) {
      return;
    }

    setRecordSyncing(true);
    setError("");

    try {
      const nextRecord = await serviceRef.current.getOne(id);
      setRecord(nextRecord);
    } catch (err) {
      setError(serviceRef.current.getErrorMessage(err, "Failed to refresh QC inspection"));
    } finally {
      setRecordSyncing(false);
    }
  };

  async function runAction(action, successMessage) {
    setActionLoading(true);

    try {
      await action();
      toast.success(successMessage);
      await loadRecord();
    } catch (err) {
      toast.error(serviceRef.current.getErrorMessage(err, "QC action failed"));
    } finally {
      setActionLoading(false);
    }
  }

  async function handleWarningResolution(form) {
    if (!selectedWarning) {
      return;
    }

    const noteParts = [form.note?.trim() || ""];
    if (form.authority?.trim()) {
      noteParts.push(`Authority: ${form.authority.trim()}`);
    }
    if (form.attachment?.trim()) {
      noteParts.push(`Attachment: ${form.attachment.trim()}`);
    }
    const resolutionNote = noteParts.filter(Boolean).join(" | ");

    if (!resolutionNote) {
      toast.error("A warning resolution note is required.");
      return;
    }

    setActionLoading(true);

    try {
      if (pendingResult && form.resolutionType === "overridden") {
        await serviceRef.current.complete(record.id, pendingResult, {
          overrideWarnings: true,
          resolutionNote,
        });
        toast.success(`QC inspection marked ${pendingResult} with explicit override.`);
      } else if (pendingResult && form.resolutionType === "rejected") {
        if (pendingResult === "passed") {
          toast.error("Rejected QC warnings cannot be completed as passed.");
          return;
        }

        await serviceRef.current.rejectWarning(selectedWarning.id, { resolutionNote });
        await serviceRef.current.complete(record.id, pendingResult);
        toast.success(`QC warning rejected and inspection marked ${pendingResult}.`);
      } else if (form.resolutionType === "accepted_with_note") {
        await serviceRef.current.acceptWarning(selectedWarning.id, { resolutionNote });
        toast.success("QC warning accepted with note.");
      } else if (form.resolutionType === "escalated") {
        await serviceRef.current.escalateWarning(selectedWarning.id, { resolutionNote });
        toast.success("QC warning escalated.");
      } else if (form.resolutionType === "rejected") {
        await serviceRef.current.rejectWarning(selectedWarning.id, { resolutionNote });
        toast.success("QC warning rejected.");
      } else {
        await serviceRef.current.overrideWarning(selectedWarning.id, { resolutionNote });
        toast.success("QC warning overridden.");
      }

      setSelectedWarning(null);
      setPendingResult("");
      await loadRecord();
    } catch (err) {
      toast.error(serviceRef.current.getErrorMessage(err, "Failed to resolve QC warning"));
    } finally {
      setActionLoading(false);
    }
  }

  function startCompletion(result) {
    const blockingWarnings = getBlockingWarningsForResult(result);

    if (blockingWarnings.length > 0) {
      setPendingResult(result);
      setSelectedWarning(blockingWarnings[0]);
      toast.info("Resolve or override the active QC warnings before completion.");
      return;
    }

    runAction(() => serviceRef.current.complete(record.id, result), `QC inspection marked ${result}`);
  }

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="QC inspection access required"
        message="This account does not have QC-inspection read permission, so the live detail screen is hidden."
      />
    );
  }

  if (loading) return <div className="py-20 text-center text-slate-500">Loading QC inspection...</div>;
  if (!record) return <div className="py-20 text-center text-slate-500">Record not found.</div>;

  const attentionWarnings = (record.warningAuditTrail || []).filter((entry) => entry.needsAttention);
  const warningCount = attentionWarnings.length;
  const passRate = Number(record.passRate || 0);
  const inspectionResult = record.status === "completed" ? record.result : record.status;
  const sampleCoverage = Number(record.receivedQty || 0) > 0 ? Math.round((Number(record.sampleQty || 0) / Number(record.receivedQty || 0)) * 100) : 0;
  const progressPercent = Number(record.progressPercent || 0);
  const inspectedQty = Number(record.inspectedQty || (Number(record.passedQty || 0) + Number(record.failedQty || 0)));
  const showContinueCta = record.status === "in_progress" && progressPercent < 100 && canUpdate;
  const detailRows = record.details || [];
  const chunkLogs = record.chunkLogs || [];
  const challanQty = hasValue(record.challanQty)
    ? Number(record.challanQty)
    : chunkLogs.some((e) => hasValue(e.challanQty))
      ? chunkLogs.reduce((sum, e) => sum + Number(e.challanQty || 0), 0)
      : null;
  const deductionEntries = getDeductionEntries(detailRows);
  // The create page saves packaging data (pkg qty/weight + the packaging deduction)
  // on the moisture row. In the parameter table, show it on the "Packaging"
  // parameter row instead, when one exists, so each reading shows its own deduction.
  const rowName = (row) => String(row?.parameterName || row?.name || "");
  const isPackagingRow = (row) => /packag/i.test(rowName(row));
  const sameRow = (a, b) => (a?.id != null && b?.id != null ? a.id === b.id : a === b);
  const packagingRow = detailRows.find(isPackagingRow);
  const packageSourceRow = detailRows.find((r) => hasValue(r.packagesQty) || hasValue(r.packagesWeight));
  const rowDeductions = (row) => {
    const own = getDeductionEntries([row]);
    if (!packagingRow) return own;
    if (sameRow(row, packagingRow)) return getDeductionEntries(detailRows).filter((d) => d.label === "Package");
    return own.filter((d) => d.label !== "Package");
  };
  const rowPackages = (row) => {
    if (!packagingRow || !packageSourceRow) return row;
    return sameRow(row, packagingRow) ? packageSourceRow : {};
  };
  const totalFlatDeduction = deductionEntries.reduce((sum, d) => sum + (d.type === "percentage" ? 0 : Number(d.flat || 0)), 0);
  const dispositionLabel = record.failedItemsDisposition || (Number(record.failedQty || 0) > 0 ? "Pending failed-item disposition" : "No failed-item disposition required");
  const passToneClasses = passRate >= 90
    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
    : passRate >= 70
      ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
      : "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200";

  return (
    <div>
      <ScmPageHeader title={record.code} subtitle={`${record.productName || "QC Inspection"} • Inspected ${progressPercent}% • ${warningCount > 0 ? `${warningCount} warnings need attention` : `${passRate}% pass rate`}`} backLink="/qc-inspections">
        {showContinueCta && (
          <ScmActionButton icon="heroicons:play" label="Continue inspection" variant="primary" onClick={() => navigate(`/qc-inspection-update/${record.id}`)} />
        )}
        {record.status === "pending" && canUpdate && (
          <ScmActionButton icon="heroicons:play" label={actionLoading ? "Working..." : "Start"} variant="info" onClick={() => runAction(() => serviceRef.current.start(record.id), "QC inspection started")} disabled={actionLoading} />
        )}
        {record.status !== "completed" && record.status !== "cancelled" && canApprove && (
          <>
            <ScmActionButton icon="heroicons:check" label={actionLoading ? "Working..." : "Mark Passed"} variant="primary" onClick={() => startCompletion("passed")} disabled={actionLoading} />
            <ScmActionButton icon="heroicons:minus-circle" label={actionLoading ? "Working..." : "Mark Partial"} variant="warning" onClick={() => startCompletion("partial")} disabled={actionLoading} />
            <ScmActionButton icon="heroicons:x-mark" label={actionLoading ? "Working..." : "Mark Failed"} variant="danger" onClick={() => startCompletion("failed")} disabled={actionLoading} />
            <ScmActionButton icon="heroicons:shield-check" label={actionLoading ? "Working..." : "Waive"} variant="secondary" onClick={() => {
              const reason = window.prompt("Waive reason", "Approved operational waiver");
              if (!reason) {
                return;
              }
              runAction(() => serviceRef.current.waive(record.id, reason), "QC inspection waived");
            }} disabled={actionLoading} />
          </>
        )}
        {record.status !== "completed" && record.status !== "cancelled" && canUpdate && (
          <ScmActionButton icon="heroicons:pencil-square" label="Edit" variant="secondary" onClick={() => navigate(`/qc-inspection-update/${record.id}`)} />
        )}
        {record.status === "completed" && canUpdate && (
          <ScmActionButton icon="heroicons:document-magnifying-glass" label="View / Audit" variant="secondary" onClick={() => navigate(`/qc-inspection-update/${record.id}`)} />
        )}
        {canPrint && <ScmActionButton icon="heroicons:printer" label="Print" variant="secondary" />}
      </ScmPageHeader>

      {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">{error}</div>}

      <QcBlockedBanner count={warningCount} onResolve={() => setSelectedWarning(attentionWarnings[0] || null)} />

      <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70" title="Current QC workflow state and completion gate.">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Workflow state</p>
          <div className="mt-2"><ScmStatusBadge status={inspectionResult} /></div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Inspection lifecycle is driven from this state.</p>
        </div>
        <div className={`rounded-3xl border px-4 py-4 shadow-sm ${warningCount > 0 ? "border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10" : "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10"}`} title="Warnings that still need explicit review or resolution.">
          <p className={`text-[11px] font-semibold uppercase tracking-[0.24em] ${warningCount > 0 ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-300"}`}>Warning load</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{warningCount}</p>
          <p className={`mt-1 text-xs ${warningCount > 0 ? "text-amber-700/80 dark:text-amber-200/80" : "text-emerald-700/80 dark:text-emerald-200/80"}`}>{warningCount > 0 ? "Resolve or override before closing as passed." : "No active warning blocks remain."}</p>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70" title="Cumulative progress through the received lot.">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Inspected</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{progressPercent}%</p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className={`h-full rounded-full transition-all ${progressPercent >= 100 ? "bg-emerald-500" : progressPercent >= 60 ? "bg-sky-500" : "bg-amber-500"}`}
              style={{ width: `${Math.max(0, Math.min(progressPercent, 100))}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{inspectedQty} of {record.receivedQty} units inspected ({sampleCoverage}% sampled).</p>
        </div>
        <div className={`rounded-3xl border px-4 py-4 shadow-sm ${passToneClasses}`} title="Current pass-rate signal based on checked quantity.">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em]">Quality score</p>
          <p className="mt-2 text-2xl font-semibold">{passRate}%</p>
          <p className="mt-1 text-xs opacity-80">Passed {record.passedQty} • Failed {record.failedQty}</p>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70" title="Disposition tracking for failed or exception items.">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Disposition</p>
          <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{dispositionLabel}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {record.poRef ? `PO ${record.poRef}` : "PO —"}
            {record.grnRef ? ` • Legacy GRN ${record.grnRef}` : ""}
            {record.challanNo ? ` • Challan ${record.challanNo}` : ""}
            {" "}• Inspector {record.inspectorName}
          </p>
        </div>
      </section>

      <ScmDetailSection
        title="Inspection Summary"
        className="mb-6"
        onSync={syncRecordSections}
        syncing={recordSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh inspection summary"
      >
        <div className="mb-4 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60 md:grid-cols-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Inspection posture</p>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{record.status === "completed" ? "Inspection closed with recorded outcome" : "Inspection still active in the QC flow"}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Document chain</p>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              {record.poRef ? `PO ${record.poRef}` : "PO —"} • {record.productName}
            </p>
            {record.grnRef ? (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Legacy GRN reference {record.grnRef}</p>
            ) : null}
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Warning state</p>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{warningCount > 0 ? `${warningCount} attention items still open` : "All warning actions resolved or cleared"}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
          <ScmDetailItem label="QC Code" value={record.code} />
          <ScmDetailItem label="PO Reference" value={record.poRef || "—"} />
          {record.grnRef ? <ScmDetailItem label="Legacy GRN Reference" value={record.grnRef} /> : null}
          <ScmDetailItem label="Product" value={record.productName} />
          <ScmDetailItem label="Inspector" value={record.inspectorName} />
          <ScmDetailItem label="Date" value={record.date || "—"} />
          {record.vendorName ? <ScmDetailItem label="Vendor" value={record.vendorName} /> : null}
          {record.companyName ? <ScmDetailItem label="Company" value={record.companyName} /> : null}
          {record.sectorName ? <ScmDetailItem label="Sector" value={record.sectorName} /> : null}
          <ScmDetailItem label="Challan No" value={record.challanNo || "—"} />
          <ScmDetailItem label="Challan Qty" value={`${fmtNum(challanQty)}${record.uomName && challanQty !== null ? ` ${record.uomName}` : ""}`} />
          <ScmDetailItem label="Received Qty" value={fmtNum(record.receivedQty)} />
          <ScmDetailItem label="Sample Qty" value={fmtNum(record.sampleQty)} />
          <ScmDetailItem label="Passed Qty" value={fmtNum(record.passedQty)} />
          <ScmDetailItem label="Failed Qty" value={fmtNum(record.failedQty)} />
          <ScmDetailItem label="Pending Qty" value={fmtNum(record.pendingQty)} />
          <ScmDetailItem
            label="Deductions"
            value={deductionEntries.length === 0 ? "—" : <DeductionChips entries={deductionEntries} />}
          />
          {record.inspectedAt ? <ScmDetailItem label="Inspected At" value={record.inspectedAt} /> : null}
          {record.approverName ? <ScmDetailItem label="Approved By" value={record.approverName} /> : null}
          {record.approvedAt ? <ScmDetailItem label="Approved At" value={record.approvedAt} /> : null}
          <ScmDetailItem label="Lot No" value={record.lotNo || "—"} />
          <ScmDetailItem label="Batch No" value={record.batchNo || "—"} />
          <ScmDetailItem label="Expiry Date" value={record.expiryDate || "—"} />
          <ScmDetailItem label="Warranty Days" value={record.warrantyDays ?? "—"} />
          <ScmDetailItem label="Result" value={<ScmStatusBadge status={record.status === "completed" ? record.result : record.status} />} />
        </div>
      </ScmDetailSection>

      <ScmDetailSection
        title="Quality Score"
        className="mb-6"
        onSync={syncRecordSections}
        syncing={recordSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh quality score"
      >
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Pass-rate signal</p>
              <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">{passRate >= 90 ? "Healthy inspection performance" : passRate >= 70 ? "Mixed inspection performance" : "High failure pressure"}</p>
            </div>
            <span className="text-lg font-bold text-slate-700 dark:text-slate-200">{passRate}%</span>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <div className="h-4 flex-1 rounded-full bg-slate-200 dark:bg-slate-700">
              <div className={`h-4 rounded-full transition-all ${passRate >= 90 ? "bg-green-500" : passRate >= 70 ? "bg-amber-500" : "bg-red-500"}`} style={{ width: `${Math.max(0, Math.min(passRate, 100))}%` }} />
            </div>
            <span className="text-sm text-slate-500 dark:text-slate-400">{record.passedQty} passed / {record.sampleQty} sampled{challanQty !== null ? ` • Challan ${fmtNum(challanQty)}` : ""}</span>
          </div>
        </div>
      </ScmDetailSection>

      <ScmDetailSection
        title="Parameter review"
        className="mb-6"
        onSync={syncRecordSections}
        syncing={recordSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh parameter review"
      >
        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Parameters</p>
            <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">{(record.details || []).length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Warnings</p>
            <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">{warningCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Checked qty</p>
            <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">{record.sampleQty}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Result state</p>
            <div className="mt-2"><ScmStatusBadge status={inspectionResult} /></div>
          </div>
        </div>
        <ScmItemsTable
          columns={[
            { header: "Parameter", accessor: "name" },
            { header: "Target", accessor: "target" },
            { header: "Tolerance", accessor: "tolerance" },
            { header: "Actual", accessor: "actualValue" },
            {
              header: "Moisture / Fungus",
              render: (row) =>
                hasValue(row.moisture) || hasValue(row.fungus) ? (
                  <div className="text-xs">
                    <div>Moisture: {hasValue(row.moisture) ? `${row.moisture}%` : "—"}</div>
                    <div className="text-slate-500 dark:text-slate-400">Fungus: {hasValue(row.fungus) ? row.fungus : "—"}</div>
                  </div>
                ) : "—",
            },
            {
              header: "Packages",
              render: (row) => {
                const pkg = rowPackages(row);
                return hasValue(pkg.packagesQty) || hasValue(pkg.packagesWeight) ? (
                  <div className="text-xs">
                    <div>Pkg Qty: {fmtNum(pkg.packagesQty)}</div>
                    <div className="text-slate-500 dark:text-slate-400">Pkg Wt: {hasValue(pkg.packagesWeight) ? `${pkg.packagesWeight} Kg` : "—"}</div>
                  </div>
                ) : "—";
              },
            },
            {
              header: "Deductions",
              render: (row) => <DeductionChips entries={rowDeductions(row)} />,
            },
            {
              header: "State",
              render: (row) => row.warning ? <WarningBadge label="Warning" /> : <WarningBadge label="Pass" tone="accepted" />,
            },
          ]}
          data={record.details || []}
        />
      </ScmDetailSection>

      <ScmDetailSection
        title="Active Warning Actions"
        className="mb-6"
        onSync={syncRecordSections}
        syncing={recordSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh warning actions"
      >
        {!attentionWarnings.length ? (
          <div className="rounded-lg border border-dashed border-slate-300 px-4 py-5 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No active QC warnings remain on this inspection.
          </div>
        ) : (
          <div className="space-y-3">
            {attentionWarnings.map((warning) => (
              <div key={warning.id} className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 dark:border-amber-500/30 dark:bg-amber-500/10">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="mb-2 flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{warning.parameter}</span>
                      <WarningBadge label={warning.actionLabel || "Open"} tone={warning.tone || "info"} />
                    </div>
                    <div className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
                      <div>Actual: <span className="font-medium">{warning.actualValue || "—"}</span></div>
                      <div>Expected: <span className="font-medium">{warning.expectedRange || "Defined by QC standard"}</span></div>
                      <div>{warning.note}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => { setPendingResult(""); setSelectedWarning(warning); }} className="rounded-lg bg-amber-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-amber-700">
                      Resolve warning
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScmDetailSection>

      <ScmDetailSection
        title="Inspected Items"
        className="mb-6"
        onSync={syncRecordSections}
        syncing={recordSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh inspected items"
      >
        <div className="mb-4 rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
          This section reflects how the sampled quantity rolled into passed, failed, and dispositioned units after parameter review.
        </div>
        <ScmItemsTable
          headers={["Product", "Checked", "Passed", "Failed", "Disposition"]}
          rows={(record.items || []).map((item) => [
            item.productName,
            item.checkedQty || 0,
            item.passedQty || 0,
            item.failedQty || 0,
            item.defectType || "—",
          ])}
        />
      </ScmDetailSection>

      <ScmDetailSection
        title="Deductions"
        className="mb-6"
        onSync={syncRecordSections}
        syncing={recordSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh deductions"
      >
        {deductionEntries.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No deductions recorded for this inspection.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
              <thead className="bg-slate-100 dark:bg-slate-700/50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Reason</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Type</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
                {deductionEntries.map((d, i) => (
                  <tr key={i}>
                    <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200">{d.label}</td>
                    <td className="px-4 py-3 capitalize text-slate-600 dark:text-slate-300">{d.type}</td>
                    <td className="px-4 py-3 text-right text-amber-700 dark:text-amber-300">{d.type === "percentage" ? `${d.pct}%` : `${fmtNum(d.flat)} ${record.uomName || ""}`}</td>
                  </tr>
                ))}
                {totalFlatDeduction > 0 && (
                  <tr className="bg-slate-50 dark:bg-slate-900/40">
                    <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100" colSpan={2}>Total flat deduction</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-800 dark:text-slate-100">{fmtNum(totalFlatDeduction)} {record.uomName || ""}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </ScmDetailSection>

      {(record.remarks || record.resultSummary || record.failureReason) && (
        <ScmDetailSection
          title="Inspector Notes"
          className="mb-6"
          onSync={syncRecordSections}
          syncing={recordSyncing}
          syncDisabled={actionLoading}
          syncLabel="Refresh inspector notes"
        >
          <div className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
            {record.resultSummary && <p><span className="font-semibold text-slate-700 dark:text-slate-200">Summary:</span> {record.resultSummary}</p>}
            {record.failureReason && <p><span className="font-semibold text-slate-700 dark:text-slate-200">Failure Reason:</span> {record.failureReason}</p>}
            {record.remarks && <p><span className="font-semibold text-slate-700 dark:text-slate-200">Remarks:</span> {record.remarks}</p>}
          </div>
        </ScmDetailSection>
      )}

      <ScmDetailSection
        title="Chunk history"
        className="mb-6"
        onSync={syncRecordSections}
        syncing={recordSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh chunk history"
      >
        {(record.chunkLogs || []).length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No chunks recorded yet. Capture progress with a challan number to populate this audit log.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
              <thead className="bg-slate-100 dark:bg-slate-700/50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Challan</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Challan Qty</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Lot</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Batch</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Serial</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Expiry</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Passed Δ</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Failed Δ</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Cumulative P / F</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Deductions</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Recorded by</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">When</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
                {[...(record.chunkLogs || [])]
                  .sort((a, b) => String(b.recordedAt || "").localeCompare(String(a.recordedAt || "")))
                  .map((entry, index) => (
                    <tr key={entry.id || `${entry.recordedAt}-${index}`}>
                      <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200">{entry.challanNo || "—"}</td>
                      <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-200">{fmtNum(entry.challanQty)}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{entry.lotNo || "—"}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{entry.batchNo || "—"}</td>
                      <td className="px-4 py-3 max-w-[140px] truncate font-mono text-xs text-slate-600 dark:text-slate-300" title={entry.serialNo || ""}>
                        {entry.serialNo || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{entry.expiryDate || "—"}</td>
                      <td className="px-4 py-3 text-right text-emerald-600 dark:text-emerald-300">{Number(entry.passedQtyDelta || 0).toLocaleString()}</td>
                      <td className="px-4 py-3 text-right text-red-600 dark:text-red-300">{Number(entry.failedQtyDelta || 0).toLocaleString()}</td>
                      <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                        {Number(entry.passedQtyTotal || 0).toLocaleString()} / {Number(entry.failedQtyTotal || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <DeductionChips
                          entries={getDeductionEntries(
                            Array.isArray(entry.parameterResults) && entry.parameterResults.length > 0
                              ? entry.parameterResults
                              : chunkLogs.length === 1
                                ? detailRows
                                : []
                          )}
                        />
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{entry.recordedByName || "—"}</td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{entry.recordedAt || "—"}</td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{entry.remarks || "—"}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </ScmDetailSection>

      <ScmDetailSection
        title="Warning Audit Trail"
        className="mb-6"
        onSync={syncRecordSections}
        syncing={recordSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh warning audit trail"
      >
        <WarningAuditTrail entries={record.warningAuditTrail || []} />
      </ScmDetailSection>

      <WarningResolutionModal
        open={Boolean(selectedWarning)}
        warning={selectedWarning}
        onClose={() => {
          setSelectedWarning(null);
          setPendingResult("");
        }}
        onConfirm={handleWarningResolution}
      />
    </div>
  );
}