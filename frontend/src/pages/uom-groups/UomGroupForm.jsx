import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import Alert from "@/components/ui/Alert";
import Icon from "@/components/ui/Icon";
import Textarea from "@/components/ui/Textarea";
import Textinput from "@/components/ui/Textinput";
import Loading from "@/components/Loading";
import {
  ScmSearchableSelect,
  ScmWorkspacePanel,
  ScmWorkspaceShell,
} from "@/components/scm";
import UomGroupService from "@/services/UomGroupService";
import UnitService from "@/services/UnitService";
import CompanyService from "@/services/CompanyService";
import { handleSidebarCollapsed } from "@/store/layout";

const uomGroupService = new UomGroupService();
const emptyUnitRow = {
  unitId: "",
  conversionFactorToReference: "1",
  isActive: true,
};

function buildUnitRowsFromReference(referenceUnitId, existingRows = []) {
  const rows = existingRows.length
    ? existingRows.map((row) => ({ ...row }))
    : [{ ...emptyUnitRow }];

  if (!referenceUnitId) {
    return rows;
  }

  const referenceId = String(referenceUnitId);
  const index = rows.findIndex((row) => String(row.unitId) === referenceId);

  if (index === -1) {
    return [
      {
        unitId: referenceId,
        conversionFactorToReference: "1",
        isActive: true,
      },
      ...rows.filter((row) => row.unitId),
    ];
  }

  return rows.map((row, rowIndex) =>
    rowIndex === index
      ? { ...row, unitId: referenceId, conversionFactorToReference: "1" }
      : row,
  );
}

export default function UomGroupForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const isEdit = Boolean(id);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [units, setUnits] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [valMsgs, setValMsgs] = useState({});
   const [form, setForm] = useState({
    name: "",
    code: "",
    referenceUnitId: "",
    companyId: "",
    note: "",
    status: "active",
    calculationMode: "auto", // <-- Added state
    units: [{ ...emptyUnitRow }],
  });

  useEffect(() => {
    dispatch(handleSidebarCollapsed(true));
    return () => dispatch(handleSidebarCollapsed(false));
  }, [dispatch]);

//   useEffect(() => {
//     async function loadLookups() {
//       try {
//         const [unitRows, companyRows] = await Promise.all([
//           new UnitService().getSelector(),
//           new CompanyService().getSelector(),
//         ]);
//         // setUnits(
//         //   (unitRows || []).map((unit) => ({
//         //     label: unit.name,
//         //     value: String(unit.id),
//         //   })),
//         // );

//         setUnits(
//   (unitRows || []).map((unit) => ({
//       label: unit.name,
//       value: String(unit.id),
//       qty: Number(unit.qty),
//   }))
// );
//         setCompanies(
//           (companyRows || []).map((company) => ({
//             label: company.nameEn || company.name,
//             value: String(company.id),
//           })),
//         );
//       } catch (error) {
//         console.error("Failed to load UOM group lookups:", error);
//         toast.error("Failed to load lookup data");
//       }
//     }

//     loadLookups();
//   }, []);


const loadLookups = async () => {
  try {
    const [unitRows, companyRows] = await Promise.all([
      new UnitService().getSelector(),
      new CompanyService().getSelector(),
    ]);

    setUnits(
      (unitRows || []).map((unit) => ({
        label: unit.name,
        value: String(unit.id),
        qty: Number(unit.qty),
      }))
    );

    setCompanies(
      (companyRows || []).map((company) => ({
        label: company.nameEn || company.name,
        value: String(company.id),
      }))
    );
  } catch (error) {
    console.error("Failed to load UOM group lookups:", error);
    toast.error("Failed to load lookup data");
  }
};

useEffect(() => {
  loadLookups();
}, []);

  useEffect(() => {
    if (!isEdit) {
      return;
    }

    async function loadGroup() {
      setLoading(true);
      try {
        const group = await uomGroupService.getOne(id);
        setForm({
          name: group?.name || "",
          code: group?.code || "",
          referenceUnitId: group?.referenceUnitId
            ? String(group.referenceUnitId)
            : "",
          companyId: group?.companyId ? String(group.companyId) : "",
          note: group?.note || "",
          status: group?.status || "active",
          units: (group?.units || []).length
            ? group.units.map((row) => ({
                unitId: String(row.unitId || row.unit?.id || ""),
                conversionFactorToReference: String(
                  row.conversionFactorToReference ?? 1,
                ),
                isActive: row.isActive !== false,
              }))
            : [{ ...emptyUnitRow }],
        });
      } catch (error) {
        console.error("Failed to load UOM group:", error);
        toast.error("Failed to load UOM group");
      } finally {
        setLoading(false);
      }
    }

    loadGroup();
  }, [id, isEdit]);

  const handleRefresh = async () => {
  setRefreshing(true);
  try {
    await loadLookups();
    toast.success("Lookup data refreshed");
  } finally {
    setRefreshing(false);
  }
};

  const unitOptions = useMemo(() => units, [units]);

  const referenceUnitName = useMemo(() => {
    const match = unitOptions.find(
      (option) => String(option.value) === String(form.referenceUnitId),
    );
    return match?.label || "reference unit";
  }, [form.referenceUnitId, unitOptions]);

  const conversionPreview = useMemo(() => {
    return (form.units || [])
      .filter((row) => row.unitId)
      .map((row) => {
        const unitName =
          unitOptions.find((option) => String(option.value) === String(row.unitId))
            ?.label || `Unit #${row.unitId}`;
        const factor = Number(row.conversionFactorToReference || 1);
        const isReference =
          String(row.unitId) === String(form.referenceUnitId);

        return {
          unitName,
          factor,
          isReference,
          label: isReference
            ? `1 ${unitName} = 1 ${referenceUnitName}`
            : `1 ${unitName} = ${factor} ${referenceUnitName}`,
        };
      });
  }, [form.referenceUnitId, form.units, referenceUnitName, unitOptions]);

 const updateField = (key, value) => {
    setForm((prev) => {
      if (key === "referenceUnitId") {
        const reference = unitOptions.find(u => String(u.value) === String(value));
        
        const units = buildUnitRowsFromReference(value, prev.units).map(row => {
          if (prev.calculationMode === "manual") return row; // Skip calculation if manual

          const selected = unitOptions.find(u => String(u.value) === String(row.unitId));
          if (!reference || !selected || reference.qty <= 0) return row;

          return {
            ...row,
            conversionFactorToReference: (selected.qty / reference.qty).toString(),
          };
        });

        return { ...prev, referenceUnitId: value, units };
      }

      // If mode switches back to auto, force recalculation of existing units
      if (key === "calculationMode" && value === "auto") {
        const reference = unitOptions.find(u => String(u.value) === String(prev.referenceUnitId));
        const units = prev.units.map(row => {
          const selected = unitOptions.find(u => String(u.value) === String(row.unitId));
          if (!reference || !selected || reference.qty <= 0) return row;
          return {
            ...row,
            conversionFactorToReference: (selected.qty / reference.qty).toString(),
          };
        });
        return { ...prev, calculationMode: value, units };
      }

      return { ...prev, [key]: value };
    });
  };
  const updateUnitRow = (index, key, value) => {
    setForm((prev) => {
      const isReferenceRow = String(prev.units[index]?.unitId) === String(prev.referenceUnitId);
      if (isReferenceRow && key === "conversionFactorToReference") return prev;

      const nextUnits = prev.units.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const nextRow = { ...row, [key]: value };

        // Auto calculate only if mode is 'auto'
        if (key === "unitId" && prev.calculationMode === "auto") {
          const reference = unitOptions.find(u => String(u.value) === String(prev.referenceUnitId));
          const selected = unitOptions.find(u => String(u.value) === String(value));

          if (reference && selected && reference.qty > 0) {
            nextRow.conversionFactorToReference = (selected.qty / reference.qty).toString();
          }
        }
        return nextRow;
      });

      return { ...prev, units: nextUnits };
    });
  };


  const addUnitRow = () => {
    setForm((prev) => ({
      ...prev,
      units: [...prev.units, { ...emptyUnitRow }],
    }));
  };

  const removeUnitRow = (index) => {
    setForm((prev) => {
      const row = prev.units[index];
      if (String(row?.unitId) === String(prev.referenceUnitId)) {
        toast.warning("Reference unit cannot be removed from the group.");
        return prev;
      }

      return {
        ...prev,
        units:
          prev.units.length > 1
            ? prev.units.filter((_, rowIndex) => rowIndex !== index)
            : prev.units,
      };
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setValMsgs({});

    const payload = {
      name: form.name.trim(),
      code: form.code.trim() || null,
      referenceUnitId: form.referenceUnitId ? Number(form.referenceUnitId) : null,
      companyId: form.companyId ? Number(form.companyId) : null,
      note: form.note.trim() || null,
      status: form.status || "active",
      calculationMode: form.calculationMode, // <-- Send mode to backend
      units: (form.units || [])
        .filter((row) => row.unitId)
        .map((row) => ({
          unitId: Number(row.unitId),
          conversionFactorToReference: Number(row.conversionFactorToReference || 1),
          isActive: row.isActive !== false,
        })),
    };

    if (!payload.name) {
      toast.error("Group name is required");
      return;
    }

    if (!payload.referenceUnitId) {
      toast.error("Reference unit is required");
      return;
    }

    if (!payload.units.length) {
      toast.error("Add at least one unit to the group");
      return;
    }

    const uniqueUnitIds = new Set(payload.units.map((row) => row.unitId));
    if (uniqueUnitIds.size !== payload.units.length) {
      toast.error("Duplicate units are not allowed");
      return;
    }

    setSaving(true);
    try {
      if (isEdit) {
        await uomGroupService.update(id, payload);
        toast.success("UOM group updated");
      } else {
        await uomGroupService.create(payload);
        toast.success("UOM group created");
      }
      navigate("/uom-groups");
    } catch (error) {
      console.error("Failed to save UOM group:", error);
      setValMsgs(error?.response?.data?.errors || {});
      toast.error(error?.response?.data?.message || "Failed to save UOM group");
    } finally {
      setSaving(false);
    }
  };

 const pageActions = (
  <div className="flex items-center gap-2">
    <Button
      type="button"
      text={refreshing ? "Refreshing..." : "Refresh"}
      icon="heroicons:arrow-path"
      className="btn-sm btn-outline-dark"
      onClick={handleRefresh}
      isLoading={refreshing}
      disabled={refreshing}
    />

    <Link to="/uom-groups">
      <Button
        text="Back to list"
        icon="heroicons:arrow-left"
        className="btn-sm bg-slate-900 text-white dark:bg-slate-700"
      />
    </Link>
  </div>
);

  const mainContent = loading ? (
    <div className="flex min-h-[320px] items-center justify-center">
      <Loading />
    </div>
  ) : (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-2">
        <ScmWorkspacePanel
          eyebrow="Group profile"
          title={isEdit ? "Edit group" : "New group"}
          description="Name the group and choose company scope and status."
        >
          <div className="space-y-4">
            <div>
              <label className="form-label">Name</label>
              <Textinput
                value={form.name}
                onChange={(e) => updateField("name", e.target.value)}
                placeholder="e.g. Weight"
                required
              />
              {valMsgs?.name?.[0] ? (
                <Alert label={valMsgs.name[0]} className="alert-danger my-2" />
              ) : null}
            </div>
            <div>
              <label className="form-label">Code</label>
              <Textinput
                value={form.code}
                onChange={(e) => updateField("code", e.target.value)}
                placeholder="Optional code"
              />
            </div>
            <div>
              <label className="form-label">Company</label>
              <ScmSearchableSelect
                inputId="uomGroupCompany"
                value={form.companyId}
                onChange={(value) => updateField("companyId", value)}
                options={companies}
                placeholder="All companies"
              />
            </div>
            <div>
              <label className="form-label">Status</label>
              <ScmSearchableSelect
                inputId="uomGroupStatus"
                value={form.status}
                onChange={(value) => updateField("status", value)}
                options={[
                  { value: "active", label: "Active" },
                  { value: "inactive", label: "Inactive" },
                ]}
                placeholder="Status"
              />
            </div>
            <div>
              <label className="form-label">Note</label>
              <Textarea
                value={form.note}
                onChange={(e) => updateField("note", e.target.value)}
                placeholder="Optional note"
              />
            </div>
            <div>
              <label className="form-label">Calculation Mode</label>
              <ScmSearchableSelect
                inputId="uomCalculationMode"
                value={form.calculationMode}
                onChange={(value) => updateField("calculationMode", value)}
                options={[
                  { value: "auto", label: "Auto Calculate (By Unit Qty)" },
                  { value: "manual", label: "Manual Input" },
                ]}
              />
            </div>
          </div>
        </ScmWorkspacePanel>

       <ScmWorkspacePanel
  eyebrow="Conversion setup"
  title="Reference unit and members"
  description="All factors are relative to the reference unit (factor = 1)."
>
  <div className="space-y-4">
    {/* Reference Unit Selector */}
    <div>
      <label className="form-label">Reference unit</label>
      <ScmSearchableSelect
        inputId="uomGroupReferenceUnit"
        value={form.referenceUnitId}
        onChange={(value) => updateField("referenceUnitId", value)}
        options={unitOptions}
        placeholder="Select reference unit"
      />
      {valMsgs?.referenceUnitId?.[0] ? (
        <Alert
          label={valMsgs.referenceUnitId[0]}
          className="alert-danger my-2"
        />
      ) : null}
    </div>

    {/* Units Section Header (This was missing!) */}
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

      {valMsgs?.units?.[0] ? (
        <Alert label={valMsgs.units[0]} className="alert-danger my-2" />
      ) : null}

      {/* Units Repeater List */}
      <div className="space-y-3">
        {form.units.map((row, index) => {
          const isReference = String(row.unitId) === String(form.referenceUnitId);
          return (
            <div
              key={`unit-row-${index}`}
              className="grid grid-cols-1 items-end gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700 md:grid-cols-12"
            >
              <div className="md:col-span-5">
                <label className="form-label">Unit</label>
                <ScmSearchableSelect
                  inputId={`uomGroupUnit-${index}`}
                  value={row.unitId}
                  onChange={(value) => updateUnitRow(index, "unitId", value)}
                  options={unitOptions}
                  placeholder="Select unit"
                  isDisabled={isReference}
                />
              </div>

              <div className="md:col-span-3">
                <label className="form-label">Factor to reference</label>
                <Textinput
                  type="number"
                  step="any"
                  value={row.conversionFactorToReference}
                  onChange={(e) =>
                    updateUnitRow(index, "conversionFactorToReference", e.target.value)
                  }
                  disabled={isReference || form.calculationMode === "auto"}
                />
              </div>

              <div className="flex items-center gap-2 pb-1 md:col-span-3">
                <input
                  id={`unit-active-${index}`}
                  type="checkbox"
                  checked={row.isActive !== false}
                  onChange={(e) =>
                    updateUnitRow(index, "isActive", e.target.checked)
                  }
                />
                <label htmlFor={`unit-active-${index}`}>Active</label>
                {isReference ? (
                  <span className="text-xs font-semibold text-primary-500">
                    Reference
                  </span>
                ) : null}
              </div>

              <div className="flex justify-end md:col-span-1">
                <button
                  type="button"
                  className="text-danger-500 disabled:opacity-40"
                  onClick={() => removeUnitRow(index)}
                  disabled={isReference}
                  aria-label="Remove unit row"
                >
                  <Icon icon="heroicons:trash" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>

    {/* Conversion Preview Layout */}
    {conversionPreview.length ? (
      <div className="rounded-xl border border-dashed border-primary-300 bg-primary-50/40 p-3 dark:border-primary-800 dark:bg-primary-950/20">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary-700 dark:text-primary-300">
          Conversion preview
        </p>
        <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-200">
          {conversionPreview.map((row) => (
            <li key={row.label}>{row.label}</li>
          ))}
        </ul>
      </div>
    ) : null}
  </div>
</ScmWorkspacePanel>
      </div>

      <div className="sticky bottom-0 z-10 flex justify-end gap-2 rounded-xl border border-slate-200 bg-white/95 p-3 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
        <Link to="/uom-groups">
          <Button type="button" text="Cancel" className="btn-outline-dark" />
        </Link>
        <Button
          type="submit"
          text={saving ? "Saving..." : isEdit ? "Update group" : "Create group"}
          className="btn-dark"
          disabled={saving}
          isLoading={saving}
        />
      </div>
    </form>
  );

  return (
    <ScmWorkspaceShell
      title={isEdit ? "Update UOM Group" : "Create UOM Group"}
      subtitle="Define reference unit and conversion factors for related units."
      pageActions={pageActions}
      heroTitle={isEdit ? "Refine conversion group" : "Build a conversion group"}
      heroDescription="Set the reference unit, add member units with factors, and keep product stock conversions consistent."
      chips={[
        { label: isEdit ? `Editing #${id}` : "New group", tone: "slate" },
        {
          label: form.referenceUnitId
            ? `Reference: ${referenceUnitName}`
            : "Reference required",
          tone: form.referenceUnitId ? "cyan" : "amber",
        },
        {
          label: `${form.units.filter((row) => row.unitId).length} units`,
          tone: "emerald",
        },
      ]}
      mainContent={mainContent}
    />
  );
}
