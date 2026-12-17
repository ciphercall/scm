import { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmSearchableSelect } from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import VendorService from "@/services/VendorService";

const vendorService = new VendorService();

const FORM_CONTROL_CLASS =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const TEXTAREA_CLASS =
  "min-h-[80px] w-full rounded border border-gray-300 bg-white px-3 py-2 text-xs outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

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
const CONTACT_ROLE_OPTIONS = [
  { value: "sales", label: "Sales" },
  { value: "accounts", label: "Accounts" },
  { value: "manager", label: "Manager" },
  { value: "support", label: "Support" },
  { value: "owner", label: "Owner" },
];

function FieldGroup({ label, required = false, children, className = "" }) {
  return (
    <div className={className}>
      <label className="pb-1 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
        {label}
        {required ? " *" : ""}
      </label>
      {children}
    </div>
  );
}

function hasMeaningfulValue(value) {
  if (Array.isArray(value)) return value.some(hasMeaningfulValue);
  if (value && typeof value === "object")
    return Object.values(value).some(hasMeaningfulValue);
  if (typeof value === "number") return value !== 0;
  if (typeof value === "boolean") return value;
  return value !== undefined && value !== null && value !== "";
}

export default function VendorModalForm({ 
  vendorData = null, 
  onSubmit, 
  onClose, 
  isOpen,
  title = "Vendor Form"
}) {
  const { user } = useSelector((state) => state.auth);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canManageFinancial = authorizationService.canRender([permissions.vendor.financial], user?.permissions || []);
  const { companiesData, categoryData, productData, fetchData } = useGlobalData();
  
  const [saving, setSaving] = useState(false);
  const isUpdateMode = Boolean(vendorData);
  // Opening balance is set-once: editable only while the stored value is 0.
  const openingBalanceLocked =
    isUpdateMode &&
    Number(vendorData?.opening_balance ?? vendorData?.openingBalance ?? 0) !== 0;

  // Form states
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
    risk_level: "medium",
    search_text: "",
  });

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

  const [capability, setCapability] = useState({
    vendor_group: "",
    capability_level: "standard",
    default_lead_days: 0,
    moq: 0,
  });

  // Category and Product selection state
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);

  // Load global data
  useEffect(() => {
    if (companiesData.length === 0) fetchData("companies");
    if (categoryData.length === 0) fetchData("categories");
    if (productData.length === 0) fetchData("products");
  }, []);

  // Options mapping
  const companyOptions = useMemo(
    () => companiesData.map((c) => ({
      value: String(c.value ?? c.id),
      label: c.label ?? c.name,
    })),
    [companiesData],
  );

  const categoryOptions = useMemo(
    () => categoryData.map((c) => ({
      value: String(c.value ?? c.id),
      label: c.label ?? c.name,
    })),
    [categoryData],
  );

  const allProductOptions = useMemo(
    () => productData.map((p) => ({
      value: String(p.value ?? p.id),
      label: p.label ?? p.name,
    })),
    [productData],
  );

  const availableCategoryOptions = useMemo(
    () => categoryOptions.filter((option) => !selectedCategories.includes(String(option.value))),
    [categoryOptions, selectedCategories],
  );

  const availableProductOptions = useMemo(
    () => allProductOptions.filter((option) => !selectedProducts.includes(String(option.value))),
    [allProductOptions, selectedProducts],
  );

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

  const removeCategory = (id) => {
    setSelectedCategories((prev) => prev.filter((item) => item !== id));
  };

  const removeProduct = (id) => {
    setSelectedProducts((prev) => prev.filter((item) => item !== id));
  };

  // Reset/populate form
  useEffect(() => {
    if (!isOpen) return;
    
    if (isUpdateMode && vendorData) {
      setVendorForm({
        company_id: String(vendorData.company?.id || ""),
        legal_name: vendorData.legal_name || "",
        display_name: vendorData.display_name || "",
        phone: vendorData.phone || "",
        email: vendorData.email || "",
        vendor_category: vendorData.vendor_category || "local",
        vendor_type: vendorData.vendor_type || "reseller",
        tin_no: vendorData.tin_no || "",
        vat_no: vendorData.vat_no || "",
        bin_no: vendorData.bin_no || "",
        trade_license_no: vendorData.trade_license_no || "",
        credit_limit: vendorData.credit_limit || "",
        opening_balance: vendorData.opening_balance ?? vendorData.openingBalance ?? "",
        payment_term_days: vendorData.payment_term_days || 0,
        default_currency: vendorData.default_currency || "BDT",
        risk_level: vendorData.risk_level || "medium",
        search_text: vendorData.search_text || "",
      });

      const info = vendorData.defaultInfo || {};
      const bank = vendorData.bankDetails || {};

      setVendorInfo({
        contact_name: info.contact_name || "",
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
        postal_code: info.postal_code || "",
        country_code: info.country_code || "BD",
        zone: info.zone || "",
      });

      const cap = vendorData.capability || {};
      setCapability({
        vendor_group: cap.vendor_group || "",
        capability_level: cap.capability_level || "standard",
        default_lead_days: cap.default_lead_days || 0,
        moq: Number(cap.moq || 0),
      });

      const categoryIds = Array.isArray(cap.category_ids) && cap.category_ids.length > 0
        ? cap.category_ids
        : (cap.category_id ? [cap.category_id] : []);
      const productIds = Array.isArray(cap.product_ids) && cap.product_ids.length > 0
        ? cap.product_ids
        : (cap.product_id ? [cap.product_id] : []);

      setSelectedCategories(categoryIds.map((c) => String(c)));
      setSelectedProducts(productIds.map((p) => String(p)));
    } else {
      // Reset for create
      setVendorForm({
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
        risk_level: "medium",
        search_text: "",
      });
      setVendorInfo({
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
      setCapability({
        vendor_group: "",
        capability_level: "standard",
        default_lead_days: 0,
        moq: 0,
      });
      setSelectedCategories([]);
      setSelectedProducts([]);
    }
  }, [isOpen, vendorData, isUpdateMode]);

  // Update handlers
  const updateVendor = (key, value) => {
    setVendorForm((prev) => ({ ...prev, [key]: value }));
  };

  const updateInfo = (key, value) => {
    setVendorInfo((prev) => ({ ...prev, [key]: value }));
  };

  const updateCapability = (key, value) => {
    setCapability((prev) => ({ ...prev, [key]: value }));
  };

  const isFixedVendor = vendorForm.vendor_category === "fixed";

  const fixedVendorMissingFields = useMemo(() => {
    if (!isFixedVendor) return [];

    return [
      ["phone", vendorForm.phone],
      ["email", vendorForm.email],
      ["TIN number", vendorForm.tin_no],
      ["trade license", vendorForm.trade_license_no],
      ["default currency", vendorForm.default_currency],
      ["contact name", vendorInfo.contact_name],
      ["bank name", vendorInfo.bank_name],
      ["account name", vendorInfo.account_name],
      ["account number", vendorInfo.account_no],
      ["registered address", vendorInfo.address_line1],
      ["city", vendorInfo.city],
      ["country", vendorInfo.country_code],
    ]
      .filter(([, value]) => !hasMeaningfulValue(value))
      .map(([label]) => label);
  }, [
    isFixedVendor, vendorForm.phone, vendorForm.email, vendorForm.tin_no,
    vendorForm.trade_license_no, vendorForm.default_currency,
    vendorInfo.contact_name, vendorInfo.bank_name, vendorInfo.account_name,
    vendorInfo.account_no, vendorInfo.address_line1, vendorInfo.city,
    vendorInfo.country_code,
  ]);

  const canOperate = authorizationService.canRender(
    isUpdateMode ? [permissions.vendor.edit] : [permissions.vendor.create],
    user?.permissions || [],
  );

  const handleSubmit = async (e) => {
    e?.preventDefault();
    
    if (!canOperate) {
      toast.error("You do not have permission.");
      return;
    }

    if (!vendorForm.legal_name || !vendorForm.display_name || !vendorForm.company_id) {
      toast.error("Legal name, display name, and company are required.");
      return;
    }

    if (selectedCategories.length === 0 || selectedProducts.length === 0) {
      toast.error("At least one Vendor Category and Expertise Product are required.");
      return;
    }

    if (isFixedVendor && fixedVendorMissingFields.length > 0) {
      toast.error(`Fixed vendors require: ${fixedVendorMissingFields.join(", ")}.`);
      return;
    }

    const hasVendorInfo = hasMeaningfulValue({
      contact_name: vendorInfo.contact_name,
      alt_phone: vendorInfo.alt_phone,
      bank_name: vendorInfo.bank_name,
      branch_name: vendorInfo.branch_name,
      account_name: vendorInfo.account_name,
      account_no: vendorInfo.account_no,
      routing_no: vendorInfo.routing_no,
      swift_code: vendorInfo.swift_code,
      address_line1: vendorInfo.address_line1,
      address_line2: vendorInfo.address_line2,
      city: vendorInfo.city,
      district: vendorInfo.district,
      postal_code: vendorInfo.postal_code,
      country_code: vendorInfo.country_code !== "BD" ? vendorInfo.country_code : "",
      zone: vendorInfo.zone,
    });

    const hasVendorCapability = Boolean(
      selectedCategories.length > 0 ||
      selectedProducts.length > 0 ||
      capability.vendor_group ||
      capability.default_lead_days > 0 ||
      Number(capability.moq) > 0,
    );

    const payload = {
      ...vendorForm,
      company_id: Number(vendorForm.company_id),
      payment_term_days: Number(vendorForm.payment_term_days || 0),
      vendor_info: hasVendorInfo || isFixedVendor ? [vendorInfo] : [],
      vendor_categories: hasVendorCapability 
        ? [{ 
            ...capability, 
            category_id: selectedCategories, 
            product_id: selectedProducts 
          }] 
        : [],
    };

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
      if (isUpdateMode && vendorData?.id) {
        res = await vendorService.update(vendorData.id, payload);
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
      onSubmit?.(payload);
      onClose();
    } catch (err) {
      toast.error(`Failed to ${isUpdateMode ? "update" : "create"} vendor.`);
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    if (!saving) {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div 
        className="w-full max-w-4xl max-h-[95vh] overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900 sm:w-[90vw]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-6 py-4 backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900/95">
          <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
            {title}
          </h2>
          <button
            onClick={handleClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            disabled={saving}
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable content */}
        <div className="max-h-[calc(95vh-100px)] overflow-y-auto px-6 pb-8 pt-4 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-600">
          <form onSubmit={handleSubmit}>
            {/* Basic vendor info */}
            <div className="space-y-4 mb-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <FieldGroup label="Legal name" required>
                  <input
                    value={vendorForm.legal_name}
                    onChange={(e) => updateVendor("legal_name", e.target.value)}
                    className={FORM_CONTROL_CLASS}
                    placeholder="Official company name"
                    required
                  />
                </FieldGroup>
                <FieldGroup label="Display name" required>
                  <input
                    value={vendorForm.display_name}
                    onChange={(e) => updateVendor("display_name", e.target.value)}
                    className={FORM_CONTROL_CLASS}
                    placeholder="Trading as / short name"
                    required
                  />
                </FieldGroup>
                <FieldGroup label="Company" required>
                  <ScmSearchableSelect
                    value={vendorForm.company_id}
                    onChange={(val) => updateVendor("company_id", val)}
                    options={companyOptions}
                    placeholder="Select company"
                  />
                </FieldGroup>
                <FieldGroup label="Onboarding category" required>
                  <ScmSearchableSelect
                    value={vendorForm.vendor_category}
                    onChange={(val) => updateVendor("vendor_category", val || "local")}
                    options={VENDOR_CATEGORY_OPTIONS}
                    placeholder="Select category"
                    isClearable={false}
                  />
                </FieldGroup>
                <FieldGroup label="Business type" required>
                  <ScmSearchableSelect
                    value={vendorForm.vendor_type}
                    onChange={(val) => updateVendor("vendor_type", val || "reseller")}
                    options={VENDOR_TYPE_OPTIONS}
                    placeholder="Select type"
                    isClearable={false}
                  />
                </FieldGroup>
                <FieldGroup label="Phone" required>
                  <input
                    value={vendorForm.phone}
                    onChange={(e) => updateVendor("phone", e.target.value)}
                    className={FORM_CONTROL_CLASS}
                    placeholder="Phone number"
                  />
                </FieldGroup>
                <FieldGroup label="Email" required={isFixedVendor}>
                  <input
                    type="email"
                    value={vendorForm.email}
                    onChange={(e) => updateVendor("email", e.target.value)}
                    className={FORM_CONTROL_CLASS}
                    placeholder="Email address"
                  />
                </FieldGroup>
                <FieldGroup label="TIN No." required={isFixedVendor}>
                  <input
                    value={vendorForm.tin_no}
                    onChange={(e) => updateVendor("tin_no", e.target.value)}
                    className={FORM_CONTROL_CLASS}
                    placeholder="Tax ID number"
                  />
                </FieldGroup>
                <FieldGroup label="Trade license No." required={isFixedVendor}>
                  <input
                    value={vendorForm.trade_license_no}
                    onChange={(e) => updateVendor("trade_license_no", e.target.value)}
                    className={FORM_CONTROL_CLASS}
                    placeholder="Trade license number"
                  />
                </FieldGroup>
                {canManageFinancial && (
                  <FieldGroup label="Credit limit">
                    <input
                      type="number"
                      value={vendorForm.credit_limit}
                      onChange={(e) => updateVendor("credit_limit", e.target.value)}
                      className={`${FORM_CONTROL_CLASS} text-right`}
                      placeholder="0.00"
                    />
                  </FieldGroup>
                )}
                {canManageFinancial && (
                  <FieldGroup label="Opening balance">
                    <div className="space-y-1">
                      <input
                        type="number"
                        step="0.01"
                        value={vendorForm.opening_balance}
                        onChange={(e) => updateVendor("opening_balance", e.target.value)}
                        readOnly={openingBalanceLocked}
                        className={
                          openingBalanceLocked
                            ? `${FORM_CONTROL_CLASS} cursor-not-allowed opacity-60 text-right`
                            : `${FORM_CONTROL_CLASS} text-right`
                        }
                        placeholder="0.00"
                      />
                      {openingBalanceLocked && (
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          Locked — opening balance can only be changed while it is 0.
                        </p>
                      )}
                    </div>
                  </FieldGroup>
                )}
                <FieldGroup label="Payment terms (days)">
                  <input
                    type="number"
                    value={vendorForm.payment_term_days}
                    onChange={(e) => updateVendor("payment_term_days", e.target.value)}
                    className={`${FORM_CONTROL_CLASS} text-right`}
                  />
                </FieldGroup>
                <FieldGroup label="Default currency" required={isFixedVendor}>
                  <input
                    value={vendorForm.default_currency}
                    onChange={(e) => updateVendor("default_currency", e.target.value.toUpperCase())}
                    className={FORM_CONTROL_CLASS}
                    maxLength={3}
                    placeholder="BDT"
                  />
                </FieldGroup>
                <FieldGroup label="Risk level">
                  <ScmSearchableSelect
                    value={vendorForm.risk_level}
                    onChange={(val) => updateVendor("risk_level", val || "medium")}
                    options={RISK_LEVEL_OPTIONS}
                    isClearable={false}
                  />
                </FieldGroup>
              </div>

              {/* Vendor Categories & Expertise Products */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2">
                <FieldGroup label="Vendor Categories" required>
                  <ScmSearchableSelect
                    options={availableCategoryOptions}
                    onChange={handleCategorySelect}
                    placeholder="Add categories…"
                  />
                  {selectedCategories.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {selectedCategories.map((catId) => {
                        const cat = categoryData?.find((c) => String(c.value ?? c.id) === String(catId));
                        return (
                          <span
                            key={catId}
                            className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-800 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300"
                          >
                            {cat?.label || cat?.name}
                            <button type="button" onClick={() => removeCategory(catId)} className="ml-0.5 text-blue-400 hover:text-rose-500">×</button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </FieldGroup>

                <FieldGroup label="Expertise Products" >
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
                            {prod?.label || prod?.name}
                            <button type="button" onClick={() => removeProduct(prodId)} className="ml-0.5 text-emerald-400 hover:text-rose-500">×</button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </FieldGroup>
              </div>

              {/* Capability */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 mb-8 pt-2">
                <FieldGroup label="Vendor group">
                  <ScmSearchableSelect
                    value={capability.vendor_group}
                    onChange={(val) => updateCapability("vendor_group", val)}
                    options={[
                      { value: "manufacturer", label: "Manufacturer" },
                      { value: "reseller", label: "Reseller" },
                    ]}
                  />
                </FieldGroup>
                <FieldGroup label="Capability level">
                  <ScmSearchableSelect
                    value={capability.capability_level}
                    onChange={(val) => updateCapability("capability_level", val)}
                    options={[
                      { value: "standard", label: "Standard" },
                      { value: "premium", label: "Premium" },
                      { value: "strategic", label: "Strategic" },
                    ]}
                    isClearable={false}
                  />
                </FieldGroup>
                <FieldGroup label="Lead time (days)">
                  <input
                    type="number"
                    value={capability.default_lead_days}
                    onChange={(e) => updateCapability("default_lead_days", Number(e.target.value))}
                    className={`${FORM_CONTROL_CLASS} text-right`}
                  />
                </FieldGroup>
                <FieldGroup label="MOQ">
                  <input
                    type="number"
                    step="0.01"
                    value={capability.moq}
                    onChange={(e) => updateCapability("moq", Number(e.target.value))}
                    className={`${FORM_CONTROL_CLASS} text-right`}
                  />
                </FieldGroup>
              </div>

              <FieldGroup label="Search keywords">
                <textarea
                  value={vendorForm.search_text}
                  onChange={(e) => updateVendor("search_text", e.target.value)}
                  className={TEXTAREA_CLASS}
                  placeholder="Additional details for searching..."
                  rows={2}
                />
              </FieldGroup>
            </div>

            {/* Contact & banking */}
            <div className="space-y-4 mb-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <FieldGroup label="Contact name" required={isFixedVendor}>
                  <input
                    value={vendorInfo.contact_name}
                    onChange={(e) => updateInfo("contact_name", e.target.value)}
                    className={FORM_CONTROL_CLASS}
                    placeholder="Contact person"
                  />
                </FieldGroup>
                <FieldGroup label="Role">
                  <ScmSearchableSelect
                    value={vendorInfo.role}
                    onChange={(val) => updateInfo("role", val || "sales")}
                    options={CONTACT_ROLE_OPTIONS}
                    isClearable={false}
                  />
                </FieldGroup>
                <FieldGroup label="Bank name" required={isFixedVendor}>
                  <input
                    value={vendorInfo.bank_name}
                    onChange={(e) => updateInfo("bank_name", e.target.value)}
                    className={FORM_CONTROL_CLASS}
                  />
                </FieldGroup>
                <FieldGroup label="Account name" required={isFixedVendor}>
                  <input
                    value={vendorInfo.account_name}
                    onChange={(e) => updateInfo("account_name", e.target.value)}
                    className={FORM_CONTROL_CLASS}
                  />
                </FieldGroup>
                <FieldGroup label="Account No." required={isFixedVendor}>
                  <input
                    value={vendorInfo.account_no}
                    onChange={(e) => updateInfo("account_no", e.target.value)}
                    className={FORM_CONTROL_CLASS}
                  />
                </FieldGroup>
                <FieldGroup label="City" required={isFixedVendor}>
                  <input
                    value={vendorInfo.city}
                    onChange={(e) => updateInfo("city", e.target.value)}
                    className={FORM_CONTROL_CLASS}
                  />
                </FieldGroup>
                <FieldGroup label="Address line 1" required={isFixedVendor} className="sm:col-span-2">
                  <textarea
                    value={vendorInfo.address_line1}
                    onChange={(e) => updateInfo("address_line1", e.target.value)}
                    className={TEXTAREA_CLASS}
                    rows={2}
                  />
                </FieldGroup>
              </div>
            </div>

            {/* Fixed vendor warning */}
            {isFixedVendor && fixedVendorMissingFields.length > 0 && (
              <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
                ⚠️ Fixed vendor requires: {fixedVendorMissingFields.slice(0, 3).join(", ")}
                {fixedVendorMissingFields.length > 3 && ` +${fixedVendorMissingFields.length - 3} more`}
              </div>
            )}

            {/* Actions */}
            <div className="sticky bottom-0 z-10 flex flex-wrap gap-3 bg-white/95 px-2 py-4 backdrop-blur-sm dark:bg-slate-900/95 sm:justify-end">
              <ScmActionButton
                type="submit"
                label={saving ? "Saving..." : (isUpdateMode ? "Update Vendor" : "Create Vendor")}
                disabled={!canOperate || saving}
              />
              <ScmActionButton
                type="button"
                icon="heroicons:x-mark"
                label="Cancel"
                variant="secondary"
                onClick={handleClose}
                disabled={saving}
              />
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}