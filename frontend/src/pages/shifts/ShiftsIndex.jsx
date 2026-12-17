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
import { toast } from "react-toastify";
import EffectModal from "@/components/ui/EffectModal";
// New data table
import { ScmDataTable as DataTable, ScmSectorBadge, ScmSectionSyncButton } from "@/components/scm";
import { useSelector } from "react-redux";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import customStyles from "@/components/ui/data-table-component/CustomStyles";

import Select2 from "react-select";
import { Link } from "react-router-dom";

// Services
import ShiftService from "@/services/ShiftService";
import DepartmentService from "@/services/DepartmentService";
import SectorService, { sectorLabel } from "@/services/SectorService";

// specific components
import UpdateShiftModal from "@/components/encaps/shifts/UpdateShiftModal";
import DeleteShiftDialog from "@/components/encaps/shifts/DeleteShiftDIalog";
import ShiftDetails from "@/components/encaps/shifts/ShiftDetails";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import { getErrorMessage } from "@/lib/errorEnvelope";

const ShiftsIndex = () => {
  // Columns for showing data
  const COLUMNS = [
    {
      name: "ID",
      selector: (row) => row?.id,
      sortable: true,
      width: "4.5rem",
    },
    {
      name: "Shift Name",
      selector: (row) => row?.shiftName,
      sortable: true,
      wrap: true,
    },
    {
      name: "Department",
      selector: (row) => row?.department,
      sortable: true,
      wrap: true,
    },
    {
      name: "Sector",
      selector: (row) => (Array.isArray(row?.sector) ? row.sector.join(", ") : row?.sector),
      sortable: true,
      wrap: true,
      cell: (row) => (Array.isArray(row?.sector) ? (
        <span className="flex flex-wrap gap-1">
          {row.sector.map((s, i) => <ScmSectorBadge key={i} name={s} />)}
        </span>
      ) : <ScmSectorBadge name={row?.sector} />),
    },
    {
      name: "Start Time",
      selector: (row) => row?.startTime,
      sortable: true,
    },
    {
      name: "End Time",
      selector: (row) => row?.endTime,
      sortable: true,
    },
    {
      name: "Action",
      selector: (row) => row?.action, // Action is id
      cell: (row) => {
        const [details, setDetails] = useState(null);

        const { id } = row;

        async function getOne(id) {
          try {
            const data = await new ShiftService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        // EffectModal is for showing details

        return (
          <div className="flex space-x-3 rtl:space-x-reverse">
            <Renderer permissions={[permissions.shift.read]}>
              <EffectModal
                title="Shift Details"
                label="Details"
                labelClass="btn-success"
                onOpen={() => getOne(id)}
              >
                <ShiftDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.shift.update]}>
              <UpdateShiftModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.shift.delete]}>
              <DeleteShiftDialog id={id} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map(item => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // shift list
  const [shifts, setShifts] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [lookupSyncing, setLookupSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [departments, setDepartments] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [sector, setSector] = useState(null);

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new ShiftService().getAll();
      setShifts(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }
  // Helper data
  async function getSupplements() {
    const results = await Promise.allSettled([
      new DepartmentService().getAll(),
      new SectorService().getAll(),
    ]);

    const [depRes, secRes] = results;

    if (depRes.status === "fulfilled") {
      setDepartments(depRes.value?.map((dep) => ({
        label: dep?.name,
        value: dep?.id,
      })) || []);
    }

    if (secRes.status === "fulfilled") {
      setSectors(secRes.value?.map((sec) => ({
        label: sectorLabel(sec),
        value: sec?.id,
      })) || []);
    }
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
    getSupplements();
  }, []);

  const syncShiftLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncShiftsTable = async () => {
    setTableSyncing(true);
    try {
      await getAll();
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () =>
      shifts?.map((sh) => ({
        ...sh,
        department: sh?.department?.name,
        sector: sh?.sector?.name,
        action: sh?.id,
        status: {
          id: sh?.id,
          status: sh?.status,
        },
      })),
    [shifts]
  );

  // Form state
  const [shiftName, setShiftName] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [sectorId, setSectorId] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");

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

      if (!sector) {
        throw new Error("Please select sector!");
      }
      const payload = new FormData();
      payload.append("shiftName", shiftName);
      payload.append("departmentId", departmentId);
      payload.append("sectorId", sector?.value);
      payload.append("startTime", startTime);
      payload.append("endTime", endTime);

      const data = await new ShiftService().create(payload);

      const msg = "Shift added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setShiftName("");
      setDepartmentId("");
      setSectorId("");
      setStartTime("");
      setEndTime("");
    } catch (err) {
      console.log(err);
      setError(
        getErrorMessage(err, "Could not save the shift. Check the highlighted fields and try again.")
      );
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  return (
    <div>
      <h4>Shift</h4>
      <div className="flex justify-end my-2 gap-4">
        <ScmSectionSyncButton
          onClick={syncShiftLookups}
          syncing={lookupSyncing}
          disabled={lookupSyncing}
          label="Sync shift lookups"
        />
        <Renderer permissions={[permissions.shift.create]}>
          <Modal
            title="Add Shift"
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
                label="Shift Name"
                placeholder="Enter Shift Name"
                type="text"
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value)}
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
              <div className="my-2">
                <label className="form-label">Sector</label>
                <Select2
                  className="react-select"
                  classNamePrefix="select"
                  options={sectors}
                  value={sector}
                  onChange={setSector}
                />
              </div>
              <Textinput
                type="time"
                label="Start Time"
                placeholder="08:00"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
              <Textinput
                type="time"
                label="End Time"
                placeholder="17:00"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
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
      </div>
      {getLoading ? (
        <Loading />
      ) : (
        <Card>
          <ExportCSV data={shifts} />

          <DataTable
            // Must use the name solarzied
            theme={darkMode ? "solarized" : "default"}
            title="Manage Shift"
            columns={columns}
            // These two lines for fixed header and scroll size

            fixedHeader
            fixedHeaderScrollHeight="800px"
            data={data}
            // custom styles, imported above
            customStyles={customStyles}
            onSync={syncShiftsTable}
            syncing={tableSyncing}
            syncDisabled={getLoading || tableSyncing}
            syncLabel="Sync shifts"
            pagination
          />
        </Card>
      )}
    </div>
  );
};
export default ShiftsIndex;
