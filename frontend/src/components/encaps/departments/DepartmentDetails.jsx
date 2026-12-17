import React from 'react';
import { KeyValuePair } from '../employees/EmployeeDetails';

const DepartmentDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>; 
  }
  return (
    <div className='text-left'>
      <KeyValuePair name={'Name'} value={details?.name} />
      <KeyValuePair name={'Description'} value={details?.description} />
      <KeyValuePair name={'Location'} value={details?.depLocation} />
      <KeyValuePair name={'Status'} value={details?.status} />
    </div>
  );
};

export default DepartmentDetails;
