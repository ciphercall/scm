import React from "react";

export const KeyValuePair = ({ name, value }) => {
  return (
    <div className='grid grid-cols-2 px-4 py-2'>
      <div className='font-bold'>{name}</div>
      <div className=''>{value}</div>
    </div>
  );
};

function showDistricts(districts = []) {
  return districts?.map(district => district?.name)?.join(', ');
}

const ZoneDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>;
  }
  return (
    <div className='text-left'>
      <KeyValuePair value={details?.zoneName} name='Zone Name' />
      <KeyValuePair value={showDistricts(details?.districts)} name='Districts' />
      <KeyValuePair value={details?.zonalInCharge} name='Zonal InCharge' />
      <KeyValuePair value={details?.note} name='Note' />
    </div>
  );
};

export default ZoneDetails;
