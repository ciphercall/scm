import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  ScmSearchableSelect,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import AuthorizationService from "@/services/AuthorizationService";
import StockAlertConfigurationService from "@/services/StockAlertConfigurationService";
import { sectorLabel } from "@/services/SectorService";

const service = new StockAlertConfigurationService();

const LABEL_CLASS =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";
const INPUT_CLASS =
  "h-[38px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white";

const EMPTY_FORM = {
  companyId: "",
  sectorId: "",
  productId: "",
  minQty: "",
  maxQty: "",
  isActive: true,
  remarks: "",
};

export default function StockAlertConfigurationForm({ mode = "create" }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const { fetchData, sectorData, productData } = useGlobalData();
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const isEdit = mode === "edit" || Boolean(id);
  const isView = mode === "view";

  const canUpdate = authorizationService.canRender(
    [permissions.sectorStock.update],
    user?.permissions || [],
  );
  const canRead = authorizationService.canRender(
    [permissions.sectorStock.read],
    user?.permissions || [],
  );

  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchData("sectors");
    fetchData("products");
  }, [fetchData]);

  useEffect(() => {
    if (!isEdit && !isView) {
      setForm((current) => ({
        ...current,
        companyId: user?.companyId ? String(user.companyId) : current.companyId,
      }));
      return;
    }

    if (!id) return;

    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const record = await service.get(id);
        if (cancelled) return;
        setForm({
          companyId: record.companyId ? String(record.companyId) : "",
          sectorId: record.sectorId ? String(record.sectorId) : "",
          productId: record.productId ? String(record.productId) : "",
          minQty: record.minQty ?? "",
          maxQty: record.maxQty ?? "",
          isActive: Boolean(record.isActive),
          remarks: record.remarks || "",
        });
      } catch (error) {
        toast.error(service.getErrorMessage(error, "Failed to load configuration."));
        navigate("/stock-alert-configuration");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id, isEdit, isView, navigate, user?.companyId]);

  const sectorOptions = useMemo(
    () =>
      (sectorData || []).map((sector) => ({
        value: String(sector.id || sector.value),
        label: sectorLabel(sector),
        companyId: sector.companyId || sector.company?.id,
      })),
    [sectorData],
  );

  const productOptions = useMemo(
    () =>
      (productData || []).map((product) => ({
        value: String(product.id || product.value),
        label: product.productName || product.name || product.label,
      })),
    [productData],
  );

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSectorChange = (value) => {
    const selected = sectorOptions.find((option) => option.value === String(value));
    setForm((current) => ({
      ...current,
      sectorId: value,
      companyId: selected?.companyId
        ? String(selected.companyId)
        : current.companyId || (user?.companyId ? String(user.companyId) : ""),
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isView || !canUpdate) return;

    if (!form.sectorId || !form.productId) {
      toast.error("Sector and product are required.");
      return;
    }

    const companyId =
      form.companyId ||
      (user?.companyId ? String(user.companyId) : "");

    if (!companyId && !isEdit) {
      toast.error("Company could not be resolved from the selected sector.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        minQty: form.minQty === "" ? null : Number(form.minQty),
        maxQty: form.maxQty === "" ? null : Number(form.maxQty),
        isActive: Boolean(form.isActive),
        remarks: form.remarks || null,
      };

      if (isEdit) {
        await service.update(id, payload);
        toast.success("Configuration updated.");
      } else {
        await service.create({
          ...payload,
          companyId: Number(companyId),
          sectorId: Number(form.sectorId),
          productId: Number(form.productId),
        });
        toast.success("Configuration created.");
      }

      navigate("/stock-alert-configuration");
    } catch (error) {
      toast.error(service.getErrorMessage(error, "Failed to save configuration."));
    } finally {
      setSaving(false);
    }
  };

  if (!canRead) {
    return (
      <div className="space-y-4">
        <ScmPageHeader title="Stock Alert Configuration" />
        <ScmAccessScopeNotice message="You do not have permission to view this page." />
      </div>
    );
  }

  const title = isView
    ? "View Stock Alert Configuration"
    : isEdit
      ? "Edit Stock Alert Configuration"
      : "New Stock Alert Configuration";

  return (
    <div className="space-y-5">
      <ScmPageHeader
        title={title}
        description="Set sector, min qty, max qty, and active status for alert thresholds."
        actions={
          <ScmActionButton
            variant="secondary"
            label="Back to list"
            onClick={() => navigate("/stock-alert-configuration")}
          />
        }
      />

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
      >
        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className={LABEL_CLASS}>Sector</label>
                <ScmSearchableSelect
                  value={form.sectorId}
                  onChange={handleSectorChange}
                  options={sectorOptions}
                  isDisabled={isView || isEdit}
                  placeholder="Select sector"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Product</label>
                <ScmSearchableSelect
                  value={form.productId}
                  onChange={(value) => updateField("productId", value)}
                  options={productOptions}
                  isDisabled={isView || isEdit}
                  placeholder="Select product"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Min Qty</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className={INPUT_CLASS}
                  value={form.minQty}
                  disabled={isView || (!canUpdate && isEdit)}
                  onChange={(event) => updateField("minQty", event.target.value)}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Max Qty</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className={INPUT_CLASS}
                  value={form.maxQty}
                  disabled={isView || (!canUpdate && isEdit)}
                  onChange={(event) => updateField("maxQty", event.target.value)}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Status</label>
                <select
                  className={INPUT_CLASS}
                  value={form.isActive ? "active" : "inactive"}
                  disabled={isView || (!canUpdate && isEdit)}
                  onChange={(event) =>
                    updateField("isActive", event.target.value === "active")
                  }
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className={LABEL_CLASS}>Remarks</label>
                <textarea
                  className="min-h-[90px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  value={form.remarks}
                  disabled={isView || (!canUpdate && isEdit)}
                  onChange={(event) => updateField("remarks", event.target.value)}
                />
              </div>
            </div>

            {!isView && canUpdate ? (
              <div className="flex justify-end gap-2">
                <ScmActionButton
                  type="button"
                  variant="secondary"
                  label="Cancel"
                  onClick={() => navigate("/stock-alert-configuration")}
                />
                <ScmActionButton
                  type="submit"
                  disabled={saving}
                  label={saving ? "Saving…" : isEdit ? "Update" : "Create"}
                />
              </div>
            ) : null}

            {isView && canUpdate ? (
              <div className="flex justify-end">
                <ScmActionButton
                  label="Edit"
                  onClick={() => navigate(`/stock-alert-configuration-edit/${id}`)}
                />
              </div>
            ) : null}
          </>
        )}
      </form>
    </div>
  );
}
