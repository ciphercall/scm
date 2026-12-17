import React from 'react';
import CheckImage from '@/assets/images/icon/ck-white.svg';
const Checkbox = ({
  id,
  dataIndex = 0,
  disabled,
  label,
  value,
  name,
  onChange,
  activeClass = 'ring-black-500  bg-slate-900 dark:bg-slate-700 dark:ring-slate-700 '
}) => {
  return (
    <label
      className={`flex items-center ${
        disabled ? ' cursor-not-allowed opacity-50' : 'cursor-pointer'
      }`}
      id={id}
    >
      <input
        type='checkbox'
        className='hidden'
        data-index={dataIndex}
        name={name}
        checked={value}
        onChange={onChange}
        htmlFor={id}
        disabled={disabled}
      />
      <span
        className={`h-4 w-4 border flex-none border-slate-1000 dark:border-slate-800 rounded 
        inline-flex ltr:mr-3 rtl:ml-3 relative transition-all duration-150
        ${
          value
            ? activeClass + ' ring-2 ring-offset-2 dark:ring-offset-slate-800 '
            : 'bg-sky-300 dark:bg-sky-300 dark:border-slate-100'
        }
        `}
      >
        {value && (
          <img
            src={CheckImage}
            alt=''
            className='h-[10px] w-[10px] block m-auto'
          />
        )}
      </span>
      <span className='text-slate-1000 dark:text-white text-sm leading-6 capitalize'>
        {label}
      </span>
    </label>
  );
};

export default Checkbox;
