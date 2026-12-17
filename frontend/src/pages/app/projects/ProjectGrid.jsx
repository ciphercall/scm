import React, { useEffect, useState } from "react";
import Card from "@/components/ui/Card";
import Dropdown from "@/components/ui/Dropdown";
import { Menu } from "@headlessui/react";
import Icon from "@/components/ui/Icon";
import ProgressBar from "@/components/ui/ProgressBar";
import { removeProject, setEditItem, toggleEditModal } from "./store";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import { daysBetweenDateOnly } from "@/utils/dateOnly";

const ProjectGrid = ({ project }) => {
  const { 
    projectName, 
    startDate, 
    endDate, 
    description, 
    progress, 
    id,
    manager 
  } = project;
  
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();

  const [totaldays, setTotaldays] = useState(0);

  useEffect(() => {
    if (startDate && endDate) {
      setTotaldays(Math.abs(daysBetweenDateOnly(startDate, endDate) ?? 0));
    }
  }, [startDate, endDate]);

  const handleEdit = (item) => {
    dispatch(setEditItem(item));
    dispatch(toggleEditModal(true));
  };

  return (
    <Card>
      <header className="flex justify-between items-end">
        <div className="flex space-x-4 items-center rtl:space-x-reverse">
          <div className="flex-none">
            <div className="h-10 w-10 rounded-md text-lg bg-slate-100 text-slate-900 dark:bg-slate-600 dark:text-slate-200 flex flex-col items-center justify-center font-normal capitalize">
              {projectName?.substring(0, 2)}
            </div>
          </div>
          <div className="font-medium text-base leading-6">
            <div className="dark:text-slate-200 text-slate-900 max-w-[160px] truncate">
              {projectName}
            </div>
          </div>
        </div>
        <div>
          <Dropdown
            classMenuItems=" w-[130px]"
            label={
              <span className="text-lg inline-flex flex-col items-center justify-center h-8 w-8 rounded-full bg-gray-500-f7 dark:bg-slate-900 dark:text-slate-400">
                <Icon icon="heroicons-outline:dots-vertical" />
              </span>
            }
          >
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              <Menu.Item onClick={() => prefetchNavigate(`/projects/${id}`, { source: "action-button" })}>
                <div className="hover:bg-slate-900 hover:text-white px-4 py-2 text-sm cursor-pointer flex space-x-2 items-center capitalize">
                  <Icon icon="heroicons:eye" />
                  <span>View</span>
                </div>
              </Menu.Item>
              <Menu.Item onClick={() => handleEdit(project)}>
                <div className="hover:bg-slate-900 hover:text-white px-4 py-2 text-sm cursor-pointer flex space-x-2 items-center capitalize">
                  <Icon icon="heroicons-outline:pencil-alt" />
                  <span>Edit</span>
                </div>
              </Menu.Item>
              <Menu.Item onClick={() => dispatch(removeProject(id))}>
                <div className="hover:bg-danger-500 hover:text-white px-4 py-2 text-sm cursor-pointer flex space-x-2 items-center capitalize">
                  <Icon icon="heroicons-outline:trash" />
                  <span>Delete</span>
                </div>
              </Menu.Item>
            </div>
          </Dropdown>
        </div>
      </header>

      <div className="text-slate-600 dark:text-slate-400 text-sm pt-4 pb-8 line-clamp-2">
        {description || "No description provided."}
      </div>

      <div className="flex space-x-4 rtl:space-x-reverse">
        <div>
          <span className="block date-label">Start date</span>
          <span className="block date-text">{startDate}</span>
        </div>
        <div>
          <span className="block date-label">End date</span>
          <span className="block date-text">{endDate || "N/A"}</span>
        </div>
      </div>

      <div className="ltr:text-right rtl:text-left text-xs text-slate-600 dark:text-slate-300 mb-1 font-medium mt-4">
        {progress || 0}%
      </div>
      <ProgressBar value={progress || 0} className="bg-primary-500" />

      <div className="grid grid-cols-2 gap-4 mt-6">
        <div>
          <div className="text-slate-400 text-sm font-normal mb-3">Manager</div>
          <div className="flex items-center space-x-2">
             <div className="h-6 w-6 rounded-full bg-slate-200 flex items-center justify-center text-[10px]">
                {manager?.employeeName?.charAt(0) || "U"}
             </div>
             <span className="text-xs text-slate-600">{manager?.employeeName || "Unassigned"}</span>
          </div>
        </div>

        <div className="ltr:text-right rtl:text-left">
          <span className="inline-flex items-center space-x-1 bg-danger-500 bg-opacity-[0.16] text-danger-500 text-xs font-normal px-2 py-1 rounded-full">
            <Icon icon="heroicons-outline:clock" />
            <span>{totaldays} days total</span>
          </span>
        </div>
      </div>
    </Card>
  );
};

export default ProjectGrid;