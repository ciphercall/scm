import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import ScmStatCard from "@/components/scm/ScmStatCard";
import permissions from "@/constant/permissions";
import { SUPPLIER_INVOICE_THREE_WAY_MATCH_ENABLED } from "@/constant/scmWorkflowFlags";
import AuthorizationService from "@/services/AuthorizationService";
import SupplierInvoiceService from "@/services/SupplierInvoiceService";
import { toast } from "react-toastify";
import { APPROVAL_CAPABILITY_KEYS, formatApprovalCapabilityValue, resolveApprovalCapability } from "@/utils/approvalCapabilities";

import { todayDate } from "@/utils/dateOnly";

function formatCurrency(amount) {
  return `৳${Number(amount || 0).toLocaleString()}`;
}

function formatDateTime(value) {
  return value ? String(value).replace("T", " ").slice(0, 19) : "—";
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
    <div className={`rounded-3xl border px-4 py-4 shadow-sm ${toneClasses[tone] || toneClasses.slate}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{value}</div>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
    </div>
  );
}

export default function SupplierInvoiceDetails() {
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [matchResult, setMatchResult] = useState(null);
  const [invoiceSyncing, setInvoiceSyncing] = useState(false);
  const [scheduleSyncing, setScheduleSyncing] = useState(false);

  if (!serviceRef.current) {
    serviceRef.current = new SupplierInvoiceService();
  }

  const supplierInvoiceService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.supplierInvoice.read], user?.permissions || []);
  const canVerify = authorizationService.canRender([permissions.supplierInvoice.verify], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.supplierInvoice.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.supplierInvoice.print], user?.permissions || []);
  const printView = useDocumentPrintView("supplier_invoice_summary_report", { canPrint });
  const canQueuePayment = authorizationService.canRender([permissions.payableQueue.update], user?.permissions || []);
  const canRecordPayment = authorizationService.canRender([permissions.payableQueue.approve], user?.permissions || []);

  async function loadRecord() {
    if (!canRead) {
      setRecord(null);
      setLoading(false);
      setError("");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const invoice = await supplierInvoiceService.getOne(id);
      setRecord(invoice);
    } catch (err) {
      setError(supplierInvoiceService.getErrorMessage(err, "Failed to load supplier invoice"));
      setRecord(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRecord();
  }, [canRead, id]);

  const syncInvoiceSections = async () => {
    if (!canRead) {
      return;
    }

    setInvoiceSyncing(true);
    setError("");

    try {
      const invoice = await supplierInvoiceService.getOne(id);
      setRecord(invoice);
    } catch (err) {
      setError(supplierInvoiceService.getErrorMessage(err, "Failed to refresh supplier invoice"));
    } finally {
      setInvoiceSyncing(false);
    }
  };

  const syncScheduleSections = async () => {
    if (!canRead) {
      return;
    }

    setScheduleSyncing(true);
    setError("");

    try {
      const invoice = await supplierInvoiceService.getOne(id);
      setRecord(invoice);
    } catch (err) {
      setError(supplierInvoiceService.getErrorMessage(err, "Failed to refresh invoice payment context"));
    } finally {
      setScheduleSyncing(false);
    }
  };

  const runAction = async (action, successMessage, options = {}) => {
    if (!record) {
      return;
    }

    setActionLoading(true);

    try {
      const result = await action();

      if (options.captureMatch) {
        setMatchResult(result || null);
      }

      toast.success(successMessage);

      // Surface a best-effort sales-sync warning without failing the action.
      if (result?.sales_sync && result.sales_sync.ok === false) {
        toast.warning(
          `Invoice approved, but the accounts sync failed: ${result.sales_sync.message || "unknown error"}. It will retry automatically.`,
        );
      }

      await loadRecord();
    } catch (err) {
      toast.error(supplierInvoiceService.getErrorMessage(err, "Action failed"));
    } finally {
      setActionLoading(false);
    }
  };

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Supplier-invoice access required"
        message="This account does not have supplier-invoice read permission, so the invoice detail screen is hidden."
      />
    );
  }

  if (loading) return <div className="py-20 text-center text-slate-500">Loading supplier invoice...</div>;
  if (!record) return <div className="py-20 text-center text-slate-500">Record not found.</div>;

  const schedule = record?.schedule || null;
  const totalAmount = Number(record.totalAmount || 0);
  const paidAmount = Number(record.paidAmount || 0);
  const balanceAmount = Number(record.balanceAmount || 0);
  const subtotalAmount = Number(record.subtotal || 0);
  const taxAmount = Number(record.taxAmount || 0);
  const roundAmount = Number(record.roundAmount || 0);
  const freightCharges = Number(record.freightCharges || 0);
  const otherCharges = Number(record.otherCharges || 0);
  const deliveryExpense = Number(record.deliveryExpense || 0);
  const additionalExpense = Number(record.additionalExpense || 0);
  const poDiscountPercent = Number(record.poDiscountPercent || 0);
  const poDiscountAmount = Number(record.poDiscountAmount || 0);
  const taxRateLabel =
    record.taxRate !== null && typeof record.taxRate !== "undefined"
      ? ` (${Number(record.taxRate)}%)`
      : "";
  const lineCount = Array.isArray(record.items) ? record.items.length : 0;
  const paymentCompletion = totalAmount > 0 ? Math.min(100, Math.round((paidAmount / totalAmount) * 100)) : 0;
  const varianceCount = [record.isPoMatched, record.isGrnMatched, record.isQtyMatched, record.isPriceMatched].filter((value) => value === false).length;
  const dueInDays = typeof record.dueInDays === "number" ? record.dueInDays : null;
  const dueLabel = dueInDays === null ? (record.dueDate ? `Due on ${record.dueDate}` : "Due date pending") : dueInDays < 0 ? `${Math.abs(dueInDays)} days overdue` : dueInDays === 0 ? "Due today" : `Due in ${dueInDays} days`;
  const dueToneClasses = dueInDays !== null && dueInDays < 0
    ? "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200"
    : dueInDays !== null && dueInDays <= 7
      ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
      : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
  const matchHeadline = varianceCount === 0 ? "Match clean" : `${varianceCount} checks need review`;
  const approvalCapabilityBypassed = Boolean(user?.approvalCapabilitiesBypassed || Number(user?.isSuperAdmin));
  const vendorPaymentApprovalCapability = approvalCapabilityBypassed
    ? null
    : resolveApprovalCapability(
      user?.approvalCapabilities || [],
      APPROVAL_CAPABILITY_KEYS.vendorPaymentApprovalLimit,
      record?.companyId ?? null,
    );
  const vendorPaymentApprovalLimit = vendorPaymentApprovalCapability
    ? Number(vendorPaymentApprovalCapability?.value)
    : null;
  const hasVendorPaymentApprovalLimit = Number.isFinite(vendorPaymentApprovalLimit);
  const hasVendorPaymentApprovalCapability = approvalCapabilityBypassed || Boolean(vendorPaymentApprovalCapability);
  const maxPayableActionAmount = approvalCapabilityBypassed
    ? Number(record.balanceAmount || record.totalAmount || 0)
    : hasVendorPaymentApprovalLimit
      ? Math.min(Number(record.balanceAmount || record.totalAmount || 0), vendorPaymentApprovalLimit)
      : Number(record.balanceAmount || record.totalAmount || 0);
  const bypassApproveStatuses = ["verified", "mismatch", "three_way_match_pending"];
  const canShowApprove = canApprove && (
    record.status === "matched"
    || (!SUPPLIER_INVOICE_THREE_WAY_MATCH_ENABLED && bypassApproveStatuses.includes(record.status))
  );

  return (
    <div className="space-y-5 pb-10">
      <ScmPageHeader title={record.code} subtitle={`${record.vendorName} • ${dueLabel}`} backLink="/supplier-invoices">
        {["draft", "pending_verification"].includes(record.status) && canVerify && (
          <>
            <ScmActionButton icon="heroicons:check-badge" label={actionLoading ? "Working..." : "Verify"} variant="primary" onClick={() => runAction(() => supplierInvoiceService.verify(record.id), "Supplier invoice verified")} disabled={actionLoading} />
          </>
        )}
        {SUPPLIER_INVOICE_THREE_WAY_MATCH_ENABLED && ["verified", "three_way_match_pending", "mismatch"].includes(record.status) && canVerify && (
          <ScmActionButton icon="heroicons:scale" label={actionLoading ? "Working..." : "Run 3-Way Match"} variant="info" onClick={() => runAction(() => supplierInvoiceService.performThreeWayMatch(record.id), "Three-way match completed", { captureMatch: true })} disabled={actionLoading} />
        )}
        {canShowApprove && (
          <ScmActionButton icon="heroicons:check" label={actionLoading ? "Working..." : "Approve"} variant="primary" onClick={() => runAction(() => supplierInvoiceService.approve(record.id), "Supplier invoice approved")} disabled={actionLoading} />
        )}
        {record.status === "approved" && canQueuePayment && (
          <ScmActionButton icon="heroicons:banknotes" label={actionLoading ? "Working..." : "Schedule Payment"} variant="info" onClick={() => runAction(() => supplierInvoiceService.scheduleForPayment(record.id), "Invoice scheduled for payment")} disabled={actionLoading} />
        )}
        {canQueuePayment && (
          <ScmActionButton icon="heroicons:arrow-path" label={actionLoading ? "Working..." : "Refresh due date"} variant="secondary" onClick={() => runAction(() => supplierInvoiceService.refreshSchedule(record.id), "Payable schedule recalculated")} disabled={actionLoading} />
        )}
        {(["scheduled_for_payment", "partially_paid"].includes(record.status)) && canRecordPayment && (
          <ScmActionButton icon="heroicons:currency-dollar" label={actionLoading ? "Working..." : "Record Payment"} variant="primary" onClick={() => {
            const amountPrompt = hasVendorPaymentApprovalLimit
              ? `Payment amount (max ${formatCurrency(vendorPaymentApprovalLimit)})`
              : "Payment amount";
            const amount = window.prompt(amountPrompt, String(maxPayableActionAmount || record.balanceAmount || record.totalAmount || 0));
            const numericAmount = Number(amount);

            if (!amount || numericAmount <= 0) {
              return;
            }

            if (hasVendorPaymentApprovalLimit && numericAmount > vendorPaymentApprovalLimit) {
              toast.error(`This payment exceeds your vendor payment approval limit of ${formatCurrency(vendorPaymentApprovalLimit)}.`);
              return;
            }

            const paymentDate = window.prompt("Payment date (YYYY-MM-DD)", todayDate());
            if (!paymentDate) {
              return;
            }
            const referenceNo = window.prompt("Reference No", "") || "";
            runAction(() => supplierInvoiceService.recordPayment(record.id, { amount: numericAmount, paymentDate, referenceNo }), "Payment recorded");
          }} disabled={actionLoading || !hasVendorPaymentApprovalCapability} />
        )}
        {canPrint && (
          <ScmActionButton
            icon="heroicons:printer"
            label="Preview Print"
            variant="secondary"
            onClick={() => printView.openSinglePreview(record)}
            disabled={actionLoading}
          />
        )}
      </ScmPageHeader>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      )}

      {!SUPPLIER_INVOICE_THREE_WAY_MATCH_ENABLED && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
          Three-way match is temporarily disabled while partial GRN reconciliation rules are finalized. You can approve verified, mismatch, or match-pending invoices and continue with schedule payment and record payment.
        </div>
      )}

      {canRecordPayment && (
        <div className="mb-4 rounded-lg border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-900 dark:border-cyan-900/60 dark:bg-cyan-950/30 dark:text-cyan-100">
          {approvalCapabilityBypassed
            ? "Super Admin bypass is active for vendor payment approval capabilities on this account."
            : hasVendorPaymentApprovalLimit
              ? `Your active vendor payment approval capability is ${formatApprovalCapabilityValue(vendorPaymentApprovalCapability)}${vendorPaymentApprovalCapability?.companyName ? ` for ${vendorPaymentApprovalCapability.companyName}` : ''}. You can still record a partial payment up to that amount when the invoice balance is higher.`
              : "This account has the payable approval parent permission, but no active vendor payment approval capability is configured for this invoice company yet, so payment recording remains blocked until one is assigned."}
        </div>
      )}

      <section className="mb-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
        <div className="flex flex-col gap-6 px-5 py-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-slate-500 dark:text-slate-400">Supplier invoice</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <ScmStatusBadge status={record.status} />
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">{record.vendorName}</span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">{record.grnRef || "No GRN"}</span>
            </div>
            <p className="mt-4 max-w-2xl text-sm text-slate-600 dark:text-slate-400">Invoice monitoring cockpit with three-way-match visibility, due-date risk cues, and payment progression context in one place.</p>
          </div>
          <div className="grid w-full gap-3 sm:grid-cols-2 xl:w-auto xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Invoice date</p>
              <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white">{record.date || "—"}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Line count</p>
              <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white">{lineCount}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Total amount</p>
              <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white">{formatCurrency(totalAmount)}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Due window</p>
              <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white">{dueLabel}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <ScmStatCard
          title="Workflow state"
          value={<ScmStatusBadge status={record.status} />}
          icon="heroicons:clipboard-document-check"
          iconBg="bg-cyan-500/15"
          iconColor="text-cyan-500"
          trendLabel="Verification and payable progression"
          onSync={syncInvoiceSections}
          syncing={invoiceSyncing}
          syncDisabled={actionLoading}
          syncLabel="Sync invoice state"
        />
        <SummaryCard
          label="Open balance"
          value={formatCurrency(balanceAmount)}
          note={`Paid ${formatCurrency(paidAmount)} of ${formatCurrency(totalAmount)}`}
          tone="emerald"
        />
        <SummaryCard
          label="Match health"
          value={matchHeadline}
          note={`PO ${record.isPoMatched ? "matched" : "pending"} • GRN ${record.isGrnMatched ? "matched" : "pending"}`}
          tone="cyan"
        />
        <div className={`rounded-3xl border px-4 py-4 shadow-sm ${dueToneClasses}`} title="Due-date pressure and escalation window for this invoice.">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em]">Due window</p>
          <p className="mt-2 text-lg font-semibold">{dueLabel}</p>
          <p className="mt-1 text-xs opacity-80">Scheduled payment: {schedule?.plannedPaymentDate || "Not scheduled"}</p>
        </div>
        <SummaryCard
          label="Document chain"
          value={`GRN ${record.grnRef || "—"}`}
          note={`PO ${record.poRef || "—"} • ${lineCount} invoice lines`}
          tone="amber"
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.95fr]">
        <div className="space-y-5">
          <ScmDetailSection
            title="Invoice Summary"
            className="mb-0"
            onSync={syncInvoiceSections}
            syncing={invoiceSyncing}
            syncDisabled={actionLoading}
            syncLabel="Refresh invoice summary"
          >
            <div className="mb-4 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60 md:grid-cols-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Invoice posture</p>
                <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{record.status === "approved" ? "Ready for payable scheduling" : "Still in invoice workflow"}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Source chain</p>
                <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{record.grnRef || "No GRN"} • {record.poRef || "No PO"}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Cash exposure</p>
                <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{formatCurrency(balanceAmount)} outstanding</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
              <ScmDetailItem label="Invoice Code" value={record.code} />
              <ScmDetailItem label="Vendor" value={record.vendorName} />
              <ScmDetailItem label="GRN Reference" value={record.grnRef} />
              <ScmDetailItem label="PO Reference" value={record.poRef || "—"} />
              <ScmDetailItem label="Invoice Date" value={record.date} />
              <ScmDetailItem label="Due Date" value={record.dueDate} />
              <ScmDetailItem label="Total Amount" value={formatCurrency(totalAmount)} />
              <ScmDetailItem label="Paid Amount" value={formatCurrency(paidAmount)} />
              <ScmDetailItem label="Balance" value={formatCurrency(balanceAmount)} />
              <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
            </div>
          </ScmDetailSection>

          {record.items && (
            <ScmDetailSection
              title="Invoice Lines"
              className="mb-0"
              onSync={syncInvoiceSections}
              syncing={invoiceSyncing}
              syncDisabled={actionLoading}
              syncLabel="Refresh invoice lines"
            >
              <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Line count</p>
                  <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">{lineCount}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Subtotal</p>
                  <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">{formatCurrency(subtotalAmount)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Tax amount</p>
                  <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">{formatCurrency(taxAmount)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Paid coverage</p>
                  <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">{paymentCompletion}%</p>
                </div>
              </div>
              <ScmItemsTable
                headers={["Product", "Qty", "Deduct Qty", "Net Qty", "Unit Price", "Line Total", "Qty Variance", "Price Variance"]}
                rows={record.items.map((it) => {
                  const hasDeduction = Number(it.deductQty) > 0;
                  const deductionLabel = hasDeduction
                    ? Number(it.deductQty).toFixed(4)
                    : "—";
                  const netQty = hasDeduction
                    ? Math.max(0, Number(it.quantity || 0) - Number(it.deductQty || 0)).toFixed(4)
                    : "—";

                  return [
                    it.productName,
                    it.quantity,
                    deductionLabel,
                    netQty,
                    formatCurrency(it.unitPrice),
                    formatCurrency(it.amount),
                    it.qtyVariance === null ? "—" : it.qtyVariance,
                    it.priceVariance === null ? "—" : formatCurrency(it.priceVariance),
                  ];
                })}
              />
              <div className="mt-3 flex justify-end text-sm">
                <div className="w-60 space-y-1">
                  <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span className="font-medium text-slate-700 dark:text-slate-200">{formatCurrency(subtotalAmount)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Tax{taxRateLabel}</span><span className="font-medium text-slate-700 dark:text-slate-200">{formatCurrency(taxAmount)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Round</span><span className="font-medium text-slate-700 dark:text-slate-200">{formatCurrency(roundAmount)}</span></div>
                  {freightCharges > 0 && (
                    <div className="flex justify-between"><span className="text-slate-500">Freight</span><span className="font-medium text-slate-700 dark:text-slate-200">{formatCurrency(freightCharges)}</span></div>
                  )}
                  {deliveryExpense > 0 && (
                    <div className="flex justify-between"><span className="text-slate-500">Delivery Expense</span><span className="font-medium text-slate-700 dark:text-slate-200">{formatCurrency(deliveryExpense)}</span></div>
                  )}
                  {otherCharges > 0 && (
                    <div className="flex justify-between"><span className="text-slate-500">Other Charges</span><span className="font-medium text-slate-700 dark:text-slate-200">{formatCurrency(otherCharges)}</span></div>
                  )}
                  {additionalExpense > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">
                        Additional Expense{record.additionalExpenseReason ? ` (${record.additionalExpenseReason})` : ""}
                      </span>
                      <span className="font-medium text-slate-700 dark:text-slate-200">{formatCurrency(additionalExpense)}</span>
                    </div>
                  )}
                  {(poDiscountAmount > 0 || poDiscountPercent > 0) && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">PO Discount{poDiscountPercent > 0 ? ` (${poDiscountPercent}%)` : ""}</span>
                      <span className="font-medium text-red-600 dark:text-red-300">-{formatCurrency(poDiscountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-1 dark:border-slate-700"><span className="font-semibold text-slate-700 dark:text-slate-200">Total</span><span className="font-bold text-green-600">{formatCurrency(totalAmount)}</span></div>
                </div>
              </div>
            </ScmDetailSection>
          )}
        </div>

        <div className="space-y-5">
          <ScmDetailSection
            title="Three-Way Match"
            className="mb-0"
            onSync={syncInvoiceSections}
            syncing={invoiceSyncing}
            syncDisabled={actionLoading}
            syncLabel="Refresh three-way match"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className={`rounded-2xl border p-4 ${record.isPoMatched ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10" : "border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10"}`}>
                <p className="text-xs font-semibold uppercase text-slate-400">Purchase Order</p>
                <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-200">{record.poRef || "—"}</p>
                <p className={`text-xs ${record.isPoMatched ? "text-green-500" : "text-amber-500"}`}>{record.isPoMatched ? "✓ Matched" : "Pending match"}</p>
              </div>
              <div className={`rounded-2xl border p-4 ${record.isGrnMatched ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10" : "border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10"}`}>
                <p className="text-xs font-semibold uppercase text-slate-400">GRN</p>
                <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-200">{record.grnRef}</p>
                <p className={`text-xs ${record.isGrnMatched ? "text-green-500" : "text-amber-500"}`}>{record.isGrnMatched ? "✓ Matched" : "Pending match"}</p>
              </div>
              <div className={`rounded-2xl border p-4 ${record.isQtyMatched && record.isPriceMatched ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10" : "border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10"}`}>
                <p className="text-xs font-semibold uppercase text-slate-400">Invoice</p>
                <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-200">{record.code}</p>
                <p className={`text-xs ${record.isQtyMatched && record.isPriceMatched ? "text-green-500" : "text-amber-500"}`}>{record.isQtyMatched && record.isPriceMatched ? "✓ Matched" : "Variance review needed"}</p>
              </div>
            </div>

            {matchResult && (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-200">
                <div className="font-semibold text-slate-700 dark:text-slate-100">Latest match result</div>
                <div className="mt-1">Status: <span className="font-medium">{matchResult.status || "matched"}</span></div>
                {matchResult.matchedAt && <div>Matched at: {formatDateTime(matchResult.matchedAt)}</div>}
                {matchResult.discrepancies?.length > 0 && <div className="mt-1">Discrepancies: {matchResult.discrepancies.join("; ")}</div>}
              </div>
            )}

            {record.matchDiscrepancies && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
                {record.matchDiscrepancies}
              </div>
            )}
          </ScmDetailSection>

          <ScmDetailSection
            title="Payment Context"
            className="mb-0"
            onSync={syncScheduleSections}
            syncing={scheduleSyncing}
            syncDisabled={actionLoading}
            syncLabel="Refresh payment context"
          >
            <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Payment completion</p>
                  <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">{paymentCompletion}% settled</p>
                </div>
                <div className="text-right text-sm text-slate-500 dark:text-slate-400">{formatCurrency(paidAmount)} paid • {formatCurrency(balanceAmount)} left</div>
              </div>
              <div className="mt-3 h-2 rounded-full bg-slate-200 dark:bg-slate-800">
                <div className="h-2 rounded-full bg-emerald-500 transition-all" style={{ width: `${paymentCompletion}%` }} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
              <ScmDetailItem label="Currency" value={record.currency} />
              <ScmDetailItem label="Exchange Rate" value={record.exchangeRate} />
              <ScmDetailItem label="Due In Days" value={record.dueInDays === null ? "—" : record.dueInDays} />
              <ScmDetailItem label="Payment State" value={<ScmStatusBadge status={record.status} />} />
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Due-Date Explanation"
            className="mb-0"
            onSync={syncScheduleSections}
            syncing={scheduleSyncing}
            syncDisabled={actionLoading}
            syncLabel="Refresh due-date explanation"
          >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Schedule Basis</p>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-slate-500">Base date</div>
                    <div className="font-medium text-slate-700 dark:text-slate-200">{schedule?.baseDate || "Not calculated"}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Base type</div>
                    <div className="font-medium capitalize text-slate-700 dark:text-slate-200">{(schedule?.baseType || "invoice_date").replace(/_/g, " ")}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Rule code</div>
                    <div className="font-medium text-slate-700 dark:text-slate-200">{schedule?.ruleCode || "Default"}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Term days</div>
                    <div className="font-medium text-slate-700 dark:text-slate-200">{schedule?.totalTermDays ?? 0}</div>
                  </div>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Calculated Outcome</p>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-slate-500">Calculated due date</div>
                    <div className="font-medium text-slate-700 dark:text-slate-200">{schedule?.calculatedDueDate || record.dueDate || "—"}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Planned payment date</div>
                    <div className="font-medium text-slate-700 dark:text-slate-200">{schedule?.plannedPaymentDate || "Not scheduled"}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Schedule status</div>
                    <div className="font-medium text-slate-700 dark:text-slate-200">{schedule?.status || "No schedule"}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Calculated at</div>
                    <div className="font-medium text-slate-700 dark:text-slate-200">{formatDateTime(schedule?.calculatedAt)}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
              Payment scheduling follows the configured rule code and base-date policy. Refresh this section after recalculating due dates or scheduling payment so accounts payable sees the latest downstream timeline.
            </div>
          </ScmDetailSection>
        </div>
      </div>

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="supplier_invoice_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
