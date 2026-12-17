import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import InventoryUpdateForm from "./form/InventoryUpdateForm";

// Services
import InventoryService from "@/services/InventoryService";

export default function UpdateSbu() {
  const { id } = useParams();
  const navigate = useNavigate();
  const inventoryService = new InventoryService();

  // ✅ State matches the cost_centers migration
  const [inventoryForm, setInventoryForm] = useState({
    sbuCode: "",
    sbuName: "",
    sbuNameBn: "",
    companyId: "",
    description: "",
    status: "active",
  });

  // 🟢 Load existing data
  useEffect(() => {
    (async () => {
      try {
        const res = await inventoryService.getOne(id);
        const data = res.data ? res.data : res;

        setInventoryForm({
          id: data.id,
        companyId: data.companyId || "",
        unitId: data.unitId || "",
        productId: data.productId || "",
        sales_endpoint_id: data.sales_endpoint_id || "",
        quantity: data.quantity || "",
        date: data.date || "",
        });
      } catch (err) {
        console.error("Error loading cost center:", err);
        toast.error("Failed to load cost center information.");
      }
    })();
  }, [id]);

  // 🟢 Handle Update
  const handleUpdate = async (e) => {
    e.preventDefault();

    try {
      const payload = {
        id: inventoryForm.id,
        companyId: inventoryForm.companyId || "",
        unitId: inventoryForm.unitId || "",
        productId: inventoryForm.productId || "",
        sales_endpoint_id: inventoryForm.sales_endpoint_id || "",
        quantity: inventoryForm.quantity || "",
        date: inventoryForm.date || "",
      };

      await inventoryService.update(id, payload);
      toast.success("Sbu updated successfully!");
      navigate("/sbus");
    } catch (error) {
      console.error("Error updating cost center:", error);
      toast.error("Failed to update cost center. Please try again.");
    }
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

      <InventoryUpdateForm
        inventoryForm={inventoryForm}
        setInventoryForm={setInventoryForm}
        isUpdate={true} 
      />

      <div className="mt-6 flex justify-end gap-2">
        <button
          className="rounded bg-green-500 px-6 py-2 font-bold text-white hover:bg-green-700 transition-colors"
          onClick={handleUpdate}
        >
          Update Inventory
        </button>
      </div>
    </div>
  );
}