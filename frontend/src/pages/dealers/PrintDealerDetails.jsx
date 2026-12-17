import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "@/components/ui/Icon";
import Card from "@/components/ui/Card";
import BasicArea from "../chart/appex-chart/BasicArea";
import Button from "../../components/ui/Button";

// import images
import ProfileImage from "@/assets/images/users/user-1.jpg";
import KeyValuePair from "@/components/ui/KeyValuePair";
import LetterHead from "@/components/encaps/print/LetterHead";
import DealerService from "@/services/DealerService";
import dayjs from "dayjs";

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

const PrintDealerDetails = () => {
  const params = useParams();
  const { id } = params;

  function print() {
    window.print();
  }
  const [details, setDetails] = useState(null);

  async function getOne(id) {
    try {
      const data = await new DealerService().getOne(id);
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
      <div>
        <LetterHead />
        <div className="flex gap-4 print:hidden">
          <Button
            onClick={() => print()}
            text={"print"}
            icon={"heroicons:printer"}
            className="btn-sm bg-success-600"
            textColor="text-black"
          />
          <Link to={`/dealer-details/${details?.id}`}>
            <Button
              text="Back"
              icon="heroicons:arrow-left"
              className="btn-sm bg-primary-500"
            />
          </Link>
        </div>
        <br />
        <div>
          <div className="profile-page space-y-5">
            <div className="profiel-wrap relative z-[1] items-end justify-between space-y-6 rounded-lg bg-white px-[35px] pb-10 pt-10 dark:bg-slate-800 md:pt-[84px] lg:flex lg:space-y-0">
              <div className="absolute left-0 top-0 z-[-1] h-[150px] w-full rounded-t-lg bg-slate-900 dark:bg-slate-700 md:h-1/3"></div>
              <div className="profile-box flex-none text-center md:text-start">
                <div className="items-end md:flex md:space-x-6 rtl:space-x-reverse">
                  <div className="flex-1">
                    <div className="text-base font-medium text-slate-900 dark:text-slate-300">
                      Trade License No: {details?.tradeLicenseNo}
                    </div>
                  </div>
                </div>
              </div>
              <div className="profile-info-500 max-w-[516px] flex-1 space-y-4 text-center md:flex md:space-y-0 md:text-start">
                <div className="flex-1">
                  <div className="text-base font-medium text-slate-900 dark:text-slate-300">
                    {details?.dealerCode}
                  </div>
                  <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                    Dealer Code
                  </div>
                </div>
                <div className="flex-1">
                  <div className="text-base font-medium text-slate-900 dark:text-slate-300">
                    {details?.contactPerson}
                  </div>
                  <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                    Contact Person
                  </div>
                </div>
                <div className="flex-1">
                  <div className="text-base font-medium text-slate-900 dark:text-slate-300">
                    {details?.phone}
                  </div>
                  <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                    Mobile
                  </div>
                </div>
                <div className="flex-1">
                  <div className="text-base font-medium text-slate-900 dark:text-slate-300">
                    {details?.email}
                  </div>
                  <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                    Email
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-12 lg:col-span-4">
                <Card title="Dealer Info">
                  <ul className="list space-y-8">
                    {/* <ProfileInfoCard
                      icon={<Icon icon='heroicons:code-bracket-square' />}
                      name='Dealer code'
                      value={details?.dealerCode}
                    /> */}
                    <ProfileInfoCard
                      icon={<Icon icon="heroicons:check-badge" />}
                      name="Is Due Able"
                      value={details?.isDueable ? "DueAble" : "Not DueAble"}
                    />
                    <ProfileInfoCard
                      icon={
                        <Icon icon="heroicons:ellipsis-horizontal-circle" />
                      }
                      name="Due Limit"
                      value={details?.dueLimit}
                    />
                    <ProfileInfoCard
                      icon={<Icon icon="heroicons:bolt" />}
                      name="Zone"
                      value={details?.zone?.zoneName}
                    />
                    <ProfileInfoCard
                      icon={<Icon icon="heroicons:bolt" />}
                      name="Division"
                      value={details?.division?.name}
                    />
                    <ProfileInfoCard
                      icon={<Icon icon="heroicons:bolt" />}
                      name="District"
                      value={details?.district?.name}
                    />
                    <ProfileInfoCard
                      icon={<Icon icon="heroicons:bolt" />}
                      name="Upazila"
                      value={details?.upazila?.name}
                    />
                    <ProfileInfoCard
                      icon={<Icon icon="heroicons:user-circle" />}
                      name="Reference By"
                      value={details?.referenceBy}
                    />
                    <ProfileInfoCard
                      icon={<Icon icon="heroicons:user-circle" />}
                      name="Created By"
                      value={details?.crBy}
                    />
                    <ProfileInfoCard
                      icon={<Icon icon="heroicons:user-circle" />}
                      name="Approved By"
                      value={details?.appBy}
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
                  <div className="flex-1">
                    <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                      Trade Name:
                      <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                        {details?.tradeName}
                      </div>
                      <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                        {details?.tradeNameBn}
                      </div>
                    </div>
                  </div>
                </Card>
                <Card className="text-left">
                  <div className="flex-1">
                    <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                      Address:
                      <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                        {details?.address}
                      </div>
                      <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                        {details?.addressBn}
                      </div>
                    </div>
                  </div>
                </Card>
                {/* <Card className='text-left'>
                  <div className='flex-1'>
                    <div className='text-sm text-slate-600 font-light dark:text-slate-300'>
                      Contact Person:
                      <div className='text-base text-slate-900 dark:text-slate-300 font-medium mb-1'>
                        {details?.contactPerson}
                      </div>
                    </div>
                  </div>
                </Card> */}
                <Card className="text-left">
                  <div className="flex-1">
                    <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                      Shipping Address:
                      <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                        {details?.shippingAddress}
                      </div>
                    </div>
                  </div>
                </Card>
                <Card className="text-left">
                  <div className="flex-1">
                    <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                      Guarantor:
                      <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                        {details?.guarantor}
                      </div>
                    </div>
                  </div>
                </Card>
                <Card className="text-left">
                  <div className="flex-1">
                    <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                      Guarantor Person:
                      <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                        {details?.guarantorPerson}
                      </div>
                    </div>
                  </div>
                </Card>
                <Card className="text-left">
                  <div className="flex-1">
                    <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                      guarantor By Check:
                      <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                        {details?.guarantorByCheck?.checkNumber},{" "}
                        {details?.guarantorByCheck?.bankName}
                      </div>
                    </div>
                  </div>
                </Card>
                <Card className="text-left">
                  <div className="flex-1">
                    <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                      Dealer Type:
                      <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                        {details?.dealerType}
                      </div>
                    </div>
                  </div>
                </Card>
                <Card className="text-left">
                  <div className="flex-1">
                    <div className="text-sm font-light text-slate-600 dark:text-slate-300">
                      Dealer Group:
                      <div className="mb-1 text-base font-medium text-slate-900 dark:text-slate-300">
                        {details?.dealerGroup}
                      </div>
                    </div>
                  </div>
                </Card>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default PrintDealerDetails;
