import { useEffect, useState } from "react";
import UpdateModal from "../../ui/UpdateModal";
import Textinput from "../../ui/Textinput";
import Fileinput from "../../ui/Fileinput";
import Checkbox from "@/components/ui/Checkbox";
import Select from "@/components/ui/Select";
import DepartmentService from "@/services/DepartmentService";
// Alerts
import Alert from "../../ui/Alert";
import { toast } from "react-toastify";
import Textarea from "@/components/ui/Textarea";
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateDepartmentModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Form state
  const [name, setName] = useState("");
  const [depLocation, setDepLocation] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (details) {
      setName(details.name || "");
      setDepLocation(details.depLocation || "");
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
      payload.append("depLocation", depLocation);
      payload.append("description", description);
      payload.append("status", status);

      const svc = new DepartmentService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = "Department updated successfully";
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

  useEffect(() => {
    if (open) {
      onOpen();
    }
  }, [open]);

  return (
    <UpdateModal
      className="max-w-xl"
      open={open}
      setOpen={setOpen}
      onConfirm={onConfirm}
      loading={loading}
      title="Update Department"
      label="Update"
    >
      <form className="text-base text-slate-600 dark:text-slate-300">
        <Textinput
          label="Name"
          placeholder='Enter Name here'
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <Textinput
          label="Department Location"
          placeholder="Enter Department Location"
          type="text"
          value={depLocation}
          onChange={(e) => setDepLocation(e.target.value)}
        />
        <Textarea
          label="Description"
          placeholder='Description Details here'
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </form>
    </UpdateModal>
  );
};

export default UpdateDepartmentModal;
