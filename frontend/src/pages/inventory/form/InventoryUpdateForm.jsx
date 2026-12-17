import Card from "@/pages/inventory/Card";
import { LabelField, SelectField, InputField } from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect, useState } from "react";
import InventoryService from "@/services/InventoryService"; 
import { toast } from "react-toastify";

export default function InventoryUpdateForm({
  inventoryForm = {}, 
  setInventoryForm, // Corrected casing
  initialData = {},  // Pass the existing record here
  onSuccess,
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

  // Sync initial data to form state
  useEffect(() => {
    if (initialData && Object.keys(initialData).length > 0) {
      setInventoryForm({
        id: initialData.id,
        companyId: initialData.companyId || "",
        unitId: initialData.unitId || "",
        productId: initialData.productId || "",
        sales_endpoint_id: initialData.sales_endpoint_id || "",
        quantity: initialData.quantity || "",
        date: initialData.date || "",
      });
    }
  }, [initialData, setInventoryForm]);
  


  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setInventoryForm((prev) => ({
      ...prev,
      [name]: type === "number" ? Number(value) : value,
    }));
  };

  return (
    <Card
      title="Update Inventory"
      onSync={handleSyncLookups}
      syncing={lookupSyncing}
      syncLabel="Sync inventory update lookups"
    >
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">

      {/* Product  */}
      <div>
        <LabelField htmlFor="productId" required={true}>Product</LabelField>
        <SelectField
          id="productId"
          name="productId"
          options={productData} 
          value={inventoryForm?.productId || ""}
          onChange={handleChange}
        />
      </div>

      {/* Unit  */}
      <div>
        <LabelField htmlFor="unitId" required={true}>Unit</LabelField>
        <SelectField
          id="unitId"
          name="unitId"
          options={unitData} 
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

      {/* Company  */}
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

      {/* Sales Endpoint ID (Optional/Technical) */}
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