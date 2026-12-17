import React from 'react';

const Td = ({ children }) => {
  return (
    <td className='table-td border border-slate-400 dark:bg-slate-800 dark:border-slate-700 max-w-[60px] break-words p-1 text-center text-xs normal-case print:text-black-800'>
      {children}
    </td>
  );
};

export default Td;
