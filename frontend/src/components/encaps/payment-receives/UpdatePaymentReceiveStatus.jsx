import { useEffect, useState } from "react";
import Select from "@/components/ui/Select";
import Alert from "../../ui/Alert";
import { toast } from "react-toastify";
import StatusUpdateModal from "@/components/ui/StatusUpdateDialog"; // Update the import statement
import PaymentReceiveInfoService from "@/services/PaymentReceiveInfoService";
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdatePaymentReceiveStatus = ({ details, onSuccess, onOpen, label }) => {
  const [open, setOpen] = useState(false);

  // console.log("details", details);

  // Form state
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (details) {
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

      const svc = new PaymentReceiveInfoService();
      const data = await svc.updateStatus(details?.id, status);

      console.log("response for update", data);

      setOpen(false);

      const msg = "Status updated successfully";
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
    <StatusUpdateModal
      open={open}
      setOpen={setOpen}
      status={label}
      onConfirm={onConfirm}
      loading={loading}
      title="Update"
      label={label}
    >
      <form className="text-base text-slate-600 dark:text-slate-300">
        <Select
          label={"Status"}
          value={status}
          onChange={(e) => setStatus(Number(e.target.value))}
          options={[
            { label: "Pending", value: 0 },
            { label: "Approved", value: 1 },
            { label: "Rejected", value: 2 },
          ]}
          className="my-4"
        />
      </form>
    </StatusUpdateModal>
  );
};

export default UpdatePaymentReceiveStatus;
