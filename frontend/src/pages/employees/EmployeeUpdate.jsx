import { useEffect, useState, Fragment } from "react";
import Select from "../../components/ui/Select";
import Textinput from "../../components/ui/Textinput";
import Fileinput from "@/components/ui/Fileinput";
import Textarea from "../../components/ui/Textarea";
import Button from "../../components/ui/Button";
import Loading from "@/components/Loading";
import Alert from "@/components/ui/Alert";
import EmployeeService from "@/services/EmployeeService";
import CandidateService from "@/services/CandidateService";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Icon from "@/components/ui/Icon";
import Card from "@/components/ui/Card";
import { getErrorMessage } from "@/lib/errorEnvelope";
const steps = [
  {
    id: 1,
    title: "Basic Info",
  },
  {
    id: 2,
    title: "Address Info",
  },
  {
    id: 3,
    title: "Document Info",
  },
];
const EmployeeUpdate = () => {
  const navigate = useNavigate();
  const params = useParams();
  const { id } = params;

  const [details, setDetails] = useState(null);

  // Supplementary states
  const [candidates, setCandidates] = useState([]);

  // Form state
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

  useEffect(() => {
    if (details) {
      // setCandidateCode(details.candidate?.id || "");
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
      setStatus(details.status || "");
    }
  }, [details]);
  // UX state
  const [success, setSuccess] = useState("");
  const [readLoading, setReadLoading] = useState(false);
  const [uLoading, setULoading] = useState(false);
  const [error, setError] = useState("");
  const [valMsgs, setValMsgs] = useState({});
  const [loading, setLoading] = useState(false);

  const [stepNumber, setStepNumber] = useState(0);

  useEffect(() => {
    // console.log("step number changed");
  }, [stepNumber]);

  const handlePrev = () => {
    setStepNumber(stepNumber - 1);
  };

  async function handleUpdate(e) {
    e.preventDefault();

    const totalSteps = steps.length;

    if (stepNumber === totalSteps - 1) {
    } else {
      setStepNumber(stepNumber + 1);
      return;
    }

    setULoading(true);
    try {
      setSuccess("");
      setError("");

      const payload = new FormData();
      payload.append("_method", "PATCH");
      // payload.append("candidateCode", candidateCode);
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
      payload.append("status", status);

      if (image?.name) {
        payload.append("image", image);
      }
      const svc = new EmployeeService();
      const data = await svc.update(details?.id, payload);
      const msg = "Employee updated successfully";
      setSuccess(msg);
      toast.success(msg);
      navigate("/employees");
    } catch (err) {
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      console.log(err);
      setValMsgs(err?.response?.data?.errors);
    }
    setULoading(false);
  }
  // Helper data
  // async function getSupplements() {
  //   try {
  //     const canData = await new CandidateService().selectedCandidate();

  //     const cans = canData?.map((can) => ({
  //       label: `${can?.firstName} ${can?.lastName} (${can?.candidateCode})`,
  //       value: can?.id,
  //     }));

  //     setCandidates(cans);
  //   } catch (err) {
  //     console.log(err);
  //   }
  // }
  async function getOne(id) {
    setReadLoading(true);
    try {
      const data = await new EmployeeService().getOne(id);
      setDetails(data);
    } catch (err) {
      console.log(err);
    }
    setReadLoading(false);
  }

  useEffect(() => {
    getOne(id);
    // getSupplements();
  }, []);

  if (readLoading) return <Loading />;

  return (
    <>
      <div className="flex justify-end my-2 gap-4">
        <Link to="/employees">
          <Button
            text="Back"
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500 "
          />
        </Link>
      </div>
      <div>
        <Card title="Update Employee">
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

            <div className="conten-box">
              <form onSubmit={handleUpdate}>
                {stepNumber === 0 && (
                  <div>
                    <div className="grid md:grid-cols-3 grid-cols-1 gap-5 pt-10">
                      {/* <Select
                        label="Candidate"
                        placeholder="Select Candidate"
                        options={candidates}
                        value={candidateCode}
                        onChange={(e) => setCandidateCode(e.target.value)}
                      /> */}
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
                        required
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
                        
                      />
                      <Textarea
                        label="Current Address"
                        placeholder="Enter Current Address here"
                        value={current_address}
                        onChange={(e) => setCurrentAddress(e.target.value)}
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
                    <div>
                      <div className="grid md:grid-cols-3 grid-cols-1 gap-5 pt-10">
                        <Textinput
                          label="NID Number"
                          placeholder="Enter NID No"
                          type="text"
                          value={nid}
                          onChange={(e) => setNid(e.target.value)}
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
                    text={stepNumber !== steps.length - 1 ? "next" : "update"}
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
      </div>
    </>
  );
};

export default EmployeeUpdate;
