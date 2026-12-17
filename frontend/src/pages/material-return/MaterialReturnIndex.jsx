import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  SCM_DEFAULT_PAGE_SIZE,
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmDateRangeFields,
  ScmFilterBar,
  ScmPageHeader,
  ScmProductHierarchyFields,
  ScmSectorBadge,
  ScmStatusBadge,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { LabelField, SearchableSelect } from "@/components/ui/FromField";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import MaterialReturnService from "@/services/MaterialReturnService";
import SectorService from "@/services/SectorService";
import ProjectService from "@/services/ProjectService";
import DepartmentService from "@/services/DepartmentService";
import FlockService from "@/services/FlockService";
import EmployeeService from "@/services/EmployeeService";
import TransportService from "@/services/TransportService";
import {
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
  sectorLabel,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import { Icon } from "@iconify/react";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import Tooltip from "@/components/ui/Tooltip";
import { formatUomLabel } from "@/utils/uomUtils";
import { createPortal } from "react-dom";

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
      className={`group relative rounded-3xl border px-4 py-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
        toneClasses[tone] || toneClasses.slate
      }`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>

      <p className="mt-2 truncate text-2xl font-semibold text-slate-900 dark:text-white">
        {value}
      </p>

      {/* Tooltip */}
      <div className="pointer-events-none absolute bottom-[calc(100%+12px)] left-4 right-4 z-[9999] opacity-0 transition-all duration-200 group-hover:pointer-events-auto group-hover:opacity-100">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-600 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          {note}
        </div>
      </div>
    </div>
  );
}

function FilterField({ label, children }) {
  return (
    <div>
      <LabelField className="pb-1.5">{label}</LabelField>
      {children}
    </div>
  );
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

function formatLabel(value) {
  return String(value || "draft")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function QuantityProgress({ record }) {
  const returnedQty = Number(record.totalReturnedQty || 0);
  const acceptedQty = Number(record.totalAcceptedQty || 0);
  const rejectedQty = Number(record.totalRejectedQty || 0);
  const inspectionProgress = Number(record.inspectionProgressPercent || 0);
  const acceptanceProgress = Number(record.acceptanceProgressPercent || 0);

  return (
    <div className="min-w-[220px] py-2">
      <div className="grid grid-cols-3 gap-2 text-[11px]">
        <div>
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {formatQty(returnedQty)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Returned</p>
        </div>
        <div>
          <p className="font-semibold text-emerald-700 dark:text-emerald-300">
            {formatQty(acceptedQty)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Accepted</p>
        </div>
        <div>
          <p className="font-semibold text-rose-700 dark:text-rose-300">
            {formatQty(rejectedQty)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Rejected</p>
        </div>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Inspection</span>
            <span>{inspectionProgress}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className="h-2 rounded-full bg-cyan-500 transition-all"
              style={{
                width: `${Math.max(0, Math.min(inspectionProgress, 100))}%`,
              }}
            />
          </div>
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Acceptance</span>
            <span>{acceptanceProgress}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className="h-2 rounded-full bg-emerald-500 transition-all"
              style={{
                width: `${Math.max(0, Math.min(acceptanceProgress, 100))}%`,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}



// function AcceptQuarantineModal({ prompt, sectorOptions, onCancel, onConfirm }) {
//   const [origin, setOrigin] = useState(String(prompt.record.sectorId || ""));
//   const [recheck, setRecheck] = useState("");

//   const damagedLines = (prompt.record.items || []).filter(
//   (i) => Number(i.acceptedQty) > 0 && i.condition === "damaged",
// );

//   return (
//     <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 p-4">
//       <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
//         <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
//           Damaged items — create Quarantine draft
//         </h3>
//         <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
//           {damagedLines.length} line(s) are not in good condition. Accepting will restock them and
//           create a draft Quarantine entry.
//         </p>

//         <ul className="mt-3 max-h-28 overflow-y-auto text-xs text-slate-600 dark:text-slate-300">
//           {damagedLines.map((line) => (
//             <li key={line.id}>
//               {line.productName || line.product?.productName} — {line.acceptedQty} ({line.condition})
//             </li>
//           ))}
//         </ul>

//         <div className="mt-4 grid gap-3 sm:grid-cols-2">
//           <div>
//             <LabelField className="pb-1.5">Origin sector</LabelField>
//             <SearchableSelect
//               options={sectorOptions}
//               value={origin}
//               onChange={(e) => setOrigin(e.target.value)}
//               placeholder="Where the stock sits"
//             />
//           </div>
//           <div>
//             <LabelField className="pb-1.5">
//               Recheck sector <span className="text-rose-500">*</span>
//             </LabelField>
//             <SearchableSelect
//               options={sectorOptions}
//               value={recheck}
//               onChange={(e) => setRecheck(e.target.value)}
//               placeholder="Where it will be rechecked"
//             />
//           </div>
//         </div>

//         <div className="mt-5 flex justify-end gap-2">
//           <button
//             type="button"
//             onClick={onCancel}
//             className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
//           >
//             Cancel
//           </button>
//           <button
//             type="button"
//             disabled={!recheck}
//             onClick={() =>
//               onConfirm({
//                 originSectorId: Number(origin || prompt.record.sectorId),
//                 quarantineSectorId: Number(recheck),
//               })
//             }
//             className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
//           >
//             Accept &amp; create draft
//           </button>
//         </div>
//       </div>
//     </div>
//   );
// }

function AcceptQuarantineModal({
  prompt,
  sectorOptions,
  onCancel,
  onConfirm,
}) {
  const [origin, setOrigin] = useState(String(prompt.record.sectorId || ""));
  const [recheck, setRecheck] = useState("");

  const damagedLines = (prompt.record.items || []).filter(
    (i) =>
      Number(i.acceptedQty) > 0 &&
      i.condition === "damaged"
  );

  return createPortal(
    <div className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/50 p-4">
      <div className="relative z-[1000000] w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Damaged items — create Quarantine draft
        </h3>

        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {damagedLines.length} line(s) are not in good condition. Accepting
          will restock them and create a draft Quarantine entry.
        </p>

        <ul className="mt-3 max-h-28 overflow-y-auto text-xs text-slate-600 dark:text-slate-300">
          {damagedLines.map((line) => (
            <li key={line.id}>
              {line.productName || line.product?.productName} —{" "}
              {line.acceptedQty} ({line.condition})
            </li>
          ))}
        </ul>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="relative z-[1000001]">
            <LabelField className="pb-1.5">
              Origin sector
            </LabelField>

            <SearchableSelect
              options={sectorOptions}
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="Where the stock sits"
               menuPortalZIndex={1000002}
            />
          </div>

          <div className="relative z-[1000001]">
            <LabelField className="pb-1.5">
              Recheck sector{" "}
              <span className="text-rose-500">*</span>
            </LabelField>

            <SearchableSelect
              options={sectorOptions}
              value={recheck}
              onChange={(e) => setRecheck(e.target.value)}
              placeholder="Where it will be rechecked"
               menuPortalZIndex={1000002}
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={!recheck}
            onClick={() =>
              onConfirm({
                originSectorId: Number(
                  origin || prompt.record.sectorId
                ),
                quarantineSectorId: Number(recheck),
              })
            }
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Accept &amp; create draft
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function MaterialReturnIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [workflowLoadingId, setWorkflowLoadingId] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sectorId, setSectorId] = useState("");
  const [sectorOptions, setSectorOptions] = useState([]);
  
  const hierarchy = useProductHierarchyFilters();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);

const [issueTypeFilter, setIssueTypeFilter] = useState("");
const [departmentFilter, setDepartmentFilter] = useState("");
const [projectFilter, setProjectFilter] = useState("");
const [flockFilter, setFlockFilter] = useState("");
const [vehicleFilter, setVehicleFilter] = useState("");
const [employeeFilter, setEmployeeFilter] = useState("");

const [departmentOptions, setDepartmentOptions] = useState([]);
const [projectOptions, setProjectOptions] = useState([]);
const [allFlockRecords, setAllFlockRecords] = useState([]);
const [vehicleOptions, setVehicleOptions] = useState([]);
const [employeeOptions, setEmployeeOptions] = useState([]);

const holderServices = useMemo(
  () => ({
    department: new DepartmentService(),
    project: new ProjectService(),
    flock: new FlockService(),
    employee: new EmployeeService(),
    transport: new TransportService(),
  }),
  [],
);

const issueTypeOptions = useMemo(
  () => [
    { value: "", label: "All issue types" },
    { value: "department", label: "Department" },
    { value: "project", label: "Project" },
    { value: "vehicle", label: "Vehicle" },
    { value: "flock", label: "Flock" },
    { value: "employee", label: "Employee" },
  ],
  [],
);

// One place for the holder params so list, print and deps stay in sync.
const holderParams = {
  issueType: issueTypeFilter || undefined,
  departmentId: departmentFilter || undefined,
  projectId: projectFilter || undefined,
  flockId: flockFilter || undefined,
  vehicleId: vehicleFilter || undefined,
  employeeId: employeeFilter || undefined,
};

  const serviceRef = useRef(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.materialReturn.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.materialReturn.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.materialReturn.update],
    user?.permissions || [],
  );
  const canApprove = authorizationService.canRender(
    [permissions.materialReturn.approve],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.materialReturn.print],
    user?.permissions || [],
  );

  if (!serviceRef.current) {
    serviceRef.current = new MaterialReturnService();
  }

  const sectorServiceRef = useRef(null);
  if (!sectorServiceRef.current) {
    sectorServiceRef.current = new SectorService();
  }

  const [acceptPrompt, setAcceptPrompt] = useState(null);

  const [allSectorOptions, setAllSectorOptions] = useState([]);

  useEffect(() => {
    let active = true;
    sectorServiceRef.current
      .getSelector()
      .then((result) => {
        if (!active) return;
        const list = sectorServiceRef.current.normalizeList(result);
        setAllSectorOptions(
          list.map((s) => ({
            value: String(s.id),
            label: sectorLabel(s, String(s.id)),
          })),
        );
      })
      .catch(() => active && setAllSectorOptions([]));
    return () => {
      active = false;
    };
  }, []);

// ActionUpdateForm calls service.accept(id, payload). This wrapper keeps every other
// method as-is, but for returns with damaged accepted lines it first asks for the sectors.
const actionService = useMemo(() => {
  const base = serviceRef.current;
  const wrapped = Object.create(base);

  wrapped.accept = async (id, payload = {}) => {
    const record = await base.getOne(id);
    const hasDamaged = (record.items || []).some(
  (i) => Number(i.acceptedQty) > 0 && i.condition === "damaged",
);

    if (!hasDamaged) {
      return base.accept(id, payload);
    }

    const sectors = await new Promise((resolve, reject) => {
      setAcceptPrompt({
        record,
        resolve: (value) => {
          setAcceptPrompt(null);
          resolve(value);
        },
        reject: () => {
          setAcceptPrompt(null);
          reject(new Error("Accept cancelled."));
        },
      });
    });

    return base.accept(id, { ...payload, ...sectors });
  };

  return wrapped;
}, []);

  const printView = useScmSummaryPrint("material_return_summary_report", {
    canPrint,
    buildListParams: () => ({
      status: statusFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      search: search || undefined,
      sectorId: sectorId || undefined,
      ...holderParams,
      ...hierarchy.queryParams,
    }),
    fetchListPage: (params) => serviceRef.current.getAll(params),
  });

  useEffect(() => {
    let active = true;

    sectorServiceRef.current
      .getSectorFilterList()
      .then((result) => {
        if (!active) {
          return;
        }

        const list = Array.isArray(result)
          ? result
          : Array.isArray(result?.data)
            ? result.data
            : [];

        setSectorOptions(
          filterSectorOptionsByAccess(
            list.map((item) => ({
              value: String(item.id),
              label: sectorLabel(item),
            })),
            user,
          ),
        );
      })
      .catch((err) => {
        console.error("Failed to load sector options:", err);
        if (active) {
          setSectorOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, [user]);

  const sectorPlaceholder = allSectorsPlaceholderLabel(user);

  useEffect(() => {
  let active = true;
  const safe = (p) => p.catch(() => []);

  Promise.all([
    safe(holderServices.department.getSelector({ limit: 500 })),
    safe(holderServices.project.getSelector({ limit: 500 })),
    safe(holderServices.flock.getFlockOptions()),
    safe(holderServices.transport.getVehicleActiveList()),
  ]).then(([deps, projs, flocks, vehicles]) => {
    if (!active) return;
    const depList = holderServices.department.normalizeList(deps) || [];
    setDepartmentOptions(
      depList.map((d) => ({ value: String(d.id), label: d.name || d.nameEn })),
    );
    const projList = Array.isArray(projs?.data) ? projs.data : projs?.data?.data || projs || [];
    setProjectOptions(
      projList.map((p) => ({
        value: String(p.id),
        label: p.projectCode
          ? `${p.projectName || p.name} • ${p.projectCode}`
          : p.projectName || p.name || `Project ${p.id}`,
      })),
    );
    setAllFlockRecords(flocks || []);
    setVehicleOptions(vehicles || []);
  });

  return () => {
    active = false;
  };
}, [holderServices]);

// Flock dropdown follows the selected sector.
const flockOptions = useMemo(
  () =>
    sectorId
      ? allFlockRecords.filter(
          (f) => f.sectorId == null || String(f.sectorId) === String(sectorId),
        )
      : allFlockRecords,
  [allFlockRecords, sectorId],
);

// Employees: HRM list scoped by sector name, values translated to the LOCAL
// employees.id, because that is what material issues / returns store.
const currentSectorName = useMemo(
  () => sectorOptions.find((o) => String(o.value) === String(sectorId))?.label || "",
  [sectorOptions, sectorId],
);

useEffect(() => {
  if (issueTypeFilter !== "employee") return undefined;
  let active = true;

  Promise.all([
    holderServices.employee.getBySector(currentSectorName || null),
    holderServices.employee.getSalesEmpList().catch(() => []),
  ])
    .then(([groups, localEmployees]) => {
      if (!active) return;
      const localByHrm = new Map(
        (localEmployees || [])
          .filter((l) => l.hrmEmployeeId != null)
          .map((l) => [String(l.hrmEmployeeId), String(l.employeeId)]),
      );
      const options = (groups || [])
        .flatMap((g) => g.employees || [])
        .map((e) => {
          const localId = localByHrm.get(String(e.employeeId));
          if (!localId) return null;
          const code = e.emp_id || e.empNo || e.employeeId;
          return {
            value: localId,
            label: `${e.employeeName || e.label || "Unknown Employee"} - ${code}`,
          };
        })
        .filter(Boolean);
      setEmployeeOptions(options);
    })
    .catch(() => active && setEmployeeOptions([]));

  return () => {
    active = false;
  };
}, [issueTypeFilter, currentSectorName, holderServices]);

  const statusOptions = useMemo(
    () => [
      { value: "", label: "All workflow states" },
      { value: "draft", label: "Draft" },
      { value: "pending_inspection", label: "Pending Inspection" },
      { value: "inspected", label: "Inspected" },
      { value: "accepted", label: "Accepted" },
      { value: "partially_accepted", label: "Partially Accepted" },
      { value: "completed", label: "Completed" },
      { value: "rejected", label: "Rejected" },
      { value: "cancelled", label: "Cancelled" },
    ],
    [],
  );

  const InfoTooltip = ({ content }) => (
    <Tooltip
      content={content}
      theme="dark"
      animation="shift-away"
      placement="top"
    >
      <span className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-3.5 w-3.5"
        >
          <path
            fillRule="evenodd"
            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM8.94 6.94a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm-.25 2.56a.75.75 0 10-1.5 0v3a.75.75 0 001.5 0v-3z"
            clipRule="evenodd"
          />
        </svg>
      </span>
    </Tooltip>
  );

  async function loadRecords({ showLoading = true } = {}) {
    if (!canRead) {
      setRecords([]);
      setTotalRows(0);
      setLoading(false);
      return;
    }

    if (showLoading) {
      setLoading(true);
    } else {
      setTableSyncing(true);
    }

    setError("");

    try {
      const response = await serviceRef.current.getAll({
        limit: perPage,
        page,
        status: statusFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        search: search || undefined,
        sectorId: sectorId || undefined,
         ...holderParams, 
        ...hierarchy.queryParams,
      });

      setRecords(response.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    } catch (requestError) {
      setError(
        serviceRef.current.getErrorMessage(
          requestError,
          "Failed to load material returns.",
        ),
      );

      if (showLoading) {
        setRecords([]);
        setTotalRows(0);
      }
    } finally {
      if (showLoading) {
        setLoading(false);
      } else {
        setTableSyncing(false);
      }
    }
  }

  useEffect(() => {
    loadRecords().catch(() => undefined);
  }, [
    canRead,
    endDate,
    page,
    perPage,
    search,
    startDate,
    statusFilter,
        sectorId,
    issueTypeFilter,
    departmentFilter,
    projectFilter,
    flockFilter,
    vehicleFilter,
    employeeFilter,
    hierarchy.appliedKey,
  ]);

  const filteredRecords = useMemo(() => {
    return records;
  }, [records]);

  const visibleCount = filteredRecords.length;
  const draftCount = filteredRecords.filter(
    (record) => record.status === "draft",
  ).length;
  const inspectionCount = filteredRecords.filter((record) =>
    ["pending_inspection", "inspected"].includes(record.status),
  ).length;
  const acceptedCount = filteredRecords.filter((record) =>
    ["accepted", "partially_accepted"].includes(record.status),
  ).length;
  const returnedQty = filteredRecords.reduce(
    (sum, record) => sum + Number(record.totalReturnedQty || 0),
    0,
  );
  const acceptedQty = filteredRecords.reduce(
    (sum, record) => sum + Number(record.totalAcceptedQty || 0),
    0,
  );

  // async function runWorkflowAction(action, successMessage) {
  //   try {
  //     await action();
  //     toast.success(successMessage);
  //     await loadRecords({ showLoading: false });
  //   } catch (requestError) {
  //     toast.error(
  //       serviceRef.current.getErrorMessage(
  //         requestError,
  //         "Material return workflow update failed.",
  //       ),
  //     );
  //   }
  // }

  // async function handleWorkflowClick(record, actionName) {
  //   setWorkflowLoadingId(record.id);

  //   try {
  //     if (actionName === "submit") {
  //       await runWorkflowAction(
  //         () => serviceRef.current.submit(record.id),
  //         "Return submitted for inspection.",
  //       );
  //     }

  //     if (actionName === "accept") {
  //       if (!window.confirm(`Accept and restock ${record.code || `return ${record.id}`}?`)) {
  //         return;
  //       }

  //       await runWorkflowAction(
  //         () => serviceRef.current.accept(record.id),
  //         "Return accepted and restocked.",
  //       );
  //     }

  //     if (actionName === "complete") {
  //       await runWorkflowAction(
  //         () => serviceRef.current.complete(record.id),
  //         "Return completed.",
  //       );
  //     }

  //     if (actionName === "cancel") {
  //       if (!window.confirm(`Cancel ${record.code || `return ${record.id}`}?`)) {
  //         return;
  //       }

  //       await runWorkflowAction(
  //         () => serviceRef.current.cancel(record.id),
  //         "Return cancelled.",
  //       );
  //     }
  //   } finally {
  //     setWorkflowLoadingId(null);
  //   }
  // }

  // staus update handler

  const ACTION_MAP = {
    submit: "submit",
    inspect: "inspect",
    accept: "accept",
    reject: "reject",
    complete: "complete",
    cancel: "cancel",
  };

  const ACTION_TO_STATUS = {
    submit: "pending_inspection",
    inspect: "inspected",
    accept: "accepted",
    reject: "rejected",
    complete: "completed",
    cancel: "cancelled",
  };
  const STATUS_OPTIONS = [
    { value: "draft", label: "Draft" },
    { value: "pending_inspection", label: "Pending Inspection" },
    { value: "inspected", label: "Inspected" },
    { value: "accepted", label: "Accepted" },
    { value: "partially_accepted", label: "Partially Accepted" },
    { value: "completed", label: "Completed" },
    { value: "cancelled", label: "Cancelled" },
  ];

  const TRANSITION_RULES = {
    draft: ["submit", "cancel"],
    pending_inspection: ["inspect", "reject", "cancel"],
    inspected: ["accept", "reject", "cancel"],
    accepted: ["complete"],
    partially_accepted: ["complete"],
    rejected: [],
    completed: [],
    cancelled: [],
  };

  const steps = [
    { key: "draft", label: "Draft" },
    { key: "pending_inspection", label: "Inspection" },
    { key: "inspected", label: "Inspected" },
    { key: "accepted", label: "Accepted" },
    { key: "partially_accepted", label: "Partially Accepted" },
    { key: "completed", label: "Completed" },
    { key: "cancelled", label: "Cancelled" },
  ];

  const [selectedForStatus, setSelectedForStatus] = useState(null);

  const handleReload = useCallback(async () => {
    await loadRecords({ showLoading: false });

    setExpandedData({});
    setLoadingExpand({});

    if (selectedForStatus?.data?.id) {
      try {
        const updated = await serviceRef.current.getOne(
          selectedForStatus.data.id,
        );
        setSelectedForStatus({
          action: "status",
          data: updated,
        });
      } catch (err) {
        console.error("Failed to refresh modal data:", err);
      }
    }

      // Close the modal
  setSelectedForStatus(null);
  }, [selectedForStatus?.data?.id]);


  const HOLDER_ID_FIELD = {
  department: "departmentId",
  project: "projectId",
  employee: "employeeId",
  flock: "flockId",
  vehicle: "vehicleId",
};
const HOLDER_TYPE_ORDER = ["employee", "vehicle", "flock", "project", "department"];

const HOLDER_TYPE_LABEL = {
  sector: "Sector",
  department: "Department",
  project: "Project",
  flock: "Flock",
  employee: "Employee",
  vehicle: "Vehicle",
};

const HOLDER_TYPE_STYLE = {
  sector: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200",
  department: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200",
  project: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-200",
  flock: "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-200",
  employee: "bg-teal-100 text-teal-700 dark:bg-teal-900 dark:text-teal-200",
  vehicle: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900 dark:text-cyan-200",
};

const optionsToMap = (list = []) =>
  Object.fromEntries((list || []).map((o) => [String(o.value), o.label]));

// A return can span several issues, so collect the distinct type+holder pairs
// from its source issues. Falls back to the return's own holder columns for
// returns whose lines have no issue link (e.g. custody-sourced lines).
function collectReturnHolders(record = {}) {
  const found = new Map();
  const add = (type, id) => {
    if (!type) return;
    if (type !== "sector" && (id === null || id === undefined || id === "")) return;
    const key = type === "sector" ? "sector" : `${type}:${id}`;
    if (!found.has(key)) found.set(key, { type, id: id == null ? null : String(id) });
  };

  (record.items || []).forEach((item) => {
    const issue = item.issue_item?.issue || item.issueItem?.issue;
    const type = String(issue?.issueType || "").toLowerCase();
    if (!type) return;
    add(type, issue[HOLDER_ID_FIELD[type]] ?? issue.issueTypeId);
  });

  if (found.size === 0) {
    HOLDER_TYPE_ORDER.forEach((type) => add(type, record[HOLDER_ID_FIELD[type]]));
  }

  return [...found.values()];
}


// Distinct source issue numbers for a return (a return can span several issues).
function collectIssueNos(record = {}) {
  const nos = new Set();
  const add = (no) => {
    if (no) nos.add(String(no));
  };

  (record.items || []).forEach((item) => {
    const issue = item.issue_item?.issue || item.issueItem?.issue;
    add(issue?.issueNo);
  });

  // fallbacks for returns whose lines carry no issue link
  (record.issues || []).forEach((i) => add(i?.issueNo));
  add(record.original_issue?.issueNo || record.originalIssue?.issueNo);

  return [...nos];
}


const [employeeNameById, setEmployeeNameById] = useState({});

useEffect(() => {
  let active = true;
  holderServices.employee
    .getSalesEmpList() // local employees table: { employeeId, employeeName: "Name (emp-1851)" }
    .then((list) => {
      if (!active) return;
      setEmployeeNameById(
        Object.fromEntries(
          (list || []).map((e) => [String(e.employeeId), e.employeeName]),
        ),
      );
    })
    .catch(() => active && setEmployeeNameById({}));
  return () => {
    active = false;
  };
}, [holderServices]);

const holderNameLookup = useMemo(
  () => ({
    department: optionsToMap(departmentOptions),
    project: optionsToMap(projectOptions),
    flock: optionsToMap(allFlockRecords),
    vehicle: optionsToMap(vehicleOptions),
    employee: employeeNameById,
  }),
  [departmentOptions, projectOptions, allFlockRecords, vehicleOptions, employeeNameById],
);

  // Expandable row

  const [expandedData, setExpandedData] = useState({});
  const [loadingExpand, setLoadingExpand] = useState({});

  const loadMaterialReturnDetails = async (id) => {
    if (expandedData[id]) return;

    setLoadingExpand((prev) => ({ ...prev, [id]: true }));

    try {
      const res = await serviceRef.current.getOne(id);

      setExpandedData((prev) => ({
        ...prev,
        [id]: res,
      }));
    } catch (err) {
      console.error("Failed to load Material Return details", err);
    } finally {
      setLoadingExpand((prev) => ({ ...prev, [id]: false }));
    }
  };

  const MaterialReturnExpandedRow = ({ data }) => {
    const full = expandedData[data.id];
    const loading = loadingExpand[data.id];
    const detailsUrl = `/material-return-details/${data.id}`;

    const items = full?.data?.items || full?.items || [];

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        {/*  HEADER */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Material Return Items
            </div>
            <div className="text-xs text-slate-500">
              {/* Using returnNo from the JSON */}
              {full?.data?.returnNo || data?.returnNo || "Loading..."} •{" "}
              {items[0]?.product?.productName || "Product"}
            </div>
          </div>

          <div className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            {items.length} Items
          </div>
          <div className="flex items-center justify-between">
            {/* DETAILS LINK */}
            <a
              href={detailsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-400"
            >
              <span>For Quick Details</span>
              <Icon
                icon="heroicons:arrow-top-right-on-square"
                className="text-sm"
              />
            </a>
          </div>
        </div>

        {/*  TABLE */}
        <div className="overflow-x-auto p-4">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <Th className="max-w-none text-left">Status</Th>
                <Th className="max-w-none text-left">Product</Th>
                <Th className="max-w-none text-left"> Issue No</Th>
                <Th className="max-w-none text-left">Serial No</Th>
                <Th>Returned Qty</Th>
                <Th className="text-right">Accepted Qty</Th>
                <Th className="text-right">Rejected Qty</Th>
                <Th>UOM</Th>
                <Th className="text-right">Unit Price</Th>
                <Th className="text-right">Total Est. Amount</Th>
              </tr>
            </thead>

            <tbody>
              {/*  LOADING */}
              {loading && (
                <tr>
                  <Td colSpan={5} className="py-4 text-center text-slate-400">
                    Loading Material Return items...
                  </Td>
                </tr>
              )}

              {/* EMPTY */}
              {!loading && items.length === 0 && (
                <tr>
                  <Td colSpan={5} className="py-4 text-center text-slate-400">
                    No Material Return items found
                  </Td>
                </tr>
              )}

              {/*  ITEMS */}
              {!loading &&
                items.map((item, index) => (
                  <tr
                    key={
                      item.id ||
                      item.issueItemId ||
                      item.product?.id ||
                      item.productId ||
                      `${item.product?.productName || "material-return-item"}-${index}`
                    }
                    className="hover:bg-slate-100 dark:hover:bg-slate-800/50"
                  >
                    <Td className="font-medium">
                      <ScmStatusBadge status={item.status} />
                    </Td>
                    <Td className="font-medium">{item.product?.productName}</Td>
                    <Td className="font-medium">
             
                  {item.issue_item?.issue?.issueNo || "N/A"}
                  

                  {/* {(full?.data?.issues || full?.issues || data?.issues)?.length > 0
    ? (full?.data?.issues || full?.issues || data?.issues)
        .map((issue) => issue.issueNo)
        .join(", ")
    : data.original_issue?.issueNo || "N/A"} */}
               
              </Td>
                    <Td className="max-w-[220px] break-words text-left text-xs">
                      {String(item.serialNo || item.serial_no || "")
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .join(", ") || "-"}
                    </Td>
                    <Td>{item.returnedQty}</Td>
                    <Td className="text-right font-semibold">
                      {item.acceptedQty}
                    </Td>
                    <Td className="text-right font-semibold">
                      {item.rejectedQty}
                    </Td>
                    {/* <Td>{item.unit?.name || (item.uomId ? `ID: ${item.uomId}` : "-")}</Td> */}
                    <Td>{formatUomLabel(item)}</Td>
                    <Td className="text-right">৳{item.unitCost}</Td>
                    <Td className="text-right font-semibold">
                      ৳{item.totalCost}
                    </Td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const columns = [
    {
      name: "Status",
      width: "110px",
      cell: (r) => (
        <div
          onClick={async (e) => {
            e.stopPropagation();
            try {
              const full = await serviceRef.current.getOne(r.id);
              setSelectedForStatus({ action: "status", data: full });
            } catch (err) {
              toast.error(
                serviceRef.current.getErrorMessage(
                  err,
                  "Failed to load return details.",
                ),
              );
            }
          }}
          className="cursor-pointer"
        >
          <ScmStatusBadge status={r.status} />
        </div>
      ),
    },
    {
      name: "Return Code",
      minWidth: "180px",
      grow: 1,
      cell: (record) => (
        <div className="min-w-[160px] py-2">
          {printView.renderIdentifierButton(record)}
          <p className="mt-1 truncate text-xs text-slate-500">
            {record.returnDate || "No return date"}
          </p>
        </div>
      ),
    },
    {
      name: "Return Route",
      minWidth: "220px",
      grow: 1.2,
      cell: (record) => (
        <div className="min-w-[200px] py-2">
          <ScmSectorBadge
            name={record.sectorName}
            code={record.sectorCode}
          />
        </div>
      ),
    },
   {
  name: "Items",
  grow: 2.2,
  minWidth: "260px",
  maxWidth: "320px",
  wrap: true,
  style: {
    alignItems: "flex-start",
    justifyContent: "flex-start",
  },
  cell: (record) => {
    const items = record.items || [];

    if (items.length === 0) {
      return <span className="text-xs text-slate-400">No items</span>;
    }

    return (
      <div className="w-full py-2 text-left text-xs leading-5">
        {items.map((item, index) => (
          <div
            key={
              item.id ||
              item.productId ||
              `${item.product?.productName}-${index}`
            }
            className="flex items-start gap-1 text-left"
          >
            <span
              className="line-clamp-2 break-words font-medium text-slate-800 dark:text-slate-100"
              title={item.productName || item.product?.productName || ""}
            >
              {item.productName || item.product?.productName || "-"}
            </span>

            <span className="shrink-0 whitespace-nowrap text-slate-500 dark:text-slate-400">
              ({formatQty(item.returnedQty)}{" "}
              {item.unit?.name || item.uomName || ""})
            </span>

            {item.condition && (
              <span className="shrink-0 whitespace-nowrap text-slate-500 dark:text-slate-400">
                - {item.condition}
              </span>
            )}
          </div>
        ))}
      </div>
    );
  },
},
 {
  name: "Allocation / Entity",
  minWidth: "200px",
  grow: 1,
 cell: (record) => {
  const holders = collectReturnHolders(record);
  const issueNos = collectIssueNos(record);

  if (holders.length === 0 && issueNos.length === 0) {
    return <span className="text-xs text-slate-400">N/A</span>;
  }

  const issueNoText = issueNos.join(", ");

  if (holders.length === 0) {
    return (
      <p className="py-2 text-xs font-medium text-slate-600 dark:text-slate-300">
        {issueNoText}
      </p>
    );
  }

  const nameOf = (holder) => {
    if (holder.type === "sector") return record.sectorName;
    const resolved = holderNameLookup[holder.type]?.[holder.id];
    if (resolved) return resolved;
    const own = record[`${holder.type}Name`];
    if (own && own !== "-") return own;
    return `${HOLDER_TYPE_LABEL[holder.type] || "Holder"} #${holder.id}`;
  };

  const types = [...new Set(holders.map((h) => h.type))];
  const names = holders.map(nameOf);
  const visible = names.slice(0, 2);
  const extra = names.length - visible.length;

  return (
    <Tooltip
      content={[names.join(", "), issueNoText].filter(Boolean).join(" | ")}
    >
      <div className="py-2">
        <div className="flex flex-wrap gap-1">
          {types.map((type) => (
            <span
              key={type}
              className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${
                HOLDER_TYPE_STYLE[type] ||
                "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              }`}
            >
              {HOLDER_TYPE_LABEL[type] || type}
            </span>
          ))}
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {visible.join(", ")}
          {extra > 0 ? ` +${extra} more` : ""}
        </p>
        {issueNoText && (
          <p className="mt-0.5 break-words text-xs font-medium text-orange-600 dark:text-orange-300">
            {issueNoText}
          </p>
        )}
      </div>
    </Tooltip>
  );
},
}, 

{
      name: "Quantities",
      minWidth: "240px",
      grow: 1.3,
      cell: (record) => <QuantityProgress record={record} />,
    },
    {
      name: "Returned By",
      minWidth: "180px",
      grow: 1,
      cell: (record) => (
        <div className="min-w-[160px] py-2">
          <p className="truncate text-sm font-medium">
            {record.returnedByName || "Unknown"}
          </p>
          <p className="truncate text-xs text-slate-500">
            {record.acceptedByName || "Pending"}
          </p>
        </div>
      ),
    },
    {
      name: "Actions",
      width: "160px",
      ignoreRowClick: true,
      cell: (record) => (
        <div className="flex items-center gap-2 whitespace-nowrap">
          {/* View Button */}
          <button
            onClick={() =>
              prefetchNavigate(`/material-return-details/${record.id}`)
            }
            className="rounded-md bg-blue-100 p-2 font-semibold text-blue-600 shadow-sm transition-all hover:bg-blue-600 hover:text-white"
            title="View"
          >
            <Icon icon="heroicons:eye" width={16} />
          </button>

          {/* Edit Button */}
          {record.canEdit && canUpdate && (
            <button
              onClick={() =>
                prefetchNavigate(`/material-return-update/${record.id}`)
              }
              className="rounded-md bg-orange-100 p-2 font-semibold text-orange-600 shadow-sm transition-all hover:bg-orange-600 hover:text-white"
              title="Edit"
            >
              <Icon icon="heroicons:pencil-square" width={16} />
            </button>
          )}
        </div>
      ),
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Material return access required"
        message="This account does not have material-return read permission, so return records are hidden."
      />
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <ScmPageHeader
        title="Material Returns"
        subtitle="Track internal returns back into controlled inventory with inspection and restocking context."
      >
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {canPrint && (
          <ScmActionButton
            icon={
              printView.showPrintView
                ? "heroicons:table-cells"
                : "heroicons:printer"
            }
            label={printView.showPrintView ? "Back to Table" : "Print Report"}
            variant="primary"
            onClick={printView.toggleSummaryView}
          />
        )}
        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="New Return"
            variant="info"
            onClick={() => navigate("/material-return-create")}
          />
        )}
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="material_return_summary_report"
          rows={resolvePrintRows(printView, filteredRecords)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : filteredRecords,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
      ) : (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <SummaryCard
              label="Visible returns"
              value={visibleCount}
              note={`${draftCount} draft ${draftCount === 1 ? "record" : "records"} on this page.`}
              tone="slate"
            />
            <SummaryCard
              label="Inspection queue"
              value={inspectionCount}
              note="Pending inspection plus inspected returns ready for a decision."
              tone="cyan"
            />
            <SummaryCard
              label="Accepted flow"
              value={acceptedCount}
              note="Accepted and partially accepted returns awaiting closure."
              tone="emerald"
            />
            <SummaryCard
              label="Returned qty"
              value={formatQty(returnedQty)}
              note="Normalized from line items when the backend header totals drift."
              tone="amber"
            />
            <SummaryCard
              label="Accepted qty"
              value={formatQty(acceptedQty)}
              note="Restockable quantity already accepted through inspection."
              tone="rose"
            />
          </section>

          <ScmFilterBar
            title={
              <span className="grid grid-cols-5 gap-4">
                Return filters
                <InfoTooltip content="Use search, workflow state, and return-date range to narrow the server-paged return feed." />
              </span>
            }
            onReset={() => {
              setSearch("");
              setStatusFilter("");
              setStartDate("");
              setEndDate("");
              setSectorId("");
              setIssueTypeFilter("");
              setDepartmentFilter("");
              setProjectFilter("");
              setFlockFilter("");
              setVehicleFilter("");
              setEmployeeFilter("");
              hierarchy.reset();
              setPage(1);
            }}
            onSearch={() => {
              hierarchy.apply();
              setPage(1);
            }}
            onSync={() => loadRecords({ showLoading: false })}
            syncing={loading || tableSyncing}
            syncDisabled={loading || tableSyncing}
            syncLabel="Sync return filters"
          >
            <FilterField label="Search returns">
              <input
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
                placeholder="Search by code, issue, route, or returned by..."
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </FilterField>
           
            <FilterField label="Sector">
              <SearchableSelect
                options={[{ value: "", label: sectorPlaceholder }, ...sectorOptions]}
                value={sectorId}
                onChange={(event) => {
                  setPage(1);
                  setSectorId(event.target.value);
                }}
                placeholder={sectorPlaceholder}
              />
            </FilterField>
            <ScmProductHierarchyFields
              hierarchy={hierarchy}
              onChange={() => setPage(1)}
            />
             <FilterField label="Issue Type">
              <SearchableSelect
                options={issueTypeOptions}
                value={issueTypeFilter}
                onChange={(event) => {
                  const t = event.target.value;
                  setPage(1);
                  setIssueTypeFilter(t);
                  if (t !== "department") setDepartmentFilter("");
                  if (t !== "project") setProjectFilter("");
                  if (t !== "flock") setFlockFilter("");
                  if (t !== "vehicle") setVehicleFilter("");
                  if (t !== "employee") setEmployeeFilter("");
                }}
                placeholder="All issue types"
              />
            </FilterField>

            {issueTypeFilter === "department" && (
              <FilterField label="Department">
                <SearchableSelect
                  options={[{ value: "", label: "All departments" }, ...departmentOptions]}
                  value={departmentFilter}
                  onChange={(e) => { setPage(1); setDepartmentFilter(e.target.value); }}
                  placeholder="All departments"
                />
              </FilterField>
            )}
            {issueTypeFilter === "project" && (
              <FilterField label="Project">
                <SearchableSelect
                  options={[{ value: "", label: "All projects" }, ...projectOptions]}
                  value={projectFilter}
                  onChange={(e) => { setPage(1); setProjectFilter(e.target.value); }}
                  placeholder="All projects"
                />
              </FilterField>
            )}
            {issueTypeFilter === "flock" && (
              <FilterField label="Flock">
                <SearchableSelect
                  options={[{ value: "", label: "All flocks" }, ...flockOptions]}
                  value={flockFilter}
                  onChange={(e) => { setPage(1); setFlockFilter(e.target.value); }}
                  placeholder="All flocks"
                />
              </FilterField>
            )}
            {issueTypeFilter === "vehicle" && (
              <FilterField label="Vehicle">
                <SearchableSelect
                  options={[{ value: "", label: "All vehicles" }, ...vehicleOptions]}
                  value={vehicleFilter}
                  onChange={(e) => { setPage(1); setVehicleFilter(e.target.value); }}
                  placeholder="All vehicles"
                />
              </FilterField>
            )}
            {issueTypeFilter === "employee" && (
              <FilterField label="Employee">
                <SearchableSelect
                  options={[{ value: "", label: "All employees" }, ...employeeOptions]}
                  value={employeeFilter}
                  onChange={(e) => { setPage(1); setEmployeeFilter(e.target.value); }}
                  placeholder="All employees"
                />
              </FilterField>
            )}
            <FilterField
              label={
                <div className="flex items-center gap-1">
                  <span>Workflow State</span>

                  <InfoTooltip
                    content={
                      <>
                        <div className="mb-2 font-semibold">
                          Workflow State Guide
                        </div>

                        <div className="max-h-72 overflow-y-auto">
                          <ul className="space-y-1 text-xs leading-5">
                            <li>
                              <strong>Draft</strong> – Inspection record has
                              been created but not yet submitted.
                            </li>

                            <li>
                              <strong>Pending Inspection</strong> – Awaiting
                              quality inspection of the received materials.
                            </li>

                            <li>
                              <strong>Inspected</strong> – Inspection has been
                              completed and the results have been recorded.
                            </li>

                            <li>
                              <strong>Accepted</strong> – All inspected items
                              meet the required quality standards and have been
                              accepted.
                            </li>

                            <li>
                              <strong>Partially Accepted</strong> – Some
                              inspected items were accepted while others were
                              rejected or require further action.
                            </li>

                            <li>
                              <strong>Completed</strong> – The inspection
                              process has been finalized and closed.
                            </li>

                            <li>
                              <strong>Rejected</strong> – The inspected
                              materials failed quality requirements and were
                              rejected.
                            </li>

                            <li>
                              <strong>Cancelled</strong> – The inspection has
                              been cancelled and no further processing will
                              occur.
                            </li>
                          </ul>
                        </div>
                      </>
                    }
                  />
                </div>
              }
            >
              <SearchableSelect
                options={statusOptions}
                value={statusFilter}
                onChange={(event) => {
                  setPage(1);
                  setStatusFilter(event.target.value);
                }}
                placeholder="All workflow states"
              />
            </FilterField>
            <ScmDateRangeFields
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={(value) => {
                setPage(1);
                setStartDate(value);
              }}
              onEndDateChange={(value) => {
                setPage(1);
                setEndDate(value);
              }}
              startLabel="Return date from"
              endLabel="Return date to"
              startId="material-return-start-date"
              endId="material-return-end-date"
            />
          </ScmFilterBar>

          {selectedForStatus && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              // service={serviceRef.current}
               service={actionService}
              actionMap={ACTION_MAP}
              statusOptions={STATUS_OPTIONS}
              steps={steps}
              rules={TRANSITION_RULES}
              actionToStatus={ACTION_TO_STATUS}
              workflowKind="material_return"
              onSuccess={handleReload}
              title="Update Status"
            />
          )}

          {acceptPrompt && (
  <AcceptQuarantineModal
    prompt={acceptPrompt}
     sectorOptions={allSectorOptions}
    onCancel={acceptPrompt.reject}
    onConfirm={acceptPrompt.resolve}
  />
)}

          {loading && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              Loading material returns...
            </div>
          )}

          {!loading && error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
              {error}
            </div>
          )}

          {!loading && !error && (
            <div className="w-full overflow-x-auto">
              <div className="min-w-[1000px] md:min-w-[1200px] lg:min-w-full">
                <ScmDataTable
                  title="Return list"
                  description="Rows reflect backend search and filters while workflow actions refresh the live return feed behind the table."
                  columns={columns}
                  data={filteredRecords}
                  onRowClicked={(record) => {
                    window.open(
                      `/material-return-details/${record.id}`,
                      "_blank",
                      "noopener,noreferrer",
                    );
                  }}
                  onSync={() => loadRecords({ showLoading: false })}
                  syncing={loading || tableSyncing}
                  syncDisabled={loading || tableSyncing}
                  syncLabel="Sync material returns"
                  paginationServer

                  paginationDefaultPage={page}
                  paginationTotalRows={totalRows}
                  onChangePage={(nextPage) => setPage(nextPage)}
                  onChangeRowsPerPage={(nextPerPage, nextPage) => {
                    setPerPage(nextPerPage);
                    setPage(nextPage);
                  }}
                  paginationPerPage={perPage}
                  expandableRows
                  expandableRowsComponent={MaterialReturnExpandedRow}
                  onRowExpandToggled={(expanded, row) => {
                    if (expanded) {
                      loadMaterialReturnDetails(row.id);
                    }
                  }}
                />
              </div>
            </div>
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="material_return_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}