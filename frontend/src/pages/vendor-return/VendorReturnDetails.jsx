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
import VendorReturnService from "@/services/VendorReturnService";
import useSidebar from "@/hooks/useSidebar";

const vendorReturnService = new VendorReturnService();

export default function VendorReturnDetails() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [runningAction, setRunningAction] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [creditDialogOpen, setCreditDialogOpen] = useState(false);
  const [creditNoteId, setCreditNoteId] = useState("");
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.vendorReturn.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.vendorReturn.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.vendorReturn.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.vendorReturn.print], user?.permissions || []);
  const printView = useDocumentPrintView("vendor_return_summary_report", { canPrint });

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
        const nextRecord = await vendorReturnService.getOne(id);

        if (active) {
          setRecord(nextRecord);
        }
      } catch (loadError) {
        if (active) {
          setError(vendorReturnService.getErrorMessage(loadError, "Failed to load vendor return details."));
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
    const nextRecord = await vendorReturnService.getOne(id);
    setRecord(nextRecord);
  }

  async function runAction(action, successMessage) {
    setRunningAction(true);
    setError("");

    try {
      await action();
      await refreshRecord();
      toast.success(successMessage);
      return true;
    } catch (actionError) {
      const message = vendorReturnService.getErrorMessage(actionError, "Vendor return action failed.");
      setError(message);
      toast.error(message);
      return false;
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
      const message = vendorReturnService.getErrorMessage(loadError, "Failed to refresh vendor return details.");
      setError(message);
      toast.error(message);
    } finally {
      setRecordSyncing(false);
    }
  }

  function handleShip() {
    const shipmentMethod = window.prompt("Shipment method:", record?.shipmentMethod || "courier");

    if (shipmentMethod === null) {
      return;
    }

    const trackingNo = window.prompt("Tracking number:", record?.trackingNo || "") || "";

    runAction(() => vendorReturnService.ship(record.id, { shipmentMethod, trackingNo }), "Vendor return marked as shipped.");
  }

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Vendor return access required"
        message="This account does not have vendor-return read permission, so the RTV detail screen is hidden."
      />
    );
  }

  if (loading) return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading vendor return...</div>;
  if (error && !record) return <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>;
  if (!record) return <div className="py-20 text-center text-slate-500">Record not found.</div>;

  const syncDisabled = recordSyncing || runningAction;

  return (
    <div>
      <ScmPageHeader title={record.code} subtitle="Vendor Return Details" backLink="/vendor-returns">
        {canUpdate && record.canEdit && <ScmActionButton icon="heroicons:pencil-square" label="Edit" variant="secondary" onClick={() => navigate(`/vendor-return-update/${record.id}`)} />}
        {record.canSubmit && canUpdate && <ScmActionButton icon="heroicons:paper-airplane" label="Submit" variant="primary" onClick={() => runAction(() => vendorReturnService.submit(record.id), "Vendor return submitted for approval.")} disabled={runningAction} />}
        {record.canApprove && canApprove && <ScmActionButton icon="heroicons:check" label="Approve" variant="primary" onClick={() => runAction(() => vendorReturnService.approve(record.id), "Vendor return approved.")} disabled={runningAction} />}
        {record.canShip && canApprove && <ScmActionButton icon="heroicons:truck" label="Ship" variant="info" onClick={handleShip} disabled={runningAction} />}
        {record.canMarkReceived && canApprove && <ScmActionButton icon="heroicons:inbox-arrow-down" label="Received By Vendor" variant="info" onClick={() => runAction(() => vendorReturnService.markReceivedByVendor(record.id), "Vendor receipt confirmed.")} disabled={runningAction} />}
        {record.canReceiveReplacement && canApprove && (
          <ScmActionButton
            icon="heroicons:arrow-down-tray"
            label="Receive Replacement"
            variant="primary"
            onClick={() => runAction(
              () => vendorReturnService.receiveReplacement(record.id, {
                quantity: record.totalQty,
              }),
              "Replacement received into stock.",
            )}
            disabled={runningAction}
          />
        )}
        {record.canLinkCreditNote && canApprove && (
          <ScmActionButton icon="heroicons:document-text" label="Link credit note" variant="secondary" onClick={() => setCreditDialogOpen(true)} disabled={runningAction} />
        )}
        {record.canClose && canApprove && <ScmActionButton icon="heroicons:check-badge" label="Close" variant="primary" onClick={() => runAction(() => vendorReturnService.close(record.id), "Vendor return closed.")} disabled={runningAction} />}
        {record.canCancel && canApprove && <ScmActionButton icon="heroicons:no-symbol" label="Cancel" variant="danger" onClick={() => runAction(() => vendorReturnService.cancel(record.id), "Vendor return cancelled.")} disabled={runningAction} />}
        {canPrint && (
          <ScmActionButton
            icon="heroicons:printer"
            label="Preview Print"
            variant="secondary"
            onClick={() => printView.openSinglePreview(record)}
            disabled={runningAction}
          />
        )}
      </ScmPageHeader>

      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}

      <ScmDetailSection title="Return summary" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync return summary">
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
          <ScmDetailItem label="Return Code" value={record.code} />
          <ScmDetailItem label="Vendor" value={record.vendorName} />
          <ScmDetailItem label="Sector" value={record.sectorName || "-"} />
          <ScmDetailItem label="Date" value={record.returnDate} />
          <ScmDetailItem label="Reason" value={record.returnReason?.replace(/_/g, " ")} />
          <ScmDetailItem label="Expected Resolution" value={record.expectedResolution || "-"} />
          <ScmDetailItem
            label="Replacement Destination"
            value={
              record.replacementReceiveDestination
                ? record.replacementReceiveDestination === "main_inventory"
                  ? `Main inventory${record.replacementMainSectorName ? ` (${record.replacementMainSectorName})` : ""}`
                  : "Source sector"
                : "-"
            }
          />
          <ScmDetailItem label="Shipment Method" value={record.shipmentMethod || "-"} />
          <ScmDetailItem label="Tracking" value={record.trackingNo || "-"} />
          <ScmDetailItem label="Total Qty" value={record.totalQty} />
          <ScmDetailItem label="Total Value" value={`৳${Number(record.totalValue || 0).toLocaleString()}`} />
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Description" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync return notes"><p className="text-sm text-slate-600 dark:text-slate-400">{record.description || record.remarks || "No description provided."}</p></ScmDetailSection>
      <ScmDetailSection
  title="Returned Items"
  className="mb-6"
  onSync={syncRecordSections}
  syncing={recordSyncing}
  syncDisabled={syncDisabled}
  syncLabel="Sync returned items"
>
  <ScmItemsTable
    headers={["Product", "Qty", "Unit Price", "Total Value", "Batch", "Defect"]}
    rows={(record.items || []).map((item) => [
      item.productName,
      `${item.quantity} ${item.unit?.name || item.uom || ""}`,
      `৳${Number(item.unitPrice || 0).toLocaleString()}`,
      `৳${Number(item.totalValue || 0).toLocaleString()}`,
      item.batchNo || "-",
      item.defectDescription || "-",
    ])}
  />
</ScmDetailSection>

      {creditDialogOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="presentation" onClick={() => !runningAction && setCreditDialogOpen(false)}>
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-3 text-lg font-semibold text-slate-900 dark:text-white">Link credit note</h3>
            <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">Enter the credit note ID to associate with this return.</p>
            <input
              type="number"
              min="1"
              className="mb-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-950"
              placeholder="Credit note ID"
              value={creditNoteId}
              onChange={(e) => setCreditNoteId(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <button type="button" className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600" onClick={() => setCreditDialogOpen(false)} disabled={runningAction}>
                Close
              </button>
              <button
                type="button"
                className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                disabled={runningAction || !creditNoteId}
                onClick={async () => {
                  if (!creditNoteId) {
                    return;
                  }
                  const ok = await runAction(() => vendorReturnService.linkCreditNote(record.id, creditNoteId), "Credit note linked.");
                  if (ok) {
                    setCreditDialogOpen(false);
                    setCreditNoteId("");
                  }
                }}
              >
                Link
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="vendor_return_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
