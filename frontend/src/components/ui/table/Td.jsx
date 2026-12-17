import React from 'react';

const Td = ({ children, className = '', ...rest }) => {
  return (
    <td
      {...rest}
      className={`table-td border border-slate-400 dark:bg-slate-800 dark:border-slate-700  break-words  text-center normal-case print:text-black-800 ${className}`}
    >
      {children}
    </td>
  );
};

export default Td;
