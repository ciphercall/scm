import { useEffect, useState } from "react";
import UpdateModal from "../../ui/UpdateModal";
import Textinput from "../../ui/Textinput";
import Fileinput from "../../ui/Fileinput";
import CompanyService from "@/services/CompanyService";
// Alerts
import Alert from "../../ui/Alert";
import { toast } from "react-toastify";
import Textarea from "@/components/ui/Textarea";

const UpdateCompanyModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Form state
  const [nameEn, setNameEn] = useState("");
  const [nameBn, setNameBn] = useState("");
  const [sloganEn, setSloganEn] = useState("");
  const [sloganBn, setSloganBn] = useState("");
  const [mobile, setMobile] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [image, setImage] = useState(null);
  const [tin, setTin] = useState("");
  const [bin, setBin] = useState("");
  const [addressEn, setAddressEn] = useState("");
  const [addressBn, setAddressBn] = useState("");
  const [comEx, setComEx] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (details) {
      setNameEn(details.nameEn || "");
      setNameBn(details.nameBn || "");
      setSloganEn(details.sloganEn || "");
      setSloganBn(details.sloganBn || "");
      setMobile(details.mobile || "");
      setPhone(details.phone || "");
      setEmail(details.email || "");
      setWebsite(details.website || "");
      setTin(details.tin || "");
      setBin(details.bin || "");
      setAddressEn(details.addressEn || "");
      setAddressBn(details.addressBn || "");
      setComEx(details.comEx || "");
      setStatus(details.status || "");
    }
  }, [details]);

  // UX state
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  async function onConfirm() {
    if (!details?.id) {
      setError("Company details are still loading. Please wait and try again.");
      return;
    }

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      const payload = new FormData();
      payload.append("_method", "PATCH");
      payload.append("nameEn", nameEn);
      payload.append("nameBn", nameBn);
      payload.append("sloganEn", sloganEn);
      payload.append("sloganBn", sloganBn);
      payload.append("mobile", mobile);
      payload.append("phone", phone);
      payload.append("email", email);
      payload.append("website", website);
      payload.append("tin", tin);
      payload.append("bin", bin);
      payload.append("addressEn", addressEn);
      payload.append("addressBn", addressBn);
      payload.append("comEx", comEx);
      payload.append("status", status);

      if (image?.name) {
        payload.append("image", image);
      }

      const svc = new CompanyService();
      await svc.update(details.id, payload);

      setOpen(false);
      const msg = "Company updated successfully";
      setSuccess(msg);
      await onSuccess();
      toast.success(msg);
    } catch (err) {
      setError(
        err?.response?.data?.message || "Company update failed. Please review the form and try again."
      );
      console.log(err);
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (open) {
      setSuccess("");
      setError("");
      setValMsgs({});
      setImage(null);
      onOpen();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const validationMessages = Object.values(valMsgs || {}).flat().filter(Boolean);

  return (
    <UpdateModal
      className="max-w-5xl"
      open={open}
      setOpen={setOpen}
      onConfirm={onConfirm}
      loading={loading}
      title="Update Company"
      label="Update"
    >
      <form className="text-base text-slate-600 dark:text-slate-300">
        <div className="flex gap-4">
          <div className="w-1/2">
            <Textinput
              label="Name English"
              placeholder='Enter Name English here'
              type="text"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
            />
            <Textinput
              label="Slogan English"
              placeholder='Enter Slogan in English'
              type="text"
              value={sloganEn}
              onChange={(e) => setSloganEn(e.target.value)}
            />
            <Textinput
              label="Mobile"
              placeholder='Enter Mobile No'
              type="text"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
            />
            <Textinput
              label="Email"
              placeholder='Enter Email ID here'
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Textinput
              label="TIN"
              placeholder='Enter TIN No'
              type="text"
              value={tin}
              onChange={(e) => setTin(e.target.value)}
            />
            <Textarea
              label="Address in English"
              placeholder='Enter Address in English'
              type="text"
              value={addressEn}
              onChange={(e) => setAddressEn(e.target.value)}
            />
            <Textinput
              label="Company Ex"
              placeholder='Enter Company Others'
              type="text"
              value={comEx}
              onChange={(e) => setComEx(e.target.value)}
            />
          </div>
          <div className="w-1/2">
            <Textinput
              label="Name Bangla"
              placeholder='Enter Name Bangla here'
              type="text"
              value={nameBn}
              onChange={(e) => setNameBn(e.target.value)}
            />
            <Textinput
              label="Slogan Bangla"
              placeholder='Enter Slogan in Bangla'
              type="text"
              value={sloganBn}
              onChange={(e) => setSloganBn(e.target.value)}
            />
            <Textinput
              label="Phone"
              placeholder='Enter Phone No'
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Textinput
              label="Website URL"
              placeholder="http://example.com"
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
            <Textinput
              label="BIN"
              placeholder='Enter BIN No'
              type="text"
              value={bin}
              onChange={(e) => setBin(e.target.value)}
            />
            <Textarea
              label="Address in Bangla"
              placeholder='Enter Address in Bangla'
              type="text"
              value={addressBn}
              onChange={(e) => setAddressBn(e.target.value)}
            />
            <Fileinput
              label={image?.name || "Image"}
              selectedFile={image}
              preview
              className="my-4"
              onChange={(e) => setImage(e?.target?.files[0])}
            />
            {!image ? (
              <div className="flex justify-center">
                {details?.image ? (
                  <img
                    className="w-[150px] h-[150px] object-cover mb-4 mx-4"
                    src={details.image}
                    alt="Company"
                  />
                ) : (
                  <div className="mb-4 flex h-[150px] w-[150px] items-center justify-center rounded-lg border border-dashed border-slate-300 text-center text-xs text-slate-500 dark:border-slate-600 dark:text-slate-400">
                    No company image uploaded
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
        {success ? <Alert label={success} className="alert-success my-2" /> : null}
        {error ? <Alert label={error} className="alert-danger my-2" /> : null}
        {validationMessages.length ? (
          <div className="my-2 rounded-lg border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
            {validationMessages.map((message, index) => (
              <p key={`${message}-${index}`}>{message}</p>
            ))}
          </div>
        ) : null}
      </form>
    </UpdateModal>
  );
};

export default UpdateCompanyModal;
