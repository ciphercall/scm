import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { useReactToPrint } from "react-to-print";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  ScmStatusBadge,
} from "@/components/scm";
import {
  ScmDetailItem,
  ScmDetailSection,
  ScmItemsTable,
} from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import ScmStatCard from "@/components/scm/ScmStatCard";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import GrnService from "@/services/GrnService";
import GrnPrintableDocument from "./GrnPrintableDocument";
import { toast } from "react-toastify";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import { useStockAlertConfigGate } from "@/components/scm/StockAlertConfigPromptModal";
import { toDateOnly } from "@/utils/dateOnly";

function GrnStatusBadge({ status, ...rest }) {
  const legacy = /^putaway/.test(String(status || ""));
  return (
    <ScmStatusBadge
      status={status}
      label={legacy ? "Legacy Receipt" : undefined}
      {...rest}
    />
  );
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
  };

  return (
    <div
      className={`rounded-3xl border px-4 py-4 shadow-sm ${toneClasses[tone] || toneClasses.slate}`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
        {value}
      </div>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
    </div>
  );
}

function mapAdjustmentItems(items = []) {
  return (items || [])
    .filter((item) => item?.id)
    .map((item) => {
      const receivedQty = Number(item.receivedQty || 0);
      const rejectedQty = Math.max(0, Number(item.rejectedQty || 0));
      const acceptedQty =
        Number(item.acceptedQty || 0) > 0
          ? Number(item.acceptedQty || 0)
          : Math.max(0, receivedQty - rejectedQty);

      return {
        grnItemId: item.id,
        acceptedQty,
        rejectedQty,
        rejectionReason: item.rejectionReason || null,
        remarks: item.remarks || null,
      };
    });
}

export default function GrnDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const printContentRef = useRef(null);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [printLoading, setPrintLoading] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [activePrintRecord, setActivePrintRecord] = useState(null);
  const [error, setError] = useState("");
  const [selectedForStatus, setSelectedForStatus] = useState(null);
  const { promptMissingConfigs, modal: stockAlertConfigModal } =
    useStockAlertConfigGate();

  const GRN_ACTION_MAP = { adjust: "adjustFromQc", cancel: "cancel" };
  const GRN_STATUS_OPTIONS = [
    { label: "Adjust from QC & Post Stock", value: "adjust" },
    { label: "Cancel GRN", value: "cancel" },
  ];
  const GRN_TRANSITION_RULES = {
    draft: ["cancel"],
    pending_qc: ["adjust", "cancel"],
    qc_in_progress: ["adjust", "cancel"],
    qc_completed: ["adjust"],
    completed: [],
    cancelled: [],
  };
  const GRN_WORKFLOW_STEPS = [
    { key: "draft", label: "Draft" },
    { key: "pending_qc", label: "Pending QC" },
    { key: "qc_in_progress", label: "QC In Progress" },
    { key: "qc_completed", label: "QC Completed" },
    { key: "completed", label: "Completed" },
    { key: "cancelled", label: "Cancelled" },
  ];

  if (!serviceRef.current) {
    serviceRef.current = new GrnService();
  }

  const grnService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.grn.read],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.grn.update],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.grn.print],
    user?.permissions || [],
  );
  const canCreateInvoice = authorizationService.canRender(
    [permissions.supplierInvoice.create],
    user?.permissions || [],
  );
  const handleDocumentPrint = useReactToPrint({
    contentRef: printContentRef,
    documentTitle: activePrintRecord
      ? `${activePrintRecord.documentNumber || "GRN"}-${activePrintRecord.verificationCode || "print"}`
      : "GRN-print",
    onAfterPrint: () => setActivePrintRecord(null),
  });

  async function loadRecord() {
    if (!canRead) {
      setRecord(null);
      setError("");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      setRecord(await grnService.getOne(id));
    } catch (err) {
      setError(grnService.getErrorMessage(err, "Failed to load GRN"));
      setRecord(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRecord();
  }, [canRead, id]);

  useEffect(() => {
    if (!activePrintRecord) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      handleDocumentPrint();
    }, 80);

    return () => window.clearTimeout(timeoutId);
  }, [activePrintRecord, handleDocumentPrint]);

  const syncRecordSections = async () => {
    if (!canRead) {
      return;
    }

    setRecordSyncing(true);
    setError("");

    try {
      const nextRecord = await grnService.getOne(id);
      setRecord(nextRecord);
    } catch (err) {
      setError(grnService.getErrorMessage(err, "Failed to refresh GRN"));
    } finally {
      setRecordSyncing(false);
    }
  };

  const runAction = async (action, successMessage) => {
    if (!record) {
      return;
    }

    setActionLoading(true);

    try {
      await action();
      toast.success(successMessage);
      await loadRecord();
    } catch (err) {
      toast.error(grnService.getErrorMessage(err, "Action failed"));
    } finally {
      setActionLoading(false);
    }
  };

  const handlePrint = async () => {
    if (!record) {
      return;
    }

    setPrintLoading(true);

    try {
      const printRecord = await grnService.createPrintRecord(record.id);
      setActivePrintRecord(printRecord);
      toast.success(
        `Verification code ${printRecord.verificationCode} created for this GRN.`,
      );
    } catch (err) {
      toast.error(
        grnService.getErrorMessage(err, "Failed to prepare GRN print"),
      );
    } finally {
      setPrintLoading(false);
    }
  };

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="GRN access required"
        message="This account does not have GRN read permission, so the live GRN detail screen is hidden."
      />
    );
  }

  if (loading)
    return (
      <div className="py-20 text-center text-slate-500">Loading GRN...</div>
    );
  if (!record)
    return (
      <div className="py-20 text-center text-slate-500">Record not found.</div>
    );

  const lineCount = record.items?.length || 0;
  const totalReceivedQty = Number(
    record.totalReceivedQty || 0,
  ).toLocaleString();
  const totalAcceptedQty = Number(
    record.totalAcceptedQty || 0,
  ).toLocaleString();
  const totalRejectedQty = Number(
    record.totalRejectedQty || 0,
  ).toLocaleString();
  const totalPendingQcQty = Number(
    record.totalPendingQcQty || 0,
  ).toLocaleString();
  const invoiceEligibilityIssue =
    grnService.getSupplierInvoiceEligibilityIssue(record);

  return (
    <div className="space-y-5 pb-10">
      {stockAlertConfigModal}
      <ScmPageHeader
        title={record.code}
        subtitle={record.vendorName}
        backLink="/grn"
      >
        {canUpdate && (
          <ScmActionButton
            icon="heroicons:arrow-path-rounded-square"
            label="Change Status"
            variant="secondary"
            onClick={() =>
              setSelectedForStatus({ action: "status", data: record })
            }
            disabled={actionLoading}
          />
        )}
        {["pending_qc", "qc_in_progress", "qc_completed"].includes(
          record.status,
        ) &&
          canUpdate && (
            <ScmActionButton
              icon="heroicons:adjustments-horizontal"
              label={
                actionLoading ? "Working..." : "Adjust from QC & Post Stock"
              }
              variant="success"
              onClick={() =>
                runAction(async () => {
                  const adjustmentItems = mapAdjustmentItems(record.items);
                  if (!adjustmentItems.length) {
                    throw new Error(
                      "No GRN items are available for adjustment on this record.",
                    );
                  }
                  await promptMissingConfigs({
                    sectorId: record.sectorId,
                    companyId: record.companyId || user?.companyId,
                    sectorLabel: record.sectorName || record.sector?.name || "",
                    products: (record.items || []).map((item) => ({
                      id: item.productId || item.product?.id,
                      name:
                        item.productName ||
                        item.product?.productName ||
                        `Product #${item.productId}`,
                    })),
                  });
                  await grnService.adjustFromQc(record.id, adjustmentItems);
                }, "GRN adjusted from QC and stock posted")
              }
              disabled={actionLoading}
            />
          )}
        {(record.status === "completed" ||
          (record.chunks || []).some(
            (chunk) => chunk.status === "completed",
          )) &&
          canUpdate && (
            <ScmActionButton
              icon="heroicons:chat-bubble-left-right"
              label={actionLoading ? "Working..." : "Send SMS"}
              variant="secondary"
              onClick={() => {
                const phone = record.vendor?.phone;
                const target = phone
                  ? `${record.vendorName} (${phone})`
                  : record.vendorName;
                if (
                  !window.confirm(
                    `Send a goods-received SMS about ${record.code} to ${target}?`,
                  )
                ) {
                  return;
                }
                runAction(
                  () => grnService.sendSmsToVendor(record.id),
                  "SMS sent to vendor",
                );
              }}
              disabled={actionLoading}
            />
          )}
        {record.status === "draft" && canUpdate && (
          <ScmActionButton
            icon="heroicons:pencil-square"
            label="Edit"
            variant="secondary"
            onClick={() => navigate(`/grn-update/${record.id}`)}
          />
        )}
        {record.status === "draft" && canUpdate && (
          <ScmActionButton
            icon="heroicons:no-symbol"
            label={actionLoading ? "Working..." : "Cancel"}
            variant="warning"
            onClick={() =>
              runAction(() => grnService.cancel(record.id), "GRN cancelled")
            }
            disabled={actionLoading}
          />
        )}
        {canCreateInvoice && (
          <ScmActionButton
            icon="heroicons:banknotes"
            label="Generate Supplier Invoice"
            variant="info"
            onClick={() =>
              navigate(`/supplier-invoice-create?grnId=${record.id}`)
            }
            disabled={Boolean(invoiceEligibilityIssue)}
            title={invoiceEligibilityIssue || "Generate supplier invoice"}
          />
        )}
        {canPrint && (
          <ScmActionButton
            icon="heroicons:printer"
            label={printLoading ? "Preparing..." : "Print"}
            variant="secondary"
            onClick={handlePrint}
            disabled={printLoading || actionLoading}
          />
        )}
      </ScmPageHeader>

      <section className="mb-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
        <div className="flex flex-col gap-6 px-5 py-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-slate-500 dark:text-slate-400">
              Goods receipt note
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {canUpdate ? (
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedForStatus({ action: "status", data: record });
                  }}
                  className="cursor-pointer"
                  title="Click to change status"
                >
                  <GrnStatusBadge status={record.status} />
                </div>
              ) : (
                <GrnStatusBadge status={record.status} />
              )}
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {record.vendorName}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {record.sectorName}
              </span>
            </div>
            <p className="mt-4 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              Compact receiving snapshot aligned to QC-first GRN flow and
              supplier-invoice follow-up.
            </p>
          </div>
          <div className="grid w-full gap-3 sm:grid-cols-2 xl:w-auto xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                Received date
              </p>
              <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
                {record.receivedDate}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                Line count
              </p>
              <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
                {lineCount}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                Received qty
              </p>
              <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
                {totalReceivedQty}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                Ready for posting
              </p>
              <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
                {totalPendingQcQty}
              </p>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      )}
      {invoiceEligibilityIssue && canCreateInvoice && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          Supplier invoice action is gated: {invoiceEligibilityIssue}
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <ScmStatCard
          title="Workflow state"
          value={<ScmStatusBadge status={record.status} />}
          icon="heroicons:clipboard-document-check"
          iconBg="bg-cyan-500/15"
          iconColor="text-cyan-500"
          trendLabel="Live GRN workflow state"
          onSync={syncRecordSections}
          syncing={recordSyncing}
          syncDisabled={actionLoading}
          syncLabel="Sync GRN state"
        />
        <SummaryCard
          label="Vendor"
          value={record.vendorName || "—"}
          note="QC-first receipt"
          tone="cyan"
        />
        <SummaryCard
          label="Received Qty"
          value={totalReceivedQty}
          note={`${lineCount} line${lineCount === 1 ? "" : "s"} received`}
          tone="emerald"
        />
        <SummaryCard
          label="Accepted Qty"
          value={totalAcceptedQty}
          note="Quantity accepted by QC flow"
          tone="amber"
        />
        <SummaryCard
          label="Pending QC Qty"
          value={totalPendingQcQty}
          note="Quantity still waiting for QC"
          tone="slate"
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.95fr]">
        <div className="space-y-5">
          <ScmDetailSection
            title="Receipt snapshot"
            className="mb-0"
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={actionLoading}
            syncLabel="Refresh receipt summary"
          >
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
              <ScmDetailItem
                label="GRN Code"
                value={record.grnNo || record.code}
              />

              <ScmDetailItem
                label="PO Code"
                value={record.poRef || record.purchaseOrder?.poNo || "—"}
              />

              <ScmDetailItem label="Vendor" value={record.vendorName || "—"} />

              <ScmDetailItem
                label="Company"
                value={record.companyName || "—"}
              />

              <ScmDetailItem label="Sector" value={record.sectorName || "—"} />

              <ScmDetailItem
                label="Received Date"
                value={record.grnDate ? toDateOnly(record.grnDate) : "—"}
              />

              <ScmDetailItem
                label="Expected Delivery"
                value={
                  record.purchaseOrder?.expectedDeliveryDate
                    ? toDateOnly(record.purchaseOrder.expectedDeliveryDate)
                    : "—"
                }
              />

              <ScmDetailItem
                label="Received By"
                value={record.receivedByUser?.name || "—"}
              />

              <ScmDetailItem
                label="Verified By"
                value={record.verifiedByUser?.name || "—"}
              />

              <ScmDetailItem
                label="Verified At"
                value={
                  record.verifiedAt
                    ? new Date(record.verifiedAt).toLocaleString()
                    : "—"
                }
              />

              <ScmDetailItem
                label="Status"
                value={<GrnStatusBadge status={record.status} />}
              />

              <ScmDetailItem
                label="Requires QC"
                value={record.requiresQc ? "Yes" : "No"}
              />

              <ScmDetailItem
                label="Direct Putaway"
                value={record.directPutaway ? "Yes" : "No"}
              />

              <ScmDetailItem label="Unload By" value={record.unloadBy || "—"} />

              <ScmDetailItem
                label="Unload Bill"
                value={
                  Number(record.unloadBill || 0) > 0
                    ? `৳${Number(record.unloadBill).toLocaleString()}`
                    : "—"
                }
              />

              <ScmDetailItem
                label="QC Reference"
                value={record.qcReference || "—"}
              />

              <ScmDetailItem
                label="Adjusted At"
                value={
                  record.adjustedAt
                    ? new Date(record.adjustedAt).toLocaleString()
                    : "—"
                }
              />

              <ScmDetailItem
                label="Stock Posted At"
                value={
                  record.stockPostedAt
                    ? new Date(record.stockPostedAt).toLocaleString()
                    : "—"
                }
              />

              <ScmDetailItem
                label="Total Received Qty"
                value={record.totalReceivedQty}
              />

              <ScmDetailItem
                label="Total Accepted Qty"
                value={record.totalAcceptedQty}
              />

              <ScmDetailItem
                label="Total Rejected Qty"
                value={record.totalRejectedQty}
              />

              <ScmDetailItem
                label="Pending QC Qty"
                value={record.totalPendingQcQty}
              />
            </div>
          </ScmDetailSection>

          {(record.items?.length > 0 || record.chunks?.length > 0) && (
            <ScmDetailSection
              title="Received Items"
              className="mb-0"
              onSync={syncRecordSections}
              syncing={recordSyncing}
              syncDisabled={actionLoading}
              syncLabel="Refresh received items"
            >
              <ScmItemsTable
                headers={[
                  "Product",
                  "Ordered",
                  "Received",
                  "Accepted",
                  "Rejected",
                  "Batch",
                  "Serial",
                  "Expiry",
                  "Status",
                ]}
                rows={(record.items?.length
                  ? record.items
                  : record.chunks.flatMap((chunk) => chunk.items || [])
                ).map((it) => [
                  it.productName,
                  it.orderedQty,
                  it.receivedQty,
                  it.acceptedQty,
                  it.rejectedQty || 0,
                  it.batchNo || "—",
                  it.serialNo || "—",
                  it.expiryDate || "—",
                  <ScmStatusBadge status={it.status} />,
                ])}
              />
            </ScmDetailSection>
          )}
        </div>

        <div className="space-y-5">
          <ScmDetailSection
            title="Receipt Totals"
            className="mb-0"
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={actionLoading}
            syncLabel="Refresh receipt totals"
          >
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-2">
              <ScmDetailItem label="Total Items" value={record.totalItems} />
              <ScmDetailItem label="Received Qty" value={totalReceivedQty} />
              <ScmDetailItem label="Accepted Qty" value={totalAcceptedQty} />
              <ScmDetailItem label="Rejected Qty" value={totalRejectedQty} />
              <ScmDetailItem label="Pending QC Qty" value={totalPendingQcQty} />
              <ScmDetailItem
                label="Requires QC"
                value={record.requiresQc ? "Yes" : "No"}
              />
              <ScmDetailItem
                label="Stock posted"
                value={record.stockPostedAt ? "Yes" : "No"}
              />
            </div>
          </ScmDetailSection>

          {(record.receivingRemarks || record.note) && (
            <ScmDetailSection
              title="Notes"
              className="mb-0"
              onSync={syncRecordSections}
              syncing={recordSyncing}
              syncDisabled={actionLoading}
              syncLabel="Refresh GRN notes"
            >
              {record.receivingRemarks && (
                <p className="mb-2 text-sm text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Receiving Remarks:
                  </span>{" "}
                  {record.receivingRemarks}
                </p>
              )}
              {record.note && (
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Note:
                  </span>{" "}
                  {record.note}
                </p>
              )}
            </ScmDetailSection>
          )}
        </div>
      </div>

      <div className="hidden print:block" aria-hidden="true">
        {activePrintRecord && (
          <div ref={printContentRef} className="p-4">
            <GrnPrintableDocument
              snapshot={activePrintRecord.snapshot}
              printRecord={activePrintRecord}
            />
          </div>
        )}
      </div>

      <ActionUpdateForm
        selected={selectedForStatus}
        setSelected={setSelectedForStatus}
        service={grnService}
        actionMap={GRN_ACTION_MAP}
        statusOptions={GRN_STATUS_OPTIONS}
        rules={GRN_TRANSITION_RULES}
        steps={GRN_WORKFLOW_STEPS}
        workflowKind="grn"
        onSuccess={loadRecord}
        title="Update GRN Status"
      />
    </div>
  );
}
