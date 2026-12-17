// General imports
import React, { useState, useMemo, useEffect } from "react";
import GlobalFilter from "../table/react-tables/GlobalFilter";
import Card from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import Tooltip from "@/components/ui/Tooltip";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import Textinput from "@/components/ui/Textinput";
import Fileinput from "@/components/ui/Fileinput";
import Button from "@/components/ui/Button";
import Loading from "@/components/Loading";
import Alert from "@/components/ui/Alert";
import { toast } from "react-toastify";
import { Link } from "react-router-dom";
// New data table
import { ScmAttributionCell, ScmDataTable as DataTable, ScmSectorBadge, ScmSectionSyncButton } from "@/components/scm";
import { useSelector } from "react-redux";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import customStyles from "@/components/ui/data-table-component/CustomStyles";
import UpdateUserStatusModal from "@/components/encaps/users/UpdateUserStatusModal";
import UserService from "@/services/UserService";
import DeleteUserDialog from "@/components/encaps/users/DeleteUserDialog";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import defaultVector from "../../assets/images/avatar/no-image.svg";
import EmployeeService from "@/services/EmployeeService";
import ReactSelect from "react-select";
import { SCM_FILTER_REACT_SELECT_STYLES } from "@/components/scm/scmFilterStyles";
import CategoryService from "@/services/CategoryService";
import RoleService from "@/services/RoleService";
import SectorService from "@/services/SectorService";
import QSURL from "@/services/QSURL";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import { summarizeApprovalCapabilities } from "@/utils/approvalCapabilities";

const UserImage = ({ imageUrl }) => {
  const handleImageError = (e) => {
    // Set the src to the default vector image URL
    e.target.src = defaultVector;
  };

  return (
    <div className="inline-flex items-center">
      <img
        src={imageUrl}
        className="h-8 w-8 flex-none rounded bg-slate-600 ltr:mr-3 rtl:ml-3"
        alt="User"
        onError={handleImageError}
      />
    </div>
  );
};

const SignatureImage = ({ imageUrl }) => {
  const handleImageError = (e) => {
    // Set the src to the default vector image URL
    e.target.src = defaultVector;
  };

  return (
    <div className="inline-flex items-center">
      <img
        src={imageUrl}
        className="h-8 w-8 flex-none rounded bg-slate-600 ltr:mr-3 rtl:ml-3"
        alt="Signature"
        onError={handleImageError}
      />
    </div>
  );
};

const UsersIndex = () => {
  const authUser = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.user.print], authUser?.permissions || []);
  const printView = useDocumentPrintView("user_summary_report", { canPrint });

  const COLUMNS = [
    {
      name: "User Code",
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
      name: "Username",
      selector: (row) => row?.username,
      sortable: true,
      wrap: true,
      width: "8.5rem",
    },
    {
      name: "Image",
      selector: (row) => <UserImage imageUrl={row?.user?.image} />,
    },
    {
      name: "Email",
      selector: (row) => row?.email,
      sortable: true,
      wrap: true,
    },
    {
      name: "Sup Admin",
      selector: (row) => row?.isSuperAdmin,
      sortable: true,
      width: "8.5rem",
    },
    {
      name: "Admin",
      selector: (row) => row?.isAdmin,
      sortable: true,
    },
    {
      name: "Banned",
      selector: (row) => row?.isBanned,
      sortable: true,
    },
    {
      name: "U Type",
      selector: (row) => row?.userType,
      sortable: true,
      wrap: true,
    },
    {
      name: "Emp Name",
      selector: (row) => row?.employeeName,
      sortable: true,
      wrap: true,
      width: "8.5rem",
    },
    {
      name: "Company",
      selector: (row) => row?.company,
      sortable: true,
      width: "8.5rem",
    },
    {
      name: "Department",
      selector: (row) => row?.department,
      sortable: true,
      width: "8.5rem",
    },
    {
      name: "Designation",
      selector: (row) => row?.designation,
      sortable: true,
      width: "8.5rem",
    },
    {
      name: "Sectors",
      selector: (row) => (Array.isArray(row?.sectors) ? row.sectors.join(", ") : row?.sectors),
      sortable: true,
      wrap: true,
      width: "8.5rem",
      cell: (row) => (Array.isArray(row?.sectors) ? (
        <span className="flex flex-wrap gap-1">
          {row.sectors.map((s, i) => <ScmSectorBadge key={i} name={s} />)}
        </span>
      ) : <ScmSectorBadge name={row?.sectors} />),
    },
    {
      name: "Categories",
      selector: (row) => row?.categories,
      sortable: true,
      wrap: true,
      width: "8.5rem",
    },
    {
      name: "Roles",
      selector: (row) => row?.roles,
      sortable: true,
      wrap: true,
    },
    {
      name: "Approval Capabilities",
      selector: (row) => row?.approvalCapabilities,
      sortable: true,
      wrap: true,
      width: "18rem",
    },
    {
      name: "Signature",
      selector: (row) => (
        <SignatureImage imageUrl={row?.signatureImg?.signature} />
      ),
    },
    {
      name: "IP Address",
      selector: (row) => row?.ipAddress,
      sortable: true,
      wrap: true,
    },
    {
      name: "Note",
      selector: (row) => row?.note,
      sortable: true,
      wrap: true,
    },
    {
      name: "Status",
      selector: (row) => row?.status,
      cell: (row) => {
        const { id, status } = row?.status;

        return (
          <Renderer permissions={[permissions.user.approved]}>
            <UpdateUserStatusModal
              onOpen={() => {}}
              label={!!Number(status) ? "Active" : "Inactive"}
              details={{ id, status }}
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
      cell: (row) => (
        <ScmAttributionCell
          record={{
            creator: row.creator || row.createdBy,
            updater: row.updater || row.updatedBy,
          }}
        />
      ),
    },
    {
      name: "Action",
      selector: (row) => row?.action, // Action is id
      cell: (row) => {
        //const id = row.cell.value;
        const { id } = row;
        return (
          <div className="flex space-x-3 rtl:space-x-reverse">
            <Renderer permissions={[permissions.user.read]}>
              <Link to={`/user-details/${id}`}>
                <Tooltip
                  content="View"
                  placement="top"
                  arrow
                  animation="shift-away"
                  theme="success"
                >
                  <button type="button" className={`action-btn bg-success-600`}>
                    <Icon icon="heroicons:eye" />
                  </button>
                </Tooltip>
              </Link>
            </Renderer>
            <Renderer permissions={[permissions?.user.update]}>
              <Link to={`/update-user/${id}`}>
                <Tooltip
                  content="Update"
                  placement="top"
                  arrow
                  animation="shift-away"
                  theme="warning"
                >
                  <button type="button" className={`action-btn bg-warning-600`}>
                    <Icon icon="heroicons:pencil-square" />
                  </button>
                </Tooltip>
              </Link>
            </Renderer>

            <Renderer permissions={[permissions.user.delete]}>
              <DeleteUserDialog id={id} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));
  const columns = useMemo(() => COLUMNS, [printView]);

  const [users, setUsers] = useState([]);

  const [getLoading, setGetLoading] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  //option state
  // Options states
  const [roles, setRoles] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [categories, setCategories] = useState([]);

  const [selectedRoles, setSelectedRoles] = useState([]);
  const [selectedSectors, setSelectedSectors] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [selectedCategories, setSelectedCategories] = useState([]);
  // Filtering state
  const [filterUserName, setFilterUserName] = useState("");
  const [filterEmail, setFilterEmail] = useState("");
  const [filterEmployee, setFilterEmployee] = useState(null);
  const [filterSyncing, setFilterSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  async function getAll(filterUserName, filterEmail, filterEmployee) {
    setGetLoading(true);
    setError('');
    try {
      const list = await new UserService().getAll(
        filterUserName,
        filterEmail,
        filterEmployee?.value ?? filterEmployee,
      );
      setUsers(list);
    } catch (err) {
      console.log(err);
      const message =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        'Failed to load users.';
      setError(message);
    }
    setGetLoading(false);
  }

  async function getSupplements() {
    const results = await Promise.allSettled([
      new SectorService().options(),
      new RoleService().options(),
      new EmployeeService().getSalesEmpList(),
      new CategoryService().options(),
    ]);

    const [secRes, roleRes, empRes, catRes] = results;

    if (empRes.status === "fulfilled") {
      setEmployees(empRes.value?.map((emp) => ({
        label: `${emp?.employeeName}`,
        value: emp?.employeeId,
      })) || []);
    }

    if (roleRes.status === "fulfilled") {
      setRoles(roleRes.value);
    }

    if (secRes.status === "fulfilled") {
      setSectors(secRes.value);
    }

    if (catRes.status === "fulfilled") {
      setCategories(catRes.value);
    }
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
    getSupplements();
  }, []);

  const syncUserFilters = async () => {
    setFilterSyncing(true);
    try {
      await getSupplements();
    } finally {
      setFilterSyncing(false);
    }
  };

  const syncUsersTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(filterUserName, filterEmail, filterEmployee?.value);
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () =>
      users?.map((user) => ({
        id: user?.id,
        name: user?.name,
        username: user?.username,
        email: user?.email,
        isSuperAdmin: !!Number(user?.isSuperAdmin) ? "Yes" : "No",
        isAdmin: !!Number(user?.isAdmin) ? "Yes" : "No",
        isBanned: !!Number(user?.isBanned) ? "Yes" : "No",
        userType: user?.employeeId ? "Employee" : "System Administrator",
        employeeName: user?.employeeName || "N/A",
        company: user?.employee?.company?.name || "N/A",
        department: user?.employee?.department?.name || "N/A",
        designation: user?.employee?.designation?.name || "N/A",
        sectors:
          user?.sectors?.map((sector) => sector?.name).join(", ") || "N/A",
        categories:
          user?.categories?.map((category) => category?.name).join(", ") ||
          "N/A",
        roles: user?.roles?.map((role) => role?.roleName).join(", ") || "N/A",
        approvalCapabilities: summarizeApprovalCapabilities(user?.effectiveApprovalCapabilities || []),
        user: {
          image: user?.image,
        },
        signatureImg: {
          signature: user?.signature,
        },
        ipAddress: user?.ipAddress,
        note: user?.note,
        creator: user?.creator,
        updater: user?.updater,
        createdBy: user?.createdBy,
        updatedBy: user?.updatedBy,
        status: {
          id: user?.id,
          status: user?.status,
        },
        action: user?.id,
      })),
    [users],
  );

  const totalUsers = data.length;
  const activeUsers = data.filter((user) => Number(user?.status?.status)).length;
  const bannedUsers = data.filter((user) => user.isBanned === "Yes").length;
  const systemAdmins = data.filter((user) => user.userType === "System Administrator").length;

  return (
    <div className="min-w-0 w-full space-y-6 p-6">
      <section className="rounded-[30px] border border-slate-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(34,197,94,0.18),_transparent_28%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.95))] p-6 shadow-[0_24px_70px_-46px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-[radial-gradient(circle_at_top_left,_rgba(34,197,94,0.12),_transparent_24%),linear-gradient(135deg,_rgba(15,23,42,0.97),_rgba(30,41,59,0.94))]">
        <div className="inline-flex rounded-full bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900/80 dark:text-emerald-300 dark:ring-slate-700/70">
          User & Admin
        </div>
        <h1 className="mt-4 text-3xl font-black tracking-tight text-slate-900 dark:text-white">
          Users
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600 dark:text-slate-300">
          This view keeps the current user search flow, but the surrounding layout is refreshed so the page no longer feels like an older isolated admin grid.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-white/80 bg-white/85 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/80">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Total Users</div>
            <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{totalUsers}</div>
          </div>
          <div className="rounded-2xl border border-white/80 bg-white/85 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/80">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Active</div>
            <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{activeUsers}</div>
          </div>
          <div className="rounded-2xl border border-white/80 bg-white/85 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/80">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Banned</div>
            <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{bannedUsers}</div>
          </div>
          <div className="rounded-2xl border border-white/80 bg-white/85 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/80">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">System Admins</div>
            <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{systemAdmins}</div>
          </div>
        </div>
      </section>

      {!!error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      <section className="rounded-[28px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
        <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Directory Search</div>
            <h2 className="mt-1 text-xl font-black tracking-tight text-slate-900 dark:text-white">Search users</h2>
          </div>
          <div className="flex flex-wrap gap-3 xl:justify-end">
            <ScmSectionSyncButton
              onClick={syncUserFilters}
              syncing={filterSyncing}
              disabled={filterSyncing}
              label="Sync user filters"
            />
            <Renderer permissions={[permissions.user.print]}>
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
            <Renderer permissions={[permissions.user.create]}>
              <Link to="/create-user">
                <Button
                  text={"add user"}
                  icon={"heroicons:plus"}
                  className="btn-sm bg-primary-500"
                />
              </Link>
            </Renderer>
          </div>
        </div>

        <div className="grid grid-cols-1 items-end gap-3 rounded-[24px] border border-emerald-500/15 bg-[linear-gradient(135deg,rgba(16,185,129,0.08),rgba(255,255,255,0.98))] p-4 shadow-sm md:grid-cols-3 dark:border-emerald-500/10 dark:bg-[linear-gradient(135deg,rgba(15,23,42,0.96),rgba(17,24,39,0.92))]">
          <div>
            <label
              htmlFor="users-filter-name"
              className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
            >
              User Name
            </label>
            <input
              id="users-filter-name"
              type="text"
              placeholder="User Name"
              value={filterUserName}
              onChange={(e) => setFilterUserName(e.target.value)}
              className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
            />
          </div>
          <div>
            <label
              htmlFor="users-filter-email"
              className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
            >
              Email
            </label>
            <input
              id="users-filter-email"
              type="text"
              placeholder="Email"
              value={filterEmail}
              onChange={(e) => setFilterEmail(e.target.value)}
              className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
            />
          </div>
          <div>
            <label
              htmlFor="users-filter-employee"
              className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
            >
              Employee
            </label>
            <ReactSelect
              inputId="users-filter-employee"
              className="react-select"
              classNamePrefix="select"
              options={employees}
              value={filterEmployee}
              onChange={setFilterEmployee}
              isClearable
              styles={SCM_FILTER_REACT_SELECT_STYLES}
              menuPortalTarget={typeof document !== "undefined" ? document.body : undefined}
              menuPosition="fixed"
            />
          </div>
          <div className="md:col-span-3 flex flex-wrap items-center gap-3">
            <Button
              className="btn btn-primary btn-sm"
              isLoading={getLoading}
              disabled={getLoading}
              onClick={() => getAll(filterUserName, filterEmail, filterEmployee?.value)}
            >
              Search
            </Button>
            <Button
              className="btn btn-outline-secondary btn-sm"
              onClick={() => {
                setFilterUserName("");
                setFilterEmail("");
                setFilterEmployee(null);
                getAll();
              }}
            >
              Reset
            </Button>
          </div>
        </div>
      </section>

      <section className="rounded-[28px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
        {printView.showPrintView ? (
          <DocumentPdfViewerPanel
            documentType="user_summary_report"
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
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700">
            <ExportCSV data={users} />
            <DataTable
              theme={darkMode ? "solarized" : "default"}
              title="Manage Users"
              columns={columns}
              paginationRowsPerPageOptions={[30, 50, 100]}
              paginationPerPage={30}
              fixedHeader
              fixedHeaderScrollHeight="800px"
              data={data}
              customStyles={customStyles}
              onSync={syncUsersTable}
              syncing={tableSyncing}
              syncDisabled={getLoading || tableSyncing}
              syncLabel="Sync users table"
              tableKey="users-index-v2"
              pagination
              highlightOnHover
            />
          </div>
        )}
      </section>

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="user_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};

export default UsersIndex;
