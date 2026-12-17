import { useEffect, useState } from "react";
import UpdateModal from "../../ui/UpdateModal";
import Textinput from "../../ui/Textinput";
import Fileinput from "../../ui/Fileinput";
import Checkbox from "@/components/ui/Checkbox";
import Select from "@/components/ui/Select";

// Alerts
import Alert from "../../ui/Alert";
import { toast } from "react-toastify";
import Textarea from "@/components/ui/Textarea";
import UnitService from "@/services/UnitService";
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateUnitModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Form state
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (details) {
      setName(details.name || "");
      setQty(details.qty || "");
      setNote(details.note || "");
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
      payload.append("qty", qty);
      payload.append("note", note);
      payload.append("status", status);

      const svc = new UnitService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = "Unit updated successfully";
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
      className='max-w-xl'
      open={open}
      setOpen={setOpen}
      onConfirm={onConfirm}
      loading={loading}
      title='Update Unit'
      label='Update'
    >
      <form className='text-base text-slate-600 dark:text-slate-300'>
        <Textinput
          label='Unit Name'
          placeholder='Enter Unit Name'
          type='text'
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <Textinput
          label='Quantity'
          placeholder='Enter Quantity'
          type='text'
          value={qty}
          onChange={(e) => setQty(e.target.value)}
        />
        <Textarea
          label='Note'
          placeholder='Note Details here'
          type='text'
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </form>
    </UpdateModal>
  );
};

export default UpdateUnitModal;
