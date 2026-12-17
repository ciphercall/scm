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
import Loading from "@/components/Loading";
import Button from "@/components/ui/Button";
import Alert from "@/components/ui/Alert";
import ReactSelect from "react-select";
import { SCM_FILTER_REACT_SELECT_STYLES } from "@/components/scm/scmFilterStyles";
import Flatpickr from "react-flatpickr";
import { toast } from "react-toastify";
import Select2 from "react-select";
import EffectModal from "@/components/ui/EffectModal";
import { Link } from "react-router-dom";
// New data table
import { ScmAttributionCell, ScmDataTable as DataTable, ScmSectionSyncButton } from "@/components/scm";
import { useSelector } from "react-redux";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import customStyles from "@/components/ui/data-table-component/CustomStyles";
import DealerData from "@/components/encaps/dealers/dealer/DealerData";

// Services
import DealerService from "@/services/DealerService";

// specific components
import DeleteDealerDialog from "@/components/encaps/dealers/DeleteDealerDialog";
import UpdateDealerStatus from "@/components/encaps/dealers/UpdateDealerStatus";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import LocationService from "@/services/LocationService";
import ZoneService from "@/services/ZoneService";
import { FiRotateCw } from "react-icons/fi";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";

// Redux
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import EmployeeService from "@/services/EmployeeService";
import { getErrorMessage } from "@/lib/errorEnvelope";

const DealerIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.dealer.print], user?.permissions || []);
  const printView = useDocumentPrintView("dealer_summary_report", { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: "#",
      cell: (_, index) => index + 1,
      sortable: true,
      width: "3.5rem",
    },
    {
      name: "P Code",
      selector: (row) => row?.dealerCode,
      cell: (row) => printView.renderIdentifierButton({ ...row, code: row?.dealerCode }),
      sortable: true,
      width: "8rem",
    },
    {
      name: "P Group",
      selector: (row) => row?.dealerGroup,
      sortable: true,
      width: "7.5rem",
    },
    {
      name: "T License No",
      selector: (row) => row?.tradeLicenseNo,
      sortable: true,
      wrap: true,
      width: "9.5rem",
    },
    {
      name: "Trade Name",
      selector: (row) => row?.tradeName,
      sortable: true,
      wrap: true,
      width: "8.5rem",
    },
    // {
    //   name: "Trade Name Bn",
    //   selector: (row) => row?.tradeNameBn,
    //   sortable: true,
    //   wrap: true,
    // },
    // {
    //   name: "Contact Person",
    //   selector: (row) => row?.contactPerson,
    //   sortable: true,
    //   wrap: true,
    // },
    // {
    //   name: "Address",
    //   selector: (row) => row?.address,
    //   sortable: true,
    //   wrap: true,
    // },
    // {
    //   name: "Address Bn",
    //   selector: (row) => row?.addressBn,
    //   sortable: true,
    // },
    // {
    //   name: "Shipping Address",
    //   selector: (row) => row?.shippingAddress,
    //   sortable: true,
    //   wrap: true,
    //   width: "9rem",
    // },
    // {
    //   name: "Zone",
    //   selector: (row) => row?.zone,
    //   sortable: true,
    //   wrap: true,
    //   width: "9rem",
    // },
    // {
    //   name: "Division",
    //   selector: (row) => row?.division,
    //   sortable: true,
    //   wrap: true,
    // },
    // {
    //   name: "District",
    //   selector: (row) => row?.district,
    //   sortable: true,
    //   wrap: true,
    // },
    // {
    //   name: "Upazila",
    //   selector: (row) => row?.upazila,
    //   sortable: true,
    //   wrap: true,
    // },
    {
      name: "Phone",
      selector: (row) => row?.phone,
      sortable: true,
      wrap: true,
    },
    {
      name: "Email",
      selector: (row) => row?.email,
      sortable: true,
      wrap: true,
    },

    {
      name: "Is Due Able",
      selector: (row) => row?.isDueable,
      sortable: true,
      wrap: true,
      width: "9.5rem",
      cell: (row) => <span>{row?.isDueable ? "DuAble" : "Not DuAble"}</span>,
    },
    {
      name: "Due Limit",
      selector: (row) => row?.dueLimit,
      sortable: true,
      wrap: true,
      width: "8.5rem",
    },
    {
      name: "Op Balance",
      selector: (row) => row?.openingBalance,
      sortable: true,
      wrap: true,
      width: "8.5rem",
    },
    {
      name: "Sales Person",
      selector: (row) => row?.employeeName,
      sortable: true,
      wrap: true,
      width: "8.5rem",
    },
    // {
    //   name: "ReferenceBy",
    //   selector: (row) => row?.referenceBy,
    //   sortable: true,
    //   wrap: true,
    // },
    // {
    //   name: "Guarantor",
    //   selector: (row) => row?.guarantor,
    //   sortable: true,
    //   wrap: true,
    // },
    // {
    //   name: "Guarantor Person",
    //   selector: (row) => row?.guarantorPerson,
    //   sortable: true,
    //   wrap: true,
    // },
    {
      name: "Guarantor Check",
      selector: (row) => row?.guarantorByCheck || "N/A",
      sortable: true,
      wrap: true,
      width: "10.5rem",
    },
    // {
    //   name: "Dealer Group",
    //   selector: (row) => row?.dealerGroup,
    //   sortable: true,
    //   wrap: true,
    // },
    {
      name: "Status",
      selector: (row) => row?.status,
      cell: (row) => {
        //  Dealer details
        const [details, setDetails] = useState(null);

        // Get details
        async function getOne(id) {
          try {
            const data = await new DealerService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }
        return (
          <Renderer
            permissions={[permissions.dealer.approved]}
            status={row?.status?.status}
          >
            <UpdateDealerStatus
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
      cell: (row) => (
        <ScmAttributionCell
          record={{
            ...row,
            creator: row.creator || row.crBy,
            approver: row.approver || row.appBy,
          }}
        />
      ),
    },
    {
      name: "Action",
      selector: (row) => row?.action, // Action is id
      cell: (row) => {
        const [details, setDetails] = useState(null);

        const { id } = row;

        async function getOne(id) {
          try {
            const data = await new DealerService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }
        return (
          <div className="flex space-x-3 rtl:space-x-reverse">
            <Renderer permissions={[permissions.dealer.read]}>
              <Link to={`/dealer-details/${row?.action}`}>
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
            <Renderer permissions={[permissions.dealer.update]}>
              <Link to={`/update-dealer/${row?.action}`}>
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
            <Renderer permissions={[permissions.dealer.delete]}>
              <DeleteDealerDialog
                id={row?.action}
                onSuccess={getAll}
                name={""}
              />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // Dealer list
  const [dealers, setDealers] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [filterSyncing, setFilterSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const dispatch = useDispatch();

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [zones, setZones] = useState([]);
  const [divisions, setDivisions] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [upazilas, setUpazilas] = useState([]);

  async function getAll(
    filterDealerCode,
    filterTradeName,
    filterPhone,
    filterZone,
    filterDistrict,
    filterDealerType,
    filterDealerGroup,
    filterStatus,
  ) {
    setGetLoading(true);
    try {
      // const data = await new DealerService().getAll(
      const response = await new DealerService().getAll(
        filterDealerCode,
        filterTradeName,
        filterPhone,
        filterZone,
        filterDistrict,
        filterDealerType,
        filterDealerGroup,
        filterStatus,
      );
      //setDealers(data);
      setDealers(response.mergedData);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  // Helper data
  async function getSupplements() {
    const results = await Promise.allSettled([
      new ZoneService().getAll(),
      new LocationService().getAllDivisions(),
      new LocationService().getDistricts(),
      new LocationService().getAllUpazilas(),
      new EmployeeService().getSalesEmpList(),
    ]);

    const [zonRes, divRes, disRes, upzRes, empRes] = results;

    if (zonRes.status === "fulfilled") {
      setZones(zonRes.value?.map((zon) => ({
        label: `${zon?.zoneName}  (${zon?.zonalInCharge})`,
        value: zon?.id,
      })) || []);
    }

    if (divRes.status === "fulfilled") {
      setDivisions(divRes.value?.map((div) => ({
        label: div?.name,
        value: div?.id,
      })) || []);
    }

    if (disRes.status === "fulfilled") {
      setDistricts(disRes.value?.map((dis) => ({
        label: dis?.name,
        value: dis?.id,
      })) || []);
    }

    if (upzRes.status === "fulfilled") {
      setUpazilas(upzRes.value?.map((upz) => ({
        label: upz?.name,
        value: upz?.id,
      })) || []);
    }

    if (empRes.status === "fulfilled") {
      setEmployees(empRes.value?.map((emp) => ({
        label: `${emp?.employeeName}`,
        value: emp?.employeeId,
      })) || []);
    }
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
    getSupplements();
    dispatch(handleSidebarCollapsed(true));
    // Detect dark mode based on a CSS class or theme setting
    setIsDarkMode(
      window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches,
    );
    return () => {
      dispatch(handleSidebarCollapsed(false));
    };
  }, []);

  const data = useMemo(
    () =>
      dealers?.map((del) => ({
        ...del,

        zone: del?.zone?.zoneName,
        division: del?.division?.name,
        district: del?.district?.name,
        upazila: del?.upazila?.name,
        employeeName: del?.employeeName || "N/A",
        action: del?.id,
        status: {
          id: del?.id,
          status: del?.status,
        },
        guarantorByCheck: `${del?.guarantorByCheck?.checkNumber || "N/A"}, ${
          del?.guarantorByCheck?.bankName || "N/A"
        }`,
      })),
    [dealers],
  );

  // Form state
  const [tradeName, setTradeName] = useState("");
  const [tradeNameBn, setTradeNameBn] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [address, setAddress] = useState("");
  const [addressBn, setAddressBn] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [divisionId, setDivisionId] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [upazilaId, setUpazilaId] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [tradeLicenseNo, setTradeLicenseNo] = useState("");
  const [dealerType, setDealerType] = useState("");
  const [isDueable, setIsDueAble] = useState(false);
  const [dueLimit, setDueLimit] = useState("");
  const [referenceBy, setReferenceBy] = useState("");
  const [openingBalance, setOpeningBalance] = useState("");
  const [salesPerson, setSalesPerson] = useState("");
  const [guarantor, setGuarantor] = useState("");
  const [guarantorPerson, setGuarantorPerson] = useState("");
  const [guarantorByCheck, setGuarantorByCheck] = useState("");
  const [dealerGroup, setDealerGroup] = useState("");
  const [crBy, setCrBy] = useState("");
  const [appBy, setAppBy] = useState("");
  const [status, setStatus] = useState("");

  // Filtering state
  const [filterDealerCode, setFilterDealerCode] = useState("");
  const [filterTradeName, setFilterTradeName] = useState("");
  const [filterPhone, setFilterPhone] = useState("");
  const [filterZone, setFilterZoneId] = useState(null);
  const [filterDistrict, setFilterDistrictId] = useState(null);
  const [filterDealerType, setFilterDealerType] = useState("");
  const [filterDealerGroup, setFilterDealerGroup] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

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
      payload.append("tradeName", tradeName);
      payload.append("tradeNameBn", tradeNameBn);
      payload.append("contactPerson", contactPerson);
      payload.append("address", address);
      payload.append("addressBn", addressBn);
      payload.append("shippingAddress", shippingAddress);
      payload.append("zoneId", zoneId);
      payload.append("divisionId", divisionId);
      payload.append("districtId", districtId);
      payload.append("upazilaId", upazilaId);
      payload.append("phone", phone);
      payload.append("email", email);
      payload.append("tradeLicenseNo", tradeLicenseNo);
      payload.append("dealerType", dealerType);
      payload.append("isDueable", isDueable ? "Yes" : "No");
      payload.append("dueLimit", dueLimit);
      payload.append("referenceBy", referenceBy);
      payload.append("openingBalance", openingBalance);
      payload.append("salesPerson", salesPerson);
      payload.append("guarantor", guarantor);
      payload.append("guarantorPerson", guarantorPerson);
      payload.append("guarantorByCheck", guarantorByCheck);
      payload.append("dealerGroup", dealerGroup);
      payload.append("crBy", crBy);
      payload.append("appBy", appBy);
      payload.append("status", status);

      const data = await new DealerService().create(payload);

      const msg = "Dealer added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setTradeName("");
      setTradeNameBn("");
      setContactPerson("");
      setAddress("");
      setAddressBn("");
      setShippingAddress("");
      setZoneId("");
      setDivisionId("");
      setDistrictId("");
      setUpazilaId("");
      setPhone("");
      setEmail("");
      setTradeLicenseNo("");
      setDealerType("");
      setIsDueAble(false);
      setDueLimit("");
      setReferenceBy("");
      setOpeningBalance("");
      setSalesPerson("");
      setGuarantor("");
      setGuarantorPerson("");
      setGuarantorByCheck("");
      setDealerGroup("");
      setCrBy("");
      setAppBy("");
      setStatus("");
    } catch (err) {
      console.log(err);
      setError(
        getErrorMessage(err, "Could not save the dealer. Check the highlighted fields and try again."),
      );
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  const handleResetFilters = () => {
    // Clear all filter states
    setFilterDealerCode("");
    setFilterTradeName("");
    setFilterPhone("");
    setFilterZoneId(null);
    setFilterDistrictId(null);
    setFilterDealerType("");
    setFilterDealerGroup("");
    setFilterStatus("");
  };

  const syncDealerFilters = async () => {
    setFilterSyncing(true);
    try {
      await getSupplements();
    } finally {
      setFilterSyncing(false);
    }
  };

  const syncDealersTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(
        filterDealerCode,
        filterTradeName,
        filterPhone,
        filterZone?.value,
        filterDistrict?.value,
        filterDealerType,
        filterDealerGroup,
        filterStatus,
      );
    } finally {
      setTableSyncing(false);
    }
  };

  return (
    <div className="min-w-0 w-full">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h4>Search Partner</h4>
        <ScmSectionSyncButton
          onClick={syncDealerFilters}
          syncing={filterSyncing}
          disabled={filterSyncing}
          label="Sync partner filters"
        />
      </div>
      <div className="my-4 grid grid-cols-1 items-end gap-2 rounded-xl border-[1px] border-primary-500 p-4 shadow-neutral-400 md:grid-cols-4">
        <div>
          <label
            htmlFor="dealer-filter-code"
            className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
          >
            Partner Code
          </label>
          <input
            id="dealer-filter-code"
            type="text"
            placeholder="Partner Code"
            value={filterDealerCode}
            onChange={(e) => setFilterDealerCode(e.target.value)}
            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
          />
        </div>
        <div>
          <label
            htmlFor="dealer-filter-trade"
            className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
          >
            Trade Name
          </label>
          <input
            id="dealer-filter-trade"
            type="text"
            placeholder="Trade Name"
            value={filterTradeName}
            onChange={(e) => setFilterTradeName(e.target.value)}
            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
          />
        </div>
        <div>
          <label
            htmlFor="dealer-filter-phone"
            className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
          >
            Phone Number
          </label>
          <input
            id="dealer-filter-phone"
            type="text"
            placeholder="Phone Number"
            value={filterPhone}
            onChange={(e) => setFilterPhone(e.target.value)}
            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
          />
        </div>
        <div className="z-10">
          <label
            htmlFor="dealer-filter-zone"
            className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
          >
            Zone
          </label>
          <ReactSelect
            inputId="dealer-filter-zone"
            className="react-select"
            classNamePrefix="select"
            options={zones}
            value={filterZone}
            onChange={setFilterZoneId}
            isClearable
            styles={SCM_FILTER_REACT_SELECT_STYLES}
            menuPortalTarget={typeof document !== "undefined" ? document.body : undefined}
            menuPosition="fixed"
          />
        </div>
        <div className="z-10">
          <label
            htmlFor="dealer-filter-district"
            className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
          >
            District
          </label>
          <ReactSelect
            inputId="dealer-filter-district"
            className="react-select"
            classNamePrefix="select"
            options={districts}
            value={filterDistrict}
            onChange={setFilterDistrictId}
            isClearable
            styles={SCM_FILTER_REACT_SELECT_STYLES}
            menuPortalTarget={typeof document !== "undefined" ? document.body : undefined}
            menuPosition="fixed"
          />
        </div>
        <div>
          <label
            htmlFor="dealer-filter-type"
            className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
          >
            Partner Type
          </label>
          <select
            id="dealer-filter-type"
            value={filterDealerType}
            onChange={(e) => setFilterDealerType(e.target.value)}
            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
          >
            <option value="">All</option>
            <option value="Regular">Regular</option>
            <option value="Irregular">Irregular</option>
            <option value="Others">Others</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="dealer-filter-group"
            className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
          >
            Partner Group
          </label>
          <select
            id="dealer-filter-group"
            value={filterDealerGroup}
            onChange={(e) => setFilterDealerGroup(e.target.value)}
            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
          >
            <option value="">All</option>
            <option value="Supplier">Supplier</option>
            <option value="Customer">Customer</option>
            <option value="Transporter">Transporter</option>
            <option value="Service">Service</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="dealer-filter-status"
            className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
          >
            Status
          </label>
          <select
            id="dealer-filter-status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
          >
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        <Button
            className="btn-sm flex items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-purple-600 to-blue-500 px-5 py-2 text-sm font-medium text-white transition-all duration-150 hover:bg-gradient-to-bl focus:outline-none focus:ring-4 focus:ring-blue-300 dark:focus:ring-blue-800"
            isLoading={getLoading}
            disabled={getLoading}
            onClick={() =>
              getAll(
                filterDealerCode,
                filterTradeName,
                filterPhone,
                filterZone?.value,
                filterDistrict?.value,
                filterDealerType,
                filterDealerGroup,
                filterStatus,
              )
            }
          >
            Search
          </Button>
          {/* Reset Button */}
          <Button
            className="btn-sm flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-purple-500 via-purple-600 to-purple-700 px-5 py-2 text-sm font-medium text-white transition-all duration-150 hover:bg-gradient-to-br focus:outline-none focus:ring-4 focus:ring-purple-300 dark:focus:ring-purple-800"
            onClick={handleResetFilters}
          >
            <FiRotateCw className="text-base" />
            Reset
          </Button>
        </div>
      </div>

      <div className="my-2 flex justify-end gap-4">
        <Renderer permissions={[permissions.dealer.print]}>
          <div>
            <Button
              text={printView.showPrintView ? "Back to Table" : "Print Report"}
              icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
              className="btn-sm bg-success-600"
              textColor="text-black"
              onClick={printView.toggleSummaryView}
            />
          </div>
        </Renderer>
        <Renderer permissions={[permissions.dealer.create]}>
          <Link to="/dealer-create">
            <Button
              text={"Add Partner"}
              icon={"heroicons:plus"}
              className="btn-sm bg-primary-500"
            />
          </Link>
        </Renderer>
      </div>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="dealer_summary_report"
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
        <Card>
          <ExportCSV data={dealers} />

          <DataTable
            // Must use the name solarzied
            theme={darkMode ? "solarized" : "default"}
            title="Manage Partner"
            columns={columns}
            paginationRowsPerPageOptions={[50, 100, 150, 200]}
            paginationPerPage={50}
            // These two lines for fixed header and scroll size

            fixedHeader
            fixedHeaderScrollHeight="800px"
            data={data}
            // custom styles, imported above
            customStyles={customStyles}
            onSync={syncDealersTable}
            syncing={tableSyncing}
            syncDisabled={getLoading || tableSyncing}
            syncLabel="Sync partners table"
            tableKey="dealer-index-v2"
            expandableRows
            expandableRowsComponent={DealerData}
            pagination
          />
        </Card>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="dealer_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};
export default DealerIndex;
