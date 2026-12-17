import { useEffect, useState } from "react";
import UpdateModal from "../../ui/UpdateModal";
import Textinput from "../../ui/Textinput";
import Fileinput from "../../ui/Fileinput";
import Select from "@/components/ui/Select";
import ShiftService from "@/services/ShiftService";
// Alerts
import Alert from "../../ui/Alert";
import { toast } from "react-toastify";
import Select2 from "react-select";

import Textarea from "@/components/ui/Textarea";
import DepartmentService from "@/services/DepartmentService";
import SectorService, { sectorLabel } from "@/services/SectorService";
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateShiftModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Supplementary form states
  const [departments, setDepartments] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [sector, setSector] = useState(null);

  // Form state
  const [shiftName, setShiftName] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [sectorId, setSectorId] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");

  useEffect(() => {
    if (details) {
      setShiftName(details.shiftName || "");
      setDepartmentId(details.department?.id || "");
      setSector(
        sectors?.find((sec) => sec?.value === details?.sector?.id) || null
      );
      setStartTime(details.startTime || "");
      setEndTime(details.endTime || "");
    }
  }, [details, sectors]);

  // UX state
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  async function onConfirm() {
    setLoading(true);
    try {
      setSuccess("");
      setError("");

      const payload = new FormData();
      payload.append("_method", "PATCH");
      payload.append("shiftName", shiftName);
      payload.append("departmentId", departmentId);
      payload.append("sectorId", sector?.value);
      payload.append("startTime", startTime);
      payload.append("endTime", endTime);

      const svc = new ShiftService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = "Shift updated successfully";
      setSuccess(msg);
      await onSuccess();
      toast.success(msg);
    } catch (err) {
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      console.log(err);
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  // Helper data
  async function getSupplements() {
    try {
      const depData = await new DepartmentService().getAll();
      const secData = await new SectorService().getAll();

      const optSectors = sectors?.map((item) => ({
        label: item?.name,
        value: item?.id,
      }));

      const deps = depData?.map((dep) => ({
        label: dep?.name,
        value: dep?.id,
      }));

      const secList = secData?.map((sec) => ({
        label: sectorLabel(sec),
        value: sec?.id,
      }));

      setDepartments(deps);
      setSectors(optSectors);
      setSectors(secList);
    } catch (err) {
      console.log(err);
    }
  }

  useEffect(() => {
    if (open) {
      onOpen();
      getSupplements();
    }
  }, [open]);

  return (
    <UpdateModal
      className="max-w-xl"
      open={open}
      setOpen={setOpen}
      onConfirm={onConfirm}
      loading={loading}
      title="Update Shift"
      label="Update"
    >
      <form className="text-base text-slate-600 dark:text-slate-300">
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
      </form>
    </UpdateModal>
  );
};

export default UpdateShiftModal;
