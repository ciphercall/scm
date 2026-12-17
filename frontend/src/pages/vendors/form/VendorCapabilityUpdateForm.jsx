import Card from "@/pages/vendors/Card";
import {
  LabelField,
  SelectField,
  InputField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect,useState } from "react";
import VendorCategoryCapabilitiesService from "../../../services/VendorCategoryCapabilitiesService";
import { toast } from "react-toastify";

export default function VendorCapabilityUpdateForm({
  capability,
  // capabilityForm,
  // setCapabilityForm,
  onSuccess,
}) {
  const { vendorData, categoryData, productData, fetchData } = useGlobalData();

   const [capabilityForm, setCapabilityForm] = useState({});
  useEffect(() => {
    if (vendorData.length === 0) fetchData("vendor");
    if (categoryData.length === 0) fetchData("categories");
    if (productData.length === 0) fetchData("products");
  }, []);

  // Populate form with existing capability data
  useEffect(() => {
    if (capability && Object.keys(capability).length > 0) {
      setCapabilityForm({
        id: capability.id,
       vendor_id: capability.vendor?.id || "",
        category_id: capability.category_id || "",
        product_id: capability.product_id || "",
       vendor_group: capability.vendor_group || "",
        capability_level: capability.capability_level || "standard",
        default_lead_days: capability.default_lead_days || 0,
        moq: capability.moq || 0,
        status: capability.status || "active",
      });
    }
  }, [capability, setCapabilityForm]);

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setCapabilityForm((prevData) => ({
      ...prevData,
      [name]: type === "number" ? Number(value) : value,
    }));
  };

  // const handleUpdate = async (e) => {
  //   e.preventDefault();
  //   const service = new VendorCategoryCapabilitiesService();
  //   await service.update(capabilityForm.id, capabilityForm);
  //   toast.success("Updated!");
  //   onSuccess(); // Refreshes the parent
  // };

  const handleUpdate = async (e) => {
    if (e) e.preventDefault();
    try {
      // Laravel PATCH logic
      const payload = {
        ...capabilityForm,
        _method: "PATCH"
      };

      const service = new VendorCategoryCapabilitiesService();
      const response = await service.update(capabilityForm.id, payload);

      if (response) {
        toast.success("Vendor Capability updated successfully!");
        if (onSuccess) onSuccess(); // Refresh parent data automatically
      }
    } catch (error) {
      console.error("Update Error:", error);
      toast.error(error?.response?.data?.message || "Failed to update capability.");
    }
  };

  return (
    <Card title="Update Vendor Capability & Category">
      <form onSubmit={handleUpdate}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          
      {/* Vendor */}
        <div>
          <LabelField htmlFor="vendor_id">Vendor</LabelField>
          <SelectField
            id="vendor_id"
            name="vendor_id"
            options={vendorData}
            value={capabilityForm?.vendor_id || ""}
            onChange={handleChange}
            disabled={true} 
            className="opacity-70 cursor-not-allowed"
          />
          <p className="text-xs text-gray-400 mt-1">Vendor cannot be changed after creation.</p>
        </div>

        {/* Category */}
        <div>
          <LabelField htmlFor="category_id">Category</LabelField>
          <SelectField
            id="category_id"
            name="category_id"
            options={categoryData}
            value={capabilityForm?.category_id || ""}
            onChange={handleChange}
          />
        </div>

        {/* Product */}
        <div>
          <LabelField htmlFor="product_id">Product</LabelField>
          <SelectField
            id="product_id"
            name="product_id"
            options={productData}
            value={capabilityForm?.product_id || ""}
            onChange={handleChange}
          />
        </div>

        {/* Vendor Group */}
        <div>
          <LabelField htmlFor="vendor_group">Vendor Group</LabelField>
          <SelectField
            id="vendor_group"
            name="vendor_group"
            options={[
              { label: "Manufacturer", value: "manufacturer" },
              { label: "Distributor", value: "distributor" },
              { label: "Wholesaler", value: "wholesaler" },
              { label: "Retail Supplier", value: "retail_supplier" },
            ]}
            value={capabilityForm?.vendor_group || ""}
            onChange={handleChange}
          />
        </div>

        {/* Capability Level */}
        <div>
          <LabelField htmlFor="capability_level">Capability Level</LabelField>
          <SelectField
            id="capability_level"
            name="capability_level"
            options={[
              { label: "Standard", value: "standard" },
              { label: "Premium", value: "premium" },
              { label: "Strategic", value: "strategic" },
            ]}
            value={capabilityForm?.capability_level || "standard"}
            onChange={handleChange}
          />
        </div>

        {/* Lead Time */}
        <div>
          <LabelField htmlFor="default_lead_days">Lead Time (Days)</LabelField>
          <InputField
            type="number"
            id="default_lead_days"
            name="default_lead_days"
            value={capabilityForm?.default_lead_days || 0}
            onChange={handleChange}
          />
        </div>

        {/* MOQ */}
        <div>
          <LabelField htmlFor="moq">Minimum Order Quantity</LabelField>
          <InputField
            type="number"
            step="0.01"
            id="moq"
            name="moq"
            value={capabilityForm?.moq || 0}
            onChange={handleChange}
          />
        </div>

        </div>

        {/*  Submit Button */}
        <div className="mt-6 flex justify-end">
          <button 
            type="submit" 
            className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-6 rounded shadow-md transition duration-200"
          >
            Update Capability
          </button>
        </div>
      </form>
    </Card>
  );
}