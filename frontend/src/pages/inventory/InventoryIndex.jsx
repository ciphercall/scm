import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import InventoryFilter from "./InventoryFilter.jsx";
import InventoryTable from "./InventoryTable.jsx";
import InventoryService from "@/services/InventoryService";
import { actions } from "./action.js";
import StatusUpdateFrom from "@/components/common/StatusUpdateFrom.jsx";
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import { handleSweetAction } from "@/utils/handleSweetAction.js";
import PrintTable from "./InventoryPrint.jsx";
import { InventoryPrintCols } from "./InventoryPrintCols.jsx";
import ReloadButton from "@/components/ui/ReloadButton.jsx";
import SpinnerSquare from "@/components/common/SpinnerSquare.jsx";
import { DataNotFound } from "@/components/DataNotFound.jsx";
import permissions from "@/constant/permissions";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal"; 
import InventoryForm from "./form/InventoryForm.jsx";
import InventoryUpdateForm from "./form/InventoryUpdateForm.jsx";
import { PlusIcon } from "@heroicons/react/24/outline";
import { toast } from "react-toastify";
import { getErrorMessage } from "@/lib/errorEnvelope";

const inventoryService = new InventoryService();

// const statusOptions = [
//   { label: "Active", value: "active" },
//   { label: "Inactive", value: "inactive" },
 
// ];

const initialFormState = {
    unitId: "",
    productId: "",
    companyId: "",
    sales_endpoint_id: "",
    quantity: "",
    date: "",
};

export default function InventoryIndex() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

   const [showModal, setShowModal] = useState("");
  const [Inventorys, setInventorys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [print, setPrint] = useState(false);
  
  // Modal States
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [inventoryForm, setInventoryForm] = useState(initialFormState);

  const [filters, setFilters] = useState({
    unitId: "",
    productId: "",
    companyId: "",
  });

  const [selected, setSelected] = useState({
    action: "",
    data: null,
  });

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit] = useState(50);

  const fetchInventory = async () => {
    try {
      setLoading(true);
      const res = await inventoryService.getAll({ ...filters, page, limit });
      setInventorys(res?.data || []);
      setTotal(res?.total || 0);
    } catch (error) {
      console.error("Failed to fetch Inventory:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInventory();
  }, [page]);

  const handleAction = async (value, id) => {
    setSelected({ action: value, data: id });

    if (value === "view") {
        navigate(`/Inventory-details/${id?.id}`);
    }

    if (value === "edit") {
      setInventoryForm(id);
      setShowUpdateModal(true);
    }
// if (value === "edit") navigate(`/update-Inventory/${id?.id}`);
    if (value === "delete") {
      await handleSweetAction({
        value: "delete",
        service: inventoryService,
        id: id?.id,
        onSuccess: () => {
          setInventorys((prev) => prev.filter((v) => v.id !== id.id));
        },
      });
    }
  };

 
const handleCreateSubmit = async (e) => {
  try {
    setReloading(true);
      e.preventDefault();
    const cleanedPayload = {
      ...inventoryForm,
      companyId: parseInt(inventoryForm.companyId) || null,
      productId: parseInt(inventoryForm.productId) || null,
      unitId: parseInt(inventoryForm.unitId) || null,
    };
    

    await inventoryService.create(cleanedPayload);
    
    toast.success("Inventory created successfully");
    setShowCreateModal(false);
    setInventoryForm(initialFormState);
    fetchInventory();
  } catch (error) {
    console.error("Submission Error:", error.response?.data || error);
    toast.error(getErrorMessage(error, "Could not save this record. Please check the form and try again."));
  } finally {
    setReloading(false);
  }
};

  // const handleUpdateSubmit = async () => {
  //   try {
  //     setReloading(true);
  //     await inventoryService.update(InventoryForm.id, InventoryForm);
  //     toast.success("Costs updated successfully");
  //     setShowUpdateModal(false);
  //     fetchInventory();
  //   } catch (error) {
  //     toast.error("Failed to update Costs");
  //   } finally {
  //     setReloading(false);
  //   }
  // };

  const handleUpdateSubmit = async () => {
  try {
    setReloading(true);
    
    const payload = {
      ...inventoryForm,
      _method: "PATCH", 
    };

    await inventoryService.update(inventoryForm.id, payload);    
    toast.success("Inventory updated successfully");
    setShowUpdateModal(false);
    fetchInventory();
  } catch (error) {
    toast.error("Failed to update Inventory");
  } finally {
    setReloading(false);
  }
};

  // Sidebar Auto-collapse
  useEffect(() => {
    dispatch(handleSidebarCollapsed(true));
    return () => dispatch(handleSidebarCollapsed(false));
  }, [dispatch]);

  const handleReload = async () => {
    setReloading(true);
    await fetchInventory();
    setReloading(false);
  };

  const syncInventoryTable = async () => {
    setTableSyncing(true);
    try {
      await fetchInventory();
    } finally {
      setTableSyncing(false);
    }
  };

  return (
    <div className="p-4">
      <InventoryFilter
        filters={filters}
        setFilters={setFilters}
        onSearch={() => { setPage(1); fetchInventory(); }}
        onReset={() => { setFilters({}); setPage(1); fetchInventory(); }}
        print={print}
        handlePrint={() => setPrint(!print)}
        handleCreate={() => {
          setInventoryForm(initialFormState);
          setShowCreateModal(true);
        }}
        addPermission={permissions.Inventory?.create}
        printPermission={permissions.Inventory?.print}
      />

     <div className="flex justify-between items-center mb-4 mt-4">
        <h2 className="text-2xl font-semibold text-slate-800 dark:text-slate-100">
        Inventorys Management
        </h2>
        <div className="flex items-center gap-2">
          {reloading && <SpinnerSquare />}
          <ReloadButton reloading={reloading} onClick={handleReload} />
        </div>
      </div>

      {print ? (
        <PrintTable data={Inventorys} columns={InventoryPrintCols} />
      ) : (
        <>
          {Inventorys.length > 0 ? (
            <InventoryTable
              actions={actions}
              data={Inventorys}
              handleAction={handleAction}
              inventoryService={inventoryService}
              // statusOptions={statusOptions}
              handleReload={handleReload}
              onSync={syncInventoryTable}
              syncing={tableSyncing}
              syncDisabled={loading || tableSyncing}
              syncLabel="Sync inventory table"
            />
          ) : (
            <DataNotFound />
          )}
        </>
      )}

      {/* CREATE MODAL */}
      <Modal
        activeModal={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create Inventory"
        className="max-w-5xl"
        labelClass="hidden"
        footerContent={
          <Button text="Create" className="btn-primary" onClick={handleCreateSubmit} />
        }
      >
        <InventoryForm
          inventoryForm={inventoryForm}
          setInventoryForm={setInventoryForm}
        />
      </Modal>

      {/* UPDATE MODAL */}
      <Modal
        activeModal={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
        title="Update Inventory"
        className="max-w-5xl"
        labelClass="hidden"
        footerContent={
          <Button text="Update Changes" className="btn-primary" onClick={handleUpdateSubmit} />
        }
      >
        <InventoryUpdateForm 
         Inventorys={selected.data} 
         inventoryForm={inventoryForm}
          setInventoryForm={setInventoryForm} 
        />
      </Modal>

      <StatusUpdateFrom
        selected={selected}
        setSelected={setSelected}
        service={inventoryService}
        // statusOptions={statusOptions}
        // onStatusUpdated={(id, status) => {
        //   setInventoryForm(prev => prev.map(c => c.id === id ? { ...c, status } : c));
        // }}
        handleReload={handleReload}
      />
    </div>
  );
}