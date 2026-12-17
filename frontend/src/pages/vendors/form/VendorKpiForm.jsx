import Card from "@/pages/vendors/Card";
import {
  LabelField,
  SelectField,
  InputField,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import { useEffect } from "react";

export default function VendorKpiForm({
  kpiForm={},
  setKpiForm,
}) {
  const { companiesData, vendorData, fetchData } = useGlobalData();

  useEffect(() => {
    if (companiesData.length === 0) fetchData("companies");
    if (vendorData.length === 0) fetchData("vendor");
  }, []);

  const handleChange = (e) => {
    const { name, value, type } = e.target;

    setKpiForm((prev) => ({
      ...prev,
      [name]: type === "number" ? Number(value) : value,
    }));
  };

  if (!kpiForm) return null;
  return (
    <Card title="Vendor Monthly KPI">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">

        {/* Company */}
        <div>
          <LabelField htmlFor="company_id" required={true}>Company</LabelField>
          <SelectField
            id="company_id"
            name="company_id"
            options={companiesData}
            value={kpiForm.company_id || ""}
            onChange={handleChange}
          />
        </div>

        {/* Vendor */}
        {/* <div>
          <LabelField htmlFor="vendor_id" required={true}>Vendor</LabelField>
          <SelectField
            id="vendor_id"
            name="vendor_id"
            options={vendorData}
            value={kpiForm.vendor_id || ""}
            onChange={handleChange}
          />
        </div> */}

        {/* Year */}
        <div>
          <LabelField htmlFor="year" required={true}>Year</LabelField>
          <InputField
            type="number"
            id="year"
            name="year"
            value={kpiForm.year || new Date().getFullYear()}
            onChange={handleChange}
          />
        </div>

        {/* Month */}
        <div>
          <LabelField htmlFor="month" required={true}>Month</LabelField>
          <InputField
            type="number"
            id="month"
            name="month"
            min="1"
            max="12"
            value={kpiForm.month || new Date().getMonth() + 1}
            onChange={handleChange}
          />
        </div>

        {/* PO Count */}
        <div>
          <LabelField htmlFor="po_count">PO Count</LabelField>
          <InputField
            type="number"
            id="po_count"
            name="po_count"
            value={kpiForm.po_count || 0}
            onChange={handleChange}
          />
        </div>

        {/* GRN Count */}
        <div>
          <LabelField htmlFor="grn_count">GRN Count</LabelField>
          <InputField
            type="number"
            id="grn_count"
            name="grn_count"
            value={kpiForm.grn_count || 0}
            onChange={handleChange}
          />
        </div>

        {/* Total Spend */}
        <div>
          <LabelField htmlFor="total_spend">Total Spend</LabelField>
          <InputField
            type="number"
            step="0.01"
            id="total_spend"
            name="total_spend"
            value={kpiForm.total_spend || 0}
            onChange={handleChange}
          />
        </div>

        {/* On Time Delivery Rate */}
        <div>
          <LabelField htmlFor="ontime_delivery_rate">
            On-Time Delivery (%)
          </LabelField>
          <InputField
            type="number"
            step="0.01"
            id="ontime_delivery_rate"
            name="ontime_delivery_rate"
            value={kpiForm.ontime_delivery_rate || 0}
            onChange={handleChange}
          />
        </div>

        {/* Average Lead Days */}
        <div>
          <LabelField htmlFor="avg_lead_days">Avg Lead Days</LabelField>
          <InputField
            type="number"
            step="0.01"
            id="avg_lead_days"
            name="avg_lead_days"
            value={kpiForm.avg_lead_days || 0}
            onChange={handleChange}
          />
        </div>

        {/* QC Pass Rate */}
        <div>
          <LabelField htmlFor="qc_pass_rate">QC Pass Rate (%)</LabelField>
          <InputField
            type="number"
            step="0.01"
            id="qc_pass_rate"
            name="qc_pass_rate"
            value={kpiForm.qc_pass_rate || 0}
            onChange={handleChange}
          />
        </div>

        {/* Defect Rate */}
        <div>
          <LabelField htmlFor="defect_rate">Defect Rate (%)</LabelField>
          <InputField
            type="number"
            step="0.01"
            id="defect_rate"
            name="defect_rate"
            value={kpiForm.defect_rate || 0}
            onChange={handleChange}
          />
        </div>

      </div>
    </Card>
  );
}