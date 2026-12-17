import React, { useEffect, useMemo, useState } from "react";
import SearchCard from "@/components/transport/SearchCard.jsx";
import {
  LabelField,
  InputField,
  SearchableSelect,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import VendorService from "@/services/VendorService";

// First non-empty value among several possible field names.
const pick = (obj, ...keys) => {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
};

export default function VendorFilter({
  filters,
  setFilters,
  onSearch,
  onReset,
  handlePrint,
  handleCreate,
  print,
  printPermission,
  addPermission,
}) {
  const { fetchData, companiesData, categoryData, vendorData } =
    useGlobalData();
  const [filterSyncing, setFilterSyncing] = useState(false);
  // Vendors with code + company, loaded from the vendor list API
  // (the global vendorData only carries names).
  const [vendorRows, setVendorRows] = useState(null);

  const loadVendorRows = async () => {
    try {
      const svc = new VendorService();
      const first = await svc.getAll({ page: 1, limit: 500 });
      let rows = Array.isArray(first?.data) ? [...first.data] : [];
      const lastPage = Number(
        pick(first?.meta || {}, "last_page", "lastPage", "totalPages") || 1,
      );
      for (let pg = 2; pg <= Math.min(lastPage, 20); pg++) {
        const next = await svc.getAll({ page: pg, limit: 500 });
        rows = rows.concat(Array.isArray(next?.data) ? next.data : []);
      }
      setVendorRows(rows);
    } catch (err) {
      console.error("Vendor filter: failed to load vendor list", err);
      setVendorRows(null); // fall back to global vendorData
    }
  };

  // Single useEffect — no duplicate fetchData("companies")
  useEffect(() => {
    fetchData("companies");
    fetchData("vendor");
    fetchData("categories");
    loadVendorRows();
  }, []);

  const handleSyncFilters = async () => {
    setFilterSyncing(true);
    try {
      await Promise.all([
        fetchData("companies"),
        fetchData("vendor"),
        fetchData("categories"),
        loadVendorRows(),
      ]);
    } finally {
      setFilterSyncing(false);
    }
  };

  // Clean handleChange — SelectField always fires { target: { name, value } }
  // so we always read e.target.value in the onChange callbacks below.
  const handleChange = (name, value) => {
    setFilters((prev) => ({
      ...prev,
      [name]: value ?? "",
    }));
  };

  // ---- Company + vendor dropdown logic -------------------------------------
  const companyNameById = useMemo(() => {
    const map = new Map();
    (companiesData || []).forEach((c) => {
      const id = pick(c, "value", "id");
      const name = pick(c, "label", "nameEn", "name");
      if (id !== undefined) map.set(String(id), name);
    });
    return map;
  }, [companiesData]);

  const selectedCompanyName = filters.company_id
    ? companyNameById.get(String(filters.company_id)) || "Selected company"
    : "All Companies";

  // Normalise every vendor to { value, label, name, companyId, companyName }
  const allVendorOptions = useMemo(
    () =>
      (vendorRows || vendorData || []).map((v) => {
        const value = pick(v, "value", "id");
        const name =
          pick(
            v,
            "displayName",
            "display_name",
            "legalName",
            "legal_name",
            "name",
            "label",
          ) || "";
        const code = pick(v, "vendorCode", "vendor_code", "code");
        const companyId = pick(v, "company_id", "companyId") ?? v?.company?.id;
        const companyName =
          pick(v?.company || {}, "nameEn", "name", "label") ||
          (companyId !== undefined
            ? companyNameById.get(String(companyId))
            : "") ||
          "";

        return {
          value,
          name,
          code,
          companyId,
          companyName,
          label: `${name}${code ? ` (${code})` : ""}${companyName ? ` - ${companyName}` : ""}`,
        };
      }),
    [vendorRows, vendorData, companyNameById],
  );

  const vendorOptions = useMemo(() => {
    let list = allVendorOptions;

    // Specific company -> only that company's vendors.
    // (Skipped if the vendor data carries no company info, so the list never goes blank.)
    const hasCompanyInfo = list.some((o) => o.companyId !== undefined);
    if (filters.company_id && hasCompanyInfo) {
      list = list.filter(
        (o) => String(o.companyId) === String(filters.company_id),
      );
    }

    // All companies -> group by company, then vendor name. One company -> by name.
    return [...list].sort((a, b) => {
      if (!filters.company_id) {
        const byCompany = (a.companyName || "").localeCompare(
          b.companyName || "",
        );
        if (byCompany !== 0) return byCompany;
      }
      return (a.name || "").localeCompare(b.name || "");
    });
  }, [allVendorOptions, filters.company_id]);

  // Dropdown row: name, code muted, company in its own colour.
  // option.label stays a plain string so typing still matches name/code/company.
  const formatVendorOption = (o) => (
    <div className="flex flex-wrap items-baseline gap-x-2">
      <span className="font-medium">{o.name || o.label}</span>
      {o.code && <span className="text-[11px] opacity-70">({o.code})</span>}
      {o.companyName && (
        <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
          {o.companyName}
        </span>
      )}
    </div>
  );

  // Changing company clears a vendor that doesn't belong to it.
  const handleCompanyChange = (value) => {
    setFilters((prev) => {
      const next = { ...prev, company_id: value ?? "" };
      if (value && prev.vendor_id) {
        const picked = allVendorOptions.find(
          (o) => String(o.value) === String(prev.vendor_id),
        );
        if (
          picked &&
          picked.companyId !== undefined &&
          String(picked.companyId) !== String(value)
        ) {
          next.vendor_id = "";
        }
      }
      return next;
    });
  };

  return (
    <SearchCard
      handleSearch={onSearch}
      handleReset={onReset}
      handlePrint={handlePrint}
      handleClick={handleCreate}
      print={print}
      addBtn={true}
      printBtn={true}
      addPermission={addPermission}
      printPermission={printPermission}
      onSync={handleSyncFilters}
      syncing={filterSyncing}
      syncLabel="Sync vendor filters"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
        {/* Vendor Code */}
        <div>
          <LabelField htmlFor="vendor_code">Vendor Code</LabelField>
          <InputField
            id="vendor_code"
            type="text"
            placeholder="Search Vendor Code"
            value={filters.vendor_code || ""}
            onChange={(e) => handleChange("vendor_code", e.target.value)}
          />
        </div>

        {/* Company */}
        <div>
          <LabelField htmlFor="company_id">Company</LabelField>
          <SearchableSelect
            options={companiesData}
            value={filters.company_id || ""}
            onChange={(e) => handleCompanyChange(e.target.value)}
            placeholder="All companies"
          />
        </div>

        {/* Vendor Name - follows the Company filter */}
        <div>
          <LabelField htmlFor="vendor_id">
            Vendor Name{" "}
            <span className="font-semibold text-sky-600 dark:text-sky-400">
              ({selectedCompanyName})
            </span>
          </LabelField>
          <SearchableSelect
            id="vendor_id"
            options={vendorOptions}
            formatOptionLabel={formatVendorOption}
            placeholder="Search Name"
            value={filters.vendor_id || ""}
            onChange={(e) => handleChange("vendor_id", e.target.value)}
          />
        </div>

        {/* Phone */}
        <div>
          <LabelField htmlFor="phone">Phone</LabelField>
          <InputField
            id="phone"
            type="text"
            placeholder="Search Phone No."
            value={filters.phone || ""}
            onChange={(e) => handleChange("phone", e.target.value)}
          />
        </div>

        {/* Vendor Category */}
        <div>
          <LabelField htmlFor="vendor_category">Category</LabelField>
          <SearchableSelect
            value={filters.vendor_category || ""}
            onChange={(e) => handleChange("vendor_category", e.target.value)}
            placeholder="All Categories"
            options={[
              { label: "Local vendor", value: "local" },
              { label: "Fixed vendor", value: "fixed" },
              { label: "Foreign vendor", value: "foreign" },
            ]}
          />
        </div>

        {/* Vendor Type */}
        <div>
          <LabelField htmlFor="vendor_type">Type</LabelField>
          <SearchableSelect
            value={filters.vendor_type || ""}
            onChange={(e) => handleChange("vendor_type", e.target.value)}
            placeholder="All Types"
            options={[
              { label: "Manufacturer", value: "manufacturer" },
              { label: "Reseller", value: "reseller" },
            ]}
          />
        </div>

        {/* Product Category */}
        <div>
          <LabelField htmlFor="product_category">Product Category</LabelField>
          <SearchableSelect
            options={categoryData || []}
            value={filters.product_category || ""}
            onChange={(e) => handleChange("product_category", e.target.value)}
            placeholder="All product categories"
          />
        </div>

        {/* Contract No */}
        <div>
          <LabelField htmlFor="contract_no">Contract No</LabelField>
          <InputField
            id="contract_no"
            type="text"
            placeholder="Search Contract No"
            value={filters.contract_no || ""}
            onChange={(e) => handleChange("contract_no", e.target.value)}
          />
        </div>

        {/* Bank Account No */}
        <div>
          <LabelField htmlFor="bank_account_no">Bank Account No.</LabelField>
          <InputField
            id="bank_account_no"
            type="text"
            placeholder="Search Account No"
            value={filters.bank_account_no || ""}
            onChange={(e) => handleChange("bank_account_no", e.target.value)}
          />
        </div>

        {/* Contract Start Date */}
        <div>
          <LabelField htmlFor="start_date">Contract Start Date</LabelField>
          <InputField
            id="start_date"
            type="date"
            value={filters.start_date || ""}
            onChange={(e) => handleChange("start_date", e.target.value)}
          />
        </div>

        {/* Contract End Date */}
        <div>
          <LabelField htmlFor="end_date">Contract End Date</LabelField>
          <InputField
            id="end_date"
            type="date"
            value={filters.end_date || ""}
            onChange={(e) => handleChange("end_date", e.target.value)}
          />
        </div>

        {/* Status */}
        <div>
          <LabelField htmlFor="status">Status</LabelField>
          <SearchableSelect
            value={filters.status || ""}
            onChange={(e) => handleChange("status", e.target.value)}
            placeholder="All Status"
            options={[
              { label: "Active", value: "active" },
              { label: "Inactive", value: "inactive" },
              { label: "Suspended", value: "suspended" },
              { label: "Blacklisted", value: "blacklisted" },
            ]}
          />
        </div>

        {/* Approval Status */}
        <div>
          <LabelField htmlFor="approval_status">Approval Status</LabelField>
          <SearchableSelect
            value={filters.approval_status || ""}
            onChange={(e) => handleChange("approval_status", e.target.value)}
            placeholder="All approval states"
            options={[
              { label: "Draft", value: "draft" },
              { label: "Pending", value: "pending" },
              { label: "Approved", value: "approved" },
              { label: "Rejected", value: "rejected" },
            ]}
          />
        </div>

        {/* Risk Level */}
        <div>
          <LabelField htmlFor="risk_level">Risk Level</LabelField>
          <SearchableSelect
            value={filters.risk_level || ""}
            onChange={(e) => handleChange("risk_level", e.target.value)}
            placeholder="All Risk Levels"
            options={[
              { label: "Low", value: "low" },
              { label: "Medium", value: "medium" },
              { label: "High", value: "high" },
            ]}
          />
        </div>
      </div>
    </SearchCard>
  );
}
