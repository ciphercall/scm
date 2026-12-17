import Card from "@/components/common/FormCard";
import {
  LabelField,
  SelectField,
  InputField,
  TextareaField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect, useState } from "react";

export default function FrightUpdateForm({
  frightForm = {},
  setFrightForm,
  initialData = {},
}) {
  const { vendorData, zoneData, companiesData, fetchData } = useGlobalData();
  const [lookupSyncing, setLookupSyncing] = useState(false);

  useEffect(() => {
    if (vendorData.length === 0) fetchData("vendor");
    if (zoneData.length === 0) fetchData("zone");
    if (companiesData.length === 0) fetchData("companies");
  }, []);

  const handleSyncLookups = async () => {
    setLookupSyncing(true);
    try {
      await Promise.all([
        fetchData("vendor"),
        fetchData("zone"),
        fetchData("companies"),
      ]);
    } finally {
      setLookupSyncing(false);
    }
  };

  // Sync initial data to form state
  useEffect(() => {
    if (initialData && Object.keys(initialData).length > 0) {
      setFrightForm({
        id: initialData.id,
        ruleCode: initialData.ruleCode || "",
        ruleName: initialData.ruleName || "",
        chargeType: initialData.chargeType || "",
        chargeValue: initialData.chargeValue || 0,
        minOrderValue: initialData.minOrderValue || 0,
        maxWeight: initialData.maxWeight || 0,
        vendorId: initialData.vendorId || "",
        zoneId: initialData.zoneId || "",
        companyId: initialData.companyId || "",
        description: initialData.description || "",
        // status: initialData.status || "active",
      });
    }
  }, [initialData, setFrightForm]);

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setFrightForm((prev) => ({
      ...prev,
      [name]: [
        "chargeValue",
        "minOrderValue",
        "maxWeight",
        "vendorId",
        "zoneId",
        "companyId",
      ].includes(name)
        ? value === ""
          ? null
          : Number(value)
        : value,
    }));
  };

  return (
    <Card
      title="Update Freight Rule"
      onSync={handleSyncLookups}
      syncing={lookupSyncing}
      syncLabel="Sync freight update lookups"
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* Rule Code */}
        <div>
          <LabelField htmlFor="ruleCode" required={true}>
            Rule Code
          </LabelField>
          <InputField
            type="text"
            id="ruleCode"
            name="ruleCode"
            value={frightForm?.ruleCode || ""}
            onChange={handleChange}
          />
        </div>

        {/* Rule Name */}
        <div>
          <LabelField htmlFor="ruleName" required={true}>
            Rule Name
          </LabelField>
          <InputField
            type="text"
            id="ruleName"
            name="ruleName"
            value={frightForm?.ruleName || ""}
            onChange={handleChange}
          />
        </div>

        {/* Charge Type */}
        <div>
          <LabelField htmlFor="chargeType" required={true}>
            Charge Type
          </LabelField>
          <SelectField
            id="chargeType"
            name="chargeType"
            menuPortalTarget={null}
            menuPosition="absolute"
            options={[
              { label: "Flat", value: "flat" },
              { label: "Percentage", value: "percentage" },
              { label: "Weight Based", value: "weight_based" },
              { label: "Volume Based", value: "volume_based" },
              { label: "Per Unit", value: "per_unit" },
            ]}
            value={frightForm?.chargeType || ""}
            onChange={handleChange}
          />
        </div>

        {/* Charge Value */}
        <div>
          <LabelField htmlFor="chargeValue" required={true}>
            Charge Value
          </LabelField>
          <InputField
            type="number"
            step="0.01"
            id="chargeValue"
            name="chargeValue"
            value={frightForm?.chargeValue || ""}
            onChange={handleChange}
          />
        </div>

        {/* Minimum Order Value */}
        <div>
          <LabelField htmlFor="minOrderValue">Min Order Value</LabelField>
          <InputField
            type="number"
            step="0.01"
            id="minOrderValue"
            name="minOrderValue"
            value={frightForm?.minOrderValue || ""}
            onChange={handleChange}
          />
        </div>

        {/* Max Weight */}
        <div>
          <LabelField htmlFor="maxWeight">Max Weight</LabelField>
          <InputField
            type="number"
            step="0.01"
            id="maxWeight"
            name="maxWeight"
            value={frightForm?.maxWeight || ""}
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
            value={frightForm?.companyId || ""}
            onChange={handleChange}
          />
        </div>
        {/* vendor */}
        <div>
          <LabelField htmlFor="vendorId">Vendor</LabelField>
          <SelectField
            id="vendorId"
            name="vendorId"
            menuPortalTarget={null} 
            menuPosition="absolute"  
            options={vendorData}
            value={frightForm?.vendorId || ""}
            onChange={handleChange}
          />
        </div>
        {/* zone */}
        <div>
          <LabelField htmlFor="zoneId">Zone</LabelField>
          <SelectField
            id="zoneId"
            name="zoneId"
            menuPortalTarget={null} 
            menuPosition="absolute"  
            options={zoneData}
            value={frightForm?.zoneId || ""}
            onChange={handleChange}
          />
        </div>

        {/* Description */}
        <div className="md:col-span-2">
          <LabelField htmlFor="description">Description</LabelField>
          <TextareaField
            id="description"
            name="description"
            value={frightForm?.description || ""}
            onChange={handleChange}
          />
        </div>
      </div>
    </Card>
  );
}
