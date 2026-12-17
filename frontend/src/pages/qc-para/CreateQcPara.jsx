import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";

import QcParaForm from "./form/QcParaForm";
import QcParameterService from "@/services/QcParameterService";

export default function CreateQcPara() {

  const qcParameterService = new QcParameterService();

  const initialFormState = {
  parameterCode: "",
  parameterName: "",
  parameterNameBn: "",
  categoryId: "", 
  productId: "",  
  dataType: "text", 
  options: "",    
  minValue: "",
  maxValue: "",
  unit: "",
  tolerance: "",
  isMandatory: "1",
  failOnOutOfRange: "1",
  displayOrder: 0,
  isActive: true,
};

  const [qcParaForm, setQcParaForm] = useState(initialFormState);
  const [loading, setLoading] = useState(false);

  // Submit
  const handleCreateSubmit = async () => {
    try {
      const hasCategory = Boolean(qcParaForm.categoryId);
      const hasProduct = Boolean(qcParaForm.productId);

      if (hasCategory === hasProduct) {
        toast.error("Pick exactly one scope: either a Category or a Product (not both, not neither).");
        return;
      }

      setLoading(true);

      const payload = {
        ...qcParaForm,
        categoryId: qcParaForm.categoryId ? parseInt(qcParaForm.categoryId) : null,
        productId: qcParaForm.productId ? parseInt(qcParaForm.productId) : null,
        isMandatory: Number(qcParaForm.isMandatory ?? 1),
        failOnOutOfRange: Number(qcParaForm.failOnOutOfRange ?? 1),
      };

      await qcParameterService.create(payload);

      toast.success("QC Parametere created successfully");

      setQcParaForm(initialFormState);

    } catch (error) {

      console.error("Submission Error:", error.response?.data || error);
      toast.error("Failed to create QC Parametere");

    } finally {
      setLoading(false);
    }
  };

  // Reset
  const handleReset = () => {
    setQcParaForm(initialFormState);
  };

  return (
    <div className="p-4">

      {/* Back Button */}
      <div className="my-2 flex justify-end gap-4">
        <Link to="/qc-para">
          <Button
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500 text-white"
          />
        </Link>
      </div>

      {/* Form */}
      <qcParaForm
        qcParaForm={qcParaForm}
        setQcParaForm={setQcParaForm}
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