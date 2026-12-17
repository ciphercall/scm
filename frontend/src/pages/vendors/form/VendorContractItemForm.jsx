import Card from "@/pages/vendors/Card";
import {
  LabelField,
  SelectField,
  InputField,
  TextareaField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect } from "react";

export default function VendorContractItemForm({ vendorContractItems={}, setVendorContractItems }) {
  const { vendorContractData, productData, fetchData } = useGlobalData();

  useEffect(() => {
    if (vendorContractData.length === 0) fetchData("vendorContract");
    if (productData.length === 0) fetchData("products");
  }, []);

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setVendorContractItems((prev) => ({
      ...prev,
      [name]: type === "number" ? Number(value) : value,
    }));
  };
if (!vendorContractItems) return null;
  return (
    <Card title="Vendor Contract Item Form">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">

        {/* Contract */}
        {/* <div>
          <LabelField htmlFor="contract_id">Contract</LabelField>
          <SelectField
            id="contract_id"
            name="contract_id"
            options={vendorContractData}
            value={vendorContractItems.contract_id || ""}
            onChange={handleChange}
             required={true}
          />
        </div> */}

        {/* Product */}
        <div>
          <LabelField htmlFor="product_id" required={true}>Product</LabelField>
          <SelectField
            id="product_id"
            name="product_id"
            options={productData}
            value={vendorContractItems.product_id || ""}
            onChange={handleChange}
             required={true}
          />
        </div>

        {/* Contract Price */}
        <div>
          <LabelField htmlFor="contract_price" required={true}>Contract Price</LabelField>
          <InputField
            type="number"
            id="contract_price"
            name="contract_price"
            placeholder="0.00"
            value={vendorContractItems.contract_price || ""}
            onChange={handleChange}
             
          />
        </div>

        {/* Rebate (JSON) */}
        <div className="md:col-span-2 xl:col-span-2">
          <LabelField htmlFor="rebate">Rebate (JSON)</LabelField>
          <TextareaField
            id="rebate"
            name="rebate"
            placeholder='e.g. {"discount_percent": 5}'
            value={vendorContractItems.rebate || ""}
            onChange={handleChange}
          />
        </div>

      </div>
    </Card>
  );
}