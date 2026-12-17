import React from 'react';

const Th = ({ scope = 'col', children, className = '' }) => {
  return (
    <th
      scope={scope}
      className={`table-th  break-words border border-slate-400 dark:bg-slate-800 dark:border-slate-700  capitalize text-center print:text-black-800 ${className}`}
    >
      {children}
    </th>
  );
};

export default Th;
