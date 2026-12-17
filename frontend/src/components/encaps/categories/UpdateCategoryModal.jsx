import { useEffect, useState } from "react";
import UpdateModal from "../../ui/UpdateModal";
import Textinput from "../../ui/Textinput";
import Fileinput from "../../ui/Fileinput";
import Checkbox from "@/components/ui/Checkbox";
import Select from "@/components/ui/Select";
import CategoryService from "@/services/CategoryService";

// Alerts
import Alert from "../../ui/Alert";
import { toast } from "react-toastify";
import Textarea from "@/components/ui/Textarea";
import CompanyService from "@/services/CompanyService";
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateCategoryModal = ({ details, onSuccess, onOpen }) => {
  // Supplementary form states
  const [companies, setCompanies] = useState([]);

  const [open, setOpen] = useState(false);

  // Form state
  const [name, setName] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [cPrefix, setCPrefix] = useState("");
  const [note, setNote] = useState("");
  const [crBy, setCrBy] = useState("");
  const [appBy, setAppBy] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (details) {
      setName(details.name || "");
      setCPrefix(details.cPrefix || "");
      setCompanyId(details.company?.id || "");
      setNote(details.note || "");
      setCrBy(details.crBy || "");
      setAppBy(details.appBy || "");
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
      payload.append("companyId", companyId);
      payload.append("cPrefix", cPrefix);
      payload.append("note", note);
      payload.append("crBy", crBy);
      payload.append("appBy", appBy);
      payload.append("status", status);

      const svc = new CategoryService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = "Category updated successfully";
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
      const comData = await new CompanyService().getAll();

      const coms = comData?.map((com) => ({
        label: com?.nameEn,
        value: com?.id,
      }));

      setCompanies(coms);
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
      title="Update Category"
      label="Update"
    >
      <form className="text-base text-slate-600 dark:text-slate-300">
        <Textinput
          label="Category Name"
          placeholder="Enter Category Name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <Textinput
          label="Category Prefix"
          placeholder="Enter Category Prefix here"
          type="text"
          value={cPrefix}
          onChange={(e) => setCPrefix(e.target.value)}
          required
          disabled
        />
        <Select
          label="Company"
          placeholder="Select company"
          options={companies}
          value={companyId}
          onChange={(e) => setCompanyId(e.target.value)}
          required
        />
        <Textarea
          label="Note"
          placeholder="Note Details here"
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </form>
    </UpdateModal>
  );
};

export default UpdateCategoryModal;
