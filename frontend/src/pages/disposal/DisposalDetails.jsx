import React, { useEffect, useMemo, useState,useRef } from "react";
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
import DisposalService from "@/services/DisposalService";
import useSidebar from "@/hooks/useSidebar";

const disposalService = new DisposalService();

export default function DisposalDetails() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [runningAction, setRunningAction] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.disposal.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.disposal.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.disposal.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.disposal.print], user?.permissions || []);
  const printView = useDocumentPrintView("disposal_summary_report", { canPrint });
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

  
  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadRecord() {
      setLoading(true);
      setError("");

      try {
        const nextRecord = await disposalService.getOne(id);

        if (active) {
          setRecord(nextRecord);
        }
      } catch (loadError) {
        if (active) {
          setError(disposalService.getErrorMessage(loadError, "Failed to load disposal details."));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadRecord();

    return () => {
      active = false;
    };
  }, [canRead, id]);

  async function refreshRecord() {
    const nextRecord = await disposalService.getOne(id);
    setRecord(nextRecord);
  }

  async function runAction(action, successMessage) {
    setRunningAction(true);
    setError("");

    try {
      await action();
      await refreshRecord();
      toast.success(successMessage);
    } catch (actionError) {
      const message = disposalService.getErrorMessage(actionError, "Disposal action failed.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }

  async function syncRecordSections() {
    setRecordSyncing(true);
    setError("");

    try {
      await refreshRecord();
    } catch (loadError) {
      const message = disposalService.getErrorMessage(loadError, "Failed to refresh disposal details.");
      setError(message);
      toast.error(message);
    } finally {
      setRecordSyncing(false);
    }
  }

  function handleComplete() {
    const recoveryValue = window.prompt("Recovery value for this disposal:", String(record?.recoveryValue || 0));

    if (recoveryValue === null) {
      return;
    }

    const disposedTo = window.prompt("Disposed to / buyer:", record?.disposedTo || "") || "";

    runAction(() => disposalService.complete(record.id, {
      recoveryValue: Number(recoveryValue || 0),
      disposedTo,
      remarks: record?.remarks || null,
    }), "Disposal completed.");
  }

  if (!canRead) {
    return <ScmAccessScopeNotice title="Disposal access required" message="This account does not have disposal read permission, so the disposal detail screen is hidden." />;
  }

  if (loading) return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading disposal...</div>;
  if (error && !record) return <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>;
  if (!record) return <div className="py-20 text-center text-slate-500">Record not found.</div>;

  const syncDisabled = recordSyncing || runningAction;

const approverName = record.approvedByName || record.approved_by?.name || record.approvedByUser?.name || "-";
const completerName = record.completedByName || record.completed_by?.name || record.completedByUser?.name || "-";

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : "");
const approvedAt = formatDateTime(record.approvedAt);
const completedAt = formatDateTime(record.completedAt);

  return (
    <div>
      <ScmPageHeader title={record.code} subtitle="Disposal Details" backLink="/disposal">
        {canUpdate && record.canEdit && <ScmActionButton icon="heroicons:pencil-square" label="Edit" variant="secondary" onClick={() => navigate(`/disposal-update/${record.id}`)} />}
        {record.canSubmit && canUpdate && <ScmActionButton icon="heroicons:paper-airplane" label="Submit" variant="primary" onClick={() => runAction(() => disposalService.submit(record.id), "Disposal submitted for approval.")} disabled={runningAction} />}
        {record.canApprove && canApprove && <ScmActionButton icon="heroicons:check" label="Approve" variant="primary" onClick={() => runAction(() => disposalService.approve(record.id), "Disposal approved.")} disabled={runningAction} />}
        {record.canComplete && canUpdate && <ScmActionButton icon="heroicons:check-badge" label="Complete" variant="info" onClick={handleComplete} disabled={runningAction} />}
        {record.canCancel && canUpdate && <ScmActionButton icon="heroicons:no-symbol" label="Cancel" variant="danger" onClick={() => runAction(() => disposalService.cancel(record.id), "Disposal cancelled.")} disabled={runningAction} />}
        {canPrint && (
          <ScmActionButton
            icon="heroicons:printer"
            label="Preview Print"
            variant="secondary"
            onClick={() => printView.openSinglePreview(record)}
            disabled={runningAction || recordSyncing}
          />
        )}
      </ScmPageHeader>

      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}

      <ScmDetailSection title="Disposal summary" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync disposal summary">
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
          <ScmDetailItem label="Code" value={record.code} />
          <ScmDetailItem label="Sector" value={record.sectorName} />
          <ScmDetailItem label="Method" value={record.disposalMethod?.replace(/_/g, " ")} />
          <ScmDetailItem label="Date" value={record.disposalDate} />
          <ScmDetailItem label="Disposed To" value={record.disposedTo || "-"} />
          <ScmDetailItem label="Contact" value={record.disposedToContact || "-"} />
          <ScmDetailItem label="Invoice" value={record.invoiceNo || "-"} />
          <ScmDetailItem label="Original Value" value={<span className="font-semibold text-red-600">৳{Number(record.originalValue || 0).toLocaleString()}</span>} />
          <ScmDetailItem label="Recovery Value" value={`৳${Number(record.recoveryValue || 0).toLocaleString()}`} />
          <ScmDetailItem label="Loss Value" value={`৳${Number(record.lossValue || 0).toLocaleString()}`} />
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
          <ScmDetailItem label="Approved By" value={approverName !== "-" && approvedAt ? `${approverName} (${approvedAt})` : approverName} />
          <ScmDetailItem label="Completed By" value={completerName !== "-" && completedAt ? `${completerName} (${completedAt})` : completerName} />
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Description" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync disposal notes"><p className="text-sm text-slate-600 dark:text-slate-400">{record.description || record.remarks || "No description provided."}</p></ScmDetailSection>
      <ScmDetailSection title="Disposal Items" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync disposal items"><ScmItemsTable headers={["Product", "Qty", "UOM", "Book Value", "Recovery", "Batch"]} rows={(record.items || []).map((item) => [item.productName, item.quantity, item.uom || "-", `৳${Number(item.bookValue || 0).toLocaleString()}`, `৳${Number(item.recoveryValue || 0).toLocaleString()}`, item.batchNo || "-"])} /></ScmDetailSection>

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="disposal_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
