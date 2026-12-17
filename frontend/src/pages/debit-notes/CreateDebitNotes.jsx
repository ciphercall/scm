import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import DebitNotesForm from "./form/DebitNotesForm";
import DebitNotesService from "@/services/DebitNotesService";
import { todayDate } from "@/utils/dateOnly";

const initialFormState = {
  vendorId: "",
  companyId: "",
  invoiceId: "",
  debitNoteDate: todayDate(),
  reason: "",
  amount: 0,
  taxAmount: 0,
  totalAmount: 0,
  paidAmount: 0,
  balanceAmount: 0,
  description: "",
  status: "active",
};

export default function CreateDebitNotes() {
  const navigate = useNavigate();
  const debitNotesService = new DebitNotesService();
  const [loading, setLoading] = useState(false);
  const [debitNotesForm, setDebitNotesForm] = useState(initialFormState);

  const handleCreateSubmit = async () => {
    try {
      setLoading(true);

      const cleanedPayload = {
        ...debitNotesForm,
        vendorId: Number(debitNotesForm.vendorId),
        companyId: Number(debitNotesForm.companyId),
        invoiceId: debitNotesForm.invoiceId ? Number(debitNotesForm.invoiceId) : null,
        amount: parseFloat(debitNotesForm.amount) || 0,
        taxAmount: parseFloat(debitNotesForm.taxAmount) || 0,
        totalAmount:
          (parseFloat(debitNotesForm.amount) || 0) +
          (parseFloat(debitNotesForm.taxAmount) || 0),
        balanceAmount:
          (parseFloat(debitNotesForm.amount) || 0) +
          (parseFloat(debitNotesForm.taxAmount) || 0) -
          (parseFloat(debitNotesForm.paidAmount) || 0),
      };

      await debitNotesService.create(cleanedPayload);

      toast.success("Debit note created successfully");
      navigate("/debit-notes");
    } catch (error) {
      console.error("Submission Error:", error.response?.data || error);
      toast.error("Failed to create debit note. Check the required fields.");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setDebitNotesForm(initialFormState);
  };

  return (
    <div className="p-4">
      <div className="my-2 flex justify-end gap-4">
        <Link to="/debit-notes">
          <Button
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500 text-white"
          />
        </Link>
      </div>

      <DebitNotesForm
       debitNotesForm={debitNotesForm} 
  setDebitNotesForm={setDebitNotesForm}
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
          disabled={loading}
        >
         {loading ? "Creating..." : "Create"}
        </button>
      </div>
    </div>
  );
}