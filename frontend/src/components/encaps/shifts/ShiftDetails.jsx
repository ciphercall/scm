import React from "react";

export const KeyValuePair = ({ name, value }) => {
  return (
    <div className="grid grid-cols-2 px-4 py-2">
      <div className="font-bold">{name}</div>
      <div className="">{value}</div>
    </div>
  );
};

const ShiftDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>; 
  }
  return (
    <div className="text-left">
      <KeyValuePair value={details?.shiftName} name="Shift Name" />
      <KeyValuePair value={details?.department?.name} name="Department" />
      <KeyValuePair value={details?.sector?.name} name="Sector" />
      <KeyValuePair value={details?.startTime} name="Start Time" />
      <KeyValuePair value={details?.endTime} name="End Time" />
    </div>
  );
};

export default ShiftDetails;
