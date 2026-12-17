import React from "react";
import dayjs from "dayjs";

export const KeyValuePair = ({ name, value }) => {
  return (
    <div className="grid grid-cols-2 px-4 py-2">
      <div className="font-bold">{name}</div>
      <div className="">{value}</div>
    </div>
  );
};

const HrSettingDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>;
  }
  return (
    <div className="text-left">
      <KeyValuePair value={details?.loanInt} name="Loan Interest" />
      <KeyValuePair
        value={details?.pfInterest}
        name="Provident Fund Interest"
      />
      <KeyValuePair value={details?.totalHoliday} name="Total Holiday" />
      <KeyValuePair
        value={details?.workerOverTimeRate}
        name="Worker OverTime Rate"
      />
      <KeyValuePair
        value={details?.officerOverTimeRate}
        name="Officer OverTime Rate"
      />
      <KeyValuePair value={details?.guestMealRate} name="Guest Meal Rate" />
      <KeyValuePair value={details?.workerMealRate} name="Worker Meal Rate" />
      <KeyValuePair
        value={details?.hOfficeEmpMealRate}
        name="Employee Meal Rate"
      />
      <KeyValuePair value={details?.pfProfit} name="Provident Fund Profit" />
      <KeyValuePair
        value={dayjs(details?.goDate).format("MMMM D, YYYY")}
        name="Go Date"
      />
      <KeyValuePair
        value={details?.messDepositAmount}
        name="Mess Deposit Amount"
      />
      <KeyValuePair value={details?.probationPeriod} name="Probation Period" />
      <KeyValuePair value={details?.others} name="Others" />
      <KeyValuePair value={details?.crBy} name="CrBy" />
      <KeyValuePair value={details?.note} name="Note" />
      <KeyValuePair value={details?.status} name="Status" />
    </div>
  );
};

export default HrSettingDetails;
