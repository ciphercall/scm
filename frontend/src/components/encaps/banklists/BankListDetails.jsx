import React from 'react';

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

const isTruthyValue = (value) => {
  const normalized = String(value ?? '').toLowerCase();
  return normalized === 'yes' || normalized === 'true' || normalized === '1';
};

// StatusBadge component to handle the color of status based on its value
const StatusBadge = ({ status }) => {
  const statusColors = {
    active: 'bg-green-500 text-white',
    inactive: 'bg-red-500 text-white',
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-sm font-semibold ${statusColors[status] || 'bg-slate-500 text-white'}`}
    >
      {status || 'unknown'}
    </span>
  );
};

const BankListDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>;
  }

  return (
    <div className='mx-auto w-full max-w-4xl rounded-lg bg-white p-4 shadow-lg dark:bg-gray-800 sm:p-6'>
      <h2 className='mb-4 text-center text-2xl font-bold text-gray-800 dark:text-white'>
        Bank List Details
      </h2>

      <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)]'>
        <div className='divide-y divide-slate-200 dark:divide-slate-700'>
          <KeyValuePair value={details?.company?.nameEn} name={'Company'} />
          <KeyValuePair
            value={details?.shortName || 'N/A'}
            name='Bank Short Name'
          />
          <KeyValuePair
            value={details?.openingBalance}
            name='Opening Balance'
          />
          <KeyValuePair
            value={details?.bankBranch || 'Null'}
            name='Bank Branch'
          />

          <KeyValuePair
            value={details?.routingNo || 'Null'}
            name='Routing No'
          />
          <KeyValuePair
            value={isTruthyValue(details?.isCash) ? 'Cash' : 'Not cash'}
            name='Is Cash'
          />
          <KeyValuePair
            value={details?.bankAddress || 'Null'}
            name='Bank Address'
          />
        </div>

        <div className='hidden bg-blue-500/70 lg:block'></div>

        <div className='divide-y divide-slate-200 dark:divide-slate-700'>
          <KeyValuePair value={details?.bankName} name='Bank Name' />
          <KeyValuePair value={details?.accountNo} name='Account No' />
          <KeyValuePair value={details?.bankaAccountType} name='Account Type' />
          <KeyValuePair value={details?.accountHolder} name='Account Holder' />
          <KeyValuePair
            value={isTruthyValue(details?.isMobileBanking) ? 'Mobile Banking' : 'Not Mobile Banking'}
            name='Is MobileBanking'
          />

          <KeyValuePair value={details?.contactNo} name='Contact No' />
          <KeyValuePair value={details?.note} name='Note' />
        </div>
      </div>

      <div className='mt-6 text-center'>
        <span>Status :</span> <StatusBadge status={details?.status} />
      </div>
    </div>
  );
};

export default BankListDetails;
