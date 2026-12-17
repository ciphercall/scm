import React, { useEffect, useState } from "react";
import { InputField, SelectField } from "@/components/ui/FromField.jsx";
import ReportCard from "@/pages/reports/ReportCard.jsx";
import { useGlobalData } from "@/context/GlobalDataContext";

export default function StockAccuracyForm({ data, activeTab }) {
  const context = useGlobalData();
  const { fetchData, companiesData, sectorData, productData, categoryData, unitData } = context;

  const [formValues, setFormValues] = useState({});

  useEffect(() => {
    fetchData("companies");
    fetchData("sectors");
    fetchData("products");
    fetchData("categories");
    fetchData("unit");
  }, [fetchData]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormValues((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  return (
    <ReportCard
      data={data}
      title="Stock Accuracy Report"
      activeTab={activeTab}
    >
      <div className="mb-2 grid grid-cols-3 gap-2">
        <SelectField
          name="company"
          placeholder="Select Company"
          options={companiesData}
          value={formValues.company || ""}
          onChange={handleInputChange}
          className="focus:ring-orange-200"
        />
       
        <SelectField
          name="sector"
          placeholder="Select Sector"
          options={sectorData}
          value={formValues.sector || ""}
          onChange={handleInputChange}
          className="focus:ring-orange-200"
        />
     
        <SelectField
          name="product"
          placeholder="Select Product"
          options={productData}
          value={formValues.product || ""}
          onChange={handleInputChange}
          className="focus:ring-orange-200"
        />
        <SelectField
          name="category"
          placeholder="Select Category"
          options={categoryData}
          value={formValues.category || ""}
          onChange={handleInputChange}
          className="focus:ring-orange-200"
        />
        <SelectField
          name="unit"
          placeholder="Select Unit"
          options={unitData}
          value={formValues.unit || ""}
          onChange={handleInputChange}
          className="focus:ring-orange-200"
        />
      </div>

      <hr className="my-6 border-gray-200" />

      <div className="grid grid-cols-3 gap-2">
        <InputField
          type="date"
          name="date"
          value={formValues.date || ""}
          onChange={handleInputChange}
          className="focus:ring-orange-200"
        />
        <SelectField
          name="cycleCount"
          placeholder="Cycle Count"
          options={[]}
          value={formValues.cycleCount || ""}
          onChange={handleInputChange}
          className="focus:ring-orange-200"
        />
        <SelectField
          name="varianceStatus"
          placeholder="Variance Status"
          options={[]}
          value={formValues.varianceStatus || ""}
          onChange={handleInputChange}
          className="focus:ring-orange-200"
        />
      </div>
    </ReportCard>
  );
}