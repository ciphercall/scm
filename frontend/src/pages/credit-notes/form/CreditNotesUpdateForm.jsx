import Card from "@/components/common/FormCard";
import {
  LabelField,
  SelectField,
  InputField,
  TextareaField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect } from "react";
import Fileinput from "@/components/ui/Fileinput";

const reasonOptions = [
  { label: "Goods Returned", value: "goods_returned" },
  { label: "Price Adjustment", value: "price_adjustment" },
  { label: "Quality Issue", value: "quality_issue" },
  { label: "Quantity Discrepancy", value: "quantity_discrepancy" },
  { label: "Damaged Goods", value: "damaged_goods" },
  { label: "Other", value: "other" },
];

export default function CreditNotesUpdateForm({
  creditNotesForm = {},
  setCreditNotesForm,
  initialData = {},
}) {
  const { vendorData, companiesData, invoicesData, grnData, fetchData } = useGlobalData();

  useEffect(() => {
    if (vendorData.length === 0) fetchData("vendor");
    if (companiesData.length === 0) fetchData("companies");
    if (invoicesData.length === 0) fetchData("invoice");
    if (grnData.length === 0) fetchData("grn");
  }, [vendorData.length, companiesData.length, invoicesData.length, grnData.length, fetchData]);

  useEffect(() => {
    if (initialData && Object.keys(initialData).length > 0) {
      setCreditNotesForm({
        id: initialData.id,
        vendorId: initialData.vendorId || initialData.vendor?.id || "",
        companyId: initialData.companyId || initialData.company?.id || "",
        invoiceId: initialData.invoiceId || initialData.invoice?.id || "",
        grnId: initialData.grnId || initialData.grn?.id || "",
        creditNoteDate: initialData.creditNoteDate || "",
        reason: initialData.reason || "",
        amount: Number(initialData.amount || 0),
        taxAmount: Number(initialData.taxAmount || 0),
        totalAmount: Number(initialData.totalAmount || 0),
        balanceAmount: Number(initialData.balanceAmount || 0),
        description: initialData.description || "",
        status: initialData.status || "active",
        attachments: initialData.attachments || null,
      });
    }
  }, [initialData, setCreditNotesForm]);

  const handleChange = (event) => {
    const { name, value, type } = event.target;

    setCreditNotesForm((currentForm) => {
      const nextForm = {
        ...currentForm,
        [name]: type === "number" || name.endsWith("Id")
          ? (value === "" ? null : Number(value))
          : value,
      };

      if (name === "amount" || name === "taxAmount") {
        const totalAmount = Number(nextForm.amount || 0) + Number(nextForm.taxAmount || 0);
        nextForm.totalAmount = totalAmount;
        nextForm.balanceAmount = totalAmount;
      }

      return nextForm;
    });
  };

  return (
    <Card title="Update Credit Note">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div>
          <LabelField htmlFor="vendorId" required={true}>Vendor</LabelField>
          <SelectField
            id="vendorId"
            name="vendorId"
            options={vendorData}
            value={creditNotesForm?.vendorId || ""}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="companyId" required={true}>Company</LabelField>
          <SelectField
            id="companyId"
            name="companyId"
            options={companiesData}
            value={creditNotesForm?.companyId || ""}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="invoiceId">Supplier Invoice</LabelField>
          <SelectField
            id="invoiceId"
            name="invoiceId"
            options={invoicesData}
            value={creditNotesForm?.invoiceId || ""}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="grnId">Goods Receive Notes</LabelField>
          <SelectField
            id="grnId"
            name="grnId"
            options={grnData}
            value={creditNotesForm?.grnId || ""}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="creditNoteDate" required={true}>Date</LabelField>
          <InputField
            type="date"
            id="creditNoteDate"
            name="creditNoteDate"
            value={creditNotesForm?.creditNoteDate || ""}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="reason" required={true}>Reason</LabelField>
          <SelectField
            id="reason"
            name="reason"
            options={reasonOptions}
            value={creditNotesForm?.reason || ""}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="amount" required={true}>Amount</LabelField>
          <InputField
            type="number"
            id="amount"
            name="amount"
            value={creditNotesForm?.amount || ""}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="taxAmount">Tax Amount</LabelField>
          <InputField
            type="number"
            id="taxAmount"
            name="taxAmount"
            value={creditNotesForm?.taxAmount || 0}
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
            value={Number(creditNotesForm?.amount || 0) + Number(creditNotesForm?.taxAmount || 0)}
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
            value={creditNotesForm?.status || "active"}
            onChange={handleChange}
          />
        </div>

        <div>
          <LabelField htmlFor="attachments">Attachments</LabelField>
          <Fileinput
            preview
            selectedFile={creditNotesForm?.attachments}
            label={creditNotesForm?.attachments?.name || "Upload File"}
            onChange={(event) =>
              setCreditNotesForm((currentForm) => ({
                ...currentForm,
                attachments: event?.target?.files?.[0] || null,
              }))
            }
          />
        </div>

        <div className="md:col-span-2 xl:col-span-4">
          <LabelField htmlFor="description">Description</LabelField>
          <TextareaField
            id="description"
            name="description"
            placeholder="Write description..."
            value={creditNotesForm?.description || ""}
            onChange={handleChange}
          />
        </div>
      </div>
    </Card>
  );
}