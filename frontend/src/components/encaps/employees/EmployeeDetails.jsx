import React from 'react';

export const KeyValuePair = ({ name, value }) => {
  return (
    <div className='grid grid-cols-2 px-4 py-2'>
      <div className='font-bold'>{name}</div>
      <div className=''>{value}</div>
    </div>
  );
};

const EmployeeDetails = ({ details }) => {
  return (
    <div className='text-left'>
      <img
        className='w-[100px] h-[100px] rounded-full object-cover mb-4 mx-4'
        src={details?.image}
      />

      <KeyValuePair value={details?.first_name} name='First Name' />
      <KeyValuePair value={details?.last_name} name='Last Name' />
      <KeyValuePair value={details?.phone_number} name='Phone' />
      <KeyValuePair value={details?.family_number} name='Family Number' />
      <KeyValuePair value={details?.email} name='Email' />
      <KeyValuePair value={details?.nid} name='NID' />
      <KeyValuePair value={details?.passport} name='Passport' />
      <KeyValuePair value={details?.dob} name='Date of Birth' />
      <KeyValuePair value={details?.doj} name='Date of Joining' />
      <KeyValuePair value={details?.gender} name='Gender' />
      <KeyValuePair value={details?.marital_status} name='Marital Status' />
      <KeyValuePair
        value={details?.current_address}
        name='Current Address'
      />
      <KeyValuePair
        value={details?.permanent_address}
        name='Permanent Address'
      />
      <KeyValuePair value={details?.bank_details} name='Bank Details' />
      <KeyValuePair value={details?.status} name='Status' />
    </div>
  );
};

export default EmployeeDetails;
