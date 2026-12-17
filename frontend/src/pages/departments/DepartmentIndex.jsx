// General imports
import React, { useState, useMemo, useEffect } from "react";
import Card from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import Tooltip from "@/components/ui/Tooltip";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import Textinput from "@/components/ui/Textinput";
import Fileinput from "@/components/ui/Fileinput";
import Checkbox from "@/components/ui/Checkbox";
import Button from "@/components/ui/Button";
import Loading from "@/components/Loading";
import Alert from "@/components/ui/Alert";
import { toast } from "react-toastify";
import EffectModal from "@/components/ui/EffectModal";
import ManagementWorkspace from "@/components/admin/ManagementWorkspace";

// New data table
import {
  ScmAttributionCell,
  ScmDataTable as DataTable,
} from "../../components/scm";
import { useSelector } from "react-redux";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import customStyles from "@/components/ui/data-table-component/CustomStyles";

// Services
import DepartmentService from "@/services/DepartmentService";

// specific components
import UpdateDepartmentModal from "@/components/encaps/departments/UpdateDepartmentModal";
import DeleteDepartmentDialog from "@/components/encaps/departments/DeleteDepartmentDialog";
import DepartmentDetails from "@/components/encaps/departments/DepartmentDetails";
import UpdateDepartmentStatus from "@/components/encaps/departments/UpdateDepartmentStatus";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import ScmFilterBar from "@/components/scm/ScmFilterBar";
import { InputField, SearchableSelect } from "@/components/ui/FromField";
import { getErrorMessage } from "@/lib/errorEnvelope";

const DepartmentIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.department.print], user?.permissions || []);
  const printView = useDocumentPrintView("department_summary_report", { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: "Department Code",
      selector: (row) => row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: "8rem",
    },
    {
      name: "Department Name",
      selector: (row) => row?.name,
      sortable: true,
      wrap: true,
    },
    {
      name: "Location",
      selector: (row) => row?.depLocation,
      sortable: true,
      wrap: true,
    },
    {
      name: "Description",
      selector: (row) => row?.description,
      sortable: true,
      wrap: true,
    },
    {
      name: "Status",
      selector: (row) => row?.status,
      cell: (row) => {
        //  department details
        const [details, setDetails] = useState(null);

        // Get details
        async function getOne(id) {
          try {
            const data = await new DepartmentService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        return (
          <Renderer
            permissions={[permissions.department.approved]}
            status={row?.status?.status}
          >
            <UpdateDepartmentStatus
              onOpen={() => getOne(row?.status?.id)}
              label={row?.status?.status}
              details={details}
              onSuccess={getAll}
            />
          </Renderer>
        );
      },
    },
    {
      id: "attribution",
      name: "Attribution",
      sortable: false,
      grow: 0,
      minWidth: "160px",
      style: { overflow: "hidden" },
      cell: (row) => <ScmAttributionCell record={row} />,
    },
    {
      name: "Action",
      selector: (row) => row?.action, // Action is id
      cell: (row) => {
        const [details, setDetails] = useState(null);

        const { id } = row;

        async function getOne(id) {
          try {
            const data = await new DepartmentService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }
        // EffectModal is for showing details
        return (
          <div className="flex space-x-3 rtl:space-x-reverse">
            <Renderer permissions={[permissions.department.read]}>
              <EffectModal
                title="Department Details"
                label="Details"
                labelClass="btn-success"
                onOpen={() => getOne(id)}
              >
                <DepartmentDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.department.update]}>
              <UpdateDepartmentModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.department.delete]}>
              <DeleteDepartmentDialog id={id} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map(item => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // Sector list
  const [departments, setDepartments] = useState([]);
  const [draftFilters, setDraftFilters] = useState({ search: "", status: "" });
  const [appliedFilters, setAppliedFilters] = useState({ search: "", status: "" });
  const statusOptions = useMemo(
    () => [
      { label: "Approved", value: "approved" },
      { label: "Pending", value: "pending" },
      { label: "Rejected", value: "rejected" },
    ],
    [],
  );

  const [getLoading, setGetLoading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  async function getAll(filters = appliedFilters) {
    setGetLoading(true);
    try {
      const data = await new DepartmentService().getAll(filters);
      setDepartments(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  // Runs once, to get data
  useEffect(() => {
    getAll(appliedFilters);
  }, []);

  const syncDepartmentsTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(appliedFilters);
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () =>
      departments?.map((dep) => ({
        ...dep,
        action: dep?.id,
        status: {
          id: dep?.id,
          status: dep?.status,
        },
      })),
    [departments]
  );

  // Form state
  const [name, setName] = useState("");
  const [depLocation, setDepLocation] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("");

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  async function handleCreate(e) {
    e.preventDefault();

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      const payload = new FormData();
      payload.append("name", name);
      payload.append("depLocation", depLocation);
      payload.append("description", description);
      payload.append("status", status);

      const data = await new DepartmentService().create(payload);

      const msg = "Department added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setName("");
      setDepLocation("");
      setDescription("");
      setStatus("");
    } catch (err) {
      console.log(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  const totalDepartments = data.length;
  const activeDepartments = data.filter(
    (department) =>
      String(department.status?.status || department.status || "").toLowerCase() ===
      "active",
  ).length;
  const locatedDepartments = data.filter(
    (department) => !!department.depLocation,
  ).length;

  return (
    <div className="min-w-0 w-full">
    <ManagementWorkspace
      tone="amber"
      eyebrow="Settings"
      title="Departments"
      description="Keep department locations, descriptions, and status management inside a cleaner workspace shell while preserving the current modal workflow."
      metrics={[
        { label: "Total Departments", value: totalDepartments },
        { label: "Active", value: activeDepartments },
        { label: "With Location", value: locatedDepartments },
      ]}
      actionSlot={
        <>
          <Renderer permissions={[permissions.department.print]}>
            {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        <Button
              text={printView.showPrintView ? "Back to Table" : "Print Report"}
              icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
              className="btn-sm bg-success-600"
              textColor="text-black"
              onClick={printView.toggleSummaryView}
            />
          </Renderer>
          <Renderer permissions={[permissions.department.create]}>
            <Modal
              title="Add Department"
              label="Add"
              className="max-w-xl"
              themeClass="bg-primary-500"
              activeModal={showCreateModal}
              setActiveModal={() => setShowCreateModal(true)}
              onClose={() => setShowCreateModal(false)}
            >
              <form
                className="text-base text-slate-600 dark:text-slate-300"
                onSubmit={handleCreate}
              >
              <Textinput
                label="Name"
                placeholder="Enter Name here"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <Textinput
                label="Department Location"
                placeholder="Enter Department Location"
                type="text"
                value={depLocation}
                onChange={(e) => setDepLocation(e.target.value)}
              />
              <Textarea
                label="Description"
                placeholder="Description Details here"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              {success ? (
                <Alert label={success} className="alert-success my-2" />
              ) : null}
              {error ? (
                <Alert label={error} className="alert-danger my-2" />
              ) : null}

              <div className="flex justify-end">
                <Button
                  className="my-2 btn-primary"
                  type="submit"
                  isLoading={loading}
                >
                  Create
                </Button>
              </div>
            </form>
            </Modal>
          </Renderer>
        </>
      }
    >
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="department_summary_report"
          rows={data}
          printRecord={printView.generatedPrintRecord}
          loading={printView.printLoading}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(data, {
              orientation: printView.printOrientation,
            })
          }
        />
      ) : getLoading ? (
        <Loading />
      ) : (
        <section className="rounded-[28px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
          <ScmFilterBar
            title="Department Filters"
            description="Use search and status filters, executed on the server."
            onSearch={() => {
              setAppliedFilters(draftFilters);
              getAll(draftFilters);
            }}
            onReset={() => {
              const reset = { search: "", status: "" };
              setDraftFilters(reset);
              setAppliedFilters(reset);
              getAll(reset);
            }}
          >
            <InputField
              type="text"
              placeholder="Search by name/location/description"
              value={draftFilters.search}
              onChange={(event) =>
                setDraftFilters((prev) => ({ ...prev, search: event.target.value }))
              }
            />
            <SearchableSelect
              options={statusOptions}
              value={draftFilters.status}
              onChange={(event) =>
                setDraftFilters((prev) => ({ ...prev, status: event.target.value }))
              }
              placeholder="Select status"
            />
          </ScmFilterBar>
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700">
            <ExportCSV data={departments} />
            <DataTable
              theme={darkMode ? "solarized" : "default"}
              title="Manage Department"
              columns={columns}
              fixedHeader
              fixedHeaderScrollHeight="800px"
              data={data}
              paginationRowsPerPageOptions={[25, 50, 100]}
              paginationPerPage={25}
              customStyles={customStyles}
              onSync={syncDepartmentsTable}
              syncing={tableSyncing}
              syncDisabled={getLoading || tableSyncing}
              syncLabel="Sync departments table"
              tableKey="department-index-v2"
              pagination
            />
          </div>
        </section>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="department_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </ManagementWorkspace>
    </div>
  );
};
export default DepartmentIndex;
