import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Collapsible from "@/components/ui/Collapsible";
import Button from "@/components/ui/Button";
import PrefetchNavLink from "@/prefetch/PrefetchNavLink";


// Forms
import VendorUpdateForm from "./form/VendorUpdateForm";
import VendorInfoUpdateForm from "./form/VendorInfoUpdateForm";
import VendorCapabilityUpdateForm from "./form/VendorCapabilityUpdateForm";
import VendorContractUpdateForm from "./form/VendorContractUpdateForm";
import VendorContractItemUpdateForm from "./form/VendorContractItemUpdateForm";

// Services
import VendorService from "@/services/VendorService";
import VendorInfoService from "@/services/VendorInfoService";
import VendorCategoryCapabilitiesService from "@/services/VendorCategoryCapabilitiesService";
import VendorContractService from "@/services/VendorContractService";
import VendorContractItemService from "@/services/VendorContractItemService";

export default function UpdateVendor() {
  const { id } = useParams();
  
  // State for raw data from API
  const [data, setData] = useState({
    vendor: null,
    info: null,
    capability: null,
    contract: null,
    loading: true
  });

 const loadAllData = async () => {
  try {
    // 1. Fetch main vendor data (using getOne)
    const vendorRes = await new VendorService().getOne(id);

    // 2. Fetch related data using the separate services (which HAVE getByVendor)
    // We use Promise.all to fetch them all at the same time
    const [infoRes, capRes, conRes] = await Promise.all([
      new VendorInfoService().getByVendor(id),
      new VendorCategoryCapabilitiesService().getByVendor(id),
      new VendorContractService().getByVendor(id)
    ]);

    setData({
      vendor: vendorRes,
      // These services return arrays, so we take the first item [0] 
      // to populate the "Update" forms
      info: infoRes?.[0] || null,
      capability: capRes?.[0] || null,
      contract: conRes?.[0] || null,
      loading: false
    });
  } catch (err) {
    console.error("Load Error:", err);
    toast.error("Failed to load vendor data");
    setData(prev => ({ ...prev, loading: false }));
  }
};

  useEffect(() => {
    if (id) loadAllData();
  }, [id]);

  if (data.loading) return <div className="p-10 text-center">Loading all vendor records...</div>;

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="my-2 flex justify-end gap-4">
              <PrefetchNavLink to="/vendors">
                <Button
                  icon="heroicons:arrow-left"
                  className="btn-sm bg-primary-500"
                />
              </PrefetchNavLink>
            </div>
      <h1 className="text-2xl font-bold mb-4">
        Update: {data.vendor?.displayName || "Vendor"}
      </h1>

      <VendorUpdateForm 
        vendor={data.vendor} 
        onSuccess={loadAllData} 
      />

      <Collapsible title="2. Vendor Info">
        <VendorInfoUpdateForm 
          vendorInfo={data.info} 
          onSuccess={loadAllData}
        />
      </Collapsible>

      <Collapsible title="3. Vendor Capabilities">
        <VendorCapabilityUpdateForm 
          capability={data.capability} 
          onSuccess={loadAllData}
        />
      </Collapsible>

      <Collapsible title="4. Contracts">
        <VendorContractUpdateForm 
          contract={data.contract} 
          onSuccess={loadAllData}
        />
      </Collapsible>

       <Collapsible title="5. Contract items">
        <VendorContractItemUpdateForm 
          contract={data.vendor_contract_items?.[0]} 
          onSuccess={loadAllData}
        />
      </Collapsible>
    </div>
  );
}