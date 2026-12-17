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
// New data table
import {
  ScmAttributionCell,
  ScmDataTable as DataTable,
  ScmSectionSyncButton,
} from "../../components/scm";
import { useSelector } from "react-redux";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import customStyles from "@/components/ui/data-table-component/CustomStyles";

// Services
import DesignationService from "@/services/DesignationService";
import DepartmentService from "@/services/DepartmentService";

// specific components
import DesignationDetails from "@/components/encaps/designations/DesignationDetails";
import UpdateDesignationModal from "@/components/encaps/designations/UpdateDesignationModal";
import DeleteDesignationDialog from "@/components/encaps/designations/DeleteDesignationDialog";
import UpdateDesignationStatus from "@/components/encaps/designations/UpdateDesignationStatus";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import ManagementWorkspace from "@/components/admin/ManagementWorkspace";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import ScmFilterBar from "@/components/scm/ScmFilterBar";
import { InputField, SearchableSelect } from "@/components/ui/FromField";
import { getErrorMessage } from "@/lib/errorEnvelope";

const DesignationIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.designation.print], user?.permissions || []);
  const printView = useDocumentPrintView("designation_summary_report", { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: "Designation Code",
      selector: (row) => row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: "8rem",
    },
    {
      name: "Name",
      selector: (row) => row?.name,
      sortable: true,
      wrap: true,
    },
    {
      name: "Department",
      selector: (row) => row?.department,
      sortable: true,
      wrap: true,
      width: "9rem",
    },
    {
      name: "Leave C Day",
      selector: (row) => row?.leaveCount,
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
        //  designation details
        const [details, setDetails] = useState(null);

        // Get details
        async function getOne(id) {
          try {
            const data = await new DesignationService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        return (
          <Renderer
            permissions={[permissions.designation.approved]}
            status={row?.status?.status}
          >
            <UpdateDesignationStatus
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
            const data = await new DesignationService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        // EffectModal is for showing details

        return (
          <div className="flex space-x-3 rtl:space-x-reverse">
            <Renderer permissions={[permissions.designation.read]}>
              <EffectModal
                title="Designation Details"
                label="Details"
                labelClass="btn-success"
                onOpen={() => getOne(id)}
              >
                <DesignationDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.designation.update]}>
              <UpdateDesignationModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.designation.delete]}>
              <DeleteDesignationDialog id={id} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // Guest list
  const [designations, setDesignations] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [lookupSyncing, setLookupSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [departments, setDepartments] = useState([]);

  async function getAll(filterName, department, page = 1, limit = 200, status = "", search = "") {
    setGetLoading(true);
    try {
      const data = await new DesignationService().getAll(
        filterName,
        department,
        page,
        limit,
        status,
        search,
      );
      setDesignations(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }
  // Helper data
  async function getSupplements() {
    try {
      const depData = await new DepartmentService().getAll();

      const deps = depData?.map((dep) => ({
        label: dep?.name,
        value: dep?.id,
      }));

      setDepartments(deps);
    } catch (err) {
      console.log(err);
    }
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
    getSupplements();
  }, []);

  const syncDesignationLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncDesignationsTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(filterName, department?.value, 1, 200, filterStatus, filterName);
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () =>
      designations?.map((deg) => ({
        ...deg,
        department: deg?.department?.name,
        action: deg?.id,
        status: {
          id: deg?.id,
          status: deg?.status,
        },
      })),
    [designations]
  );

  // Form state
  const [name, setName] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [leaveCount, setLeaveCount] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("");

  // Filtering state
  const [filterName, setFilterName] = useState("");
  const [department, setDepartment] = useState(null);
  const [filterStatus, setFilterStatus] = useState("");
  const statusOptions = useMemo(
    () => [
      { label: "Approved", value: "approved" },
      { label: "Pending", value: "pending" },
      { label: "Rejected", value: "rejected" },
    ],
    [],
  );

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
      payload.append("departmentId", departmentId);
      payload.append("leaveCount", leaveCount);
      payload.append("description", description);
      payload.append("status", status);

      const data = await new DesignationService().create(payload);

      const msg = "Designation added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setName("");
      setDepartmentId("");
      setLeaveCount("");
      setDescription("");
      setStatus("");
    } catch (err) {
      console.log(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  const totalDesignations = data.length;
  const coveredDepartments = new Set(
    data.map((designation) => designation.department).filter(Boolean),
  ).size;
  const configuredLeaveRules = data.filter(
    (designation) => designation.leaveCount !== null && designation.leaveCount !== undefined,
  ).length;

  return (
    <div className="min-w-0 w-full">
    <ManagementWorkspace
      tone="violet"
      eyebrow="Settings"
      title="Designations"
      description="Search, create, and maintain role designations from the same refreshed management shell used across the updated admin workspace."
      metrics={[
        { label: "Total Designations", value: totalDesignations },
        { label: "Departments Covered", value: coveredDepartments },
        { label: "Leave Rules Set", value: configuredLeaveRules },
      ]}
      actionSlot={
        <>
          <ScmSectionSyncButton
            onClick={syncDesignationLookups}
            syncing={lookupSyncing}
            disabled={lookupSyncing}
            label="Sync designation lookups"
          />
          <Renderer permissions={[permissions.designation.print]}>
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
          <Renderer permissions={[permissions.designation.create]}>
            <Modal
              title="Add Designation"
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
                label="Designation Name"
                placeholder="Enter Name here"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <Select
                label="Department"
                placeholder="Select Department"
                options={departments}
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                required
              />
              <Textinput
                label="Leave Count Days"
                placeholder="Enter Leave Count Days"
                type="text"
                value={leaveCount}
                onChange={(e) => setLeaveCount(e.target.value)}
                required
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
      <ScmFilterBar
        title="Designation Filters"
        description="Type and filter with searchable dropdowns using server-side results."
        onSearch={() => getAll(filterName, department?.value, 1, 200, filterStatus, filterName)}
        onReset={() => {
          setFilterName("");
          setDepartment(null);
          setFilterStatus("");
          getAll("", "", 1, 200, "", "");
        }}
      >
        <InputField
          type="text"
          placeholder="Designation name or description"
          value={filterName}
          onChange={(e) => setFilterName(e.target.value)}
        />
        <SearchableSelect
          options={departments}
          value={department?.value || ""}
          onChange={(event, selected) => setDepartment(selected || null)}
          placeholder="Select department"
        />
        <SearchableSelect
          options={statusOptions}
          value={filterStatus}
          onChange={(event) => setFilterStatus(event.target.value)}
          placeholder="Select status"
        />
      </ScmFilterBar>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="designation_summary_report"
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
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700">
            <ExportCSV data={designations} />
            <DataTable
              theme={darkMode ? "solarized" : "default"}
              title="Manage Designation"
              columns={columns}
              fixedHeader
              fixedHeaderScrollHeight="800px"
              data={data}
              paginationRowsPerPageOptions={[25, 50, 100]}
              paginationPerPage={25}
              customStyles={customStyles}
              onSync={syncDesignationsTable}
              syncing={tableSyncing}
              syncDisabled={getLoading || tableSyncing}
              syncLabel="Sync designations"
              tableKey="designation-index-v2"
              pagination
            />
          </div>
        </section>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="designation_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </ManagementWorkspace>
    </div>
  );
};
export default DesignationIndex;
