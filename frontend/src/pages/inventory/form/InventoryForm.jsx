import Card from "@/pages/inventory/Card";
import {
  LabelField,
  SelectField,
  InputField,
  TextareaField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect, useState } from "react";

export default function InventoryForm({
  inventoryForm ={}, 
  setInventoryForm  ,
}) {
  const { companiesData, productData, unitData, fetchData } = useGlobalData();
  const [lookupSyncing, setLookupSyncing] = useState(false);

  useEffect(() => {
    if (companiesData.length === 0) fetchData("companies");
    if (productData.length === 0) fetchData("products");
    if (unitData.length === 0) fetchData("unit");
  }, []);

  const handleSyncLookups = async () => {
    setLookupSyncing(true);
    try {
      await Promise.all([
        fetchData("companies"),
        fetchData("products"),
        fetchData("unit"),
      ]);
    } finally {
      setLookupSyncing(false);
    }
  };

// const handleChange = (e) => {
//   const { name, value } = e.target;

//   setInventoryForm((prev) => ({
//     ...prev,
//     [name]: value,
//   }));
// };
const handleChange = (e) => {
  const { name, value, type } = e.target;

  setInventoryForm((prev) => ({
    ...prev,
    // If the input type is number or it's an ID field, convert to Number
    [name]: type === "number" || name.endsWith("Id") 
      ? (value === "" ? null : Number(value)) 
      : value,
  }));
};
  return (
  <Card
   title="Create Inventory"
   onSync={handleSyncLookups}
   syncing={lookupSyncing}
   syncLabel="Sync inventory create lookups"
  >
  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">

    {/* Product Selection */}
    <div>
      <LabelField htmlFor="productId" required={true}>Product</LabelField>
      <SelectField
        id="productId"
        name="productId"
        options={productData} // Ensure you fetch this from your products API
        value={inventoryForm?.productId || ""}
        onChange={handleChange}
      />
    </div>

    {/* Unit Selection */}
    <div>
      <LabelField htmlFor="unitId" required={true}>Unit</LabelField>
      <SelectField
        id="unitId"
        name="unitId"
        options={unitData} // Ensure you fetch this from your units API
        value={inventoryForm?.unitId || ""}
        onChange={handleChange}
      />
    </div>

    {/* Quantity */}
    <div>
      <LabelField htmlFor="quantity" required={true}>Quantity</LabelField>
      <InputField
        type="number"
        id="quantity"
        name="quantity"
        placeholder="Enter quantity"
        value={inventoryForm?.quantity || ""}
        onChange={handleChange}
      />
    </div>

    {/* Date */}
    <div>
      <LabelField htmlFor="date" required={true}>Date</LabelField>
      <InputField
        type="date"
        id="date"
        name="date"
        value={inventoryForm?.date || ""}
        onChange={handleChange}
      />
    </div>

    {/* Company (Optional) */}
    <div>
      <LabelField htmlFor="companyId">Company</LabelField>
      <SelectField
        id="companyId"
        name="companyId"
        options={companiesData}
        value={inventoryForm?.companyId || ""}
        onChange={handleChange}
      />
    </div>

    {/* Sales Endpoint ID  */}
    <div>
      <LabelField htmlFor="sales_endpoint_id">Sales Endpoint</LabelField>
      <InputField
        type="number"
        id="sales_endpoint_id"
        name="sales_endpoint_id"
        placeholder="Endpoint ID"
        value={inventoryForm?.sales_endpoint_id || ""}
        onChange={handleChange}
      />
    </div>

  </div>
</Card>
  );
}