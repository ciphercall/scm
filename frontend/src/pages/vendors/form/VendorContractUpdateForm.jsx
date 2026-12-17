import Card from "@/pages/vendors/Card";
import { LabelField, SelectField, InputField, TextareaField } from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect, useState } from "react";
import VendorContractService from "@/services/VendorContractService";
import { createDraftItem } from "@/helpers/draftItemKeys";
import { toast } from "react-toastify";

const emptyContractItem = { product_id: "", contract_price: 0, rebate: "" };

const createVendorContractDraftItem = (overrides = {}) => createDraftItem(emptyContractItem, overrides, {
  prefix: "vendor-contract-update-item",
  stableFields: ["id", "product_id"],
});

export default function VendorContractUpdateForm({ contract, onSuccess }) {
  const { companiesData, vendorData, productData, fetchData } = useGlobalData();
  const [contractForm, setContractForm] = useState({ items: [] });

  // Load dropdowns
  useEffect(() => {
    if (!companiesData.length) fetchData("companies");
    if (!vendorData.length) fetchData("vendor");
    if (!productData.length) fetchData("products");
  }, []);

  // Load contract + items
  useEffect(() => {
    if (contract && Object.keys(contract).length > 0) {
      setContractForm({
        id: contract.id,
        company_id: contract.company?.id || "",
        vendor_id: contract.vendor?.id || "",
        contract_no: contract.contractNo || "",
        start_date: contract.startDate || "",
        end_date: contract.endDate || "",
        status: contract.status || "active",
        terms: contract.terms ? JSON.stringify(contract.terms, null, 2) : contract.terms || "",
        sla: contract.sla ? JSON.stringify(contract.sla, null, 2) : contract.sla || "",
        items: (contract.items || []).map(item => createVendorContractDraftItem({
          id: item.id,
          product_id: item.product?.id || "",
          contract_price: item.contractPrice || 0,
          rebate: item.rebateInfo ? JSON.stringify(item.rebateInfo) : item.rebateInfo || "",
        })),
      });
    }
  }, [contract]);

  const safeJSONParse = (str) => {
    try {
      return str ? JSON.parse(str) : null;
    } catch {
      return str; 
    }
  };

  // Header change
  const handleChange = (e) => {
    const { name, value } = e.target;
    setContractForm(prev => ({ ...prev, [name]: value }));
  };

  // Item change
  const handleItemChange = (index, e) => {
    const { name, value, type } = e.target;
    const updatedItems = [...contractForm.items];
    updatedItems[index] = { ...updatedItems[index], [name]: type === "number" ? Number(value) : value };
    setContractForm(prev => ({ ...prev, items: updatedItems }));
  };

  // Add item
  const addItem = () => {
    setContractForm(prev => ({ ...prev, items: [...(prev.items || []), createVendorContractDraftItem()] }));
  };

  // Remove item
  const removeItem = (index) => {
    const targetKey = contractForm.items[index]?.clientKey;
    setContractForm(prev => ({ ...prev, items: prev.items.filter((item) => item.clientKey !== targetKey) }));
  };

  const handleUpdate = async (e) => {
    if (e) e.preventDefault();

    const formData = new FormData();
    formData.append("_method", "PATCH");
    
    // Standard fields
    formData.append("company_id", contractForm.company_id);
    formData.append("vendor_id", contractForm.vendor_id);
    formData.append("contract_no", contractForm.contract_no);
    formData.append("start_date", contractForm.start_date);
    formData.append("end_date", contractForm.end_date || "");
    formData.append("status", contractForm.status);
    
    // JSON/Text fields 
    formData.append("terms", contractForm.terms || "");
    formData.append("sla", contractForm.sla || "");

    // APPEND ITEMS INDIVIDUALLY
    if (contractForm.items && contractForm.items.length > 0) {
      contractForm.items.forEach((item, index) => {
        if (item.id) {
          formData.append(`items[${index}][id]`, item.id);
        }
        formData.append(`items[${index}][product_id]`, item.product_id);
        formData.append(`items[${index}][contract_price]`, item.contract_price);
        formData.append(`items[${index}][rebate]`, item.rebate || "");
      });
    }

    try {
      await new VendorContractService().update(contractForm.id, formData);
      toast.success("Contract updated successfully!");
      if (onSuccess) onSuccess();
    } catch (err) {
      
      console.error("Backend Error:", err.response?.data);
      const serverMsg = err.response?.data?.message || "Check your input fields.";
      toast.error(`Update failed: ${serverMsg}`);
    }
  };
  return (
    <Card title="Update Contract (Header + Items)">
      <form onSubmit={handleUpdate}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">

          {/* Company */}
          <div>
            <LabelField htmlFor="company_id">Company</LabelField>
            <SelectField id="company_id" name="company_id" options={companiesData} value={contractForm.company_id || ""} onChange={handleChange} />
          </div>

          {/* Vendor */}
          <div>
            <LabelField htmlFor="vendor_id">Vendor</LabelField>
            <SelectField id="vendor_id" name="vendor_id" options={vendorData} value={contractForm.vendor_id || ""} onChange={handleChange} />
          </div>

          {/* Contract No */}
          <div>
            <LabelField htmlFor="contract_no">Contract No.</LabelField>
            <InputField type="text" id="contract_no" name="contract_no" value={contractForm.contract_no || ""} onChange={handleChange} />
          </div>

          {/* Status */}
          <div>
            <LabelField htmlFor="status">Status</LabelField>
            <SelectField id="status" name="status" options={[
              { label: "Active", value: "active" },
              { label: "Closed", value: "closed" },
              { label: "Cancelled", value: "cancelled" },
            ]} value={contractForm.status || "active"} onChange={handleChange} />
          </div>

          {/* Start Date */}
          <div>
            <LabelField htmlFor="start_date">Start Date</LabelField>
            <InputField type="date" id="start_date" name="start_date" value={contractForm.start_date || ""} onChange={handleChange} />
          </div>

          {/* End Date */}
          <div>
            <LabelField htmlFor="end_date">End Date</LabelField>
            <InputField type="date" id="end_date" name="end_date" value={contractForm.end_date || ""} onChange={handleChange} />
          </div>

          {/* Terms */}
          <div className="md:col-span-2">
            <LabelField htmlFor="terms">Terms (JSON or text)</LabelField>
            <TextareaField id="terms" name="terms" value={contractForm.terms || ""} onChange={handleChange} />
          </div>

          {/* SLA */}
          <div className="md:col-span-2">
            <LabelField htmlFor="sla">SLA (JSON or text)</LabelField>
            <TextareaField id="sla" name="sla" value={contractForm.sla || ""} onChange={handleChange} />
          </div>

          {/* Items */}
          <div className="col-span-full mt-4">
            <button type="button" onClick={addItem} className="bg-green-600 text-white px-4 py-2 rounded mb-4">+ Add Item</button>

            {contractForm.items?.map((item, index) => (
              <div key={item.clientKey} className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4 mb-3">
                <div>
                  <LabelField>Product</LabelField>
                  <SelectField name="product_id" options={productData} value={item.product_id} onChange={(e) => handleItemChange(index, e)} />
                </div>

                <div>
                  <LabelField>Contract Price</LabelField>
                  <InputField type="number" name="contract_price" value={item.contract_price} onChange={(e) => handleItemChange(index, e)} />
                </div>

                <div>
                  <LabelField>Rebate (JSON or text)</LabelField>
                  <TextareaField name="rebate" value={item.rebate} onChange={(e) => handleItemChange(index, e)} />
                </div>

                <div className="flex items-end">
                  <button type="button" onClick={() => removeItem(index)} className="bg-red-500 text-white px-3 py-2 rounded">Remove</button>
                </div>
              </div>
            ))}
          </div>

        </div>

        <div className="mt-4 flex justify-end">
          <button type="submit" className="bg-green-600 text-white px-6 py-2 rounded font-bold">Update Contract</button>
        </div>
      </form>
    </Card>
  );
}