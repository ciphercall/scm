import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import FrightUpdateForm from "./form/FrightUpdateForm";

// Services
import FrightRulesService from "@/services/FrightRulesService";

const initialFormState = {
  ruleCode: "",
  ruleName: "",
  chargeType: "flat",
  chargeValue: "",
  minOrderValue: "",
  maxWeight: "",
  vendorId: "",
  zoneId: "",
  companyId: "",
  description: "",
  status: "active",
};

const buildFrightPayload = (frightForm) => ({
  ...frightForm,
  chargeValue: Number(frightForm.chargeValue || 0),
  minOrderValue: frightForm.minOrderValue === "" || frightForm.minOrderValue === null ? null : Number(frightForm.minOrderValue),
  maxWeight: frightForm.maxWeight === "" || frightForm.maxWeight === null ? null : Number(frightForm.maxWeight),
  vendorId: frightForm.vendorId ? Number(frightForm.vendorId) : null,
  zoneId: frightForm.zoneId ? Number(frightForm.zoneId) : null,
  companyId: frightForm.companyId ? Number(frightForm.companyId) : null,
});

export default function UpdateFright() {
  const { id } = useParams();
  const navigate = useNavigate();
  const frightRulesService = new FrightRulesService();

  const [frightForm, setFrightForm] = useState(initialFormState);

  useEffect(() => {
    (async () => {
      try {
        const res = await frightRulesService.getOne(id);
        const data = res.data ? res.data : res;

        setFrightForm({
          ...initialFormState,
          ...data,
          companyId: data.companyId || data.company?.id || "",
          vendorId: data.vendorId || data.vendor?.id || "",
          zoneId: data.zoneId || data.zone?.id || "",
        });
      } catch (err) {
        console.error("Error loading freight rule:", err);
        toast.error("Failed to load freight rule.");
      }
    })();
  }, [id, frightRulesService]);

  const handleUpdate = async (e) => {
    e.preventDefault();

    try {
      await frightRulesService.update(id, {
        ...buildFrightPayload(frightForm),
        _method: "PATCH",
      });
      toast.success("Freight rule updated successfully");
      navigate("/fright-rules");
    } catch (error) {
      console.error("Error updating freight rule:", error);
      toast.error("Failed to update freight rule.");
    }
  };

  return (
    <div className="p-4">
      <div className="my-2 flex justify-end gap-4">
        <Link to="/fright-rules">
          <Button
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500 text-white"
          />
        </Link>
      </div>

      <FrightUpdateForm
        frightForm={frightForm}
        setFrightForm={setFrightForm}
        initialData={frightForm}
      />

      <div className="mt-6 flex justify-end gap-2">
        <button
          className="rounded bg-green-500 px-6 py-2 font-bold text-white hover:bg-green-700 transition-colors"
          onClick={handleUpdate}
        >
          Update Freight Rule
        </button>
      </div>
    </div>
  );
}