import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import TaxUpdateForm from "./form/TaxUpdateForm";

// Services
import TaxRulesService from "@/services/TaxRulesService";

const initialFormState = {
  taxCode: "",
  taxName: "",
  taxNameBn: "",
  companyId: "",
  categoryId: "",
  taxType: "",
  rate: "",
  isInclusive: 0,
  effectiveFrom: "",
  effectiveTo: "",
  description: "",
  status: "active",
};

const buildTaxPayload = (taxForm) => ({
  ...taxForm,
  companyId: taxForm.companyId ? Number(taxForm.companyId) : null,
  categoryId: taxForm.categoryId ? Number(taxForm.categoryId) : null,
  rate: Number(taxForm.rate || 0),
  isInclusive: Number(taxForm.isInclusive ?? 0),
});

export default function UpdateTax() {
  const { id } = useParams();
  const navigate = useNavigate();
  const taxRulesService = new TaxRulesService();

  const [taxForm, setTaxForm] = useState(initialFormState);

  useEffect(() => {
    (async () => {
      try {
        const res = await taxRulesService.getOne(id);
        const data = res.data ? res.data : res;

        setTaxForm({
          ...initialFormState,
          ...data,
          companyId: data.companyId || data.company?.id || "",
          categoryId: data.categoryId || data.category?.id || "",
          isInclusive: Number(data.isInclusive ?? 0),
        });
      } catch (err) {
        console.error("Error loading tax rule:", err);
        toast.error("Failed to load tax rule.");
      }
    })();
  }, [id, taxRulesService]);

  const handleUpdate = async (e) => {
    e.preventDefault();

    try {
      await taxRulesService.update(id, {
        ...buildTaxPayload(taxForm),
        _method: "PATCH",
      });
      toast.success("Tax rule updated successfully");
      navigate("/tax-rules");
    } catch (error) {
      console.error("Error updating tax rule:", error);
      toast.error("Failed to update tax rule.");
    }
  };

  return (
    <div className="p-4">
      <div className="my-2 flex justify-end gap-4">
        <Link to="/tax-rules">
          <Button
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500 text-white"
          />
        </Link>
      </div>

      <TaxUpdateForm
        taxForm={taxForm}
        setTaxForm={setTaxForm}
        initialData={taxForm}
      />

      <div className="mt-6 flex justify-end gap-2">
        <button
          className="rounded bg-green-500 px-6 py-2 font-bold text-white hover:bg-green-700 transition-colors"
          onClick={handleUpdate}
        >
          Update Tax Rule
        </button>
      </div>
    </div>
  );
}