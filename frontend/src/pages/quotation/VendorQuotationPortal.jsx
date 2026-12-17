import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Icon } from "@iconify/react";
import { toast } from "react-toastify";
import QuotationService from "@/services/QuotationService";
import { formatProductDisplayName } from "@/utils/scmProduct";
import useDarkMode from "@/hooks/useDarkMode";
import { toDateTime, toDateOnly, isDateOnly, todayDate } from "@/utils/dateOnly";

const emptyForm = {
  quotationDate: todayDate(),
  validUntil: "",
  currency: "BDT",
  deliveryDays: "",
  freightCharges: "0",
  otherCharges: "0",
  discountPercent: "0",
  paymentTerms: "",
  paymentTermDays: "",
  deliveryTerms: "",
  warrantyMonths: "",
  warrantyTerms: "",
  remarks: "",
  submittedByName: "",
  submittedByEmail: "",
};

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formatDateLabel(value) {
  if (!value) return "Not set";
  if (isDateOnly(value)) return toDateOnly(value, "MMM D, YYYY");
  return toDateTime(value, "MMM D, YYYY h:mm A");
}

function formatDateInput(value) {
  return value ? String(value).slice(0, 10) : "";
}

function formatScopeLabel(value, fallback = "All") {
  if (!value || value === "all") {
    return fallback;
  }

  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatCurrency(value, currency = "BDT") {
  return `${currency} ${toNumber(value, 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatTerms(value) {
  if (Array.isArray(value)) {
    return value.filter(Boolean).join("\n");
  }

  return String(value || "").trim();
}

function formatRemaining(ms) {
  if (!Number.isFinite(ms)) {
    return "No expiry";
  }

  if (ms <= 0) {
    return "Expired";
  }

  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${days}d ${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`;
}

function calculateItemAmounts(item = {}) {
  const quantity = toNumber(item.quantity, 0);
  const unitPrice = toNumber(item.unitPrice, 0);
  const grossAmount = quantity * unitPrice;
  const explicitDiscount = toNumber(item.discount, 0);
  const discountPercent = toNumber(item.discountPercent, 0);
  const discountAmount = explicitDiscount > 0 ? explicitDiscount : grossAmount * (discountPercent / 100);
  const netAmount = Math.max(grossAmount - discountAmount, 0);
  const taxAmount = netAmount * (toNumber(item.taxRate, 0) / 100);

  return {
    grossAmount,
    discountAmount,
    netAmount,
    taxAmount,
    lineTotal: netAmount + taxAmount,
  };
}

function getVendorName(vendor = {}) {
  return vendor?.displayName || vendor?.display_name || vendor?.legalName || vendor?.legal_name || vendor?.tradeName || vendor?.trade_name || vendor?.vendorCode || vendor?.vendor_code || "Invited vendor";
}

function getVendorEmail(vendor = {}, invitation = {}) {
  return vendor?.email || vendor?.emailAddress || vendor?.email_address || vendor?.defaultInfo?.email || invitation?.emailSentTo || "";
}

function getVendorContact(vendor = {}) {
  return vendor?.contactPerson || vendor?.contact_person || vendor?.defaultInfo?.contact_person || vendor?.defaultInfo?.contactPerson || "";
}

function getProductName(item = {}) {
  return formatProductDisplayName(item?.product || {}) || item?.productName || item?.productCode || item?.productId || "RFQ item";
}

function buildPortalItems(portal = {}) {
  const rfqItems = portal?.rfq?.items || [];
  const quotationItems = portal?.quotation?.items || [];
  const quotationItemsByRfqItemId = new Map(quotationItems.map((item) => [String(item.rfqItemId || ""), item]));

  return rfqItems.map((rfqItem) => {
    const quotationItem = quotationItemsByRfqItemId.get(String(rfqItem.id || "")) || {};

    return {
      rfqItemId: String(rfqItem.id || quotationItem.rfqItemId || ""),
      productId: String(rfqItem.product?.id || quotationItem.productId || ""),
      productName: getProductName(rfqItem),
      requestedQty: String(rfqItem.quantity || quotationItem.quantity || ""),
      quantity: String(quotationItem.quantity || rfqItem.quantity || ""),
      uom: quotationItem.uom || rfqItem.uom || "",
      estimatedPrice: String(rfqItem.estimatedPrice || 0),
      unitPrice: quotationItem.unitPrice ? String(quotationItem.unitPrice) : "",
      discount: quotationItem.discount ? String(quotationItem.discount) : "0",
      discountPercent: quotationItem.discountPercent ? String(quotationItem.discountPercent) : "0",
      taxRate: quotationItem.taxRate ? String(quotationItem.taxRate) : "0",
      leadTimeDays: quotationItem.leadTimeDays ? String(quotationItem.leadTimeDays) : "",
      brand: quotationItem.brand || "",
      origin: quotationItem.origin || "",
      specifications: quotationItem.specifications || rfqItem.specifications || "",
      remarks: quotationItem.remarks || rfqItem.remarks || "",
    };
  });
}

function buildPortalForm(portal = {}) {
  const quotation = portal?.quotation || {};
  const vendor = portal?.vendor || {};
  const invitation = portal?.invitation || {};
  const fallbackContact = getVendorContact(vendor);

  return {
    quotationDate: formatDateInput(quotation.date) || todayDate(),
    validUntil: formatDateInput(quotation.validUntil) || formatDateInput(invitation.expiresAt) || formatDateInput(portal?.rfq?.dueDate),
    currency: quotation.currency || portal?.rfq?.currency || "BDT",
    deliveryDays: quotation.leadTimeDays ? String(quotation.leadTimeDays) : "",
    freightCharges: String(quotation.freightCharges ?? 0),
    otherCharges: String(quotation.otherCharges ?? 0),
    discountPercent: String(quotation.discountPercent ?? 0),
    paymentTerms: quotation.paymentTerms || formatTerms(portal?.rfq?.paymentTerms),
    paymentTermDays: quotation.paymentTermDays ? String(quotation.paymentTermDays) : "",
    deliveryTerms: quotation.deliveryTerms || formatTerms(portal?.rfq?.deliveryTerms),
    warrantyMonths: quotation.warrantyMonths ? String(quotation.warrantyMonths) : "",
    warrantyTerms: quotation.warrantyTerms || "",
    remarks: quotation.notes || "",
    submittedByName: quotation.submittedByName || fallbackContact || getVendorName(vendor),
    submittedByEmail: quotation.submittedByEmail || getVendorEmail(vendor, invitation),
  };
}

function MetricCard({ label, value, hint, tone = "default" }) {
  const toneClasses = tone === "alert"
    ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100"
    : tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-100"
      : "border-slate-200/80 bg-white/85 text-slate-950 shadow-[0_18px_40px_-26px_rgba(15,23,42,0.28)] backdrop-blur dark:border-white/10 dark:bg-white/[0.08] dark:text-white dark:shadow-none";

  const hintClasses = tone === "default"
    ? "text-slate-600 dark:text-white/60"
    : tone === "alert"
      ? "text-amber-700 dark:text-amber-200"
      : "text-emerald-700 dark:text-emerald-200";

  return (
    <div className={`rounded-[24px] border px-4 py-4 ${toneClasses}`}>
      <div className="text-[10px] font-bold uppercase tracking-[0.24em] opacity-60">{label}</div>
      <div className="mt-2 text-xl font-black tracking-tight">{value}</div>
      <div className={`mt-2 text-xs leading-5 ${hintClasses}`}>{hint}</div>
    </div>
  );
}

function DetailRow({ label, value, muted = false }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className={`text-right font-semibold ${muted ? "text-slate-500 dark:text-slate-500" : "text-slate-900 dark:text-slate-100"}`}>{value}</span>
    </div>
  );
}

function SectionShell({ eyebrow, title, description, children, aside }) {
  return (
    <section className="rounded-[28px] border border-slate-200/80 bg-white/95 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.35)] backdrop-blur dark:border-slate-800/80 dark:bg-slate-900/90 dark:shadow-[0_28px_80px_-48px_rgba(2,6,23,0.95)]">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 dark:border-slate-800/80">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">{eyebrow}</p>
          <h2 className="mt-2 text-lg font-black tracking-tight text-slate-950 dark:text-slate-50">{title}</h2>
          {description ? <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">{description}</p> : null}
        </div>
        {aside}
      </div>
      <div className="px-5 py-5">{children}</div>
    </section>
  );
}

export default function VendorQuotationPortal() {
  const { token } = useParams();
  const [isDarkMode] = useDarkMode();
  const quotationServiceRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [portal, setPortal] = useState(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [items, setItems] = useState([]);
  const [clockNow, setClockNow] = useState(Date.now());

  if (!quotationServiceRef.current) {
    quotationServiceRef.current = new QuotationService();
  }

  const quotationService = quotationServiceRef.current;

  const loadPortal = async () => {
    if (!token) {
      setError("Missing invitation token.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const record = await quotationService.getPublicPortal(token);
      setPortal(record);
      setForm(buildPortalForm(record));
      setItems(buildPortalItems(record));
    } catch (loadError) {
      setError(quotationService.getErrorMessage(loadError, "Failed to load the vendor quotation invitation."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPortal();
  }, [token]);

  useEffect(() => {
    const serverTime = portal?.invitation?.serverTime;

    if (!serverTime) {
      return undefined;
    }

    const serverStart = new Date(serverTime).getTime();

    if (Number.isNaN(serverStart)) {
      return undefined;
    }

    const clientStart = Date.now();
    setClockNow(serverStart);

    const intervalId = window.setInterval(() => {
      setClockNow(serverStart + (Date.now() - clientStart));
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [portal?.invitation?.serverTime]);

  const remainingMs = useMemo(() => {
    const expiresAt = portal?.invitation?.expiresAt;

    if (!expiresAt) {
      return Number.POSITIVE_INFINITY;
    }

    return new Date(expiresAt).getTime() - clockNow;
  }, [clockNow, portal?.invitation?.expiresAt]);

  const isExpired = Number.isFinite(remainingMs) && remainingMs <= 0;
  const existingQuotation = portal?.quotation || null;
  const vendor = portal?.vendor || {};
  const rfq = portal?.rfq || {};
  const invitation = portal?.invitation || {};

  const lineMetrics = useMemo(() => items.map((item) => calculateItemAmounts(item)), [items]);

  const totals = useMemo(() => {
    const subtotal = lineMetrics.reduce((sum, metric) => sum + metric.netAmount, 0);
    const taxAmount = lineMetrics.reduce((sum, metric) => sum + metric.taxAmount, 0);
    const globalDiscountAmount = subtotal * (toNumber(form.discountPercent, 0) / 100);
    const freightCharges = toNumber(form.freightCharges, 0);
    const otherCharges = toNumber(form.otherCharges, 0);

    return {
      subtotal,
      taxAmount,
      globalDiscountAmount,
      freightCharges,
      otherCharges,
      grandTotal: Math.max(subtotal - globalDiscountAmount, 0) + taxAmount + freightCharges + otherCharges,
    };
  }, [form.discountPercent, form.freightCharges, form.otherCharges, lineMetrics]);

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleItemChange = (index, field, value) => {
    setItems((previous) => {
      const next = [...previous];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (isExpired) {
      setError("This invitation has expired. The associated RFQ is no longer accepting portal quotations.");
      return;
    }

    if (!items.length || items.some((item) => !item.unitPrice || Number(item.unitPrice) < 0)) {
      setError("Enter a unit price for every requested item before submitting the quotation.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const savedQuotation = await quotationService.submitPublicPortal(token, form, items);

      setPortal((previous) => previous ? {
        ...previous,
        quotation: savedQuotation,
        invitation: {
          ...previous.invitation,
          status: "responded",
        },
      } : previous);
      toast.success(existingQuotation ? "Quotation updated successfully." : "Quotation submitted successfully.");
      await loadPortal();
    } catch (saveError) {
      const message = quotationService.getErrorMessage(saveError, "Failed to submit the quotation.");
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const pageShellClass = isDarkMode
    ? "min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.18),_transparent_24%),radial-gradient(circle_at_top_right,_rgba(56,189,248,0.14),_transparent_22%),linear-gradient(160deg,_#071120,_#0f172a_42%,_#123b33)] text-slate-100"
    : "min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.12),_transparent_20%),radial-gradient(circle_at_top_right,_rgba(59,130,246,0.1),_transparent_22%),linear-gradient(180deg,_#f8fafc,_#eef6f3_46%,_#e2f5ec)] text-slate-900";
  const heroClass = isDarkMode
    ? "overflow-hidden rounded-[36px] border border-white/10 bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.2),_transparent_24%),radial-gradient(circle_at_top_right,_rgba(16,185,129,0.16),_transparent_24%),linear-gradient(155deg,_rgba(3,7,18,0.92),_rgba(15,23,42,0.92),_rgba(8,47,73,0.88))] px-6 py-6 text-white shadow-[0_35px_80px_-45px_rgba(2,6,23,0.9)] sm:px-8 sm:py-7"
    : "overflow-hidden rounded-[36px] border border-emerald-100/80 bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.18),_transparent_24%),radial-gradient(circle_at_top_right,_rgba(16,185,129,0.12),_transparent_24%),linear-gradient(145deg,_rgba(255,255,255,0.98),_rgba(241,245,249,0.96),_rgba(220,252,231,0.92))] px-6 py-6 text-slate-950 shadow-[0_35px_80px_-50px_rgba(15,23,42,0.28)] sm:px-8 sm:py-7";
  const inputClass = "w-full rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:focus:border-emerald-400 dark:focus:ring-emerald-500/20 dark:disabled:bg-slate-900 dark:disabled:text-slate-500";
  const textareaClass = `${inputClass} min-h-[110px] resize-y`;
  const fieldLocked = saving || loading || isExpired;

  if (loading) {
    return (
      <div className={`${pageShellClass} px-4 py-16`}>
        <div className="mx-auto max-w-3xl rounded-[32px] border border-slate-200/70 bg-white/90 px-6 py-10 text-center shadow-[0_28px_70px_-42px_rgba(15,23,42,0.32)] backdrop-blur dark:border-white/10 dark:bg-white/5 dark:shadow-none">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-300/50 bg-emerald-300/10 text-emerald-600 dark:border-emerald-300/30 dark:text-emerald-200">
            <Icon icon="heroicons:arrow-path" width={28} className="animate-spin" />
          </div>
          <h1 className="mt-5 text-2xl font-black tracking-tight text-slate-950 dark:text-white">Loading vendor quotation portal</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-white/65">Verifying the invitation token, RFQ scope, and any existing vendor quotation.</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`${pageShellClass} px-4 py-6 sm:px-6 lg:px-8`}>
      <div className="mx-auto max-w-7xl space-y-6 pb-10">
        <section className={heroClass}>
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-3xl">
              <p className="text-[10px] font-bold uppercase tracking-[0.32em] text-emerald-500 dark:text-emerald-300">Vendor Portal</p>
              <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">{rfq.rfqNo || "RFQ Invitation"}</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 dark:text-white/70">
                {rfq.title || "Respond to the sourcing request from this secure invitation page."}
              </p>
            </div>

            <div className="rounded-[28px] border border-slate-200/70 bg-white/72 px-5 py-4 shadow-[0_18px_45px_-28px_rgba(15,23,42,0.22)] backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.08] dark:shadow-none">
              <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-500 dark:text-white/45">Invitation status</div>
              <div className="mt-2 text-lg font-black text-slate-950 dark:text-white">{formatScopeLabel(invitation.status || "invited", "Invited")}</div>
              <div className="mt-1 text-xs leading-5 text-slate-600 dark:text-white/60">Viewed {formatDateLabel(invitation.viewedAt)}</div>
            </div>
          </div>

          <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Time Remaining" value={formatRemaining(remainingMs)} hint={invitation.expiresAt ? `Portal closes ${formatDateLabel(invitation.expiresAt)}` : "No portal expiry found"} tone={isExpired ? "alert" : "default"} />
            <MetricCard label="Vendor Scope" value={`${formatScopeLabel(rfq.targetVendorCategory)} / ${formatScopeLabel(rfq.targetVendorType)}`} hint="This RFQ invitation was generated from the sourcing rules set by procurement." />
            <MetricCard label="Requested Lines" value={items.length} hint={`${rfq.currency || "BDT"} RFQ currency with live per-line pricing below.`} />
            <MetricCard label="Current Total" value={formatCurrency(totals.grandTotal, form.currency || rfq.currency || "BDT")} hint={existingQuotation ? "Existing submitted quotation loaded and ready for update until expiry." : "Draft totals update as you price each requested line."} tone={existingQuotation ? "success" : "default"} />
          </div>
        </section>

        {error ? (
          <div className="rounded-[24px] border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700 shadow-sm dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-100">
            {error}
          </div>
        ) : null}

        {existingQuotation ? (
          <div className="rounded-[24px] border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm text-emerald-800 shadow-sm dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-100">
            A quotation already exists for this invitation. The current values have been loaded so you can review and resubmit before the RFQ expires.
          </div>
        ) : null}

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_360px]">
          <form id="vendor-quotation-portal-form" className="space-y-6" onSubmit={handleSubmit}>
            <SectionShell
              eyebrow="Vendor"
              title="Contact handoff"
              description="Confirm who is submitting this quotation so procurement can contact the correct vendor representative."
              aside={
                <button
                  type="button"
                  onClick={loadPortal}
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-emerald-300 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-400 dark:hover:text-emerald-300"
                >
                  <Icon icon="heroicons:arrow-path" width={14} className={saving ? "animate-spin" : ""} />
                  Refresh invitation
                </button>
              }
            >
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-[24px] bg-slate-50 px-4 py-4 dark:bg-slate-950/60">
                  <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400 dark:text-slate-500">Invited vendor</div>
                  <div className="mt-2 text-xl font-black tracking-tight text-slate-950 dark:text-slate-50">{getVendorName(vendor)}</div>
                  <div className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{formatScopeLabel(vendor.vendor_category || vendor.category, "Local")} vendor with {formatScopeLabel(vendor.vendor_type || vendor.type, "Reseller").toLowerCase()} scope.</div>
                  <div className="mt-4 space-y-2">
                    <DetailRow label="Invitation email" value={getVendorEmail(vendor, invitation) || "Not available"} muted={!getVendorEmail(vendor, invitation)} />
                    <DetailRow label="Company" value={rfq.company?.name || "Not set"} muted={!rfq.company?.name} />
                    <DetailRow label="Sector" value={rfq.sector?.name || "Not set"} muted={!rfq.sector?.name} />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Submitted By Name</label>
                    <input className={inputClass} name="submittedByName" value={form.submittedByName} onChange={handleFieldChange} placeholder="Representative name" disabled={fieldLocked} />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Submitted By Email</label>
                    <input className={inputClass} name="submittedByEmail" type="email" value={form.submittedByEmail} onChange={handleFieldChange} placeholder="name@vendor.com" disabled={fieldLocked} />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Quotation Date</label>
                    <input className={inputClass} name="quotationDate" type="date" value={form.quotationDate} onChange={handleFieldChange} disabled={fieldLocked} />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Valid Until</label>
                    <input className={inputClass} name="validUntil" type="date" value={form.validUntil} onChange={handleFieldChange} disabled={fieldLocked} />
                  </div>
                </div>
              </div>
            </SectionShell>

            <SectionShell
              eyebrow="Commercial"
              title="Terms and commercial outline"
              description="Set the top-level commercial terms that apply to the full quotation before pricing the individual RFQ lines."
            >
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Currency</label>
                  <input className={inputClass} name="currency" value={form.currency} onChange={handleFieldChange} maxLength={5} disabled={fieldLocked} />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Lead Time (Days)</label>
                  <input className={inputClass} name="deliveryDays" type="number" min="0" value={form.deliveryDays} onChange={handleFieldChange} disabled={fieldLocked} />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Payment Term Days</label>
                  <input className={inputClass} name="paymentTermDays" type="number" min="0" value={form.paymentTermDays} onChange={handleFieldChange} disabled={fieldLocked} />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Warranty Months</label>
                  <input className={inputClass} name="warrantyMonths" type="number" min="0" value={form.warrantyMonths} onChange={handleFieldChange} disabled={fieldLocked} />
                </div>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-3">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Freight Charges</label>
                  <input className={inputClass} name="freightCharges" type="number" min="0" step="0.01" value={form.freightCharges} onChange={handleFieldChange} disabled={fieldLocked} />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Other Charges</label>
                  <input className={inputClass} name="otherCharges" type="number" min="0" step="0.01" value={form.otherCharges} onChange={handleFieldChange} disabled={fieldLocked} />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Overall Discount %</label>
                  <input className={inputClass} name="discountPercent" type="number" min="0" max="100" step="0.01" value={form.discountPercent} onChange={handleFieldChange} disabled={fieldLocked} />
                </div>
              </div>

              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Payment Terms</label>
                  <textarea className={textareaClass} name="paymentTerms" value={form.paymentTerms} onChange={handleFieldChange} placeholder="Milestone schedule, banking instructions, LC terms..." disabled={fieldLocked} />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Delivery Terms</label>
                  <textarea className={textareaClass} name="deliveryTerms" value={form.deliveryTerms} onChange={handleFieldChange} placeholder="Dispatch model, unloading details, incoterms..." disabled={fieldLocked} />
                </div>
              </div>

              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Warranty Terms</label>
                  <textarea className={textareaClass} name="warrantyTerms" value={form.warrantyTerms} onChange={handleFieldChange} placeholder="Coverage notes, exclusions, response SLA..." disabled={fieldLocked} />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Remarks</label>
                  <textarea className={textareaClass} name="remarks" value={form.remarks} onChange={handleFieldChange} placeholder="Exceptions, packaging notes, support conditions..." disabled={fieldLocked} />
                </div>
              </div>
            </SectionShell>

            <SectionShell
              eyebrow="Items"
              title="Price the requested RFQ lines"
              description="Each line is seeded from the RFQ so you can focus on pricing, brand, origin, and delivery commitments."
            >
              <div className="space-y-4">
                {items.map((item, index) => {
                  const itemAmounts = calculateItemAmounts(item);

                  return (
                    <div key={item.rfqItemId || index} className="rounded-[26px] border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">RFQ Item {index + 1}</div>
                          <h3 className="mt-2 text-lg font-black tracking-tight text-slate-950 dark:text-slate-50">{item.productName}</h3>
                          <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                            Requested quantity {item.requestedQty || item.quantity || "0"} {item.uom || "units"}
                            {toNumber(item.estimatedPrice, 0) > 0 ? ` · Buyer estimate ${formatCurrency(item.estimatedPrice, form.currency || rfq.currency || "BDT")}` : ""}
                          </p>
                        </div>

                        <div className="rounded-2xl bg-white px-4 py-3 text-right shadow-sm dark:bg-slate-900 dark:shadow-[0_16px_40px_-28px_rgba(2,6,23,0.9)]">
                          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Line total</div>
                          <div className="mt-1 text-lg font-black text-slate-950 dark:text-slate-50">{formatCurrency(itemAmounts.lineTotal, form.currency || rfq.currency || "BDT")}</div>
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Net {formatCurrency(itemAmounts.netAmount, form.currency || rfq.currency || "BDT")} + tax {formatCurrency(itemAmounts.taxAmount, form.currency || rfq.currency || "BDT")}</div>
                        </div>
                      </div>

                      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-6">
                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Quantity</label>
                          <input className={inputClass} value={item.quantity} disabled />
                        </div>
                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Unit Price</label>
                          <input className={inputClass} type="number" min="0" step="0.01" value={item.unitPrice} onChange={(event) => handleItemChange(index, "unitPrice", event.target.value)} disabled={fieldLocked} />
                        </div>
                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Lead Time Days</label>
                          <input className={inputClass} type="number" min="0" value={item.leadTimeDays} onChange={(event) => handleItemChange(index, "leadTimeDays", event.target.value)} disabled={fieldLocked} />
                        </div>
                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Tax Rate %</label>
                          <input className={inputClass} type="number" min="0" step="0.01" value={item.taxRate} onChange={(event) => handleItemChange(index, "taxRate", event.target.value)} disabled={fieldLocked} />
                        </div>
                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Discount</label>
                          <input className={inputClass} type="number" min="0" step="0.01" value={item.discount} onChange={(event) => handleItemChange(index, "discount", event.target.value)} disabled={fieldLocked} />
                        </div>
                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Discount %</label>
                          <input className={inputClass} type="number" min="0" max="100" step="0.01" value={item.discountPercent} onChange={(event) => handleItemChange(index, "discountPercent", event.target.value)} disabled={fieldLocked} />
                        </div>
                      </div>

                      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Brand</label>
                          <input className={inputClass} value={item.brand} onChange={(event) => handleItemChange(index, "brand", event.target.value)} disabled={fieldLocked} />
                        </div>
                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Origin</label>
                          <input className={inputClass} value={item.origin} onChange={(event) => handleItemChange(index, "origin", event.target.value)} disabled={fieldLocked} />
                        </div>
                        <div className="xl:col-span-2">
                          <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Specifications</label>
                          <textarea className={`${textareaClass} min-h-[92px]`} value={item.specifications} onChange={(event) => handleItemChange(index, "specifications", event.target.value)} disabled={fieldLocked} />
                        </div>
                      </div>

                      <div className="mt-4">
                        <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">Line Remarks</label>
                        <textarea className={`${textareaClass} min-h-[92px]`} value={item.remarks} onChange={(event) => handleItemChange(index, "remarks", event.target.value)} disabled={fieldLocked} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </SectionShell>
          </form>

          <aside className="space-y-6">
            <SectionShell
              eyebrow="RFQ"
              title="Invitation summary"
              description="The public portal stays locked to the vendor, RFQ, and expiry metadata attached to this token."
            >
              <div className="space-y-3">
                <DetailRow label="RFQ number" value={rfq.rfqNo || "Not available"} muted={!rfq.rfqNo} />
                <DetailRow label="Issue date" value={formatDateLabel(rfq.issueDate)} muted={!rfq.issueDate} />
                <DetailRow label="Due date" value={formatDateLabel(rfq.dueDate)} muted={!rfq.dueDate} />
                <DetailRow label="Portal expiry" value={formatDateLabel(invitation.expiresAt)} muted={!invitation.expiresAt} />
                <DetailRow label="Invitation sent" value={formatDateLabel(invitation.sentAt)} muted={!invitation.sentAt} />
                <DetailRow label="Submission source" value={existingQuotation?.submissionSource ? formatScopeLabel(existingQuotation.submissionSource) : "Portal draft"} muted={!existingQuotation?.submissionSource} />
              </div>

              {rfq.description ? (
                <div className="mt-4 rounded-2xl bg-slate-50 px-4 py-4 text-sm leading-6 text-slate-600 dark:bg-slate-950/60 dark:text-slate-300">
                  {rfq.description}
                </div>
              ) : null}
            </SectionShell>

            <SectionShell
              eyebrow="Instructions"
              title="Buyer guidance"
              description="Procurement instructions and RFQ terms stay visible while the quotation is being prepared."
            >
              <div className="space-y-4 text-sm leading-6 text-slate-600 dark:text-slate-300">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400 dark:text-slate-500">Instructions</div>
                  <div className="mt-2 whitespace-pre-wrap rounded-2xl bg-slate-50 px-4 py-4 dark:bg-slate-950/60">{rfq.instructions || "No additional instructions were attached to this RFQ."}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400 dark:text-slate-500">Delivery terms</div>
                  <div className="mt-2 whitespace-pre-wrap rounded-2xl bg-slate-50 px-4 py-4 dark:bg-slate-950/60">{formatTerms(rfq.deliveryTerms) || "No delivery terms were provided."}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400 dark:text-slate-500">Payment terms</div>
                  <div className="mt-2 whitespace-pre-wrap rounded-2xl bg-slate-50 px-4 py-4 dark:bg-slate-950/60">{formatTerms(rfq.paymentTerms) || "No payment terms were provided."}</div>
                </div>
              </div>
            </SectionShell>

            <SectionShell
              eyebrow="Submit"
              title="Totals and submission"
              description="Review the current pricing summary and submit the quotation before the invitation expires."
            >
              <div className="space-y-3">
                <DetailRow label="Subtotal" value={formatCurrency(totals.subtotal, form.currency || rfq.currency || "BDT")} />
                <DetailRow label="Tax" value={formatCurrency(totals.taxAmount, form.currency || rfq.currency || "BDT")} />
                <DetailRow label="Global discount" value={formatCurrency(totals.globalDiscountAmount, form.currency || rfq.currency || "BDT")} muted={totals.globalDiscountAmount === 0} />
                <DetailRow label="Freight" value={formatCurrency(totals.freightCharges, form.currency || rfq.currency || "BDT")} muted={totals.freightCharges === 0} />
                <DetailRow label="Other charges" value={formatCurrency(totals.otherCharges, form.currency || rfq.currency || "BDT")} muted={totals.otherCharges === 0} />
              </div>

              <div className="mt-4 rounded-[24px] bg-slate-950 px-4 py-4 text-white dark:bg-slate-950">
                <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-white/45">Grand total</div>
                <div className="mt-2 text-3xl font-black tracking-tight">{formatCurrency(totals.grandTotal, form.currency || rfq.currency || "BDT")}</div>
                <div className="mt-2 text-xs leading-5 text-white/60">{isExpired ? "This invitation has expired and can no longer be submitted." : `Time remaining: ${formatRemaining(remainingMs)}`}</div>
              </div>

              <button
                type="submit"
                form="vendor-quotation-portal-form"
                disabled={fieldLocked}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-[22px] bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <Icon icon={saving ? "heroicons:arrow-path" : "heroicons:paper-airplane"} width={18} className={saving ? "animate-spin" : ""} />
                {saving ? "Submitting quotation..." : existingQuotation ? "Update quotation" : "Submit quotation"}
              </button>
            </SectionShell>
          </aside>
        </div>
      </div>
    </div>
  );
}