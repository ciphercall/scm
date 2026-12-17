import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmSearchableSelect } from "@/components/scm";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import VehicleService from "@/services/VehicleService";
import SectorService, { sectorLabel } from "@/services/SectorService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

const vehicleService = new VehicleService();
const sectorService = new SectorService();

export default function VehicleForm() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const isEditMode = Boolean(id);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sectors, setSectors] = useState([]);
  const [form, setForm] = useState({
    companyId: "",
    vehicleNo: "",
    vehicleType: "",
    make: "",
    model: "",
    registrationNo: "",
    driverName: "",
    driverPhone: "",
    status: "active",
    sectorId: "",
  });
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canSubmit = authorizationService.canRender(
    isEditMode ? [permissions.vehicle.update] : [permissions.vehicle.create],
    user?.permissions || [],
  );

  useEffect(() => {
    async function loadForm() {
      try {
        const sectorList = await sectorService.getSectorFilterList();
        setSectors(sectorService.normalizeList(sectorList));

        if (isEditMode) {
          const record = await vehicleService.getOne(id);
          setForm({
            companyId: String(record.companyId || ""),
            vehicleNo: record.vehicleNo || "",
            vehicleType: record.vehicleType || "",
            make: record.make || "",
            model: record.model || "",
            registrationNo: record.registrationNo || "",
            driverName: record.driverName || "",
            driverPhone: record.driverPhone || "",
            status: record.status || "active",
            sectorId: record.sectorId ? String(record.sectorId) : "",
          });
        }
      } catch (error) {
        toast.error(vehicleService.getErrorMessage(error, "Failed to load vehicle form."));
      } finally {
        setLoading(false);
      }
    }

    if (canSubmit) loadForm();
    else setLoading(false);
  }, [canSubmit, id, isEditMode]);

  async function handleSubmit() {
    if (!form.vehicleNo.trim()) {
      toast.error("Vehicle number is required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        companyId: form.companyId ? Number(form.companyId) : undefined,
        sectorId: form.sectorId ? Number(form.sectorId) : null,
      };

      if (isEditMode) {
        await vehicleService.update(id, payload);
      } else {
        await vehicleService.create(payload);
      }

      toast.success(`Vehicle ${isEditMode ? "updated" : "created"}.`);
      prefetchNavigate("/vehicles", { source: "workflow-action" });
    } catch (error) {
      toast.error(vehicleService.getErrorMessage(error, "Unable to save vehicle."));
    } finally {
      setSaving(false);
    }
  }

  if (!canSubmit) {
    return (
      <ScmAccessScopeNotice
        title="Vehicle form unavailable"
        message="This account does not have permission to manage vehicles."
      />
    );
  }

  if (loading) {
    return <div className="py-20 text-center text-slate-500">Loading vehicle form...</div>;
  }

  return (
    <div className="space-y-6 pb-6">
      <ScmPageHeader
        title={isEditMode ? "Update Vehicle" : "Create Vehicle"}
        backLink="/vehicles"
      />
      <ScmDetailSection title="Vehicle details">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <label className="text-sm font-medium">
            Vehicle no *
            <input
              value={form.vehicleNo}
              onChange={(event) =>
                setForm((current) => ({ ...current, vehicleNo: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
          <label className="text-sm font-medium">
            Registration no
            <input
              value={form.registrationNo}
              onChange={(event) =>
                setForm((current) => ({ ...current, registrationNo: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
          <label className="text-sm font-medium">
            Vehicle type
            <input
              value={form.vehicleType}
              onChange={(event) =>
                setForm((current) => ({ ...current, vehicleType: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
          <label className="text-sm font-medium">
            Make
            <input
              value={form.make}
              onChange={(event) =>
                setForm((current) => ({ ...current, make: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
          <label className="text-sm font-medium">
            Model
            <input
              value={form.model}
              onChange={(event) =>
                setForm((current) => ({ ...current, model: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
          <label className="text-sm font-medium">
            Driver name
            <input
              value={form.driverName}
              onChange={(event) =>
                setForm((current) => ({ ...current, driverName: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
          <label className="text-sm font-medium">
            Driver phone
            <input
              value={form.driverPhone}
              onChange={(event) =>
                setForm((current) => ({ ...current, driverPhone: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
          <label className="text-sm font-medium">
            Sector
            <ScmSearchableSelect
              value={form.sectorId}
              onChange={(value) => setForm((current) => ({ ...current, sectorId: value }))}
              options={sectors.map((sector) => ({
                value: String(sector.id || sector.value),
                label: sectorLabel(sector),
              }))}
              placeholder="Select sector"
            />
          </label>
          <label className="text-sm font-medium">
            Status
            <select
              value={form.status}
              onChange={(event) =>
                setForm((current) => ({ ...current, status: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
        </div>
      </ScmDetailSection>
      <div className="flex gap-3">
        <ScmActionButton
          icon="heroicons:check"
          label={saving ? "Saving..." : isEditMode ? "Update Vehicle" : "Create Vehicle"}
          variant="primary"
          onClick={handleSubmit}
          disabled={saving}
        />
        <ScmActionButton
          icon="heroicons:x-mark"
          label="Cancel"
          variant="secondary"
          onClick={() => navigate("/vehicles")}
        />
      </div>
    </div>
  );
}
