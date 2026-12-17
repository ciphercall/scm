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
import AccountGroupService from "@/services/AccountGroupService";
import AccountSubGroupService from "@/services/AccountSubGroupService";
import AccountLedgerNameService from "@/services/AccountLedgerNameService";
import AccountClassService from "@/services/AccountClassService";
import CompanyService from "@/services/CompanyService";
import Select2 from "react-select";
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateAccountLedgerNameModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Supplementary form states
  const [agroups, setAccountGroups] = useState([]);
  const [asubgroups, setAccountSubGroups] = useState([]);
  const [aclass, setAccountClass] = useState([]);
  const [companies, setCompanies] = useState([]);

  const [filteredGroups, setFilteredGroups] = useState([]);
  const [filteredSubGroups, setFilteredSubGroups] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState("");

  // Form state
  const [company_id, setCompanyId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [groupId, setGroupId] = useState("");
  const [subGroupId, setSubGroupId] = useState("");
  const [classId, setClassId] = useState("");
  const [nature, setNature] = useState("");
  const [opening_balance, setOpeningBalance] = useState("");
  const [current_balance, setCurrentBalance] = useState("");
  const [chicksCurrentBalance, setChicksCurrentBalance] = useState("");
  const [othersPCurrentBalance, setOthersPCurrentBalance] = useState("");
  const [is_active, setIsActive] = useState(true);
  const [is_posting_allowed, setIsPostingAllowed] = useState(true);
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (details) {
      setCompanyId(details.company?.id || "");
      setName(details.name || "");
      setCode(details.code || "");
      setClassId(details.accountClass?.id || "");
      setGroupId(details.accountGroup?.id || "");
      setSubGroupId(details.accountSubGroup?.id || "");
      setNature(details.nature || "");
      setOpeningBalance(details.opening_balance || "");
      setCurrentBalance(details.current_balance || "");
      setChicksCurrentBalance(details.chicksCurrentBalance || "");
      setOthersPCurrentBalance(details.othersPCurrentBalance || "");
      setIsActive(details.is_active || "");
      setIsPostingAllowed(details.is_posting_allowed || "");
      setDescription(details.description || "");

      if (details.accountClass?.id) {
        preloadGroupsAndSubGroups(details.accountClass?.id);
      }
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
      payload.append("company_id", company_id);
      payload.append("name", name);
      payload.append("code", code);
      payload.append("groupId", groupId);
      payload.append("subGroupId", subGroupId);
      payload.append("classId", classId || "");
      payload.append("nature", nature);
      payload.append("opening_balance", opening_balance);
      payload.append("current_balance", current_balance);
      payload.append("chicksCurrentBalance", chicksCurrentBalance);
      payload.append("othersPCurrentBalance", othersPCurrentBalance);
      payload.append("is_active", is_active ? "Yes" : "No");
      payload.append("is_posting_allowed", is_posting_allowed ? "Yes" : "No");
      payload.append("description", description);

      const svc = new AccountLedgerNameService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = "Account LedgerName updated successfully";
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
      const classData =
        await new AccountClassService().getGroupsAndSubGroupsBy();
      const comData = await new CompanyService().getAll();
      const subGroupData = await new AccountSubGroupService().getAll();

      console.log("class Data", classData);
      const cls = classData?.map((acl) => ({
        label: acl?.name,
        value: acl?.id,
      }));
      const coms = comData?.map((com) => ({
        label: com?.nameEn,
        value: com?.id,
      }));
      console.log("Account Class Options:", cls);
      const subgrus = subGroupData?.map((asg) => ({
        label: asg?.name,
        value: asg?.id,
      }));
      setAccountClass(cls);
      setCompanies(coms);
      setAccountSubGroups(subgrus);
    } catch (err) {
      console.log(err);
    }
  }

  const preloadGroupsAndSubGroups = async (classId) => {
    try {
      const classData = await new AccountClassService().getGroupsAndSubGroupsBy(
        classId,
      );
      const groups = classData?.[0]?.groups?.map((group) => ({
        label: group?.groupName,
        value: group?.groupId,
        subGroups: group?.subGroups || [],
      }));
      setFilteredGroups(groups || []);

      const selectedGroup = groups?.find(
        (grp) => String(grp.value) === String(details.accountGroup?.id),
      );
      if (selectedGroup?.subGroups) {
        const subGroups = selectedGroup.subGroups.map((subGroup) => ({
          label: subGroup?.subGroupName,
          value: subGroup?.subGroupId,
        }));
        setFilteredSubGroups(subGroups);
      }
    } catch (err) {
      console.error("Error fetching initial group and subgroup data:", err);
    }
  };

  const handleClassChange = async (classId) => {
    setClassId(classId);
    setGroupId("");
    setSubGroupId("");

    try {
      const classData = await new AccountClassService().getGroupsAndSubGroupsBy(
        classId,
      );
      const groups = classData?.[0]?.groups?.map((group) => ({
        label: group?.groupName,
        value: group?.groupId,
        subGroups: group?.subGroups || [],
      }));
      setFilteredGroups(groups || []);

      // Fetch the auto-generated code
      const { code } = await new AccountLedgerNameService().getAutoCode(
        classId,
      );
      setCode(code); // Update the code field
    } catch (err) {
      console.error("Error fetching class data:", err);
    }
  };

  const handleGroupChange = (groupId) => {
    setGroupId(groupId);

    const selectedGroup = filteredGroups.find(
      (grp) => String(grp.value) === String(groupId),
    );

    if (selectedGroup) {
      const subGroups = selectedGroup.subGroups.map((subGroup) => ({
        label: subGroup?.subGroupName,
        value: subGroup?.subGroupId,
      }));
      setFilteredSubGroups(subGroups);
    } else {
      setFilteredSubGroups([]);
    }
  };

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
      title="Update AccountLedgerName"
      label="Update"
    >
      <form className="text-base text-slate-600 dark:text-slate-300">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Textinput
            label="Code"
            type="text"
            value={code}
            placeholder="Code"
            onChange={(e) => setCode(e.target.value)}
            disabled
          />

          <Select
            className="whitespace-nowrap text-xs"
            classNamePrefix="select"
            label="Company"
            placeholder="Company"
            options={companies}
            value={company_id}
            onChange={(e) => setCompanyId(e.target.value)}
            required
          />
          <div className="">
            <label className="form-label">Class</label>
            <Select2
              className="react-select"
              classNamePrefix="select"
              options={aclass}
              value={aclass.find((option) => option.value === classId)}
              onChange={(selectedOption) =>
                handleClassChange(selectedOption?.value)
              }
              placeholder="Select Class"
            />
          </div>

          <Select
            label="Group"
            placeholder="Select Group"
            value={groupId}
            onChange={(e) => {
              const selectedGroupId = e.target.value;
              handleGroupChange(selectedGroupId);
              setSubGroupId("");
            }}
            disabled={!filteredGroups.length}
            options={filteredGroups.map((grp) => ({
              value: grp.value,
              label: grp.label,
            }))}
          />

          <Select
            label="SubGroup"
            placeholder="Select SubGroup"
            value={subGroupId}
            onChange={(e) => setSubGroupId(e.target.value)}
            disabled={!filteredSubGroups.length}
            options={filteredSubGroups.map((sub) => ({
              value: sub.value,
              label: sub.label,
            }))}
          />

          <Textinput
            label="LedgerName"
            placeholder="Enter AccLedgerName Name here"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Textinput
            label="Opening Balance"
            placeholder="Enter Opening Balance"
            type="text"
            value={opening_balance}
            onChange={(e) => setOpeningBalance(e.target.value)}
          />
          <Textinput
            label="Current Balance"
            placeholder="Enter Current Balance"
            type="text"
            value={current_balance}
            onChange={(e) => setCurrentBalance(e.target.value)}
          />
          <Textinput
            label="Chicks Current Balance"
            placeholder="Enter Chicks Current Balance"
            type="text"
            value={chicksCurrentBalance}
            onChange={(e) => setChicksCurrentBalance(e.target.value)}
          />
          <Textinput
            label="Others Current Balance"
            placeholder="Enter Others Current Balance"
            type="text"
            value={othersPCurrentBalance}
            onChange={(e) => setOthersPCurrentBalance(e.target.value)}
          />
          <Checkbox
            label="Is Active"
            type="checkbox"
            value={is_active}
            onChange={() => setIsActive(!is_active)}
            activeClass="outline-1 outline-primary-500 bg-primary-500"
          />
          <Checkbox
            label="Is Posting Allowed"
            type="checkbox"
            value={is_posting_allowed}
            onChange={() => setIsPostingAllowed(!is_posting_allowed)}
            activeClass="outline-1 outline-primary-500 bg-primary-500"
          />
          <Select
            label={"Nature"}
            value={nature}
            onChange={(e) => setNature(e.target.value)}
            options={[
              { label: "Debit", value: "Debit" },
              { label: "Credit", value: "Credit" },
            ]}
            className="my-4"
          />
          <Textarea
            label="Description"
            placeholder="Description Details here"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
      </form>
    </UpdateModal>
  );
};

export default UpdateAccountLedgerNameModal;
