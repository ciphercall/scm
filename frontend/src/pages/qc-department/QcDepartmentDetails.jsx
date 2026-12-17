import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Icon } from "@iconify/react";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  ScmStatusBadge,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import {
  ScmDetailItem,
  ScmDetailSection,
  ScmItemsTable,
} from "@/components/scm/ScmDetailParts";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import qcDepartmentService from "@/services/QcDepartmentService";
import QcInspectionService from "@/services/QcInspectionService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

function DepartmentStateBadge({ active }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] ${active ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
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

export default function QcDepartmentDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const authorizationServiceRef = useRef(new AuthorizationService());
  const qcInspectionServiceRef = useRef(new QcInspectionService());
  const authorizationService = authorizationServiceRef.current;

  const canRead = authorizationService.canRender(
    [permissions.qcDepartment.read],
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

  const [department, setDepartment] = useState(null);
  const [inspections, setInspections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [departmentSyncing, setDepartmentSyncing] = useState(false);
  const [inspectionsSyncing, setInspectionsSyncing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadDepartment({ showLoading = true } = {}) {
    if (!canRead) {
      setDepartment(null);
      setLoading(false);
      return;
    }

    if (showLoading) {
      setLoading(true);
    } else {
      setDepartmentSyncing(true);
    }
    setError("");

    try {
      setDepartment(await qcDepartmentService.getOne(id));
    } catch (requestError) {
      setDepartment(null);
      setError(
        qcDepartmentService.getErrorMessage(
          requestError,
          "Failed to load QC department details.",
        ),
      );
    } finally {
      if (showLoading) {
        setLoading(false);
      } else {
        setDepartmentSyncing(false);
      }
    }
  }

  async function loadInspections({ showLoading = true } = {}) {
    if (!canRead) {
      setInspections([]);
      return;
    }

    if (!showLoading) {
      setInspectionsSyncing(true);
    }

    try {
      const response = await qcInspectionServiceRef.current.getAll({
        qcDepartmentId: id,
        limit: 20,
      });
      setInspections(response.items || []);
    } catch (requestError) {
      setError(
        qcDepartmentService.getErrorMessage(
          requestError,
          "Failed to load department inspections.",
        ),
      );
      setInspections([]);
    } finally {
      if (!showLoading) {
        setInspectionsSyncing(false);
      }
    }
  }

  async function loadPage() {
    if (!canRead) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [departmentPayload, inspectionPayload] = await Promise.all([
        qcDepartmentService.getOne(id),
        qcInspectionServiceRef.current.getAll({ qcDepartmentId: id, limit: 20 }),
      ]);

      setDepartment(departmentPayload);
      setInspections(inspectionPayload.items || []);
    } catch (requestError) {
      setDepartment(null);
      setInspections([]);
      setError(
        qcDepartmentService.getErrorMessage(
          requestError,
          "Failed to load QC department workspace.",
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPage().catch(() => undefined);
  }, [canRead, id]);

  async function handleStateToggle() {
    if (!department || !canUpdate) {
      return;
    }

    setActionLoading(true);
    setError("");

    try {
      const nextDepartment = department.isActive
        ? await qcDepartmentService.deactivate(department.id)
        : await qcDepartmentService.activate(department.id);
      setDepartment(nextDepartment);
    } catch (requestError) {
      setError(
        qcDepartmentService.getErrorMessage(
          requestError,
          "Failed to update department state.",
        ),
      );
    } finally {
      setActionLoading(false);
    }
  }

  const categories = department?.categories || [];
  const users = department?.users || [];
  const inspectors = users.filter((entry) => entry.canInspect).length;
  const approvers = users.filter((entry) => entry.canApprove).length;
  const managers = users.filter((entry) => entry.canManage).length;
  const openInspectionCount = inspections.filter((entry) =>
    ["pending", "in_progress"].includes(entry.status),
  ).length;
  const averagePassRate = inspections.length
    ? Math.round(
        inspections.reduce(
          (sum, entry) => sum + Number(entry.passRate || 0),
          0,
        ) / inspections.length,
      )
    : 0;

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="QC department access required"
        message="This account does not have QC-department read permission, so the detail view is hidden."
      />
    );
  }

  if (loading) {
    return <div className="py-20 text-center text-slate-500">Loading QC department...</div>;
  }

  if (!department) {
    return <div className="py-20 text-center text-slate-500">Department not found.</div>;
  }

  return (
    <div>
      <ScmPageHeader
        title={department.name}
        subtitle={`${department.code} • ${department.usersCount} personnel • ${department.parameterCount} parameters`}
        backLink="/qc-departments"
      >
        {canAssign && (
          <ScmActionButton
            icon="heroicons:user-group"
            label="Manage Team"
            variant="secondary"
            onClick={() => navigate(`/qc-department-manage/${department.id}`)}
          />
        )}
        {canUpdate && (
          <ScmActionButton
            icon={department.isActive ? "heroicons:no-symbol" : "heroicons:check-badge"}
            label={actionLoading ? "Working..." : department.isActive ? "Deactivate" : "Activate"}
            variant="secondary"
            onClick={handleStateToggle}
            disabled={actionLoading}
          />
        )}
        {canUpdate && (
          <ScmActionButton
            icon="heroicons:pencil-square"
            label="Edit Department"
            variant="primary"
            onClick={() => navigate(`/qc-department-manage/${department.id}`)}
          />
        )}
      </ScmPageHeader>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      )}

      <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard
          label="Department state"
          value={department.isActive ? "Active" : "Inactive"}
          note="Operational state for assignments and department visibility."
          tone={department.isActive ? "emerald" : "slate"}
        />
        <SummaryCard
          label="Category coverage"
          value={categories.length}
          note="Product categories currently routed through this team."
          tone="cyan"
        />
        <SummaryCard
          label="Personnel"
          value={users.length}
          note={`${inspectors} inspectors • ${approvers} approvers • ${managers} managers`}
        />
        <SummaryCard
          label="Open workflow"
          value={openInspectionCount}
          note="Pending or in-progress inspections in the latest department slice."
          tone="amber"
        />
        <SummaryCard
          label="Average pass rate"
          value={`${averagePassRate}%`}
          note="Average normalized pass rate across the recent inspections table."
          tone="emerald"
        />
      </section>

      <ScmDetailSection
        title="Department Snapshot"
        subtitle="Department identity, scope, and governance state"
        className="mb-6"
        onSync={() => loadDepartment({ showLoading: false })}
        syncing={departmentSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh department snapshot"
      >
        <div className="mb-4 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60 md:grid-cols-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
              Department posture
            </p>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              {department.isActive
                ? "Live department for category-scoped QC execution"
                : "Inactive department preserved for audit and reactivation"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
              Staffing note
            </p>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              {users.length > 0
                ? `${users.length} team members currently assigned`
                : "No personnel assigned yet"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
              Category scope
            </p>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              {categories.length > 0
                ? `${categories.length} categories under department ownership`
                : "No categories linked yet"}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
          <ScmDetailItem label="Department" value={department.name} />
          <ScmDetailItem label="Code" value={department.code} />
          <ScmDetailItem label="Status" value={<DepartmentStateBadge active={department.isActive} />} />
          <ScmDetailItem label="Creator" value={department.creatorName || "—"} />
          <ScmDetailItem label="QC Plans" value={department.planCount} />
        </div>

        {department.description && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
            {department.description}
          </div>
        )}
      </ScmDetailSection>

      <ScmDetailSection
        title="Category Coverage"
        subtitle="Product categories currently routed to this department"
        className="mb-6"
        onSync={() => loadDepartment({ showLoading: false })}
        syncing={departmentSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh category coverage"
      >
        {!categories.length ? (
          <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No categories are assigned to this department yet.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {categories.map((category) => (
              <span
                key={category.id}
                className="rounded-full bg-cyan-50 px-3 py-1.5 text-xs font-medium text-cyan-700 ring-1 ring-cyan-200 dark:bg-cyan-500/10 dark:text-cyan-200 dark:ring-cyan-500/20"
              >
                {category.name}
              </span>
            ))}
          </div>
        )}
      </ScmDetailSection>

      <ScmDetailSection
        title="Recent Inspection Flow"
        subtitle="Latest normalized QC inspections scoped to this department"
        className="mb-6"
        onSync={() => loadInspections({ showLoading: false })}
        syncing={inspectionsSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh department inspections"
      >
        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label="Recent inspections"
            value={inspections.length}
            note="Latest scoped slice from the QC inspection endpoint."
          />
          <SummaryCard
            label="Open states"
            value={openInspectionCount}
            note="Pending or in-progress inspection records."
            tone="amber"
          />
          <SummaryCard
            label="Completed"
            value={inspections.filter((entry) => entry.status === "completed").length}
            note="Inspection records already closed in this slice."
            tone="emerald"
          />
          <SummaryCard
            label="Average pass rate"
            value={`${averagePassRate}%`}
            note="Computed from the normalized inspection service output."
            tone="cyan"
          />
        </div>

        {!inspections.length ? (
          <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No inspections are currently linked to this department.
          </div>
        ) : (
          <ScmItemsTable
            columns={[
              {
                header: "Code",
                render: (row) => (
                  <button
                    type="button"
                    onClick={() => prefetchNavigate(`/qc-inspection-details/${row.id}`, { source: "action-button" })}
                    className="font-medium text-cyan-700 hover:underline dark:text-cyan-300"
                  >
                    {row.code}
                  </button>
                ),
              },
              { header: "Product", accessor: "productName" },
              { header: "GRN", accessor: "grnRef" },
              {
                header: "Status",
                render: (row) => <ScmStatusBadge status={row.status} />,
              },
              {
                header: "Result",
                render: (row) => (
                  <ScmStatusBadge
                    status={row.status === "completed" ? row.result : row.status}
                  />
                ),
              },
              { header: "Pass Rate", render: (row) => `${row.passRate || 0}%` },
              { header: "Date", accessor: "date" },
            ]}
            data={inspections}
          />
        )}
      </ScmDetailSection>

      <ScmDetailSection
        title="Assigned Personnel"
        subtitle="Current department membership and operating roles"
        className="mb-6"
        onSync={() => loadDepartment({ showLoading: false })}
        syncing={departmentSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh assigned personnel"
      >
        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label="Team size"
            value={users.length}
            note="Personnel currently assigned to this department."
          />
          <SummaryCard
            label="Inspectors"
            value={inspectors}
            note="Users allowed to execute inspections."
            tone="cyan"
          />
          <SummaryCard
            label="Approvers"
            value={approvers}
            note="Users allowed to approve QC outcomes."
            tone="emerald"
          />
          <SummaryCard
            label="Managers"
            value={managers}
            note="Users with management authority in the department."
            tone="amber"
          />
        </div>

        {!users.length ? (
          <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No personnel are assigned to this department yet.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {users.map((entry) => (
              <div
                key={entry.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-cyan-600 text-sm font-semibold text-white">
                    {(entry.name || "?").charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {entry.name}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {entry.canInspect && (
                        <span className="rounded-full bg-cyan-50 px-2 py-1 text-[11px] font-medium text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-200">
                          Inspector
                        </span>
                      )}
                      {entry.canApprove && (
                        <span className="rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-200">
                          Approver
                        </span>
                      )}
                      {entry.canManage && (
                        <span className="rounded-full bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-200">
                          Manager
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScmDetailSection>
    </div>
  );
}
