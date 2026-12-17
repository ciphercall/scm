import Card from "@/pages/vendors/Card";
import {
  LabelField,
  SelectField,
  InputField,
  TextareaField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect } from "react";

export default function VendorForm({
  vendorForm,
  setVendorForm,
}) {
  const { companiesData,fetchData } = useGlobalData();

  useEffect(() => {
    if (companiesData.length === 0) fetchData("companies");
  }, []);

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setVendorForm((prevData) => ({
      ...prevData,
      [name]: type === "number" ? Number(value) : value,
    }));
  };

  return (
    <Card title="Create Vendor">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        
        {/* Vendor Code */}
        {/* <div>
          <LabelField htmlFor="vendor_code">Vendor Code</LabelField>
          <InputField
            type="text"
            id="vendor_code"
            name="vendor_code"
            placeholder="e.g. VEND-001"
            value={vendorForm.vendor_code || ""}
            onChange={handleChange}
          />
        </div> */}

        {/* Legal Name */}
        <div>
          <LabelField htmlFor="legal_name"  required={true}>Legal Name</LabelField>
          <InputField
            type="text"
            id="legal_name"
            name="legal_name"
            placeholder="Official Company Name"
            value={vendorForm.legal_name || ""}
            onChange={handleChange}
           
          />
        </div>

        {/* Display Name */}
        <div>
          <LabelField htmlFor="display_name" required={true}>Display Name</LabelField>
          <InputField
            type="text"
            id="display_name"
            name="display_name"
            placeholder="Trading As / Short Name"
            value={vendorForm.display_name || ""}
            onChange={handleChange}
          />
        </div>
        {/* Company */}
        <div>
          <LabelField htmlFor="company_id"  required={true}>Company</LabelField>
          <SelectField
            id="company_id"
            name="company_id"
            options={companiesData}
            value={vendorForm.company_id || ""}
            onChange={handleChange}
             required={true}
          />
        </div>

        {/* Vendor Category */}
        <div>
          <LabelField htmlFor="vendor_category">Onboarding Category</LabelField>
          <SelectField
            id="vendor_category"
            name="vendor_category"
            options={[
              { label: "Local vendor", value: "local" },
              { label: "Fixed vendor", value: "fixed" },
            ]}
            value={vendorForm.vendor_category || ""}
            onChange={handleChange}
             required={true}
          />
        </div>

        {/* Vendor Type */}
        <div>
          <LabelField htmlFor="vendor_type" required={true}>Business Type</LabelField>
          <SelectField
            id="vendor_type"
            name="vendor_type"
            options={[
              { label: "Manufacturer", value: "manufacturer" },
              { label: "Reseller", value: "reseller" },
            ]}
            value={vendorForm.vendor_type || "reseller"}
            onChange={handleChange}
             required={true}
          />
        </div>

        {/* Contact: Phone */}
        <div>
          <LabelField htmlFor="phone">Phone</LabelField>
          <InputField
            type="text"
            id="phone"
            name="phone"
            placeholder="Phone number"
            value={vendorForm.phone || ""}
            onChange={handleChange}
          />
        </div>

        {/* Contact: Email */}
        <div>
          <LabelField htmlFor="email">Email</LabelField>
          <InputField
            type="email"
            id="email"
            name="email"
            placeholder="Email address"
            value={vendorForm.email || ""}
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
            placeholder="Tax ID Number"
            value={vendorForm.tin_no || ""}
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
            placeholder="VAT Registration Number"
            value={vendorForm.vat_no || ""}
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
            value={vendorForm.credit_limit || ""}
            onChange={handleChange}
             required={true}
          />
        </div>

        {/* Payment Terms (Days) */}
        <div>
          <LabelField htmlFor="payment_term_days">Payment Terms (Days)</LabelField>
          <InputField
            type="number"
            id="payment_term_days"
            name="payment_term_days"
            value={vendorForm.payment_term_days || 0}
            onChange={handleChange}
             required={true}
          />
        </div>

        {/* Risk Level */}
        <div>
          <LabelField htmlFor="risk_level">Risk Level</LabelField>
          <SelectField
            id="risk_level"
            name="risk_level"
            options={[
              { label: "Low", value: "low" },
              { label: "Medium", value: "medium" },
              { label: "High", value: "high" },
            ]}
            value={vendorForm.risk_level || "medium"}
            onChange={handleChange}
          />
        </div>

        {/* Status */}
        <div>
          <LabelField htmlFor="status">Status</LabelField>
          <SelectField
            id="status"
            name="status"
            options={[
              { label: "Active", value: "active" },
              { label: "Inactive", value: "inactive" },
              { label: "Suspended", value: "suspended" },
              { label: "Blacklisted", value: "blacklisted" },
            ]}
            value={vendorForm.status || "active"}
            onChange={handleChange}
             required={true}
          />
        </div>

        {/* Note / Search Text */}
        <div className="md:col-span-2 xl:col-span-3">
          <LabelField htmlFor="search_text">Additional Info / Search Keywords</LabelField>
          <TextareaField
            id="search_text"
            name="search_text"
            placeholder="Enter additional details for searching..."
            value={vendorForm.search_text || ""}
            onChange={handleChange}
          />
        </div>

      </div>
    </Card>
  );
}