import React from "react";

export const KeyValuePair = ({ name, value }) => {
  return (
    <div className='grid grid-cols-2 px-4 py-2'>
      <div className='font-bold'>{name}</div>
      <div className=''>{value}</div>
    </div>
  );
};

const UnitDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>;
  }
  return (
    <div className='text-left'>
      <KeyValuePair value={details?.name} name='Unit Name' />
      <KeyValuePair value={details?.qty} name='Quantity' />
      <KeyValuePair value={details?.note} name='Note' />
      <KeyValuePair value={details?.status} name='Status' />
    </div>
  );
};

export default UnitDetails;
