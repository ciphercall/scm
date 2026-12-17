import Card from "@/components/common/FormCard";
import {
  LabelField,
  SelectField,
  InputField,
  TextareaField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect, useState } from "react";

export default function FrightForm({ frightForm = {}, setFrightForm }) {
  const { vendorData, zoneData, companiesData, fetchData } = useGlobalData();
  const [lookupSyncing, setLookupSyncing] = useState(false);

useEffect(() => {
  fetchData("companies").then(r => console.log("companies:", r)).catch(e => console.error("companies failed:", e));
  fetchData("vendor").then(r => console.log("vendor:", r)).catch(e => console.error("vendor failed:", e));
  fetchData("zone").then(r => console.log("zone:", r)).catch(e => console.error("zone failed:", e));
}, []);

 const handleSyncLookups = async () => {
  setLookupSyncing(true);
  try {
    await Promise.all([
      fetchData("companies", { force: true }),
      fetchData("vendor", { force: true }),
      fetchData("zone", { force: true }),
    ]);
  } finally {
    setLookupSyncing(false);
  }
};

  const handleChange = (e) => {
    const { name, value, type } = e.target;

    let finalValue = value;

    if (type === "number" || name.endsWith("Id")) {
      finalValue = value === "" ? null : Number(value);
    }

    setFrightForm((prev) => ({
      ...prev,
      [name]: finalValue,
    }));
  };

  return (
    <Card
      title="Create Freight Rule"
      onSync={handleSyncLookups}
      syncing={lookupSyncing}
      syncLabel="Sync freight create lookups"
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* Rule Code */}
        {/* <div>
          <LabelField htmlFor="ruleCode" required={true}>Rule Code</LabelField>
          <InputField type="text" id="ruleCode" name="ruleCode" value={frightForm?.ruleCode || ""} onChange={handleChange} />
        </div> */}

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
          <LabelField htmlFor="chargeType" required={true}>Charge Type</LabelField>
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
            options={Array.isArray(companiesData) ? companiesData : []}
            value={frightForm?.companyId || ""}
            onChange={handleChange}
          />
        </div>

        {/* Vendor */}
        <div>
          <LabelField htmlFor="vendorId">Vendor</LabelField>
          <SelectField
            id="vendorId"
            name="vendorId"
            menuPortalTarget={null} 
            menuPosition="absolute"  
            options={Array.isArray(vendorData) ? vendorData : []}
            value={frightForm?.vendorId || ""}
            onChange={handleChange}
          />
        </div>

        {/* Zone */}
        <div>
          <LabelField htmlFor="zoneId">Zone</LabelField>
          <SelectField
            id="zoneId"
            name="zoneId"
            menuPortalTarget={null} 
            menuPosition="absolute"  
            options={Array.isArray(zoneData) ? zoneData : []}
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
