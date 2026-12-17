import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { Icon } from "@iconify/react";
import {
  ScmAccessScopeNotice,
  ScmAttributionCell,
  ScmFilterBar,
  ScmPageHeader,
  ScmPageSkeleton,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import ScmSectionSyncButton from "@/components/scm/ScmSectionSyncButton";
import { SearchableSelect } from "@/components/ui/FromField";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import qcDepartmentService from "@/services/QcDepartmentService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

const colourMap = {
  "#3b82f6": {
    badge:
      "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-200",
    border: "border-blue-200 dark:border-blue-500/20",
  },
  "#10b981": {
    badge:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200",
    border: "border-emerald-200 dark:border-emerald-500/20",
  },
  "#f59e0b": {
    badge:
      "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-200",
    border: "border-amber-200 dark:border-amber-500/20",
  },
  "#8b5cf6": {
    badge:
      "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-200",
    border: "border-violet-200 dark:border-violet-500/20",
  },
  "#ef4444": {
    badge:
      "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-200",
    border: "border-red-200 dark:border-red-500/20",
  },
  "#06b6d4": {
    badge:
      "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-200",
    border: "border-cyan-200 dark:border-cyan-500/20",
  },
};

function getDepartmentTone(colour) {
  return (
    colourMap[colour] || {
      badge:
        "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
      border: "border-slate-200 dark:border-slate-800",
    }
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

function DepartmentCard({ department, canUpdate, onOpen, onEdit }) {
  const tone = getDepartmentTone(department.color);

  return (
    <article
      className={`flex h-full flex-col rounded-3xl border bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg dark:bg-slate-950/70 ${tone.border}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-11 w-11 items-center justify-center rounded-2xl ${tone.badge}`}
          >
            <Icon
              icon={department.icon || "heroicons-outline:beaker"}
              className="h-5 w-5"
            />
          </span>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {department.name}
            </h3>
            <p className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400">
              {department.code}
            </p>
          </div>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] ${department.isActive ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}
        >
          {department.isActive ? "Active" : "Inactive"}
        </span>
      </div>

      <p className="mt-4 line-clamp-2 min-h-[2.5rem] text-sm text-slate-600 dark:text-slate-300">
        {department.description ||
          "Department-level responsibility center for category-scoped QC operations and staffing."}
      </p>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {department.categories.slice(0, 4).map((category) => (
          <span
            key={category.id}
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${tone.badge}`}
          >
            {category.name}
          </span>
        ))}
        {department.categories.length > 4 && (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            +{department.categories.length - 4} more
          </span>
        )}
      </div>

      <div className="mt-5 grid grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/60">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            Inspections
          </p>
          <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
            {department.inspectionCount}
          </p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            Parameters
          </p>
          <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
            {department.parameterCount}
          </p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            Personnel
          </p>
          <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
            {department.usersCount}
          </p>
        </div>
      </div>

      <div className="mt-5 flex items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <ScmAttributionCell
            createdBy={department.creator || department.createdBy || department.creatorName}
            updatedBy={department.updater || department.updatedBy}
            submittedBy={department.submitter || department.submittedBy}
            approvedBy={department.approver || department.approvedBy}
          />
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onOpen}
            className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Open
          </button>
          {canUpdate && (
            <button
              type="button"
              onClick={onEdit}
              className="rounded-xl bg-cyan-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-cyan-700"
            >
              Edit
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function QcDepartmentHub() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const authorizationServiceRef = useRef(new AuthorizationService());
  const authorizationService = authorizationServiceRef.current;
  const canRead = authorizationService.canRender(
    [permissions.qcDepartment.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.qcDepartment.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.qcDepartment.update],
    user?.permissions || [],
  );

  const [summary, setSummary] = useState({ totals: {}, departments: [] });
  const [directory, setDirectory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [error, setError] = useState("");

  const statusOptions = useMemo(
    () => [
      { value: "all", label: "All departments" },
      { value: "active", label: "Active only" },
      { value: "inactive", label: "Inactive only" },
    ],
    [],
  );

  async function loadHub({ showLoading = true } = {}) {
    if (!canRead) {
      setSummary({ totals: {}, departments: [] });
      setDirectory([]);
      setLoading(false);
      return;
    }

    if (showLoading) {
      setLoading(true);
    } else {
      setSyncing(true);
    }
    setError("");

    try {
      const summaryPayload = await qcDepartmentService.getSummary();

      setSummary(summaryPayload);
      setDirectory(summaryPayload.departments || []);
    } catch (requestError) {
      setError(
        qcDepartmentService.getErrorMessage(
          requestError,
          "Failed to load QC department workspace.",
        ),
      );

      if (showLoading) {
        setSummary({ totals: {}, departments: [] });
        setDirectory([]);
      }
    } finally {
      if (showLoading) {
        setLoading(false);
      } else {
        setSyncing(false);
      }
    }
  }

  useEffect(() => {
    loadHub().catch(() => undefined);
  }, [canRead]);

  const filteredDepartments = useMemo(() => {
    let list = [...directory];

    if (statusFilter === "active") {
      list = list.filter((department) => department.isActive);
    }

    if (statusFilter === "inactive") {
      list = list.filter((department) => !department.isActive);
    }

    if (search.trim()) {
      const query = search.toLowerCase();
      list = list.filter(
        (department) =>
          department.name.toLowerCase().includes(query) ||
          department.code.toLowerCase().includes(query) ||
          department.categories.some((category) =>
            category.name.toLowerCase().includes(query),
          ),
      );
    }

    return list;
  }, [directory, search, statusFilter]);

  const activeDepartments = directory.filter((department) => department.isActive)
    .length;
  const inactiveDepartments = Math.max(directory.length - activeDepartments, 0);
  const visibleInspectionLoad = filteredDepartments.reduce(
    (sum, department) => sum + Number(department.inspectionCount || 0),
    0,
  );
  const visiblePersonnelLoad = filteredDepartments.reduce(
    (sum, department) => sum + Number(department.usersCount || 0),
    0,
  );
  const activeFilterCount = [search, statusFilter !== "all" ? statusFilter : ""]
    .filter(Boolean)
    .length;
  const hasCachedHubData = directory.length > 0 || Object.keys(summary.totals || {}).length > 0;
  const showHubSkeleton = loading && !hasCachedHubData;

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="QC department access required"
        message="This account does not have QC-department read permission, so the department workspace is hidden."
      />
    );
  }

  return (
    <div className="min-w-0 w-full">
      <ScmPageHeader
        title="QC Departments"
        subtitle="Track department ownership, category coverage, staffing, and active QC workload"
      >
        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="New Department"
            variant="primary"
            onClick={() => navigate("/qc-department-manage")}
          />
        )}
      </ScmPageHeader>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      )}

      {showHubSkeleton ? (
        <ScmPageSkeleton variant="hub" cardCount={6} />
      ) : (
      <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <SummaryCard
          label="Departments"
          value={directory.length}
          note="Total department records in the directory, including inactive teams."
        />
        <SummaryCard
          label="Active"
          value={activeDepartments}
          note="Departments currently active in the QC network."
          tone="emerald"
        />
        <SummaryCard
          label="Inactive"
          value={inactiveDepartments}
          note="Inactive departments still available for review or reactivation."
        />
        <SummaryCard
          label="Inspection load"
          value={summary.totals.totalInspections || 0}
          note="Inspection count across the active department network."
          tone="cyan"
        />
        <SummaryCard
          label="Active pass rate"
          value={`${summary.totals.passRate || 0}%`}
          note="Passed vs completed inspections from the summary endpoint."
          tone="amber"
        />
        <SummaryCard
          label="Visible personnel"
          value={visiblePersonnelLoad}
          note={`${activeFilterCount} active filters across the current directory view.`}
          tone="cyan"
        />
      </section>
      )}

      <ScmFilterBar
        title="Department Filters"
        description="Search the full QC department directory locally while keeping active or inactive focus applied to the same working set."
        onReset={() => {
          setSearch("");
          setStatusFilter("all");
        }}
      >
        <div className="min-w-0">
          <label htmlFor="qcDeptSearch" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">Search</label>
          <input
            id="qcDeptSearch"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search departments, codes, or categories..."
            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="qcDeptStatus" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">Status</label>
          <SearchableSelect
            inputId="qcDeptStatus"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value || "all")}
            options={statusOptions}
            placeholder="All departments"
          />
        </div>
      </ScmFilterBar>

      <section className="mt-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
              Department Directory
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {filteredDepartments.length} visible departments covering {visibleInspectionLoad} inspections in this working view.
            </p>
          </div>
          <ScmSectionSyncButton
            onClick={() => loadHub({ showLoading: false })}
            syncing={syncing}
            label="Refresh QC department workspace"
          />
        </div>

        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="h-64 animate-pulse rounded-3xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900"
              />
            ))}
          </div>
        ) : filteredDepartments.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 px-6 py-16 text-center dark:border-slate-700">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
              <Icon
                icon="heroicons-outline:building-office"
                className="h-7 w-7 text-slate-400 dark:text-slate-500"
              />
            </div>
            <p className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
              No departments match the current view.
            </p>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Clear the filters or create a new department to expand the QC directory.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {filteredDepartments.map((department) => (
              <DepartmentCard
                key={department.id}
                department={department}
                canUpdate={canUpdate}
                onOpen={() => prefetchNavigate(`/qc-department-details/${department.id}`, { source: "action-button" })}
                onEdit={() => navigate(`/qc-department-manage/${department.id}`)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
