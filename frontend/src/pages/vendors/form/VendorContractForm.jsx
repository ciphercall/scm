import Card from "@/pages/vendors/Card";
import {
  LabelField,
  SelectField,
  InputField,
  TextareaField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { createDraftItem } from "@/helpers/draftItemKeys";
import { useEffect } from "react";

const emptyContractItem = { product_id: "", contract_price: 0, rebate: "" };

const createVendorContractDraftItem = (overrides = {}) => createDraftItem(emptyContractItem, overrides, {
  prefix: "vendor-contract-form-item",
  stableFields: ["id", "product_id"],
});

export default function VendorContractForm({ vendorContracts = {}, setVendorContracts }) {
  const { companiesData, productData, fetchData } = useGlobalData();

  // Initialize items if missing to prevent map errors
  const items = vendorContracts.items || [];

  const handleItemChange = (index, e) => {
  const { name, value, type } = e.target;
  const updatedItems = [...vendorContracts.items];
  
  updatedItems[index] = {
    ...updatedItems[index],
    [name]: type === "number" ? Number(value) : value,
  };

  setVendorContracts(prev => ({ ...prev, items: updatedItems }));
};

  const addItem = () => {
  setVendorContracts(prev => ({
    ...prev,
      items: [...(prev.items || []), createVendorContractDraftItem()]
  }));
};
  useEffect(() => {
    if (companiesData.length === 0) fetchData("companies");
    if (productData.length === 0) fetchData("products");
  }, []);

  
  

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setVendorContracts((prev) => ({
      ...prev,
      [name]: type === "number" ? Number(value) : value,
    }));
  };

  if (!vendorContracts) return null;
  return (
    <Card title="Vendor Contract Form">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">

        {/* Company */}
        <div>
          <LabelField htmlFor="company_id"  required={true}>Company</LabelField>
          <SelectField
            id="company_id"
            name="company_id"
            options={companiesData}
            value={vendorContracts.company_id || ""}
            onChange={handleChange}
             required={true}
          />
        </div>

        {/* Vendor */}
        {/* <div>
          <LabelField htmlFor="vendor_id" required={true}>Vendor</LabelField>
          <SelectField
            id="vendor_id"
            name="vendor_id"
            options={vendorData}
            value={vendorContracts.vendor_id || ""}
            onChange={handleChange}
             required={true}
          />
        </div> */}

        {/* Contract Number */}
        <div>
          <LabelField htmlFor="contract_no" required={true}>Contract Number</LabelField>
          <InputField
            type="text"
            id="contract_no"
            name="contract_no"
            value={vendorContracts.contract_no || ""}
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
              { label: "Closed", value: "closed" },
              { label: "Cancelled", value: "cancelled" },
            ]}
            value={vendorContracts.status || "active"}
            onChange={handleChange}
          />
        </div> */}

        {/* Start Date */}
        <div>
          <LabelField htmlFor="start_date" required={true}>Start Date</LabelField>
          <InputField
            type="date"
            id="start_date"
            name="start_date"
           value={vendorContracts.start_date?.slice(0,10) || ""}
            onChange={handleChange}
          />
        </div>

        {/* End Date */}
        <div>
          <LabelField htmlFor="end_date">End Date</LabelField>
          <InputField
            type="date"
            id="end_date"
            name="end_date"
            value={vendorContracts.end_date?.slice(0,10) || ""}
            onChange={handleChange}
          />
        </div>

        {/* Terms */}
        <div className="md:col-span-2 xl:col-span-2">
          <LabelField htmlFor="terms">Terms (JSON)</LabelField>
          <TextareaField
            id="terms"
            name="terms"
            placeholder='e.g. {"payment_terms": "30 days"}'
            value={vendorContracts.terms || ""}
            onChange={handleChange}
          />
        </div>

        {/* SLA */}
        <div className="md:col-span-2 xl:col-span-2">
          <LabelField htmlFor="sla">SLA (JSON)</LabelField>
          <TextareaField
            id="sla"
            name="sla"
            placeholder='e.g. {"delivery_time": "48 hours"}'
            value={vendorContracts.sla || ""}
            onChange={handleChange}
          />
        </div>
        <div className="col-span-full mt-4">
        <button 
          type="button" 
          onClick={addItem}
          className="bg-green-600 text-white px-4 py-2 rounded mb-4"
        >
          + Add Item
        </button>

            {items.map((item, index) => (
          <div key={item.clientKey || item.id || item.product_id || `vendor-contract-item-${index}`}  className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="md:col-span-2 xl:col-span-2">
        <LabelField htmlFor="sla">Product</LabelField>
      <SelectField 
        name="product_id" 
        options={productData} 
        value={item.product_id || ""} 
        onChange={(e) => handleItemChange(index, e)} 
      />
      </div>
       <div className="md:col-span-2 xl:col-span-2">
        <LabelField htmlFor="sla">Contract Price</LabelField>
      <InputField 
        type="number" 
        name="contract_price" 
        value={item.contract_price} 
        onChange={(e) => handleItemChange(index, e)} 
      />
      </div>
       <div className="md:col-span-2 xl:col-span-2">
        <LabelField htmlFor="sla">Rebate</LabelField>
      <TextareaField 
        name="rebate" 
        value={item.rebate} 
        onChange={(e) => handleItemChange(index, e)} 
      />
      </div>
    </div>
  ))}
</div>
      </div>
    </Card>
  );
}
