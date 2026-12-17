import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";

// Internal Components
import InventoryForm from "./form/InventoryForm"; // Ensure your form component exists

// Services
import InventoryService from "@/services/InventoryService"; 
import { getErrorMessage } from "@/lib/errorEnvelope";

export default function CreateInventory() {
  const navigate = useNavigate();

 const [inventoryForm, setInventoryForm] = useState({
    unitId: "",
    productId: "",
    companyId: "",
    sales_endpoint_id: "",
    quantity: "",
    date: "",
  });

  // 🟢 Submit
  const handleCreateSubmit = async () => {
  try {
    setReloading(true);
      e.preventDefault();
    const cleanedPayload = {
      ...inventoryForm,
      companyId: parseInt(inventoryForm.companyId) || null,
      productId: parseInt(inventoryForm.productId) || null,
      unitId: parseInt(inventoryForm.unitId) || null,
    };
    
    const inventoryService = new InventoryService();

    await inventoryService.create(cleanedPayload);
    
    toast.success("Inventory created successfully");
    setShowCreateModal(false);
    setInventoryForm(initialFormState);
    fetchSbu();
  } catch (error) {
    console.error("Submission Error:", error.response?.data || error);
    toast.error(getErrorMessage(error, "Could not save this record. Please check the form and try again."));
  } finally {
    setReloading(false);
  }
};

  

  // 🟢 Reset
  const handleReset = () => {
  setInventoryForm({
    unitId: "",
    productId: "",
    companyId: "",
    sales_endpoint_id: "",
    quantity: "",
    date: "",
  });
};

  return (
    <div className="p-4">
      <div className="my-2 flex justify-end gap-4">
        <Link to="/cost-centers">
          <Button
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500 text-white"
          />
        </Link>
      </div>

      <InventoryForm
       inventoryForm={inventoryForm} 
  setInventoryForm={setInventoryForm}
      />

      <div className="mt-6 flex justify-end gap-2">
        <button
          type="reset"
          className="rounded bg-red-500 px-4 py-2 font-bold text-white transition-colors hover:bg-red-600"
          onClick={handleReset}
        >
          Reset
        </button>
        <button
          className="rounded bg-green-500 px-4 py-2 font-bold text-white transition-colors hover:bg-green-700"
          onClick={handleCreateSubmit}
        >
         Create
        </button>
      </div>
    </div>
  );
}