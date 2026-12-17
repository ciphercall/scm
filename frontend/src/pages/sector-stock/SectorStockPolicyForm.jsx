import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { ScmSearchableSelect } from "@/components/scm";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import SectorStockService from "@/services/SectorStockService";

const sectorStockService = new SectorStockService();

const LABEL_CLASS =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";

const EMPTY_FORM = {
  productId: "",
  minQty: "",
  maxQty: "",
  reorderLevel: "",
  safetyStock: "",
  isActive: true,
  remarks: "",
};

export default function SectorStockPolicyForm({
  sectorId,
  companyId,
  policy = null,
  onSaved,
  onCancel,
}) {
  const { fetchData, productData } = useGlobalData();
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchData("products");
  }, [fetchData]);

  useEffect(() => {
    if (!policy) {
      setForm(EMPTY_FORM);
      return;
    }

    setForm({
      productId: String(policy.productId || ""),
      minQty: policy.minQty ?? "",
      maxQty: policy.maxQty ?? "",
      reorderLevel: policy.reorderLevel ?? "",
      safetyStock: policy.safetyStock ?? "",
      isActive: policy.isActive ?? true,
      remarks: policy.remarks || "",
    });
  }, [policy]);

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

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!sectorId || !form.productId) {
      toast.error("Select a sector and product.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        companyId,
        productId: Number(form.productId),
        minQty: form.minQty === "" ? null : Number(form.minQty),
        maxQty: form.maxQty === "" ? null : Number(form.maxQty),
        reorderLevel: form.reorderLevel === "" ? null : Number(form.reorderLevel),
        safetyStock: form.safetyStock === "" ? null : Number(form.safetyStock),
        isActive: Boolean(form.isActive),
        remarks: form.remarks || null,
      };

      const saved = policy?.id
        ? await sectorStockService.updatePolicy(policy.id, payload)
        : await sectorStockService.savePolicy(sectorId, payload);

      toast.success(policy?.id ? "Policy updated." : "Policy saved.");
      onSaved?.(saved);
      if (!policy?.id) {
        setForm(EMPTY_FORM);
      }
    } catch (error) {
      toast.error(sectorStockService.getErrorMessage(error, "Failed to save policy."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/70">
      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          {policy?.id ? "Edit sector policy" : "Add sector policy"}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Override product thresholds for this sector.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className={LABEL_CLASS}>Product</label>
          <ScmSearchableSelect
            value={form.productId}
            onChange={(value) => updateField("productId", value)}
            options={productOptions}
            placeholder="Select product"
            disabled={Boolean(policy?.id)}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Reorder level</label>
          <input
            type="number"
            min="0"
            step="0.0001"
            className="scm-input w-full"
            value={form.reorderLevel}
            onChange={(event) => updateField("reorderLevel", event.target.value)}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Min qty</label>
          <input
            type="number"
            min="0"
            step="0.0001"
            className="scm-input w-full"
            value={form.minQty}
            onChange={(event) => updateField("minQty", event.target.value)}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Max qty</label>
          <input
            type="number"
            min="0"
            step="0.0001"
            className="scm-input w-full"
            value={form.maxQty}
            onChange={(event) => updateField("maxQty", event.target.value)}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Safety stock</label>
          <input
            type="number"
            min="0"
            step="0.0001"
            className="scm-input w-full"
            value={form.safetyStock}
            onChange={(event) => updateField("safetyStock", event.target.value)}
          />
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={Boolean(form.isActive)}
              onChange={(event) => updateField("isActive", event.target.checked)}
            />
            Active policy
          </label>
        </div>
      </div>

      <div>
        <label className={LABEL_CLASS}>Remarks</label>
        <textarea
          className="scm-input w-full"
          rows={3}
          value={form.remarks}
          onChange={(event) => updateField("remarks", event.target.value)}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="submit" className="scm-btn scm-btn-primary" disabled={saving}>
          {saving ? "Saving..." : policy?.id ? "Update policy" : "Save policy"}
        </button>
        {onCancel ? (
          <button type="button" className="scm-btn scm-btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
