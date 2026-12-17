import Card from "@/pages/vendors/Card";
import {
  LabelField,
  SelectField,
  InputField,
  TextareaField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect,useState } from "react";
import VendorInfoService from "@/services/VendorInfoService";
import { toast } from "react-toastify";

export default function VendorInfoUpdateForm({
  vendorInfo,
  // vendorInfoForm,
  // setVendorInfoForm,
  onSuccess,
}) {
  const { vendorData, fetchData } = useGlobalData();
   const [vendorInfoForm, setVendorInfoForm] = useState({});

  useEffect(() => {
    if (vendorData.length === 0) fetchData("vendor");
  }, []);

  useEffect(() => {
    // if (vendorInfo && Object.keys(vendorInfo).length > 0) {
     if (vendorInfo) {
      setVendorInfoForm({
        id: vendorInfo.id,
        vendor_id: vendorInfo.vendor?.id || "",
        contact_name: vendorInfo.contact_name || "",
        role: vendorInfo.role || "sales",
        bank_name: vendorInfo.bank?.name || "",      
        branch_name: vendorInfo.bank?.branch || "",  
        account_name: vendorInfo.bank?.accountName || "",
        account_no: vendorInfo.bank?.accountNo || "",
        
        address_line1: vendorInfo.address?.line1 || "",
        city: vendorInfo.address?.city || "",
        postal_code: vendorInfo.address?.postalCode || "", 
        country_code: vendorInfo.address?.country || "BD",
    });
    }
  }, [vendorInfo]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setVendorInfoForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  // const handleUpdate = async (e) => {
  //   e.preventDefault();
  //   const service = new VendorInfoService();
  //   await service.update(vendorInfoForm.id, vendorInfoForm);
  //   toast.success("Updated!");
  //   onSuccess(); 
  // };

  const handleUpdate = async (e) => {
    if (e) e.preventDefault();
    try {
      const payload = new FormData();
      payload.append("_method", "PATCH");

      Object.entries(vendorInfoForm).forEach(([key, value]) => {
        payload.append(key, value ?? "");
      });

      const response = await new VendorInfoService().update(
        vendorInfoForm.id,
        payload
      );

      if (response) {
        toast.success("Vendor Contact & Bank Info updated!");
        if (onSuccess) onSuccess(); 
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || "Update failed.");
    }
  };

  return (
    <Card title="Update Vendor Contact & Bank Info">
      <form onSubmit={handleUpdate}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {/* Vendor */}
        <div>
          <LabelField htmlFor="vendor_id">Vendor</LabelField>
          <SelectField
            id="vendor_id"
            name="vendor_id"
            options={vendorData}
            value={vendorInfoForm?.vendor_id || ""}
            onChange={handleChange}
          />
        </div>

        {/* Contact Name */}
        <div>
          <LabelField htmlFor="contact_name">Contact Name</LabelField>
          <InputField
            id="contact_name"
            name="contact_name"
            value={vendorInfoForm?.contact_name || ""}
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
            value={vendorInfoForm?.role || "sales"}
            onChange={handleChange}
          />
        </div>

        {/* Alt Phone */}
        <div>
          <LabelField htmlFor="alt_phone">Alt Phone</LabelField>
          <InputField
            id="alt_phone"
            name="alt_phone"
            value={vendorInfoForm?.alt_phone || ""}
            onChange={handleChange}
          />
        </div>

        {/* Bank Name */}
        <div>
          <LabelField htmlFor="bank_name">Bank Name</LabelField>
          <InputField
            id="bank_name"
            name="bank_name"
            value={vendorInfoForm?.bank_name || ""}
            onChange={handleChange}
          />
        </div>

        {/* Branch */}
        <div>
          <LabelField htmlFor="branch_name">Branch</LabelField>
          <InputField
            id="branch_name"
            name="branch_name"
            value={vendorInfoForm?.branch_name || ""}
            onChange={handleChange}
          />
        </div>

        {/* Account Name */}
        <div>
          <LabelField htmlFor="account_name">Account Name</LabelField>
          <InputField
            id="account_name"
            name="account_name"
            value={vendorInfoForm?.account_name || ""}
            onChange={handleChange}
          />
        </div>

        {/* Account Number */}
        <div>
          <LabelField htmlFor="account_no">Account No</LabelField>
          <InputField
            id="account_no"
            name="account_no"
            value={vendorInfoForm?.account_no || ""}
            onChange={handleChange}
          />
        </div>

        {/* Routing */}
        <div>
          <LabelField htmlFor="routing_no">Routing No</LabelField>
          <InputField
            id="routing_no"
            name="routing_no"
            value={vendorInfoForm?.routing_no || ""}
            onChange={handleChange}
          />
        </div>

        {/* Swift */}
        <div>
          <LabelField htmlFor="swift_code">Swift Code</LabelField>
          <InputField
            id="swift_code"
            name="swift_code"
            value={vendorInfoForm?.swift_code || ""}
            onChange={handleChange}
          />
        </div>

        {/* Address Line 1 */}
        <div className="md:col-span-2">
          <LabelField htmlFor="address_line1">Address Line 1</LabelField>
          <TextareaField
            id="address_line1"
            name="address_line1"
            value={vendorInfoForm?.address_line1 || ""}
            onChange={handleChange}
          />
        </div>

        {/* Address Line 2 */}
        <div className="md:col-span-2">
          <LabelField htmlFor="address_line2">Address Line 2</LabelField>
          <TextareaField
            id="address_line2"
            name="address_line2"
            value={vendorInfoForm?.address_line2 || ""}
            onChange={handleChange}
          />
        </div>

        {/* City */}
        <div>
          <LabelField htmlFor="city">City</LabelField>
          <InputField
            id="city"
            name="city"
            value={vendorInfoForm?.city || ""}
            onChange={handleChange}
          />
        </div>

        {/* District */}
        <div>
          <LabelField htmlFor="district">District</LabelField>
          <InputField
            id="district"
            name="district"
            value={vendorInfoForm?.district || ""}
            onChange={handleChange}
          />
        </div>

        {/* Postal Code */}
        <div>
          <LabelField htmlFor="postal_code">Postal Code</LabelField>
          <InputField
            id="postal_code"
            name="postal_code"
            value={vendorInfoForm?.postal_code || ""}
            onChange={handleChange}
          />
        </div>

        {/* Country */}
        <div>
          <LabelField htmlFor="country_code">Country</LabelField>
          <InputField
            id="country_code"
            name="country_code"
            value={vendorInfoForm?.country_code || "BD"}
            onChange={handleChange}
          />
        </div>

        {/* Zone */}
        <div>
          <LabelField htmlFor="zone">Zone</LabelField>
          <InputField
            id="zone"
            name="zone"
            value={vendorInfoForm?.zone || ""}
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
            ]}
            value={vendorInfoForm?.status || "active"}
            onChange={handleChange}
          />
        </div>
        </div>
        
        <div className="mt-6 flex justify-end">
          <button type="submit" className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-6 rounded shadow-md transition">
            Update Contact & Bank Info
          </button>
        </div>
      </form>
    </Card>
  );
}