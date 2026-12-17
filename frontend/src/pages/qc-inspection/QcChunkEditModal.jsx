import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { InputField, LabelField } from "@/components/ui/FromField";
import QcInspectionService from "@/services/QcInspectionService";

const qcInspectionService = new QcInspectionService();

function toParamRows(parameterResults = []) {
  if (!Array.isArray(parameterResults)) {
    return [];
  }
  return parameterResults.map((param, index) => ({
    key: param?.parameterId || param?.id || `param-${index}`,
    parameterId: param?.parameterId || null,
    parameterName: param?.parameterName || param?.name || "Parameter",
    actualValue: param?.actualValue ?? param?.actual ?? "",
    minValue: param?.minValue ?? param?.min ?? "",
    maxValue: param?.maxValue ?? param?.max ?? "",
    isPassed: param?.isPassed,
    remarks: param?.remarks || "",
  }));
}

export default function QcChunkEditModal({
  open,
  onClose,
  inspectionId,
  chunk,
  onSaved,
}) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    challanNo: "",
    lotNo: "",
    batchNo: "",
    serialNo: "",
    expiryDate: "",
    remarks: "",
    passedQtyDelta: "",
    failedQtyDelta: "",
  });
  const [paramRows, setParamRows] = useState([]);

  useEffect(() => {
    if (!open || !chunk) {
      return;
    }
    setForm({
      challanNo: chunk.challanNo || "",
      lotNo: chunk.lotNo || "",
      batchNo: chunk.batchNo || "",
      serialNo: chunk.serialNo || "",
      expiryDate: chunk.expiryDate || "",
      remarks: chunk.remarks || "",
      passedQtyDelta: String(chunk.passedQtyDelta ?? ""),
      failedQtyDelta: String(chunk.failedQtyDelta ?? ""),
    });
    setParamRows(toParamRows(chunk.parameterResults));
  }, [open, chunk]);

  const handleSave = async () => {
    if (!inspectionId || !chunk?.id) {
      return;
    }

    setSaving(true);
    try {
      const parameterResults = paramRows.map((row) => ({
        parameterId: row.parameterId,
        parameterName: row.parameterName,
        actualValue: row.actualValue,
        minValue: row.minValue,
        maxValue: row.maxValue,
        isPassed: row.isPassed,
        remarks: row.remarks,
      }));

      await qcInspectionService.updateChunk(inspectionId, chunk.id, {
        challanNo: form.challanNo || null,
        lotNo: form.lotNo || null,
        batchNo: form.batchNo || null,
        serialNo: form.serialNo || null,
        expiryDate: form.expiryDate || null,
        remarks: form.remarks || null,
        passedQtyDelta: Number(form.passedQtyDelta || 0),
        failedQtyDelta: Number(form.failedQtyDelta || 0),
        parameterResults,
      });

      toast.success("Chunk corrected successfully");
      onSaved?.();
      onClose?.();
    } catch (err) {
      toast.error(
        qcInspectionService.getErrorMessage(err, "Failed to correct chunk"),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      activeModal={open}
      onClose={onClose}
      title="Correct QC chunk"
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
          <LabelField>Challan</LabelField>
          <InputField
            value={form.challanNo}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, challanNo: e.target.value }))
            }
          />
        </div>
        <div>
          <LabelField>Lot</LabelField>
          <InputField
            value={form.lotNo}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, lotNo: e.target.value }))
            }
          />
        </div>
        <div>
          <LabelField>Batch</LabelField>
          <InputField
            value={form.batchNo}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, batchNo: e.target.value }))
            }
          />
        </div>
        <div>
          <LabelField>Serial</LabelField>
          <InputField
            value={form.serialNo}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, serialNo: e.target.value }))
            }
          />
        </div>
        <div>
          <LabelField>Expiry</LabelField>
          <InputField
            type="date"
            value={form.expiryDate}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, expiryDate: e.target.value }))
            }
          />
        </div>
        <div>
          <LabelField>Passed Δ (this chunk)</LabelField>
          <InputField
            type="number"
            min="0"
            value={form.passedQtyDelta}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, passedQtyDelta: e.target.value }))
            }
          />
        </div>
        <div>
          <LabelField>Failed Δ (this chunk)</LabelField>
          <InputField
            type="number"
            min="0"
            value={form.failedQtyDelta}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, failedQtyDelta: e.target.value }))
            }
          />
        </div>
        <div className="sm:col-span-2">
          <LabelField>Remarks</LabelField>
          <InputField
            value={form.remarks}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, remarks: e.target.value }))
            }
          />
        </div>
      </div>

      {paramRows.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            Parameter snapshot
          </p>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2 text-left">Parameter</th>
                  <th className="px-3 py-2 text-left">Actual</th>
                  <th className="px-3 py-2 text-left">Min</th>
                  <th className="px-3 py-2 text-left">Max</th>
                </tr>
              </thead>
              <tbody>
                {paramRows.map((row, index) => (
                  <tr
                    key={row.key}
                    className="border-t border-slate-200 dark:border-slate-700"
                  >
                    <td className="px-3 py-2">{row.parameterName}</td>
                    <td className="px-3 py-2">
                      <InputField
                        value={row.actualValue}
                        onChange={(e) => {
                          const value = e.target.value;
                          setParamRows((prev) =>
                            prev.map((entry, i) =>
                              i === index
                                ? { ...entry, actualValue: value }
                                : entry,
                            ),
                          );
                        }}
                      />
                    </td>
                    <td className="px-3 py-2">{row.minValue}</td>
                    <td className="px-3 py-2">{row.maxValue}</td>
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
