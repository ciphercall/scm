import Card from "@/pages/vendors/Card";
import {
  LabelField,
  SelectField,
  InputField,
  TextareaField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect , useState} from "react";
import VendorContractItemService from "@/services/VendorContractItemService"; 
import { toast } from "react-toastify";

export default function VendorContractItemUpdateForm({
  contractItem,       
  // contractItemForm,
  // setContractItemForm,
  onSuccess,          
}) {
  const { vendorContractData, productData, fetchData } = useGlobalData();
   const [contractItemForm, setContractItemForm] = useState({});
  useEffect(() => {
   if (!vendorContractData || vendorContractData.length === 0) {
    fetchData("vendorContract");
  }

  if (!productData || productData.length === 0) {
    fetchData("products");
  }
  }, []);

  useEffect(() => {
    if (contractItem ) {
      setContractItemForm({
        id: contractItem.id,
        contract_id: contractItem.contract?.id || "",
        product_id: contractItem.product?.id || "",
        contract_price: contractItem.contractPrice || 0,
        rebate: contractItem.rebateInfo
          ? JSON.stringify(contractItem.rebateInfo)
          : "",
      }[vendorContractData, productData]);
    }
  }, [contractItem, setContractItemForm]);

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setContractItemForm((prev) => ({
      ...prev,
      [name]: type === "number" ? Number(value) : value,
    }));
  };

  // const handleUpdate = async (e) => {
  //   e.preventDefault();
  //   const service = new VendorContractItemService();
  //   await service.update(contractItemForm.id, contractItemForm);
  //   toast.success("Updated!");
  //   onSuccess(); 
  // };

  const handleUpdate = async (e) => {
    if (e) e.preventDefault();
    try {
      const payload = {
        ...contractItemForm,
        _method: "PATCH"
      };

      await new VendorContractItemService().updateContractItem(contractItemForm.id, payload);
      toast.success("Pricing for this item updated!");
      if (onSuccess) onSuccess(); 
    } catch (err) {
      toast.error("Update failed.");
    }
  };

  return (
    <Card title="Update Pricing & Rebates">
      <form onSubmit={handleUpdate}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {/* Contract */}
        <div>
          <LabelField htmlFor="contract_id">Contract</LabelField>
          <SelectField
            id="contract_id"
            name="contract_id"
            options={vendorContractData}
            value={contractItemForm?.contract_id || ""}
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
            value={contractItemForm?.product_id || ""}
            onChange={handleChange}
          />
        </div>

        {/* Contract Price */}
        <div>
          <LabelField htmlFor="contract_price">Contract Price</LabelField>
          <InputField
            type="number"
            id="contract_price"
            name="contract_price"
            placeholder="0.00"
            value={contractItemForm?.contract_price || 0}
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
            value={contractItemForm?.rebate || ""}
            onChange={handleChange}
          />
        </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button type="submit" className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded font-bold hover:bg-indigo-700">
            Save Pricing Item
          </button>
        </div>
      </form>
    </Card>
  );
}