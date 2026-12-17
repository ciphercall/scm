import { useEffect, useState } from "react";
import UpdateModal from "../../ui/UpdateModal";
import Textinput from "../../ui/Textinput";
import Fileinput from "../../ui/Fileinput";
import Checkbox from "@/components/ui/Checkbox";
import Select from "@/components/ui/Select";
import DesignationService from "@/services/DesignationService";
// Alerts
import Alert from "../../ui/Alert";
import { toast } from "react-toastify";
import Textarea from "@/components/ui/Textarea";
import DepartmentService from "@/services/DepartmentService";
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateDesignationModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Supplementary form states
  const [departments, setDepartments] = useState([]);

  // Form state
  const [name, setName] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [leaveCount, setLeaveCount] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (details) {
      setName(details.name || "");
      setDepartmentId(details.department?.id || "");
      setLeaveCount(details.leaveCount || "");
      setDescription(details.description || "");
      setStatus(details.status || "");
    }
  }, [details]);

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
      payload.append("name", name);
      payload.append("leaveCount", leaveCount);
      payload.append("description", description);
      payload.append("departmentId", departmentId);
      payload.append("status", status);

      const svc = new DesignationService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = "Designation updated successfully";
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

      const deps = depData?.map((dep) => ({
        label: dep?.name,
        value: dep?.id,
      }));

      setDepartments(deps);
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
      title="Update Designation"
      label="Update"
    >
      <form className="text-base text-slate-600 dark:text-slate-300">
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
      </form>
    </UpdateModal>
  );
};

export default UpdateDesignationModal;
