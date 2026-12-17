import Card from "@/pages/vendors/Card";
import {
  LabelField,
  SelectField,
  InputField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect } from "react";

export default function VendorCapabilityForm({
  vendorCapabilities = {},
  setVendorCapabilities,
}) {
  const {
    categoryData,
    productData,
    fetchData,
  } = useGlobalData();

  const capabilityState = Array.isArray(vendorCapabilities) ? {} : (vendorCapabilities || {});
  const filteredProductData = capabilityState.category_id
    ? productData.filter(
        (option) => String(option.categoryId) === String(capabilityState.category_id),
      )
    : productData;

  useEffect(() => {
    if (categoryData.length === 0) fetchData("categories");
    if (productData.length === 0) fetchData("products");
  }, []);

  


  const handleChange = (e) => {
    const { name, value, type } = e.target;

    setVendorCapabilities((prev) => {
      const nextState = {
        ...(Array.isArray(prev) ? {} : prev),
        [name]: type === "number" ? Number(value) : value,
      };

      if (name === "category_id" && nextState.product_id) {
        const productStillValid = productData.some(
          (option) => String(option.value) === String(nextState.product_id)
            && String(option.categoryId) === String(nextState.category_id),
        );

        if (!productStillValid) {
          nextState.product_id = "";
        }
      }

      return nextState;
    });
  };

  return (
    <Card title="Vendor Category Capability">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">

        {/* Vendor */}
        {/* <div>
          <LabelField htmlFor="vendor_id" required={true}>Vendor</LabelField>
          <SelectField
            id="vendor_id"
            name="vendor_id"
            options={vendorData}
          //   options={vendorData.map(v => ({ 
          //   label: v.display_name || v.legal_name, 
          //   value: v.id 
          // }))}
            value={vendorCapabilities.vendor_id || ""}
            onChange={handleChange}
            required={true}
          />
        </div> */}

        {/* Category */}
        <div>
          <LabelField htmlFor="category_id" required={true}>Category</LabelField>
          <SelectField
            id="category_id"
            name="category_id"
            options={categoryData}
            value={capabilityState.category_id || ""}
            onChange={handleChange}
            required={true}
          
          />
        </div>

        {/* Product  */}
        <div>
          <LabelField htmlFor="product_id">Product</LabelField>
          <SelectField
            id="product_id"
            name="product_id"
            options={filteredProductData}
            value={capabilityState.product_id || ""}
            onChange={handleChange}
            placeholder={capabilityState.category_id ? "Select product..." : "Select category first or search all products..."}
            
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
            value={capabilityState.vendor_group || ""}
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
            value={capabilityState.capability_level || "standard"}
            onChange={handleChange}
          />
        </div>

        {/* Lead Days */}
        <div>
          <LabelField htmlFor="default_lead_days">Lead Time (Days)</LabelField>
          <InputField
            type="number"
            id="default_lead_days"
            name="default_lead_days"
            value={capabilityState.default_lead_days || 0}
            onChange={handleChange}
          />
        </div>

        {/* MOQ */}
        <div>
          <LabelField htmlFor="moq">Minimum Order Quantity (MOQ)</LabelField>
          <InputField
            type="number"
            id="moq"
            name="moq"
            step="0.01"
            value={capabilityState.moq || 0}
            onChange={handleChange}
          />
        </div>
      </div>
    </Card>
  );
}