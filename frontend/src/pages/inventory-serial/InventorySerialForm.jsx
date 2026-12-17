import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmPageHeader, ScmSearchableSelect } from "@/components/scm";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import { useGlobalData } from "@/context/GlobalDataContext";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import InventorySerialService from "@/services/InventorySerialService";
import { ensureSelectedSectorOption, filterSectorOptionsByAccess } from "@/utils/scmSectorAccess";
import {
  HOLDER_TYPES,
  SERIAL_STATUSES,
  addMonths,
  normalizeHolderType,
} from "./inventorySerialConstants";

const serialService = new InventorySerialService();

const EMPTY = {
  productId: "",
  sectorId: "",
  serial_no: "",
  barcode_no: "",
  isSoftGen: false,
  holderType: "sector",
  holderId: "",
  purchase_date: "",
  activation_date: "",
  warranty_months: "",
  expiry_date: "",
  status: "in_stock",
};

const str = (v) => (v == null ? "" : String(v));
const dateStr = (v) => str(v).slice(0, 10);

const inputCls =
  "block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 " +
  "focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 " +
  "dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";

function Field({ label, error, hint, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{error}</span>}
    </label>
  );
}

/**
 * Edit one serial number: identity, status, sector, holder and warranty.
 * The assignment workspace (sector -> product -> line -> grid) lives on
 * /inventory-serial-create; this page is reached from the index "Edit" action.
 */
export default function InventorySerialForm() {
  const { id } = useParams();
  const goBack = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  // Changing a serial's status is restricted to users holding this permission
  // (permissions.inventorySerial.updateStatus - add it to @/constant/permissions).
  const canUpdateStatus = authorizationService.canRender(
    [permissions.inventorySerial?.updateStatus],
    user?.permissions || [],
  );
  const { productData = [], sectorData = [], loading: listsLoading = false, fetchData } = useGlobalData() || {};

  const [record, setRecord] = useState(null);
  const [recordLoading, setRecordLoading] = useState(true);
  const [recordError, setRecordError] = useState("");

  const [holderTargets, setHolderTargets] = useState({});

  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!fetchData) return;
    fetchData("products");
    fetchData("sectors");
  }, [fetchData]);

  useEffect(() => {
    serialService
      .getOptions()
      .then((options) => setHolderTargets(options?.holderTargets || {}))
      .catch(() => setHolderTargets({}));
  }, []);

  useEffect(() => {
    let active = true;
    setRecordLoading(true);
    setRecordError("");

    serialService
      .getOne(id)
      .then((row) => {
        if (!active) return;
        if (!row) throw new Error("Not found");

        setRecord(row);
        setForm({
          ...EMPTY,
          productId: str(row.productId),
          sectorId: str(row.sectorId),
          serial_no: str(row.serial_no),
          barcode_no: str(row.barcode_no),
          isSoftGen: Boolean(row.isSoftGen),
          holderType: normalizeHolderType(row.holderType) || "sector",
          holderId: str(row.holderId),
          purchase_date: dateStr(row.purchase_date),
          activation_date: dateStr(row.activation_date),
          warranty_months: str(row.warranty_months),
          expiry_date: dateStr(row.expiry_date),
          status: row.status || "in_stock",
        });
      })
      .catch(() => {
        if (active) setRecordError("Could not load this serial number.");
      })
      .finally(() => {
        if (active) setRecordLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const set = (key) => (value) =>
    setForm((previous) => ({
      ...previous,
      [key]: value?.target ? value.target.value : value,
    }));

  const autoExpiry = useMemo(
    () => (form.expiry_date ? "" : addMonths(form.activation_date, form.warranty_months)),
    [form.expiry_date, form.activation_date, form.warranty_months],
  );

  const sectorOptions = useMemo(
    () =>
      ensureSelectedSectorOption(
        filterSectorOptionsByAccess(
          (sectorData || []).map((item) => ({
            value: item.value ?? item.id,
            label: item.label ?? item.name,
          })),
          user,
        ),
        form.sectorId,
        record?.sector_name,
      ),
    [sectorData, user, form.sectorId, record],
  );

  const productOption = useMemo(() => {
    if (!form.productId) return null;
    return (
      productData.find((option) => String(option.value) === String(form.productId)) ||
      (record?.product_name ? { value: form.productId, label: record.product_name } : null)
    );
  }, [productData, form.productId, record]);

  const holderOptions = useMemo(() => {
    const type = normalizeHolderType(form.holderType);

    if (!type || type === "other") return [];
    if (type === "sector") return sectorOptions;

    return (holderTargets[type] || []).map((holder) => ({
      value: String(holder.id),
      label: holder.name || `#${holder.id}`,
    }));
  }, [form.holderType, holderTargets, sectorOptions]);

  const pickHolderType = (value) => {
    const type = normalizeHolderType(value) || "";
    setForm((previous) => ({
      ...previous,
      holderType: type,
      holderId: type === "sector" && previous.sectorId ? String(previous.sectorId) : "",
    }));
  };

  const pickSector = (value) => {
    setForm((previous) => ({
      ...previous,
      sectorId: value,
      holderId:
        normalizeHolderType(previous.holderType) === "sector" && value ? String(value) : previous.holderId,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrors({});
    setFormError("");

    const local = {};
    if (!form.serial_no.trim()) local.serial_no = "Enter the serial number.";
    if (Object.keys(local).length) return setErrors(local);

    const fd = new FormData();
    fd.append("serial_no", form.serial_no.trim());
    // Without the permission the status is sent unchanged.
    fd.append("status", canUpdateStatus ? form.status : record?.status || form.status);
    fd.append("isSoftGen", form.isSoftGen ? "1" : "0");
    fd.append("sectorId", form.sectorId ?? "");
    fd.append("barcode_no", form.barcode_no.trim());
    fd.append("holderType", form.holderType || "");
    fd.append("holderId", form.holderId ?? "");
    fd.append("purchase_date", form.purchase_date ?? "");
    fd.append("activation_date", form.activation_date ?? "");
    fd.append("warranty_months", form.warranty_months ?? "");
    fd.append("expiry_date", form.expiry_date ?? "");

    setSaving(true);
    try {
      await serialService.update(id, fd);
      toast.success("Serial number updated.");
      goBack("/inventory-serials");
    } catch (err) {
      const data = err?.response?.data;
      if (data?.errors) {
        setErrors(Object.fromEntries(Object.entries(data.errors).map(([key, value]) => [key, value[0]])));
        setFormError("Fix the highlighted fields and save again.");
      } else {
        setFormError(data?.message || "Could not save this serial number. Try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  if (recordLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
        <ScmPageHeader title="Edit serial number" subtitle="Loading the serial number..." backLink="/inventory-serials" />
        <p className="text-sm text-slate-500">Loading...</p>
      </div>
    );
  }

  if (recordError) {
    return (
      <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
        <ScmPageHeader title="Edit serial number" subtitle="The serial number could not be loaded" backLink="/inventory-serials" />
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {recordError}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <ScmPageHeader
        title="Edit serial number"
        subtitle="Update the tracking details, status or holder of this serial number."
        backLink="/inventory-serials"
      />

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {formError && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
            {formError}
          </p>
        )}

        <fieldset className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_18px_40px_-34px_rgba(15,23,42,0.45)] sm:grid-cols-2 dark:border-slate-700 dark:bg-slate-900">
          <legend className="sr-only">Item</legend>

          <Field label="Product" className="sm:col-span-2">
            <ScmSearchableSelect
              inputId="serial-product"
              value={form.productId}
              onChange={() => {}}
              options={productOption ? [productOption] : []}
              isClearable={false}
              isDisabled
              placeholder="Product"
            />
          </Field>

          <Field label="Serial number" error={errors.serial_no}>
            <input
              className={inputCls}
              value={form.serial_no}
              onChange={set("serial_no")}
              autoFocus
              maxLength={128}
            />
          </Field>

          <Field label="Barcode" error={errors.barcode_no} hint="Must be unique per company.">
            <input className={inputCls} value={form.barcode_no} onChange={set("barcode_no")} maxLength={128} />
          </Field>

          <Field
            label="Current status"
            error={errors.status}
            hint={canUpdateStatus ? undefined : "You do not have permission to change the status."}
          >
            <select
              className={inputCls}
              value={form.status}
              onChange={set("status")}
              disabled={!canUpdateStatus}
            >
              {SERIAL_STATUSES.map((status) => (
                // System statuses (set automatically by the transfer / receive / quarantine flows)
                // can also be set by hand here.
                <option key={status.value} value={status.value}>
                  {status.label}{status.system ? " (system)" : ""}
                </option>
              ))}
            </select>
          </Field>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={form.isSoftGen}
              onChange={(event) => setForm((previous) => ({ ...previous, isSoftGen: event.target.checked }))}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">Generated by the system</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Turn on if the software created this serial number instead of it being printed on the item.
              </span>
            </span>
          </label>
        </fieldset>

        <fieldset className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_18px_40px_-34px_rgba(15,23,42,0.45)] sm:grid-cols-2 dark:border-slate-700 dark:bg-slate-900">
          <legend className="mb-1 px-1 text-sm font-semibold text-slate-900 dark:text-slate-100">Location &amp; holder</legend>

          <Field label="Sector" error={errors.sectorId}>
            <ScmSearchableSelect
              inputId="serial-sector"
              value={form.sectorId}
              onChange={pickSector}
              options={sectorOptions}
              placeholder="Not assigned to a sector"
              isDisabled={saving}
            />
          </Field>

          <Field label="Held by" error={errors.holderType}>
            <select className={inputCls} value={form.holderType} onChange={(event) => pickHolderType(event.target.value)}>
              <option value="">No holder type</option>
              {HOLDER_TYPES.map((type) => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </select>
          </Field>

          <Field
            label="Holder"
            error={errors.holderId}
            hint={normalizeHolderType(form.holderType) === "other" ? "Keep the reference id in the holder field." : undefined}
            className="sm:col-span-2"
          >
            {normalizeHolderType(form.holderType) === "other" ? (
              <input
                className={inputCls}
                value={form.holderId}
                onChange={set("holderId")}
                placeholder="External reference id"
              />
            ) : (
              <ScmSearchableSelect
                inputId="serial-holder"
                value={form.holderId}
                onChange={(value) => set("holderId")(value)}
                options={holderOptions}
                placeholder="Select the holder"
                isClearable
                isDisabled={saving || !form.holderType}
              />
            )}
          </Field>
        </fieldset>

        <fieldset className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_18px_40px_-34px_rgba(15,23,42,0.45)] sm:grid-cols-2 dark:border-slate-700 dark:bg-slate-900">
          <legend className="mb-1 px-1 text-sm font-semibold text-slate-900 dark:text-slate-100">Warranty</legend>

          <Field label="Purchase date" error={errors.purchase_date}>
            <input type="date" className={inputCls} value={form.purchase_date} onChange={set("purchase_date")} />
          </Field>
          <Field label="Activation date" error={errors.activation_date}>
            <input type="date" className={inputCls} value={form.activation_date} onChange={set("activation_date")} />
          </Field>
          <Field label="Warranty (months)" error={errors.warranty_months}>
            <input type="number" min="0" max="600" className={inputCls} value={form.warranty_months} onChange={set("warranty_months")} />
          </Field>
          <Field
            label="Warranty expiry"
            error={errors.expiry_date}
            hint={autoExpiry ? `Will be set to ${autoExpiry} from activation date and months.` : "Leave blank to calculate from activation date and months."}
          >
            <input type="date" className={inputCls} value={form.expiry_date} onChange={set("expiry_date")} />
          </Field>
        </fieldset>

        <footer className="flex justify-end gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-700 dark:bg-slate-800/60">
          <button
            type="button"
            onClick={() => goBack("/inventory-serials")}
            disabled={saving}
            className="rounded-md px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || listsLoading}
            className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
        </footer>
      </form>
    </div>
  );
}