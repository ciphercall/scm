import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";

import TaxForm from "./form/TaxForm";
import TaxRulesService from "@/services/TaxRulesService";

export default function CreateTax() {

  const taxRulesService = new TaxRulesService();

  const initialFormState = {
    taxCode: "",
    taxName: "",
    taxNameBn: "",
    companyId: "",
    categoryId: "",
    taxType: "",
    rate: "",
    isInclusive: false,
    description: "",
    status: "active",
  };

  const [taxForm, setTaxForm] = useState(initialFormState);
  const [loading, setLoading] = useState(false);

  // Submit
  const handleCreateSubmit = async () => {
    try {

      setLoading(true);

      const payload = {
        ...taxForm,
        companyId: parseInt(taxForm.companyId) || null,
        categoryId: parseInt(taxForm.categoryId) || null,
        rate: parseFloat(taxForm.rate) || 0,
      };

      console.log("Payload:", payload);
      await taxRulesService.create(payload);

      toast.success("Tax created successfully");

      setTaxForm(initialFormState);

    } catch (error) {

      console.error("Submission Error:", error.response?.data || error);
      toast.error("Failed to create tax");

    } finally {
      setLoading(false);
    }
  };

  // Reset
  const handleReset = () => {
    setTaxForm(initialFormState);
  };

  return (
    <div className="p-4">

      {/* Back Button */}
      <div className="my-2 flex justify-end gap-4">
        <Link to="/tax-rules">
          <Button
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500 text-white"
          />
        </Link>
      </div>

      {/* Form */}
      <TaxForm
        taxForm={taxForm}
        setTaxForm={setTaxForm}
      />

      {/* Actions */}
      <div className="mt-6 flex justify-end gap-2">

        <button
          type="reset"
          className="rounded bg-red-500 px-4 py-2 font-bold text-white hover:bg-red-600"
          onClick={handleReset}
        >
          Reset
        </button>

        <button
          className="rounded bg-green-500 px-4 py-2 font-bold text-white hover:bg-green-700"
          onClick={handleCreateSubmit}
        >
          {loading ? "Creating..." : "Create"}
        </button>

      </div>

    </div>
  );
}