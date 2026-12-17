import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { InputField, LabelField, SearchableSelect } from "@/components/ui/FromField";
import GrnService from "@/services/GrnService";
import SalesService from "@/services/SalesService";
import { useGlobalData } from "@/context/GlobalDataContext";

const grnService = new GrnService();
const salesService = new SalesService();

const UNLOAD_PARTY_TYPE_OPTIONS = [
  { value: "employee", label: "Employee" },
  { value: "labour", label: "Labour" },
  { value: "vendor", label: "Vendor" },
  { value: "dealer", label: "Dealer" },
];

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Rejected qty: a manually entered value wins; otherwise it is
 * auto-calculated as received - accepted (never negative).
 */
function calcRejected(row) {
  if (row.rejectedManual) return toNumber(row.rejectedQty);
  return Math.max(toNumber(row.receivedQty) - toNumber(row.acceptedQty), 0);
}

function toItemRows(items = []) {
  if (!Array.isArray(items)) {
    return [];
  }
  return items.map((item) => {
    const rejected = toNumber(item.rejectedQty);
    return {
      id: item.id,
      productName: item.productName || "Product",
      receivedQty: item.receivedQty,
      acceptedQty: toNumber(item.acceptedQty),
      rejectedQty: rejected,
      // An existing positive rejected qty counts as "given".
      rejectedManual: rejected > 0,
      batchNo: item.batchNo || "",
      expiryDate: item.expiryDate || "",
      remarks: item.remarks || "",
    };
  });
}

/**
 * Correct a single GRN chunk — the unload event's own party/bill, plus
 * batch/expiry/remarks on the lines it received. Mirrors
 * QcChunkEditModal's pattern: one focused modal per chunk, launched from
 * the expandable chunk row, instead of a full-page edit.
 */
export default function GrnChunkEditModal({ open, onClose, chunk, onSaved }) {
  const { employeesData, fetchData } = useGlobalData();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    unloadBy: null,
    unloadById: null,
    unloadBill: "",
    note: "",
  });
  const [itemRows, setItemRows] = useState([]);
  const [labourOptions, setLabourOptions] = useState([]);
  const [partyLoading, setPartyLoading] = useState(false);

  useEffect(() => {
    if (!open || !chunk) {
      return;
    }
    setForm({
      unloadBy: chunk.unloadBy || null,
      unloadById: chunk.unloadById != null ? String(chunk.unloadById) : null,
      unloadBill: chunk.unloadBill != null ? String(chunk.unloadBill) : "0",
      note: chunk.note || "",
    });
    setItemRows(toItemRows(chunk.items));
  }, [open, chunk]);

  // Employee list is the same GlobalDataContext source GrnForm's create
  // page uses (cached/shared across the app). Labour comes from the
  // attached Sales list API — there's no global-context type for it yet.
  useEffect(() => {
    if (!open) return;

    if (form.unloadBy === "employee" && employeesData.length === 0) {
      setPartyLoading(true);
      Promise.resolve(fetchData("employees"))
        .catch(() => toast.error("Failed to load employee list"))
        .finally(() => setPartyLoading(false));
    }

    if (form.unloadBy === "labour" && labourOptions.length === 0) {
      setPartyLoading(true);
      salesService
        .getLabourInfoList()
        .then((list) => setLabourOptions(list || []))
        .catch(() => toast.error("Failed to load labour list"))
        .finally(() => setPartyLoading(false));
    }
  }, [open, form.unloadBy, employeesData.length, labourOptions.length, fetchData]);

  const dynamicUnloadOptions = useMemo(() => {
    if (form.unloadBy === "employee") {
      return employeesData.map((e) => ({ ...e, value: String(e.value) }));
    }
    if (form.unloadBy === "labour") return labourOptions;
    // Vendor/dealer aren't backed by a list source in this modal yet.
    return [];
  }, [form.unloadBy, employeesData, labourOptions]);

  const updateRow = (index, patch) => {
    setItemRows((prev) =>
      prev.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)),
    );
  };

  const handleSave = async () => {
    if (!chunk?.id) {
      return;
    }

    // Accepted + rejected (given or auto) must not exceed received.
    for (const row of itemRows) {
      const accepted = toNumber(row.acceptedQty);
      const rejected = calcRejected(row);
      if (accepted + rejected > toNumber(row.receivedQty)) {
        toast.error(
          `${row.productName}: accepted + rejected cannot exceed received qty`,
        );
        return;
      }
    }

    setSaving(true);
    try {
      // The chunk carries the same structural fields (poId/vendorId/
      // companyId/sectorId/grnDate) as any GRN row — reuse chunk's own
      // values so the update call satisfies validation without touching
      // them.
      await grnService.update(chunk.id, {
        poId: chunk.poId,
        vendorId: chunk.vendorId,
        companyId: chunk.companyId,
        sectorId: chunk.sectorId,
        grnDate: chunk.grnDate,
        unloadBy: form.unloadBy || null,
        unloadById: form.unloadById || null,
        unloadBill: form.unloadBill === "" ? 0 : form.unloadBill,
        note: form.note || null,
      });

      for (const row of itemRows) {
        if (!row.id) continue;
        await grnService.updateItem(chunk.id, row.id, {
          acceptedQty: toNumber(row.acceptedQty),
          rejectedQty: calcRejected(row),
          expiryDate: row.expiryDate || null,
          remarks: row.remarks || null,
        });
      }

      toast.success("Chunk corrected successfully");
      onSaved?.();
      onClose?.();
    } catch (err) {
      toast.error(grnService.getErrorMessage(err, "Failed to correct chunk"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      activeModal={open}
      onClose={onClose}
      title={`Correct GRN chunk${chunk?.grnNo ? ` — ${chunk.grnNo}` : ""}`}
      className="max-w-3xl"
      centered
      scrollContent
      footerContent={
        <>
          <Button
            text="Cancel"
            className="btn-outline-dark"
            onClick={onClose}
            disabled={saving}
          />
          <Button
            text={saving ? "Saving..." : "Save correction"}
            className="btn-primary"
            onClick={handleSave}
            disabled={saving}
          />
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <LabelField>Unload By (Type)</LabelField>
          <SearchableSelect
            value={form.unloadBy}
            onChange={(e) => {
              const value = e.target.value || null;
              setForm((prev) => ({ ...prev, unloadBy: value, unloadById: null }));
            }}
            options={UNLOAD_PARTY_TYPE_OPTIONS}
            placeholder="Select unload party type"
            disabled={saving}
            menuPortalZIndex={100000}
          />
        </div>
        <div>
          <LabelField>Unload bill (this chunk)</LabelField>
          <InputField
            type="number"
            min="0"
            step="0.01"
            value={form.unloadBill}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, unloadBill: e.target.value }))
            }
          />
        </div>
        {form.unloadBy && (
          <div>
            <LabelField>
              {form.unloadBy === "employee" ? "Employee" :
               form.unloadBy === "labour" ? "Labour" :
               form.unloadBy === "vendor" ? "Vendor" : "Dealer"}
            </LabelField>
            <SearchableSelect
              value={form.unloadById}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, unloadById: e.target.value || null }))
              }
              options={dynamicUnloadOptions}
              placeholder={partyLoading ? "Loading list..." : `Select ${form.unloadBy}`}
              disabled={saving || partyLoading}
              menuPortalZIndex={100000}
            />
          </div>
        )}
        <div className="sm:col-span-2">
          <LabelField>Note</LabelField>
          <InputField
            value={form.note}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, note: e.target.value }))
            }
          />
        </div>
      </div>

      {itemRows.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            Lines on this chunk
          </p>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2 text-left">Product</th>
                  <th className="px-3 py-2 text-left">Received</th>
                  <th className="px-3 py-2 text-left">Accepted</th>
                  <th className="px-3 py-2 text-left">Rejected</th>
                  <th className="px-3 py-2 text-left">Batch</th>
                  <th className="px-3 py-2 text-left">Expiry</th>
                  <th className="px-3 py-2 text-left">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {itemRows.map((row, index) => (
                  <tr
                    key={row.id || index}
                    className="border-t border-slate-200 dark:border-slate-700"
                  >
                    <td className="px-3 py-2">{row.productName}</td>
                    <td className="px-3 py-2">{Number(row.receivedQty || 0)}</td>
                    <td className="px-3 py-2">
                      <InputField
                        type="number"
                        min="0"
                        max={row.receivedQty}
                        value={row.acceptedQty}
                        onChange={(e) =>
                          updateRow(index, { acceptedQty: e.target.value })
                        }
                      />
                    </td>
                    <td className="px-3 py-2">
                      <InputField
                        type="number"
                        min="0"
                        max={row.receivedQty}
                        value={row.rejectedManual ? row.rejectedQty : calcRejected(row)}
                        onChange={(e) => {
                          const value = e.target.value;
                          updateRow(index, {
                            rejectedQty: value,
                            // Empty -> back to auto (received - accepted)
                            rejectedManual: value !== "",
                          });
                        }}
                      />
                    </td>
                    <td className="px-3 py-2 font-mono">{row.batchNo || "-"}</td>
                    <td className="px-3 py-2">
                      <InputField
                        type="date"
                        value={row.expiryDate}
                        onChange={(e) =>
                          updateRow(index, { expiryDate: e.target.value })
                        }
                      />
                    </td>
                    <td className="px-3 py-2">
                      <InputField
                        value={row.remarks}
                        onChange={(e) =>
                          updateRow(index, { remarks: e.target.value })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}