import React, { useEffect, useMemo, useState,useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge, StockReturnDestinationPicker } from "@/components/scm";
import { RETURN_DESTINATION_MAIN, RETURN_DESTINATION_SOURCE, buildStockReturnPayload } from "@/utils/stockReturnDestinationUtils";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { InputField, LabelField } from "@/components/ui/FromField";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import WarrantyService from "@/services/WarrantyService";
import useSidebar from "@/hooks/useSidebar";

const warrantyService = new WarrantyService();

const RESOLUTION_OPTIONS = [
  { value: "repaired", label: "Repaired" },
  { value: "replaced", label: "Replaced" },
  { value: "refunded", label: "Refunded" },
  { value: "pending", label: "Pending" },
];

export default function WarrantyClaimDetails() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [runningAction, setRunningAction] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [ackForm, setAckForm] = useState({ vendorTicketNo: "", remarks: "" });
  const [completeForm, setCompleteForm] = useState({
    resolution: "repaired",
    approvedAmount: "0",
    resolutionDetails: "",
  });
  const [rejectRemarks, setRejectRemarks] = useState("");
  const [cancelRemarks, setCancelRemarks] = useState("");
  const [stockReleaseDestination, setStockReleaseDestination] = useState({
    returnDestination: RETURN_DESTINATION_SOURCE,
    mainSectorId: null,
  });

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

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.warrantyClaim.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.warrantyClaim.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.warrantyClaim.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.warrantyClaim.print], user?.permissions || []);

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
        const nextRecord = await warrantyService.getClaim(id);

        if (active) {
          setRecord(nextRecord);
        }
      } catch (loadError) {
        if (active) {
          setError(warrantyService.getErrorMessage(loadError, "Failed to load warranty claim details."));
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

  useEffect(() => {
    if (!record) {
      return;
    }
    setAckForm({
      vendorTicketNo: record.vendorTicketNo || "",
      remarks: record.vendorRemarks || "",
    });
    setCompleteForm({
      resolution: RESOLUTION_OPTIONS.some((o) => o.value === record.resolution) ? record.resolution : "repaired",
      approvedAmount: String(record.approvedAmount ?? 0),
      resolutionDetails: record.resolutionDetails || "",
    });
  }, [record]);

  const stockItemRows = useMemo(
    () =>
      (record?.items || []).map((item) => ({
        id: item.id,
        productName: item.product?.productName || item.productName || `Item ${item.id}`,
        qty: Number(item.qty || 0),
        sectorName: item.stock?.sector?.name || record?.sourceSectorName || "-",
        batchNo: item.batchNo || item.stock?.batchNo || "-",
        serialNo: item.serialNo || item.stock?.serialNo || "-",
      })),
    [record?.items, record?.sourceSectorName],
  );

  async function refreshRecord() {
    const nextRecord = await warrantyService.getClaim(id);
    setRecord(nextRecord);
  }

  async function runAction(action, successMessage) {
    setRunningAction(true);
    setError("");

    try {
      await action();
      await refreshRecord();
      toast.success(successMessage);
      setDialog(null);
    } catch (actionError) {
      const message = warrantyService.getErrorMessage(actionError, "Warranty claim action failed.");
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
      const message = warrantyService.getErrorMessage(loadError, "Failed to refresh warranty claim details.");
      setError(message);
      toast.error(message);
    } finally {
      setRecordSyncing(false);
    }
  }

  if (!canRead) {
    return <ScmAccessScopeNotice title="Warranty claim access required" message="This account does not have warranty-claim read permission, so the warranty-claim detail screen is hidden." />;
  }

  if (loading) return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading warranty claim...</div>;
  if (error && !record) return <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>;
  if (!record) return <div className="py-20 text-center text-slate-500">Record not found.</div>;

  const hasStockItems = (record?.items || []).length > 0;
  const canChooseReturnDestination =
    hasStockItems && ["submitted", "acknowledged", "in_process"].includes(record.status);

  function stockReleasePayload(extra = {}) {
    return buildStockReturnPayload({
      ...stockReleaseDestination,
      ...extra,
    });
  }

  function validateStockReleaseDestination() {
    if (
      hasStockItems &&
      stockReleaseDestination.returnDestination === RETURN_DESTINATION_MAIN &&
      !stockReleaseDestination.mainSectorId
    ) {
      toast.error("Select which main inventory sector should receive the returned stock.");
      return false;
    }

    return true;
  }

  const syncDisabled = recordSyncing || runningAction;

  function StockReleaseFields() {
    if (!hasStockItems) {
      return null;
    }

    return (
      <StockReturnDestinationPicker
        // companyId={record.companyId}
        sourceSectorId={record.sourceSectorId}
        sourceSectorName={record.sourceSectorName}
        value={stockReleaseDestination}
        onChange={setStockReleaseDestination}
        disabled={runningAction}
        className="mt-4"
      />
    );
  }

  function closeDialog() {
    if (!runningAction) {
      setDialog(null);
    }
  }

  return (
    <div>
      <ScmPageHeader title={record.code} subtitle="Warranty Claim Details" backLink="/warranty-claims">
        {canUpdate && record.canEdit && <ScmActionButton icon="heroicons:pencil-square" label="Edit" variant="secondary" onClick={() => navigate(`/warranty-claim-update/${record.id}`)} />}
        {record.canSubmit && canUpdate && <ScmActionButton icon="heroicons:paper-airplane" label="Submit" variant="primary" onClick={() => runAction(() => warrantyService.submitClaim(record.id), "Warranty claim submitted.")} disabled={runningAction} />}
        {record.canAcknowledge && canApprove && <ScmActionButton icon="heroicons:inbox-arrow-down" label="Acknowledge" variant="info" onClick={() => setDialog("acknowledge")} disabled={runningAction} />}
        {record.canStartProcessing && canApprove && <ScmActionButton icon="heroicons:arrow-path" label="Start processing" variant="secondary" onClick={() => runAction(() => warrantyService.startProcessingClaim(record.id), "Warranty claim marked in process.")} disabled={runningAction} />}
        {record.canComplete && canApprove && <ScmActionButton icon="heroicons:check-badge" label="Complete" variant="primary" onClick={() => setDialog("complete")} disabled={runningAction} />}
        {record.canReject && canApprove && <ScmActionButton icon="heroicons:no-symbol" label="Reject" variant="danger" onClick={() => setDialog("reject")} disabled={runningAction} />}
        {record.canCancel && canApprove && <ScmActionButton icon="heroicons:x-mark" label="Cancel claim" variant="danger" onClick={() => setDialog("cancel")} disabled={runningAction} />}
        {canPrint && <ScmActionButton icon="heroicons:printer" label="Print" variant="secondary" onClick={() => window.print()} />}
      </ScmPageHeader>
      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}
      <ScmDetailSection title="Claim summary" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync claim summary">
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
          <ScmDetailItem label="Claim Code" value={record.code} />
          <ScmDetailItem label="Product" value={record.productName} />
          <ScmDetailItem label="Vendor" value={record.vendorName} />
          <ScmDetailItem label="Filed Date" value={record.claimDate} />
          <ScmDetailItem label="Occurred Date" value={record.issueOccurredDate || "-"} />
          <ScmDetailItem label="Warranty Ref" value={record.warrantyCode || "-"} />
          <ScmDetailItem label="Claim Type" value={record.claimType} />
          <ScmDetailItem label="Issue Title" value={record.issueTitle} />
          <ScmDetailItem label="Claim Amount" value={`৳${Number(record.claimAmount || 0).toLocaleString()}`} />
          <ScmDetailItem label="Approved Amount" value={`৳${Number(record.approvedAmount || 0).toLocaleString()}`} />
          <ScmDetailItem label="Vendor Ticket" value={record.vendorTicketNo || "-"} />
          <ScmDetailItem label="Resolution" value={record.resolution || "-"} />
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
        </div>
      </ScmDetailSection>
      <ScmDetailSection title="Issue Description" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync issue description"><p className="text-sm text-slate-600 dark:text-slate-400">{record.issueDescription || "No issue description provided."}</p></ScmDetailSection>
      <ScmDetailSection title="Remarks" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync claim remarks"><p className="text-sm text-slate-600 dark:text-slate-400">{record.remarks || record.vendorRemarks || record.resolutionDetails || "No remarks provided."}</p></ScmDetailSection>

      {hasStockItems ? (
        <ScmDetailSection title="Claim stock lines" subtitle="Units held on this claim when submitted." className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync stock lines">
          <ScmItemsTable
            columns={[
              { header: "Product", accessor: "productName" },
              { header: "Qty", accessor: "qty", render: (row) => Number(row.qty || 0).toLocaleString() },
              { header: "Source sector", accessor: "sectorName" },
              { header: "Batch", accessor: "batchNo" },
              { header: "Serial", accessor: "serialNo" },
            ]}
            data={stockItemRows}
          />
        </ScmDetailSection>
      ) : null}

      {hasStockItems && record.status === "draft" ? (
        <ScmDetailSection title="Stock return destination" className="mb-6">
          <p className="text-sm text-amber-800 dark:text-amber-200">
            Submit the claim to put stock on warranty hold. You can choose the return destination here after submit.
          </p>
        </ScmDetailSection>
      ) : null}

      {canChooseReturnDestination ? (
        <ScmDetailSection
          title="Stock return destination"
          subtitle="Applies when you complete, reject, or cancel this claim."
          className="mb-6"
          onSync={syncRecordSections}
          syncing={recordSyncing}
          syncDisabled={syncDisabled}
          syncLabel="Sync return destination"
        >
          <StockReturnDestinationPicker
            companyId={record.companyId}
            sourceSectorId={record.sourceSectorId}
            sourceSectorName={record.sourceSectorName}
            value={stockReleaseDestination}
            onChange={setStockReleaseDestination}
            disabled={runningAction}
          />
        </ScmDetailSection>
      ) : null}

      {record.stockReturnHistory?.length > 0 ? (
        <ScmDetailSection title="Stock return history" subtitle="Posted return destinations when held stock was released." className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync return history">
          <ScmItemsTable
            columns={[
              { header: "Product", accessor: "productName" },
              { header: "Qty", accessor: "returnQty", render: (row) => Number(row.returnQty || 0).toLocaleString() },
              { header: "Destination sector", accessor: "returnSectorName" },
              { header: "Destination type", accessor: "returnDestination" },
              { header: "Returned at", accessor: "returnedAt" },
            ]}
            data={record.stockReturnHistory}
          />
        </ScmDetailSection>
      ) : null}

      {dialog ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="presentation" onClick={closeDialog}>
          <div
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            {dialog === "acknowledge" ? (
              <>
                <h3 className="mb-3 text-lg font-semibold text-slate-900 dark:text-white">Acknowledge claim</h3>
                <div className="space-y-3">
                  <div>
                    <LabelField label="Vendor ticket no." />
                    <InputField value={ackForm.vendorTicketNo} onChange={(e) => setAckForm((p) => ({ ...p, vendorTicketNo: e.target.value }))} placeholder="Optional" />
                  </div>
                  <div>
                    <LabelField label="Vendor remarks" />
                    <InputField value={ackForm.remarks} onChange={(e) => setAckForm((p) => ({ ...p, remarks: e.target.value }))} placeholder="Optional" />
                  </div>
                </div>
                <div className="mt-5 flex justify-end gap-2">
                  <button type="button" className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600" onClick={closeDialog} disabled={runningAction}>
                    Close
                  </button>
                  <button
                    type="button"
                    className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    disabled={runningAction}
                    onClick={() => runAction(() => warrantyService.acknowledgeClaim(record.id, { vendorTicketNo: ackForm.vendorTicketNo, remarks: ackForm.remarks }), "Warranty claim acknowledged.")}
                  >
                    Confirm
                  </button>
                </div>
              </>
            ) : null}

            {dialog === "complete" ? (
              <>
                <h3 className="mb-3 text-lg font-semibold text-slate-900 dark:text-white">Complete claim</h3>
                <div className="space-y-3">
                  <div>
                    <LabelField label="Resolution" />
                    <select
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-950"
                      value={completeForm.resolution}
                      onChange={(e) => setCompleteForm((p) => ({ ...p, resolution: e.target.value }))}
                    >
                      {RESOLUTION_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <LabelField label="Approved amount" />
                    <InputField type="number" min="0" step="0.01" value={completeForm.approvedAmount} onChange={(e) => setCompleteForm((p) => ({ ...p, approvedAmount: e.target.value }))} />
                  </div>
                  <div>
                    <LabelField label="Resolution details" />
                    <textarea
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-950"
                      rows={3}
                      value={completeForm.resolutionDetails}
                      onChange={(e) => setCompleteForm((p) => ({ ...p, resolutionDetails: e.target.value }))}
                      placeholder="Optional"
                    />
                  </div>
                  <StockReleaseFields />
                </div>
                <div className="mt-5 flex justify-end gap-2">
                  <button type="button" className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600" onClick={closeDialog} disabled={runningAction}>
                    Close
                  </button>
                  <button
                    type="button"
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    disabled={runningAction}
                    onClick={() => {
                      if (!validateStockReleaseDestination()) {
                        return;
                      }

                      runAction(
                        () =>
                          warrantyService.completeClaim(record.id, {
                            resolution: completeForm.resolution,
                            approvedAmount: Number(completeForm.approvedAmount || 0),
                            resolutionDetails: completeForm.resolutionDetails,
                            ...stockReleasePayload(),
                          }),
                        "Warranty claim completed.",
                      );
                    }}
                  >
                    Confirm
                  </button>
                </div>
              </>
            ) : null}

            {dialog === "reject" ? (
              <>
                <h3 className="mb-3 text-lg font-semibold text-slate-900 dark:text-white">Reject claim</h3>
                <div>
                  <LabelField label="Reason (required)" />
                  <textarea
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-950"
                    rows={4}
                    value={rejectRemarks}
                    onChange={(e) => setRejectRemarks(e.target.value)}
                    placeholder="Explain why this claim is rejected"
                  />
                </div>
                <StockReleaseFields />
                <div className="mt-5 flex justify-end gap-2">
                  <button type="button" className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600" onClick={closeDialog} disabled={runningAction}>
                    Close
                  </button>
                  <button
                    type="button"
                    className="rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    disabled={runningAction || !String(rejectRemarks).trim()}
                    onClick={() => {
                      if (!validateStockReleaseDestination()) {
                        return;
                      }

                      runAction(
                        () =>
                          warrantyService.rejectClaim(record.id, {
                            remarks: rejectRemarks.trim(),
                            ...stockReleasePayload(),
                          }),
                        "Warranty claim rejected.",
                      );
                    }}
                  >
                    Confirm reject
                  </button>
                </div>
              </>
            ) : null}

            {dialog === "cancel" ? (
              <>
                <h3 className="mb-3 text-lg font-semibold text-slate-900 dark:text-white">Cancel claim</h3>
                <div>
                  <LabelField label="Cancellation reason (required)" />
                  <textarea
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-950"
                    rows={4}
                    value={cancelRemarks}
                    onChange={(e) => setCancelRemarks(e.target.value)}
                    placeholder="Why is this claim being cancelled?"
                  />
                </div>
                <StockReleaseFields />
                <div className="mt-5 flex justify-end gap-2">
                  <button type="button" className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600" onClick={closeDialog} disabled={runningAction}>
                    Close
                  </button>
                  <button
                    type="button"
                    className="rounded-lg bg-slate-700 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    disabled={runningAction || !String(cancelRemarks).trim()}
                    onClick={() => {
                      if (!validateStockReleaseDestination()) {
                        return;
                      }

                      runAction(
                        () =>
                          warrantyService.cancelClaim(record.id, {
                            remarks: cancelRemarks.trim(),
                            ...stockReleasePayload(),
                          }),
                        "Warranty claim cancelled.",
                      );
                    }}
                  >
                    Confirm cancel
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
