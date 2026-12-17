import React, { useEffect } from "react";
import Select from "react-select";
import Modal from "@/components/ui/Modal";
import { useSelector, useDispatch } from "react-redux";
import { toggleAddModal, getProjects } from "./store";
import Textinput from "@/components/ui/Textinput";
import Textarea from "@/components/ui/Textarea";
import Flatpickr from "react-flatpickr";
import { useForm, Controller } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { useGlobalData } from "@/context/GlobalDataContext";  
import axios from "axios"; 
import { toast } from "react-toastify";
import ProjectService from "@/services/ProjectService";

const AddProject = () => {
  const { openProjectModal } = useSelector((state) => state.project);
  const dispatch = useDispatch();

  const { 
    companiesData, 
    sectorData, 
    employeesData, 
    fetchData,
    loading: globalLoading 
  } = useGlobalData();

  useEffect(() => {
    if (openProjectModal) {
      fetchData("companies", { force: true });
      fetchData("sectors", { force: true });
      fetchData("employees", { force: true });
    }
  }, [openProjectModal, fetchData]);

  const FormValidationSchema = yup.object({
    projectName: yup.string().required("Project Name is required"),
    projectCode: yup.string().required("Project Code is required"),
    companyId: yup.object().shape({ value: yup.mixed().required() }).required("Company is required").nullable(),
    sectorId: yup.object().shape({ value: yup.mixed().required() }).required("Sector is required").nullable(),
    managerId: yup.object().shape({ value: yup.mixed().required() }).required("Manager is required").nullable(),
    startDate: yup.array().required("Start date is required"),
  }).required();

  const { register, control, reset, formState: { errors }, handleSubmit } = useForm({
    resolver: yupResolver(FormValidationSchema),
    mode: "all",
  });


const onSubmit = async (values) => {
  const service = new ProjectService();
  const payload = {
    projectName: values.projectName,
    projectCode: values.projectCode,
    companyId: values.companyId.value,
    sectorId: values.sectorId.value,
    managerId: values.managerId.value,
    startDate: values.startDate[0].toISOString().split("T")[0],
    endDate: values.endDate?.[0] ? values.endDate[0].toISOString().split("T")[0] : null,
    description: values.description || null,
    status: "planning",
  };

  try {
    await service.create(payload);

    toast.success("Project created!");
    dispatch(toggleAddModal(false));
    reset();
    dispatch(getProjects()); // reload list
  } catch (error) {
    console.error(error);
    toast.error("Failed to create project");
  }
};
  return (
    <Modal
      title="Create Project"
      activeModal={openProjectModal}
      onClose={() => dispatch(toggleAddModal(false))}
      labelClass="hidden"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Textinput name="projectName" label="Project Name" register={register} error={errors.projectName} />
          <Textinput name="projectCode" label="Project Code" register={register} error={errors.projectCode} />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="form-label">Company</label>
            <Controller
              name="companyId"
              control={control}
              render={({ field }) => (
                <Select {...field} options={companiesData} isLoading={globalLoading} className="react-select" classNamePrefix="select" />
              )}
            />
            {errors.companyId && <p className="text-danger-500 text-sm mt-1">{errors.companyId.message}</p>}
          </div>

          <div>
            <label className="form-label">Sector</label>
            <Controller
              name="sectorId"
              control={control}
              render={({ field }) => (
                <Select {...field} options={sectorData} isLoading={globalLoading} className="react-select" classNamePrefix="select" />
              )}
            />
          </div>
        </div>

        <div>
          <label className="form-label">Project Manager</label>
          <Controller
            name="managerId"
            control={control}
            render={({ field }) => (
              <Select {...field} options={employeesData} isLoading={globalLoading} className="react-select" classNamePrefix="select" />
            )}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Controller
            name="startDate"
            control={control}
            render={({ field }) => (
              <Flatpickr className="form-control" placeholder="Start Date" onChange={(date) => field.onChange(date)} />
            )}
          />
          <Controller
            name="endDate"
            control={control}
            render={({ field }) => (
              <Flatpickr className="form-control" placeholder="End Date" onChange={(date) => field.onChange(date)} />
            )}
          />
        </div>

        <Textarea name="description" label="Description" register={register} />

        <div className="text-right">
          <button className="btn btn-dark">Create Project</button>
        </div>
      </form>
    </Modal>
  );
};

export default AddProject;