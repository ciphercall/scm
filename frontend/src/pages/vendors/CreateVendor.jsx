import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  CityPicker,
  CountryPicker,
  DistrictPicker,
  ScmPageHeader,
  ScmSearchableSelect,
} from "@/components/scm";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import VendorService from "@/services/VendorService";
import ZoneService from "@/services/ZoneService";
import LocationService from "@/services/LocationService";
import { createDraftItem } from "@/helpers/draftItemKeys";
import { formatProductOptionLabel } from "@/utils/scmProduct";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";

import { todayDate } from "@/utils/dateOnly";

const vendorService = new VendorService();
const zoneService = new ZoneService();
const locationService = new LocationService();

const FORM_CONTROL_CLASS =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const FORM_CONTROL_WARN_CLASS =
  "h-[30px] w-full rounded border border-amber-400 bg-amber-50 px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-amber-500 focus:border-amber-500 focus:ring-1 focus:ring-amber-400 dark:border-amber-500/60 dark:bg-amber-900/20 dark:text-gray-50";
const TEXTAREA_CLASS =
  "min-h-[72px] w-full rounded border border-gray-300 bg-white px-3 py-2 text-xs outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

// ─── Phone validation ──────────────────────────────────────────────────────────
// Bangladesh: starts with +880 or 01, 11 digits local (01XXXXXXXXX)
// Foreign: basic international format +[country][number]
const BD_PHONE_RE = /^(?:\+880|880)?0?1[3-9]\d{8}$/;
const FOREIGN_PHONE_RE = /^\+?[1-9]\d{6,14}$/;

function validatePhone(phone, isForeign) {
  if (!phone) return null;
  const clean = phone.replace(/[\s\-()]/g, "");
  if (isForeign) {
    return FOREIGN_PHONE_RE.test(clean) ? null : "Enter a valid international number (e.g. +1-800-555-0199)";
  }
  return BD_PHONE_RE.test(clean) ? null : "Enter a valid Bangladeshi number (e.g. 01712345678)";
}

// ─── Options ──────────────────────────────────────────────────────────────────
const VENDOR_CATEGORY_OPTIONS = [
  { value: "local", label: "Local vendor" },
  { value: "fixed", label: "Fixed vendor" },
  { value: "foreign", label: "Foreign vendor" },
];
const VENDOR_TYPE_OPTIONS = [
  { value: "manufacturer", label: "Manufacturer" },
  { value: "reseller", label: "Reseller" },
];
const RISK_LEVEL_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];
const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "suspended", label: "Suspended" },
  { value: "blacklisted", label: "Blacklisted" },
];
const CONTACT_ROLE_OPTIONS = [
  { value: "sales", label: "Sales" },
  { value: "accounts", label: "Accounts" },
  { value: "manager", label: "Manager" },
  { value: "support", label: "Support" },
  { value: "owner", label: "Owner" },
];
const VENDOR_GROUP_OPTIONS = [
  { value: "manufacturer", label: "Manufacturer" },
  { value: "reseller", label: "Reseller" },
];
const CAPABILITY_LEVEL_OPTIONS = [
  { value: "standard", label: "Standard" },
  { value: "premium", label: "Premium" },
  { value: "strategic", label: "Strategic" },
];

// ─── Section defaults (used by CollapsibleSection's per-section reset) ───────
const DEFAULT_VENDOR_FORM = {
  company_id: "",
  legal_name: "",
  display_name: "",
  phone: "",
  email: "",
  vendor_category: "local",
  vendor_type: "reseller",
  tin_no: "",
  vat_no: "",
  bin_no: "",
  trade_license_no: "",
  credit_limit: "",
  opening_balance: "",
  payment_term_days: 0,
  default_currency: "BDT",
  status: "active",
  risk_level: "medium",
  search_text: "",
};

const DEFAULT_VENDOR_INFO = {
  contact_name: "",
  role: "sales",
  alt_phone: "",
  bank_name: "",
  branch_name: "",
  account_name: "",
  account_no: "",
  routing_no: "",
  swift_code: "",
  address_line1: "",
  address_line2: "",
  city: "",
  district: "",
  postal_code: "",
  country_code: "BD",
  zone: "",
};

// Field keys owned by each collapsible section that shares `vendorInfo` state
const CONTACT_INFO_FIELDS = [
  "contact_name", "role", "alt_phone",
  "address_line1", "address_line2", "country_code", "zone", "district", "city", "postal_code",
];
const BANKING_INFO_FIELDS = [
  "bank_name", "branch_name", "account_name", "account_no", "routing_no", "swift_code",
];

const DEFAULT_CAPABILITY = {
  category_id: [],
  product_id: [],
  vendor_group: "",
  capability_level: "standard",
  default_lead_days: 0,
  moq: 0,
};

const DEFAULT_CONTRACT = {
  contract_no: "",
  start_date: "",
  end_date: "",
  terms: "",
  sla: "",
  items: [],
};

const emptyContractItem = { product_id: "", contract_price: 0, rebate: "" };

const createVendorContractItem = (overrides = {}) =>
  createDraftItem(emptyContractItem, overrides, {
    prefix: "vendor-contract-item",
    stableFields: ["id", "product_id"],
  });

function today() {
  return todayDate();
}

function hasMeaningfulValue(value) {
  if (Array.isArray(value)) return value.some(hasMeaningfulValue);
  if (value && typeof value === "object")
    return Object.values(value).some(hasMeaningfulValue);
  if (typeof value === "number") return value !== 0;
  if (typeof value === "boolean") return value;
  return value !== undefined && value !== null && value !== "";
}

// ─── Tooltip ──────────────────────────────────────────────────────────────────
function Tooltip({ text, children }) {
  const [show, setShow] = useState(false);
  const ref = useRef(null);
  return (
    <span className="relative inline-flex items-center" ref={ref}>
      <span
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        onFocus={() => setShow(true)}
        onBlur={() => setShow(false)}
        className="ml-1 inline-flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full bg-slate-300 text-[9px] font-bold text-slate-700 dark:bg-slate-600 dark:text-slate-200"
        tabIndex={0}
        aria-label={text}
      >
        i
      </span>
      {show && (
        <span className="absolute bottom-full left-1/2 z-50 mb-1.5 w-56 -translate-x-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] leading-relaxed text-slate-700 shadow-xl dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {text}
          <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-white dark:border-t-slate-800" />
        </span>
      )}
    </span>
  );
}

// ─── Required field hint (soft – no error, just a nudge) ──────────────────────
function RequiredHint({ show, fieldLabel }) {
  if (!show) return null;
  return (
    <p className="mt-0.5 flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400">
      <span>⚠</span>
      <span>{fieldLabel} is required to save this vendor.</span>
    </p>
  );
}

// ─── FieldGroup ───────────────────────────────────────────────────────────────
function FieldGroup({
  label,
  required = false,
  tooltip,
  children,
  className = "",
  hintLabel,
  showHint = false,
}) {
  return (
    <div className={className}>
      <label className="mb-1 flex items-center gap-0.5 pb-0.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
        {label}
        {required && (
          <span className="ml-0.5 text-rose-500" aria-hidden="true">
            *
          </span>
        )}
        {tooltip && <Tooltip text={tooltip} />}
      </label>
      {children}
      <RequiredHint show={showHint && required} fieldLabel={hintLabel || label} />
    </div>
  );
}

// ─── Collapsible section ───────────────────────────────────────────────────────
function CollapsibleSection({
  title,
  subtitle,
  badge,
  badgeTone = "slate",
  defaultOpen = true,
  onReset,
  resetLabel = "Reset this section",
  resetConfirm = "Reset this section back to its default values? Unsaved changes here will be lost.",
  children,
}) {
  const [open, setOpen] = useState(defaultOpen);
  const badgeTones = {
    slate: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
    emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
    rose: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  };

  const handleReset = (e) => {
    e.stopPropagation();
    if (!onReset) return;
    if (resetConfirm && !window.confirm(resetConfirm)) return;
    onReset();
  };

  return (
    <div className="overflow-hidden rounded-[20px] border border-slate-200/80 bg-white/95 shadow-[0_8px_30px_-20px_rgba(15,23,42,0.25)] dark:border-slate-700/80 dark:bg-slate-900/90">
      <div className="flex w-full items-center gap-2 px-5 py-4">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center justify-between gap-4 text-left"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                {title}
              </h3>
              {badge != null && (
                <span
                  className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeTones[badgeTone]}`}
                >
                  {badge}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
          <span
            className={`flex-shrink-0 text-slate-400 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path
                d="M4 6l4 4 4-4"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </button>

        {onReset && (
          <button
            type="button"
            onClick={handleReset}
            aria-label={resetLabel}
            title={resetLabel}
            className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
              <path
                d="M13.65 2.35A6.5 6.5 0 1 0 15 8h-1.5a5 5 0 1 1-1.46-3.54L10 6.5h5v-5l-1.35 1.85Z"
                fill="currentColor"
              />
            </svg>
          </button>
        )}
      </div>
      {open && <div className="border-t border-slate-100 px-5 py-5 dark:border-slate-800">{children}</div>}
    </div>
  );
}

// ─── Summary card ──────────────────────────────────────────────────────────────
function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate: "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald: "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber: "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
  };
  return (
    <div className={`rounded-3xl border px-4 py-4 shadow-sm ${toneClasses[tone] || toneClasses.slate}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{value}</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
    </div>
  );
}

function getRiskTone(level) {
  if (level === "low") return "emerald";
  if (level === "high") return "amber";
  return "slate";
}

// ─── Inline duplicate field banner (works for name, phone, email, tax fields) ─
// fieldLabel : human-readable label shown in the message
// suggestions: rename chips — only relevant for name fields, pass [] for others
function DuplicateFieldBanner({ show, fieldLabel, suggestions = [], onDismiss, onApply }) {
  if (!show) return null;
  const isNameField = suggestions.length > 0;
  return (
    <div className="mt-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] dark:border-amber-500/30 dark:bg-amber-900/20">
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold text-amber-800 dark:text-amber-300">
          ⚠ This {fieldLabel} is already registered to another vendor —
          see their details in the side panel →
        </p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="flex-shrink-0 text-amber-400 hover:text-amber-700 dark:hover:text-amber-200"
        >
          ✕
        </button>
      </div>
      {isNameField && (
        <div className="mt-1.5">
          <p className="text-[10px] text-amber-700 dark:text-amber-400">Try a unique name:</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onApply(s)}
                className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-medium text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/30 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────
export default function CreateVendor() {
  const { id } = useParams();
  const isUpdateMode = Boolean(id);
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const authorizationService = useMemo(() => new AuthorizationService(), []);

  // ── Section open/closed state ──
  const [sectionsOpen, setSectionsOpen] = useState({
    basic: true,
    contact: false,
    capability: false,
    contract: false,
  });

  // ── Show-hints flag: only becomes true after a failed save attempt ──
  const [showHints, setShowHints] = useState(false);

  // ── Capability multi-select ──
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);

  const handleCategorySelect = (id) => {
    if (!id) return;
    const categoryId = String(id);
    if (!selectedCategories.includes(categoryId)) {
      setSelectedCategories((prev) => [...prev, categoryId]);
    }
  };
  const handleProductSelect = (id) => {
    if (!id) return;
    const productId = String(id);
    if (!selectedProducts.includes(productId)) {
      setSelectedProducts((prev) => [...prev, productId]);
    }
  };
  const removeCategory = (id) =>
    setSelectedCategories((prev) => prev.filter((item) => item !== id));
  const removeProduct = (id) =>
    setSelectedProducts((prev) => prev.filter((item) => item !== id));

  const canOperate = isUpdateMode
    ? authorizationService.canRender([permissions.vendor.update], user?.permissions || [])
    : authorizationService.canRender([permissions.vendor.create], user?.permissions || []);
  const canCreate = authorizationService.canRender([permissions.vendor.create], user?.permissions || []);
  const canManageFinancial = authorizationService.canRender([permissions.vendor.financial], user?.permissions || []);

  const { companiesData, categoryData, productData, fetchData } = useGlobalData();
  const [loading, setLoading] = useState(isUpdateMode);

  useEffect(() => {
    if (companiesData.length === 0) fetchData("companies");
    if (categoryData.length === 0) fetchData("categories");
    if (productData.length === 0) fetchData("products");
  }, []);

  const companyOptions = useMemo(
    () => companiesData.map((c) => ({ value: String(c.value ?? c.id), label: c.label ?? c.name })),
    [companiesData],
  );
  const categoryOptions = useMemo(
    () => categoryData.map((c) => ({ value: String(c.value ?? c.id), label: c.label ?? c.name })),
    [categoryData],
  );
  const allProductOptions = useMemo(
    () =>
      productData.map((p) => ({
        value: String(p.value ?? p.id),
        label:
          p.productName || p.name
            ? formatProductOptionLabel(p, { codeFirst: true, separator: " - " })
            : (p.label ?? `Product ${p.value ?? p.id}`),
        categoryId: String(p.categoryId ?? p.category?.id ?? ""),
      })),
    [productData],
  );
  const availableCategoryOptions = useMemo(
    () =>
      categoryOptions.filter(
        (option) => !selectedCategories.includes(String(option.value)),
      ),
    [categoryOptions, selectedCategories],
  );
  const availableProductOptions = useMemo(
    () =>
      allProductOptions.filter(
        (option) => !selectedProducts.includes(String(option.value)),
      ),
    [allProductOptions, selectedProducts],
  );

  const [saving, setSaving] = useState(false);

  // ── Vendor form ──
  const [vendorForm, setVendorForm] = useState({
    company_id: "",
    legal_name: "",
    display_name: "",
    phone: "",
    email: "",
    vendor_category: "local",
    vendor_type: "reseller",
    tin_no: "",
    vat_no: "",
    bin_no: "",
    trade_license_no: "",
    credit_limit: "",
    opening_balance: "",
    payment_term_days: 0,
    default_currency: "BDT",
    status: "active",
    risk_level: "medium",
    search_text: "",
  });

  // Opening balance is set-once: editable only while the stored value is 0.
  const [openingBalanceLocked, setOpeningBalanceLocked] = useState(false);

  // ── Same-name checkbox ──
  const [displaySameAsLegal, setDisplaySameAsLegal] = useState(false);
  const [contactNameSameAsLegal, setContactNameSameAsLegal] = useState(true);

  // ── Duplicate field check ──────────────────────────────────────────────────────
  // Calls GET /api/vendors/check-duplicate?field=<field>&value=<value>&exclude_id=<id>
  // The endpoint does an exact match on the requested column and returns the
  // matching vendor's full profile, or { exists: false, vendor: null }.
  // Supported fields: legal_name, display_name, phone, email,
  //                   tin_no, vat_no, bin_no, trade_license_no
  //
  // duplicateInfo: { field: string, vendor: VendorObject } | null
  const [duplicateInfo, setDuplicateInfo] = useState(null);
  const [nameCheckLoading, setNameCheckLoading] = useState(false);
  const fieldCheckDebounce = useRef(null);

  const CHECKED_FIELDS = useMemo(() => new Set([
    "legal_name", "display_name",
    "phone", "email",
    "tin_no", "vat_no", "bin_no", "trade_license_no",
  ]), []);

  const checkFieldUniqueness = useCallback(
    (value, field) => {
      clearTimeout(fieldCheckDebounce.current);
      // Clear any stale result for this field the moment the user retypes
      setDuplicateInfo((prev) => (prev?.field === field ? null : prev));
      const trimmed = (value || "").trim();
      if (!CHECKED_FIELDS.has(field) || trimmed.length < 2) return;

      fieldCheckDebounce.current = setTimeout(async () => {
        setNameCheckLoading(true);
        try {
          // Single dedicated endpoint — exact match, returns full vendor profile
          const res = await vendorService.checkDuplicate({
            field,
            value:      trimmed,
            exclude_id: id || null,
          });

          if (res?.exists && res?.vendor) {
            setDuplicateInfo({ field, vendor: res.vendor });
          } else {
            setDuplicateInfo((prev) => (prev?.field === field ? null : prev));
          }
        } catch (_) {
          // silently fail — never block the form on a network error
        } finally {
          setNameCheckLoading(false);
        }
      }, 500);
    },
    [id, CHECKED_FIELDS],
  );

  // Build rename suggestions (only relevant for name fields)
const buildSuggestions = useCallback(
  (name) => {
    const catLabel =
      categoryData.find((c) =>
        selectedCategories.includes(String(c.value ?? c.id))
      )?.label || "";

    const catShort = catLabel ? catLabel.split(/\s+/)[0] : "";

    return [
      catShort ? `${name} (${catShort})` : null,
      `${name} BD`,
      `${name} Group`,
      `${name} Ltd`,
    ].filter(Boolean);
  },
  [categoryData, selectedCategories],
);

  // Human-readable label for each field shown in the inline banner
  const FIELD_LABELS = {
    legal_name:       "Legal name",
    display_name:     "Display name",
    phone:            "Phone number",
    email:            "Email address",
    tin_no:           "TIN No.",
    vat_no:           "VAT No.",
    bin_no:           "BIN No.",
    trade_license_no: "Trade license No.",
  };

  // ── Contact/bank info ──
  const [vendorInfo, setVendorInfo] = useState({
    contact_name: "",
    role: "sales",
    alt_phone: "",
    bank_name: "",
    branch_name: "",
    account_name: "",
    account_no: "",
    routing_no: "",
    swift_code: "",
    address_line1: "",
    address_line2: "",
    city: "",
    district: "",
    postal_code: "",
    country_code: "BD",
    zone: "",
  });

  // SCM zones (DB) for BD address cascade → district includeIds
  const [zoneOptions, setZoneOptions] = useState([]);
  const [selectedDistrictId, setSelectedDistrictId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function loadZones() {
      try {
        const zones = await zoneService.getAll();
        const list = Array.isArray(zones) ? zones : [];
        if (cancelled) return;
        setZoneOptions(
          list.map((z) => ({
            value: z.zoneName,
            label: z.zoneName,
            districtIds: (z.districts || []).map((d) => d.id),
          })),
        );
      } catch {
        if (!cancelled) setZoneOptions([]);
      }
    }
    loadZones();
    return () => {
      cancelled = true;
    };
  }, []);

  // ── Capability ──
  const [capability, setCapability] = useState({
    category_id: [],
    product_id: [],
    vendor_group: "",
    capability_level: "standard",
    default_lead_days: 0,
    moq: 0,
  });

  // ── Contract ──
  // NOTE: no company_id here on purpose — the vendor's company is chosen once
  // in "Basic vendor information" and inherited everywhere else. The backend
  // (VendorService::syncVendorContracts) already falls back to the vendor's
  // own company_id when the contract row doesn't send one.
  const [contract, setContract] = useState({
    contract_no: "",
    start_date: "",
    end_date: "",
    terms: "",
    sla: "",
    items: [],
  });

  const capabilityProductOptions = useMemo(() => {
    if (!capability.category_id) return allProductOptions;
    return allProductOptions.filter((p) => p.categoryId === String(capability.category_id));
  }, [capability.category_id, allProductOptions]);

  const isForeignVendor = vendorForm.vendor_category === "foreign";
  const isFixedVendor = vendorForm.vendor_category === "fixed";
  const requiresFixed = isFixedVendor || isForeignVendor;

  // Phone validation
  const phoneError = validatePhone(vendorForm.phone, isForeignVendor);

  // Fixed vendor missing field check
  // const fixedVendorMissingFields = useMemo(() => {
  //   if (!requiresFixed) return [];
  //   const missing = [];
  //   if (!vendorForm.phone) missing.push("phone");
  //   if (!vendorForm.email) missing.push("email");
  //   if (!vendorForm.tin_no) missing.push("TIN No.");
  //   if (!vendorForm.trade_license_no) missing.push("trade license");
  //   if (!vendorForm.payment_term_days) missing.push("payment terms");
  //   if (!vendorForm.default_currency) missing.push("default currency");
  //   if (!vendorInfo.contact_name) missing.push("contact name");
  //   if (!vendorInfo.bank_name) missing.push("bank name");
  //   if (!vendorInfo.account_name) missing.push("account name");
  //   if (!vendorInfo.account_no) missing.push("account No.");
  //   if (!vendorInfo.address_line1) missing.push("address");
  //   if (!vendorInfo.city) missing.push("city");
  //   if (!vendorInfo.country_code) missing.push("country");
  //   return missing;
  // }, [requiresFixed, vendorForm, vendorInfo]);


  const missingInfoFields = useMemo(() => {
  const missing = [];

  // Always required for ALL vendor categories
  // if (!vendorInfo.bank_name)    missing.push("bank name");
  // if (!vendorInfo.account_name) missing.push("account name");
  // if (!vendorInfo.account_no)   missing.push("account No.");
  // if (!vendorInfo.contact_name) missing.push("contact name");
  // Alt phone is always optional/nullable — no check here.

  // Only required for fixed / foreign
  if (requiresFixed && !isUpdateMode) {
    if (!vendorForm.phone)            missing.push("phone");
    if (!vendorForm.email)            missing.push("email");
    if (!vendorForm.tin_no)           missing.push("TIN No.");
    if (!vendorForm.trade_license_no) missing.push("trade license");
    if (!vendorForm.payment_term_days) missing.push("payment terms");
    if (!vendorForm.default_currency) missing.push("default currency");
    if (!vendorInfo.address_line1)    missing.push("address");
    if (!vendorInfo.city)             missing.push("city");
    if (!vendorInfo.country_code)     missing.push("country");
  }

  return missing;
}, [requiresFixed, vendorForm, vendorInfo]);

  // Helpers
  const updateVendor = (key, value) => {
    setVendorForm((prev) => {
      const next = { ...prev, [key]: value };
      // If legal name changes and displaySameAsLegal, mirror it
      if (key === "legal_name" && displaySameAsLegal) {
        next.display_name = value;
      }
      return next;
    });

    // If legal name changes and contactNameSameAsLegal, mirror it into contact name
    if (key === "legal_name" && contactNameSameAsLegal) {
      setVendorInfo((prev) => ({ ...prev, contact_name: value }));
    }

    // Check uniqueness for all tracked fields
    const UNIQUENESS_FIELDS = [
      "legal_name", "display_name", "phone", "email",
      "tin_no", "vat_no", "bin_no", "trade_license_no",
    ];
    if (UNIQUENESS_FIELDS.includes(key)) checkFieldUniqueness(value, key);
    if (key === "vendor_category") {
      // Update currency default
      setVendorForm((prev) => ({
        ...prev,
        [key]: value,
        default_currency: value === "foreign" ? "" : "BDT",
      }));
      return; // already handled above
    }
    if (key === "vendor_type") {
      setCapability((prev) => ({
        ...prev,
        vendor_group: prev.category_id || prev.product_id || prev.vendor_group
          ? value || prev.vendor_group
          : prev.vendor_group,
      }));
    }
  };

  const updateInfo = (key, value) => setVendorInfo((prev) => ({ ...prev, [key]: value }));

  // Location dropdowns cascade for BD: Zone (SCM) → District → City (upazila).
  const isBDAddress = vendorInfo.country_code === "BD";

  const selectedZoneOption = useMemo(
    () => zoneOptions.find((z) => z.value === vendorInfo.zone) || null,
    [zoneOptions, vendorInfo.zone],
  );

  const districtIncludeIds = useMemo(() => {
    if (!selectedZoneOption?.districtIds?.length) {
      return null;
    }
    return selectedZoneOption.districtIds;
  }, [selectedZoneOption]);

  const handleCountryChange = (option) => {
    const next = option?.value || "BD";
    setVendorInfo((prev) => ({
      ...prev,
      country_code: next,
      ...(next !== "BD" ? { zone: "", district: "", city: "" } : {}),
    }));
    if (next !== "BD") {
      setSelectedDistrictId(null);
    }
  };

  const handleZoneChange = (val) => {
    const nextZone = val || "";
    setVendorInfo((prev) => ({
      ...prev,
      zone: nextZone,
      district: "",
      city: "",
    }));
    setSelectedDistrictId(null);
  };

  const handleDistrictChange = (option) => {
    const nextId = option?.value ?? null;
    const nextName = option?.label || "";
    setSelectedDistrictId(nextId);
    setVendorInfo((prev) => ({
      ...prev,
      district: nextName,
      city: "",
    }));
  };

  const handleCityChange = (option) => {
    setVendorInfo((prev) => ({
      ...prev,
      city: option?.label || "",
    }));
  };

  const updateCapability = (key, value) => {
    setCapability((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "category_id" && prev.product_id) {
        const valid = productData.some(
          (p) => String(p.value ?? p.id) === String(prev.product_id) && String(p.categoryId) === String(value),
        );
        if (!valid) next.product_id = "";
      }
      return next;
    });
  };

  const updateContract = (key, value) => setContract((prev) => ({ ...prev, [key]: value }));

  // ── Per-section reset handlers (used by each CollapsibleSection's reloader) ──
  const resetBasicInfoSection = useCallback(() => {
    setVendorForm(DEFAULT_VENDOR_FORM);
    setSelectedCategories([]);
    setSelectedProducts([]);
    setDisplaySameAsLegal(false);
    setDuplicateInfo(null);
  }, []);

  const resetContactSection = useCallback(() => {
    setVendorInfo((prev) => {
      const next = { ...prev };
      CONTACT_INFO_FIELDS.forEach((key) => {
        next[key] = DEFAULT_VENDOR_INFO[key];
      });
      next.contact_name = vendorForm.legal_name;
      return next;
    });
    setSelectedDistrictId(null);
    setContactNameSameAsLegal(true);
  }, [vendorForm.legal_name]);

  const resetBankingSection = useCallback(() => {
    setVendorInfo((prev) => {
      const next = { ...prev };
      BANKING_INFO_FIELDS.forEach((key) => {
        next[key] = DEFAULT_VENDOR_INFO[key];
      });
      return next;
    });
  }, []);

  const resetCapabilitySection = useCallback(() => {
    setCapability(DEFAULT_CAPABILITY);
  }, []);

  const resetContractSection = useCallback(() => {
    setContract(DEFAULT_CONTRACT);
  }, []);

  const updateContractItem = (index, key, value) =>
    setContract((prev) => {
      const items = [...prev.items];
      items[index] = { ...items[index], [key]: value };
      return { ...prev, items };
    });

  const addContractItem = () =>
    setContract((prev) => ({ ...prev, items: [...prev.items, createVendorContractItem()] }));

  const removeContractItem = (index) => {
    const targetKey = contract.items[index]?.clientKey;
    setContract((prev) => ({ ...prev, items: prev.items.filter((item) => item.clientKey !== targetKey) }));
  };

  // Handle same-as checkbox
  const handleDisplaySameAsLegal = (checked) => {
    setDisplaySameAsLegal(checked);
    if (checked) {
      setVendorForm((prev) => ({ ...prev, display_name: prev.legal_name }));
    }
  };

  const handleContactNameSameAsLegal = (checked) => {
    setContactNameSameAsLegal(checked);
    if (checked) {
      setVendorInfo((prev) => ({ ...prev, contact_name: vendorForm.legal_name }));
    }
  };

  // Summary
  const selectedCompanyName =
    companyOptions.find((o) => o.value === String(vendorForm.company_id))?.label || "Not selected";

  const contractItemCount = contract.items.length;

  const sectionCount = [
    vendorForm.legal_name ? 1 : 0,
    hasMeaningfulValue({ contact_name: vendorInfo.contact_name, bank_name: vendorInfo.bank_name }) ? 1 : 0,
    hasMeaningfulValue({ category_id: capability.category_id }) ? 1 : 0,
    hasMeaningfulValue({ contract_no: contract.contract_no }) ? 1 : 0,
  ].reduce((a, b) => a + b, 0);

  // Load update data
  useEffect(() => {
    if (!isUpdateMode) return;
    (async () => {
      try {
        const data = await vendorService.getOne(id);
        setVendorForm({
          company_id: String(data.company?.id || ""),
          legal_name: data.legal_name || "",
          display_name: data.display_name || "",
          phone: data.phone || "",
          email: data.email || "",
          vendor_category: data.vendor_category || "local",
          vendor_type: data.vendor_type || "reseller",
          tin_no: data.tin_no || "",
          vat_no: data.vat_no || "",
          bin_no: data.bin_no || "",
          trade_license_no: data.trade_license_no || "",
          credit_limit: data.credit_limit || "",
          opening_balance: data.opening_balance ?? data.openingBalance ?? "",
          payment_term_days: data.payment_term_days || 0,
          default_currency: data.default_currency || "BDT",
          status: data.status || "active",
          risk_level: ["low", "medium", "high"].includes(String(data.risk_level || "").trim().toLowerCase())
            ? String(data.risk_level).trim().toLowerCase()
            : "medium",
          search_text: data.search_text || "",
        });
        setOpeningBalanceLocked(
          Number(data.opening_balance ?? data.openingBalance ?? 0) !== 0,
        );

        const info = data.defaultInfo || {};
        const bank = data.bankDetails || {};
        const loadedCountry = info.country_code || "BD";
        setContactNameSameAsLegal(
          !info.contact_name || info.contact_name === (data.legal_name || ""),
        );
        setVendorInfo({
          contact_name: info.contact_name || data.legal_name || "",
          role: info.role || "sales",
          alt_phone: info.alt_phone || "",
          bank_name: bank.bank_name || "",
          branch_name: bank.branch_name || "",
          account_name: bank.account_name || "",
          account_no: bank.account_no || "",
          routing_no: bank.routing_no || "",
          swift_code: bank.swift_code || "",
          address_line1: info.address_line1 || "",
          address_line2: info.address_line2 || "",
          city: info.city || "",
          district: info.district || "",
          zone: info.zone || "",
          postal_code: info.postal_code || "",
          country_code: loadedCountry,
        });

        // Resolve district id so CityPicker can load upazilas for BD edits.
        if (loadedCountry === "BD" && info.district) {
          try {
            const districts = await locationService.getDistricts();
            const match = (districts || []).find(
              (d) =>
                String(d?.name || "").toLowerCase()
                === String(info.district).toLowerCase(),
            );
            setSelectedDistrictId(match?.id ?? null);
          } catch {
            setSelectedDistrictId(null);
          }
        } else {
          setSelectedDistrictId(null);
        }

        const cap = data.capability || {};
        const categoryIds = Array.isArray(cap.category_ids) && cap.category_ids.length > 0
          ? cap.category_ids
          : (cap.category_id ? [cap.category_id] : []);
        const productIds = Array.isArray(cap.product_ids) && cap.product_ids.length > 0
          ? cap.product_ids
          : (cap.product_id ? [cap.product_id] : []);

        setSelectedCategories(categoryIds.map((catId) => String(catId)));
        setSelectedProducts(productIds.map((prodId) => String(prodId)));
        setCapability({
          category_id: cap.category_id || "",
          product_id: cap.product_id || "",
          vendor_group: cap.vendor_group || "",
          capability_level: cap.capability_level || "standard",
          default_lead_days: cap.default_lead_days || 0,
          moq: Number(cap.moq || 0),
        });

        const contractData = data.contracts || {};
        setContract({
          id: contractData.id || null,
          contract_no: contractData.contract_no || "",
          start_date: contractData.start_date || "",
          end_date: contractData.end_date || "",
          terms: contractData.terms ? JSON.stringify(contractData.terms) : "",
          sla: contractData.sla ? JSON.stringify(contractData.sla) : "",
          items: (contractData.items || []).map(createVendorContractItem),
        });
      } catch (_) {
        toast.error("Failed to load vendor data.");
      } finally {
        setLoading(false);
      }
    })();
  }, [isUpdateMode, id]);

  // ── Submit ──
  async function handleSubmit() {
    if (!canOperate) { toast.error("You do not have permission."); return; }
    if (!isUpdateMode && !canCreate) { toast.error("You do not have permission to create vendors."); return; }

    if (!vendorForm.legal_name || !vendorForm.display_name || !vendorForm.company_id) {
      setShowHints(true);
      setSectionsOpen((prev) => ({ ...prev, basic: true }));
      toast.error("Legal name, display name, and company are required.");
      return;
    }
    if (!isUpdateMode && selectedCategories.length === 0) {
      setShowHints(true);
      setSectionsOpen((prev) => ({ ...prev, basic: true }));
      toast.error("Vendor categories are required.");
      return;
    }

    if (phoneError) {
      setShowHints(true);
      setSectionsOpen((prev) => ({ ...prev, basic: true }));
      toast.error("Please enter a valid phone number.");
      return;
    }

    // if (requiresFixed && fixedVendorMissingFields.length > 0) {
    //   setShowHints(true);
    //   setSectionsOpen((prev) => ({ ...prev, basic: true, contact: true }));
    //   toast.warn(
    //     `Please fill in required fields: ${fixedVendorMissingFields.slice(0, 4).join(", ")}${fixedVendorMissingFields.length > 4 ? " and more" : ""}.`,
    //   );
    //   return;
    // }

    if (missingInfoFields.length > 0) {
  setShowHints(true);
  setSectionsOpen((prev) => ({ ...prev, basic: true, contact: true }));
  toast.warn(
    `Please fill in required fields: ${missingInfoFields.slice(0, 4).join(", ")}${missingInfoFields.length > 4 ? " and more" : ""}.`
  );
  return;
}

    const hasVendorInfo = hasMeaningfulValue({
      contact_name: vendorInfo.contact_name,
      bank_name: vendorInfo.bank_name,
      account_name: vendorInfo.account_name,
      account_no: vendorInfo.account_no,
    });

    const hasVendorCapability = Boolean(
      capability.category_id || capability.product_id || capability.vendor_group || capability.default_lead_days > 0 || Number(capability.moq) > 0,
    );

    const hasVendorContract = hasMeaningfulValue({
      contract_no: contract.contract_no,
      start_date: contract.start_date,
      items: contract.items.map((item) => ({ product_id: item.product_id, contract_price: item.contract_price })),
    });

    const cleanContractItems = contract.items
  .filter((item) => item.product_id)
  .map(({ product_id, contract_price, rebate }) => ({   
    product_id,
    contract_price,
    rebate,
  }));

const payload = {
  ...vendorForm,
  company_id: Number(vendorForm.company_id),
  payment_term_days: Number(vendorForm.payment_term_days || 0),
  vendor_info: hasVendorInfo || (requiresFixed && !isUpdateMode) ? [vendorInfo] : [],
  vendor_categories: hasVendorCapability
    ? [{ ...capability, category_id: selectedCategories, product_id: selectedProducts }]
    : [],
  vendor_contracts: hasVendorContract
    ? [{
        // company_id intentionally omitted — inherited server-side from the vendor
        contract_no: contract.contract_no,
        start_date: contract.start_date,
        end_date: contract.end_date,
        terms: contract.terms,
        sla: contract.sla,
        items: cleanContractItems,   
      }]
    : [],
};

// Update mode: never send empty related sections, or the backend would
// delete the existing capabilities / contracts.
if (isUpdateMode) {
  if (!hasVendorCapability) delete payload.vendor_categories;
  if (!hasVendorContract) delete payload.vendor_contracts;
  if (!hasVendorInfo) delete payload.vendor_info;
}

if (canManageFinancial) {
  payload.credit_limit = Number(vendorForm.credit_limit || 0);
  payload.opening_balance = Number(vendorForm.opening_balance || 0);
} else {
  delete payload.credit_limit;
  delete payload.opening_balance;
}

    setSaving(true);
    try {
      let res;
      if (isUpdateMode) {
        res = await vendorService.update(id, payload);
        toast.success("Vendor updated successfully!");
      } else {
        res = await vendorService.create(payload);
        toast.success("Vendor created successfully!");
      }
      // Best-effort sales ledger sync — vendor stays saved even when it fails.
      if (res?.sales_sync && res.sales_sync.ok === false) {
        toast.warn(
          `Vendor saved, but the accounts ledger sync failed: ${res.sales_sync.message || "unknown error"}. It can be retried by editing the vendor again.`,
        );
      }
      prefetchNavigate("/vendors");
    } catch (err) {
      toast.error(`Failed to ${isUpdateMode ? "update" : "create"} vendor.`);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="p-10 text-center">Loading vendor profile...</div>;

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader
        title={isUpdateMode ? "Update Vendor Profile" : "Register New Vendor"}
        subtitle={
          isUpdateMode
            ? `Editing details for ${vendorForm.legal_name}`
            : "Complete the vendor profile. Required fields are marked with *."
        }
        backLink="/vendors"
      />

      {/* ── Summary strip ── */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="Company" value={selectedCompanyName} note="Vendor registered under this entity." tone="cyan" />
        <SummaryCard
          label="Vendor role"
          value={VENDOR_TYPE_OPTIONS.find((o) => o.value === vendorForm.vendor_type)?.label || "Reseller"}
          note={`Onboarding: ${VENDOR_CATEGORY_OPTIONS.find((o) => o.value === vendorForm.vendor_category)?.label || "Local vendor"}`}
          tone="slate"
        />
        <SummaryCard
          label="Sections filled"
          value={`${sectionCount} / 4`}
          note={`${contractItemCount} contract item${contractItemCount === 1 ? "" : "s"} staged`}
          tone="amber"
        />
        <SummaryCard
          label="Risk level"
          value={RISK_LEVEL_OPTIONS.find((o) => o.value === vendorForm.risk_level)?.label || "Medium"}
          note={`Status: ${STATUS_OPTIONS.find((o) => o.value === vendorForm.status)?.label || "Active"}`}
          tone={getRiskTone(vendorForm.risk_level)}
        />
      </section>

      {/* ── Main layout ── */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_340px]">
        <div className="space-y-3">

          {/* ═══ Section 1: Basic vendor info ═══ */}
          <CollapsibleSection
            title="Basic vendor information"
            subtitle="Legal identity, sourcing classification, and payment terms."
            badge={requiresFixed ? "Required fields enforced" : undefined}
            badgeTone={requiresFixed ? "amber" : "slate"}
            defaultOpen={true}
            onReset={resetBasicInfoSection}
            resetLabel="Reset basic vendor information"
            resetConfirm="Reset basic vendor information back to defaults? Onboarding category, business type, and all identity/payment fields entered here will be cleared."
          >
            {/* ── Onboarding category + Business type – TOP of form ── */}
            <div className="mb-5 grid gap-4 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-700/60 dark:bg-slate-800/40 sm:grid-cols-2">
              <FieldGroup
                label="Onboarding category"
                required
                tooltip="Determines vendor classification: Local (quick onboarding), Fixed (full profile required), Foreign (international, full profile required)."
              >
                <ScmSearchableSelect
                  value={vendorForm.vendor_category}
                  onChange={(val) => updateVendor("vendor_category", val || "local")}
                  options={VENDOR_CATEGORY_OPTIONS}
                  placeholder="Select onboarding category"
                  isClearable={false}
                />
              </FieldGroup>
              <FieldGroup
                label="Business type"
                required
                tooltip="Manufacturer: produces goods directly. Reseller: sources and resells products. Used to match vendors in RFQ targeting."
              >
                <ScmSearchableSelect
                  value={vendorForm.vendor_type}
                  onChange={(val) => updateVendor("vendor_type", val || "reseller")}
                  options={VENDOR_TYPE_OPTIONS}
                  placeholder="Select business type"
                  isClearable={false}
                />
              </FieldGroup>
            </div>

            {/* ── Vendor Categories & Expertise Products – below category/type ── */}
            <div className="mb-5 grid gap-4 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-700/60 dark:bg-slate-800/40 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Vendor Categories
                  <span className="ml-0.5 text-rose-500" aria-hidden="true">*</span>
                  <Tooltip text="Product categories this vendor can supply. Used for RFQ targeting and capability mapping." />
                </label>
                <ScmSearchableSelect
                  options={availableCategoryOptions}
                  onChange={handleCategorySelect}
                  placeholder="Add categories…"
                />
                <RequiredHint show={showHints && selectedCategories.length === 0} fieldLabel="Vendor categories" />
                {selectedCategories.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedCategories.map((catId) => {
                      const cat = categoryData?.find((c) => String(c.value ?? c.id) === String(catId));
                      return (
                        <span
                          key={catId}
                          className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-800 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300"
                        >
                          {cat?.label}
                          <button type="button" onClick={() => removeCategory(catId)} className="ml-0.5 text-blue-400 hover:text-rose-500">×</button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <label className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Expertise Products
                  <Tooltip text="Specific products this vendor specialises in. Helps narrow RFQ targeting within a category." />
                </label>
                <ScmSearchableSelect
                  options={availableProductOptions}
                  onChange={handleProductSelect}
                  placeholder="Add products…"
                />
               
                {selectedProducts.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedProducts.map((prodId) => {
                      const prod = productData?.find((p) => String(p.value ?? p.id) === String(prodId));
                      return (
                        <span
                          key={prodId}
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
                        >
                          {prod?.label}
                          <button type="button" onClick={() => removeProduct(prodId)} className="ml-0.5 text-emerald-400 hover:text-rose-500">×</button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* ── Core identity fields ── */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {/* Legal name */}
              <FieldGroup
                label="Legal name"
                required
                tooltip="The registered legal entity name as it appears on trade documents."
                showHint={showHints}
                hintLabel="Legal name"
              >
                <input
                  value={vendorForm.legal_name}
                  onChange={(e) => updateVendor("legal_name", e.target.value)}
                  className={
                    (!vendorForm.legal_name && showHints) || duplicateInfo?.field === "legal_name"
                      ? FORM_CONTROL_WARN_CLASS
                      : FORM_CONTROL_CLASS
                  }
                  placeholder="Official registered name"
                />
                {nameCheckLoading && duplicateInfo?.field !== "legal_name" && vendorForm.legal_name.length > 1 && (
                  <p className="mt-0.5 text-[10px] text-slate-400 dark:text-slate-500">Checking name…</p>
                )}
                <DuplicateFieldBanner
                  show={duplicateInfo?.field === "legal_name"}
                  fieldLabel={FIELD_LABELS.legal_name}
                  suggestions={buildSuggestions(vendorForm.legal_name)}
                  onDismiss={() => setDuplicateInfo(null)}
                  onApply={(s) => { setDuplicateInfo(null); updateVendor("legal_name", s); }}
                />
              </FieldGroup>

              {/* Display name */}
              <FieldGroup
                label="Display name"
                required
                tooltip="Short trading name shown in lists and RFQ invitations. Must be unique across vendors."
                showHint={showHints}
                hintLabel="Display name"
              >
                <div className="space-y-1">
                  <input
                    value={vendorForm.display_name}
                    onChange={(e) => {
                      if (!displaySameAsLegal) updateVendor("display_name", e.target.value);
                    }}
                    readOnly={displaySameAsLegal}
                    className={
                      displaySameAsLegal
                        ? `${FORM_CONTROL_CLASS} cursor-not-allowed opacity-60`
                        : (!vendorForm.display_name && showHints ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS)
                    }
                    placeholder="Trading as / short name"
                  />
                  <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={displaySameAsLegal}
                      onChange={(e) => handleDisplaySameAsLegal(e.target.checked)}
                      className="rounded border-slate-300 text-green-500 focus:ring-green-400"
                    />
                    Same as legal name
                  </label>
                </div>
                <DuplicateFieldBanner
                  show={duplicateInfo?.field === "display_name"}
                  fieldLabel={FIELD_LABELS.display_name}
                  suggestions={buildSuggestions(vendorForm.display_name)}
                  onDismiss={() => setDuplicateInfo(null)}
                  onApply={(s) => { setDisplaySameAsLegal(false); setDuplicateInfo(null); updateVendor("display_name", s); }}
                />
              </FieldGroup>

              {/* Company */}
              <FieldGroup
                label="Company"
                required
                tooltip="The internal company entity this vendor will be registered under."
                showHint={showHints}
                hintLabel="Company"
              >
                <ScmSearchableSelect
                  value={vendorForm.company_id}
                  onChange={(val) => updateVendor("company_id", val)}
                  options={companyOptions}
                  placeholder="Select company"
                />
              </FieldGroup>

              {/* Phone */}
              <FieldGroup
                label="Phone"
                required={!isUpdateMode}
                tooltip={
                  isForeignVendor
                    ? "International phone number required for foreign vendors (e.g. +1-800-555-0199)."
                    : "Bangladeshi mobile number (e.g. 01712345678). Required for fixed vendors."
                }
                showHint={showHints && requiresFixed}
                hintLabel="Phone *"
              >
                <input
                  value={vendorForm.phone}
                  onChange={(e) => updateVendor("phone", e.target.value)}
                  className={phoneError ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS}
                  placeholder={isForeignVendor ? "+1-800-555-0199" : "01712345678"}
                />
                {phoneError && vendorForm.phone && (
                  <p className="mt-0.5 text-[10px] text-amber-600 dark:text-amber-400">{phoneError}</p>
                )}
                <DuplicateFieldBanner
                  show={duplicateInfo?.field === "phone"}
                  fieldLabel={FIELD_LABELS.phone}
                  onDismiss={() => setDuplicateInfo(null)}
                />
              </FieldGroup>

              {/* Email */}
              <FieldGroup
                label="Email"
                required={requiresFixed && !isUpdateMode}
                tooltip="Primary contact email. Required for fixed and foreign vendors for RFQ communications."
                showHint={showHints && requiresFixed}
                hintLabel="Email"
              >
                <input
                  type="email"
                  value={vendorForm.email}
                  onChange={(e) => updateVendor("email", e.target.value)}
                  className={
                    (!vendorForm.email && showHints && requiresFixed) || duplicateInfo?.field === "email"
                      ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS
                  }
                  placeholder="vendor@example.com"
                />
                <DuplicateFieldBanner
                  show={duplicateInfo?.field === "email"}
                  fieldLabel={FIELD_LABELS.email}
                  onDismiss={() => setDuplicateInfo(null)}
                />
              </FieldGroup>

              {/* TIN */}
              <FieldGroup
                label="TIN No."
                required={requiresFixed && !isUpdateMode}
                tooltip="Tax Identification Number. Mandatory for fixed and foreign vendors for compliance and invoicing."
                showHint={showHints && requiresFixed}
                hintLabel="TIN No."
              >
                <input
                  value={vendorForm.tin_no}
                  onChange={(e) => updateVendor("tin_no", e.target.value)}
                  className={
                    (!vendorForm.tin_no && showHints && requiresFixed) || duplicateInfo?.field === "tin_no"
                      ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS
                  }
                  placeholder="Tax ID number"
                />
                <DuplicateFieldBanner
                  show={duplicateInfo?.field === "tin_no"}
                  fieldLabel={FIELD_LABELS.tin_no}
                  onDismiss={() => setDuplicateInfo(null)}
                />
              </FieldGroup>

              {/* VAT */}
              <FieldGroup label="VAT No." tooltip="VAT registration number (optional).">
                <input
                  value={vendorForm.vat_no}
                  onChange={(e) => updateVendor("vat_no", e.target.value)}
                  className={duplicateInfo?.field === "vat_no" ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS}
                  placeholder="VAT registration number"
                />
                <DuplicateFieldBanner
                  show={duplicateInfo?.field === "vat_no"}
                  fieldLabel={FIELD_LABELS.vat_no}
                  onDismiss={() => setDuplicateInfo(null)}
                />
              </FieldGroup>

              {/* BIN */}
              <FieldGroup label="BIN No." tooltip="Business Identification Number (optional, Bangladesh specific).">
                <input
                  value={vendorForm.bin_no}
                  onChange={(e) => updateVendor("bin_no", e.target.value)}
                  className={duplicateInfo?.field === "bin_no" ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS}
                  placeholder="BIN registration number"
                />
                <DuplicateFieldBanner
                  show={duplicateInfo?.field === "bin_no"}
                  fieldLabel={FIELD_LABELS.bin_no}
                  onDismiss={() => setDuplicateInfo(null)}
                />
              </FieldGroup>

              {/* Trade license */}
              <FieldGroup
                label="Trade license No."
                required={requiresFixed && !isUpdateMode}
                tooltip="Required for fixed and foreign vendors. Enables verified sourcing and financial transactions."
                showHint={showHints && requiresFixed}
                hintLabel="Trade license No."
              >
                <input
                  value={vendorForm.trade_license_no}
                  onChange={(e) => updateVendor("trade_license_no", e.target.value)}
                  className={
                    (!vendorForm.trade_license_no && showHints && requiresFixed) || duplicateInfo?.field === "trade_license_no"
                      ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS
                  }
                  placeholder="Trade license number"
                />
                <DuplicateFieldBanner
                  show={duplicateInfo?.field === "trade_license_no"}
                  fieldLabel={FIELD_LABELS.trade_license_no}
                  onDismiss={() => setDuplicateInfo(null)}
                />
              </FieldGroup>

              {/* Credit limit — gated by vendor.financial */}
              {canManageFinancial && (
                <FieldGroup label="Credit limit" tooltip="Maximum credit extended to this vendor. Leave 0 if not applicable.">
                  <input
                    type="number"
                    value={vendorForm.credit_limit}
                    onChange={(e) => updateVendor("credit_limit", e.target.value)}
                    className={`${FORM_CONTROL_CLASS} text-right`}
                    placeholder="0.00"
                  />
                </FieldGroup>
              )}

              {/* Opening balance — gated by vendor.financial; set-once (editable only while 0) */}
              {canManageFinancial && (
                <FieldGroup label="Opening balance" tooltip="Amount already payable to this vendor. It is posted as the opening payable balance on the Sales/Accounts vendor ledger.">
                  <div className="space-y-1">
                    <input
                      type="number"
                      step="0.01"
                      value={vendorForm.opening_balance}
                      onChange={(e) => updateVendor("opening_balance", e.target.value)}
                      readOnly={isUpdateMode && openingBalanceLocked}
                      className={
                        isUpdateMode && openingBalanceLocked
                          ? `${FORM_CONTROL_CLASS} cursor-not-allowed opacity-60 text-right`
                          : `${FORM_CONTROL_CLASS} text-right`
                      }
                      placeholder="0.00"
                    />
                    {isUpdateMode && openingBalanceLocked && (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        Locked — opening balance can only be changed while it is 0.
                      </p>
                    )}
                  </div>
                </FieldGroup>
              )}

              {/* Payment terms */}
              <FieldGroup
                label="Payment terms (days)"
                required={requiresFixed && !isUpdateMode}
                tooltip="Net payment days agreed with this vendor (e.g. 30 = Net 30). Required for fixed and foreign vendors."
                showHint={showHints && requiresFixed}
                hintLabel="Payment terms"
              >
                <input
                  type="number"
                  value={vendorForm.payment_term_days}
                  onChange={(e) => updateVendor("payment_term_days", e.target.value)}
                  className={!vendorForm.payment_term_days && showHints && requiresFixed ? `${FORM_CONTROL_WARN_CLASS} text-right` : `${FORM_CONTROL_CLASS} text-right`}
                />
              </FieldGroup>

              {/* Currency */}
              <FieldGroup
                label="Default currency"
                required={requiresFixed && !isUpdateMode}
                tooltip="3-letter ISO currency code (e.g. BDT, USD, EUR). Required for fixed and foreign vendors."
                showHint={showHints && requiresFixed}
                hintLabel="Default currency"
              >
                <input
                  value={vendorForm.default_currency}
                  onChange={(e) => updateVendor("default_currency", e.target.value.toUpperCase())}
                  className={!vendorForm.default_currency && showHints && requiresFixed ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS}
                  maxLength={3}
                  placeholder={isForeignVendor ? "USD" : "BDT"}
                />
              </FieldGroup>

              {/* Risk level */}
              <FieldGroup label="Risk level" tooltip="Procurement risk classification for this vendor. Affects approval workflows.">
                <ScmSearchableSelect
                  value={vendorForm.risk_level}
                  onChange={(val) => updateVendor("risk_level", val || "medium")}
                  options={RISK_LEVEL_OPTIONS}
                  isClearable={false}
                />
              </FieldGroup>

              {/* Search keywords */}
              <FieldGroup label="Additional info / search keywords" className="sm:col-span-2 xl:col-span-3">
                <textarea
                  value={vendorForm.search_text}
                  onChange={(e) => updateVendor("search_text", e.target.value)}
                  className={TEXTAREA_CLASS}
                  placeholder="Enter additional details for searching…"
                  rows={2}
                />
              </FieldGroup>
            </div>

            {/* Contextual guidance banner */}
            <div className={`mt-4 rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
              requiresFixed
                ? "border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100"
                : "border-emerald-200 bg-emerald-50/80 text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-100"
            }`}>
              {requiresFixed
                ? "Fixed and foreign vendors require a verified contact, banking profile, registered address, tax ID, and trade license before the record can be saved."
                : "Local vendors can be onboarded with the basic header first and expanded into a fixed vendor profile later."}
            </div>
          </CollapsibleSection>

          {/* ═══ Section 2: Contact & address ═══ */}
          <CollapsibleSection
            title="Contact & address details"
            subtitle="Primary contact and registered address. Country/Zone/District/City load from the database."
            badge={requiresFixed ? "Required" : "Recommended"}
            badgeTone={requiresFixed ? "rose" : "amber"}
            defaultOpen={false}
            onReset={resetContactSection}
            resetLabel="Reset contact & address details"
            resetConfirm="Reset contact & address details back to defaults? Contact name, role, and address fields entered here will be cleared."
          >
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <FieldGroup
                label="Contact name"
                required={!isUpdateMode}
                tooltip="Primary contact person at this vendor for sourcing and procurement communications. Defaults to the legal name; uncheck to enter a different contact."
                showHint={showHints}
                hintLabel="Contact name"
              >
                <div className="space-y-1">
                  <input
                    value={vendorInfo.contact_name}
                    onChange={(e) => {
                      if (!contactNameSameAsLegal) updateInfo("contact_name", e.target.value);
                    }}
                    readOnly={contactNameSameAsLegal}
                    className={
                      contactNameSameAsLegal
                        ? `${FORM_CONTROL_CLASS} cursor-not-allowed opacity-60`
                        : (!vendorInfo.contact_name && showHints ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS)
                    }
                    placeholder="Contact person full name"
                  />
                  <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={contactNameSameAsLegal}
                      onChange={(e) => handleContactNameSameAsLegal(e.target.checked)}
                      className="rounded border-slate-300 text-green-500 focus:ring-green-400"
                    />
                    Same as legal name
                  </label>
                </div>
              </FieldGroup>
              <FieldGroup label="Role" tooltip="Contact's function at the vendor organisation.">
                <ScmSearchableSelect
                  value={vendorInfo.role}
                  onChange={(val) => updateInfo("role", val || "sales")}
                  options={CONTACT_ROLE_OPTIONS}
                  isClearable={false}
                />
              </FieldGroup>
              <FieldGroup label="Alt phone" tooltip="Secondary phone number for this contact. Optional.">
                <input
                  value={vendorInfo.alt_phone}
                  onChange={(e) => updateInfo("alt_phone", e.target.value)}
                  className={FORM_CONTROL_CLASS}
                  placeholder={isForeignVendor ? "+1-800-555-0199" : "01712345678"}
                />
              </FieldGroup>
            </div>

            <div className="mt-4 rounded-2xl border border-cyan-200 bg-cyan-50/80 px-4 py-3 text-xs text-cyan-900 dark:border-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-100">
              {requiresFixed
                ? "Fixed and foreign vendors cannot be saved without a registered address."
                : "Local vendors can skip the address at first and add it later."}
            </div>

            {/* Address */}
            <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <FieldGroup
                label="Address line 1"
                required={requiresFixed && !isUpdateMode}
                tooltip="Registered business address. Required for fixed and foreign vendors."
                className="sm:col-span-2 xl:col-span-2"
                showHint={showHints && requiresFixed}
                hintLabel="Address line 1"
              >
                <textarea
                  value={vendorInfo.address_line1}
                  onChange={(e) => updateInfo("address_line1", e.target.value)}
                  className={!vendorInfo.address_line1 && showHints && requiresFixed
                    ? `${TEXTAREA_CLASS} border-amber-400 bg-amber-50 dark:border-amber-500/60 dark:bg-amber-900/20`
                    : TEXTAREA_CLASS}
                  rows={2}
                />
              </FieldGroup>
              <FieldGroup label="Address line 2" className="sm:col-span-2 xl:col-span-1">
                <textarea
                  value={vendorInfo.address_line2}
                  onChange={(e) => updateInfo("address_line2", e.target.value)}
                  className={TEXTAREA_CLASS}
                  rows={2}
                />
              </FieldGroup>

              <FieldGroup
                label="Country"
                required={requiresFixed && !isUpdateMode}
                tooltip="Selecting a country other than Bangladesh switches Zone/District/City to free text, since we don't hold structured location data for other countries yet."
                showHint={showHints && requiresFixed}
                hintLabel="Country"
              >
                <CountryPicker
                  value={vendorInfo.country_code}
                  onChange={handleCountryChange}
                  placeholder="Select country"
                  isClearable={false}
                />
              </FieldGroup>

              {isBDAddress ? (
                <>
                  <FieldGroup
                    label="Zone"
                    tooltip="SCM distribution zone from Manage Zone. Districts filter to that zone's assigned districts."
                  >
                    <ScmSearchableSelect
                      value={vendorInfo.zone}
                      onChange={handleZoneChange}
                      options={zoneOptions}
                      placeholder={
                        zoneOptions.length
                          ? "Select zone"
                          : "No zones yet — create one under Zones"
                      }
                      noOptionsMessage={() => "No zones found"}
                    />
                  </FieldGroup>
                  <FieldGroup
                    label="District"
                    required={requiresFixed && !isUpdateMode}
                    tooltip="District of the registered business address. Narrows to the selected zone's districts when a zone is picked."
                    showHint={showHints && requiresFixed}
                    hintLabel="District"
                  >
                    <DistrictPicker
                      isMulti={false}
                      includeIds={districtIncludeIds}
                      value={vendorInfo.district}
                      onChange={handleDistrictChange}
                      placeholder="Select district"
                    />
                  </FieldGroup>
                  <FieldGroup
                    label="City"
                    required={requiresFixed && !isUpdateMode}
                    tooltip="City / upazila within the selected district (loaded from location master data)."
                    showHint={showHints && requiresFixed}
                    hintLabel="City"
                  >
                    <CityPicker
                      districtId={selectedDistrictId}
                      value={vendorInfo.city}
                      onChange={handleCityChange}
                      placeholder={
                        selectedDistrictId
                          ? "Select city"
                          : "Select a district first"
                      }
                      disabled={!selectedDistrictId}
                    />
                  </FieldGroup>
                </>
              ) : (
                <>
                  <FieldGroup label="Zone / State" tooltip="State, province, or region (free text for non-BD addresses).">
                    <input
                      value={vendorInfo.zone}
                      onChange={(e) => updateInfo("zone", e.target.value)}
                      className={FORM_CONTROL_CLASS}
                    />
                  </FieldGroup>
                  <FieldGroup
                    label="District / Region"
                    required={requiresFixed && !isUpdateMode}
                    showHint={showHints && requiresFixed}
                    hintLabel="District"
                  >
                    <input
                      value={vendorInfo.district}
                      onChange={(e) => updateInfo("district", e.target.value)}
                      className={!vendorInfo.district && showHints && requiresFixed ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS}
                    />
                  </FieldGroup>
                  <FieldGroup
                    label="City"
                    required={requiresFixed && !isUpdateMode}
                    showHint={showHints && requiresFixed}
                    hintLabel="City"
                  >
                    <input
                      value={vendorInfo.city}
                      onChange={(e) => updateInfo("city", e.target.value)}
                      className={!vendorInfo.city && showHints && requiresFixed ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS}
                    />
                  </FieldGroup>
                </>
              )}

              <FieldGroup label="Postal code">
                <input
                  value={vendorInfo.postal_code}
                  onChange={(e) => updateInfo("postal_code", e.target.value)}
                  className={FORM_CONTROL_CLASS}
                />
              </FieldGroup>
            </div>
          </CollapsibleSection>

          {/* ═══ Section 3: Banking details ═══ */}
          <CollapsibleSection
            title="Banking details"
            subtitle={requiresFixed
              ? "Bank name, account name and account No. are required for fixed and foreign vendors."
              : "Optional for local vendors."}
            badge={requiresFixed ? "Required" : "Optional"}
            badgeTone={requiresFixed ? "rose" : "slate"}
            defaultOpen={false}
            onReset={resetBankingSection}
            resetLabel="Reset banking details"
            resetConfirm="Reset banking details back to defaults? Bank name, account, and routing/swift fields entered here will be cleared."
          >
            {requiresFixed && (
              <div className="mb-4 rounded-2xl border border-cyan-200 bg-cyan-50/80 px-4 py-3 text-xs text-cyan-900 dark:border-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-100">
                Fixed and foreign vendors cannot be saved without verified banking credentials.
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <FieldGroup
                label="Bank name"
                // required={true}
                tooltip="Name of the vendor's primary bank."
                showHint={showHints}
                hintLabel="Bank name"
              >
                <input
                  value={vendorInfo.bank_name}
                  onChange={(e) => updateInfo("bank_name", e.target.value)}
                  className={!vendorInfo.bank_name && showHints && requiresFixed ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS}
                  placeholder="e.g. Dutch Bangla Bank"
                />
              </FieldGroup>
              <FieldGroup label="Branch" tooltip="Bank branch name (optional).">
                <input
                  value={vendorInfo.branch_name}
                  onChange={(e) => updateInfo("branch_name", e.target.value)}
                  className={FORM_CONTROL_CLASS}
                />
              </FieldGroup>
              <FieldGroup
                  label="Account name"
                  // required={true}
                  tooltip="Name on the bank account. Must match trade documents."
                  showHint={showHints}                   
                  hintLabel="Account name"
                >
                  <input
                    value={vendorInfo.account_name}
                    onChange={(e) => updateInfo("account_name", e.target.value)}
                    className={!vendorInfo.account_name && showHints && requiresFixed ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS}
                  />
                </FieldGroup>

                {/* Account No. — required for fixed/foreign vendors only */}
                <FieldGroup
                  label="Account No."
                  // required={true}                        
                  tooltip="Bank account number used for payment processing."
                  showHint={showHints}                   
                  hintLabel="Account No."
                >
                  <input
                    value={vendorInfo.account_no}
                    onChange={(e) => updateInfo("account_no", e.target.value)}
                    className={!vendorInfo.account_no && showHints && requiresFixed ? FORM_CONTROL_WARN_CLASS : FORM_CONTROL_CLASS}
                  />
                </FieldGroup>
              <FieldGroup label="Routing No." tooltip="Bank routing number (Bangladesh) or ABA/sort code (international).">
                <input
                  value={vendorInfo.routing_no}
                  onChange={(e) => updateInfo("routing_no", e.target.value)}
                  className={FORM_CONTROL_CLASS}
                />
              </FieldGroup>
              <FieldGroup label="SWIFT code" tooltip="SWIFT/BIC code for international wire transfers. Required for foreign vendors.">
                <input
                  value={vendorInfo.swift_code}
                  onChange={(e) => updateInfo("swift_code", e.target.value)}
                  className={FORM_CONTROL_CLASS}
                />
              </FieldGroup>
            </div>
          </CollapsibleSection>

          {/* ═══ Section 3: Vendor capability ═══ */}
          <CollapsibleSection
            title="Vendor capability"
            subtitle="Map sourcing role, lead time, and MOQ to categories."
            badge="Optional"
            badgeTone="slate"
            defaultOpen={false}
            onReset={resetCapabilitySection}
            resetLabel="Reset vendor capability"
            resetConfirm="Reset vendor capability back to defaults? Sourcing role, level, lead time, and MOQ entered here will be cleared."
          >
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <FieldGroup
                label="Sourcing role"
                tooltip="How this vendor participates in sourcing for the mapped categories."
              >
                <ScmSearchableSelect
                  value={capability.vendor_group}
                  onChange={(val) => updateCapability("vendor_group", val || vendorForm.vendor_type)}
                  options={VENDOR_GROUP_OPTIONS}
                  placeholder="Select sourcing role"
                />
              </FieldGroup>
              <FieldGroup label="Capability level" tooltip="Standard: general supply. Premium: priority supplier. Strategic: critical/sole-source.">
                <ScmSearchableSelect
                  value={capability.capability_level}
                  onChange={(val) => updateCapability("capability_level", val || "standard")}
                  options={CAPABILITY_LEVEL_OPTIONS}
                  isClearable={false}
                />
              </FieldGroup>
              <FieldGroup label="Lead time (days)" tooltip="Typical number of days from order to delivery for this vendor.">
                <input
                  type="number"
                  value={capability.default_lead_days}
                  onChange={(e) => updateCapability("default_lead_days", Number(e.target.value))}
                  className={`${FORM_CONTROL_CLASS} text-right`}
                />
              </FieldGroup>
              <FieldGroup label="MOQ" tooltip="Minimum order quantity accepted by this vendor.">
                <input
                  type="number"
                  step="0.01"
                  value={capability.moq}
                  onChange={(e) => updateCapability("moq", Number(e.target.value))}
                  className={`${FORM_CONTROL_CLASS} text-right`}
                />
              </FieldGroup>
            </div>
          </CollapsibleSection>

          {/* ═══ Section 4: Contract details ═══ */}
          <CollapsibleSection
            title="Contract details"
            subtitle="Define contract terms, SLA, and line items."
            badge={contractItemCount > 0 ? `${contractItemCount} item${contractItemCount === 1 ? "" : "s"}` : "Optional"}
            badgeTone={contractItemCount > 0 ? "emerald" : "slate"}
            defaultOpen={false}
            onReset={resetContractSection}
            resetLabel="Reset contract details"
            resetConfirm="Reset contract details back to defaults? Contract No., dates, terms, SLA, and all line items entered here will be cleared."
          >
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <FieldGroup
                label="Company"
                tooltip="Inherited from the company selected in Basic vendor information — no need to pick it again."
              >
                <div className={`${FORM_CONTROL_CLASS} flex items-center bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400`}>
                  {selectedCompanyName}
                </div>
              </FieldGroup>
              <FieldGroup label="Contract number" tooltip="Unique contract reference number. Auto-generated if left blank.">
                <input
                  value={contract.contract_no}
                  onChange={(e) => updateContract("contract_no", e.target.value)}
                  className={FORM_CONTROL_CLASS}
                  placeholder="e.g. CNT-2026-001"
                />
              </FieldGroup>
              <FieldGroup label="Start date" tooltip="Contract effective date.">
                <DatePicker
                  id="contract_start_date"
                  value={contract.start_date || ""}
                  placeholder="DD/MM/YYYY"
                  onChange={(dateStr) => updateContract("start_date", dateStr)}
                />
              </FieldGroup>
              <FieldGroup label="End date" tooltip="Contract expiry date. Must be on or after start date.">
                <DatePicker
                  id="contract_end_date"
                  value={contract.end_date || ""}
                  placeholder="DD/MM/YYYY"
                  onChange={(dateStr) => updateContract("end_date", dateStr)}
                />
              </FieldGroup>
              <FieldGroup label="Terms (JSON)" className="xl:col-span-2" tooltip='Payment and commercial terms in JSON (e.g. {"payment_terms": "30 days"}).'>
                <textarea
                  value={contract.terms}
                  onChange={(e) => updateContract("terms", e.target.value)}
                  className={TEXTAREA_CLASS}
                  rows={3}
                  placeholder='{"payment_terms": "30 days"}'
                />
              </FieldGroup>
              <FieldGroup label="SLA (JSON)" className="xl:col-span-3" tooltip='Service level agreement in JSON (e.g. {"delivery_time": "48 hours"}).'>
                <textarea
                  value={contract.sla}
                  onChange={(e) => updateContract("sla", e.target.value)}
                  className={TEXTAREA_CLASS}
                  rows={3}
                  placeholder='{"delivery_time": "48 hours"}'
                />
              </FieldGroup>
            </div>

            {/* Contract items */}
            <div className="mt-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Contract items
                </p>
                <button
                  type="button"
                  onClick={addContractItem}
                  className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
                >
                  + Add item
                </button>
              </div>

              {contract.items.length > 0 ? (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
                  <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-700">
                    <thead className="bg-slate-100 dark:bg-slate-700/50">
                      <tr>
                        {["#", "Product", "Contract price", "Rebate", ""].map((h) => (
                          <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 last:text-right">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
                      {contract.items.map((item, index) => (
                        <tr key={item.clientKey}>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{index + 1}</td>
                          <td className="min-w-[260px] px-4 py-3">
                            <ScmSearchableSelect
                              value={item.product_id}
                              onChange={(val) => updateContractItem(index, "product_id", val)}
                              options={allProductOptions}
                              placeholder="Select product"
                            />
                          </td>
                          <td className="min-w-[140px] px-4 py-3">
                            <input
                              type="number" min="0" step="0.01"
                              value={item.contract_price}
                              onChange={(e) => updateContractItem(index, "contract_price", Number(e.target.value))}
                              className={`${FORM_CONTROL_CLASS} text-right`}
                            />
                          </td>
                          <td className="min-w-[160px] px-4 py-3">
                            <input
                              value={item.rebate}
                              onChange={(e) => updateContractItem(index, "rebate", e.target.value)}
                              className={FORM_CONTROL_CLASS}
                              placeholder="Rebate terms"
                            />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => removeContractItem(index)}
                              className="rounded-xl bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 dark:bg-rose-900/20 dark:text-rose-300 dark:hover:bg-rose-900/40"
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400">
                  No contract items added yet. Click "+ Add item" to include product pricing terms.
                </div>
              )}
            </div>
          </CollapsibleSection>

          {/* ── Actions ── */}
          <div className="flex flex-wrap gap-3 pt-1">
            <ScmActionButton
              label={saving ? "Saving…" : isUpdateMode ? "Update Vendor" : "Create Vendor"}
              onClick={handleSubmit}
              disabled={!canOperate || saving}
            />
            <ScmActionButton
              icon="heroicons:x-mark"
              label="Cancel"
              variant="secondary"
              onClick={() => prefetchNavigate("/vendors", { source: "action-button" })}
            />
          </div>
        </div>

        {/* ── Side rail ── */}
        <section className="min-w-0 rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90 xl:sticky xl:top-4 xl:self-start">
          <div>
            <div className="mb-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Registration
            </div>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">Vendor command rail</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Track registration progress while assembling the vendor profile.
            </p>
          </div>

          <div className="mt-4 space-y-3">

            {/* ── Existing vendor profile card — appears when a name clash is detected ── */}
            {duplicateInfo && (() => {
              const dv = duplicateInfo.vendor;
              const statusBadge = {
                active:      "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
                inactive:    "bg-slate-100   text-slate-600   dark:bg-slate-700      dark:text-slate-300",
                suspended:   "bg-amber-100   text-amber-700   dark:bg-amber-900/40   dark:text-amber-300",
                blacklisted: "bg-rose-100    text-rose-700    dark:bg-rose-900/40    dark:text-rose-300",
              };
              const riskBadge = {
                low:    "text-emerald-600 dark:text-emerald-400",
                medium: "text-amber-600   dark:text-amber-400",
                high:   "text-rose-600    dark:text-rose-400",
              };
              // Highlight the matched field so users instantly see why the card appeared
              const matchedField = duplicateInfo.field;
              const rows = [
                { icon: "🏢", label: "Company",          value: dv.company?.name },
                { icon: "🏷", label: "Category / Type",  value: [
                    VENDOR_CATEGORY_OPTIONS.find((o) => o.value === dv.vendor_category)?.label,
                    VENDOR_TYPE_OPTIONS.find((o) => o.value === dv.vendor_type)?.label,
                  ].filter(Boolean).join(" · ") },
                { icon: "📞", label: "Phone",            value: dv.phone,            field: "phone" },
                { icon: "✉",  label: "Email",            value: dv.email,            field: "email" },
                { icon: "🪪", label: "TIN No.",          value: dv.tin_no,           field: "tin_no" },
                { icon: "🧾", label: "VAT No.",          value: dv.vat_no,           field: "vat_no" },
                { icon: "🔢", label: "BIN No.",          value: dv.bin_no,           field: "bin_no" },
                { icon: "📋", label: "Trade license",    value: dv.trade_license_no, field: "trade_license_no" },
                { icon: "🏦", label: "Bank",             value: dv.defaultVendorInfo?.bank_name ?? null },
                { icon: "💳", label: "Account No.",      value: dv.defaultVendorInfo?.account_no ?? null },
                { icon: "⚡", label: "Risk",             value: dv.risk_level },
              ].filter((r) => r.value);
              return (
                <div className="overflow-hidden rounded-[18px] border-2 border-amber-400 bg-white dark:border-amber-500/60 dark:bg-slate-900">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2 bg-amber-400/15 px-3.5 py-3 dark:bg-amber-500/10">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-800 dark:text-amber-300">
                        ⚠ Name already in use
                      </p>
                      <p className="mt-0.5 text-[10px] text-amber-700 dark:text-amber-400">
                        {FIELD_LABELS[duplicateInfo.field] ?? duplicateInfo.field} matches this existing vendor
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDuplicateInfo(null)}
                      aria-label="Dismiss"
                      className="mt-0.5 flex-shrink-0 rounded-full p-1 text-amber-400 hover:bg-amber-200/60 hover:text-amber-700 dark:hover:bg-amber-800/40 dark:hover:text-amber-200"
                    >
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                        <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                      </svg>
                    </button>
                  </div>

                  {/* Vendor identity */}
                  <div className="px-3.5 pt-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {dv.display_name || dv.legal_name}
                        </p>
                        {dv.display_name && dv.legal_name && dv.display_name !== dv.legal_name && (
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{dv.legal_name}</p>
                        )}
                      </div>
                      {dv.status && (
                        <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusBadge[dv.status] ?? statusBadge.inactive}`}>
                          {dv.status}
                        </span>
                      )}
                    </div>
                    {dv.vendor_code && (
                      <p className="mt-1 font-mono text-[10px] tracking-wide text-slate-400 dark:text-slate-500">
                        {dv.vendor_code}
                      </p>
                    )}
                  </div>

                  {/* Detail rows */}
                  <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                    {rows.map(({ icon, label, value, field: rowField }) => {
                      const isMatch = rowField && rowField === matchedField;
                      return (
                        <div key={label} className={`flex items-start gap-2 px-3.5 py-2 ${isMatch ? "bg-amber-50/80 dark:bg-amber-900/20" : ""}`}>
                          <span className="mt-0.5 flex-shrink-0 text-[12px]">{icon}</span>
                          <div className="min-w-0 flex-1">
                            <p className={`text-[9px] font-semibold uppercase tracking-[0.14em] ${isMatch ? "text-amber-600 dark:text-amber-400" : "text-slate-400 dark:text-slate-500"}`}>
                              {label}{isMatch && " ← matched"}
                            </p>
                            <p className={`mt-0.5 break-words text-[11px] font-semibold ${label === "Risk" ? (riskBadge[value] ?? "") : isMatch ? "text-amber-800 dark:text-amber-200" : "text-slate-700 dark:text-slate-200"}`}>
                              {label === "Risk" ? value.charAt(0).toUpperCase() + value.slice(1) : value}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Footer */}
                  <div className="border-t border-slate-100 px-3.5 py-3 dark:border-slate-800">
                    <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                      Change this field value to make it unique, or verify this is not a duplicate before saving.
                    </p>
                    {dv.id && (
                      <a
                        href={`/vendors/${dv.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 rounded-lg bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-100 dark:bg-amber-900/20 dark:text-amber-300 dark:hover:bg-amber-900/40"
                      >
                        Open existing vendor
                        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                          <path d="M2 8L8 2M8 2H4M8 2v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </a>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Vendor identity */}
            <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Vendor identity</p>
              <div className="mt-3 space-y-2 text-xs text-cyan-900/80 dark:text-cyan-100/80">
                {[
                  ["Legal name", vendorForm.legal_name],
                  ["Display name", vendorForm.display_name],
                  ["Company", selectedCompanyName],
                  ["Onboarding", VENDOR_CATEGORY_OPTIONS.find((o) => o.value === vendorForm.vendor_category)?.label],
                  ["Type", VENDOR_TYPE_OPTIONS.find((o) => o.value === vendorForm.vendor_type)?.label],
                ].map(([k, v]) => (
                  <div key={k}>
                    <p className="text-[10px] uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">{k}</p>
                    <p className="mt-0.5 font-semibold">{v || "Not entered"}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Contact & banking */}
            <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Contact & banking</p>
              <div className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {[
                  ["Contact", vendorInfo.contact_name],
                  ["Bank", vendorInfo.bank_name ? `${vendorInfo.bank_name}${vendorInfo.branch_name ? ` – ${vendorInfo.branch_name}` : ""}` : ""],
                  ["Address", [vendorInfo.city, vendorInfo.district, vendorInfo.zone, vendorInfo.country_code]
                    .filter(Boolean)
                    .join(", ")],
                ].map(([k, v]) => (
                  <div key={k}>
                    <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{k}</p>
                    <p className="mt-0.5 font-semibold">{v || "Not entered"}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Capability */}
            <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Capability</p>
              <div className="mt-3 space-y-2 text-xs text-emerald-900/80 dark:text-emerald-100/80">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-emerald-600 dark:text-emerald-400">Categories</p>
                  <p className="mt-0.5 font-semibold">
                    {selectedCategories.length
                      ? selectedCategories.map((id) => categoryData?.find((c) => c.value === id)?.label).filter(Boolean).join(", ")
                      : "Not set"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-emerald-600 dark:text-emerald-400">Level / Lead / MOQ</p>
                  <p className="mt-0.5 font-semibold">
                    {CAPABILITY_LEVEL_OPTIONS.find((o) => o.value === capability.capability_level)?.label || "Standard"} / {capability.default_lead_days}d / {capability.moq}
                  </p>
                </div>
              </div>
            </div>

            {/* Contract */}
            <div className="rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Contract</p>
              <div className="mt-3 space-y-2 text-xs text-amber-900/80 dark:text-amber-100/80">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400">Contract No.</p>
                  <p className="mt-0.5 font-semibold">{contract.contract_no || "Not set"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400">Period</p>
                  <p className="mt-0.5 font-semibold">
                    {contract.start_date && contract.end_date
                      ? `${contract.start_date} → ${contract.end_date}`
                      : contract.start_date || "Not set"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400">Line items</p>
                  <p className="mt-0.5 font-semibold">{contractItemCount} item{contractItemCount === 1 ? "" : "s"}</p>
                </div>
              </div>
            </div>

            {/* Save guidance */}
            <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Save guidance</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {requiresFixed
                  ? "This vendor requires the basic header, verified contact, banking, and registered address. Required fields are marked * — click save to see which ones still need filling."
                  : "Local vendors can be saved with the header first. Add contact and banking details before promoting to fixed for controlled RFQ invitations."}
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}