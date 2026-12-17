import React, { useEffect, useState } from "react";
import Select from "react-select";
import Modal from "@/components/ui/Modal";
import { useSelector, useDispatch } from "react-redux";
import { getProjects, setEditItem, toggleEditModal } from "./store";
import Textarea from "@/components/ui/Textarea";
import Textinput from "@/components/ui/Textinput";
import Flatpickr from "react-flatpickr";
import { useForm, Controller } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { useGlobalData } from "@/context/GlobalDataContext";
import { toast } from "react-toastify";
import ProjectService from "@/services/ProjectService";

function toDateArray(value) {
  if (!value) return [];
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? [] : [d];
}

function pickOption(options, id, fallback) {
  if (id == null || id === "") return null;
  const found = (options || []).find(
    (opt) => String(opt.value) === String(id),
  );
  if (found) return found;
  return fallback || null;
}

function companyFallback(editItem) {
  const id = editItem?.companyId ?? editItem?.company_id ?? editItem?.company?.id;
  if (id == null) return null;
  const label =
    editItem?.company?.nameEn ||
    editItem?.company?.name ||
    `Company ${id}`;
  return { value: id, label };
}

function sectorFallback(editItem) {
  const id = editItem?.sectorId ?? editItem?.sector_id ?? editItem?.sector?.id;
  if (id == null) return null;
  const label =
    editItem?.sector?.name ||
    editItem?.sector?.sectorName ||
    `Sector ${id}`;
  return { value: id, label };
}

function managerFallback(editItem) {
  const id = editItem?.managerId ?? editItem?.manager_id ?? editItem?.manager?.id;
  if (id == null) return null;
  const label =
    editItem?.manager?.employeeName ||
    editItem?.manager?.name ||
    `Manager ${id}`;
  return { value: id, label };
}

const FormValidationSchema = yup
  .object({
    projectName: yup.string().required("Project Name is required"),
    projectCode: yup.string().required("Project Code is required"),
    companyId: yup
      .object()
      .shape({ value: yup.mixed().required() })
      .required("Company is required")
      .nullable(),
    sectorId: yup
      .object()
      .shape({ value: yup.mixed().required() })
      .required("Sector is required")
      .nullable(),
    managerId: yup
      .object()
      .shape({ value: yup.mixed().required() })
      .required("Manager is required")
      .nullable(),
  })
  .required();

const EditProject = () => {
  const { editModal, editItem } = useSelector((state) => state.project);
  const {
    companiesData,
    sectorData,
    employeesData,
    fetchData,
    loading: globalLoading,
  } = useGlobalData();
  const dispatch = useDispatch();
  const [saving, setSaving] = useState(false);
  const [optionsReady, setOptionsReady] = useState(false);

  const {
    register,
    control,
    reset,
    formState: { errors },
    handleSubmit,
  } = useForm({
    resolver: yupResolver(FormValidationSchema),
    mode: "all",
  });

  const closeModal = () => {
    dispatch(toggleEditModal(false));
    dispatch(setEditItem({}));
    setOptionsReady(false);
  };

  useEffect(() => {
    if (!editModal || !editItem?.id) {
      return;
    }

    let cancelled = false;
    setOptionsReady(false);

    (async () => {
      try {
        await Promise.all([
          fetchData("companies", { force: true }),
          fetchData("sectors", { force: true }),
          fetchData("employees", { force: true }),
        ]);
      } catch (err) {
        console.error(err);
      } finally {
        if (!cancelled) {
          setOptionsReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [editModal, editItem?.id, fetchData]);

  useEffect(() => {
    if (!editModal || !editItem?.id || !optionsReady) {
      return;
    }

    const companyId =
      editItem.companyId ?? editItem.company_id ?? editItem.company?.id;
    const sectorId =
      editItem.sectorId ?? editItem.sector_id ?? editItem.sector?.id;
    const managerId =
      editItem.managerId ?? editItem.manager_id ?? editItem.manager?.id;

    reset({
      projectName: editItem.projectName || editItem.project_name || "",
      projectCode: editItem.projectCode || editItem.project_code || "",
      description: editItem.description || "",
      startDate: toDateArray(editItem.startDate || editItem.start_date),
      endDate: toDateArray(editItem.endDate || editItem.end_date),
      companyId: pickOption(
        companiesData,
        companyId,
        companyFallback(editItem),
      ),
      sectorId: pickOption(sectorData, sectorId, sectorFallback(editItem)),
      managerId: pickOption(
        employeesData,
        managerId,
        managerFallback(editItem),
      ),
    });
  }, [
    editModal,
    editItem,
    optionsReady,
    companiesData,
    sectorData,
    employeesData,
    reset,
  ]);

  const onSubmit = async (values) => {
    if (!editItem?.id) {
      return;
    }

    setSaving(true);
    const service = new ProjectService();
    const payload = {
      projectName: values.projectName,
      projectCode: values.projectCode,
      description: values.description || null,
      companyId: values.companyId?.value,
      sectorId: values.sectorId?.value,
      managerId: values.managerId?.value,
      startDate: values.startDate?.[0]
        ? values.startDate[0].toISOString().split("T")[0]
        : null,
      endDate: values.endDate?.[0]
        ? values.endDate[0].toISOString().split("T")[0]
        : null,
      status: editItem.status || "planning",
    };

    try {
      await service.update(editItem.id, payload);
      toast.success("Project updated successfully");
      closeModal();
      dispatch(getProjects());
    } catch (error) {
      console.error(error);
      toast.error(
        error?.response?.data?.message || "Failed to update project",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Edit Project"
      activeModal={editModal}
      onClose={closeModal}
      labelClass="hidden"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Textinput
            name="projectName"
            label="Project Name"
            placeholder="Project name"
            register={register}
            error={errors.projectName}
          />
          <Textinput
            name="projectCode"
            label="Project Code"
            placeholder="Project code"
            register={register}
            error={errors.projectCode}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="form-label">Company</label>
            <Controller
              name="companyId"
              control={control}
              render={({ field }) => (
                <Select
                  {...field}
                  options={companiesData}
                  isLoading={globalLoading || !optionsReady}
                  className="react-select"
                  classNamePrefix="select"
                  placeholder="Select..."
                />
              )}
            />
            {errors.companyId && (
              <p className="text-danger-500 text-sm mt-1">
                {errors.companyId.message}
              </p>
            )}
          </div>
          <div>
            <label className="form-label">Sector</label>
            <Controller
              name="sectorId"
              control={control}
              render={({ field }) => (
                <Select
                  {...field}
                  options={sectorData}
                  isLoading={globalLoading || !optionsReady}
                  className="react-select"
                  classNamePrefix="select"
                  placeholder="Select..."
                />
              )}
            />
            {errors.sectorId && (
              <p className="text-danger-500 text-sm mt-1">
                {errors.sectorId.message}
              </p>
            )}
          </div>
        </div>

        <div>
          <label className="form-label">Manager</label>
          <Controller
            name="managerId"
            control={control}
            render={({ field }) => (
              <Select
                {...field}
                options={employeesData}
                isLoading={globalLoading || !optionsReady}
                className="react-select"
                classNamePrefix="select"
                placeholder="Select..."
              />
            )}
          />
          {errors.managerId && (
            <p className="text-danger-500 text-sm mt-1">
              {errors.managerId.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="form-label">Start Date</label>
            <Controller
              name="startDate"
              control={control}
              render={({ field }) => (
                <Flatpickr
                  className="form-control"
                  value={field.value}
                  onChange={(date) => field.onChange(date)}
                  options={{ dateFormat: "Y-m-d" }}
                />
              )}
            />
          </div>
          <div>
            <label className="form-label">End Date</label>
            <Controller
              name="endDate"
              control={control}
              render={({ field }) => (
                <Flatpickr
                  className="form-control"
                  value={field.value}
                  onChange={(date) => field.onChange(date)}
                  options={{ dateFormat: "Y-m-d" }}
                />
              )}
            />
          </div>
        </div>

        <Textarea label="Description" name="description" register={register} />
        <button
          type="submit"
          className="btn btn-dark w-full mt-4"
          disabled={saving}
        >
          {saving ? "Updating…" : "Update Project"}
        </button>
      </form>
    </Modal>
  );
};

export default EditProject;
