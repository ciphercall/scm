import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import Card from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import DonutChart from "@/components/partials/widget/chart/donut-chart";
import ProjectService from "@/services/ProjectService";
import Loading from "@/components/Loading";

const ProjectDetailsPage = () => {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProjectDetails = async () => {
      try {
        const service = new ProjectService();
        const data = await service.getOne(id);
        setProject(data);
      } catch (error) {
        console.error("Error loading project:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchProjectDetails();
  }, [id]);

  if (loading) return <Loading />;
  if (!project) return <div>Project not found.</div>;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-12 gap-5">
        <Card className="xl:col-span-3 col-span-12 lg:col-span-5 h-full">
          <div className="bg-slate-50 dark:bg-slate-900 rounded-md p-4">
             <div className="text-lg font-bold mb-2">{project.projectName}</div>
             <div className="text-sm text-slate-500">Code: {project.projectCode}</div>
          </div>
          <div className="bg-slate-50 dark:bg-slate-900 rounded-md p-4 mt-4">
            <span className="block dark:text-slate-400 text-sm text-slate-600">Progress</span>
            <DonutChart />
          </div>
        </Card>

        <Card title="About project" className="xl:col-span-9 col-span-12 lg:col-span-7 h-full">
          <div>
            <div className="text-base font-medium text-slate-800 dark:text-slate-100 mb-3">
              Description
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {project.description || "No description provided."}
            </p>
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-slate-100 dark:bg-slate-700 rounded p-4 mt-6">
              <div>
                <div className="text-xs font-medium text-slate-500">Company</div>
                <div className="text-sm">{project.company?.nameEn || "N/A"}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Sector</div>
                <div className="text-sm">{project.sector?.name || "N/A"}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Start Date</div>
                <div className="text-sm">{project.startDate}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Manager</div>
                <div className="text-sm text-primary-500">{project.manager?.employeeName || "Unassigned"}</div>
              </div>
            </div>
          </div>
        </Card>
      </div>
      
      {/* Rest of your static components (TaskLists, TeamTable, etc.) */}
    </div>
  );
};

export default ProjectDetailsPage;