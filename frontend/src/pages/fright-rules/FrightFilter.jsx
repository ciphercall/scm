import React, { useEffect } from "react";
import SearchCard from "@/components/transport/SearchCard.jsx";
import { LabelField, SelectField } from "@/components/ui/FromField.jsx";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";

export default function FrightFilter({
  filters,
  setFilters,
  onSearch,
  onReset,
  handlePrint,
  handleCreate, 
  print,
  printPermission,
  addPermission,
}) {
  const { fetchData, zoneData, companiesData } = useGlobalData();

  useEffect(() => {
    if (companiesData.length === 0) fetchData("companies");
    if (zoneData.length === 0) fetchData("zone");
  }, [companiesData.length, zoneData.length, fetchData]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  return (
   <SearchCard
    handleSearch={onSearch}
    handleReset={onReset}
    link="/create-fright"
    handlePrint={handlePrint}
    handleClick={handleCreate} 
    print={print}
    addBtn={true}   
    printBtn={true} 
    addPermission={addPermission}     
    printPermission={printPermission} 
  >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
        <div>
          <LabelField htmlFor="zoneId">Zone</LabelField>
          <SelectField
            id="zoneId"
            name="zoneId"
            options={zoneData}
            value={filters.zoneId || ""}
            onChange={handleChange}
          />
        </div>

        {/* Status */}
        <div>
          <LabelField htmlFor="status">Status</LabelField>
          <SelectField
            id="status"
            name="status"
            value={filters.status || ""}
            onChange={handleChange}
            placeholder="All Status"
            options={[
              { label: "Active", value: "active" },
              { label: "Inactive", value: "inactive" },
             
            ]}
          />
        </div>

        {/* Company */}
        <div>
          <LabelField htmlFor="company_id">Company</LabelField>
          <SelectField
            id="company_id"
            name="company_id"
            options={companiesData}
            value={filters.company_id || ""}
            onChange={handleChange}
          />
        </div>
      </div>
    </SearchCard>
  );
}