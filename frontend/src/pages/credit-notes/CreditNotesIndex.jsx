import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import CreditNotesFilter from "./CreditNotesFilter.jsx";
import CreditNotesTable from "./CreditNotesTable.jsx";
import CreditNotesService from "@/services/CreditNotesService";
import { actions } from "./action.js";
import StatusUpdateFrom from "@/components/common/StatusUpdateFrom.jsx";
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import { handleSweetAction } from "@/utils/handleSweetAction.js";
import PrintTable from "./CreditNotesPrint.jsx";
import { CreditNotesPrintCols } from "./CreditNotesPrintCols.jsx";
import ReloadButton from "@/components/ui/ReloadButton.jsx";
import SpinnerSquare from "@/components/common/SpinnerSquare.jsx";
import { DataNotFound } from "@/components/DataNotFound.jsx";
import permissions from "@/constant/permissions";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal"; 
import CreditNotesForm from "./form/CreditNotesForm.jsx";
import CreditNotesUpdateForm from "./form/CreditNotesUpdateForm.jsx";
import { PlusIcon } from "@heroicons/react/24/outline";
import { toast } from "react-toastify";
import { todayDate } from "@/utils/dateOnly";

const creditNotesService = new CreditNotesService();

const statusOptions = [
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
 
];

const initialFormState = {
  vendorId: "",
  companyId: "",
  invoiceId: "",
  grnId: "",
  creditNoteDate: todayDate(), 
  reason: "",
  amount: 0,
  taxAmount: 0,
  totalAmount: 0,
  balanceAmount: 0,
  description: "",
  status: "active",
};

const mapCreditNoteToForm = (creditNote = {}) => ({
  id: creditNote.id,
  vendorId: creditNote.vendorId || creditNote.vendor?.id || "",
  companyId: creditNote.companyId || creditNote.company?.id || "",
  invoiceId: creditNote.invoiceId || creditNote.invoice?.id || "",
  grnId: creditNote.grnId || creditNote.grn?.id || "",
  creditNoteDate: creditNote.creditNoteDate || todayDate(),
  reason: creditNote.reason || "",
  amount: Number(creditNote.amount || 0),
  taxAmount: Number(creditNote.taxAmount || 0),
  totalAmount: Number(creditNote.totalAmount || 0),
  balanceAmount: Number(creditNote.balanceAmount || 0),
  description: creditNote.description || "",
  status: creditNote.status || "active",
  attachments: creditNote.attachments || null,
});

const buildCreditNotePayload = (creditNoteForm) => {
  const amount = Number(creditNoteForm.amount || 0);
  const taxAmount = Number(creditNoteForm.taxAmount || 0);
  const totalAmount = amount + taxAmount;

  return {
    ...creditNoteForm,
    vendorId: creditNoteForm.vendorId ? Number(creditNoteForm.vendorId) : null,
    companyId: creditNoteForm.companyId ? Number(creditNoteForm.companyId) : null,
    invoiceId: creditNoteForm.invoiceId ? Number(creditNoteForm.invoiceId) : null,
    grnId: creditNoteForm.grnId ? Number(creditNoteForm.grnId) : null,
    amount,
    taxAmount,
    totalAmount,
    balanceAmount: Number(creditNoteForm.balanceAmount || totalAmount),
  };
};

export default function CreditNotesIndex() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [creditNotes, setCreditNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [print, setPrint] = useState(false);
  
  // Modal States
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [creditNotesForm, setCreditNotesForm] = useState(initialFormState);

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

  const fetchCredits = async () => {
    try {
      setLoading(true);
      const res = await creditNotesService.getAll({ ...filters, page, limit });
      setCreditNotes(res?.data || []);
      setTotal(res?.total || 0);
    } catch (error) {
      console.error("Failed to fetch Credit Notes:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCredits();
  }, [page]);

  const handleAction = async (value, id) => {
    setSelected({ action: value, data: id });

    if (value === "view") {
      navigate(`/credit-details/${id?.id}`);
    }

    if (value === "edit") {
      setCreditNotesForm(mapCreditNoteToForm(id));
      setShowUpdateModal(true);
    }

    if (value === "delete") {
      await handleSweetAction({
        value: "delete",
        service: creditNotesService,
        id: id?.id,
        onSuccess: () => {
          setCreditNotes((prev) => prev.filter((v) => v.id !== id.id));
        },
      });
    }
  };

  const handleCreateSubmit = async () => {
    try {
      setReloading(true);
      await creditNotesService.create(buildCreditNotePayload(creditNotesForm));
      toast.success("Credit note created successfully");
      setShowCreateModal(false);
      setCreditNotesForm(initialFormState);
      fetchCredits();
    } catch (error) {
      console.error("Submission Error:", error);
      toast.error("Failed to create credit note");
    } finally {
      setReloading(false);
    }
  };

  const handleUpdateSubmit = async () => {
    try {
      setReloading(true);
      await creditNotesService.update(creditNotesForm.id, {
        ...buildCreditNotePayload(creditNotesForm),
        _method: "PATCH",
      });
      toast.success("Credit note updated successfully");
      setShowUpdateModal(false);
      fetchCredits();
    } catch (error) {
      console.error("Update Error:", error);
      toast.error("Failed to update credit note");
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
    await fetchCredits();
    setReloading(false);
  };

  const syncCreditNotesTable = async () => {
    setTableSyncing(true);
    try {
      await fetchCredits();
    } finally {
      setTableSyncing(false);
    }
  };

  return (
    <div className="p-4">
      <CreditNotesFilter
        filters={filters}
        setFilters={setFilters}
        onSearch={() => { setPage(1);fetchCredits(); }}
        onReset={() => { setFilters({}); setPage(1);fetchCredits(); }}
        print={print}
        handlePrint={() => setPrint(!print)}
        handleCreate={() => {
          setSelected({ action: "", data: null });
          setCreditNotesForm(initialFormState);
          setShowCreateModal(true);
        }}
        addPermission={permissions.creditNotes?.create}
        printPermission={permissions.creditNotes?.print}
      />

     <div className="flex justify-between items-center mb-4 mt-4">
        <h2 className="text-2xl font-semibold text-slate-800 dark:text-slate-100">
         Credit Notes Management
        </h2>
        <div className="flex items-center gap-2">
          {reloading && <SpinnerSquare />}
          <ReloadButton reloading={reloading} onClick={handleReload} />
        </div>
      </div>

      {print ? (
        <PrintTable data={creditNotes} columns={CreditNotesPrintCols} />
      ) : (
        <>
          {creditNotes.length > 0 ? (
            <CreditNotesTable
              actions={actions}
              data={creditNotes}
              handleAction={handleAction}
              creditNotesService={creditNotesService}
              statusOptions={statusOptions}
              handleReload={handleReload}
              onSync={syncCreditNotesTable}
              syncing={tableSyncing}
              syncDisabled={loading || tableSyncing}
              syncLabel="Sync credit notes"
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
        title="Create New Credit Notes"
        className="max-w-5xl"
        labelClass="hidden"
        footerContent={
          <Button text="Create" className="btn-primary" onClick={handleCreateSubmit} />
        }
      >
        <CreditNotesForm
          creditNotesForm={creditNotesForm}
          setCreditNotesForm={setCreditNotesForm}
        />
      </Modal>

      {/* UPDATE MODAL */}
      <Modal
        activeModal={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
        title="Update Credit Notes"
        className="max-w-5xl"
        labelClass="hidden"
        footerContent={
          <Button text="Update Changes" className="btn-primary" onClick={handleUpdateSubmit} />
        }
      >
        <CreditNotesUpdateForm 
          initialData={selected.data}
          creditNotesForm={creditNotesForm}
          setCreditNotesForm={setCreditNotesForm} 
        />
      </Modal>

      <StatusUpdateFrom
        selected={selected}
        setSelected={setSelected}
        service={creditNotesService}
        statusOptions={statusOptions}
        onStatusUpdated={(id, status) => {
          setCreditNotes(prev => prev.map(c => c.id === id ? { ...c, status } : c));
        }}
        handleReload={handleReload}
      />
    </div>
  );
}