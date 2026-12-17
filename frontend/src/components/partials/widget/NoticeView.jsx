import React, { useState, useEffect } from "react";
import DashboardService from "@/services/DashboardService";
import Card from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import dayjs from "dayjs";
import meetsImage1 from '@/assets/images/svg/sk.svg';

const NoticeView = () => {
  const [notices, setNotices] = useState([]);

  useEffect(() => {
    async function fetchData() {
      try {
        const data = await new DashboardService().getNoticeDashboard();
        setNotices(data);
      } catch (err) {
        console.error(err);
      }
    }
    fetchData();
  }, []);

  return (
    <div className="lg:col-span-4 col-span-12 space-y-5">
      <Card title="Notices">
        <ul className="divide-y divide-slate-100 dark:divide-slate-700">
          {notices.map((notice, i) => (
            <li key={i} className="block py-[10px]">
              <div className="flex space-x-2 rtl:space-x-reverse">
                <div className="flex-1 flex space-x-2 rtl:space-x-reverse">
                  <div className="flex-none">
                    <div className="h-8 w-8">
                      <img
                        src={meetsImage1}
                        alt=""
                        className="block w-full h-full object-cover rounded-full border hover:border-white border-transparent"
                      />
                    </div>
                  </div>
                  <div className="flex-1">
                    <span className="block text-slate-600 text-sm dark:text-slate-300 mb-1 font-medium">
                      {notice.nTitle}
                    </span>
                    <span className="flex font-normal text-xs dark:text-slate-400 text-slate-500">
                      <span className="text-base inline-block mr-1">
                        <Icon icon="heroicons-outline:video-camera" />
                      </span>
                      {notice.content}
                    </span>
                  </div>
                </div>
                <div className="flex-none">
                  <span className="block text-xs text-slate-600 dark:text-slate-400">
                    {dayjs(notice?.postDate).format("MMMM D, YYYY")}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
};

export default NoticeView;
