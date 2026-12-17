import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import QcParaTable from "./QcParaTable.jsx";
import QcParameterService from "@/services/QcParameterService";
import { actions } from "./action.js";
import StatusUpdateFrom from "@/components/common/StatusUpdateFrom.jsx";
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import { handleSweetAction } from "@/utils/handleSweetAction.js";
import QcParaPrintTable from "./QcParaPrintTable.jsx";
import { QcParaPrintCols } from "./QcParaPrintCols.jsx";
import ReloadButton from "@/components/ui/ReloadButton.jsx";
import SpinnerSquare from "@/components/common/SpinnerSquare.jsx";
import { DataNotFound } from "@/components/DataNotFound.jsx";
import permissions from "@/constant/permissions";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal"; 
import QcParaForm from "./form/QcParaForm.jsx";
import QcParaUpdateForm from "./form/QcParaUpdateForm.jsx";
import { toYesNoString } from "./UpdateQcPara.jsx";
import { PlusIcon } from "@heroicons/react/24/outline";
import { toast } from "react-toastify";
import ScmFilterBar from "@/components/scm/ScmFilterBar";
import { ScmProductHierarchyFields } from "@/components/scm";
import { InputField, SearchableSelect } from "@/components/ui/FromField";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";

const qcParameterService = new QcParameterService();

const statusOptions = [
  { label: "Active", value: "1" },   // Use strings "1" and "0"
  { label: "Inactive", value: "0" },
];

const initialFormState = {
  parameterCode: "",
  parameterName: "",
  parameterNameBn: "",

  categoryId: "",
  productIds: [],

  dataType: "text",
  options: "",
  minValue: "",
  maxValue: "",
  unit: "",
  tolerance: "",
  isMandatory: true,
  failOnOutOfRange: true,
  displayOrder: 0,
  isActive: true,
};

export default function QcParaIndex() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

   const [showModal, setShowModal] = useState("");
  const [qcpara, setQcpara] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [print, setPrint] = useState(false);
  
  // Modal States
  // const [showCreateModal, setShowCreateModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [qcParaForm, setQcParaForm] = useState(initialFormState);

  const [filters, setFilters] = useState({
    search: "",
    isActive: "",
  });
  const hierarchy = useProductHierarchyFilters();

  const [selected, setSelected] = useState({
    action: "",
    data: null,
  });

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit] = useState(50);

  const fetchQcpara = async () => {
    try {
      setLoading(true);
      const res = await qcParameterService.getAll({
        ...filters,
        ...hierarchy.queryParams,
        page,
        limit,
      });
      setQcpara(res?.data || []);
      setTotal(res?.total || 0);
    } catch (error) {
      console.error("Failed to fetch Qcpara:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQcpara();
  }, [page, filters, hierarchy.appliedKey]);

  const handleAction = async (value, id) => {
    setSelected({ action: value, data: id });

    if (value === "view") {
        navigate(`/qcpara-details/${id?.id}`);
    }

    if (value === "edit") {
      setQcParaForm({
        ...id,
        categoryId: id.categoryId || id.category?.id || "",
        productId: id.productId || id.product?.id || "",
        isMandatory: toYesNoString(id.isMandatory, "1"),
        failOnOutOfRange: toYesNoString(id.failOnOutOfRange, "1"),
      });
      setShowUpdateModal(true);
    }
    if (value === "delete") {
      await handleSweetAction({
        value: "delete",
        service: qcParameterService,
        id: id?.id,
        onSuccess: () => {
          setQcpara((prev) => prev.filter((v) => v.id !== id.id));
        },
      });
    }
  };

 

//   const handleCreateSubmit = async () => {
//   try {
//     setReloading(true);
//     const payload = {
//       ...qcParaForm,
//       categoryId: qcParaForm.categoryId ? Number(qcParaForm.categoryId) : null,
//       productId: qcParaForm.productId ? Number(qcParaForm.productId) : null,
//       minValue: qcParaForm.minValue === "" || qcParaForm.minValue === null ? null : Number(qcParaForm.minValue),
//       maxValue: qcParaForm.maxValue === "" || qcParaForm.maxValue === null ? null : Number(qcParaForm.maxValue),
//       tolerance: qcParaForm.tolerance === "" || qcParaForm.tolerance === null ? null : Number(qcParaForm.tolerance),
//       displayOrder: Number(qcParaForm.displayOrder || 0),
//       isMandatory: Number(qcParaForm.isMandatory ?? 1),
//       failOnOutOfRange: Number(qcParaForm.failOnOutOfRange ?? 1),
//       isActive: Number(qcParaForm.isActive ?? 1),
//     };
//     await qcParameterService.create(payload);
//     toast.success("QC Parameter created successfully");
//     setQcParaForm(initialFormState);
//     fetchQcpara(); // Refresh list
//   } catch (error) {
//     toast.error("Failed to create QC Parameter");
//   } finally {
//     setReloading(false);
//   }
// };

// Whitelist of fields accepted by `UpdateQcParameterRequest`. Building the
// payload from this set (instead of spreading `qcParaForm`) prevents resource
// echo fields like `createdBy` (a user *name* string from the API), `creator`,
// `category`, `product`, `created_at`, `updated_at`, etc. from leaking back
// into the request body. Sending the name string would otherwise hit the
// `exists:users,id` rule and Postgres would reject it as `invalid input syntax
// for type bigint` — including the literal "NaN" that `Number("Super Admin")`
// stringifies to via multipart serialization.

const handleCreateSubmit = async () => {
  try {
    setReloading(true);

    const payload = {
      ...qcParaForm,

      categoryId: qcParaForm.categoryId
        ? Number(qcParaForm.categoryId)
        : null,

      productIds: Array.isArray(qcParaForm.productIds)
        ? qcParaForm.productIds.map((id) => Number(id))
        : [],

      minValue:
        qcParaForm.minValue === "" || qcParaForm.minValue === null
          ? null
          : Number(qcParaForm.minValue),

      maxValue:
        qcParaForm.maxValue === "" || qcParaForm.maxValue === null
          ? null
          : Number(qcParaForm.maxValue),

      tolerance:
        qcParaForm.tolerance === "" || qcParaForm.tolerance === null
          ? null
          : Number(qcParaForm.tolerance),

      displayOrder: Number(qcParaForm.displayOrder || 0),

      isMandatory: Number(qcParaForm.isMandatory ?? 1),

      failOnOutOfRange: Number(
        qcParaForm.failOnOutOfRange ?? 1,
      ),

      isActive: Number(qcParaForm.isActive ?? 1),
    };

    await qcParameterService.create(payload);

    toast.success("QC Parameter created successfully");

    setQcParaForm(initialFormState);

    fetchQcpara();

  } catch (error) {
    console.error(
      "Create QC Parameter error:",
      error?.response?.data || error,
    );

    toast.error(
      error?.response?.data?.message ||
        "Failed to create QC Parameter",
    );
  } finally {
    setReloading(false);
  }
};


const buildUpdatePayload = (form) => ({
  parameterCode: form.parameterCode ?? "",
  parameterName: form.parameterName ?? "",
  parameterNameBn: form.parameterNameBn ?? "",
  categoryId: form.categoryId ? Number(form.categoryId) : null,
  productId: form.productId ? Number(form.productId) : null,
  dataType: form.dataType ?? "",
  options: Array.isArray(form.options) ? form.options : null,
  minValue:
    form.minValue === "" || form.minValue === null || form.minValue === undefined
      ? null
      : Number(form.minValue),
  maxValue:
    form.maxValue === "" || form.maxValue === null || form.maxValue === undefined
      ? null
      : Number(form.maxValue),
  unit: form.unit ?? "",
  tolerance:
    form.tolerance === "" || form.tolerance === null || form.tolerance === undefined
      ? null
      : Number(form.tolerance),
  isMandatory: Number(form.isMandatory ?? 1),
  failOnOutOfRange: Number(form.failOnOutOfRange ?? 1),
  displayOrder: Number(form.displayOrder || 0),
  isActive: Number(form.isActive ?? 1),
  _method: "PATCH",
});

const handleUpdateSubmit = async () => {
  try {
    setReloading(true);

    const payload = buildUpdatePayload(qcParaForm);

    await qcParameterService.update(qcParaForm.id, payload);

    toast.success("QC Parameter updated successfully");
    setShowUpdateModal(false);
    fetchQcpara();
  } catch (error) {
    console.error("Payload error details:", error.response?.data);
    toast.error("Failed to update QC Parameter");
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
    await fetchQcpara();
    setReloading(false);
  };

  const syncQcParametersTable = async () => {
    setTableSyncing(true);
    try {
      await fetchQcpara();
    } finally {
      setTableSyncing(false);
    }
  };

  return (
    <div className="min-w-0 w-full p-4">
       {/* CREATE FORM TOP */}
  <div className="mb-6 rounded-lg border border-slate-200 bg-dark p-4 shadow-sm">
    <QcParaForm qcParaForm={qcParaForm} setQcParaForm={setQcParaForm} />

    <div className="mt-4 flex justify-end">
      <Button
        text="Create"
        className="btn-primary"
        onClick={handleCreateSubmit}
      />
    </div>
  </div>


     <div className="flex justify-between items-center mb-4 mt-4">
        <h2 className="text-2xl font-semibold text-slate-800 dark:text-slate-100">
          QC Parameters Management
        </h2>
        <div className="flex items-center gap-2">
          {reloading && <SpinnerSquare />}
          <ReloadButton reloading={reloading} onClick={handleReload} />
        </div>
      </div>

      {print ? (
        <QcParaPrintTable data={qcpara} columns={QcParaPrintCols} />
      ) : (
        <>
          <ScmFilterBar
            title="QC Parameter Filters"
            description="Search and filter QC parameters from server-side data."
            onSearch={() => {
              hierarchy.apply();
            }}
            onReset={() => {
              hierarchy.reset();
              setFilters({ search: "", isActive: "" });
            }}
          >
            <InputField
              type="text"
              placeholder="Search by code/name/unit"
              value={filters.search}
              onChange={(event) => setFilters((prev) => ({ ...prev, search: event.target.value }))}
            />
            <SearchableSelect
              options={[
                { label: "Active", value: "1" },
                { label: "Inactive", value: "0" },
              ]}
              value={filters.isActive}
              onChange={(event) => setFilters((prev) => ({ ...prev, isActive: event.target.value }))}
              placeholder="Filter status"
            />
            <ScmProductHierarchyFields hierarchy={hierarchy} />
          </ScmFilterBar>
          {qcpara.length > 0 ? (
            <QcParaTable
              actions={actions}
              data={qcpara}
              handleAction={handleAction}
              service={qcParameterService}
              statusOptions={statusOptions}
              handleReload={handleReload}
              onSync={syncQcParametersTable}
              syncing={tableSyncing}
              syncDisabled={loading || tableSyncing}
              syncLabel="Sync QC parameters"
            />
          ) : (
            <DataNotFound />
          )}
        </>
      )}

      

      {/* UPDATE MODAL */}
      <Modal
        activeModal={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
        title="Update QC Parameter"
        className="max-w-5xl"
        labelClass="hidden"
        footerContent={
          <Button text="Update Changes" className="btn-primary" 
          onClick={handleUpdateSubmit} />
        }
      >
        <QcParaUpdateForm 
         qcParaForm={qcParaForm}
          setQcParaForm={setQcParaForm} 
        />
      </Modal>

      <StatusUpdateFrom
        selected={selected}
        setSelected={setSelected}
        service={qcParameterService}
        statusOptions={statusOptions}
        onStatusUpdated={(id, status) => {
        setQcpara(prev => prev.map(c => c.id === id ? { ...c, isActive: status } : c));        }}
        handleReload={handleReload}
      />
    </div>
  );
}