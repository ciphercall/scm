import React from "react";

export const KeyValuePair = ({ name, value }) => {
  return (
    <div className='grid grid-cols-2 px-4 py-2'>
      <div className='font-bold'>{name}</div>
      <div className=''>{value}</div>
    </div>
  );
};

const QuantityTypeDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>;
  }
  return (
    <div className='text-left'>
      <KeyValuePair value={details?.name} name='Name' />
      <KeyValuePair value={details?.codeName} name='Code Name' />
      <KeyValuePair value={details?.note} name='Note' />
    </div>
  );
};

export default QuantityTypeDetails;
