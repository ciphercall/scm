import { useEffect, useState } from "react";
import UpdateModal from "../../ui/UpdateModal";
import Textinput from "../../ui/Textinput";
import Fileinput from "../../ui/Fileinput";
import Checkbox from "@/components/ui/Checkbox";
import Select from "@/components/ui/Select";
import SMSService from "@/services/SMSService";
// Alerts
import Alert from "../../ui/Alert";
import { toast } from "react-toastify";
import Textarea from "@/components/ui/Textarea";
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateSMSModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Form state
  const [apiKey, setApiKey] = useState("");
  const [senderId, setSenderId] = useState("");
  const [language, setLanguage] = useState("");
  const [type, setType] = useState("");
  const [url, setUrl] = useState("");
  const [headerTxtEn, setHeaderTxtEn] = useState("");
  const [headerTxtBn, setHeaderTxtBn] = useState("");
  const [footerTxtEn, setFooterTxtEn] = useState("");
  const [footerTxtBn, setFooterTxtBn] = useState("");

  useEffect(() => {
    if (details) {
      setApiKey(details.apiKey || "");
      setSenderId(details.senderId) || "";
      setLanguage(details.language || "");
      setType(details.type || "");
      setUrl(details.url || "");
      setHeaderTxtEn(details.headerTxtEn || "");
      setHeaderTxtBn(details.headerTxtBn || "");
      setFooterTxtEn(details.footerTxtEn || "");
      setFooterTxtBn(details.footerTxtBn || "");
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
      payload.append('apiKey', apiKey);
      payload.append('senderId', '2');
      payload.append('language', language);
      payload.append('type', type);
      payload.append('url', url);
      payload.append('headerTxtEn', headerTxtEn);
      payload.append('headerTxtBn', headerTxtBn);
      payload.append('footerTxtEn', footerTxtEn);
      payload.append('footerTxtBn', footerTxtBn);

      const svc = new SMSService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = "SMS updated successfully";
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
      open={open}
      setOpen={setOpen}
      onConfirm={onConfirm}
      loading={loading}
      title="Update SMS"
      label="Update"
    >
      <form className="text-base text-slate-600 dark:text-slate-300">
        <div className="flex gap-4">
        <div className="w-1/2">
                <Textinput
                  label="API Key"
                  placeholder="API Key"
                  type="text"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  required
                />
                <Select
                  label={"Language"}
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  options={[
                    { label: "English", value: "English" },
                    { label: "Bangla", value: "Bangla" },
                  ]}
                  className="my-4"
                  required
                />
                <Textarea
                  label="Header Text in English"
                  placeholder="Header Text in English"
                  type="text"
                  value={headerTxtEn}
                  onChange={(e) => setHeaderTxtEn(e.target.value)}
                  required
                />
                <Textarea
                  label="Footer Text in English"
                  placeholder="Footer Text in English"
                  type="text"
                  value={footerTxtEn}
                  onChange={(e) => setFooterTxtEn(e.target.value)}
                  required
                />
              </div>
              <div className="w-1/2">
                <Textinput
                  label="URL"
                  placeholder="URL"
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  required
                />
                <Select
                  label={"Type"}
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  options={[
                    {
                      label: "Onboarding Messages",
                      value: "Onboarding Messages",
                    },
                    {
                      label: "Recruitment Messages",
                      value: "Recruitment Messages",
                    },
                    {
                      label: "Leave and Attendance Messages",
                      value: "Leave and Attendance Messages",
                    },
                  ]}
                  className="my-4"
                  required
                />
                <Textarea
                  label="Header Text in Bangla"
                  placeholder="Header Text in Bangla"
                  type="text"
                  value={headerTxtBn}
                  onChange={(e) => setHeaderTxtBn(e.target.value)}
                />
                <Textarea
                  label="Footer Text in Bangla"
                  placeholder="Footer Text in Bangla"
                  type="text"
                  value={footerTxtBn}
                  onChange={(e) => setFooterTxtBn(e.target.value)}
                />
              </div>
        </div>
      </form>
    </UpdateModal>
  );
};

export default UpdateSMSModal;
