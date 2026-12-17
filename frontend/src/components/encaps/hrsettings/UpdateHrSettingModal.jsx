import { useEffect, useState } from "react";
import UpdateModal from "../../ui/UpdateModal";
import Textinput from "../../ui/Textinput";
import Fileinput from "../../ui/Fileinput";
import Select from "@/components/ui/Select";
import HrSettingService from "@/services/HrSettingService";
// Alerts
import Alert from "../../ui/Alert";
import { toast } from "react-toastify";
import Textarea from "@/components/ui/Textarea";
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateHrSettingModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Form state
  const [loanInt, setLoanInt] = useState("");
  const [pfInterest, setPfInterest] = useState("");
  const [totalHoliday, setTotalHoliday] = useState("");
  const [workerOverTimeRate, setWorkerOverTimeRate] = useState("");
  const [officerOverTimeRate, setOfficerOverTimeRate] = useState("");
  const [guestMealRate, setGuestMealRate] = useState("");
  const [workerMealRate, setWorkerMealRate] = useState("");
  const [hOfficeEmpMealRate, setHeadOfficeEmpMealRate] = useState("");
  const [pfProfit, setPfProfit] = useState("");
  const [goDate, setGoDate] = useState("");
  const [messDepositAmount, setMessDepositAmount] = useState("");
  const [probationPeriod, setProbationPeriod] = useState("");
  const [others, setOthers] = useState("");
  const [crBy, setCrBy] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");

  // IMPORTANT
  // Fill the fields/empty states with data from API
  useEffect(() => {
    if (details) {
      setLoanInt(details.loanInt || "");
      setPfInterest(details.pfInterest || "");
      setTotalHoliday(details.totalHoliday || "");
      setWorkerOverTimeRate(details.workerOverTimeRate || "");
      setOfficerOverTimeRate(details.officerOverTimeRate || "");
      setGuestMealRate(details.guestMealRate || "");
      setWorkerMealRate(details.workerMealRate || "");
      setHeadOfficeEmpMealRate(details.hOfficeEmpMealRate || "");
      setPfProfit(details.pfProfit || "");
      setGoDate(details.goDate || "");
      setMessDepositAmount(details.messDepositAmount || "");
      setProbationPeriod(details.probationPeriod || "");
      setOthers(details.others || "");
      setCrBy(details.crBy || "");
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

      payload.append("loanInt", loanInt);
      payload.append("pfInterest", pfInterest);
      payload.append("totalHoliday", totalHoliday);
      payload.append("workerOverTimeRate", workerOverTimeRate);
      payload.append("officerOverTimeRate", officerOverTimeRate);
      payload.append("guestMealRate", guestMealRate);
      payload.append("workerMealRate", workerMealRate);
      payload.append("hOfficeEmpMealRate", hOfficeEmpMealRate);
      payload.append("pfProfit", pfProfit);
      payload.append("goDate", goDate);
      payload.append("messDepositAmount", messDepositAmount);
      payload.append("probationPeriod", probationPeriod);
      payload.append("others", others);
      payload.append("crBy", crBy);
      payload.append("others", others);
      payload.append("note", note);
      payload.append("status", status);

      const svc = new HrSettingService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = "Hr Setting updated successfully";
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
      title="Update Hr Setting"
      label="Update"
    >
      <form className="text-base text-slate-600 dark:text-slate-300">
        <div className="flex gap-4">
          <div className="w-1/2">
            <Textinput
              label="Loan Interest"
              placeholder="Enter Loan Interest"
              type="text"
              value={loanInt}
              onChange={(e) => setLoanInt(e.target.value)}
              required
            />
            <Textinput
              label="Officer OverTime Rate"
              placeholder="Officer OverTime Rate here"
              type="text"
              value={officerOverTimeRate}
              onChange={(e) => setOfficerOverTimeRate(e.target.value)}
              required
            />
            <Textinput
              label="Guest Meal Rate"
              placeholder="Guest Meal Rate here"
              type="text"
              value={guestMealRate}
              onChange={(e) => setGuestMealRate(e.target.value)}
              required
            />
            <Textinput
              label="HeadOffice Employee Meal Rate"
              placeholder="HeadOffice Employee Meal Rate here"
              type="text"
              value={hOfficeEmpMealRate}
              onChange={(e) => setHeadOfficeEmpMealRate(e.target.value)}
              required
            />
            <Textinput
              label="Provident Fund Profit"
              placeholder="Provident Fund Profit here"
              type="text"
              value={pfProfit}
              onChange={(e) => setPfProfit(e.target.value)}
              required
            />
            <Textinput
              label="Total Holiday"
              placeholder="Enter Total Holiday"
              type="text"
              value={totalHoliday}
              onChange={(e) => setTotalHoliday(e.target.value)}
              required
            />
            <Textinput
              label="Others"
              placeholder="Enter Others"
              type="text"
              value={others}
              onChange={(e) => setOthers(e.target.value)}
            />
          </div>
          <div className="w-1/2">
            <Textinput
              label="Provident Fund Interest"
              placeholder="Provident Fund Interest here"
              type="text"
              value={pfInterest}
              onChange={(e) => setPfInterest(e.target.value)}
              required
            />
            <Textinput
              label="Worker OverTime Rate"
              placeholder="Worker OverTime Rate here"
              type="text"
              value={workerOverTimeRate}
              onChange={(e) => setWorkerOverTimeRate(e.target.value)}
              required
            />
            <Textinput
              label="Worker Meal Rate"
              placeholder="worker Meal Rate here"
              type="text"
              value={workerMealRate}
              onChange={(e) => setWorkerMealRate(e.target.value)}
              required
            />
            <Textinput
              label="Mess Deposit Amount"
              placeholder="Enter Mess Deposit Amount"
              type="text"
              value={messDepositAmount}
              onChange={(e) => setMessDepositAmount(e.target.value)}
              required
            />
            <Textinput
              label="Probation Period"
              placeholder="Enter Probation Period"
              type="text"
              value={probationPeriod}
              onChange={(e) => setProbationPeriod(e.target.value)}
              required
            />
            <Textinput
              label="Go Date"
              placeholder="GoDate"
              type="date"
              value={goDate}
              onChange={(e) => setGoDate(e.target.value)}
              required
            />
            <Textinput
              label="Note"
              placeholder="Note Details here"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
      </form>
    </UpdateModal>
  );
};

export default UpdateHrSettingModal;
