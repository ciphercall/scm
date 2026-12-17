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
import Button from "@/components/ui/Button";
import Loading from "@/components/Loading";
import Alert from "@/components/ui/Alert";
import Checkbox from "@/components/ui/Checkbox";
import { toast } from "react-toastify";
import EffectModal from "@/components/ui/EffectModal";
import dayjs from "dayjs";
import Select2 from "react-select";
// New data table
import { ScmDataTable as DataTable } from "@/components/scm";
import { useSelector } from "react-redux";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import customStyles from "@/components/ui/data-table-component/CustomStyles";

// Services
//specific
import DeleteDriverDialog from "@/components/encaps/drivers/DeleteDriverDialog";
import DriverDetails from "@/components/encaps/drivers/DriverDetails";
import UpdateDriverModal from "@/components/encaps/drivers/UpdateDriverModal";
import UpdateDriverStatus from "@/components/encaps/drivers/UpdateDriverStatus";

import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import DriverService from "@/services/DriverService";
import EmployeeService from "@/services/EmployeeService";
import { getErrorMessage } from "@/lib/errorEnvelope";

function toBool(v) {
  if (v === true || v === 1 || v === "1") return true;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    return s === "yes" || s === "true";
  }
  return false; // "0", 0, false, null, undefined => false
}

function toYN(v) {
  return toBool(v) ? "Yes" : "No";
}

const DriverIndex = () => {
  // top-level states
  const [employees, setEmployees] = useState([]);

  const employeeMap = useMemo(() => {
    const m = {};
    for (const e of employees) m[e.value] = e.label;
    return m;
  }, [employees]);

  // Columns for showing data
  const COLUMNS = [
    {
      name: "ID",
      selector: (row) => row?.id,
      sortable: true,
      width: "4.5rem",
    },
    {
      name: "Name",
      selector: (row) => row?.name,
      sortable: true,
    },
    {
      name: "Phone",
      selector: (row) => row?.phone,
      sortable: true,
    },
    {
      name: "License No",
      selector: (row) => row?.licenseNo,
      sortable: true,
    },
    {
      name: "License Date",
      cell: (row) => (
        <div>
          <span className="text-purple-700 dark:text-purple-400">
            Issue:{" "}
            {row?.licenseIssueDate
              ? dayjs(row.licenseIssueDate).format("MMMM D, YYYY")
              : "—"}
          </span>
          <br />
          <span className="text-green-700 dark:text-green-400">
            Expiry:{" "}
            {row?.licenseExpiryDate
              ? dayjs(row.licenseExpiryDate).format("MMMM D, YYYY")
              : "—"}
          </span>
        </div>
      ),
      sortable: true,
      wrap: true,
      width: "11rem",
    },
    {
      name: "Is Our Employee",
      selector: (row) => row?.isOurEmployee,
      sortable: true,
    },
    {
      name: "Employee",
      selector: (row) => row?.employeeName,
      sortable: true,
      wrap: true,
      width: "10.5rem",
    },
    {
      name: "Address",
      selector: (row) => row?.address,
      sortable: true,
      wrap: true,
    },
    {
      name: "Blood Group",
      selector: (row) => row?.bloodGroup,
      sortable: true,
    },
    {
      name: "Remarks",
      selector: (row) => row?.remarks,
      sortable: true,
      wrap: true,
    },
    {
      name: "Status",
      selector: (row) => row?.status,
      cell: (row) => {
        //  driver details
        const [details, setDetails] = useState(null);

        // Get details
        async function getOne(id) {
          try {
            const data = await new DriverService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }
        return (
          <Renderer
            permissions={[permissions.chicksDriver.approved]}
            status={row?.status?.status}
          >
            <UpdateDriverStatus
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
      name: "Action",
      selector: (row) => row?.action, // Assume action logic remains same
      cell: (row) => {
        const [details, setDetails] = useState(null);
        const { id } = row;

        async function getOne(id) {
          try {
            const data = await new DriverService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        return (
          <div className="flex space-x-3 rtl:space-x-reverse">
            <Renderer permissions={[permissions.chicksDriver.read]}>
              <EffectModal
                title="Driver Details"
                label="Details"
                className="max-w-4xl"
                labelClass="btn-success"
                onOpen={() => getOne(id)}
              >
                <DriverDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.chicksDriver.update]}>
              <UpdateDriverModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.chicksDriver.delete]}>
              <DeleteDriverDialog id={id} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // driver list
  const [drivers, setDrivers] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [supLoading, setSupLoading] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new DriverService().getAll();
      setDrivers(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
  }, []);

  const syncDriversTable = async () => {
    setTableSyncing(true);
    try {
      await getAll();
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () =>
      drivers?.map((dr) => ({
        ...dr,
        // Human readable:
        //isOurEmployee: dr?.isOurEmployee ? "Yes" : "No",
        isOurEmployee: toYN(dr?.isOurEmployee),
        // employeeId -> name
        employeeName: dr?.employeeId ? employeeMap[dr.employeeId] || "—" : "—",

        action: dr?.id,
        status: { id: dr?.id, status: dr?.status },
      })),
    [drivers, employeeMap],
  );

  // Form state
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [isOurEmployee, setIsOurEmployee] = useState(false);
  const [employeeId, setEmployeeId] = useState(null);
  const [licenseNo, setLicenseNo] = useState("");
  const [licenseIssueDate, setLicenseIssueDate] = useState("");
  const [licenseExpiryDate, setLicenseExpiryDate] = useState("");
  const [address, setAddress] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [remarks, setRemarks] = useState("");
  const [status, setStatus] = useState("");

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  // useEffect(() => {
  //   async function fetchEmployees() {
  //     try {
  //       const data = await new EmployeeService().getSalesEmpList();
  //       setEmployees(
  //         data.map((emp) => ({
  //           value: emp.id,
  //           label: `${emp.employeeName}`,
  //         })),
  //       );
  //     } catch (err) {
  //       console.log(err);
  //     }
  //   }
  //   fetchEmployees();
  // }, []);

  useEffect(() => {
    async function fetchEmployees() {
      try {
        const employees = await new EmployeeService().getSalesEmpList();
        console.log("Employees fetched:", employees);
        // ✅ only "Production Farm" employee
        const prodFarmEmployees = (employees || []).filter(
          (emp) =>
            String(emp?.departmentName || "")
              .trim()
              .toLowerCase() === "production farm",
        );
        setEmployees(
          prodFarmEmployees.map((emp) => ({
            label: `${emp?.employeeName}`,
            value: emp.id,
          })),
        );
      } catch (err) {
        console.log(err);
      }
    }
    fetchEmployees();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      const payload = new FormData();
      payload.append("name", name);
      payload.append("phone", phone);
      // payload.append("isOurEmployee", isOurEmployee);
      // payload.append("employeeId", employeeId);
      payload.append("isOurEmployee", isOurEmployee ? "Yes" : "No");
      payload.append(
        "employeeId",
        isOurEmployee && employeeId ? String(employeeId) : "",
      );
      payload.append("licenseNo", licenseNo);
      payload.append("licenseIssueDate", licenseIssueDate);
      payload.append("licenseExpiryDate", licenseExpiryDate);
      payload.append("address", address);
      payload.append("bloodGroup", bloodGroup);
      payload.append("remarks", remarks);
      payload.append("status", status);

      const data = await new DriverService().create(payload);

      const msg = "Driver Added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      // Clear form
      setName("");
      setPhone("");
      setIsOurEmployee("");
      setEmployeeId("");
      setLicenseNo("");
      setLicenseIssueDate("");
      setLicenseExpiryDate("");
      setAddress("");
      setBloodGroup("");
      setRemarks("");
      setStatus("");
    } catch (err) {
      console.log(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  return (
    <div>
      <h4>Driver</h4>
      <div className="my-2 flex justify-end">
        <Renderer permissions={[permissions.chicksDriver.create]}>
          <Modal
            title="Add Driver"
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
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Textinput
                  label="Name"
                  placeholder="Enter name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
                <Textinput
                  label="Phone"
                  placeholder="Enter phone number"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
                {/* <Checkbox
                  label="Is Our Employee"
                  type="checkbox"
                  value={isOurEmployee}
                  checked={isOurEmployee}
                  onChange={() => setIsOurEmployee(!isOurEmployee)}
                  activeClass="outline-1 outline-primary-500 bg-primary-500"
                /> */}
                <label className="mt-6 inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isOurEmployee}
                    onChange={() => setIsOurEmployee(!isOurEmployee)}
                    className="h-4 w-4 accent-primary-500 dark:accent-primary-400"
                  />
                  <span>Is Our Employee</span>
                </label>
                {/* ✅ Employee Dropdown (only show if checked) */}
                {isOurEmployee && (
                  <div className="">
                    <label className="">Our Employee</label>
                    <Select2
                      className="react-select"
                      classNamePrefix="select"
                      placeholder="Select Emp"
                      options={employees}
                      value={employees.find((opt) => opt.value === employeeId)}
                      onChange={(selected) =>
                        setEmployeeId(selected ? selected.value : null)
                      }
                      isClearable
                      isDisabled={supLoading}
                      required
                    />
                  </div>
                )}
                <Textinput
                  label="License No"
                  placeholder="Enter license number"
                  type="text"
                  value={licenseNo}
                  onChange={(e) => setLicenseNo(e.target.value)}
                />
                <Textinput
                  label="License Issue Date"
                  type="date"
                  value={licenseIssueDate}
                  onChange={(e) => setLicenseIssueDate(e.target.value)}
                />
                <Textinput
                  label="License Expiry Date"
                  type="date"
                  value={licenseExpiryDate}
                  onChange={(e) => setLicenseExpiryDate(e.target.value)}
                />
                <Textinput
                  label="Blood Group"
                  placeholder="Enter blood group (e.g. A+)"
                  type="text"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                />
                <Textarea
                  label="Address"
                  placeholder="Enter address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
                <Textarea
                  label="Remarks"
                  placeholder="Remarks here"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>

              {success ? (
                <Alert label={success} className="alert-success my-2" />
              ) : null}
              {error ? (
                <Alert label={error} className="alert-danger my-2" />
              ) : null}

              <div className="flex justify-end">
                <Button
                  className="btn-primary my-2"
                  type="submit"
                  isLoading={loading}
                >
                  Create
                </Button>
              </div>
            </form>
          </Modal>
        </Renderer>
      </div>
      {getLoading ? (
        <Loading />
      ) : (
        <Card>
          <ExportCSV data={drivers} />

          <DataTable
            // Must use the name solarzied
            theme={darkMode ? "solarized" : "default"}
            title="Manage Driver"
            columns={columns}
            // These two lines for fixed header and scroll size

            fixedHeader
            fixedHeaderScrollHeight="800px"
            data={data}
            // custom styles, imported above
            customStyles={customStyles}
            onSync={syncDriversTable}
            syncing={tableSyncing}
            syncDisabled={getLoading || tableSyncing}
            syncLabel="Sync drivers table"
            pagination
          />
        </Card>
      )}
    </div>
  );
};

export default DriverIndex;
