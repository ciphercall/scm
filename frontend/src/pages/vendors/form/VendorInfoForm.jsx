import Card from "@/pages/vendors/Card";
import {
  LabelField,
  SelectField,
  InputField,
  TextareaField,
} from "@/components/ui/FromField";


export default function VendorInfoForm({
  vendorInfoForm={},
  setVendorInfoForm,
  // vendor = []
}) {

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    setVendorInfoForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  if (!vendorInfoForm) return null;
  return (
    <Card title="Vendor Contact & Bank Info">

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">

        {/* Vendor */}
        {/* <div>
          <LabelField htmlFor="vendor_id">Vendor</LabelField>
          <SelectField
            id="vendor_id"
            name="vendor_id"
            options={vendorData}
            value={vendorInfoForm.vendor_id || ""}
            onChange={handleChange}
          />
        </div> */}

        {/* Contact Name */}
        <div>
          <LabelField htmlFor="contact_name"  required={true}>Contact Name</LabelField>
          <InputField
            id="contact_name"
            name="contact_name"
            placeholder="Contact Person"
            value={vendorInfoForm.contact_name || ""}
            onChange={handleChange}
          />
        </div>

        {/* Role */}
        <div>
          <LabelField htmlFor="role">Role</LabelField>
          <SelectField
            id="role"
            name="role"
            options={[
              { label: "Sales", value: "sales" },
              { label: "Accounts", value: "accounts" },
              { label: "Manager", value: "manager" },
              { label: "Support", value: "support" },
            ]}
            value={vendorInfoForm.role || "sales"}
            onChange={handleChange}
          />
        </div>

        {/* Alt Phone */}
        <div>
          <LabelField htmlFor="alt_phone">Alt Phone</LabelField>
          <InputField
            id="alt_phone"
            name="alt_phone"
            placeholder="Alternative phone"
            value={vendorInfoForm.alt_phone || ""}
            onChange={handleChange}
          />
        </div>

        {/* Bank Name */}
        <div>
          <LabelField htmlFor="bank_name"  required={true}>Bank Name</LabelField>
          <InputField
            id="bank_name"
            name="bank_name"
            value={vendorInfoForm.bank_name || ""}
            onChange={handleChange}
          />
        </div>

        {/* Branch Name */}
        <div>
          <LabelField htmlFor="branch_name">Branch</LabelField>
          <InputField
            id="branch_name"
            name="branch_name"
            value={vendorInfoForm.branch_name || ""}
            onChange={handleChange}
          />
        </div>

        {/* Account Name */}
        <div>
          <LabelField htmlFor="account_name" required={true}>Account Name</LabelField>
          <InputField
            id="account_name"
            name="account_name"
            value={vendorInfoForm.account_name || ""}
            onChange={handleChange}
          />
        </div>

        {/* Account Number */}
        <div>
          <LabelField htmlFor="account_no" required={true}>Account No</LabelField>
          <InputField
            id="account_no"
            name="account_no"
            value={vendorInfoForm.account_no || ""}
            onChange={handleChange}
          />
        </div>

        {/* Routing No */}
        <div>
          <LabelField htmlFor="routing_no">Routing No</LabelField>
          <InputField
            id="routing_no"
            name="routing_no"
            value={vendorInfoForm.routing_no || ""}
            onChange={handleChange}
          />
        </div>

        {/* Swift Code */}
        <div>
          <LabelField htmlFor="swift_code">Swift Code</LabelField>
          <InputField
            id="swift_code"
            name="swift_code"
            value={vendorInfoForm.swift_code || ""}
            onChange={handleChange}
          />
        </div>

        {/* Address Line 1 */}
        <div className="md:col-span-2">
          <LabelField htmlFor="address_line1">Address Line 1</LabelField>
          <TextareaField
            id="address_line1"
            name="address_line1"
            value={vendorInfoForm.address_line1 || ""}
            onChange={handleChange}
          />
        </div>

        {/* Address Line 2 */}
        <div className="md:col-span-2">
          <LabelField htmlFor="address_line2">Address Line 2</LabelField>
          <TextareaField
            id="address_line2"
            name="address_line2"
            value={vendorInfoForm.address_line2 || ""}
            onChange={handleChange}
          />
        </div>

        {/* City */}
        <div>
          <LabelField htmlFor="city">City</LabelField>
          <InputField
            id="city"
            name="city"
            value={vendorInfoForm.city || ""}
            onChange={handleChange}
          />
        </div>

        {/* District */}
        <div>
          <LabelField htmlFor="district">District</LabelField>
          <InputField
            id="district"
            name="district"
            value={vendorInfoForm.district || ""}
            onChange={handleChange}
          />
        </div>

        {/* Postal Code */}
        <div>
          <LabelField htmlFor="postal_code">Postal Code</LabelField>
          <InputField
            id="postal_code"
            name="postal_code"
            value={vendorInfoForm.postal_code || ""}
            onChange={handleChange}
          />
        </div>

        {/* Country */}
        <div>
          <LabelField htmlFor="country_code">Country</LabelField>
          <InputField
            id="country_code"
            name="country_code"
            value={vendorInfoForm.country_code || "BD"}
            onChange={handleChange}
          />
        </div>

        {/* Zone */}
        <div>
          <LabelField htmlFor="zone">Zone</LabelField>
          <InputField
            id="zone"
            name="zone"
            value={vendorInfoForm.zone || ""}
            onChange={handleChange}
          />
        </div>

        {/* Status */}
        {/* <div>
          <LabelField htmlFor="status">Status</LabelField>
          <SelectField
            id="status"
            name="status"
            options={[
              { label: "Active", value: "active" },
              { label: "Inactive", value: "inactive" },
            ]}
            value={vendorInfoForm.status || "active"}
            onChange={handleChange}
          />
        </div> */}

      </div>
    </Card>
  );
}