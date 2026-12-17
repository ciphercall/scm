// General imports
import React, { useState, useMemo, useEffect, Suspense } from "react";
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
import ReactSelect from "react-select";
import { SCM_FILTER_REACT_SELECT_STYLES } from "@/components/scm/scmFilterStyles";
import { toast } from "react-toastify";
import EffectModal from "@/components/ui/EffectModal";
// New data table
import { ScmDataTable as DataTable, ScmSectionSyncButton } from "@/components/scm";
import { useSelector } from "react-redux";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import customStyles from "@/components/ui/data-table-component/CustomStyles";
// Services
import LogActivityService from "@/services/LogActivityService";

// specific components
import { Link } from "react-router-dom";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import UserService from "@/services/UserService";
import { setUser } from "@/store/api/auth/authSlice";
import DeleteLogActivity from "@/components/encaps/log-activity/DeleteLogActivity";
//import dayjs from 'dayjs';
import QSURL from "@/services/QSURL";
import ManagementWorkspace from "@/components/admin/ManagementWorkspace";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";

const LogActivityIndex = () => {
  const authUser = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.logActivity.print], authUser?.permissions || []);
  const printView = useDocumentPrintView("log_activity_summary_report", { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: "Log Code",
      selector: (row) => row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: "8rem",
    },
    {
      name: "U Id",
      selector: (row) => row?.user_id,
      sortable: true,
      width: "5rem",
    },
    {
      name: "User Name",
      selector: (row) => row?.user_name,
      sortable: true,
      width: "8rem",
    },
    {
      name: "Subject",
      selector: (row) => row?.subject,
      sortable: true,
      width: "9rem",
    },
    {
      name: "Url",
      selector: (row) => row?.url,
      sortable: true,
      width: "10rem",
      wrap: true,
    },
    {
      name: "Method",
      selector: (row) => row?.method,
      sortable: true,
      width: "7rem",
    },
    {
      name: "IP",
      selector: (row) => row?.ip,
      sortable: true,
      width: "7rem",
    },
    {
      name: "Agent",
      selector: (row) => row?.agent,
      sortable: true,
      width: "10rem",
      wrap: true,
    },
    {
      name: "Latitude",
      selector: (row) => row?.latitude,
      sortable: true,
      width: "10rem",
      wrap: true,
    },
    {
      name: "Longitude",
      selector: (row) => row?.longitude,
      sortable: true,
      width: "10rem",
      wrap: true,
    },
    {
      name: "Created At",
      selector: (row) => row?.created_at,
      sortable: true,
    },
    {
      name: "Updated At",
      selector: (row) => row?.updated_at,
      sortable: true,
    },
  ]?.map((item) => ({ ...item, center: true }));
  const columns = useMemo(() => COLUMNS, [printView]);

  // log-activity list
  const [logactivities, setLogActivities] = useState([]);
  const [getLoading, setGetLoading] = useState(false);
  const [filterSyncing, setFilterSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  // Supplementary state vars
  const [users, setUsers] = useState([]);

  async function getSupp() {
    try {
      const userOpts = await new UserService().options();
      setUsers(userOpts);
    } catch (err) {
      console.log(err);
    }
  }

  async function getAll(filterUserId, filterUserName) {
    setGetLoading(true);
    try {
      const data = await new LogActivityService().getAll(
        filterUserId,
        filterUserName,
      );
      setLogActivities(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
    getSupp();
  }, []);

  const syncLogFilters = async () => {
    setFilterSyncing(true);
    try {
      await getSupp();
    } finally {
      setFilterSyncing(false);
    }
  };

  const syncLogTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(user?.value, user?.label);
    } finally {
      setTableSyncing(false);
    }
  };

  const deleteAllLogActivities = async () => {
    try {
      const res = await new LogActivityService().deleteAll();
      if (res.message === "All Log Activity Deleted Successfully!") {
        toast.success("All log activities have been deleted successfully.");
        getAll();
      }
    } catch (error) {
      toast.error("Failed to delete log activities.");
      console.error(error);
    }
  };

  const data = useMemo(
    () =>
      logactivities?.map((logact) => ({
        ...logact,
        user: logact?.user?.name,
        // action: act?.id,
        // status: {
        //   id: act?.id,
        //   status: act?.status,
        // },
      })),
    [logactivities],
  );

  // Filter states
  const [user, setUser] = useState(null);
  const [filterUserId, setFilterUserId] = useState("");
  const [filterUserName, setFilterUserName] = useState("");
  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  // For the delete dialog
  const [delOpen, setDelOpen] = useState(false);

  const totalLogs = data.length;
  const trackedUsers = new Set(data.map((log) => log.user_id).filter(Boolean)).size;
  const httpMethods = new Set(data.map((log) => log.method).filter(Boolean)).size;

  return (
    <ManagementWorkspace
      tone="sky"
      eyebrow="User & Admin"
      title="Log Activity"
      description="Review request logs in a clearer audit workspace with the existing print and purge actions kept accessible above the table."
      metrics={[
        { label: "Log Rows", value: totalLogs },
        { label: "Users Tracked", value: trackedUsers },
        { label: "HTTP Methods", value: httpMethods },
      ]}
    >
      <section className="rounded-[28px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
        <div className="grid grid-cols-1 items-end gap-4 rounded-[24px] border border-sky-200/80 bg-sky-50/70 p-5 md:grid-cols-[minmax(0,1fr)_auto] dark:border-sky-500/20 dark:bg-sky-950/20">
          <div>
            <label
              htmlFor="log-activity-filter-user"
              className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
            >
              User
            </label>
            <ReactSelect
              inputId="log-activity-filter-user"
              className="react-select"
              classNamePrefix="select"
              options={users}
              value={user}
              onChange={setUser}
              isClearable
              styles={SCM_FILTER_REACT_SELECT_STYLES}
              menuPortalTarget={typeof document !== "undefined" ? document.body : undefined}
              menuPosition="fixed"
            />
          </div>

          <div className="flex items-end">
            {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        <Button
              className="btn btn-primary btn-sm"
              isLoading={getLoading}
              disabled={getLoading}
              onClick={() => getAll(user?.value, user?.label)}
            >
              Search
            </Button>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-4">
          <ScmSectionSyncButton
            onClick={syncLogFilters}
            syncing={filterSyncing}
            disabled={filterSyncing}
            label="Sync log filters"
          />
          <Renderer permissions={[permissions.logActivity.print]}>
              <Button
                text={printView.showPrintView ? "Back to Table" : "Print Report"}
                icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
                className="btn-sm bg-success-600"
                textColor="text-black"
                onClick={printView.toggleSummaryView}
              />
          </Renderer>
          <Renderer permissions={[permissions.logActivity.delete]}>
            <DeleteLogActivity
              open={delOpen}
              setOpen={setDelOpen}
              title="Delete Log Activities"
              label="Delete Log Activities"
              onConfirm={deleteAllLogActivities}
              message={"Are you sure you want to delete all activity logs?"}
            />
          </Renderer>
        </div>
      </section>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="log_activity_summary_report"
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
            <ExportCSV data={logactivities} />

            <DataTable
              theme={darkMode ? "solarized" : "default"}
              title="Manage Log Activity"
              columns={columns}
              paginationRowsPerPageOptions={[30, 50, 100]}
              paginationPerPage={30}
              fixedHeader
              fixedHeaderScrollHeight="800px"
              data={data}
              customStyles={customStyles}
              onSync={syncLogTable}
              syncing={tableSyncing}
              syncDisabled={getLoading || tableSyncing}
              syncLabel="Sync log activity"
              pagination
            />
          </div>
        </section>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="log_activity_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </ManagementWorkspace>
  );
};
export default LogActivityIndex;
