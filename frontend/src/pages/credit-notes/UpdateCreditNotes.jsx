import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import CreditNotesUpdateForm from "./form/CreditNotesUpdateForm";

// Services
import CreditNotesService from "@/services/CreditNotesService";

export default function UpdateCreditNotes() {
  const { id } = useParams();
  const navigate = useNavigate();
  const creditNotesService = new CreditNotesService();

  const [creditNotesForm, setCreditNotesForm] = useState({
    vendorId: "",
    companyId: "",
    invoiceId: "",
    grnId: "",
    creditNoteDate: "",
    reason: "",
    amount: 0,
    taxAmount: 0,
    totalAmount: 0,
    balanceAmount: 0,
    description: "",
    status: "active",
    attachments: null,
  });

  // 🟢 Load existing data
  useEffect(() => {
    (async () => {
      try {
        const res = await creditNotesService.getOne(id);
        const data = res.data ? res.data : res;

        setCreditNotesForm({
          vendorId: data.vendorId || data.vendor?.id || "",
          companyId: data.companyId || data.company?.id || "",
          invoiceId: data.invoiceId || data.invoice?.id || "",
          grnId: data.grnId || data.grn?.id || "",
          creditNoteDate: data.creditNoteDate || "",
          reason: data.reason || "",
          amount: Number(data.amount || 0),
          taxAmount: Number(data.taxAmount || 0),
          totalAmount: Number(data.totalAmount || 0),
          balanceAmount: Number(data.balanceAmount || 0),
          description: data.description || "",
          status: data.status || "active",
          attachments: data.attachments || null,
        });
      } catch (err) {
        console.error("Error loading credit note:", err);
        toast.error("Failed to load credit note information.");
      }
    })();
  }, [id]);

  // 🟢 Handle Update
  const handleUpdate = async (e) => {
    e.preventDefault();

    try {
      const payload = {
        ...creditNotesForm,
        vendorId: Number(creditNotesForm.vendorId),
        companyId: Number(creditNotesForm.companyId),
        invoiceId: creditNotesForm.invoiceId ? Number(creditNotesForm.invoiceId) : null,
        grnId: creditNotesForm.grnId ? Number(creditNotesForm.grnId) : null,
        amount: parseFloat(creditNotesForm.amount) || 0,
        taxAmount: parseFloat(creditNotesForm.taxAmount) || 0,
        totalAmount:
          (parseFloat(creditNotesForm.amount) || 0) +
          (parseFloat(creditNotesForm.taxAmount) || 0),
        balanceAmount:
          (parseFloat(creditNotesForm.amount) || 0) +
          (parseFloat(creditNotesForm.taxAmount) || 0),
      };

      await creditNotesService.update(id, payload);
      toast.success("Credit note updated successfully!");
      navigate("/credit-notes");
    } catch (error) {
      console.error("Error updating credit note:", error);
      toast.error("Failed to update credit note. Please try again.");
    }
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

      <CreditNotesUpdateForm
        creditNotesForm={creditNotesForm}
        setCreditNotesForm={setCreditNotesForm}
        initialData={creditNotesForm}
        isUpdate={true} 
      />

      <div className="mt-6 flex justify-end gap-2">
        <button
          className="rounded bg-green-500 px-6 py-2 font-bold text-white hover:bg-green-700 transition-colors"
          onClick={handleUpdate}
        >
          Update Credit Note
        </button>
      </div>
    </div>
  );
}