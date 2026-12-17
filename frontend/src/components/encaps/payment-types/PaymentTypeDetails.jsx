import React from "react";

export const KeyValuePair = ({ name, value }) => {
  return (
    <div className='grid grid-cols-2 px-4 py-2'>
      <div className='font-bold'>{name}</div>
      <div className=''>{value}</div>
    </div>
  );
};

const PaymentTypeDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>;
  }
  return (
    <div className='text-left'>
      <KeyValuePair value={details?.name} name='Payment Name' />
      <KeyValuePair value={details?.note} name='Note' />
    </div>
  );
};

export default PaymentTypeDetails;
