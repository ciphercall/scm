import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import Modal from "@/components/ui/Modal";
import QuarantineEntityService from "@/services/QuarantineEntityService";

const quarantineEntityService = new QuarantineEntityService();

export default function EntityAssociatedStockModal({
  activeModal,
  onClose,
  custodyType = "vehicle",
  source,
  holderId,
  sectorId,
  productId,
  productLabel,
  entityLabel,
  canRecord = true,
  onAssigned,
}) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    assignedQty: "",
    batchNo: "",
    remarks: "",
  });

  useEffect(() => {
    if (!activeModal) {
      return;
    }
    setForm({ assignedQty: "1", batchNo: "", remarks: "" });
  }, [activeModal, sectorId, productId]);

  async function handleAssign() {
    if (!canRecord) {
      toast.error("You do not have permission to record vehicle stock.");
      return;
    }
    if (!holderId) {
      toast.error("Entity holder is missing. Re-select the source entity.");
      return;
    }
    if (!sectorId || !productId) {
      toast.error("Origin sector and product are required to record entity stock.");
      return;
    }
    const qty = Number(form.assignedQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error("Enter a valid quantity.");
      return;
    }

    setSaving(true);
    try {
      const assignment = await quarantineEntityService.recordStock({
        source: source || undefined,
        custodyType,
        custodyHolderId: Number(holderId),
        productId: Number(productId),
        sectorId: Number(sectorId),
        assignedQty: qty,
        batchNo: form.batchNo || undefined,
        remarks:
          form.remarks ||
          "Recorded previously unrecorded entity belonging from quarantine intake",
      });
      toast.success("Entity stock recorded (sector used + custody; good stock unchanged).");
      onAssigned?.(assignment);
      onClose?.();
    } catch (error) {
      toast.error(
        quarantineEntityService.getErrorMessage(
          error,
          "Unable to record entity stock.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      activeModal={activeModal}
      onClose={onClose}
      title="Record vehicle stock"
      className="max-w-lg"
      centered
      labelClass="hidden"
      themeClass="bg-slate-900 dark:bg-slate-800 dark:border-b dark:border-slate-700"
      footerContent={
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-outline-dark" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="btn btn-dark" onClick={handleAssign} disabled={saving || !canRecord}>
            {saving ? "Saving..." : "Record stock"}
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-left">
        {!canRecord && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
            You do not have permission to record ad-hoc vehicle stock. Ask an admin to grant the <strong>quarantine.vehicle_stock_record</strong> permission.
          </div>
        )}
        <p className="text-sm text-slate-600 dark:text-slate-300">
          No open custody was found for{" "}
          <span className="font-semibold text-slate-900 dark:text-white">
            {productLabel || "this product"}
          </span>{" "}
          on{" "}
          <span className="font-semibold text-slate-900 dark:text-white">
            {entityLabel || "this entity"}
          </span>
          . Record the belonging that was already with the entity but never booked.
          This adds sector <span className="font-semibold">used</span> stock and custody —
          it does <span className="font-semibold">not</span> deduct good available inventory.
        </p>
        <div className="grid gap-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
            <p className="text-xs uppercase tracking-wide text-slate-500">Entity</p>
            <p className="font-medium text-slate-900 dark:text-white">{entityLabel || "—"}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
            <p className="text-xs uppercase tracking-wide text-slate-500">Product</p>
            <p className="font-medium text-slate-900 dark:text-white">{productLabel || "—"}</p>
          </div>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Quantity *
            <input
              type="number"
              min="0.0001"
              step="any"
              value={form.assignedQty}
              onChange={(event) =>
                setForm((current) => ({ ...current, assignedQty: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Batch (optional)
            <input
              type="text"
              value={form.batchNo}
              onChange={(event) =>
                setForm((current) => ({ ...current, batchNo: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
              placeholder="Optional batch / lot reference"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Remarks
            <textarea
              value={form.remarks}
              onChange={(event) =>
                setForm((current) => ({ ...current, remarks: event.target.value }))
              }
              rows={2}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
        </div>
      </div>
    </Modal>
  );
}
