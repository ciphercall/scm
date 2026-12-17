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

export default function CreditNotesForm({
  creditNotesForm ={}, 
  setCreditNotesForm  ,
}) {
  const { creditNotesData,vendorData,companiesData,grnData,invoicesData,fetchData } = useGlobalData();
// const [attachments, setAttachments] = useState(null);
  useEffect(() => {
     if (creditNotesData.length === 0) fetchData("credit");
     if (vendorData.length === 0) fetchData("vendor");
    if (companiesData.length === 0) fetchData("companies");
    if (invoicesData.length === 0) fetchData("invoice");
    if (grnData.length === 0) fetchData("grn");
  }, []);

// const handleChange = (e) => {
//   const { name, value } = e.target;

//   setcreditNotesForm((prev) => ({
//     ...prev,
//     [name]: value,
//   }));
// };
const handleChange = (e) => {
    const { name, value, type } = e.target;

    setCreditNotesForm((prev) => {
      const updated = {
        ...prev,
        [name]: type === "number" || name.endsWith("Id")
          ? (value === "" ? null : Number(value))
          : value,
      };

      // auto calculate
      if (name === "amount" || name === "taxAmount") {
        const total = Number(updated.amount || 0) + Number(updated.taxAmount || 0);
        updated.totalAmount = total;
        updated.balanceAmount = total; 
      }

      return updated;
    });
  };
  return (
    <Card title="Create Credit Note">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        
        {/* Vendor */}
<div>
  <LabelField htmlFor="vendorId" required={true}>Vendor</LabelField>
  <SelectField
    id="vendorId"
    name="vendorId"
    options={vendorData} // Ensure you fetch this from your dealer/vendor service
    value={creditNotesForm?.vendorId || ""}
    onChange={handleChange}
  />
</div>

{/* Company */}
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

{/* Invoice ID (Optional) */}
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

{/*GRN ID (Optional) */}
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

{/* Credit Note Date */}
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

{/* Reason */}
<div>
          <LabelField htmlFor="reason" required={true}>Reason</LabelField>
          <SelectField
            id="reason"
            name="reason"
            options={[
              { label: "Goods Returned", value: "goods_returned" },
              { label: "Price Adjustment", value: "price_adjustment" },
              { label: "Quality Issue", value: "quality_issue" },
              { label: "Quantity Discrepancy", value: "quantity_discrepancy" },
              { label: "Damaged Goods", value: "damaged_goods" },
              { label: "Other", value: "other" },
            ]}
            value={creditNotesForm?.reason || ""}
            onChange={handleChange}
          />
        </div>

{/* Amount (Subtotal) */}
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

{/* Tax Amount */}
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

{/* Total Amount */}
<div>
  <LabelField htmlFor="totalAmount" required={true}>Total Amount</LabelField>
  <InputField
    type="number"
    id="totalAmount"
    name="totalAmount"
    className="bg-slate-100" // Suggest making this read-only or auto-calculated
    value={Number(creditNotesForm?.amount || 0) + Number(creditNotesForm?.taxAmount || 0)}
    readOnly
  />
</div>

{/* Attachments */}
<div>
  <LabelField htmlFor="attachments">Attachments</LabelField>
  <Fileinput
    preview
    selectedFile={creditNotesForm?.attachments}
    label={creditNotesForm?.attachments?.name || "Upload File"}
    onChange={(e) =>
      setCreditNotesForm((prev) => ({
        ...prev,
        attachments: e?.target?.files[0],
      }))
    }
  />
</div>
{/* Description */}
<div className="md:col-span-2">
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