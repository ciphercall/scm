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
import DeleteUserActivity from "@/components/encaps/user-activity/DeleteUserActivity";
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
import UserActivityService from "@/services/UserActivityService";
// specific components
import { Link } from "react-router-dom";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import UserService from "@/services/UserService";
import { setUser } from "@/store/api/auth/authSlice";
//import dayjs from 'dayjs';
import QSURL from "@/services/QSURL";
import ManagementWorkspace from "@/components/admin/ManagementWorkspace";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";

const UserActivityIndex = () => {
  const authUser = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.userActivity.print], authUser?.permissions || []);
  const printView = useDocumentPrintView("user_activity_summary_report", { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: "Activity Code",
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
      wrap: true,
    },
    {
      name: "Module",
      selector: (row) => row?.module_name,
      sortable: true,
      width: "8rem",
      wrap: true,
    },
    {
      name: "Message",
      selector: (row) => row?.message,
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

  // user-activity list
  const [useractivities, setUserActivities] = useState([]);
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

  async function getAll(filterUserId, user, filterModuleName) {
    setGetLoading(true);
    try {
      const data = await new UserActivityService().getAll(
        filterUserId,
        user,
        filterModuleName,
      );
      setUserActivities(data);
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

  const syncUserActivityFilters = async () => {
    setFilterSyncing(true);
    try {
      await getSupp();
    } finally {
      setFilterSyncing(false);
    }
  };

  const syncUserActivityTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(user?.value, user?.label, filterModuleName);
    } finally {
      setTableSyncing(false);
    }
  };

  const deleteAllUserActivities = async () => {
    try {
      const res = await new UserActivityService().deleteAll();
      if (res.message === "All User Activity Deleted Successfully!") {
        toast.success("All User activities have been deleted successfully.");
        getAll();
      }
    } catch (error) {
      toast.error("Failed to delete user activities.");
      console.error(error);
    }
  };

  const data = useMemo(
    () =>
      useractivities?.map((act) => ({
        ...act,
        user: act?.user?.name,
        // action: act?.id,
        // status: {
        //   id: act?.id,
        //   status: act?.status,
        // },
      })),
    [useractivities],
  );

  // Filter states
  const [filterUserId, setFilterUserId] = useState("");
  const [user, setUser] = useState(null);
  // const [filterUserName, setFilterUserName] = useState("");
  const [filterModuleName, setFilterModuleName] = useState("");
  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  // For the delete dialog
  const [delOpen, setDelOpen] = useState(false);

  const totalActivities = data.length;
  const trackedUsers = new Set(data.map((activity) => activity.user_id).filter(Boolean)).size;
  const trackedModules = new Set(
    data.map((activity) => activity.module_name).filter(Boolean),
  ).size;

  return (
    <ManagementWorkspace
      tone="amber"
      eyebrow="User & Admin"
      title="User Activity"
      description="Audit user activity with a clearer filter, action, and results layout while preserving the existing print and bulk-delete tools."
      metrics={[
        { label: "Activity Rows", value: totalActivities },
        { label: "Users Tracked", value: trackedUsers },
        { label: "Modules Tracked", value: trackedModules },
      ]}
    >
      <section className="rounded-[28px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
        <div className="grid grid-cols-1 items-end gap-4 rounded-[24px] border border-amber-200/80 bg-amber-50/70 p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] dark:border-amber-500/20 dark:bg-amber-950/20">
          <div>
            <label
              htmlFor="user-activity-filter-user"
              className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
            >
              User
            </label>
            <ReactSelect
              inputId="user-activity-filter-user"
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
          <div>
            <label
              htmlFor="user-activity-filter-module"
              className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
            >
              Module Name
            </label>
            <input
              id="user-activity-filter-module"
              type="text"
              placeholder="Module Name"
              value={filterModuleName}
              onChange={(e) => setFilterModuleName(e.target.value)}
              className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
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
              onClick={() => getAll(user?.value, user?.label, filterModuleName)}
            >
              Search
            </Button>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-4">
          <ScmSectionSyncButton
            onClick={syncUserActivityFilters}
            syncing={filterSyncing}
            disabled={filterSyncing}
            label="Sync user-activity filters"
          />
          <Renderer permissions={[permissions.userActivity.print]}>
              <Button
                text={printView.showPrintView ? "Back to Table" : "Print Report"}
                icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
                className="btn-sm bg-success-600"
                textColor="text-black"
                onClick={printView.toggleSummaryView}
              />
          </Renderer>
          <Renderer permissions={[permissions.userActivity.delete]}>
            <DeleteUserActivity
              open={delOpen}
              setOpen={setDelOpen}
              title="Delete User Activities"
              label="Delete User Activities"
              onConfirm={deleteAllUserActivities}
              message={"Are you sure you want to delete all activity users?"}
            />
          </Renderer>
        </div>
      </section>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="user_activity_summary_report"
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
            <ExportCSV data={useractivities} />

            <DataTable
              theme={darkMode ? "solarized" : "default"}
              title="Manage User Activity"
              columns={columns}
              paginationRowsPerPageOptions={[30, 50, 100]}
              paginationPerPage={30}
              fixedHeader
              fixedHeaderScrollHeight="800px"
              data={data}
              customStyles={customStyles}
              onSync={syncUserActivityTable}
              syncing={tableSyncing}
              syncDisabled={getLoading || tableSyncing}
              syncLabel="Sync user activity"
              pagination
            />
          </div>
        </section>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="user_activity_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </ManagementWorkspace>
  );
};
export default UserActivityIndex;
