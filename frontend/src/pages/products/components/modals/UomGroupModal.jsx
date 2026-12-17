import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import Textinput from "@/components/ui/Textinput";
import Select from "@/components/ui/Select";
import UomGroupService from "@/services/UomGroupService";
import UnitService from "@/services/UnitService";
import CompanyService from "@/services/CompanyService";

const emptyUnitRow = {
  unitId: "",
  conversionFactorToReference: "1",
  isActive: true,
};

export default function UomGroupModal({ activeModal, onClose, onCreated }) {
  const [saving, setSaving] = useState(false);
  const [valMsgs, setValMsgs] = useState({});
  const [units, setUnits] = useState([]);
  const [companies, setCompanies] = useState([]);

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [referenceUnitId, setReferenceUnitId] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [note, setNote] = useState("");
  const [calculationMode, setCalculationMode] = useState("auto"); // <-- Added calculation mode state
  const [unitRows, setUnitRows] = useState([{ ...emptyUnitRow }]);

  useEffect(() => {
    if (!activeModal) return;

    async function loadLookups() {
      try {
        const [unitRowsData, companyRowsData] = await Promise.all([
          new UnitService().getSelector(),
          new CompanyService().getSelector(),
        ]);
        setUnits(
          (unitRowsData || []).map((unit) => ({
            label: unit.name,
            value: String(unit.id),
            qty: Number(unit.qty), // <-- Store unit quantity for calculation matching
          })),
        );
        setCompanies(
          (companyRowsData || []).map((company) => ({
            label: company.nameEn || company.name,
            value: String(company.id),
          })),
        );
      } catch (error) {
        console.error("Failed to load UOM group lookups:", error);
        toast.error("Failed to load units/companies");
      }
    }

    loadLookups();
  }, [activeModal]);

  const resetForm = () => {
    setName("");
    setCode("");
    setReferenceUnitId("");
    setCompanyId("");
    setNote("");
    setCalculationMode("auto");
    setUnitRows([{ ...emptyUnitRow }]);
    setValMsgs({});
  };

  const handleClose = () => {
    resetForm();
    onClose?.();
  };

  // Trigger recalculations when Mode is switched back to Auto
  const handleCalculationModeChange = (modeValue) => {
    setCalculationMode(modeValue);

    if (modeValue === "auto") {
      const reference = units.find((u) => String(u.value) === String(referenceUnitId));
      setUnitRows((prev) =>
        prev.map((row) => {
          const selected = units.find((u) => String(u.value) === String(row.unitId));
          if (!reference || !selected || reference.qty <= 0) return row;

          return {
            ...row,
            conversionFactorToReference: (selected.qty / reference.qty).toString(),
          };
        }),
      );
    }
  };

  const handleReferenceUnitChange = (value) => {
    setReferenceUnitId(value);
    const reference = units.find((u) => String(u.value) === String(value));

    setUnitRows((prev) => {
      const rows = prev.length ? prev.map((row) => ({ ...row })) : [{ ...emptyUnitRow }];
      if (!value) return rows;

      let nextRows = [...rows];
      const index = rows.findIndex((row) => String(row.unitId) === String(value));

      if (index === -1) {
        nextRows = [
          { unitId: String(value), conversionFactorToReference: "1", isActive: true },
          ...rows.filter((row) => row.unitId),
        ];
      } else {
        nextRows = rows.map((row, i) =>
          i === index ? { ...row, unitId: String(value), conversionFactorToReference: "1" } : row,
        );
      }

      // Re-calculate math logic if running Auto mode
      if (calculationMode === "auto" && reference && reference.qty > 0) {
        return nextRows.map((row) => {
          const selected = units.find((u) => String(u.value) === String(row.unitId));
          if (!selected) return row;
          return {
            ...row,
            conversionFactorToReference: (selected.qty / reference.qty).toString(),
          };
        });
      }

      return nextRows;
    });
  };

  const updateUnitRow = (index, key, value) => {
    setUnitRows((prev) => {
      const isReferenceRow = String(prev[index]?.unitId) === String(referenceUnitId);
      if (isReferenceRow && key === "conversionFactorToReference") {
        return prev;
      }

      return prev.map((row, i) => {
        if (i !== index) return row;

        if (key === "unitId") {
          const duplicate = prev.some(
            (other, otherIndex) => otherIndex !== index && String(other.unitId) === String(value),
          );
          if (duplicate) {
            toast.warning("This unit is already in the group.");
            return row;
          }
        }

        const nextRow = { ...row, [key]: value };

        // Handle auto computation trigger
        if (key === "unitId" && calculationMode === "auto") {
          const reference = units.find((u) => String(u.value) === String(referenceUnitId));
          const selected = units.find((u) => String(u.value) === String(value));

          if (reference && selected && reference.qty > 0) {
            nextRow.conversionFactorToReference = (selected.qty / reference.qty).toString();
          }
        }

        return nextRow;
      });
    });
  };

  const addUnitRow = () => setUnitRows((prev) => [...prev, { ...emptyUnitRow }]);

  const removeUnitRow = (index) => {
    setUnitRows((prev) => {
      const row = prev[index];
      if (String(row?.unitId) === String(referenceUnitId)) return prev;
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error("Please give the UOM group a name");
      return;
    }
    if (!referenceUnitId) {
      toast.error("Please select a reference unit");
      return;
    }

    setSaving(true);
    setValMsgs({});

    try {
      const payload = {
        name,
        code,
        referenceUnitId,
        companyId: companyId || null,
        note,
        status: "active",
        calculationMode, // <-- Included calculationMode in backend payload dispatch
        units: unitRows
          .filter((row) => row.unitId)
          .map((row) => ({
            unitId: row.unitId,
            conversionFactorToReference: row.conversionFactorToReference || 1,
            isActive: row.isActive !== false,
          })),
      };

      const res = await new UomGroupService().create(payload);
      const createdGroup = res?.data || res;

      toast.success("✅ UOM group created successfully!");
      onCreated?.(createdGroup);
      handleClose();
    } catch (err) {
      console.error("Failed to create UOM group:", err);
      setValMsgs(err?.response?.data?.errors || {});
      toast.error(err?.response?.data?.message || "Failed to create UOM group");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Create UOM Group"
      activeModal={activeModal}
      onClose={handleClose}
      labelClass="hidden"
      className="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="form-label mb-0">Name</label>
            <Textinput
              placeholder="e.g. Weight"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            {valMsgs?.name?.[0] ? (
              <p className="mt-1 text-xs text-danger-500">{valMsgs.name[0]}</p>
            ) : null}
          </div>
          <div>
            <label className="form-label mb-0">Code</label>
            <Textinput
              placeholder="Optional code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label mb-0">Calculation Mode</label>
            <Select
              className="whitespace-nowrap text-xs"
              options={[
                { value: "auto", label: "Auto Calculate (By Unit Qty)" },
                { value: "manual", label: "Manual Input" },
              ]}
              value={calculationMode}
              onChange={(e) => handleCalculationModeChange(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label mb-0">Company</label>
            <Select
              className="whitespace-nowrap text-xs"
              classNamePrefix="select"
              placeholder="All companies"
              options={companies}
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="form-label mb-0">Reference unit</label>
            <Select
              className="whitespace-nowrap text-xs"
              classNamePrefix="select"
              placeholder="Select reference unit"
              options={units}
              value={referenceUnitId}
              onChange={(e) => handleReferenceUnitChange(e.target.value)}
              required
            />
            {valMsgs?.referenceUnitId?.[0] ? (
              <p className="mt-1 text-xs text-danger-500">{valMsgs.referenceUnitId[0]}</p>
            ) : null}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="form-label mb-0">Units in group</label>
            <Button
              type="button"
              text="Add unit"
              className="btn-sm btn-dark"
              icon="heroicons:plus"
              onClick={addUnitRow}
            />
          </div>

          <div className="space-y-2">
            {unitRows.map((row, index) => {
              const isReference = String(row.unitId) === String(referenceUnitId);
              return (
                <div
                  key={`uom-modal-unit-${index}`}
                  className="grid grid-cols-1 items-end gap-2 rounded-lg border border-slate-200 p-2 dark:border-slate-700 md:grid-cols-12"
                >
                  <div className="md:col-span-6">
                    <label className="form-label mb-0 text-xs">Unit</label>
                    <Select
                      className="whitespace-nowrap text-xs"
                      classNamePrefix="select"
                      placeholder="Select unit"
                      options={units}
                      value={row.unitId}
                      onChange={(e) => updateUnitRow(index, "unitId", e.target.value)}
                      isDisabled={isReference}
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="form-label mb-0 text-xs">Factor to reference</label>
                    <Textinput
                      type="number"
                      step="any"
                      value={row.conversionFactorToReference}
                      onChange={(e) =>
                        updateUnitRow(index, "conversionFactorToReference", e.target.value)
                      }
                      // Input is disabled if it's the reference row or if calculationMode is set to auto
                      disabled={isReference || calculationMode === "auto"}
                    />
                  </div>
                  <div className="flex items-center justify-end md:col-span-2">
                    {isReference ? (
                      <span className="text-xs font-semibold text-primary-500">Reference</span>
                    ) : (
                      <button
                        type="button"
                        className="text-danger-500"
                        onClick={() => removeUnitRow(index)}
                        aria-label="Remove unit row"
                      >
                        <Icon icon="heroicons:trash" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {valMsgs?.units?.[0] ? (
            <p className="mt-1 text-xs text-danger-500">{valMsgs.units[0]}</p>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" text="Cancel" className="btn-outline-dark" onClick={handleClose} />
          <Button
            type="submit"
            text={saving ? "Saving..." : "Create group"}
            className="btn-dark"
            disabled={saving}
            isLoading={saving}
          />
        </div>
      </form>
    </Modal>
  );
}