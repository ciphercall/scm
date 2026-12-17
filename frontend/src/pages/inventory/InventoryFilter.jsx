import React, { useEffect, useState } from "react";
import SearchCard from "@/components/transport/SearchCard.jsx";
import { LabelField, SelectField } from "@/components/ui/FromField.jsx";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";

export default function InventoryFilter({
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
   const { companiesData, productData, unitData, fetchData } = useGlobalData();
  const [filterSyncing, setFilterSyncing] = useState(false);

  useEffect(() => {
    if (companiesData.length === 0) fetchData("companies");
    if (productData.length === 0) fetchData("products");
    if (unitData.length === 0) fetchData("unit");
  }, []);

  const handleSyncFilters = async () => {
    setFilterSyncing(true);
    try {
      await Promise.all([
        fetchData("companies"),
        fetchData("products"),
        fetchData("unit"),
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
    link="/create-costs"
    handlePrint={handlePrint}
    handleClick={handleCreate} 
    print={print}
    addBtn={true}   
    printBtn={true} 
    addPermission={addPermission}     
    printPermission={printPermission} 
    onSync={handleSyncFilters}
    syncing={filterSyncing}
    syncLabel="Sync inventory filters"
  >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
         {/* Product Selection */}
    <div>
      <LabelField htmlFor="productId" >Product</LabelField>
      <SelectField
        id="productId"
        name="productId"
        options={productData} // Ensure you fetch this from your products API
        value={filters?.productId || ""}
        onChange={handleChange}
      />
    </div>

    {/* Unit Selection */}
    <div>
      <LabelField htmlFor="unitId" >Unit</LabelField>
      <SelectField
        id="unitId"
        name="unitId"
        options={unitData} // Ensure you fetch this from your units API
        value={filters?.unitId || ""}
        onChange={handleChange}
      />
    </div>

    

    {/* Date
    <div>
      <LabelField htmlFor="date" required={true}>Date</LabelField>
      <InputField
        type="date"
        id="date"
        name="date"
        value={inventoryForm?.date || ""}
        onChange={handleChange}
      />
    </div> */}

    {/* Company  */}
    <div>
      <LabelField htmlFor="companyId">Company</LabelField>
      <SelectField
        id="companyId"
        name="companyId"
        options={companiesData}
        value={filters?.companyId || ""}
        onChange={handleChange}
      />

      </div>

      </div>
    </SearchCard>
  );
}