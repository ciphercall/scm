import Card from "@/pages/vendors/Card";
import {
  LabelField,
  InputField,
  TextareaField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { ScmSearchableSelect } from "@/components/scm";
import { useEffect, useState } from "react";
import VendorService from "@/services/VendorService";
import { toast } from "react-toastify";

export default function VendorUpdateForm({
  vendor,
  onSuccess,
}) {
  const { companiesData, fetchData } = useGlobalData();
  const [vendorForm, setVendorForm] = useState({});
  const approvalStatusLabel = vendor?.approval_status || vendor?.approvalStatus || "draft";

  useEffect(() => {
    if (companiesData.length === 0) fetchData("companies");
  }, [companiesData.length, fetchData]);

  useEffect(() => {
    if (vendor && Object.keys(vendor).length > 0) {
      setVendorForm({
        id: vendor.id,
        company_id: vendor.company?.id || "", 
        vendor_code: vendor.vendorCode || "",
        legal_name: vendor.legal_name || "",
        display_name: vendor.display_name || "",
        vendor_category: vendor.category || "",
        vendor_type: vendor.type || "reseller",
        phone: vendor.contact?.phone || "",
        email: vendor.contact?.email || "",
        tin_no: vendor.compliance?.tin || "",
        vat_no: vendor.compliance?.vat || "",
        bin_no: vendor.compliance?.bin || "",
        trade_license_no: vendor.compliance?.tradeLicense || "",
        credit_limit: vendor.credit_limit || 0,
        payment_term_days: vendor.payment_term_days || vendor.paymentTermDays || 0,
        default_currency: vendor.default_currency || vendor.defaultCurrency || "BDT",
        risk_level: vendor.risk_level || "low",
        status: vendor.status || "active",
        search_text: vendor.search_text || "",
        has_detailed_profile: vendor.profile_state?.hasDetailedProfile || false,
      });
    }
  }, [vendor, setVendorForm]);

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setVendorForm((prevData) => ({
      ...prevData,
      [name]: type === "number" ? Number(value) : value,
    }));
  };

  const handleSelectChange = (name, value) => {
    setVendorForm((prevData) => ({
      ...prevData,
      [name]: value || "",
    }));
  };

  // const handleUpdate = async (e) => {
  //   e.preventDefault();
  //   const service = new VendorService();
  //   await service.update(vendorForm.id, vendorForm);
  //   toast.success("Updated!");
  //   onSuccess(); // Refreshes the parent
  // };

  const handleUpdate = async (e) => {
    if (e) e.preventDefault();

    if (vendorForm.vendor_category === "fixed" && !vendorForm.has_detailed_profile) {
      toast.error("Complete the vendor contact, banking, and address profile before promoting a local vendor to fixed.");
      return;
    }
    
    try {
      const payload = new FormData();
      payload.append("_method", "PATCH");

      // Append all form fields
      Object.entries(vendorForm).forEach(([key, value]) => {
        payload.append(key, value ?? "");
      });

      const response = await new VendorService().update(vendorForm.id, payload);
      
      if (response) {
        toast.success("Vendor basic info updated!");
        if (onSuccess) onSuccess(); // This triggers the parent to re-fetch data
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to update vendor.");
    }
  };

  return (
    <Card title="Update Vendor Information">
      {/* 1. Wrap the grid in a form */}
      <form onSubmit={handleUpdate}>
        {vendorForm.vendor_category === "fixed" && !vendorForm.has_detailed_profile && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            This vendor is being targeted as a fixed vendor, but the detailed contact and banking profile is still incomplete. Finish that profile before changing the onboarding category here.
          </div>
        )}
        <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
          Approval workflow stays separate from the basic vendor edit form. Current approval status: <span className="font-semibold capitalize">{approvalStatusLabel}</span>.
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          
            {/* Vendor Code */}
        <div>
          <LabelField htmlFor="vendor_code">Vendor Code</LabelField>
          <InputField
            type="text"
            id="vendor_code"
            name="vendor_code"
            placeholder="e.g. V-1001"
            value={vendorForm?.vendor_code || ""}
            onChange={handleChange}
            readOnly // This makes it uneditable
            className="bg-gray-100 cursor-not-allowed"
          />
        </div>

        {/* Legal Name */}
        <div>
          <LabelField htmlFor="legal_name">Legal Name</LabelField>
          <InputField
            type="text"
            id="legal_name"
            name="legal_name"
            placeholder="Official Legal Name"
            value={vendorForm?.legal_name || ""}
            onChange={handleChange}
          />
        </div>

        {/* Display Name */}
        <div>
          <LabelField htmlFor="display_name">Display Name</LabelField>
          <InputField
            type="text"
            id="display_name"
            name="display_name"
            placeholder="Common Name"
            value={vendorForm?.display_name || ""}
            onChange={handleChange}
          />
        </div>

         {/* Company */}
                <div>
                  <LabelField htmlFor="company_id">Company</LabelField>
                  <ScmSearchableSelect
                    options={companiesData}
                    value={vendorForm?.company_id || ""}
                    onChange={(value) => handleSelectChange("company_id", value)}
                    placeholder="Select company"
                  />
                </div>

        {/* Vendor Category */}
        <div>
          <LabelField htmlFor="vendor_category">Onboarding Category</LabelField>
          <ScmSearchableSelect
            options={[
              { label: "Local vendor", value: "local" },
              { label: "Fixed vendor", value: "fixed" },
            ]}
            value={vendorForm?.vendor_category || ""}
            onChange={(value) => handleSelectChange("vendor_category", value)}
          />
        </div>

        {/* Vendor Type */}
        <div>
          <LabelField htmlFor="vendor_type">Business Type</LabelField>
          <ScmSearchableSelect
            options={[
              { label: "Manufacturer", value: "manufacturer" },
              { label: "Reseller", value: "reseller" },
            ]}
            value={vendorForm?.vendor_type || "reseller"}
            onChange={(value) => handleSelectChange("vendor_type", value)}
          />
        </div>

        {/* Phone */}
        <div>
          <LabelField htmlFor="phone">Phone</LabelField>
          <InputField
            type="text"
            id="phone"
            name="phone"
            placeholder="Contact number"
            value={vendorForm?.phone || ""}
            onChange={handleChange}
          />
        </div>

        {/* Email */}
        <div>
          <LabelField htmlFor="email">Email</LabelField>
          <InputField
            type="email"
            id="email"
            name="email"
            placeholder="Email address"
            value={vendorForm?.email || ""}
            onChange={handleChange}
          />
        </div>

        {/* TIN Number */}
        <div>
          <LabelField htmlFor="tin_no">TIN No.</LabelField>
          <InputField
            type="text"
            id="tin_no"
            name="tin_no"
            placeholder="TIN number"
            value={vendorForm?.tin_no || ""}
            onChange={handleChange}
          />
        </div>

        {/* VAT Number */}
        <div>
          <LabelField htmlFor="vat_no">VAT No.</LabelField>
          <InputField
            type="text"
            id="vat_no"
            name="vat_no"
            placeholder="VAT number"
            value={vendorForm?.vat_no || ""}
            onChange={handleChange}
          />
        </div>

        {/* BIN Number */}
        <div>
          <LabelField htmlFor="bin_no">BIN No.</LabelField>
          <InputField
            type="text"
            id="bin_no"
            name="bin_no"
            placeholder="BIN number"
            value={vendorForm?.bin_no || ""}
            onChange={handleChange}
          />
        </div>

        {/* Trade License */}
        <div>
          <LabelField htmlFor="trade_license_no">Trade License No.</LabelField>
          <InputField
            type="text"
            id="trade_license_no"
            name="trade_license_no"
            placeholder="License number"
            value={vendorForm?.trade_license_no || ""}
            onChange={handleChange}
          />
        </div>

        {/* Credit Limit */}
        <div>
          <LabelField htmlFor="credit_limit">Credit Limit</LabelField>
          <InputField
            type="number"
            id="credit_limit"
            name="credit_limit"
            placeholder="0.00"
            value={vendorForm?.credit_limit || 0}
            onChange={handleChange}
          />
        </div>

        {/* Payment Term Days */}
        <div>
          <LabelField htmlFor="payment_term_days">Payment Terms (Days)</LabelField>
          <InputField
            type="number"
            id="payment_term_days"
            name="payment_term_days"
            value={vendorForm?.payment_term_days || 0}
            onChange={handleChange}
          />
        </div>

        {/* Currency */}
        <div>
          <LabelField htmlFor="default_currency">Currency</LabelField>
          <InputField
            type="text"
            id="default_currency"
            name="default_currency"
            value={vendorForm?.default_currency || "BDT"}
            onChange={handleChange}
          />
        </div>

        {/* Risk Level */}
        <div>
          <LabelField htmlFor="risk_level">Risk Level</LabelField>
          <ScmSearchableSelect
            options={[
              { label: "Low", value: "low" },
              { label: "Medium", value: "medium" },
              { label: "High", value: "high" },
            ]}
            value={vendorForm?.risk_level || "medium"}
            onChange={(value) => handleSelectChange("risk_level", value)}
          />
        </div>

        {/* Operational Status */}
        <div>
          <LabelField htmlFor="status">Status</LabelField>
          <ScmSearchableSelect
            options={[
              { label: "Active", value: "active" },
              { label: "Inactive", value: "inactive" },
              { label: "Suspended", value: "suspended" },
              { label: "Blacklisted", value: "blacklisted" },
            ]}
            value={vendorForm?.status || "active"}
            onChange={(value) => handleSelectChange("status", value)}
          />
        </div>

        {/* Search Text / Internal Notes */}
        <div className="md:col-span-2 xl:col-span-3">
          <LabelField htmlFor="search_text">Internal Notes / Search Text</LabelField>
          <TextareaField
            id="search_text"
            name="search_text"
            placeholder="Enter tags or notes for searching..."
            value={vendorForm?.search_text || ""}
            onChange={handleChange}
          />
        </div>
        </div>

        {/* 2. Save button */}
        <div className="mt-6 flex justify-end">
          <button 
            type="submit" 
            className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-6 rounded shadow-md transition duration-200"
          >
            Update  Vendor
          </button>
        </div>
      </form>
    </Card>
  );
}