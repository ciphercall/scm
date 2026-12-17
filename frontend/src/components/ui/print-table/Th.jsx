import React from 'react';

const Th = ({ scope = 'col', children }) => {
  return (
    <th
      scope={scope}
      className='table-th p-1 break-words border border-slate-400 dark:bg-slate-800 dark:border-slate-700 max-w-[60px] text-xs capitalize text-center print:text-black-800'
    >
      {children}
    </th>
  );
};

export default Th;
