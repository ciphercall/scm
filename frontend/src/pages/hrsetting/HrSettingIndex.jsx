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
import Alert from "@/components/ui/Alert";
import Loading from "@/components/Loading";
import { toast } from "react-toastify";
import EffectModal from "@/components/ui/EffectModal";
import dayjs from "dayjs";
//import Select2 from 'react-select';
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
import HrSettingService from "@/services/HrSettingService";

//  specific components
import UpdateHrSettingModal from "@/components/encaps/hrsettings/UpdateHrSettingModal";
import DeleteHrSettingDialog from "@/components/encaps/hrsettings/DeleteHrSettingDialog";
import HrSettingDetails from "@/components/encaps/hrsettings/HrSettingDetails";
import UpdateHrSettingStatus from "@/components/encaps/hrsettings/UpdateHrSettingStatus";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import { getErrorMessage } from "@/lib/errorEnvelope";

const HrSettingIndex = () => {
  // Columns for showing data
  const COLUMNS = [
    {
      name: "ID",
      selector: (row) => row?.id,
      sortable: true,
      width: "4.5rem",
    },
    {
      name: "Loan Interest",
      selector: (row) => row?.loanInt,
      sortable: true,
      width: "9.5rem",
    },
    {
      name: "PF Interest",
      selector: (row) => row?.pfInterest,
      sortable: true,
      width: "9.5rem",
    },
    {
      name: "Total Holiday",
      selector: (row) => row?.totalHoliday,
      sortable: true,
      width: "9.5rem",
    },
    {
      name: "Worker OTime",
      selector: (row) => row?.workerOverTimeRate,
      sortable: true,
      width: "9.5rem",
    },
    {
      name: "Officer OTime",
      selector: (row) => row?.officerOverTimeRate,
      sortable: true,
      width: "9.5rem",
    },
    {
      name: "Guest Meal",
      selector: (row) => row?.guestMealRate,
      sortable: true,
      width: "9.5rem",
    },
    {
      name: "Worker Meal",
      selector: (row) => row?.workerMealRate,
      sortable: true,
      width: "9.5rem",

    },
    {
      name: "HOffice Emp Meal",
      selector: (row) => row?.hOfficeEmpMealRate,
      sortable: true,
      width: "11rem",
    },
    {
      name: "PF Profit",
      selector: (row) => row?.pfProfit,
      sortable: true,
      width: "9.5rem",
    },
    {
      name: "Go Date",
      selector: (row) => row?.goDate,
      sortable: true,
      format: (row) => dayjs(row?.goDate)?.format("MMMM D, YYYY"),
      wrap: true,
    },
    {
      name: "M D Amount",
      selector: (row) => row?.messDepositAmount,
      sortable: true,
      width: "9.5rem",
    },
    {
      name: "Probation P",
      selector: (row) => row?.probationPeriod,
      sortable: true,
      width: "10rem",
    },
    {
      name: "Others",
      selector: (row) => row?.others,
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
      name: "Cr By",
      selector: (row) => row?.crBy,
      sortable: true,
      wrap: true,
    },
    {
      name: "Status",
      selector: (row) => row?.status,
      cell: (row) => {
        //  hrSetting details
        const [details, setDetails] = useState(null);

        // Get details
        async function getOne(id) {
          try {
            const data = await new HrSettingService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }
        return (
          <Renderer
            permissions={[permissions.hrSetting.approved]}
            status={row?.status?.status}
          >
            <UpdateHrSettingStatus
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
      selector: (row) => row?.action, // Action is id
      cell: (row) => {
        const [details, setDetails] = useState(null);

        const { id } = row;

        async function getOne(id) {
          try {
            const data = await new HrSettingService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        // EffectModal is for showing details

        return (
          <div className="flex space-x-3 rtl:space-x-reverse">
            <Renderer permissions={[permissions.hrSetting.read]}>
              <EffectModal
                title="Hr Settings Details"
                label="Details"
                labelClass="btn-success"
                onOpen={() => getOne(id)}
              >
                <HrSettingDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.hrSetting.update]}>
              <UpdateHrSettingModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.hrSetting.delete]}>
              <DeleteHrSettingDialog id={id} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map(item => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // Employees list
  const [hrsettings, setHrSettings] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new HrSettingService().getAll();
      setHrSettings(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
  }, []);

  const syncHrSettingsTable = async () => {
    setTableSyncing(true);
    try {
      await getAll();
    } finally {
      setTableSyncing(false);
    }
  };

  // Expensive calculation, runs only when hrSetting state changes
  const data = useMemo(
    () =>
      hrsettings?.map((hset) => ({
        ...hset,
        action: hset?.id,
        status: {
          id: hset?.id,
          status: hset?.status,
        },
      })),
    [hrsettings]
  );

  // Form state
  const [loanInt, setLoanInt] = useState("");
  const [pfInterest, setPfInterest] = useState("");
  const [totalHoliday, setTotalHoliday] = useState("");
  const [workerOverTimeRate, setWorkerOverTimeRate] = useState("");
  const [officerOverTimeRate, setOfficerOverTimeRate] = useState("");
  const [guestMealRate, setGuestMealRate] = useState("");
  const [workerMealRate, setWorkerMealRate] = useState("");
  const [hOfficeEmpMealRate, setHeadOfficeEmpMealRate] = useState("");
  const [pfProfit, setPfProfit] = useState("");
  const [goDate, setGoDate] = useState("");
  const [messDepositAmount, setMessDepositAmount] = useState("");
  const [probationPeriod, setProbationPeriod] = useState("");
  const [others, setOthers] = useState("");
  const [crBy, setCrBy] = useState("");
  const [note, setNote] = useState("");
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
      payload.append("loanInt", loanInt);
      payload.append("pfInterest", pfInterest);
      payload.append("totalHoliday", totalHoliday);
      payload.append("workerOverTimeRate", workerOverTimeRate);
      payload.append("officerOverTimeRate", officerOverTimeRate);
      payload.append("guestMealRate", guestMealRate);
      payload.append("workerMealRate", workerMealRate);
      payload.append("hOfficeEmpMealRate", hOfficeEmpMealRate);
      payload.append("pfProfit", pfProfit);
      payload.append("goDate", goDate);
      payload.append("messDepositAmount", messDepositAmount);
      payload.append("probationPeriod", probationPeriod);
      payload.append("others", others);
      payload.append("crBy", crBy);
      payload.append("others", others);
      payload.append("note", note);
      payload.append("status", status);

      const data = await new HrSettingService().create(payload);

      const msg = "Hr Setting added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setLoanInt("");
      setPfInterest("");
      setTotalHoliday("");
      setWorkerOverTimeRate("");
      setOfficerOverTimeRate("");
      setGuestMealRate("");
      setWorkerMealRate("");
      setHeadOfficeEmpMealRate("");
      setPfProfit("");
      setGoDate("");
      setMessDepositAmount("");
      setProbationPeriod("");
      setOthers("");
      setCrBy("");
      setNote("");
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
      <h4>Hr Settings</h4>
      <div className="flex justify-end my-2">
        <Renderer permissions={[permissions.hrSetting.create]}>
          <Modal
            title="Add Hr Setting"
            label="Add"
            className="max-w-5xl"
            themeClass="bg-primary-500"
            activeModal={showCreateModal}
            setActiveModal={() => setShowCreateModal(true)}
            onClose={() => setShowCreateModal(false)}
          >
            <form
              className="text-base text-slate-600 dark:text-slate-300"
              onSubmit={handleCreate}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="">
                  <Textinput
                    label="Loan Interest"
                    placeholder="Loan Interest"
                    type="text"
                    value={loanInt}
                    onChange={(e) => setLoanInt(e.target.value)}
                    required
                  />
                  <Textinput
                    label="Officer  OverTime Rate"
                    placeholder="Officer OverTime Rate"
                    type="text"
                    value={officerOverTimeRate}
                    onChange={(e) => setOfficerOverTimeRate(e.target.value)}
                    required
                  />
                  <Textinput
                    label="Guest Meal Rate"
                    placeholder="Guest Meal Rate"
                    type="text"
                    value={guestMealRate}
                    onChange={(e) => setGuestMealRate(e.target.value)}
                    required
                  />
                  <Textinput
                    label="HeadOffice Employee Meal Rate"
                    placeholder="HeadOffice Employee Meal Rate"
                    type="text"
                    value={hOfficeEmpMealRate}
                    onChange={(e) => setHeadOfficeEmpMealRate(e.target.value)}
                    required
                  />
                  <Textinput
                    label="Provident Fund Profit"
                    placeholder="Provident Fund Profit"
                    type="text"
                    value={pfProfit}
                    onChange={(e) => setPfProfit(e.target.value)}
                    required
                  />
                  <Textinput
                    label="Total Holiday"
                    placeholder="Total Holiday"
                    type="text"
                    value={totalHoliday}
                    onChange={(e) => setTotalHoliday(e.target.value)}
                    required
                  />
                  <Textinput
                    label="Others"
                    placeholder="Others"
                    type="text"
                    value={others}
                    onChange={(e) => setOthers(e.target.value)}
                  />
                </div>
                <div className="">
                  <Textinput
                    label="Provident Fund Interest"
                    placeholder="Provident Fund Interest"
                    type="text"
                    value={pfInterest}
                    onChange={(e) => setPfInterest(e.target.value)}
                    required
                  />
                  <Textinput
                    label="Worker OverTime Rate"
                    placeholder="Worker OverTime Rate"
                    type="text"
                    value={workerOverTimeRate}
                    onChange={(e) => setWorkerOverTimeRate(e.target.value)}
                    required
                  />
                  <Textinput
                    label="Worker Meal Rate"
                    placeholder="worker Meal Rate"
                    type="text"
                    value={workerMealRate}
                    onChange={(e) => setWorkerMealRate(e.target.value)}
                    required
                  />
                  <Textinput
                    label="Mess Deposit Amount"
                    placeholder="Mess Deposit Amount"
                    type="text"
                    value={messDepositAmount}
                    onChange={(e) => setMessDepositAmount(e.target.value)}
                    required
                  />
                  <Textinput
                    label="Probation Period"
                    placeholder="Probation Period"
                    type="text"
                    value={probationPeriod}
                    onChange={(e) => setProbationPeriod(e.target.value)}
                    required
                  />
                  <Textinput
                    label="Go Date"
                    placeholder="Go Date"
                    type="date"
                    value={goDate}
                    onChange={(e) => setGoDate(e.target.value)}
                    required
                  />
                  <Textinput
                    label="Note"
                    placeholder="Note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
              </div>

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
      </div>
      {getLoading ? (
        <Loading />
      ) : (
        <Card>
          <ExportCSV data={hrsettings} />

          <DataTable
            // Must use the name solarzied
            theme={darkMode ? "solarized" : "default"}
            title="Manage Hr Settings"
            columns={columns}
            // These two lines for fixed header and scroll size

            fixedHeader
            fixedHeaderScrollHeight="800px"
            data={data}
            // custom styles, imported above
            customStyles={customStyles}
            onSync={syncHrSettingsTable}
            syncing={tableSyncing}
            syncDisabled={getLoading || tableSyncing}
            syncLabel="Sync HR settings"
            pagination
          />
        </Card>
      )}
    </div>
  );
};

export default HrSettingIndex;
