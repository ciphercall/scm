import { useEffect, useState } from "react";
import UpdateModal from "../../ui/UpdateModal";
import Textinput from "../../ui/Textinput";
import Fileinput from "../../ui/Fileinput";
import Select from "@/components/ui/Select";
import EmployeeService from "@/services/EmployeeService";
// Alerts
import Alert from "../../ui/Alert";
import { toast } from "react-toastify";
import Textarea from "@/components/ui/Textarea";
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateEmployeeModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Form state
  const [first_name, setFirstName] = useState("");
  const [last_name, setLastName] = useState("");
  const [doj, setDoj] = useState("");
  const [image, setImage] = useState(null);
  const [email, setEmail] = useState("");
  const [phone_number, setPhoneNumber] = useState("");
  const [family_number, setFamilyNumber] = useState("");
  const [nid, setNid] = useState("");
  const [passport, setPassport] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("");
  const [marital_status, setMaritalStatus] = useState("");
  const [blood_group, setBloodGroup] = useState("");
  const [current_address, setCurrentAddress] = useState("");
  const [permanent_address, setPermanentAddress] = useState("");
  const [bank_details, setBankDetails] = useState("");
  const [status, setStatus] = useState("");

  // IMPORTANT
  // Fill the fields/empty states with data from API
  useEffect(() => {
    if (details) {
      setFirstName(details.first_name || "");
      setLastName(details.last_name || "");
      setDoj(details.doj || "");
      setEmail(details.email || "");
      setPhoneNumber(details.phone_number || "");
      setFamilyNumber(details.family_number || "");
      setNid(details.nid || "");
      setPassport(details.passport || "");
      setDob(details.dob || "");
      setGender(details.gender || "");
      setMaritalStatus(details.marital_status || "");
      setBloodGroup(details.blood_group || "");
      setCurrentAddress(details.current_address || "");
      setPermanentAddress(details.permanent_address || "");
      setBankDetails(details.bank_details || "");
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
      payload.append("first_name", first_name);
      payload.append("last_name", last_name);
      payload.append("doj", doj);
      image ? payload.append("image", image) : null;
      payload.append("email", email);
      payload.append("phone_number", phone_number);
      payload.append("family_number", family_number);
      payload.append("nid", nid);
      payload.append("passport", passport);
      payload.append("dob", dob);
      payload.append("gender", gender);
      payload.append("marital_status", marital_status);
      payload.append("blood_group", blood_group);
      payload.append("current_address", current_address);
      payload.append("permanent_address", permanent_address);
      payload.append("bank_details", bank_details);
      payload.append("status", status);

      if (image?.name) {
        payload.append("image", image);
      }

      const svc = new EmployeeService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = "Employee updated successfully";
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
      title="Update Employee"
      label="Update"
    >
      <form className="text-base text-slate-600 dark:text-slate-300">
        <div className="flex gap-4">
          <div className="w-1/3">
            <Textinput
              label="First Name"
              placeholder="First Name"
              type="text"
              value={first_name}
              onChange={(e) => setFirstName(e.target.value)}
              required
            />
            <Textinput
              label="Email"
              placeholder="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              error={
                valMsgs?.email?.length > 0
                  ? { message: valMsgs?.email[0] }
                  : null
              }
            />
            <Textinput
              label="NID Number"
              placeholder="NID Number"
              type="text"
              value={nid}
              onChange={(e) => setNid(e.target.value)}
              required
              error={
                valMsgs?.nid?.length > 0 ? { message: valMsgs?.nid[0] } : null
              }
            />
            <Textinput
              label="Date of Birth"
              placeholder="Date of Birth"
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              required
            />
            <Select
              label="Blood Group"
              placeholder="Blood Group"
              options={[
                { label: "A+", value: "A+" },
                { label: "A-", value: "A-" },
                { label: "B+", value: "B+" },
                { label: "B-", value: "B-" },
                { label: "AB+", value: "AB+" },
                { label: "AB-", value: "AB-" },
                { label: "O+", value: "O+" },
                { label: "O-", value: "O-" },
              ]}
              value={blood_group}
              onChange={(e) => setBloodGroup(e.target.value)}
            />
            <Textinput
              label="Date of Joining"
              placeholder="Date of Joining"
              type="date"
              value={doj}
              onChange={(e) => setDoj(e.target.value)}
              required
            />
          </div>
          <div className="w-1/3">
            <Textinput
              label="Last Name"
              placeholder="Last Name"
              type="text"
              value={last_name}
              onChange={(e) => setLastName(e.target.value)}
              required
            />
            <Textinput
              label="Phone Number"
              placeholder="Phone Number"
              type="text"
              value={phone_number}
              onChange={(e) => setPhoneNumber(e.target.value)}
              required
              error={
                valMsgs?.phone_number?.length > 0
                  ? { message: valMsgs?.phone_number[0] }
                  : null
              }
            />
            <Textarea
              label="Current Address"
              placeholder="Current Address"
              value={current_address}
              onChange={(e) => setCurrentAddress(e.target.value)}
              required
            />
            <Textinput
              label="Passport Number"
              placeholder="Passport Number"
              type="text"
              value={passport}
              onChange={(e) => setPassport(e.target.value)}
            />
            <Textinput
              label="Bank Details"
              placeholder="Bank Details"
              type="text"
              value={bank_details}
              onChange={(e) => setBankDetails(e.target.value)}
            />
          </div>
          <div className="w-1/3">
            <Select
              label="Gender"
              placeholder="Gender"
              options={[
                { label: "Male", value: "Male" },
                { label: "Female", value: "Female" },
              ]}
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              required
            />
            <Textinput
              label="Family Number"
              placeholder="Family Number"
              type="text"
              value={family_number}
              onChange={(e) => setFamilyNumber(e.target.value)}
            />
            <Textarea
              label="Permanent Address"
              placeholder="Permanent Address"
              value={permanent_address}
              onChange={(e) => setPermanentAddress(e.target.value)}
            />
            <Select
              label="Marital Status"
              placeholder="Marital Status"
              options={[
                { label: "Single", value: "Single" },
                { label: "Married", value: "Married" },
                { label: "Divorced", value: "Divorced" },
                { label: "Widowed", value: "Widowed" },
              ]}
              value={marital_status}
              onChange={(e) => setMaritalStatus(e.target.value)}
              required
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
                <img
                  className="w-[150px] h-[150px] object-cover mb-4 mx-4"
                  src={details?.image}
                />
              </div>
            ) : null}
          </div>
        </div>
      </form>
    </UpdateModal>
  );
};

export default UpdateEmployeeModal;
