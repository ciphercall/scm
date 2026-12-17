import Card from "@/components/common/FormCard";
import { LabelField, SelectField, InputField } from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect, useState } from "react";

export default function TaxUpdateForm({
  taxForm = {}, 
  setTaxForm,
  initialData = {},
}) {
  const {  categoryData, companiesData, fetchData } = useGlobalData();
  const [lookupSyncing, setLookupSyncing] = useState(false);

  useEffect(() => {
    if (categoryData.length === 0) fetchData("categories");
    if (companiesData.length === 0) fetchData("companies");
  }, []);

  const handleSyncLookups = async () => {
    setLookupSyncing(true);
    try {
      await Promise.all([
        fetchData("categories"),
        fetchData("companies"),
      ]);
    } finally {
      setLookupSyncing(false);
    }
  };

  // Sync initial data to form state
 useEffect(() => {
  if (initialData && Object.keys(initialData).length > 0) {
    setTaxForm({
      id: initialData.id,
      taxCode: initialData.taxCode || "",
      taxName: initialData.taxName || "",
      taxNameBn: initialData.taxNameBn || "",
      taxType: initialData.taxType || "",
      rate: initialData.rate || 0,
      isInclusive: initialData.isInclusive ?? 0,
      companyId: initialData.companyId || "",
      categoryId: initialData.categoryId || initialData.category?.id || "",
      effectiveFrom: initialData.effectiveFrom || "",
      effectiveTo: initialData.effectiveTo || "",
      description: initialData.description || "",
      // status: initialData.status || "active",
    });
  }
}, [initialData, setTaxForm]);
  
 
  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setTaxForm((prev) => ({
      ...prev,
      [name]: type === "number" ? Number(value) : value,
    }));
  };
  const taxTypeOptions = [
    { label: "VAT", value: "vat" },
    { label: "Income Tax", value: "income_tax" },
    { label: "Customs", value: "customs" },
    { label: "AIT", value: "ait" },
    { label: "Excise", value: "excise" },
    { label: "Other", value: "other" },
  ];

  return (
    <Card
      title="Update Tax Rules Information"
      onSync={handleSyncLookups}
      syncing={lookupSyncing}
      syncLabel="Sync tax update lookups"
    >
        {/* Tax Name */}
        <div>
          <LabelField htmlFor="taxName" required={true}>Tax Name (EN)</LabelField>
          <InputField
            type="text"
            id="taxName"
            name="taxName"
            placeholder="Tax Name"
            value={taxForm?.taxName || ""}
            onChange={handleChange}
          />
        </div>

        {/* Tax Name Bn */}
        <div>
          <LabelField htmlFor="taxNameBn">Tax Name (BN)</LabelField>
          <InputField
            type="text"
            id="taxNameBn"
            name="taxNameBn"
            placeholder="ট্যাক্সের নাম"
            value={taxForm?.taxNameBn || ""}
            onChange={handleChange}
          />
        </div>

        {/* Tax Type */}
        <div>
          <LabelField htmlFor="taxType" required={true}>Tax Type</LabelField>
          <SelectField
            id="taxType"
            name="taxType"
            menuPortalTarget={null} 
            menuPosition="absolute"  
            options={taxTypeOptions}
            value={taxForm?.taxType || ""}
            onChange={handleChange}
          />
        </div>

        {/* Rate */}
        <div>
          <LabelField htmlFor="rate" required={true}>Rate (%)</LabelField>
          <InputField
            type="number"
            id="rate"
            name="rate"
            step="0.01"
            placeholder="0.00"
            value={taxForm?.rate || ""}
            onChange={handleChange}
          />
        </div>

        {/* Company */}
        <div>
          <LabelField htmlFor="companyId">Company</LabelField>
          <SelectField
            id="companyId"
            name="companyId"
            menuPortalTarget={null} 
            menuPosition="absolute"  
            options={companiesData}
            value={taxForm?.companyId || ""}
            onChange={handleChange}
          />
        </div>

         {/* Category */}
        <div>
          <LabelField htmlFor="categoryId">Category</LabelField>
          <SelectField
            id="categoryId"
            name="categoryId"
            menuPortalTarget={null} 
            menuPosition="absolute"  
            options={categoryData}
            value={taxForm?.categoryId || ""}
            onChange={handleChange}
          />
        </div>

        {/* Effective From */}
        <div>
          <LabelField htmlFor="effectiveFrom" required={true}>Effective From</LabelField>
          <InputField
            type="date"
            id="effectiveFrom"
            name="effectiveFrom"
            value={taxForm?.effectiveFrom || ""}
            onChange={handleChange}
          />
        </div>

        {/* Effective To */}
        <div>
          <LabelField htmlFor="effectiveTo">Effective To</LabelField>
          <InputField
            type="date"
            id="effectiveTo"
            name="effectiveTo"
            value={taxForm?.effectiveTo || ""}
            onChange={handleChange}
          />
        </div>

        {/* Status */}
        {/* <div>
          <LabelField htmlFor="status">Status</LabelField>
          <SelectField
            id="status"
            name="status"
            options={[
              { label: "Active", value: "active" },
              { label: "Inactive", value: "inactive" },
            ]}
            value={taxForm?.status || "active"}
            onChange={handleChange}
          />
        </div> */}

        {/* Is Inclusive (Checkbox or Select) */}
        <div>
          <LabelField htmlFor="isInclusive">Tax Inclusive?</LabelField>
          <SelectField
            id="isInclusive"
            name="isInclusive"
            menuPortalTarget={null} 
            menuPosition="absolute"  
            options={[
              { label: "Yes", value: 1 },
              { label: "No", value: 0 },
            ]}
            value={taxForm?.isInclusive ?? ""}
            onChange={(e) => setTaxForm(prev => ({...prev, isInclusive: Number(e.target.value)}))}
          />
        </div>

        {/* Description */}
        <div className="md:col-span-2 xl:col-span-4">
          <LabelField htmlFor="description">Description</LabelField>
          <InputField
            type="text"
            id="description"
            name="description"
            placeholder="Enter additional details..."
            value={taxForm?.description || ""}
            onChange={handleChange}
          />
        </div>
    </Card>
  );
}