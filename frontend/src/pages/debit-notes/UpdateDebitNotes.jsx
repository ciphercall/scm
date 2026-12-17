import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import DebitNotesUpdateForm from "./form/DebitNotesUpdateForm";

// Services
import DebitNotesService from "@/services/DebitNotesService";

export default function UpdateDebitNotes() {
  const { id } = useParams();
  const navigate = useNavigate();
  const debitNotesService = new DebitNotesService();

  const [debitNotesForm, setDebitNotesForm] = useState({
    vendorId: "",
    companyId: "",
    invoiceId: "",
    debitNoteDate: "",
    reason: "",
    amount: 0,
    taxAmount: 0,
    totalAmount: 0,
    paidAmount: 0,
    balanceAmount: 0,
    description: "",
    status: "active",
  });

  // 🟢 Load existing data
  useEffect(() => {
    (async () => {
      try {
        const res = await debitNotesService.getOne(id);
        const data = res.data ? res.data : res;

        setDebitNotesForm({
          vendorId: data.vendorId || data.vendor?.id || "",
          companyId: data.companyId || data.company?.id || "",
          invoiceId: data.invoiceId || data.invoice?.id || "",
          debitNoteDate: data.debitNoteDate || "",
          reason: data.reason || "",
          amount: Number(data.amount || 0),
          taxAmount: Number(data.taxAmount || 0),
          totalAmount: Number(data.totalAmount || 0),
          paidAmount: Number(data.paidAmount || 0),
          balanceAmount: Number(data.balanceAmount || 0),
          description: data.description || "",
          status: data.status || "active",
        });
      } catch (err) {
        console.error("Error loading Debit Notes:", err);
        toast.error("Failed to load Debit Notes information.");
      }
    })();
  }, [id]);

  // 🟢 Handle Update
  const handleUpdate = async (e) => {
    e.preventDefault();

    try {
      const payload = {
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

      await debitNotesService.update(id, payload);
      toast.success("Debit Notes updated successfully!");
      navigate("/debit-notes");
    } catch (error) {
      console.error("Error updating Debit Notes:", error);
      toast.error("Failed to update Debit Notes. Please try again.");
    }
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

      <DebitNotesUpdateForm
        debitNotesForm={debitNotesForm}
        setDebitNotesForm={setDebitNotesForm}
        initialData={debitNotesForm}
        isUpdate={true} 
      />

      <div className="mt-6 flex justify-end gap-2">
        <button
          className="rounded bg-green-500 px-6 py-2 font-bold text-white hover:bg-green-700 transition-colors"
          onClick={handleUpdate}
        >
          Update Debit Notes
        </button>
      </div>
    </div>
  );
}