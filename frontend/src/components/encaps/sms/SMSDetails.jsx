import React from 'react';
import { KeyValuePair } from '../employees/EmployeeDetails';

const SMSDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>; 
  }
  return (
    <div className='text-left'>
      <KeyValuePair name={'API Key'} value={details?.apiKey} />
      <KeyValuePair name={'Sender ID'} value={details?.senderId} />
      <KeyValuePair name={'Language'} value={details?.language} />
      <KeyValuePair name={'Type'} value={details?.type} />
      <KeyValuePair name={'URL'} value={details?.url} />
      <KeyValuePair name={'Header Text EN'} value={details?.headerTxtEn} />
      <KeyValuePair name={'Header Text BN'} value={details?.headerTxtBn} />
      <KeyValuePair name={'Footer Text EN'} value={details?.headerTxtEn} />
      <KeyValuePair name={'Footer Text BN'} value={details?.headerTxtBn} />
    </div>
  );
};

export default SMSDetails;
