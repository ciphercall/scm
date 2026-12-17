import React, { useState, useEffect } from 'react';

// import React from "react";
import DeshboardService from '@/services/DashboardService';
import { message } from '@/constant/data';

const TrackingParcel = () => {
  // Employees list
  const [useractivity, setUseractivity] = useState([]);

  // This gets the params from URL
  // const [searchParams] = useSearchParams();

  async function getList(sp = null) {
    try {
      // Declare variables like this
      let user_id, module_name, message, created_at;
      // if sp exists then take the values conditionally
      if (sp) {
        user_id = sp.get('user_id');
        module_name = sp.get('module_name');
        message = sp.get('message');
        created_at = sp.get('created_at');
      }
      const data = await new DeshboardService().getList(
        user_id,
        module_name,
        message,
        created_at
      );
      setUseractivity(data);
    } catch (err) {
      console.log(err);
    }
  }

  // Runs once, to get data
  useEffect(() => {
    // Call with params from URL
    getList();
  }, []);
  return (
    <ul className='relative ltr:pl-2 rtl:pr-2'>
      {useractivity.map((activity, i) => (
        <li
          key={i}
          className={`
               ${
                 activity.user_id === '2'
                   ? 'before:opacity-100'
                   : ' before:opacity-100'
               }

                 ltr:border-l-2 rtl:border-r-2 border-slate-100 dark:border-slate-700 pb-4 
                 last:border-none ltr:pl-[22px] rtl:pr-[22px] relative before:absolute ltr:before:left-[-8px] 
                 rtl:before:-right-2 before:top-[0px] before:rounded-full before:w-4 before:h-4
                  before:bg-slate-900 dark:before:bg-slate-600 before:leading-[2px] 
                  before:content-[url('@/assets/images/all-img/ck.svg')] `}
        >
          <div className='p-[10px] relative top-[-20px]'>
            <h2 className='text-sm font-medium dark:text-slate-400-900 mb-1 text-slate-600'>
              {activity.user_name}
            </h2>

            <p className='text-xs capitalize dark:text-slate-400'>
              {activity.message}
            </p>
            <p className='text-xs capitalize dark:text-slate-400'>
              {activity.created_at}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
};

export default TrackingParcel;
