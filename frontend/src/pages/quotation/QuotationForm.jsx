import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Icon } from "@iconify/react";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader } from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { InputField, LabelField, SearchableSelect } from "@/components/ui/FromField";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import QuotationService from "@/services/QuotationService";
import RfqService from "@/services/RfqService";
import { formatProductDisplayName } from "@/utils/scmProduct";
import { toDateOnly, toLocalDate, todayDate, daysBetweenDateOnly } from "@/utils/dateOnly";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker  from "@/components/scm/DatePicker";

const emptyForm = {
  rfqId: "",
  vendorId: "",
  quotationDate: todayDate(),
  validUntil: "",
  deliveryDays: "",
  currency: "BDT",
  paymentTerms: "",
  paymentTermDays: "",
  deliveryTerms: "",
  remarks: "",
};

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formatCurrency(value) {
  return `৳${toNumber(value, 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateLabel(value) {
  return value ? toDateOnly(value, "MMM D, YYYY") : "Not set";
}

function formatStatusLabel(status) {
  return String(status || "draft")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatScopeLabel(value, fallback = "All") {
  if (!value || value === "all") {
    return fallback;
  }

  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function daysUntil(dateString) {
  if (!dateString) {
    return Number.POSITIVE_INFINITY;
  }

  const days = daysBetweenDateOnly(todayDate(), dateString);
  return days === null ? Number.POSITIVE_INFINITY : days;
}

function vendorName(vendor = {}) {
  return vendor?.display_name || vendor?.legal_name || vendor?.vendor_code || vendor?.tradeName || vendor?.id || "-";
}

function getProductLabel(product = {}) {
  return formatProductDisplayName(product);
}

function buildSeedItems(rfq = {}) {
  return (rfq.items || []).map((item) => ({
    rfqItemId: item?.id ? String(item.id) : "",
    productId: item?.product?.id ? String(item.product.id) : String(item?.productId || ""),
    productName: getProductLabel(item?.product),
    requestedQty: item?.quantity ? String(item.quantity) : "",
    quantity: item?.quantity ? String(item.quantity) : "",
    uom: item?.uom || "",
    unitPrice: "",
    discount: "0",
    discountPercent: "0",
    taxRate: "0",
    leadTimeDays: "",
    warrantyDays: "",
warrantyTerms: "",
    brand: "",
    origin: "",
    specifications: item?.specifications || "",
    remarks: item?.remarks || "",
  }));
}

function mergeItemsFromRfq(rfq = {}, currentItems = []) {
  if (!currentItems.length) {
    return buildSeedItems(rfq);
  }

  const sourceItemsById = new Map((rfq.items || []).map((item) => [String(item.id || ""), item]));
  const mergedItems = currentItems.map((item) => {
    const sourceItem = sourceItemsById.get(String(item.rfqItemId || ""));

    if (!sourceItem) {
      return item;
    }

    return {
      ...item,
      productId: item.productId || (sourceItem.product?.id ? String(sourceItem.product.id) : String(sourceItem.productId || "")),
      productName: getProductLabel(sourceItem.product),
      requestedQty: sourceItem.quantity ? String(sourceItem.quantity) : item.requestedQty,
      uom: item.uom || sourceItem.uom || "",
      specifications: item.specifications || sourceItem.specifications || "",
      remarks: item.remarks || sourceItem.remarks || "",
    };
  });

  const existingIds = new Set(mergedItems.map((item) => String(item.rfqItemId || "")));
  const appendedItems = (rfq.items || [])
    .filter((item) => !existingIds.has(String(item.id || "")))
    .map((item) => buildSeedItems({ items: [item] })[0]);

  return [...mergedItems, ...appendedItems];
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

function SectionCard({ eyebrow, title, description, action, children, className = "" }) {
  return (
    <section className={`rounded-[28px] border border-slate-200/80 bg-white shadow-sm dark:border-slate-700/70 dark:bg-slate-800 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-700 sm:px-5">
        <div>
          {eyebrow ? <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">{eyebrow}</p> : null}
          <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
          {description ? <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{description}</p> : null}
        </div>
        {action}
      </div>
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}

function RefreshButton({ onClick, syncing, disabled, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-emerald-300 hover:text-emerald-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
    >
      <Icon icon="heroicons:arrow-path" width={14} className={syncing ? "animate-spin" : ""} />
      {syncing ? "Refreshing..." : label}
    </button>
  );
}

const TopStat = ({ label, value, hint }) => (
  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 transition-colors duration-300 dark:border-slate-700 dark:bg-slate-800/60">
    <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
      {label}
    </p>

    <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
      {value}
    </p>

    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
      {hint}
    </p>
  </div>
);
function SidebarRow({ label, value, muted = false }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className={`text-right font-semibold ${muted ? "text-slate-500 dark:text-slate-400" : "text-slate-900 dark:text-slate-100"}`}>{value}</span>
    </div>
  );
}

export default function QuotationForm() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const quotationServiceRef = useRef(null);
  const rfqServiceRef = useRef(null);
  const seededRfqIdRef = useRef(null);
  const isEdit = Boolean(id);
  const [form, setForm] = useState({ ...emptyForm });
  const [rfqs, setRfqs] = useState([]);
  const [selectedRfq, setSelectedRfq] = useState(null);
  const [items, setItems] = useState([]);
  const [quotationStatus, setQuotationStatus] = useState("draft");
  const [loading, setLoading] = useState(isEdit);
  const [rfqLoading, setRfqLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [rfqOptionsSyncing, setRfqOptionsSyncing] = useState(false);
  const [rfqScopeSyncing, setRfqScopeSyncing] = useState(false);

  if (!quotationServiceRef.current) {
    quotationServiceRef.current = new QuotationService();
  }

  if (!rfqServiceRef.current) {
    rfqServiceRef.current = new RfqService();
  }

  const quotationService = quotationServiceRef.current;
  const rfqService = rfqServiceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender([permissions.quotation.create], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.quotation.update], user?.permissions || []);
  const canAccessForm = isEdit ? canUpdate : canCreate;
  const canEditDraft = !isEdit || quotationStatus === "draft";
  const fieldDisabled = saving || loading || rfqLoading || !canEditDraft;

  const rfqOptions = useMemo(
    () => rfqs.map((rfq) => ({
      value: String(rfq.id),
      label: `${rfq.code} - ${rfq.title}`,
    })),
    [rfqs]
  );

  const vendorOptions = useMemo(() => {
    if (!selectedRfq?.vendors?.length) {
      return [];
    }

    const existingVendorIds = new Set(
      (selectedRfq.quotations || [])
        .filter((quotation) => !isEdit || String(quotation.id) !== String(id))
        .map((quotation) => String(quotation.vendorId))
    );

    return selectedRfq.vendors
      .filter((entry) => {
        const vendorId = String(entry.vendorId || entry.id || entry.vendor?.id || "");
        return vendorId && (!existingVendorIds.has(vendorId) || vendorId === String(form.vendorId || ""));
      })
      .map((entry) => {
        const vendor = entry.vendor || {};
        const vendorCategory = entry.vendorCategory || vendor.vendor_category || vendor.category || "local";
        const vendorType = entry.vendorType || vendor.vendor_type || vendor.type || "reseller";

        return {
          value: String(entry.vendorId || entry.id || entry.vendor?.id || ""),
          label: `${entry.name || vendorName(vendor)} · ${formatScopeLabel(vendorCategory)} · ${formatScopeLabel(vendorType)}`,
          vendorCategory,
          vendorType,
        };
      });
  }, [form.vendorId, id, isEdit, selectedRfq]);

  const fetchRfqOptions = async () => {
    const response = await rfqService.getAll({ limit: 100 });
    return (response.items || []).filter((rfq) => ["sent", "quotations_received"].includes(rfq.status));
  };

  const fetchSelectedRfqRecord = async (rfqId) => {
    if (!rfqId) {
      return null;
    }

    return rfqService.getOne(rfqId);
  };

  const selectedVendorLabel = useMemo(
    () => vendorOptions.find((option) => String(option.value) === String(form.vendorId || ""))?.label || "",
    [form.vendorId, vendorOptions]
  );

  const selectedVendorOption = useMemo(
    () => vendorOptions.find((option) => String(option.value) === String(form.vendorId || "")) || null,
    [form.vendorId, vendorOptions]
  );

  useEffect(() => {
    if (!canAccessForm) {
      return;
    }

    let isMounted = true;

    async function loadRfqOptions() {
      try {
        const activeRfqs = await fetchRfqOptions();

        if (!isMounted) {
          return;
        }

        setRfqs(activeRfqs);
      } catch (loadError) {
        if (isMounted) {
          setError(rfqService.getErrorMessage(loadError, "Failed to load RFQs for quotation entry"));
        }
      }
    }

    loadRfqOptions();

    return () => {
      isMounted = false;
    };
  }, [canAccessForm, rfqService]);

  useEffect(() => {
    if (isEdit || !canAccessForm) {
      return;
    }

    const queryRfqId = searchParams.get("rfqId") || "";
    const queryVendorId = searchParams.get("vendorId") || "";

    setForm((prev) => ({
      ...prev,
      rfqId: prev.rfqId || queryRfqId,
      vendorId: prev.vendorId || queryVendorId,
    }));
  }, [canAccessForm, isEdit, searchParams]);

  useEffect(() => {
    if (!canAccessForm || !isEdit) {
      return;
    }

    let isMounted = true;

    async function loadQuotation() {
      setLoading(true);
      setError("");

      try {
        const record = await quotationService.getOne(id);

        if (!isMounted) {
          return;
        }

        setQuotationStatus(record.status || "draft");
        setForm({
          rfqId: record.rfqId ? String(record.rfqId) : "",
          vendorId: record.vendorId ? String(record.vendorId) : "",
          quotationDate: record.date || todayDate(),
          validUntil: record.validUntil || "",
          deliveryDays: record.leadTimeDays ? String(record.leadTimeDays) : "",
          currency: record.currency || "BDT",
          paymentTerms: record.paymentTerms || "",
          paymentTermDays: record.paymentTermDays ? String(record.paymentTermDays) : "",
          deliveryTerms: record.deliveryTerms || "",
          remarks: record.remarks || record.notes || "",
        });
        setItems(
          (record.items || []).map((item) => ({
            rfqItemId: item.rfqItemId ? String(item.rfqItemId) : "",
            productId: item.productId ? String(item.productId) : "",
            productName: item.productName || getProductLabel(item.product),
            requestedQty: item.quantity ? String(item.quantity) : "",
            quantity: item.quantity ? String(item.quantity) : "",
            uom: item.uom || "",
            unitPrice: item.unitPrice ? String(item.unitPrice) : "0",
            discount: item.discount ? String(item.discount) : "0",
            discountPercent: item.discountPercent ? String(item.discountPercent) : "0",
            taxRate: item.taxRate ? String(item.taxRate) : "0",
            leadTimeDays: item.leadTimeDays ? String(item.leadTimeDays) : "",
             warrantyDays: item.warrantyDays
                ? String(item.warrantyDays)
                : "",

              warrantyTerms: item.warrantyTerms || "",
            brand: item.brand || "",
            origin: item.origin || "",
            specifications: item.specifications || "",
            remarks: item.remarks || "",
          }))
        );
      } catch (loadError) {
        if (isMounted) {
          setError(quotationService.getErrorMessage(loadError, "Failed to load quotation"));
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadQuotation();

    return () => {
      isMounted = false;
    };
  }, [canAccessForm, id, isEdit, quotationService]);

  useEffect(() => {
    if (!canAccessForm || !form.rfqId) {
      setSelectedRfq(null);
      return;
    }

    let isMounted = true;

    async function loadSelectedRfq() {
      setRfqLoading(true);

      try {
        const record = await fetchSelectedRfqRecord(form.rfqId);

        if (isMounted) {
          setSelectedRfq(record);
        }
      } catch (loadError) {
        if (isMounted) {
          setError(rfqService.getErrorMessage(loadError, "Failed to load RFQ details for quotation entry"));
          setSelectedRfq(null);
        }
      } finally {
        if (isMounted) {
          setRfqLoading(false);
        }
      }
    }

    loadSelectedRfq();

    return () => {
      isMounted = false;
    };
  }, [canAccessForm, form.rfqId, rfqService]);

  useEffect(() => {
    if (isEdit || !selectedRfq?.id || seededRfqIdRef.current === String(selectedRfq.id)) {
      return;
    }

    const requestedVendorId = searchParams.get("vendorId") || "";
    const invitedVendorIds = new Set((selectedRfq.vendors || []).map((entry) => String(entry.vendorId || entry.id || entry.vendor?.id || "")));
    const nextVendorId = requestedVendorId && invitedVendorIds.has(String(requestedVendorId))
      ? String(requestedVendorId)
      : form.vendorId;

    setForm((prev) => ({
      ...prev,
      vendorId: nextVendorId || (selectedRfq.vendors?.length === 1 ? String(selectedRfq.vendors[0].vendorId || selectedRfq.vendors[0].vendor?.id || "") : prev.vendorId),
      validUntil: prev.validUntil || selectedRfq.validityDate || selectedRfq.deadline || "",
      currency: prev.currency || selectedRfq.currency || "BDT",
      deliveryTerms: prev.deliveryTerms || "",
      paymentTerms: prev.paymentTerms || "",
    }));
    setItems(buildSeedItems(selectedRfq));
    seededRfqIdRef.current = String(selectedRfq.id);
  }, [form.vendorId, isEdit, searchParams, selectedRfq]);

  useEffect(() => {
    if (!selectedRfq) {
      return;
    }

    if (!form.vendorId && vendorOptions.length === 1) {
      setForm((prev) => ({ ...prev, vendorId: String(vendorOptions[0].value) }));
      return;
    }

    if (form.vendorId && vendorOptions.length && !vendorOptions.some((option) => String(option.value) === String(form.vendorId))) {
      setForm((prev) => ({ ...prev, vendorId: "" }));
    }
  }, [form.vendorId, selectedRfq, vendorOptions]);

  useEffect(() => {
    if (!isEdit || !selectedRfq?.items?.length || !items.length) {
      return;
    }

    setItems((prev) => prev.map((item) => {
      const sourceItem = selectedRfq.items.find((entry) => String(entry.id) === String(item.rfqItemId));

      if (!sourceItem) {
        return item;
      }

      return {
        ...item,
        productName: item.productName || getProductLabel(sourceItem.product),
        requestedQty: sourceItem.quantity ? String(sourceItem.quantity) : item.requestedQty,
        uom: item.uom || sourceItem.uom || "",
      };
    }));
  }, [isEdit, items.length, selectedRfq]);

  const quotationMetrics = useMemo(() => {
    return items.reduce((accumulator, item) => {
      const values = calculateItemAmounts(item);

      return {
        subtotal: accumulator.subtotal + values.netAmount,
        taxAmount: accumulator.taxAmount + values.taxAmount,
        grandTotal: accumulator.grandTotal + values.lineTotal,
      };
    }, { subtotal: 0, taxAmount: 0, grandTotal: 0 });
  }, [items]);

  const invitedVendorCount = selectedRfq?.vendors?.length || 0;
  const existingResponseCount = selectedRfq?.responsesReceived || selectedRfq?.quotations?.length || 0;
  const validityCountdown = daysUntil(form.validUntil || selectedRfq?.validityDate || selectedRfq?.deadline || "");
  const readinessChecks = [
    { label: "RFQ selected", ok: Boolean(form.rfqId) },
    { label: "Vendor selected", ok: Boolean(form.vendorId) },
    { label: "Line items loaded", ok: items.length > 0 },
    { label: "Draft editable", ok: canEditDraft },
  ];

  const handleFormChange = (event) => {
    const { name, value } = event.target;

    setForm((prev) => {
      const next = { ...prev, [name]: value };

      if (name === "rfqId") {
        seededRfqIdRef.current = null;
        next.vendorId = "";
      }

      return next;
    });
  };

  const handleItemChange = (index, field, value) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        [field]: value,
      };
      return next;
    });
  };

  const syncRfqSetupSection = async () => {
    if (!canAccessForm) {
      return;
    }

    setRfqOptionsSyncing(true);

    try {
      const nextRfqs = await fetchRfqOptions();
      setRfqs(nextRfqs);

      if (form.rfqId) {
        const nextSelectedRfq = await fetchSelectedRfqRecord(form.rfqId);
        setSelectedRfq(nextSelectedRfq);
        setItems((prev) => mergeItemsFromRfq(nextSelectedRfq, prev));
      }
    } catch (loadError) {
      setError(rfqService.getErrorMessage(loadError, "Failed to refresh quotation setup data"));
    } finally {
      setRfqOptionsSyncing(false);
    }
  };

  const syncRfqScopeSection = async () => {
    if (!canAccessForm || !form.rfqId) {
      return;
    }

    setRfqScopeSyncing(true);

    try {
      const nextSelectedRfq = await fetchSelectedRfqRecord(form.rfqId);
      setSelectedRfq(nextSelectedRfq);
      setItems((prev) => mergeItemsFromRfq(nextSelectedRfq, prev));
    } catch (loadError) {
      setError(rfqService.getErrorMessage(loadError, "Failed to refresh RFQ context"));
    } finally {
      setRfqScopeSyncing(false);
    }
  };

  const handleSave = async (submitAfterSave = false) => {
    if (!canAccessForm) {
      setError(isEdit ? "You do not have permission to update quotations." : "You do not have permission to create quotations.");
      return;
    }

    if (isEdit && !canEditDraft) {
      setError("Only draft quotations can be edited from this workspace.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const record = isEdit
        ? await quotationService.update(id, form, items)
        : await quotationService.create(form, items);

      if (submitAfterSave) {
        await quotationService.submit(record.id);
      }

      toast.success(submitAfterSave ? "Quotation submitted successfully" : isEdit ? "Quotation draft updated" : "Quotation draft created");
      prefetchNavigate(`/quotations`, { source: "workflow-action" });
    } catch (saveError) {
      const message = quotationService.getErrorMessage(saveError, submitAfterSave ? "Failed to submit quotation" : "Failed to save quotation");
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (!canAccessForm) {
    return (
      <ScmAccessScopeNotice
        title="Quotation entry access required"
        message={isEdit
          ? "This account does not have quotation update permission, so the quotation draft form is unavailable."
          : "This account does not have quotation create permission, so the quotation entry form is unavailable."}
      />
    );
  }

  const textareaClass = "min-h-[92px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200";

  return (
    <div>
      <ScmPageHeader
        title={isEdit ? "Edit Vendor Quotation" : "Capture Vendor Quotation"}
        subtitle="Capture the vendor response against a live RFQ with the same procurement workflow and submission rules."
        backLink="/quotations"
      />

      {(error || !canEditDraft) ? (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 shadow-sm dark:border-red-900/50 dark:from-red-950/40 dark:to-rose-950/40">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-300">
            <Icon icon="heroicons:exclamation-circle" width={14} />
          </span>
          <p className="text-sm font-medium text-red-700 dark:text-red-200">
            {error || "Only draft quotations can be edited from this page."}
          </p>
        </div>
      ) : null}

      <div className="mb-5 rounded-[32px] border border-slate-400/80 bg-white px-5 py-5 text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white sm:px-6">
  <div className="flex flex-wrap items-start justify-between gap-4">
    <div className="max-w-3xl">
      <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-slate-500 dark:text-white/45">
        Quotation Workbench
      </p>

      <h2 className="mt-2 text-2xl font-black tracking-tight">
        {selectedVendorLabel ||
          (isEdit
            ? "Adjust the active vendor draft"
            : "Prepare the vendor response package")}
      </h2>

      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-white/65">
        Pick the RFQ scope, lock the vendor, and price each requested line
        without breaking the existing create, update, and submit path.
      </p>
    </div>

    <div className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-white/75">
      {isEdit ? formatStatusLabel(quotationStatus) : "Draft Workspace"}
    </div>
  </div>

  <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    <TopStat
      label="Line Items"
      value={items.length}
      hint="Seeded from the selected RFQ scope."
    />
    <TopStat
      label="Invited Vendors"
      value={invitedVendorCount}
      hint={`${existingResponseCount} quotation responses already captured.`}
    />
    <TopStat
      label="Validity Window"
      value={
        Number.isFinite(validityCountdown)
          ? `${validityCountdown}d`
          : "Open"
      }
      hint={`${formatScopeLabel(
        selectedRfq?.targetVendorCategory
      )} / ${formatScopeLabel(selectedRfq?.targetVendorType)}`}
    />
    <TopStat
      label="Grand Total"
      value={formatCurrency(quotationMetrics.grandTotal)}
      hint="Recalculated live from all priced lines."
    />
  </div>
</div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_340px]">
        <div className="space-y-5">
          <SectionCard
            eyebrow="Setup"
            title="Response scope and commercial window"
            description="Select the RFQ and invited vendor before setting dates and commercial terms."
            action={<RefreshButton onClick={syncRfqSetupSection} syncing={rfqOptionsSyncing} disabled={!canAccessForm || saving} label="Refresh setup" />}
          >
            <div className="grid gap-3 lg:grid-cols-2">
              <div>
                <LabelField htmlFor="rfqId">RFQ</LabelField>
                <SearchableSelect
                  id="rfqId"
                  name="rfqId"
                  placeholder="Select RFQ"
                  options={rfqOptions}
                  value={form.rfqId}
                  onChange={handleFormChange}
                  disabled={isEdit || fieldDisabled}
                />
              </div>
              <div>
                <LabelField htmlFor="vendorId">Vendor</LabelField>
                <SearchableSelect
                  id="vendorId"
                  name="vendorId"
                  placeholder={selectedRfq ? "Select invited vendor" : "Select RFQ first"}
                  options={vendorOptions}
                  value={form.vendorId}
                  onChange={handleFormChange}
                  disabled={!selectedRfq || fieldDisabled}
                />
              </div>
            </div>

            {selectedRfq ? (
              <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/40">
                  <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">RFQ scope</div>
                  <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">{formatScopeLabel(selectedRfq.targetVendorCategory)} / {formatScopeLabel(selectedRfq.targetVendorType)}</div>
                  <div className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">Only invited vendors inside this sourcing scope can be priced from this screen.</div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/40">
                  <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Vendor pool</div>
                  <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">{vendorOptions.length} selectable vendors</div>
                  <div className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{existingResponseCount} responses already exist for this RFQ.</div>
                </div>

                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/80 px-4 py-3 text-sm dark:border-emerald-900/40 dark:bg-emerald-950/20">
                  <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-600 dark:text-emerald-300">Selected vendor</div>
                  <div className="mt-1 font-semibold text-emerald-900 dark:text-emerald-100">{selectedVendorOption?.label || "No vendor selected"}</div>
                  <div className="mt-1 text-xs leading-5 text-emerald-700 dark:text-emerald-200">{selectedVendorOption ? "Pricing will be stored against this invitation only." : "Pick one invited vendor to continue."}</div>
                </div>
              </div>
            ) : null}

            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <div>
                <LabelField htmlFor="quotationDate">Quote Date</LabelField>
                <DatePicker
                  id="quotationDate"
                  name="quotationDate"
                  value={form.quotationDate}
                  onChange={handleFormChange}
                  required
                  disabled={fieldDisabled}
                />
              </div>
              <div>
                <LabelField htmlFor="validUntil">Valid Until</LabelField>
                <DatePicker
                  id="validUntil"
                  name="validUntil"
                  value={form.validUntil}
                  onChange={handleFormChange}
                  min={form.quotationDate || undefined}
                  required
                  disabled={fieldDisabled}
                />
              </div>
              <div>
                <LabelField htmlFor="currency">Currency</LabelField>
                <InputField id="currency" name="currency" value={form.currency} onChange={handleFormChange} maxLength={5} disabled={fieldDisabled} />
              </div>
              <div>
                <LabelField htmlFor="deliveryDays">Lead Time (Days)</LabelField>
                <InputField id="deliveryDays" name="deliveryDays" type="number" min="0" value={form.deliveryDays} onChange={handleFormChange} disabled={fieldDisabled} />
              </div>
              <div>
                <LabelField htmlFor="paymentTermDays">Payment Term Days</LabelField>
                <InputField id="paymentTermDays" name="paymentTermDays" type="number" min="0" value={form.paymentTermDays} onChange={handleFormChange} disabled={fieldDisabled} />
              </div>
            </div>
          </SectionCard>

          <SectionCard
            eyebrow="Commercial"
            title="Terms, logistics, and notes"
            description="Keep the commercial narrative compact so procurement can compare vendors quickly."
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <LabelField htmlFor="paymentTerms">Payment Terms</LabelField>
                <textarea id="paymentTerms" name="paymentTerms" rows={4} value={form.paymentTerms} onChange={handleFormChange} placeholder="Net terms, milestone schedule, banking notes..." className={textareaClass} disabled={fieldDisabled} />
              </div>
              <div>
                <LabelField htmlFor="deliveryTerms">Delivery Terms</LabelField>
                <textarea id="deliveryTerms" name="deliveryTerms" rows={4} value={form.deliveryTerms} onChange={handleFormChange} placeholder="Incoterms, dispatch plan, unloading notes..." className={textareaClass} disabled={fieldDisabled} />
              </div>
              <div>
                <LabelField htmlFor="remarks">Remarks</LabelField>
                <textarea id="remarks" name="remarks" rows={4} value={form.remarks} onChange={handleFormChange} placeholder="Exceptions, packaging notes, supporting comments..." className={textareaClass} disabled={fieldDisabled} />
              </div>
            </div>
          </SectionCard>

          <SectionCard
            eyebrow="Pricing"
            title="Quoted line items"
            description="Each card keeps the requested RFQ scope visible while you price, qualify, and annotate the line."
            action={form.rfqId ? <RefreshButton onClick={syncRfqScopeSection} syncing={rfqScopeSyncing} disabled={saving} label="Refresh scope" /> : null}
          >
            {!form.rfqId ? (
              <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-12 text-center dark:border-slate-700">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">Select an RFQ to load vendor response lines.</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">The invited vendor set and requested items will appear here.</p>
              </div>
            ) : rfqLoading ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Icon icon="heroicons:arrow-path" width={24} className="animate-spin text-emerald-500" />
                <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">Loading RFQ line items...</p>
              </div>
            ) : !items.length ? (
              <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-12 text-center dark:border-slate-700">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">This RFQ does not have items available for quotation entry.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {items.map((item, index) => {
                  const amounts = calculateItemAmounts(item);

                  return (
                    <div key={`${item.rfqItemId || "line"}-${index}`} className="overflow-hidden rounded-[24px] border border-slate-200/80 dark:border-slate-700/80">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3 dark:border-slate-700 dark:bg-slate-900/50">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-100 text-[11px] font-bold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">{index + 1}</span>
                            <h4 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">{item.productName || "Unassigned product"}</h4>
                          </div>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Requested quantity {item.requestedQty || item.quantity || "0"} {item.uom || "units"}</p>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-3">
                          <div className="rounded-2xl bg-white px-3 py-2 text-center shadow-sm dark:bg-slate-800">
                            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Requested</div>
                            <div className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">{item.requestedQty || "0"} {item.uom || ""}</div>
                          </div>
                          <div className="rounded-2xl bg-emerald-50 px-3 py-2 text-center dark:bg-emerald-900/20">
                            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-300">Net</div>
                            <div className="mt-1 text-sm font-bold text-emerald-900 dark:text-emerald-100">{formatCurrency(amounts.netAmount)}</div>
                          </div>
                          <div className="rounded-2xl bg-violet-50 px-3 py-2 text-center dark:bg-violet-900/20">
                            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-700 dark:text-violet-300">Line Total</div>
                            <div className="mt-1 text-sm font-bold text-violet-900 dark:text-violet-100">{formatCurrency(amounts.lineTotal)}</div>
                          </div>
                        </div>
                      </div>

                      <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_220px]">
                        <div className="space-y-3">
                          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            <div>
                              <LabelField htmlFor={`quote-qty-${index}`}>Quoted Qty</LabelField>
                              <InputField id={`quote-qty-${index}`} type="number" min="0.0001" step="0.0001" value={item.quantity} onChange={(event) => handleItemChange(index, "quantity", event.target.value)} disabled={fieldDisabled} />
                            </div>
                            <div>
                              <LabelField htmlFor={`unit-price-${index}`}>Unit Price</LabelField>
                              <InputField id={`unit-price-${index}`} type="number" min="0" step="0.01" value={item.unitPrice} onChange={(event) => handleItemChange(index, "unitPrice", event.target.value)} disabled={fieldDisabled} />
                            </div>
                            <div>
                              <LabelField htmlFor={`discount-pct-${index}`}>Discount %</LabelField>
                              <InputField id={`discount-pct-${index}`} type="number" min="0" max="100" step="0.01" value={item.discountPercent} onChange={(event) => handleItemChange(index, "discountPercent", event.target.value)} disabled={fieldDisabled} />
                            </div>
                            <div>
                              <LabelField htmlFor={`tax-rate-${index}`}>Tax %</LabelField>
                              <InputField id={`tax-rate-${index}`} type="number" min="0" step="0.01" value={item.taxRate} onChange={(event) => handleItemChange(index, "taxRate", event.target.value)} disabled={fieldDisabled} />
                            </div>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-3">
                            <div>
                              <LabelField htmlFor={`brand-${index}`}>Brand</LabelField>
                              <InputField id={`brand-${index}`} value={item.brand} onChange={(event) => handleItemChange(index, "brand", event.target.value)} disabled={fieldDisabled} />
                            </div>
                            <div>
                              <LabelField htmlFor={`origin-${index}`}>Origin</LabelField>
                              <InputField id={`origin-${index}`} value={item.origin} onChange={(event) => handleItemChange(index, "origin", event.target.value)} disabled={fieldDisabled} />
                            </div>
                            <div>
                              <LabelField htmlFor={`lead-time-${index}`}>Lead Time (Days)</LabelField>
                              <InputField id={`lead-time-${index}`} type="number" min="0" value={item.leadTimeDays} onChange={(event) => handleItemChange(index, "leadTimeDays", event.target.value)} disabled={fieldDisabled} />
                            </div>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2">
  <div>
    <LabelField htmlFor={`warranty-days-${index}`}>
      Warranty Days
    </LabelField>

    <InputField
      id={`warranty-days-${index}`}
      type="number"
      min="0"
      value={item.warrantyDays}
      onChange={(event) =>
        handleItemChange(
          index,
          "warrantyDays",
          event.target.value
        )
      }
      disabled={fieldDisabled}
    />
  </div>

  {/* <div>
    <LabelField htmlFor={`warranty-terms-${index}`}>
      Warranty Terms
    </LabelField>

    <textarea
      id={`warranty-terms-${index}`}
      rows={3}
      value={item.warrantyTerms}
      onChange={(event) =>
        handleItemChange(
          index,
          "warrantyTerms",
          event.target.value
        )
      }
      className={textareaClass}
      disabled={fieldDisabled}
    />
  </div> */}
</div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <LabelField htmlFor={`specifications-${index}`}>Specifications</LabelField>
                              <textarea id={`specifications-${index}`} rows={4} value={item.specifications} onChange={(event) => handleItemChange(index, "specifications", event.target.value)} className={textareaClass} disabled={fieldDisabled} />
                            </div>
                            <div>
                              <LabelField htmlFor={`remarks-${index}`}>Line Remarks</LabelField>
                              <textarea id={`remarks-${index}`} rows={4} value={item.remarks} onChange={(event) => handleItemChange(index, "remarks", event.target.value)} className={textareaClass} disabled={fieldDisabled} />
                            </div>
                          </div>
                        </div>

                        <div className="rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-900/60">
                          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">Line Summary</p>
                          <div className="mt-3 space-y-3">
                            <SidebarRow label="Gross amount" value={formatCurrency(amounts.grossAmount)} />
                            <SidebarRow label="Discount" value={formatCurrency(amounts.discountAmount)} muted={amounts.discountAmount === 0} />
                            <SidebarRow label="Net amount" value={formatCurrency(amounts.netAmount)} />
                            <SidebarRow label="Tax amount" value={formatCurrency(amounts.taxAmount)} muted={amounts.taxAmount === 0} />
                            <div className="border-t border-slate-200 pt-3 dark:border-slate-700">
                              <SidebarRow label="Line total" value={formatCurrency(amounts.lineTotal)} />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>

          <div className="sticky bottom-4 z-10 overflow-hidden rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur-sm dark:border-slate-700/60 dark:bg-slate-800/95">
            <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
              <ScmActionButton label="Cancel" variant="secondary" onClick={() => prefetchNavigate("/quotations", { source: "action-button" })} />
              <ScmActionButton
                label={saving ? "Saving..." : isEdit ? "Update Draft" : "Save Draft"}
                variant="secondary"
                onClick={() => handleSave(false)}
                disabled={saving || loading || rfqLoading || !items.length || !canEditDraft}
              />
              <ScmActionButton
                label={saving ? "Submitting..." : "Submit Quotation"}
                variant="primary"
                onClick={() => handleSave(true)}
                disabled={saving || loading || rfqLoading || !items.length || !form.rfqId || !form.vendorId || !canEditDraft}
              />
            </div>
          </div>
        </div>

        <div className="space-y-5 xl:sticky xl:top-6 xl:self-start">
          <SectionCard
            eyebrow="RFQ Context"
            title="Source request snapshot"
            description="Keep the procurement context visible while pricing the response."
            action={form.rfqId ? <RefreshButton onClick={syncRfqScopeSection} syncing={rfqScopeSyncing} disabled={saving} label="Refresh context" /> : null}
          >
            <div className="space-y-3">
              <SidebarRow label="RFQ code" value={selectedRfq?.code || "—"} muted={!selectedRfq?.code} />
              <SidebarRow label="Title" value={selectedRfq?.title || "—"} muted={!selectedRfq?.title} />
              <SidebarRow label="Status" value={formatStatusLabel(selectedRfq?.status || "draft")} muted={!selectedRfq?.status} />
              <SidebarRow label="Deadline" value={formatDateLabel(selectedRfq?.validityDate || selectedRfq?.deadline || selectedRfq?.dueDate)} muted={!selectedRfq} />
              <SidebarRow label="Source PR" value={selectedRfq?.sourcePR || "—"} muted={!selectedRfq?.sourcePR} />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-sky-50 px-3 py-3 text-center dark:bg-sky-900/20">
                <div className="text-lg font-black text-sky-700 dark:text-sky-300">{invitedVendorCount}</div>
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-sky-700/75 dark:text-sky-300/75">Invited</div>
              </div>
              <div className="rounded-2xl bg-emerald-50 px-3 py-3 text-center dark:bg-emerald-900/20">
                <div className="text-lg font-black text-emerald-700 dark:text-emerald-300">{existingResponseCount}</div>
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-700/75 dark:text-emerald-300/75">Captured</div>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            eyebrow="Vendor Lane"
            title="Response readiness"
            description="Selection health and submission prerequisites for the current response."
          >
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
              <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">Selected Vendor</div>
              <div className="mt-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                {selectedVendorLabel || <span className="font-medium text-slate-500 dark:text-slate-400">Choose an invited vendor</span>}
              </div>
            </div>

            {selectedRfq && !vendorOptions.length && !form.vendorId ? (
              <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200">
                All invited vendors already have quotations captured for this RFQ.
              </div>
            ) : null}

            <div className="mt-4 space-y-3">
              {readinessChecks.map((entry) => (
                <div key={entry.label} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 px-3 py-2.5 dark:border-slate-700/80">
                  <span className="text-sm text-slate-600 dark:text-slate-300">{entry.label}</span>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${entry.ok ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300" : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300"}`}>
                    <Icon icon={entry.ok ? "heroicons:check" : "heroicons:minus"} width={12} />
                    {entry.ok ? "Ready" : "Pending"}
                  </span>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            eyebrow="Totals"
            title="Commercial summary"
            description="The sidebar mirrors the final commercial output as each line changes."
          >
            <div className="space-y-3">
              <div className="rounded-2xl bg-emerald-50 px-3 py-3 dark:bg-emerald-900/20">
                <SidebarRow label="Subtotal" value={formatCurrency(quotationMetrics.subtotal)} />
              </div>
              <div className="rounded-2xl bg-sky-50 px-3 py-3 dark:bg-sky-900/20">
                <SidebarRow label="Tax amount" value={formatCurrency(quotationMetrics.taxAmount)} muted={quotationMetrics.taxAmount === 0} />
              </div>
              <div className="rounded-2xl bg-slate-900 px-3 py-3 dark:bg-slate-950">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-sm text-white/70">Grand total</span>
                  <span className="text-right text-base font-black text-white">{formatCurrency(quotationMetrics.grandTotal)}</span>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200/80 px-3 py-3 dark:border-slate-700/80">
                <SidebarRow label="Quote date" value={formatDateLabel(form.quotationDate)} />
                <div className="mt-3">
                  <SidebarRow label="Valid until" value={formatDateLabel(form.validUntil)} muted={!form.validUntil} />
                </div>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}