import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import DebitNotesFilter from "./DebitNotesFilter.jsx";
import DebitNotesTable from "./DebitNotesTable.jsx";
import DebitNotesService from "@/services/DebitNotesService";
import { actions } from "./action.js";
import StatusUpdateFrom from "@/components/common/StatusUpdateFrom.jsx";
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import { handleSweetAction } from "@/utils/handleSweetAction.js";
import PrintTable from "./DebitNotesPrint.jsx";
import { DebitNotesPrintCols } from "./DebitNotesPrintCols.jsx";
import ReloadButton from "@/components/ui/ReloadButton.jsx";
import SpinnerSquare from "@/components/common/SpinnerSquare.jsx";
import { DataNotFound } from "@/components/DataNotFound.jsx";
import permissions from "@/constant/permissions";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal"; 
import DebitNotesForm from "./form/DebitNotesForm.jsx";
import DebitNotesUpdateForm from "./form/DebitNotesUpdateForm.jsx";
import { todayDate } from "@/utils/dateOnly";
import { PlusIcon } from "@heroicons/react/24/outline";
import { toast } from "react-toastify";

const debitNotesService = new DebitNotesService();

const statusOptions = [
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
 
];

const initialFormState = {
  vendorId: "",
  companyId: "",
  invoiceId: "",
  debitNoteDate: todayDate(),
  reason: "",
  amount: 0,
  taxAmount: 0,
  totalAmount: 0,
  paidAmount: 0,
  balanceAmount: 0,
  description: "",
  status: "active",
};

export default function DebitNotesIndex() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [debitNotes, setDebitNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [print, setPrint] = useState(false);
  
  // Modal States
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [debitNotesForm, setDebitNotesForm] = useState(initialFormState);

  const [filters, setFilters] = useState({
    status: "",
    sector_id: "",
    company_id: "",
  });

  const [selected, setSelected] = useState({
    action: "",
    data: null,
  });

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit] = useState(50);

  const fetchDebitNotes = async () => {
    try {
      setLoading(true);
      const res = await debitNotesService.getAll({ ...filters, page, limit });
      setDebitNotes(res?.data || []);
      setTotal(res?.total || 0);
    } catch (error) {
      console.error("Failed to fetch debit notes:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDebitNotes();
  }, [page]);

  const handleAction = async (value, id) => {
    setSelected({ action: value, data: id });

    if (value === "view") {
        navigate(`/debit-details/${id?.id}`);
    }

    if (value === "edit") {
      setDebitNotesForm({ ...initialFormState, ...id });
      setShowUpdateModal(true);
    }
// if (value === "edit") navigate(`/update-DebitNotes/${id?.id}`);
    if (value === "delete") {
      await handleSweetAction({
        value: "delete",
        service: debitNotesService,
        id: id?.id,
        onSuccess: () => {
          setDebitNotes((prev) => prev.filter((v) => v.id !== id.id));
        },
      });
    }
  };

  const handleCreateSubmit = async () => {
  try {
    setReloading(true);
    
    // Prepare a clean payload
    const payload = {
      ...debitNotesForm,
      vendorId: Number(debitNotesForm.vendorId),
      companyId: Number(debitNotesForm.companyId),
      invoiceId: debitNotesForm.invoiceId ? Number(debitNotesForm.invoiceId) : null,
      amount: parseFloat(debitNotesForm.amount) || 0,
      taxAmount: parseFloat(debitNotesForm.taxAmount) || 0,
      totalAmount:
        (parseFloat(debitNotesForm.amount) || 0) +
        (parseFloat(debitNotesForm.taxAmount) || 0),
      balanceAmount:
        (parseFloat(debitNotesForm.amount) || 0) +
        (parseFloat(debitNotesForm.taxAmount) || 0) -
        (parseFloat(debitNotesForm.paidAmount) || 0),
    };

    await debitNotesService.create(payload);

    toast.success("Debit note created successfully");
    setShowCreateModal(false);
    setDebitNotesForm(initialFormState);
    fetchDebitNotes();
  } catch (error) {
    console.error("Submission Error:", error); 
    toast.error("Failed to create debit note.");
  } finally {
    setReloading(false);
  }
};

  const handleUpdateSubmit = async () => {
  try {
    setReloading(true);
    
    const payload = {
      ...debitNotesForm,
      _method: "PATCH", 
      vendorId: Number(debitNotesForm.vendorId),
      companyId: Number(debitNotesForm.companyId),
      invoiceId: debitNotesForm.invoiceId ? Number(debitNotesForm.invoiceId) : null,
      amount: parseFloat(debitNotesForm.amount) || 0,
      taxAmount: parseFloat(debitNotesForm.taxAmount) || 0,
      totalAmount:
        (parseFloat(debitNotesForm.amount) || 0) +
        (parseFloat(debitNotesForm.taxAmount) || 0),
      balanceAmount:
        (parseFloat(debitNotesForm.amount) || 0) +
        (parseFloat(debitNotesForm.taxAmount) || 0) -
        (parseFloat(debitNotesForm.paidAmount) || 0),
    };

    await debitNotesService.update(debitNotesForm.id, payload); 
    
    toast.success("Debit note updated successfully");
    setShowUpdateModal(false);
    fetchDebitNotes();
  } catch (error) {
    toast.error("Failed to update debit note");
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
    await fetchDebitNotes();
    setReloading(false);
  };

  const syncDebitNotesTable = async () => {
    setTableSyncing(true);
    try {
      await fetchDebitNotes();
    } finally {
      setTableSyncing(false);
    }
  };

  return (
    <div className="p-4">
      <DebitNotesFilter
        filters={filters}
        setFilters={setFilters}
        onSearch={() => { setPage(1); fetchDebitNotes(); }}
        onReset={() => { setFilters({}); setPage(1); fetchDebitNotes(); }}
        print={print}
        handlePrint={() => setPrint(!print)}
        handleCreate={() => {
          setDebitNotesForm(initialFormState);
          setShowCreateModal(true);
        }}
        addPermission={permissions.debitNotes?.create}
        printPermission={permissions.debitNotes?.print}
      />

     <div className="flex justify-between items-center mb-4 mt-4">
        <h2 className="text-2xl font-semibold text-slate-800 dark:text-slate-100">
          Debit Notes Management
        </h2>
        <div className="flex items-center gap-2">
          {reloading && <SpinnerSquare />}
          <ReloadButton reloading={reloading} onClick={handleReload} />
        </div>
      </div>

      {print ? (
        <PrintTable data={debitNotes} columns={DebitNotesPrintCols} />
      ) : (
        <>
          {debitNotes.length > 0 ? (
            <DebitNotesTable
              actions={actions}
              data={debitNotes}
              handleAction={handleAction}
              debitNotesService={debitNotesService}
              statusOptions={statusOptions}
              handleReload={handleReload}
              onSync={syncDebitNotesTable}
              syncing={tableSyncing}
              syncDisabled={loading || tableSyncing}
              syncLabel="Sync debit notes"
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
        title="Create New Debit Note"
        className="max-w-5xl"
        labelClass="hidden"
        footerContent={
          <Button text="Create" className="btn-primary" onClick={handleCreateSubmit} />
        }
      >
        <DebitNotesForm
          debitNotesForm={debitNotesForm}
          setDebitNotesForm={setDebitNotesForm}
        />
      </Modal>

      {/* UPDATE MODAL */}
      <Modal
        activeModal={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
        title="Update Debit Note"
        className="max-w-5xl"
        labelClass="hidden"
        footerContent={
          <Button text="Update Changes" className="btn-primary" onClick={handleUpdateSubmit} />
        }
      >
        <DebitNotesUpdateForm 
          initialData={selected.data} 
          debitNotesForm={debitNotesForm}
          setDebitNotesForm={setDebitNotesForm} 
        />
      </Modal>

      <StatusUpdateFrom
        selected={selected}
        setSelected={setSelected}
        service={debitNotesService}
        statusOptions={statusOptions}
        onStatusUpdated={(id, status) => {
          setDebitNotes(prev => prev.map(c => c.id === id ? { ...c, status } : c));
        }}
        handleReload={handleReload}
      />
    </div>
  );
}