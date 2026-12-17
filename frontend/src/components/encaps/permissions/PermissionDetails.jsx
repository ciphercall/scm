import React from 'react';
import KeyValuePair from '@/components/ui/KeyValuePair';
import Loading from '@/components/Loading';

const PermissionDetails = ({ details }) => {
  if (!details) {
    return <Loading />;
  }
  return (
    <div className='text-left'>
      <KeyValuePair name={'Name'} value={details?.name} />
      <KeyValuePair name={'Description'} value={details?.description} />
    </div>
  );
};

export default PermissionDetails;
