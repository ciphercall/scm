import React from 'react';
import dayjs from 'dayjs';

// KeyValuePair component for individual fields with colored labels and values
const KeyValuePair = ({ name, value }) => {
  return (
    <div className='flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4'>
      <div className='text-sm font-semibold text-gray-600 dark:text-gray-300 sm:max-w-[45%]'>
        {name}
      </div>
      <div className='break-words text-sm text-gray-900 dark:text-gray-100 sm:max-w-[55%] sm:text-right'>
        {value || 'N/A'}
      </div>
    </div>
  );
};

// StatusBadge component to handle the color of status based on its value
const StatusBadge = ({ status }) => {
  const statusColors = {
    approved: 'bg-green-500 text-white',
    pending: 'bg-orange-500 text-white',
    declined: 'bg-red-500 text-white',
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-sm font-semibold ${statusColors[status] || 'bg-slate-500 text-white'}`}
    >
      {status || 'unknown'}
    </span>
  );
};

// Main FarmEggProductionDetails component
const BankTransferDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>;
  }

  return (
    <div className='mx-auto w-full max-w-4xl rounded-lg bg-white p-4 shadow-lg dark:bg-gray-800 sm:p-6'>
      <h2 className='mb-4 text-center text-2xl font-bold text-gray-800 dark:text-white'>
        Bank Transfer Details
      </h2>

      <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)]'>
        <div className='divide-y divide-slate-200 dark:divide-slate-700'>
          <KeyValuePair value={details?.btrId} name={'Bank Transfer Id:'} />
          <KeyValuePair value={details?.bankFrom?.bankName} name='Bank From:' />
          <KeyValuePair value={details?.trPurpose} name='Transfer Purpose:' />
          <KeyValuePair value={details?.chequeNo || 'N/A'} name='Cheque No:' />
          <KeyValuePair
            value={details?.transactionId || 'N/A'}
            name='Transaction Id:'
          />
          <KeyValuePair value={details?.note} name='Note:' />
          <KeyValuePair value={details?.entryBy} name='Entry By:' />
        </div>

        <div className='hidden bg-blue-500/70 lg:block'></div>

        <div className='divide-y divide-slate-200 dark:divide-slate-700'>
          <KeyValuePair
            value={details?.transactionDate ? dayjs(details?.transactionDate).format('MMMM D, YYYY') : 'N/A'}
            name='Transfer Date:'
          />
          <KeyValuePair value={details?.bankTo?.bankName} name='Bank To:' />
          <KeyValuePair value={details?.modeOfTransfer} name='Transfer Mode:' />
          <KeyValuePair
            value={details?.chequeDate || 'N/A'}
            name='Cheque Date:'
          />
          <KeyValuePair value={details?.transferType} name='Transfer Type:' />
          <KeyValuePair value={details?.amount} name='Amount:' />
          <KeyValuePair value={details?.appBy} name='Approved By:' />
        </div>
      </div>

      <div className='mt-6 text-center'>
        <span>Status :</span> <StatusBadge status={details?.status} />
      </div>
    </div>
  );
};

export default BankTransferDetails;
