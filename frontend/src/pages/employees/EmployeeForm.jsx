import React, { useEffect, useState } from "react";
import Select from "@/components/ui/Select";
import Textinput from "@/components/ui/Textinput";
import Fileinput from "@/components/ui/Fileinput";
import Textarea from "@/components/ui/Textarea";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import { toast } from "react-toastify";
import { Link, useNavigate } from "react-router-dom";
import Alert from "@/components/ui/Alert";
import EmployeeService from "@/services/EmployeeService";
import { getErrorMessage } from "@/lib/errorEnvelope";
// import CandidateService from "@/services/CandidateService";
// import InterviewService from "@/services/InterviewService";

const steps = [
  { id: 1, title: "Basic Info" },
  { id: 2, title: "Address Info" },
  { id: 3, title: "Document Info" },
];

const EmployeeForm = () => {
  // Supplementary states
  const [candidates, setCandidates] = useState([]);

  // UX
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  // flow
  const [flow, setFlow] = useState("");

  // const [candidateCode, setCandidateCode] = useState("");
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
  const [status, setStatus] = useState("");
  const [stepNumber, setStepNumber] = useState(0);

  const navigate = useNavigate();

  useEffect(() => {
    getSupplements();
  }, []);

  const handlePrev = () => {
    setStepNumber(stepNumber - 1);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const totalSteps = steps.length;

    if (stepNumber === totalSteps - 1) {
      // Do nothing
    } else {
      setStepNumber(stepNumber + 1);
      return;
    }

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      const payload = new FormData();
      // payload.append("candidateCode", candidateCode);
      payload.append("first_name", first_name);
      payload.append("last_name", last_name);
      payload.append("doj", doj);
      payload.append("image", image);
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
      payload.append("status", status);

      const data = await new EmployeeService().create(payload);

      const msg = "Employee added!";
      setSuccess(msg);
      toast.success(msg);
      navigate("/employees");

      // Reset form fields
      resetFormFields();
    } catch (err) {
      console.log(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  };

  const resetFormFields = () => {
    // setCandidateCode("");
    setFirstName("");
    setLastName("");
    setDoj("");
    setImage("");
    setEmail("");
    setPhoneNumber("");
    setFamilyNumber("");
    setNid("");
    setPassport("");
    setDob("");
    setGender("");
    setMaritalStatus("");
    setBloodGroup("");
    setCurrentAddress("");
    setPermanentAddress("");
    setStatus("");
  };

  const getSupplements = async () => {
    try {
      const canData = await new CandidateService().selectedCandidate();

      const cans = canData?.map((can) => ({
        label: `${can?.firstName} ${can?.lastName} (${can?.candidateCode})`,
        value: can?.id,
      }));

      const list = await new InterviewService().getSelectedCandidates();
      console.log(list);

      setCandidates(list);
    } catch (err) {
      console.log(err);
    }
  };

  // async function getCandidate(id) {
  //   try {
  //     const data = await new CandidateService().getOne(id);

  //     setFirstName(data?.firstName);
  //     setLastName(data?.lastName);
  //     setNid(data?.nid);
  //     setPermanentAddress(data?.permanentAddress);
  //     setCurrentAddress(data?.presentAddress);
  //     setDob(data?.birthDate);
  //     setPhoneNumber(data?.phoneNumber);
  //     setGender(data?.gender);
  //     setEmail(data?.email);
  //     setBloodGroup(data?.bloodGroup);
  //     setMaritalStatus(data?.maritalStatus);
  //   } catch (err) {
  //     console.log(err);
  //   }
  // }

  // useEffect(() => {
  //   getCandidate(candidateCode);
  // },
  //  [candidateCode]);

  return (
    <>
      <div className="flex justify-end my-2 gap-4">
        <Link to="/employees">
          <Button
            text="Back"
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500"
          />
        </Link>
      </div>
      <Card title="Create Employee">
        <div>
          <div className="flex z-[5] items-center relative justify-center md:mx-8">
            {steps.map((item, i) => (
              <div
                className="relative z-[1] items-center item flex flex-start flex-1 last:flex-none group"
                key={i}
              >
                <div
                  className={`${
                    stepNumber >= i
                      ? "bg-slate-900 text-white ring-slate-900 ring-offset-2 dark:ring-offset-slate-500 dark:bg-slate-900 dark:ring-slate-900"
                      : "bg-white ring-slate-900 ring-opacity-70  text-slate-900 dark:text-slate-300 dark:bg-slate-600 dark:ring-slate-600 text-opacity-70"
                  }  transition duration-150 icon-box md:h-12 md:w-12 h-7 w-7 rounded-full flex flex-col items-center justify-center relative z-[66] ring-1 md:text-lg text-base font-medium`}
                >
                  {stepNumber <= i ? (
                    <span> {i + 1}</span>
                  ) : (
                    <span className="text-3xl">
                      <Icon icon="bx:check-double" />
                    </span>
                  )}
                </div>

                <div
                  className={`${
                    stepNumber >= i
                      ? "bg-slate-900 dark:bg-slate-900"
                      : "bg-[#E0EAFF] dark:bg-slate-700"
                  } absolute top-1/2 h-[2px] w-full`}
                ></div>
                <div
                  className={` ${
                    stepNumber >= i
                      ? " text-slate-900 dark:text-slate-300"
                      : "text-slate-500 dark:text-slate-300 dark:text-opacity-40"
                  } absolute top-full text-base md:leading-6 mt-3 transition duration-150 md:opacity-100 opacity-0 group-hover:opacity-100`}
                >
                  <span className="w-max text-center">{item.title}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="content-box">
            <form onSubmit={handleCreate}>
              {stepNumber === 0 && (
                <div>
                  <div className="grid md:grid-cols-3 grid-cols-1 gap-5 pt-10">
                    {/* <Select
                      label="Select Flow"
                      placeholder="Select Flow"
                      options={["Without Candidate", "With Candidate"].map(
                        (item) => ({
                          label: item,
                          value: item?.toLowerCase(),
                        })
                      )}
                      value={flow}
                      onChange={(e) => setFlow(e.target.value)}
                    />
                    {flow === "with candidate" ? (
                      <Select
                        label="Candidate"
                        placeholder="Select Candidate"
                        options={candidates}
                        value={candidateCode}
                        onChange={(e) => setCandidateCode(e.target.value)}
                      />
                    ) : null} */}
                    <Textinput
                      label="First Name"
                      placeholder="Enter First Name here"
                      type="text"
                      value={first_name}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                    />
                    <Textinput
                      label="Last Name"
                      placeholder="Enter Last Name here"
                      type="text"
                      value={last_name}
                      onChange={(e) => setLastName(e.target.value)}
                      required
                    />
                    <Textinput
                      label="Email"
                      placeholder="Enter Email ID here"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      // required
                      error={
                        valMsgs?.email?.length > 0
                          ? { message: valMsgs?.email[0] }
                          : null
                      }
                    />
                    <Textinput
                      label="Phone Number"
                      placeholder="Enter Phone No"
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
                    <Textinput
                      label="Family Number"
                      placeholder="Enter Family No"
                      type="text"
                      value={family_number}
                      onChange={(e) => setFamilyNumber(e.target.value)}
                    />
                    <Textinput
                      label="Date of Birth"
                      placeholder="Date of Birth"
                      type="date"
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      // required
                    />
                  </div>
                </div>
              )}
              {stepNumber === 1 && (
                <div>
                  <div className="grid md:grid-cols-3 grid-cols-1 gap-5 pt-10">
                    <Textinput
                      label="Date of Joining"
                      placeholder="Date of Joining"
                      type="date"
                      value={doj}
                      onChange={(e) => setDoj(e.target.value)}
                      required
                    />
                    <Select
                      label="Gender"
                      placeholder="Select Gender"
                      options={[
                        { label: "Male", value: "Male" },
                        { label: "Female", value: "Female" },
                      ]}
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      required
                    />
                    <Select
                      label="Blood Group"
                      placeholder="Select Blood Group"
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
                    <Select
                      label="Marital Status"
                      placeholder="Select Marital Status"
                      options={[
                        { label: "Single", value: "Single" },
                        { label: "Married", value: "Married" },
                        { label: "Divorced", value: "Divorced" },
                        { label: "Widowed", value: "Widowed" },
                      ]}
                      value={marital_status}
                      onChange={(e) => setMaritalStatus(e.target.value)}
                      // required
                    />
                    <Textarea
                      label="Current Address"
                      placeholder="Enter Current Address here"
                      value={current_address}
                      onChange={(e) => setCurrentAddress(e.target.value)}
                      required
                    />
                    <Textarea
                      label="Permanent Address"
                      placeholder="Enter Permanent Address here"
                      value={permanent_address}
                      onChange={(e) => setPermanentAddress(e.target.value)}
                    />
                  </div>
                </div>
              )}
              {stepNumber === 2 && (
                <div>
                  <div className="grid md:grid-cols-3 grid-cols-1 gap-5 pt-10">
                    <Textinput
                      label="NID Number"
                      placeholder="Enter NID No"
                      type="text"
                      value={nid}
                      onChange={(e) => setNid(e.target.value)}
                      // required
                      error={
                        valMsgs?.nid?.length > 0
                          ? { message: valMsgs?.nid[0] }
                          : null
                      }
                    />
                    <Textinput
                      label="Passport Number"
                      placeholder="Enter Passport No"
                      type="text"
                      value={passport}
                      onChange={(e) => setPassport(e.target.value)}
                    />
                    <Fileinput
                      preview
                      selectedFile={image}
                      label={image?.name || "Image"}
                      className="my-4"
                      onChange={(e) => setImage(e?.target?.files[0])}
                    />
                  </div>
                </div>
              )}
              <div
                className={`${
                  stepNumber > 0 ? "flex justify-between" : " text-right"
                } mt-10`}
              >
                {stepNumber !== 0 && (
                  <Button
                    text="prev"
                    className="btn-dark"
                    onClick={handlePrev}
                  />
                )}
                <Button
                  text={stepNumber !== steps.length - 1 ? "next" : "submit"}
                  isLoading={loading}
                  disabled={loading}
                  className="btn-dark"
                  type="submit"
                />
              </div>
            </form>
          </div>
        </div>
      </Card>
    </>
  );
};

export default EmployeeForm;
