import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "@/components/ui/Icon";
import Card from "@/components/ui/Card";
import BasicArea from "../chart/appex-chart/BasicArea";
import Button from "../../components/ui/Button";
import defaultVector from "../../assets/images/avatar/no-image.svg";
import dayjs from "dayjs";

// import images
import ProfileImage from "@/assets/images/users/user-1.jpg";
import EmployeeService from "@/services/EmployeeService";
import KeyValuePair from "@/components/ui/KeyValuePair";

const EmployeeImage = ({ imageUrl }) => {
  const handleImageError = (e) => {
    // Set the src to the default vector image URL
    e.target.src = defaultVector;
  };

  return (
    <div className="inline-flex items-center justify-center">
      <img
        src={imageUrl}
        className="h-full w-full rounded-full object-cover"
        alt="Employee"
        onError={handleImageError}
      />
    </div>
  );
};
export const ProfileInfoCard = ({ icon, name, value }) => {
  return (
    <>
      <li className="flex space-x-3 rtl:space-x-reverse">
        <div className="flex-none text-2xl text-slate-600 dark:text-slate-300">
          {icon}
        </div>
        <div className="flex-1">
          <div className="mb-1 text-xs uppercase leading-[12px] text-slate-500 dark:text-slate-300">
            {name?.toUpperCase()}
          </div>
          <a className="text-base text-slate-600 dark:text-slate-50">{value}</a>
        </div>
      </li>
    </>
  );
};

const EmployeeDetails = () => {
  const params = useParams();
  const { id } = params;

  function print() {
    window.print();
  }
  const [details, setDetails] = useState(null);

  async function getOne(id) {
    try {
      const data = await new EmployeeService().getOne(id);
      setDetails(data);
    } catch (err) {
      console.log(err);
    }
  }

  useEffect(() => {
    getOne(id);
  }, []);

  return (
    <>
      <div className="my-2 flex justify-end gap-4">
        <Link to="/employees">
          <Button
            text="Back"
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500"
          />
        </Link>
        {/* Send ID like this */}
        <Link to={`/_print/empd/${details?.id}`}>
          <Button
            text={"print"}
            icon={"heroicons:printer"}
            className="btn-sm bg-success-600"
            textColor="text-black"
          />
        </Link>
      </div>
      <br />
      <div>
        <div className="profile-page space-y-5">
          <div className="profiel-wrap relative z-[1] items-end justify-between space-y-6 rounded-lg bg-white px-[35px] pb-10 pt-10 dark:bg-slate-800 md:pt-[84px] lg:flex lg:space-y-0">
            <div className="absolute left-0 top-0 z-[-1] h-[150px] w-full rounded-t-lg bg-slate-900 dark:bg-slate-700 md:h-1/2"></div>
            <div className="profile-box flex-none text-center md:text-start">
              <div className="items-end md:flex md:space-x-6 rtl:space-x-reverse">
                <div className="flex-none">
                  <div className="relative mb-4 ml-auto mr-auto h-[140px] w-[140px] rounded-full ring-4 ring-slate-100 md:mb-0 md:ml-0 md:mr-0 md:h-[186px] md:w-[186px]">
                    {/* <img
                      src={details?.image}
                      alt=""
                      className="w-full h-full object-cover rounded-full"
                    /> */}
                    <EmployeeImage imageUrl={details?.image} />
                  </div>
                </div>
                <div className="flex-1">
                  <div className="mb-[3px] text-2xl font-medium text-slate-900 dark:text-slate-200">
                    {details?.first_name} {details?.last_name}
                  </div>
                  {/* <div className="text-base font-light text-slate-700 dark:text-slate-300">
                  Designation: {details?.designation.name}
                </div> */}
                </div>
              </div>
            </div>

            <div className="profile-info-500 max-w-[516px] flex-1 space-y-4 text-center md:flex md:space-y-0 md:text-start">
              <div className="flex-1">
                <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                  {details?.phone_number}
                </div>
                <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                  phone Number
                </div>
              </div>
              <div className="flex-1">
                <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                  {details?.email}
                </div>
                <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                  E-Mail
                </div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-12 gap-6">
            <div className="col-span-12 lg:col-span-4">
              <Card title="Personal Info">
                <ul className="list space-y-8">
                  <ProfileInfoCard
                    icon={<Icon icon="heroicons:envelope" />}
                    name="EMAIL"
                    value={details?.email}
                  />
                  <ProfileInfoCard
                    icon={<Icon icon="heroicons:phone-arrow-up-right" />}
                    name="PHONE"
                    value={details?.phone_number}
                  />
                  <ProfileInfoCard
                    icon={<Icon icon="heroicons:phone-arrow-up-right" />}
                    name="Family Number"
                    value={details?.family_number}
                  />
                  <ProfileInfoCard
                    icon={<Icon icon="heroicons:calendar-days" />}
                    name="Date of Joining"
                    value={dayjs(details?.doj).format("MMMM D, YYYY")}
                  />
                  <ProfileInfoCard
                    icon={<Icon icon="heroicons:user-circle" />}
                    name="Gender"
                    value={details?.gender}
                  />
                  <ProfileInfoCard
                    icon={<Icon icon="bi:calendar-date-fill" />}
                    name="Date of Birth"
                    value={dayjs(details?.dob).format("MMMM D, YYYY")}
                  />
                  <ProfileInfoCard
                    icon={<Icon icon="heroicons:map" />}
                    name="Marital Status"
                    value={details?.marital_status}
                  />
                  <ProfileInfoCard
                    icon={<Icon icon="heroicons:identification" />}
                    name="Blood Group"
                    value={details?.blood_group}
                  />
                  <ProfileInfoCard
                    icon={<Icon icon="heroicons:identification" />}
                    name="NID"
                    value={details?.nid}
                  />
                  <ProfileInfoCard
                    icon={<Icon icon="heroicons:identification" />}
                    name="Passport"
                    value={details?.passport}
                  />
                  <ProfileInfoCard
                    icon={<Icon icon="heroicons:information-circle" />}
                    name="Status"
                    value={details?.status}
                  />
                </ul>
              </Card>
            </div>
            <div className="col-span-12 lg:col-span-8">
              <Card className="text-left">
                <h6 className="my-4 px-4">Address Information</h6>
                <div className="flex-1">
                  <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                    Present Address :
                    <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                      {details?.current_address}
                    </div>
                  </div>
                </div>
                <br />
                <div className="flex-1">
                  <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                    Permanent Address :
                    <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                      {details?.permanent_address}
                    </div>
                  </div>
                </div>
              </Card>
              <Card className="text-left">
                <h6 className="my-4 px-4">Attendance Information</h6>
                <div className="flex-1">
                  <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                    Attendance details:
                    <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                      {/* {details?.experience} */}
                    </div>
                  </div>
                </div>
              </Card>
              <Card className="text-left">
                <h6 className="my-4 px-4">Salary Information</h6>
                <div className="flex-1">
                  <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                    Salary details:
                    <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                      {/* {details?.experience} */}
                    </div>
                  </div>
                </div>
              </Card>
              <Card className="text-left">
                <h6 className="my-4 px-4">Provident Fund Information</h6>
                <div className="flex-1">
                  <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                    Provident Funds:
                    <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                      {/* {details?.experience} */}
                    </div>
                  </div>
                </div>
              </Card>
              <Card className="text-left">
                <h6 className="my-4 px-4">Loan Information</h6>
                <div className="flex-1">
                  <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                    Loan Details:
                    <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                      {/* {details?.experience} */}
                    </div>
                  </div>
                </div>
              </Card>
              <Card className="text-left">
                <h6 className="my-4 px-4">Leave Information</h6>
                <div className="flex-1">
                  <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                    Leaves:
                    <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                      {/* {details?.experience} */}
                    </div>
                  </div>
                </div>
              </Card>
              <Card className="text-left">
                <h6 className="my-4 px-4">Others Information</h6>
                <div className="flex-1">
                  <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                    Others:
                    <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                      {/* {details?.experience} */}
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default EmployeeDetails;
