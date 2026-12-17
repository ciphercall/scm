import React, { useEffect, useState } from "react";
import SearchCard from "@/components/transport/SearchCard.jsx";
import { LabelField, SelectField } from "@/components/ui/FromField.jsx";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";

export default function CreditNotesFilter({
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
  const { fetchData, sectorData, companiesData } = useGlobalData();
  const [filterSyncing, setFilterSyncing] = useState(false);

  useEffect(() => {
    // if (tripsData.length === 0) fetchData("trips");
    if (companiesData.length === 0) fetchData("companies");
    if (sectorData.length === 0) fetchData("sectors");
  }, []);

  const handleSyncFilters = async () => {
    setFilterSyncing(true);
    try {
      await Promise.all([
        fetchData("companies"),
        fetchData("sectors"),
      ]);
    } finally {
      setFilterSyncing(false);
    }
  };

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
    link="/create-credit"
    handlePrint={handlePrint}
    handleClick={handleCreate} 
    print={print}
    addBtn={true}   
    printBtn={true} 
    addPermission={addPermission}     
    printPermission={printPermission} 
    onSync={handleSyncFilters}
    syncing={filterSyncing}
    syncLabel="Sync credit-note filters"
  >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
        {/* Sector */}
        <div>
            <LabelField htmlFor="sectorId">Sector</LabelField>
          <SelectField
            id="sectorId"
            name="sectorId"
            options={sectorData}
            value={filters.sectorId || ""}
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