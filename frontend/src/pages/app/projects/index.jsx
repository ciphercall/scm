import React, { useState, useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import useWidth from "@/hooks/useWidth";
import Button from "@/components/ui/Button";
import ProjectGrid from "./ProjectGrid";
import ProjectList from "./ProjectList";
import GridLoading from "@/components/skeleton/Grid";
import TableLoading from "@/components/skeleton/Table";
import { toggleAddModal, getProjects } from "./store"; 
import AddProject from "./AddProject";
import { ToastContainer } from "react-toastify";
import EditProject from "./EditProject";

const ProjectPostPage = () => {
  const [filler, setfiller] = useState("grid");
  const { width, breakpoints } = useWidth();
  
  const dispatch = useDispatch();
  const { projects, isLoading } = useSelector((state) => state.project);

  useEffect(() => {
    dispatch(getProjects());
  }, [dispatch]);

  return (
    <div>
      <ToastContainer />
      <div className="flex flex-wrap justify-between items-center mb-4">
        <h4 className="font-medium lg:text-2xl text-xl capitalize text-slate-900 dark:text-white inline-block ltr:pr-4 rtl:pl-4">
          Projects ({projects?.length})
        </h4>
        <div
          className={`${
            width < breakpoints.md ? "space-x-rb" : ""
          } md:flex md:space-x-4 md:justify-end items-center rtl:space-x-reverse`}
        >
          {/* List View Toggle */}
          <Button
            icon="heroicons:list-bullet"
            text="List view"
            className={`${
              filler === "list"
                ? "bg-slate-900 dark:bg-slate-700 text-white"
                : " bg-white dark:bg-slate-800 dark:text-slate-300"
            } h-min text-sm font-normal`}
            iconClass="text-lg"
            onClick={() => setfiller("list")}
          />
          
          {/* Grid View Toggle */}
          <Button
            icon="heroicons-outline:view-grid"
            text="Grid view"
            className={`${
              filler === "grid"
                ? "bg-slate-900 dark:bg-slate-700 text-white"
                : " bg-white dark:bg-slate-800 dark:text-slate-300"
            } h-min text-sm font-normal`}
            iconClass="text-lg"
            onClick={() => setfiller("grid")}
          />

          {/* Add Project Button */}
          <Button
            icon="heroicons-outline:plus"
            text="Add Project"
            className="btn-dark dark:bg-slate-800 h-min text-sm font-normal"
            iconClass="text-lg"
            onClick={() => dispatch(toggleAddModal(true))}
          />
        </div>
      </div>

      {/* Loading States based on API status */}
      {isLoading ? (
        filler === "grid" ? (
          <GridLoading count={projects?.length || 6} />
        ) : (
          <TableLoading count={projects?.length || 10} />
        )
      ) : (
        <>
          {/* Empty State Check */}
          {projects?.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-md p-10 text-center">
              <p className="text-slate-500">No projects found. Create your first one!</p>
            </div>
          ) : (
            <>
              {filler === "grid" && (
                <div className="grid xl:grid-cols-3 md:grid-cols-2 grid-cols-1 gap-5">
                  {projects.map((project, projectIndex) => (
                    <ProjectGrid project={project} key={project.id || projectIndex} />
                  ))}
                </div>
              )}
              {filler === "list" && (
                <div>
                  <ProjectList projects={projects} />
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Modals */}
      <AddProject />
      <EditProject />
    </div>
  );
};

export default ProjectPostPage;