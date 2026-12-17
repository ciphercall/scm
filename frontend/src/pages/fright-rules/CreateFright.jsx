// CreateFright.jsx
import { useState, useEffect } from "react"; // 👈 Add useEffect
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import { useGlobalData } from "@/context/GlobalDataContext"; // 👈 Path to your context file

// Internal Components
import FrightForm from "./form/FrightForm"; 

// Services
import FrightRulesService from "@/services/FrightRulesService"; 

const frightRulesService = new FrightRulesService();

export default function CreateFright() {
  const navigate = useNavigate();
  const { fetchData, vendorData, zoneData, companiesData } = useGlobalData(); // 👈 Destructure options
  const [reloading, setReloading] = useState(false);

  const [frightForm, setFrightForm] = useState({
    ruleCode: "",
    ruleName: "",
    chargeType: "flat",
    chargeValue: "",
    minOrderValue: "",
    maxWeight: "",
    vendorId: "",
    zoneId: "",
    companyId: "",
    description: "",
    status: "active",
  });

  // 🟢 Fetch dropdown requirements on mount
  useEffect(() => {
    fetchData("vendor");
    fetchData("zone");
    fetchData("companies");
  }, [fetchData]);

  // 🟢 Submit
  const handleCreateSubmit = async () => {
    try {
      setReloading(true);
      
      const payload = {
        ...frightForm,
        chargeValue: parseFloat(frightForm.chargeValue) || 0,
        minOrderValue: frightForm.minOrderValue ? parseFloat(frightForm.minOrderValue) : null,
        maxWeight: frightForm.maxWeight ? parseFloat(frightForm.maxWeight) : null,
        vendorId: parseInt(frightForm.vendorId) || null,
        zoneId: parseInt(frightForm.zoneId) || null,
        companyId: parseInt(frightForm.companyId) || null,
      };

      await frightRulesService.create(payload);
      
      toast.success("Freight rule created successfully");
      navigate("/fright-rules"); 
    } catch (error) {
      console.error("Submission Error:", error.response?.data || error);
      toast.error("Failed to create freight rule. Check required fields.");
    } finally {
      setReloading(false);
    }
  };

  const handleReset = () => {
    setFrightForm({
      ruleCode: "",
      ruleName: "",
      chargeType: "flat",
      chargeValue: "",
      minOrderValue: "",
      maxWeight: "",
      vendorId: "",
      zoneId: "",
      companyId: "",
      description: "",
      status: "active",
    });
  };

  return (
    <div className="p-4">
      <div className="my-2 flex justify-end gap-4">
        <Link to="/fright-rules">
          <Button icon="heroicons:arrow-left" className="btn-sm bg-primary-500 text-white" />
        </Link>
      </div>

      <FrightForm 
        frightForm={frightForm} 
        setFrightForm={setFrightForm} 
        vendors={vendorData}
        zones={zoneData}
        companies={companiesData}
      />

      <div className="mt-6 flex justify-end gap-2">
        <button
          type="reset"
          className="rounded bg-red-500 px-4 py-2 font-bold text-white transition-colors hover:bg-red-600"
          onClick={handleReset}
        >
          Reset
        </button>
        <button
          className="rounded bg-green-500 px-4 py-2 font-bold text-white transition-colors hover:bg-green-700"
          onClick={handleCreateSubmit}
          disabled={reloading}
        >
          {reloading ? "Creating..." : "Create"}
        </button>
      </div>
    </div>
  );
}