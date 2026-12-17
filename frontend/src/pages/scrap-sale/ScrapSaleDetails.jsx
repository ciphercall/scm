import React, { useCallback, useEffect, useMemo, useState,useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmSearchableSelect, ScmStatusBadge, StockReturnModal } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import AccountLedgerNameService from "@/services/AccountLedgerNameService";
import BankListService from "@/services/BankListService";
import ScrapSaleService from "@/services/ScrapSaleService";
import useSidebar from "@/hooks/useSidebar";

import { todayDate } from "@/utils/dateOnly";

const scrapSaleService = new ScrapSaleService();

const FORM_CONTROL_CLASS = "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

const PAYMENT_METHOD_OPTIONS = [
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank" },
  { value: "cheque", label: "Cheque" },
];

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

function FieldGroup({ label, required = false, children }) {
  return (
    <div>
      <label className="pb-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
        {label}
        {required ? " *" : ""}
      </label>
      {children}
    </div>
  );
}

function extractQrnFromRemarks(remarks) {
  const match = typeof remarks === "string" ? remarks.match(/QRN-\d+/i) : null;
  return match ? match[0].toUpperCase() : "";
}

function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatPaymentStatusLabel(value) {
  return String(value || "pending")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function buildPaymentTone(paymentStatus) {
  if (paymentStatus === "paid") {
    return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
  }

  if (paymentStatus === "partial") {
    return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300";
  }

  return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
}

function buildRevenuePriority(ledger, companyId) {
  const label = `${ledger?.name || ""} ${ledger?.description || ""}`.toLowerCase();
  let score = ledger?.company?.id === companyId ? 4 : 0;
  if (label.includes("scrap")) score += 8;
  if (label.includes("revenue")) score += 4;
  if (label.includes("income")) score += 3;
  if (label.includes("sale")) score += 2;
  return score;
}

function buildSettlementGuidance(record) {
  if (record?.paymentStatus === "paid") {
    return "Settlement is complete. Keep this view as the audit checkpoint for print preview and payment trace.";
  }

  if (record?.status === "delivered") {
    return "The sale has been delivered and is waiting for finance to close the remaining balance from this page.";
  }

  if (record?.status === "confirmed") {
    return "Commercial approval is complete. Delivery or payment can move next depending on how the buyer is settling the sale.";
  }

  return "This sale is still in draft. Confirm it before delivery or payment actions become available.";
}

function buildWorkflowGuidance(record) {
  if (record?.status === "draft") {
    return "Draft sales can still be edited or cancelled. Use this view to confirm the buyer, source, and price posture before workflow starts.";
  }

  if (record?.status === "confirmed") {
    return "Confirmed sales can be marked delivered by operations. Finance can also post payment here if settlement arrives before the physical handoff closes.";
  }

  if (record?.status === "delivered") {
    return "Delivered sales keep the focus on settlement completion and audit readiness.";
  }

  if (record?.status === "paid") {
    return "The sale is financially closed. Use print preview and the audit timestamps below for review or document retrieval.";
  }

  return "Cancelled sales remain visible for audit, but no further workflow actions should be taken from this route.";
}


// Never assign the sale's first sector to every line of a multi-sector sale.
function resolveItemSourceSector(item = {}, sale = {}) {
  const explicit = item.sourceSectorName || item.sectorName ||
    item.quarantineEntry?.sector?.name || item.quarantineEntry?.sector?.nameEn ||
    item.quarantine_entry?.sector?.name || item.sourceSector?.name || item.sector?.name;
  if (explicit) return explicit;

  const code = extractQrnFromRemarks(item.remarks);
  const linked = sale.quarantineEntries || sale.quarantine_entries || [];
  const matching = Array.isArray(linked)
    ? linked.find((entry) => entry.entryNo === code)
    : null;
  if (matching) return matching.sector?.name || matching.sector?.nameEn || matching.sectorName || "—";

  const ids = sale.quarantineEntryIds || sale.quarantine_entry_ids || [];
  if (ids.length <= 1) {
    return sale.quarantineEntry?.sector?.name || sale.quarantineEntry?.sector?.nameEn ||
      sale.quarantine_entry?.sector?.name || sale.quarantine_entry?.sector?.nameEn || "—";
  }
  return "—";
}

export default function ScrapSaleDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [paymentConfigLoading, setPaymentConfigLoading] = useState(false);
  const [paymentConfigError, setPaymentConfigError] = useState("");
  const [receivingAccountOptions, setReceivingAccountOptions] = useState([]);
  const [revenueLedgerOptions, setRevenueLedgerOptions] = useState([]);
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    paymentMethod: "cash",
    paymentDate: todayDate(),
    paymentReference: "",
    bankId: "",
    revenueLedgerId: "",
  });

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const bankListService = useMemo(() => new BankListService(), []);
  const accountLedgerNameService = useMemo(() => new AccountLedgerNameService(), []);
  const canRead = authorizationService.canRender([permissions.scrapSale.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.scrapSale.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.scrapSale.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.scrapSale.print], user?.permissions || []);
  const printView = useDocumentPrintView("scrap_sale_summary_report", { canPrint });

  const primePaymentForm = useCallback((sale, currentForm) => {
    const remainingAmount = Math.max(0, Number(sale?.pendingAmount ?? (Number(sale?.totalAmount || 0) - Number(sale?.receivedAmount || 0))));

    return {
      ...currentForm,
      amount: Number(currentForm.amount || 0) > 0 ? currentForm.amount : (remainingAmount > 0 ? String(remainingAmount) : ""),
    };
  }, []);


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

  const loadRecord = useCallback(async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const data = await scrapSaleService.getOne(id);
      setRecord(data);
      setPaymentForm((current) => primePaymentForm(data, current));
    } catch (loadError) {
      setError(scrapSaleService.getErrorMessage(loadError, "Failed to load scrap sale."));
      setRecord(null);
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }, [id, primePaymentForm]);

  const refreshRecord = useCallback(async () => {
    const data = await scrapSaleService.getOne(id);
    setRecord(data);
    setPaymentForm((current) => primePaymentForm(data, current));
    return data;
  }, [id, primePaymentForm]);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    loadRecord();
  }, [canRead, loadRecord]);

  useEffect(() => {
    if (record && !record.canRecordPayment) {
      setShowPaymentForm(false);
    }
  }, [record]);

  const availableReceivingAccountOptions = useMemo(() => {
    if (paymentForm.paymentMethod !== "cash") {
      return receivingAccountOptions;
    }

    const cashOptions = receivingAccountOptions.filter((option) => option.isCash);
    return cashOptions.length ? cashOptions : receivingAccountOptions;
  }, [paymentForm.paymentMethod, receivingAccountOptions]);

  const loadPaymentConfig = useCallback(async () => {
    if (!showPaymentForm || !record?.companyId) {
      return;
    }

    setPaymentConfigLoading(true);
    setPaymentConfigError("");

    try {
      const [banks, ledgers] = await Promise.all([
        bankListService.getAll("", "", "", "", "active"),
        accountLedgerNameService.getAll(),
      ]);

      const companyId = Number(record.companyId || 0);

      const nextReceivingAccounts = (Array.isArray(banks) ? banks : [])
        .filter((bank) => {
          const bankCompanyId = Number(bank?.company?.id || bank?.companyId || 0);
          return !bankCompanyId || bankCompanyId === companyId;
        })
        .map((bank) => ({
          value: String(bank.id),
          label: bank.shortName || bank.bankName || `Account ${bank.id}`,
          meta: bank.company?.nameEn || "Global",
          isCash: ["1", "true", "yes", "y"].includes(String(bank.isCash || "").toLowerCase()),
        }));

      const nextRevenueLedgers = (Array.isArray(ledgers) ? ledgers : [])
        .filter((ledger) => {
          const ledgerCompanyId = Number(ledger?.company?.id || 0);
          const classId = Number(ledger?.accountClass?.id || 0);

          return Boolean(ledger?.is_active)
            && Boolean(ledger?.is_posting_allowed)
            && (classId === 3 || (!classId && ledger?.nature === "Credit"))
            && ledger?.partyType !== "B"
            && ledger?.partyType !== "D"
            && (!ledgerCompanyId || ledgerCompanyId === companyId);
        })
        .sort((left, right) => {
          const scoreDiff = buildRevenuePriority(right, companyId) - buildRevenuePriority(left, companyId);
          if (scoreDiff !== 0) {
            return scoreDiff;
          }

          return String(left?.name || "").localeCompare(String(right?.name || ""));
        })
        .map((ledger) => ({
          value: String(ledger.id),
          label: `${ledger.name || `Ledger ${ledger.id}`} (${ledger.code || "-"})`,
          meta: ledger.company?.nameEn || "Global",
        }));

      setReceivingAccountOptions(nextReceivingAccounts);
      setRevenueLedgerOptions(nextRevenueLedgers);
      setPaymentForm((current) => {
        const next = { ...current };
        const preferredReceivingAccounts = current.paymentMethod === "cash"
          ? (nextReceivingAccounts.filter((option) => option.isCash).length ? nextReceivingAccounts.filter((option) => option.isCash) : nextReceivingAccounts)
          : nextReceivingAccounts;

        if (!next.bankId && preferredReceivingAccounts.length === 1) {
          next.bankId = preferredReceivingAccounts[0].value;
        }

        if (!next.revenueLedgerId && nextRevenueLedgers.length === 1) {
          next.revenueLedgerId = nextRevenueLedgers[0].value;
        }

        return next;
      });
    } catch (loadError) {
      setPaymentConfigError(scrapSaleService.getErrorMessage(loadError, "Failed to load payment posting options."));
    } finally {
      setPaymentConfigLoading(false);
    }
  }, [accountLedgerNameService, bankListService, record?.companyId, showPaymentForm]);

  useEffect(() => {
    loadPaymentConfig();
  }, [loadPaymentConfig]);

  useEffect(() => {
    if (!showPaymentForm || !record) {
      return;
    }

    setPaymentForm((current) => primePaymentForm(record, current));
  }, [primePaymentForm, record, showPaymentForm]);

  useEffect(() => {
    if (!showPaymentForm || !availableReceivingAccountOptions.length) {
      return;
    }

    setPaymentForm((current) => {
      const exists = availableReceivingAccountOptions.some((option) => option.value === String(current.bankId || ""));
      if (exists) {
        return current;
      }

      if (availableReceivingAccountOptions.length === 1) {
        return { ...current, bankId: availableReceivingAccountOptions[0].value };
      }

      return current.paymentMethod === "cash" ? current : { ...current, bankId: "" };
    });
  }, [availableReceivingAccountOptions, showPaymentForm]);

  useEffect(() => {
    if (!showPaymentForm || revenueLedgerOptions.length !== 1) {
      return;
    }

    setPaymentForm((current) => current.revenueLedgerId ? current : { ...current, revenueLedgerId: revenueLedgerOptions[0].value });
  }, [revenueLedgerOptions, showPaymentForm]);

  const syncRecordSections = async () => {
    setRecordSyncing(true);
    setError("");

    try {
      await refreshRecord();
    } catch (loadError) {
      const message = scrapSaleService.getErrorMessage(loadError, "Failed to refresh scrap sale details.");
      setError(message);
      toast.error(message);
    } finally {
      setRecordSyncing(false);
    }
  };

  const syncPaymentSection = async () => {
    await loadPaymentConfig();
  };

  const runAction = async (label, action) => {
    setActionBusy(true);
    setError("");

    try {
      await action();
      await refreshRecord();
      toast.success(`${label} completed.`);
    } catch (actionError) {
      const message = scrapSaleService.getErrorMessage(actionError, `${label} failed.`);
      setError(message);
      toast.error(message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleRecordPayment = async () => {
    if (!paymentForm.amount || Number(paymentForm.amount) <= 0) {
      toast.error("Enter a valid payment amount.");
      return;
    }

    if (paymentConfigLoading) {
      toast.error("Payment posting options are still loading.");
      return;
    }

    if ((paymentForm.paymentMethod === "bank" || paymentForm.paymentMethod === "cheque") && !paymentForm.bankId && availableReceivingAccountOptions.length > 1) {
      toast.error("Select a receiving account.");
      return;
    }

    if (!paymentForm.revenueLedgerId && revenueLedgerOptions.length > 1) {
      toast.error("Select a revenue ledger.");
      return;
    }

    await runAction("Record payment", () => scrapSaleService.recordPayment(id, {
      amountReceived: Number(paymentForm.amount),
      paymentMethod: paymentForm.paymentMethod,
      paymentDate: paymentForm.paymentDate,
      paymentReference: paymentForm.paymentReference || null,
      bankId: paymentForm.bankId ? Number(paymentForm.bankId) : null,
      revenueLedgerId: paymentForm.revenueLedgerId ? Number(paymentForm.revenueLedgerId) : null,
    }));

    setPaymentForm({
      amount: "",
      paymentMethod: "cash",
      paymentDate: todayDate(),
      paymentReference: "",
      bankId: "",
      revenueLedgerId: "",
    });
    setShowPaymentForm(false);
  };

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Scrap sale access required"
        message="This account does not have scrap sale read permission."
      />
    );
  }

  if (loading) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading scrap sale details...</div>;
  }

  if (error || !record) {
    return <div className="rounded-2xl border border-dashed border-rose-300 bg-rose-50 px-4 py-10 text-center text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200">{error || "Scrap sale not found."}</div>;
  }

  const totalAmount = Number(record.saleTotalAmount || 0);
  const receivedAmount = Number(record.receivedAmount || 0);
  const pendingAmount = Math.max(0, Number(record.pendingAmount ?? (totalAmount - receivedAmount)));
  const paymentProgress = totalAmount > 0 ? Math.min(100, Math.round((receivedAmount / totalAmount) * 100)) : 0;
  const itemsTotalAmount = Number(
  record.totalAmount ??
    (record.items || []).reduce(
      (sum, item) => sum + Number(item.totalPrice ?? (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)),
      0
    )
);
  const paymentStatus = record.paymentStatus || (pendingAmount <= 0 ? "paid" : "pending");
  const buyerDisplay = record.buyer?.name || record.buyerName || record.buyer?.buyerName|| "Buyer pending";
  const buyerContact = record.buyerContact || record.buyer?.phone || record.buyer?.contactPerson || record.buyer?.email || "Contact not recorded";
  const sourceDisplay = record.quarantineCode || record.quarantineEntry?.entryNo || "Manual source trace";
  const sourceCodeForItems = record.quarantineCode || record.quarantineEntry?.entryNo || "";
  const recordSyncDisabled = recordSyncing || actionBusy;

  return (
    <div className="space-y-6">
      <ScmPageHeader
        title={`Scrap Sale — ${record.saleNo || id}`}
        subtitle="Buyer trace, delivery posture, and settlement controls for the selected scrap sale."
        backLink="/scrap-sales"
      >
        <ScmActionButton
          icon="heroicons:arrow-path"
          label={recordSyncing ? "Refreshing..." : "Refresh"}
          variant="secondary"
          onClick={syncRecordSections}
          disabled={recordSyncDisabled}
        />
        {canPrint && (
          <ScmActionButton
            icon="heroicons:printer"
            label="Preview Print"
            variant="secondary"
            onClick={() => printView.openSinglePreview(record)}
            disabled={actionBusy}
          />
        )}
        {record.canEdit && canUpdate && (
          <ScmActionButton
            icon="heroicons:pencil-square"
            label="Edit"
            variant="secondary"
            onClick={() => navigate(`/scrap-sale-update/${id}`)}
          />
        )}
        {record.canConfirm && canUpdate && (
          <ScmActionButton
            icon="heroicons:check-badge"
            label="Confirm Sale"
            variant="success"
            onClick={() => runAction("Confirm sale", () => scrapSaleService.confirm(id))}
            disabled={actionBusy}
          />
        )}
        {record.canMarkDelivered && canUpdate && (
          <ScmActionButton
            icon="heroicons:truck"
            label="Mark Delivered"
            variant="primary"
            onClick={() => runAction("Mark delivered", () => scrapSaleService.markDelivered(id))}
            disabled={actionBusy}
          />
        )}
        {record.canRecordPayment && canApprove && (
          <ScmActionButton
            icon="heroicons:banknotes"
            label={showPaymentForm ? "Hide Payment Form" : "Record Payment"}
            variant="success"
            onClick={() => setShowPaymentForm((current) => !current)}
            disabled={actionBusy}
          />
        )}
        {record.canReturnToStock && canApprove && (
          <ScmActionButton
            icon="heroicons:arrow-uturn-left"
            label={actionBusy ? "Processing..." : "Return to Stock"}
            variant="primary"
            onClick={() => setReturnOpen(true)}
            disabled={actionBusy}
          />
        )}
        {record.canCancel && canUpdate && (
          <ScmActionButton
            icon="heroicons:x-circle"
            label="Cancel Sale"
            variant="danger"
            onClick={() => runAction("Cancel sale", () => scrapSaleService.cancel(id))}
            disabled={actionBusy}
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
          label="Sale Value"
          value={formatCurrency(totalAmount)}
          note={`${Number(record.totalQty || 0).toLocaleString("en-BD")} quantity across ${record.totalItems || 0} lines.`}
          tone="amber"
        />
        <SummaryCard
          label="Collected"
          value={formatCurrency(receivedAmount)}
          note={`${paymentProgress}% of the sale value has been settled.`}
          tone="emerald"
        />
        <SummaryCard
          label="Pending"
          value={formatCurrency(pendingAmount)}
          note={formatPaymentStatusLabel(paymentStatus)}
          tone={pendingAmount > 0 ? "rose" : "cyan"}
        />
        <SummaryCard
          label="Source Trace"
          value={sourceDisplay}
          note={buyerDisplay}
          tone="slate"
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_340px]">
        <div className="space-y-6">
          <div className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-600 dark:text-emerald-300">Settlement Command Deck</p>
                <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">{record.saleNo || id} keeps the buyer, delivery posture, and revenue settlement on one review surface.</h2>
                <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">Payment capture lives here because this view has the full accounting context. That keeps receiving-account and revenue-ledger decisions attached to the exact scrap sale being settled.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <ScmStatusBadge status={record.status} />
                <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${buildPaymentTone(paymentStatus)}`}>
                  {formatPaymentStatusLabel(paymentStatus)}
                </span>
              </div>
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 px-4 py-3 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Buyer</p>
                <p className="mt-2 font-semibold text-slate-900 dark:text-white">{buyerDisplay}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{buyerContact}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 px-4 py-3 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Sale Date</p>
                <p className="mt-2 font-semibold text-slate-900 dark:text-white">{record.saleDate || "-"}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Company {record.companyName || record.companyId || "-"}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 px-4 py-3 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Created By</p>
                <p className="mt-2 font-semibold text-slate-900 dark:text-white">{record.createdByName || "-"}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Created {record.createdAt || "-"}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 px-4 py-3 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Updated</p>
                <p className="mt-2 font-semibold text-slate-900 dark:text-white">{record.updatedAt || "-"}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Source {sourceDisplay}</p>
              </div>
            </div>
          </div>

          <ScmDetailSection
            title="Sale profile"
            subtitle="Commercial, buyer, and source references for the selected scrap sale."
            className="mb-0"
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={recordSyncDisabled}
            syncLabel="Sync sale profile"
          >
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <ScmDetailItem label="Sale No" value={record.saleNo || "-"} />
              <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
              <ScmDetailItem label="Payment Status" value={<span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${buildPaymentTone(paymentStatus)}`}>{formatPaymentStatusLabel(paymentStatus)}</span>} />
              <ScmDetailItem label="Company" value={record.companyName || record.companyId || "-"} />
              <ScmDetailItem label="Buyer" value={buyerDisplay} />
              <ScmDetailItem label="Buyer Contact" value={buyerContact} />
              <ScmDetailItem label="Recheck Source" value={sourceDisplay} />
              <ScmDetailItem label="Sale Date" value={record.saleDate || "-"} />
              <ScmDetailItem label="Pending Amount" value={formatCurrency(pendingAmount)} />
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Sale items"
            subtitle="Line-by-line scrap quantities and value posture for the document currently in workflow."
            className="mb-0"
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={recordSyncDisabled}
            syncLabel="Sync sale items"
          >
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
              <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
                <thead className="bg-slate-100 dark:bg-slate-700/50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">#</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Product</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Quarantine Ref</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Sector</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Qty / UOM</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Unit price</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Items Total</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Sale Total</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Line note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
                  {(() => {
                    // Same-product lines are kept together and the Product cell is
                    // merged (rowSpan), matching the Scrap Sale register's expanded row.
                    const groups = new Map();
                    (record.items || []).forEach((item, idx) => {
                      const name = item.productName || item.product?.productName || item.productId || "-";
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
                    // Items don't store their own quarantine entry: use the QRN in the
                    // line note, else the sale's entry when it has only one.
                    const singleEntryCode = (record.quarantineEntryIds?.length || 0) <= 1 ? sourceCodeForItems : "";

                    return rows.map(({ item, idx, name, span }, rowIndex) => {
                      const code = extractQrnFromRemarks(item.remarks) || singleEntryCode;
                      return (
                        <tr key={item.id || item.productId || item.batchNo || `scrap-sale-item-${idx}`}>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{rowIndex + 1}</td>
                          {span > 0 ? (
                            <td rowSpan={span} className="px-4 py-3 align-middle font-semibold text-slate-900 dark:text-white">{name}</td>
                          ) : null}
                          <td className="px-4 py-3">
                            {code ? (
                              <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300">{code}</span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{resolveItemSourceSector(item, record)}</td>
                          <td className="px-4 py-3 text-right whitespace-nowrap"><span className="font-semibold">{Number(item.quantity ?? 0).toLocaleString("en-BD")}</span> <span className="text-slate-500 dark:text-slate-400">{typeof item.uom === "string" ? item.uom : item.uom?.name || (typeof item.unit === "string" ? item.unit : item.unit?.name) || "—"}</span></td>
                          <td className="px-4 py-3 text-right">{formatCurrency(item.unitPrice)}</td>
                          <td className="px-4 py-3 text-right font-semibold text-amber-700 dark:text-amber-400">{formatCurrency(item.totalPrice || ((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)))}</td>
                          {rowIndex === 0 ? (
                            <td
                              rowSpan={rows.length}
                              className="px-4 py-3 text-right align-middle text-base font-bold text-emerald-600 dark:text-emerald-400"
                            >
                              {formatCurrency(totalAmount)}
                            </td>
                          ) : null}
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{item.remarks || "-"}</td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
                <tfoot className="border-t-2 border-slate-200 bg-slate-50 dark:border-slate-600 dark:bg-slate-700/30">
                  <tr>
                    <td colSpan={6} className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Totals
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-amber-700 dark:text-amber-400">
                      {formatCurrency(itemsTotalAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(totalAmount)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      Received {formatCurrency(receivedAmount)} • Pending {formatCurrency(pendingAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </ScmDetailSection>

          {(record.description || record.remarks) && (
            <ScmDetailSection
              title="Notes"
              subtitle="Commercial summary and internal remarks captured against the sale."
              className="mb-0"
              onSync={syncRecordSections}
              syncing={recordSyncing}
              syncDisabled={recordSyncDisabled}
              syncLabel="Sync notes"
            >
              <div className="grid gap-4 md:grid-cols-2">
                {record.description && <ScmDetailItem label="Description" value={record.description} />}
                {record.remarks && <ScmDetailItem label="Internal remarks" value={record.remarks} />}
              </div>
            </ScmDetailSection>
          )}
        </div>

        <div className="space-y-4 xl:sticky xl:top-24 xl:self-start">
          <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Settlement Command Rail</p>
            <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">{buildSettlementGuidance(record)}</h3>

            <div className="mt-4 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-2 rounded-full bg-emerald-500 transition-all"
                style={{ width: `${paymentProgress}%` }}
              />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 px-4 py-3 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Received</p>
                <p className="mt-2 font-semibold text-slate-900 dark:text-white">{formatCurrency(receivedAmount)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 px-4 py-3 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Pending</p>
                <p className="mt-2 font-semibold text-slate-900 dark:text-white">{formatCurrency(pendingAmount)}</p>
              </div>
            </div>

            {record.canRecordPayment && canApprove ? (
              <div className="mt-4 space-y-4">
                <ScmActionButton
                  icon="heroicons:banknotes"
                  label={showPaymentForm ? "Hide Payment Form" : "Open Payment Form"}
                  variant="success"
                  onClick={() => setShowPaymentForm((current) => !current)}
                  disabled={actionBusy}
                />

                {showPaymentForm && (
                  <div className="space-y-4 rounded-3xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                    <div className="grid gap-4">
                      <FieldGroup label="Amount" required>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={paymentForm.amount}
                          onChange={(event) => setPaymentForm((current) => ({ ...current, amount: event.target.value }))}
                          className={`${FORM_CONTROL_CLASS} text-right`}
                        />
                      </FieldGroup>

                      <FieldGroup label="Payment method" required>
                        <ScmSearchableSelect
                          value={paymentForm.paymentMethod}
                          onChange={(value) => setPaymentForm((current) => ({ ...current, paymentMethod: value || "cash" }))}
                          options={PAYMENT_METHOD_OPTIONS}
                          placeholder="Select payment method"
                          isClearable={false}
                          isDisabled={paymentConfigLoading || actionBusy}
                        />
                      </FieldGroup>

                      <FieldGroup label="Payment date" required>
                        <input
                          type="date"
                          value={paymentForm.paymentDate}
                          onChange={(event) => setPaymentForm((current) => ({ ...current, paymentDate: event.target.value }))}
                          className={FORM_CONTROL_CLASS}
                        />
                      </FieldGroup>

                      <FieldGroup label="Reference">
                        <input
                          value={paymentForm.paymentReference}
                          onChange={(event) => setPaymentForm((current) => ({ ...current, paymentReference: event.target.value }))}
                          className={FORM_CONTROL_CLASS}
                          placeholder="Cheque no, transaction ID, or receipt note"
                        />
                      </FieldGroup>

                      <FieldGroup label="Receiving account">
                        <ScmSearchableSelect
                          value={paymentForm.bankId}
                          onChange={(value) => setPaymentForm((current) => ({ ...current, bankId: value || "" }))}
                          options={availableReceivingAccountOptions}
                          placeholder={paymentConfigLoading ? "Loading accounts..." : "Auto or select receiving account"}
                          isDisabled={paymentConfigLoading || actionBusy}
                        />
                      </FieldGroup>

                      <FieldGroup label="Revenue ledger">
                        <ScmSearchableSelect
                          value={paymentForm.revenueLedgerId}
                          onChange={(value) => setPaymentForm((current) => ({ ...current, revenueLedgerId: value || "" }))}
                          options={revenueLedgerOptions}
                          placeholder={paymentConfigLoading ? "Loading ledgers..." : "Auto or select revenue ledger"}
                          isDisabled={paymentConfigLoading || actionBusy}
                        />
                      </FieldGroup>
                    </div>

                    {paymentConfigError && (
                      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
                        {paymentConfigError}
                      </div>
                    )}

                    {!paymentConfigError && !paymentConfigLoading && (!availableReceivingAccountOptions.length || !revenueLedgerOptions.length) && (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
                        Recording payment depends on active accounting setup. Add a receiving account and at least one posting revenue ledger if these lists are empty.
                      </div>
                    )}

                    <div className="flex flex-wrap gap-3">
                      <ScmActionButton
                        icon="heroicons:banknotes"
                        label={actionBusy ? "Processing..." : "Submit Payment"}
                        variant="success"
                        onClick={handleRecordPayment}
                        disabled={actionBusy || paymentConfigLoading}
                      />
                      <ScmActionButton
                        icon="heroicons:arrow-path"
                        label={paymentConfigLoading ? "Syncing..." : "Sync Config"}
                        variant="secondary"
                        onClick={syncPaymentSection}
                        disabled={paymentConfigLoading || actionBusy}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">Payment can be posted here only after the sale reaches a confirmed or delivered state and the account has scrap-sale approve permission.</p>
            )}
          </div>

          <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Workflow Note</p>
            <div className="mt-3 space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <p>{buildWorkflowGuidance(record)}</p>
              <p>Confirm, deliver, and cancel sit under the scrap-sale update permission. Payment posting remains isolated to the approve lane because it touches the accounting ledgers.</p>
            </div>
          </div>

          <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Audit Trace</p>
            <div className="mt-3 space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <p><span className="font-semibold text-slate-900 dark:text-white">Created by:</span> {record.createdByName || "-"}</p>
              <p><span className="font-semibold text-slate-900 dark:text-white">Created at:</span> {record.createdAt || "-"}</p>
              <p><span className="font-semibold text-slate-900 dark:text-white">Updated at:</span> {record.updatedAt || "-"}</p>
              <p><span className="font-semibold text-slate-900 dark:text-white">Print preview:</span> Use the header action to render the current sale through the shared summary-report template before forwarding or printing it.</p>
            </div>
          </div>
        </div>
      </section>

      <StockReturnModal
        open={returnOpen}
        onClose={() => setReturnOpen(false)}
        title="Return scrap to stock"
        subtitle="Choose whether the units should return to the quarantine source sector or company main inventory. Returned quantities are removed from this sale."
        companyId={record?.companyId}
        sourceSectorId={record?.sourceSectorId}
        sourceSectorName={record?.sourceSectorName}
        lines={(record?.items || [])
          .filter((item) => Number(item.quantity) > 0)
          .map((item) => ({
            id: item.id,
            productName: item.productName || item.product?.productName,
            maxQty: item.quantity,
            defaultQty: item.quantity,
          }))}
        running={actionBusy}
        onSubmit={async (payload) => {
          await runAction("Return to stock", () => scrapSaleService.returnToStock(id, payload));
          setReturnOpen(false);
        }}
      />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="scrap_sale_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
