import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";

// Internal Components
import CreditNotesForm from "./form/CreditNotesForm"; // Ensure your form component exists

// Services
import CreditNotesService from "@/services/CreditNotesService";
import { todayDate } from "@/utils/dateOnly"; 
import { getErrorMessage } from "@/lib/errorEnvelope";

const initialFormState = {
  vendorId: "",
  companyId: "",
  invoiceId: "",
  grnId: "",
  creditNoteDate: todayDate(),
  reason: "",
  amount: 0,
  taxAmount: 0,
  totalAmount: 0,
  balanceAmount: 0,
  description: "",
  status: "draft",
  attachments: null,
};

export default function CreateCreditNotes() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

 const [creditNotesForm, setCreditNotesForm] = useState(initialFormState);
   const creditNotesService = new CreditNotesService();
  // 🟢 Submit
  const handleCreateSubmit = async () => {
  try {
    setLoading(true);
    
    // Explicitly format the data before sending
    const cleanedPayload = {
      ...creditNotesForm,
      vendorId: parseInt(creditNotesForm.vendorId, 10) || null,
      companyId: parseInt(creditNotesForm.companyId, 10) || null,
      invoiceId: parseInt(creditNotesForm.invoiceId, 10) || null,
      grnId: parseInt(creditNotesForm.grnId, 10) || null,
      amount: parseFloat(creditNotesForm.amount) || 0,
      taxAmount: parseFloat(creditNotesForm.taxAmount) || 0,
      totalAmount:
        (parseFloat(creditNotesForm.amount) || 0) +
        (parseFloat(creditNotesForm.taxAmount) || 0),
      balanceAmount:
        (parseFloat(creditNotesForm.amount) || 0) +
        (parseFloat(creditNotesForm.taxAmount) || 0),
    };

    await creditNotesService.create(cleanedPayload);
    
    toast.success("Credit Notes created successfully");
    navigate("/credit-notes");
  } catch (error) {
    // Check error.response.data to see specific backend validation errors
    console.error("Submission Error:", error.response?.data || error);
    toast.error(getErrorMessage(error, "Could not save this record. Please check the form and try again."));
  } finally {
    setLoading(false);
  }
};

  

  // 🟢 Reset
  const handleReset = () => {
  setCreditNotesForm(initialFormState);
};

  return (
    <div className="p-4">
      <div className="my-2 flex justify-end gap-4">
        <Link to="/credit-notes">
          <Button
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500 text-white"
          />
        </Link>
      </div>

      <CreditNotesForm
       creditNotesForm={creditNotesForm} 
  setCreditNotesForm={setCreditNotesForm}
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