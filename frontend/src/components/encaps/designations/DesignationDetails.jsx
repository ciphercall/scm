import React from 'react';
import { KeyValuePair } from '../employees/EmployeeDetails';

const DesignationDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>; 
  }
  return (
    <div className='text-left'>
      <KeyValuePair name={'Name'} value={details?.name} />
      <KeyValuePair name={'Department'} value={details?.department?.name} />
      <KeyValuePair name={'Leave Count'} value={details?.leaveCount} />
      <KeyValuePair name={'Description'} value={details?.description} />
      <KeyValuePair name={'Status'} value={details?.status} />
    </div>
  );
};

export default DesignationDetails;
