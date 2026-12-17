import Card from "@/components/common/FormCard";
import {
  LabelField,
  SelectField,
  InputField,
  TextareaField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect } from "react";

const reasonOptions = [
  { label: "Invoice Correction", value: "invoice_correction" },
  { label: "Pricing Adjustment", value: "pricing_adjustment" },
  { label: "Service Charge", value: "service_charge" },
  { label: "Short Supply", value: "short_supply" },
  { label: "Other", value: "other" },
];

export default function DebitNotesUpdateForm({
  debitNotesForm = {},
  setDebitNotesForm,
  initialData = {},
}) {
  const { vendorData, companiesData, invoicesData, fetchData } = useGlobalData();

  useEffect(() => {
    if (vendorData.length === 0) fetchData("vendor");
    if (companiesData.length === 0) fetchData("companies");
    if (invoicesData.length === 0) fetchData("invoice");
  }, [vendorData.length, companiesData.length, invoicesData.length, fetchData]);

  useEffect(() => {
    if (initialData && Object.keys(initialData).length > 0) {
      setDebitNotesForm({
        id: initialData.id,
        vendorId: initialData.vendorId || initialData.vendor?.id || "",
        companyId: initialData.companyId || initialData.company?.id || "",
        invoiceId: initialData.invoiceId || initialData.invoice?.id || "",
        debitNoteDate: initialData.debitNoteDate || "",
        reason: initialData.reason || "",
        amount: Number(initialData.amount || 0),
        taxAmount: Number(initialData.taxAmount || 0),
        totalAmount: Number(initialData.totalAmount || 0),
        paidAmount: Number(initialData.paidAmount || 0),
        balanceAmount: Number(initialData.balanceAmount || 0),
        description: initialData.description || "",
        status: initialData.status || "active",
      });
    }
  }, [initialData, setDebitNotesForm]);

  const handleChange = (event) => {
    const { name, value, type } = event.target;

    setDebitNotesForm((currentForm) => {
      const nextForm = {
        ...currentForm,
        [name]: type === "number" || name.endsWith("Id")
          ? (value === "" ? null : Number(value))
          : value,
      };

      if (name === "amount" || name === "taxAmount") {
        const totalAmount = Number(nextForm.amount || 0) + Number(nextForm.taxAmount || 0);
        nextForm.totalAmount = totalAmount;
        nextForm.balanceAmount = totalAmount - Number(nextForm.paidAmount || 0);
      }

      return nextForm;
    });
  };

  return (
    <Card title="Update Debit Note">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div>
          <LabelField htmlFor="vendorId" required={true}>Vendor</LabelField>
          <SelectField
            id="vendorId"
            name="vendorId"
            options={vendorData}
            value={debitNotesForm?.vendorId || ""}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="companyId" required={true}>Company</LabelField>
          <SelectField
            id="companyId"
            name="companyId"
            options={companiesData}
            value={debitNotesForm?.companyId || ""}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="invoiceId">Supplier Invoice</LabelField>
          <SelectField
            id="invoiceId"
            name="invoiceId"
            options={invoicesData}
            value={debitNotesForm?.invoiceId || ""}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="debitNoteDate" required={true}>Date</LabelField>
          <InputField
            type="date"
            id="debitNoteDate"
            name="debitNoteDate"
            value={debitNotesForm?.debitNoteDate || ""}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="reason" required={true}>Reason</LabelField>
          <SelectField
            id="reason"
            name="reason"
            options={reasonOptions}
            value={debitNotesForm?.reason || ""}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="amount" required={true}>Amount</LabelField>
          <InputField
            type="number"
            id="amount"
            name="amount"
            value={debitNotesForm?.amount || ""}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="taxAmount">Tax Amount</LabelField>
          <InputField
            type="number"
            id="taxAmount"
            name="taxAmount"
            value={debitNotesForm?.taxAmount || 0}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="totalAmount">Total Amount</LabelField>
          <InputField
            type="number"
            id="totalAmount"
            name="totalAmount"
            className="bg-slate-100"
            value={Number(debitNotesForm?.amount || 0) + Number(debitNotesForm?.taxAmount || 0)}
            readOnly
          />
        </div>

        <div>
          <LabelField htmlFor="status">Status</LabelField>
          <SelectField
            id="status"
            name="status"
            options={[
              { label: "Active", value: "active" },
              { label: "Inactive", value: "inactive" },
            ]}
            value={debitNotesForm?.status || "active"}
            onChange={handleChange}
          />
        </div>

        <div className="md:col-span-2 xl:col-span-4">
          <LabelField htmlFor="description">Description</LabelField>
          <TextareaField
            id="description"
            name="description"
            placeholder="Write description..."
            value={debitNotesForm?.description || ""}
            onChange={handleChange}
          />
        </div>
      </div>
    </Card>
  );
}