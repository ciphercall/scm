import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Icon } from "@iconify/react";
import { ScmAccessScopeNotice, ScmPageHeader } from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { LabelField, SearchableSelect } from "@/components/ui/FromField";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import CategoryService from "@/services/CategoryService";
import qcDepartmentService from "@/services/QcDepartmentService";
import UserService from "@/services/UserService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

const COLOUR_OPTIONS = [
  { value: "#3b82f6", label: "Blue" },
  { value: "#10b981", label: "Emerald" },
  { value: "#f59e0b", label: "Amber" },
  { value: "#8b5cf6", label: "Violet" },
  { value: "#ef4444", label: "Red" },
  { value: "#06b6d4", label: "Cyan" },
];

const ICON_OPTIONS = [
  { value: "heroicons-outline:beaker", label: "Beaker" },
  { value: "heroicons-outline:cpu-chip", label: "Chip" },
  { value: "heroicons-outline:cube", label: "Cube" },
  { value: "heroicons-outline:fire", label: "Fire" },
  { value: "heroicons-outline:globe-alt", label: "Globe" },
  { value: "heroicons-outline:shield-check", label: "Shield" },
  { value: "heroicons-outline:wrench-screwdriver", label: "Wrench" },
  { value: "heroicons-outline:truck", label: "Truck" },
  { value: "heroicons-outline:building-office-2", label: "Building" },
  { value: "heroicons-outline:clipboard-document-check", label: "Clipboard" },
];

function buildTeamAssignment(user = {}) {
  return {
    userId: user?.userId ? String(user.userId) : user?.id ? String(user.id) : "",
    canInspect: Boolean(user?.canInspect ?? true),
    canApprove: Boolean(user?.canApprove),
    canManage: Boolean(user?.canManage),
  };
}

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber:
      "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
  };

  return (
    <div
      className={`rounded-3xl border px-4 py-4 shadow-sm ${toneClasses[tone] || toneClasses.slate}`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
    </div>
  );
}

export default function QcDepartmentManage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const isEdit = Boolean(id);
  const authorizationServiceRef = useRef(new AuthorizationService());
  const categoryServiceRef = useRef(new CategoryService());
  const userServiceRef = useRef(new UserService());
  const authorizationService = authorizationServiceRef.current;

  const canCreate = authorizationService.canRender(
    [permissions.qcDepartment.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.qcDepartment.update],
    user?.permissions || [],
  );
  const canAssign = authorizationService.canRender(
    [permissions.qcDepartment.assignUsers],
    user?.permissions || [],
  );
  const canAccessForm = isEdit ? canUpdate : canCreate;

  const [form, setForm] = useState({
    code: "",
    name: "",
    nameBn: "",
    description: "",
    icon: ICON_OPTIONS[0].value,
    color: COLOUR_OPTIONS[0].value,
    isActive: true,
    categoryIds: [],
  });
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [userOptions, setUserOptions] = useState([]);
  const [teamAssignments, setTeamAssignments] = useState([]);
  const [initialAssignments, setInitialAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [categoriesSyncing, setCategoriesSyncing] = useState(false);
  const [personnelSyncing, setPersonnelSyncing] = useState(false);

  const selectedColorLabel = useMemo(
    () =>
      COLOUR_OPTIONS.find((entry) => entry.value === form.color)?.label ||
      "Custom",
    [form.color],
  );
  const selectedIconLabel = useMemo(
    () =>
      ICON_OPTIONS.find((entry) => entry.value === form.icon)?.label ||
      "Department icon",
    [form.icon],
  );
  const filteredAssignments = useMemo(
    () => teamAssignments.filter((entry) => entry.userId),
    [teamAssignments],
  );

  const handleChange = useCallback((key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
  }, []);

  async function loadCategoryOptions() {
    const categories = await categoryServiceRef.current.getSelector();

    return (categories || []).map((category) => ({
      value: String(category.id),
      label: category.name || category.categoryName || String(category.id),
    }));
  }

  async function loadUserOptions() {
    if (!canAssign) {
      return [];
    }

    const users = await userServiceRef.current.getSelector();

    return (users || []).map((entry) => ({
      value: String(entry.id),
      label: entry.name || entry.username || String(entry.id),
    }));
  }

  async function loadReferenceData() {
    const [categoriesResult, usersResult] = await Promise.allSettled([
      loadCategoryOptions(),
      loadUserOptions(),
    ]);

    if (categoriesResult.status === "fulfilled") {
      setCategoryOptions(categoriesResult.value);
    } else {
      setCategoryOptions([]);
      throw categoriesResult.reason;
    }

    if (usersResult.status === "fulfilled") {
      setUserOptions(usersResult.value);
    } else if (canAssign) {
      setUserOptions([]);
      throw usersResult.reason;
    } else {
      setUserOptions([]);
    }
  }

  async function loadDepartment() {
    const department = await qcDepartmentService.getOne(id);

    setForm({
      code: department.code || "",
      name: department.name || "",
      nameBn: department.nameBn || "",
      description: department.description || "",
      icon: department.icon || ICON_OPTIONS[0].value,
      color: department.color || COLOUR_OPTIONS[0].value,
      isActive: department.isActive ?? true,
      categoryIds: (department.categories || []).map((category) =>
        String(category.id),
      ),
    });

    const assignments = (department.users || []).map((entry) =>
      buildTeamAssignment(entry),
    );
    setTeamAssignments(assignments);
    setInitialAssignments(assignments);
  }

  useEffect(() => {
    if (!canAccessForm) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadPage() {
      setLoading(true);
      setError("");

      try {
        await loadReferenceData();

        if (isEdit) {
          await loadDepartment();
        }

        if (active) {
          setLoading(false);
        }
      } catch (requestError) {
        if (active) {
          setError(
            qcDepartmentService.getErrorMessage(
              requestError,
              "Failed to load QC department form data.",
            ),
          );
          setLoading(false);
        }
      }
    }

    loadPage().catch(() => undefined);

    return () => {
      active = false;
    };
  }, [canAccessForm, canAssign, id, isEdit]);

  function addTeamRow() {
    setTeamAssignments((current) => [
      ...current,
      {
        userId: "",
        canInspect: true,
        canApprove: false,
        canManage: false,
      },
    ]);
  }

  function updateTeamRow(index, key, value) {
    setTeamAssignments((current) =>
      current.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, [key]: value } : entry,
      ),
    );
  }

  function removeTeamRow(index) {
    setTeamAssignments((current) =>
      current.filter((_, entryIndex) => entryIndex !== index),
    );
  }

  async function syncCategoriesSection() {
    try {
      setCategoriesSyncing(true);
      setError("");
      setCategoryOptions(await loadCategoryOptions());
    } catch (requestError) {
      setError(
        qcDepartmentService.getErrorMessage(
          requestError,
          "Failed to refresh QC categories.",
        ),
      );
    } finally {
      setCategoriesSyncing(false);
    }
  }

  async function syncPersonnelSection() {
    try {
      setPersonnelSyncing(true);
      setError("");
      setUserOptions(await loadUserOptions());

      if (isEdit) {
        await loadDepartment();
      }
    } catch (requestError) {
      setError(
        qcDepartmentService.getErrorMessage(
          requestError,
          "Failed to refresh QC personnel options.",
        ),
      );
    } finally {
      setPersonnelSyncing(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!form.code.trim() || !form.name.trim()) {
      setError("Department code and name are required.");
      return;
    }

    const duplicateUserIds = filteredAssignments
      .map((entry) => entry.userId)
      .filter(
        (value, index, values) => value && values.indexOf(value) !== index,
      );

    if (duplicateUserIds.length > 0) {
      setError("Each team member can only be assigned once in the department roster.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        ...form,
        categoryIds: form.categoryIds.map((entry) => Number(entry)),
      };

      const savedDepartment = isEdit
        ? await qcDepartmentService.update(id, payload)
        : await qcDepartmentService.create(payload);

      const departmentId = savedDepartment?.id || id;

      if (canAssign) {
        const teamPayload = filteredAssignments.map((entry) => ({
          userId: Number(entry.userId),
          canInspect: Boolean(entry.canInspect),
          canApprove: Boolean(entry.canApprove),
          canManage: Boolean(entry.canManage),
        }));

        if (teamPayload.length > 0) {
          await qcDepartmentService.assignUsers(departmentId, teamPayload);
        } else if (isEdit && initialAssignments.length > 0) {
          await Promise.all(
            initialAssignments.map((entry) =>
              qcDepartmentService.removeUser(
                departmentId,
                Number(entry.userId),
              ),
            ),
          );
        }
      }

      prefetchNavigate(`/qc-department-details/${departmentId}`, { source: "workflow-action" });
    } catch (requestError) {
      setError(
        qcDepartmentService.getErrorMessage(
          requestError,
          "Failed to save QC department.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  if (!canAccessForm) {
    return (
      <ScmAccessScopeNotice
        title="QC department action not allowed"
        message={
          isEdit
            ? "This account does not have QC-department update permission, so the manage form is unavailable."
            : "This account does not have QC-department create permission, so the manage form is unavailable."
        }
      />
    );
  }

  if (loading) {
    return <div className="py-20 text-center text-slate-500">Loading QC department form...</div>;
  }

  return (
    <div>
      <ScmPageHeader
        title={isEdit ? "Update QC Department" : "New QC Department"}
        subtitle="Define the department identity, category ownership, and the full QC team roster in one save flow"
        backLink={isEdit ? `/qc-department-details/${id}` : "/qc-departments"}
      />

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      )}

      <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard
          label="Mode"
          value={isEdit ? "Edit" : "Create"}
          note={isEdit ? "Adjust structure, scope, and staffing." : "Create a new QC responsibility center."}
        />
        <SummaryCard
          label="Categories"
          value={form.categoryIds.length}
          note="Product categories currently selected for this department."
          tone="cyan"
        />
        <SummaryCard
          label="Roster"
          value={filteredAssignments.length}
          note="Team members that will be saved with this department."
          tone="emerald"
        />
        <SummaryCard
          label="State"
          value={form.isActive ? "Active" : "Inactive"}
          note="Operational status applied when the department is saved."
          tone={form.isActive ? "emerald" : "amber"}
        />
        <div
          className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          title="Live preview of the current icon and color selection."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Preview
          </p>
          <div className="mt-3 flex items-center gap-3">
            <span
              className="flex h-11 w-11 items-center justify-center rounded-2xl text-white"
              style={{ backgroundColor: form.color }}
            >
              <Icon icon={form.icon} className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {form.name || "Department name"}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedColorLabel} • {selectedIconLabel}
              </p>
            </div>
          </div>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="space-y-6">
        <ScmDetailSection
          title="Department Identity"
          subtitle="Core naming, visual identity, and operational state"
          className="mb-6"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <LabelField required>Code</LabelField>
              <input
                value={form.code}
                onChange={(event) => handleChange("code", event.target.value)}
                required
                maxLength={20}
                placeholder="e.g. FEED-QC"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              />
            </div>
            <div>
              <LabelField required>Name</LabelField>
              <input
                value={form.name}
                onChange={(event) => handleChange("name", event.target.value)}
                required
                maxLength={120}
                placeholder="e.g. Feed & Nutrition QC"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              />
            </div>
            <div>
              <LabelField>Name (Bangla)</LabelField>
              <input
                value={form.nameBn}
                onChange={(event) => handleChange("nameBn", event.target.value)}
                maxLength={120}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              />
            </div>
            <div>
              <LabelField>State</LabelField>
              <div className="flex h-[42px] items-center gap-3 rounded-xl border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-600 dark:bg-slate-900">
                <input
                  id="qc-department-active"
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) => handleChange("isActive", event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                />
                <label
                  htmlFor="qc-department-active"
                  className="text-sm text-slate-700 dark:text-slate-200"
                >
                  Keep department active after save
                </label>
              </div>
            </div>
            <div>
              <LabelField>Color</LabelField>
              <SearchableSelect
                value={form.color}
                onChange={(event) => handleChange("color", event.target.value)}
                options={COLOUR_OPTIONS}
                placeholder="Select color"
              />
            </div>
            <div>
              <LabelField>Icon</LabelField>
              <SearchableSelect
                value={form.icon}
                onChange={(event) => handleChange("icon", event.target.value)}
                options={ICON_OPTIONS}
                placeholder="Select icon"
              />
            </div>
          </div>

          <div className="mt-4">
            <LabelField>Description</LabelField>
            <textarea
              value={form.description}
              onChange={(event) => handleChange("description", event.target.value)}
              rows={4}
              placeholder="Describe the department scope, oversight, or responsibility boundary..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </div>
        </ScmDetailSection>

        <ScmDetailSection
          title="Category Coverage"
          subtitle="Assign the product categories this department owns"
          className="mb-6"
          onSync={syncCategoriesSection}
          syncing={categoriesSyncing}
          syncDisabled={saving}
          syncLabel="Refresh QC categories"
        >
          <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
            Category ownership defines which products route into this department for QC execution and reporting.
          </p>
          <SearchableSelect
            value={form.categoryIds}
            onChange={(event) => handleChange("categoryIds", event.target.value)}
            options={categoryOptions}
            placeholder="Select categories"
            isMultiple
          />
        </ScmDetailSection>

        <ScmDetailSection
          title="Team Assignment"
          subtitle="This roster is saved as the full assignment set for the department"
          className="mb-6"
          onSync={syncPersonnelSection}
          syncing={personnelSyncing}
          syncDisabled={saving}
          syncLabel="Refresh personnel options"
          actions={
            canAssign ? (
              <button
                type="button"
                onClick={addTeamRow}
                className="rounded-xl bg-cyan-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-cyan-700"
              >
                Add Person
              </button>
            ) : null
          }
        >
          {!canAssign && (
            <div className="mb-4 rounded-2xl border border-dashed border-slate-300 px-4 py-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              This account can save the department record, but it cannot change team assignments because `qc_department.assign_users` is missing.
            </div>
          )}

          {canAssign && !teamAssignments.length && (
            <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No team members have been staged yet. Use “Add Person” to define the full department roster.
            </div>
          )}

          <div className="space-y-4">
            {teamAssignments.map((assignment, index) => (
              <div
                key={`${assignment.userId || "new"}-${index}`}
                className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr),repeat(3,minmax(0,0.5fr)),auto] xl:items-end">
                  <div>
                    <LabelField>User</LabelField>
                    <SearchableSelect
                      value={assignment.userId}
                      onChange={(event) =>
                        updateTeamRow(index, "userId", event.target.value)
                      }
                      options={userOptions}
                      placeholder="Select user"
                      disabled={!canAssign}
                    />
                  </div>
                  <label className="flex h-[42px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={assignment.canInspect}
                      onChange={(event) =>
                        updateTeamRow(index, "canInspect", event.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                      disabled={!canAssign}
                    />
                    Inspect
                  </label>
                  <label className="flex h-[42px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={assignment.canApprove}
                      onChange={(event) =>
                        updateTeamRow(index, "canApprove", event.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                      disabled={!canAssign}
                    />
                    Approve
                  </label>
                  <label className="flex h-[42px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={assignment.canManage}
                      onChange={(event) =>
                        updateTeamRow(index, "canManage", event.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                      disabled={!canAssign}
                    />
                    Manage
                  </label>
                  <button
                    type="button"
                    onClick={() => removeTeamRow(index)}
                    disabled={!canAssign}
                    className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-red-500/10 dark:text-red-200 dark:hover:bg-red-500/20"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </ScmDetailSection>

        <div className="flex gap-3">
          <ScmActionButton
            icon="heroicons:check"
            label={saving ? isEdit ? "Updating..." : "Saving..." : isEdit ? "Update Department" : "Create Department"}
            variant="primary"
            onClick={handleSubmit}
            disabled={saving}
          />
          <ScmActionButton
            icon="heroicons:x-mark"
            label="Cancel"
            variant="secondary"
            onClick={() => prefetchNavigate(isEdit ? `/qc-department-details/${id}` : "/qc-departments", { source: "action-button" })}
            disabled={saving}
          />
        </div>
      </form>
    </div>
  );
}
