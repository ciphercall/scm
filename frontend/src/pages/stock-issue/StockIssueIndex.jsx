import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  SCM_DEFAULT_PAGE_SIZE,
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmFilterBar,
  ScmPageHeader,
  ScmProductHierarchyFields,
  ScmSectorBadge,
  ScmStatusBadge,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import ScmFilterField from "@/components/scm/ScmFilterField";
import DatePicker from "@/components/scm/DatePicker";
import { SearchableSelect } from "@/components/ui/FromField";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import MaterialIssueService from "@/services/MaterialIssueService";
import TransportService from "@/services/TransportService";
import SectorService from "@/services/SectorService";
import {
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
  sectorLabel,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import ProjectService from "@/services/ProjectService";
import FlockService from "@/services/FlockService";
import EmployeeService from "@/services/EmployeeService";

// Identity keys for matching a local employee row against the HRM-side rows
// returned by EmployeeService.getBySector(). Employee codes (emp-1711) are the
// reliable link; HRM ids are a secondary link. Bare local ids are never used
// because they can collide with HRM ids of different people.
const EMP_CODE_RE = /emp-\d+/i;
const buildEmployeeMatchKeys = (emp = {}) => {
  const keys = new Set();
  [emp.emp_id, emp.empNo, emp.empCode, emp.employeeCode].forEach((code) => {
    if (code) keys.add(`code:${String(code).trim().toLowerCase()}`);
  });
  [emp.label, emp.employeeName, emp.fullName, emp.name].forEach((text) => {
    const found = typeof text === "string" ? text.match(EMP_CODE_RE) : null;
    if (found) keys.add(`code:${found[0].toLowerCase()}`);
  });
  [emp.hrmEmployeeId, emp.employeeId].forEach((id) => {
    if (id !== undefined && id !== null && id !== "") keys.add(`hrm:${id}`);
  });
  return Array.from(keys);
};
import { useGlobalData } from "@/context/GlobalDataContext";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import { Icon } from "@iconify/react";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import Tooltip from "@/components/ui/Tooltip";

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber:
      "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
    rose: "border-rose-200 bg-rose-50/70 dark:border-rose-500/20 dark:bg-rose-500/10",
  };

  return (
    <div
      className={`rounded-3xl border px-4 py-3 shadow-sm ${toneClasses[tone] || toneClasses.slate}`}
    >
      <div className="flex items-center justify-between gap-3">
        {/* LEFT */}
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            {label}
          </p>

          <div className="mt-1 flex items-center gap-2">
            <p className="text-2xl font-semibold text-slate-900 dark:text-white">
              {value}
            </p>

            {note && (
              <div
                title={note}
                className="cursor-help text-slate-400 hover:text-slate-500"
              >
                <Icon icon="heroicons:information-circle" className="text-sm" />
              </div>
            )}
          </div>
        </div>
      </div>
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
  const requestedQty = Number(record.totalRequestedQty || 0);
  const approvedQty = Number(record.totalApprovedQty || 0);
  const issuedQty = Number(record.totalIssuedQty || 0);
  const approvalProgress = Number(record.approvalProgressPercent || 0);
  const issueProgress = Number(record.issueProgressPercent || 0);

  return (
    <div className="min-w-[220px] py-2">
      <div className="grid grid-cols-3 gap-2 text-[11px]">
        <div>
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {formatQty(requestedQty)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Requested</p>
        </div>
        <div>
          <p className="font-semibold text-cyan-700 dark:text-cyan-300">
            {formatQty(approvedQty)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Approved</p>
        </div>
        <div>
          <p className="font-semibold text-emerald-700 dark:text-emerald-300">
            {formatQty(issuedQty)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Issued</p>
        </div>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Approval</span>
            <span>{approvalProgress}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className="h-2 rounded-full bg-cyan-500 transition-all"
              style={{
                width: `${Math.max(0, Math.min(approvalProgress, 100))}%`,
              }}
            />
          </div>
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Issue</span>
            <span>{issueProgress}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className="h-2 rounded-full bg-emerald-500 transition-all"
              style={{ width: `${Math.max(0, Math.min(issueProgress, 100))}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function StockIssueIndex() {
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
  const [issueTypeFilter, setIssueTypeFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [flockFilter, setFlockFilter] = useState("");
  const [vehicleFilter, setVehicleFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const hierarchy = useProductHierarchyFilters({ live: true });

  // Options for the new dropdown filters
  const [sectorOptions, setSectorOptions] = useState([]);
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [projectOptions, setProjectOptions] = useState([]);
  const [flockOptions, setFlockOptions] = useState([]);
  const [vehicleOptions, setVehicleOptions] = useState([]);
  const [employeeOptions, setEmployeeOptions] = useState([]);

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const serviceRef = useRef(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.stockIssue.read],
    user?.permissions || [],
  );
  const canReadPrice = authorizationService.canRender(
    [permissions.stockIssue.price],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.stockIssue.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.stockIssue.update],
    user?.permissions || [],
  );
  const canDelete = authorizationService.canRender(
    [permissions.stockIssue.delete],
    user?.permissions || [],
  );
  const canApprove = authorizationService.canRender(
    [permissions.stockIssue.approve],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.stockIssue.print],
    user?.permissions || [],
  );

  if (!serviceRef.current) {
    serviceRef.current = new MaterialIssueService();
  }

  const transportServiceRef = useRef(null);
  if (!transportServiceRef.current) {
    transportServiceRef.current = new TransportService();
  }

  const sectorServiceRef = useRef(null);
  if (!sectorServiceRef.current) {
    sectorServiceRef.current = new SectorService();
  }

  const projectServiceRef = useRef(null);
  if (!projectServiceRef.current) {
    projectServiceRef.current = new ProjectService();
  }

  const flockServiceRef = useRef(null);
  if (!flockServiceRef.current) {
    flockServiceRef.current = new FlockService();
  }

  const employeeServiceRef = useRef(null);
  if (!employeeServiceRef.current) {
    employeeServiceRef.current = new EmployeeService();
  }

  // Local employees table, synced from HRM — MaterialIssue.employeeId points
  // at this local table, while EmployeeService.getBySector() returns HRM's
  // raw employeeId. Needed to translate one to the other, same as
  // StockIssueForm.jsx's "Target Employee" selector does.
  const { employeesData, fetchData: fetchGlobalData } = useGlobalData();

  // Issue rows only carry raw vehicleId/employeeId/flockId — not a resolved
  // name — so we look those up against the same active lists the
  // create/edit form uses, keyed by id, and fall back to whatever the row
  // already has.
  const [vehicleNameById, setVehicleNameById] = useState({});
  const [employeeNameById, setEmployeeNameById] = useState({});
  const [employeeSectorNameById, setEmployeeSectorNameById] = useState({});
  const [flockNameById, setFlockNameById] = useState({});
  // All flocks (unfiltered) — flockOptions (used by the filter dropdown) is
  // derived from this, scoped to the selected sector; this raw list stays
  // unfiltered so historical rows can still resolve a name even if their
  // flock's sector doesn't match whatever sector is currently selected.



  const [allFlockRecords, setAllFlockRecords] = useState([]);



  useEffect(() => {
    let active = true;

    transportServiceRef.current
      .getVehicleActiveList()
      .then((vehicles) => {
        if (!active) return;
        setVehicleOptions(vehicles || []);
        setVehicleNameById(
          Object.fromEntries(
            (vehicles || []).map((vehicle) => [
              String(vehicle.value),
              vehicle.label,
            ]),
          ),
        );
      })
      .catch((err) => {
        console.error("Failed to load vehicle list for name resolution:", err);
        if (active) {
          setVehicleOptions([]);
          setVehicleNameById({});
        }
      });

    return () => {
      active = false;
    };
  }, []);



  const [driverNameById, setDriverNameById] = useState({});
const [mechanicNameById, setMechanicNameById] = useState({});

useEffect(() => {
  let active = true;

  Promise.all([
    transportServiceRef.current.getDriverList(),
    transportServiceRef.current.getMechanicList(),
  ])
    .then(([drivers, mechanics]) => {
      if (!active) return;
      setDriverNameById(
        Object.fromEntries((drivers || []).map((d) => [String(d.value), d.label])),
      );
      setMechanicNameById(
        Object.fromEntries((mechanics || []).map((m) => [String(m.value), m.label])),
      );
    })
    .catch((err) => {
      console.error("Failed to load driver/mechanic lists for name resolution:", err);
      if (active) {
        setDriverNameById({});
        setMechanicNameById({});
      }
    });

  return () => {
    active = false;
  };
}, []);

  // Sector name for the currently selected Sector filter — EmployeeService's
  // getBySector() is name-keyed (not id-keyed), so the Employee filter/list
  // is scoped by matching this name, same as StockIssueForm.jsx does for
  // the "Target Employee" selector.
  const currentSectorFilterName = useMemo(() => {
    const sector = sectorOptions.find(
      (option) => String(option.value) === String(sectorFilter),
    );
    return sector?.label || "";
  }, [sectorOptions, sectorFilter]);

  // Approved employees of the selected sector, fetched via
  // EmployeeService.getBySector(). null = no sector selected (show everyone).
  const [sectorEmployeeKeys, setSectorEmployeeKeys] = useState(null);
  const [sectorEmployeesLoading, setSectorEmployeesLoading] = useState(false);

  useEffect(() => {
    if (!sectorFilter || !currentSectorFilterName) {
      setSectorEmployeeKeys(null);
      setSectorEmployeesLoading(false);
      return undefined;
    }

    let active = true;
    setSectorEmployeesLoading(true);

    employeeServiceRef.current
      .getBySector(currentSectorFilterName)
      .then((groups) => {
        if (!active) return;
        const keys = new Set();
        (groups || []).forEach((group) => {
          (group.employees || []).forEach((emp) => {
            buildEmployeeMatchKeys(emp).forEach((key) => keys.add(key));
          });
        });
        setSectorEmployeeKeys(keys);
      })
      .catch((err) => {
        console.error("Failed to load sector employees:", err);
        // Fall back to the full list rather than an empty dropdown.
        if (active) setSectorEmployeeKeys(null);
      })
      .finally(() => {
        if (active) setSectorEmployeesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sectorFilter, currentSectorFilterName]);

  // Employee dropdown options: everyone, or only the selected sector's
  // approved employees (label shows the selected sector name).
  const visibleEmployeeOptions = useMemo(() => {
    if (!sectorEmployeeKeys) return employeeOptions;
    return employeeOptions
      .filter((option) =>
        (option.matchKeys || []).some((key) => sectorEmployeeKeys.has(key)),
      )
      .map((option) =>
        option.label.includes(` - ${currentSectorFilterName}`)
          ? option
          : { ...option, label: `${option.label} - ${currentSectorFilterName}` },
      );
  }, [employeeOptions, sectorEmployeeKeys, currentSectorFilterName]);

  // Issue rows don't reliably carry their own companyName, so fall back to
  // the company tied to the row's sector (sectorOptions now carries that,
  // fetched alongside the sector list above).
  const companyNameBySectorId = useMemo(
    () =>
      Object.fromEntries(
        sectorOptions
          .filter((option) => option.companyName)
          .map((option) => [String(option.value), option.companyName]),
      ),
    [sectorOptions],
  );

  // Fallback keyed by sector NAME rather than id — issue rows reliably carry
  // sectorName (that's what ScmSectorBadge already renders correctly), but
  // don't always carry a sectorId that lines up with sectorOptions' value,
  // so the id-keyed lookup above can miss even when a name-based one would hit.
  const companyNameBySectorName = useMemo(
    () =>
      Object.fromEntries(
        sectorOptions
          .filter((option) => option.companyName && option.label)
          .map((option) => [option.label, option.companyName]),
      ),
    [sectorOptions],
  );

  // Read-only cross-project sector codes for rows that only carry a sector id
  // or a sector name. `sectorOptions` comes from `toSectorSelectOptions`, which
  // keeps the normalized `code` on every option.
  const sectorCodeById = useMemo(
    () =>
      Object.fromEntries(
        sectorOptions
          .filter((option) => option.code !== "" && option.code !== undefined)
          .map((option) => [String(option.value), String(option.code)]),
      ),
    [sectorOptions],
  );

  const sectorCodeByName = useMemo(() => {
    const map = {};

    sectorOptions.forEach((option) => {
      if (option.code === "" || option.code === undefined) {
        return;
      }
      const rawLabel = String(option.label || "");
      const nameOnly = rawLabel.replace(/\s*\([^)]*\)\s*$/, "").trim();
      if (nameOnly) {
        map[nameOnly] = String(option.code);
      }
      if (option.name) {
        map[String(option.name)] = String(option.code);
      }
    });

    return map;
  }, [sectorOptions]);

  useEffect(() => {
    let active = true;
    if (!fetchGlobalData) return undefined;
    fetchGlobalData("employees");
    return () => {
      active = false;
    };
  }, [fetchGlobalData]);

  useEffect(() => {
    let active = true;

    // Use employeesData from GlobalDataContext (loaded via sales-employees-flat)
    // instead of the broken HRM join in getBySector — avoids a second HRM call
    // and the hrm_employee_id → local id join mismatch. employeesData lacks
    // sector info (salesEmployeesFlat hardcodes sectorName = null), so show
    // all employees regardless of sector filter.
    const allEmployees = Array.isArray(employeesData) ? employeesData : [];

    const options = allEmployees.map((emp) => ({
      value: String(emp.value ?? emp.employeeId ?? emp.id),
      // Used to match this local employee against getBySector() results.
      matchKeys: buildEmployeeMatchKeys(emp),
      label: `${emp.label || emp.employeeName || "Unknown Employee"} - ${
        emp.emp_id || emp.empNo || emp.employeeId || ""
      }${emp.sectorName ? ` - ${emp.sectorName}` : ""}`,
      searchLabel: [
        emp.label,
        emp.employeeName,
        emp.emp_id,
        emp.empNo,
        emp.employeeId,
        emp.sectorName,
      ]
        .filter(Boolean)
        .join(" "),
    }));

    if (active) {
      setEmployeeOptions(options);

      const employeeDisplayEntries = allEmployees.map((emp) => [
        String(emp.value ?? emp.employeeId ?? emp.id),
        `${emp.employeeName || emp.label || "Unknown Employee"} - ${
          emp.emp_id || emp.empNo || emp.employeeId || ""
        }`,
      ]);
      const employeeSectorEntries = allEmployees.map((emp) => [
        String(emp.value ?? emp.employeeId ?? emp.id),
        emp.sectorName || "",
      ]);

      setEmployeeNameById(Object.fromEntries(employeeDisplayEntries));
      setEmployeeSectorNameById(Object.fromEntries(employeeSectorEntries));
    }

    return () => {
      active = false;
    };
  }, [employeesData]);

  useEffect(() => {
    let active = true;

    sectorServiceRef.current
      .getSectorFilterList()
      .then((list) => {
        if (!active) return;
        const options = filterSectorOptionsByAccess(
          (list || []).map((item) => ({
            value: String(item.id),
            label: sectorLabel(item),
            companyId: item.companyId ?? item.company?.id ?? null,
            companyName: item.companyName ?? item.company?.name ?? "",
          })),
          user,
        );
        setSectorOptions(options);
        setDepartmentOptions(options);
      })
      .catch((err) => {
        console.error("Failed to load sector/department options:", err);
        if (active) {
          setSectorOptions([]);
          setDepartmentOptions([]);
        }
      });

    projectServiceRef.current
      .getSelector()
      .then((res) => {
        if (!active) return;
        const list = res?.data || res || [];
        setProjectOptions(
          (list || []).map((item) => ({
            value: String(item.id),
            label: item.projectName || item.name,
          })),
        );
      })
      .catch((err) => {
        console.error("Failed to load project options:", err);
        if (active) setProjectOptions([]);
      });

    flockServiceRef.current
      .getFlockOptions()
      .then((list) => {
        if (!active) return;
        setAllFlockRecords(list || []);
      })
      .catch((err) => {
        console.error("Failed to load flock options:", err);
        if (active) setAllFlockRecords([]);
      });

    return () => {
      active = false;
    };
  }, [user]);

  // Name resolution should work for any flock regardless of the currently
  // selected sector filter, so this stays keyed off the full unfiltered list.
  useEffect(() => {
    setFlockNameById(
      Object.fromEntries(
        allFlockRecords.map((flock) => [String(flock.value), flock.label]),
      ),
    );
  }, [allFlockRecords]);

  // The Flock filter dropdown itself, however, should only offer flocks
  // belonging to the selected sector — flock records carry a plain numeric
  // sectorId (per FlockService.getFlockOptionsDemo()), so this is a direct
  // id match rather than the name-based match employees use.
  useEffect(() => {
    if (!sectorFilter) {
      setFlockOptions(allFlockRecords);
      return;
    }
    setFlockOptions(
      allFlockRecords.filter(
        (flock) => String(flock.sectorId) === String(sectorFilter),
      ),
    );
  }, [allFlockRecords, sectorFilter]);

  const sectorPlaceholder = allSectorsPlaceholderLabel(user);

  const printView = useScmSummaryPrint("stock_issue_summary_report", {
    canPrint,
    buildListParams: () => ({
      status: statusFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      search: search || undefined,
      issueType: issueTypeFilter || undefined,
      sectorId: sectorFilter || undefined,
      departmentId: departmentFilter || undefined,
      projectId: projectFilter || undefined,
      flockId: flockFilter || undefined,
      vehicleId: vehicleFilter || undefined,
      employeeId: employeeFilter || undefined,
      ...hierarchy.queryParams,
    }),
    fetchListPage: (params) => serviceRef.current.getAll(params),
    transformRows: (rows) =>
      rows.map((record) => {
        const lookupId = String(record.vehicleId ?? record.issueTypeId ?? "");
        const vehicleNumberPlate =
          (lookupId ? vehicleNameById[lookupId] : "") ||
          record.vehicleNumberPlate ||
          record.vehicleName ||
          record.vehiclePlateNo ||
          record.tVehicleNo ||
          record.vehicle?.numberPlate ||
          record.vehicle?.tVehicleNo ||
          record.vehicle?.vehicleNo ||
          "";

        if (vehicleNumberPlate === (record.vehicleNumberPlate || "")) {
          return record;
        }

        return { ...record, vehicleNumberPlate };
      }),
  });

  const statusOptions = useMemo(
    () => [
      { value: "", label: "All workflow states" },
      { value: "draft", label: "Draft" },
      { value: "pending_approval", label: "Pending Approval" },
      { value: "approved", label: "Approved" },
      { value: "partially_issued", label: "Partially Issued" },
      { value: "issued", label: "Issued" },
      { value: "completed", label: "Completed" },
      { value: "cancelled", label: "Cancelled" },
    ],
    [],
  );

  // NOTE: confirm these values against the actual `issueType` enum used by
  // StockIssueForm.jsx — adjust/add entries if the backend uses different
  // codes.
  const issueTypeOptions = useMemo(
    () => [
      { value: "", label: "All issue types" },
      { value: "department", label: "Department Issue" },
      { value: "project", label: "Project Issue" },
      { value: "vehicle", label: "Vehicle Issue" },
      { value: "flock", label: "Flock Issue" },
      { value: "employee", label: "Employee Issue" },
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
        issueType: issueTypeFilter || undefined,
        sectorId: sectorFilter || undefined,
        departmentId: departmentFilter || undefined,
        projectId: projectFilter || undefined,
        flockId: flockFilter || undefined,
        vehicleId: vehicleFilter || undefined,
        employeeId: employeeFilter || undefined,
        ...hierarchy.queryParams,
      });

      setRecords(response.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    } catch (requestError) {
      setError(
        serviceRef.current.getErrorMessage(
          requestError,
          "Failed to load stock issues.",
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
    issueTypeFilter,
    sectorFilter,
    departmentFilter,
    projectFilter,
    flockFilter,
    vehicleFilter,
    employeeFilter,
    hierarchy.appliedKey,
  ]);

  const filteredRecords = useMemo(() => {
    return records.map((record) => {
      const lookupId = String(record.vehicleId ?? record.issueTypeId ?? "");
      const vehicleNumberPlate =
        (lookupId ? vehicleNameById[lookupId] : "") ||
        record.vehicleNumberPlate ||
        record.vehicleName ||
        record.vehiclePlateNo ||
        record.tVehicleNo ||
        record.vehicle?.numberPlate ||
        record.vehicle?.tVehicleNo ||
        record.vehicle?.vehicleNo ||
        "";

      if (vehicleNumberPlate === (record.vehicleNumberPlate || "")) {
        return record;
      }

      return { ...record, vehicleNumberPlate };
    });
  }, [records, vehicleNameById]);

  const visibleCount = filteredRecords.length;
  const draftCount = filteredRecords.filter(
    (record) => record.status === "draft",
  ).length;
  const approvalCount = filteredRecords.filter(
    (record) => record.status === "pending_approval",
  ).length;
  const liveIssueCount = filteredRecords.filter((record) =>
    ["approved", "partially_issued", "issued"].includes(record.status),
  ).length;
  const requestedQty = filteredRecords.reduce(
    (sum, record) => sum + Number(record.totalRequestedQty || 0),
    0,
  );
  const issuedQty = filteredRecords.reduce(
    (sum, record) => sum + Number(record.totalIssuedQty || 0),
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
  //         "Stock issue workflow update failed.",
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
  //         "Issue submitted for approval.",
  //       );
  //     }

  //     if (actionName === "approve") {
  //       if (!window.confirm(`Approve all requested quantities for ${record.code || `issue ${record.id}`}?`)) {
  //         return;
  //       }

  //       const fullRecord = await serviceRef.current.getOne(record.id);
  //       const approvedQtys = Object.fromEntries((fullRecord.items || []).map((item) => [item.id, item.requestedQty]));

  //       await runWorkflowAction(
  //         () => serviceRef.current.approve(record.id, approvedQtys),
  //         "Issue approved and stock reserved.",
  //       );
  //     }

  //     if (actionName === "complete") {
  //       await runWorkflowAction(
  //         () => serviceRef.current.complete(record.id),
  //         "Issue completed.",
  //       );
  //     }

  //     if (actionName === "cancel") {
  //       await runWorkflowAction(
  //         () => serviceRef.current.cancel(record.id),
  //         "Issue cancelled.",
  //       );
  //     }
  //   } finally {
  //     setWorkflowLoadingId(null);
  //   }
  // }

  // staus update handler

const ACTION_MAP = {
  submit: "submit",
  approve: "approve",
  approve_and_issue: "approveAndIssue",   // NEW
  issue: "issue",
  cancel: "cancel",
  complete: "complete",
};

const ACTION_TO_STATUS = {
  submit: "pending_approval",
  approve: "approved",
  approve_and_issue: "issued",            // NEW
  issue: "issued",
  complete: "completed",
  cancel: "cancelled",
};

 const STATUS_OPTIONS = [
    { value: "draft", label: "Draft" },
    { vsalue: "pending_approval", label: "Pending Approval" },
    { value: "approved", label: "Approved" },
    { value: "partially_issued", label: "Partially Issued" },
    { value: "issued", label: "Issued" },
    { value: "completed", label: "Completed" },
    { value: "cancelled", label: "Cancelled" },
  ];


  const TRANSITION_RULES = {
    draft: ["submit", "cancel"],
  pending_approval: ["approve_and_issue", "approve", "cancel"], // first = default
    approved: ["issue", "cancel"], // Changed from 'dispatch' to 'issue'
    partially_issued: ["issue", "complete"], // Now fully safe and mapped!
    issued: ["complete"],
    completed: [],
    cancelled: [],
  };

  const steps = [
    { key: "draft", label: "Draft" },
    { key: "pending_approval", label: "Approval" },
    { key: "approved", label: "Approved" },
    { key: "issued", label: "Issued" },
    { key: "partially_issued", label: "Partially Issued" },
    { key: "completed", label: "Completed" },
    { key: "cancelled", label: "Cancelled" },
  ];

  const [selectedForStatus, setSelectedForStatus] = useState(null);

  const handleReload = useCallback(async () => {
    await loadRecords({ showLoading: false });

    setExpandedData({});
    setLoadingExpand({});

    // Refresh data if needed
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

  const handleDelete = async (id) => {
  if (!window.confirm("Are you sure you want to delete this stock issue?")) {
    return;
  }

  try {
    await StockIssueService.delete(id);

    // refresh list
    fetchRecords();
  } catch (error) {
    console.error("Failed to delete stock issue:", error);
  }
};

  // Expandable row

  const [expandedData, setExpandedData] = useState({});
  const [loadingExpand, setLoadingExpand] = useState({});

  const loadStockIssueDetails = async (id) => {
    if (expandedData[id]) return;

    setLoadingExpand((prev) => ({ ...prev, [id]: true }));

    try {
      const res = await serviceRef.current.getOne(id);

      setExpandedData((prev) => ({
        ...prev,
        [id]: res,
      }));
    } catch (err) {
      console.error("Failed to load Stock Issue details", err);
    } finally {
      setLoadingExpand((prev) => ({ ...prev, [id]: false }));
    }
  };

  const StockIssueExpandedRow = ({ data }) => {
    const full = expandedData[data.id];
    const loading = loadingExpand[data.id];
    const detailsUrl = `/stock-issue-details/${data.id}`;

    const items = full?.data?.items || full?.items || [];

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        {/*  HEADER */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Stock Issue Items
            </div>
            <div className="text-xs text-slate-500">
              {/* Using issueNo from the JSON */}
              {full?.data?.issueNo || data?.issueNo || "Loading..."} •{" "}
              {items[0]?.productName ||
                items[0]?.product?.productName ||
                "Product"}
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
                <Th className="max-w-none text-left">Serial No</Th>
                <Th>Requested Qty</Th>
                <Th>Approved Qty</Th>
                <Th>Issued Qty</Th>
                <Th>Returned Qty</Th>
                <Th>UOM</Th>
                {canReadPrice && (
                  <>
                    <Th className="text-right">Unit Price</Th>
                    <Th className="text-right">Total Cost</Th>
                  </>
                )}
              </tr>
            </thead>

            <tbody>
              {/*  LOADING */}
              {loading && (
                <tr>
                  <Td colSpan={5} className="py-4 text-center text-slate-400">
                    Loading Stock Issue items...
                  </Td>
                </tr>
              )}

              {/* EMPTY */}
              {!loading && items.length === 0 && (
                <tr>
                  <Td colSpan={5} className="py-4 text-center text-slate-400">
                    No Stock Issue items found
                  </Td>
                </tr>
              )}

              {/*  ITEMS */}
              {!loading &&
                items.map((item, index) => (
                  <tr
                    key={
                      item.id ||
                      item.stockIssueItemId ||
                      item.product?.id ||
                      item.productId ||
                      `${item.productName || item.product?.productName || "stock-issue-item"}-${index}`
                    }
                    className="hover:bg-slate-100 dark:hover:bg-slate-800/50"
                  >
                    <Td className="font-medium">
                      <ScmStatusBadge status={item.status} />
                    </Td>
                    <Td className="font-medium">
                      {item.productName || item.product?.productName || "-"}
                      <span className="ml-1 text-xs text-slate-400 dark:text-slate-500">
                        {item.batchNo || item.product?.batchNo || "-"}
                      </span>
                    </Td>
                    <Td className="max-w-[220px] break-words text-left text-xs">
                      {String(item.serialNo || item.serial_no || "")
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .join(", ") || "-"}
                    </Td>
                    <Td>{item.requestedQty}</Td>
                    <Td className="text-right font-semibold">
                      {item.approvedQty}
                    </Td>
                    <Td className="text-right font-semibold">
                      {item.issuedQty}
                    </Td>
                    <Td className="text-right font-semibold">
                      {item.returnedQty}
                    </Td>
                    <Td>{item.uom || "-"}</Td>
                    {canReadPrice && (
                      <>
                        <Td className="text-right">৳{item.unitCost}</Td>
                        <Td className="text-right font-semibold">
                          ৳{item.totalCost}
                        </Td>
                      </>
                    )}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const issueTypeStyles = {
    sector: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200",
    department: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200",
    project:
      "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-200",
    flock:
      "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-200",
    employee: "bg-teal-100 text-teal-700 dark:bg-teal-900 dark:text-teal-200",
    vehicle: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900 dark:text-cyan-200",
    default:
      "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  };

  // Shared by both the "Issue Route" and "Issue Type" columns: resolves the
  // human-readable name of whatever the issue is routed to (a department,
  // project, flock, employee, or vehicle) so both columns render off the
  // same source instead of duplicating (and drifting from) this logic.
  function resolveIssueTypeDetailName(record) {
    const employeeLookupId = String(
      record.employeeId ?? record.issueTypeId ?? "",
    );
    const employeeSectorName =
      record.employeeSectorName ||
      employeeSectorNameById[employeeLookupId] ||
      record.sectorName ||
      record.sector ||
      "";
    const rawEmployeeName =
      record.employeeName ||
      record.requesterName ||
      record.employee?.employeeName ||
      record.employee?.name ||
      employeeNameById[employeeLookupId];

    // Issue Type should show employee + employee code only. If the API/name
    // lookup already appended the sector, remove only that trailing sector.
    const sectorSuffix = employeeSectorName ? ` - ${employeeSectorName}` : "";
    const resolvedEmployeeName =
      rawEmployeeName && sectorSuffix && rawEmployeeName.endsWith(sectorSuffix)
        ? rawEmployeeName.slice(0, -sectorSuffix.length)
        : rawEmployeeName;

    const vehicleLookupId = String(
      record.vehicleId ?? record.issueTypeId ?? "",
    );
    const resolvedVehicleName =
      (vehicleLookupId ? vehicleNameById[vehicleLookupId] : "") ||
      record.vehicleNumberPlate ||
      record.vehicleName ||
      record.vehiclePlateNo ||
      record.tVehicleNo ||
      record.vehicle?.numberPlate ||
      record.vehicle?.tVehicleNo ||
      record.vehicle?.vehicleNo;

    const resolvedFlockName =
      record.flockName ||
      record.flock?.flockName ||
      record.flock?.name ||
      flockNameById[String(record.flockId ?? record.issueTypeId)];

    switch (record.issueType) {
      case "department":
        return record.departmentName;
      case "project":
        return record.projectName;
      case "flock":
        return resolvedFlockName;
      case "employee":
        return resolvedEmployeeName;
      case "vehicle":
        return (
          resolvedVehicleName ||
          (record.vehicleId ? `Vehicle #${record.vehicleId}` : "Vehicle pending")
        );
      case "sector":
        // Sector-type issues route to the sector itself — surface its name
        // here too instead of falling through to the "Pending" placeholder.
        return record.sectorName || record.sector;
      default:
        return null;
    }
  }

  const columns = [
    {
      name: "Status",
      cell: (r) => (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setSelectedForStatus({ action: "status", data: r });
          }}
          className="cursor-pointer hover:opacity-80"
        >
          <ScmStatusBadge status={r.status} />
        </div>
      ),
    },
    {
      name: "Issue Code",
      grow: 1.1,
      cell: (record) => (
        <div className="py-2">
          {printView.renderIdentifierButton(
            record,
            "text-left text-sm font-semibold text-emerald-700 hover:text-emerald-900 hover:underline",
          )}
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {record.issueDate || "No issue date"}
          </p>
        </div>
      ),
      sortable: true,
    },
    {
      name: "Issue Route",
      grow: 1.4,
      cell: (record) => {
        const employeeLookupId = String(
          record.employeeId ?? record.issueTypeId ?? "",
        );
        const resolvedSectorName =
          record.sectorName ||
          record.sector ||
          (record.issueType === "employee"
            ? employeeSectorNameById[employeeLookupId]
            : "") ||
          "";

        // Read-only cross-project sector code. MaterialIssueService already
        // normalizes `sectorCode`; employee issues fall back to the sector
        // catalog map when the row only carries a sector id.
        const resolvedSectorCode =
          record.sectorCode ||
          sectorCodeById[String(record.sectorId)] ||
          sectorCodeByName[resolvedSectorName] ||
          "";

        const resolvedCompanyName =
          record.companyName ||
          record.company?.name ||
          companyNameBySectorId[String(record.sectorId)] ||
          companyNameBySectorName[resolvedSectorName] ||
          " ";

        return (
          <div className="py-2">
            {resolvedSectorName ? (
              <div>
                <ScmSectorBadge
                  name={resolvedSectorName}
                  code={resolvedSectorCode}
                />
              </div>
            ) : null}

            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {resolvedCompanyName}
              {record.issueType !== "sector" &&
              record.issueType !== "employee" &&
              resolvedSectorName
                ? ` - ${resolvedSectorName}`
                : ""}
            </p>

           {record.issueType === "vehicle" &&
            (record.driverId || record.mechanicId || record.oddoMeter != null) && (
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                {record.driverId && (
                  <span className="rounded-md bg-blue-100 px-2 py-0.5 font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                    Driver:{" "}
                    {driverNameById[String(record.driverId)] || `#${record.driverId}`}
                  </span>
                )}

                {record.mechanicId && (
                  <span className="rounded-md bg-purple-100 px-2 py-0.5 font-medium text-purple-700 dark:bg-purple-900/30 dark:text-purple-300">
                    Mechanic:{" "}
                    {mechanicNameById[String(record.mechanicId)] || `#${record.mechanicId}`}
                  </span>
                )}

                {record.oddoMeter != null && record.oddoMeter !== "" && (
                  <span className="rounded-md bg-amber-100 px-2 py-0.5 font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                    Odometer: {record.oddoMeter}
                  </span>
                )}
              </div>
            )}


            {record.issueType === "vehicle" &&
              (() => {
                const requestNos = (
                  record.requestNos ||
                  (record.requests || []).map((req) => req.requestNo) ||
                  []
                ).filter(Boolean);
                if (!requestNos.length) return null;
                return (
                  <p className="mt-1 text-xs text-sky-600 dark:text-sky-400">
                    Requests: {requestNos.join(", ")}
                  </p>
                );
              })()}
          </div>
        );
      },
    },
    
    {
      name: "Issue Type",
      selector: (record) => formatLabel(record.issueType),
      sortable: true,
      grow: 1,
      cell: (record) => {
        const type = record.issueType?.toLowerCase();
        const colorClass = issueTypeStyles[type] || issueTypeStyles.default;
        const detailName = resolveIssueTypeDetailName(record);

        return (
          <div className="py-2">
            <span
              className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${colorClass}`}
            >
              {formatLabel(record.issueType)}
            </span>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {detailName || "Pending"}
            </p>
          </div>
        );
      },
    },
    {
      name: "Quantities",
      grow: 2,
      minWidth: "260px", // Safeguards the layout from collapsing into the next column
      cell: (record) => <QuantityProgress record={record} />,
    },

  {
  name: "Items",
  grow: 2.6,
  minWidth: "320px",
  maxWidth: "460px",
  wrap: true,
  style: { alignItems: "flex-start", justifyContent: "flex-start" },
  cell: (record) => {
    const items = record.items || [];
    if (items.length === 0) {
      return <span className="text-xs text-slate-400">No items</span>;
    }

    return (
      <div className="w-full py-2 text-left text-xs leading-5">
        {items.map((item, index) => {
          const returned = Number(item.returnedQty || 0);
          const returns = item.returns || [];
          const itemNote = item.remarks && item.remarks !== "-" ? item.remarks : "";

          return (
            <div
              key={item.id || item.productId || `${item.productName}-${index}`}
              className="mb-1 text-left"
            >
              <div className="flex flex-wrap items-start gap-1">
                <span
                  className="line-clamp-2 break-words font-medium text-slate-800 dark:text-slate-100"
                  title={item.productName || item.product?.productName || ""}
                >
                  {item.productName || item.product?.productName || "-"}
                </span>
                <span className="shrink-0 whitespace-nowrap text-slate-500 dark:text-slate-400">
                  ({formatQty(item.requestedQty)} {item.uom || ""})
                </span>
                {returned > 0 && (
                  <span className="shrink-0 whitespace-nowrap rounded bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                    ↩ {formatQty(returned)} {item.uom || ""} returned
                  </span>
                )}
              </div>

              {itemNote && (
                <div className="ml-2 text-[11px] italic text-slate-500 dark:text-slate-400">
                  Note: {itemNote}
                </div>
              )}

              {returns.map((r) => (
                <div
                  key={r.id}
                  className="ml-2 border-l-2 border-amber-300 pl-2 text-[11px] text-slate-500 dark:border-amber-500/40 dark:text-slate-400"
                >
                  <span className="font-medium text-amber-700 dark:text-amber-300">{r.returnNo}</span>
                  {" · "}
                  {formatQty(r.acceptedQty)} {item.uom || ""}
                  {Number(r.rejectedQty) > 0 && (
                    <span className="text-rose-500"> ({formatQty(r.rejectedQty)} rejected)</span>
                  )}
                  {r.note && <span className="italic"> — {r.note}</span>}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    );
  },
},
    {
      name: "Requested By",
      grow: 1.5,
      minWidth: "180px", // Guarantees space for text blocks to stack naturally without squishing
      cell: (record) => (
        <div className="flex flex-col justify-center gap-0.5 py-2">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {record.requestedByName || "Unknown requester"}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {record.approvedByName && record.approvedByName !== "-"
              ? `Approved by ${record.approvedByName}`
              : record.issuedByName && record.issuedByName !== "-"
                ? `Issued by ${record.issuedByName}`
                : "Awaiting workflow trail"}
          </p>
        </div>
      ),
    },

    
    {
      name: "Actions",
      minWidth: "180px",
      ignoreRowClick: true,
      cell: (record) => {
        const busy = workflowLoadingId === record.id;

        return (
          <div className="flex flex-wrap items-center gap-2 py-2">
            <button
              type="button"
              onClick={() =>
                prefetchNavigate(`/stock-issue-details/${record.id}`, {
                  source: "action-button",
                })
              }
              className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Open
            </button>
            {record.canEdit && canUpdate && (
              <button
                type="button"
                onClick={() => navigate(`/stock-issue-update/${record.id}`)}
                className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700 dark:hover:bg-slate-800"
              >
                Edit
              </button>
            )}
            {record.canDelete && (
              <button
                type="button"
                onClick={() => handleDelete(record.id)}
                className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 ring-1 ring-red-200 transition hover:bg-red-100 dark:bg-red-950/30 dark:text-red-400 dark:ring-red-900/50 dark:hover:bg-red-950/50"
              >
                Delete
              </button>
            )}
          </div>
        );
      },
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Stock issue access required"
        message="This account does not have stock-issue read permission, so stock issue records are hidden."
      />
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <ScmPageHeader
        title="Stock Issues"
        // subtitle="Track approvals, posted quantities, and print-ready issue queues for department and project consumption."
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
            variant="secondary"
            onClick={printView.toggleSummaryView}
          />
        )}
        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="New Issue"
            variant="primary"
            onClick={() => navigate("/stock-issue-create")}
          />
        )}
      </ScmPageHeader>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard
          label="Visible Issues"
          value={visibleCount}
          // note="Rows currently visible after backend search and server filters."
          tone="slate"
        />
        <SummaryCard
          label="Draft Queue"
          value={draftCount}
          // note="Issue requests still being prepared before submission."
          tone="amber"
        />
        <SummaryCard
          label="Approval Queue"
          value={approvalCount}
          // note="Requests waiting for authorization and reservation."
          tone="rose"
        />
        <SummaryCard
          label="Issue Queue"
          value={liveIssueCount}
          // note="Approved and active issue documents still moving stock."
          tone="cyan"
        />
        <SummaryCard
          label="Issued Qty"
          value={formatQty(issuedQty)}
          // note={`Against ${formatQty(requestedQty)} requested units in the current scope.`}
          tone="emerald"
        />
      </section>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="stock_issue_summary_report"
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
          <ScmFilterBar
            title={
              <span className="grid grid-cols-5 gap-4">
                Issue Filters
                <InfoTooltip content="Use search, workflow status, and Issue-date range to narrow the server-paged Issue feed." />
              </span>
            }
            onReset={() => {
              setSearch("");
              setStatusFilter("");
              setStartDate("");
              setEndDate("");
              setIssueTypeFilter("");
              setSectorFilter("");
              setDepartmentFilter("");
              setProjectFilter("");
              setFlockFilter("");
              setVehicleFilter("");
              setEmployeeFilter("");
              hierarchy.reset();
              // setPage(1);
            }}
            onSearch={() => {
              setPage(1);
              loadRecords({ showLoading: false });
            }}
            onSync={() => loadRecords({ showLoading: false })}
            syncing={loading || tableSyncing}
            syncDisabled={loading || tableSyncing}
            syncLabel="Sync issue filters"
          >
            <ScmFilterField label="Search records">
              <input
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
                placeholder="Search code, sector, department, project, or requester"
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </ScmFilterField>

            <ScmFilterField label="Sector">
              <SearchableSelect
                options={[
                  { value: "", label: sectorPlaceholder },
                  ...sectorOptions,
                ]}
                value={sectorFilter}
                onChange={(event) => {
                  setPage(1);
                  setSectorFilter(event.target.value);
                  // Employee/Flock options are scoped to the selected
                  // sector — clear any prior selection so the applied
                  // filter can't point at an option no longer offered.
                  setEmployeeFilter("");
                  setFlockFilter("");
                }}
                placeholder={sectorPlaceholder}
              />
            </ScmFilterField>

            <ScmProductHierarchyFields
              hierarchy={hierarchy}
              onChange={() => setPage(1)}
            />
            {/* <ScmFilterField label="Department">
              <SearchableSelect
                options={[{ value: "", label: "All departments" }, ...departmentOptions]}
                value={departmentFilter}
                onChange={(event) => {
                  setPage(1);
                  setDepartmentFilter(event.target.value);
                }}
                placeholder="All departments"
              />
            </ScmFilterField>

            <ScmFilterField label="Project">
              <SearchableSelect
                options={[{ value: "", label: "All projects" }, ...projectOptions]}
                value={projectFilter}
                onChange={(event) => {
                  setPage(1);
                  setProjectFilter(event.target.value);
                }}
                placeholder="All projects"
              />
            </ScmFilterField>

            <ScmFilterField label="Flock">
              <SearchableSelect
                options={[{ value: "", label: "All flocks" }, ...flockOptions]}
                value={flockFilter}
                onChange={(event) => {
                  setPage(1);
                  setFlockFilter(event.target.value);
                }}
                placeholder="All flocks"
              />
            </ScmFilterField>

            <ScmFilterField label="Vehicle">
              <SearchableSelect
                options={[{ value: "", label: "All vehicles" }, ...vehicleOptions]}
                value={vehicleFilter}
                onChange={(event) => {
                  setPage(1);
                  setVehicleFilter(event.target.value);
                }}
                placeholder="All vehicles"
              />
            </ScmFilterField>

            <ScmFilterField label="Employee">
              <SearchableSelect
                options={[{ value: "", label: "All employees" }, ...employeeOptions]}
                value={employeeFilter}
                onChange={(event) => {
                  setPage(1);
                  setEmployeeFilter(event.target.value);
                }}
                placeholder="All employees"
              />
            </ScmFilterField> */}

            <ScmFilterField
              label={
                <div className="flex items-center gap-1">
                  <span>Workflow State</span>

                  <InfoTooltip
                    content={
                      <>
                        <div className="mb-2 font-semibold">
                          Workflow State Guide
                        </div>

                        <div className="overflow-y-auto">
                          <ul className="space-y-1 text-xs leading-5">
                            <li>
                              <strong>Draft</strong> – Material issue has been
                              created but not yet submitted for approval.
                            </li>

                            <li>
                              <strong>Pending Approval</strong> – Waiting for
                              authorization before materials can be issued.
                            </li>

                            <li>
                              <strong>Approved</strong> – Material issue has
                              been approved and is ready for issuance.
                            </li>

                            <li>
                              <strong>Partially Issued</strong> – Some of the
                              requested materials have been issued, while the
                              remaining quantity is still pending.
                            </li>

                            <li>
                              <strong>Issued</strong> – All requested materials
                              have been successfully issued from inventory.
                            </li>

                            <li>
                              <strong>Completed</strong> – The material issue
                              process has been fully completed and closed.
                            </li>

                            <li>
                              <strong>Cancelled</strong> – The material issue
                              has been cancelled and no further processing will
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
            </ScmFilterField>

            <ScmFilterField label="Issue Type">
              <SearchableSelect
                options={issueTypeOptions}
                value={issueTypeFilter}
                onChange={(event) => {
                  const selectedType = event.target.value;
                  setPage(1);
                  setIssueTypeFilter(selectedType);

                  // Reset hidden filter states when changing issue types
                  if (selectedType !== "department") setDepartmentFilter("");
                  if (selectedType !== "project") setProjectFilter("");
                  if (selectedType !== "flock") setFlockFilter("");
                  if (selectedType !== "vehicle") setVehicleFilter("");
                  if (selectedType !== "employee") setEmployeeFilter("");
                }}
                placeholder="All issue types"
              />
            </ScmFilterField>
            {/* Render Department filter when Issue Type is empty OR "department" */}
            {/* Displays ONLY when Issue Type is "department" */}
            {issueTypeFilter === "department" && (
              <ScmFilterField label="Department">
                <SearchableSelect
                  options={[
                    { value: "", label: "All departments" },
                    ...departmentOptions,
                  ]}
                  value={departmentFilter}
                  onChange={(event) => {
                    setPage(1);
                    setDepartmentFilter(event.target.value);
                  }}
                  placeholder="All departments"
                />
              </ScmFilterField>
            )}

            {/* Displays ONLY when Issue Type is "project" */}
            {issueTypeFilter === "project" && (
              <ScmFilterField label="Project">
                <SearchableSelect
                  options={[
                    { value: "", label: "All projects" },
                    ...projectOptions,
                  ]}
                  value={projectFilter}
                  onChange={(event) => {
                    setPage(1);
                    setProjectFilter(event.target.value);
                  }}
                  placeholder="All projects"
                />
              </ScmFilterField>
            )}

            {/* Displays ONLY when Issue Type is "flock" */}
            {issueTypeFilter === "flock" && (
              <ScmFilterField label="Flock">
                <SearchableSelect
                  options={[
                    { value: "", label: "All flocks" },
                    ...flockOptions,
                  ]}
                  value={flockFilter}
                  onChange={(event) => {
                    setPage(1);
                    setFlockFilter(event.target.value);
                  }}
                  placeholder="All flocks"
                />
              </ScmFilterField>
            )}

            {/* Displays ONLY when Issue Type is "vehicle" */}
            {issueTypeFilter === "vehicle" && (
              <ScmFilterField label="Vehicle">
                <SearchableSelect
                  options={[
                    { value: "", label: "All vehicles" },
                    ...vehicleOptions,
                  ]}
                  value={vehicleFilter}
                  onChange={(event) => {
                    setPage(1);
                    setVehicleFilter(event.target.value);
                  }}
                  placeholder="All vehicles"
                />
              </ScmFilterField>
            )}

            {/* Displays ONLY when Issue Type is "employee" */}
           {issueTypeFilter === "employee" && (
            <ScmFilterField label="Employee">
              <SearchableSelect
                options={[
                  {
                    value: "",
                    label: sectorEmployeesLoading
                      ? "Loading employees..."
                      : "All employees",
                  },
                  ...visibleEmployeeOptions,
                ]}
                value={employeeFilter}
                onChange={(event) => {
                  setPage(1);
                  setEmployeeFilter(event.target.value);
                }}
                placeholder="All employees"
              />
            </ScmFilterField>
          )}
            <ScmFilterField label="Issue date from">
              <DatePicker
                id="stock-issue-start-date"
                value={startDate ? String(startDate).slice(0, 10) : ""}
                placeholder="DD/MM/YYYY"
                onChange={(dateStr) => {
                  setPage(1);
                  setStartDate(dateStr);
                }}
              />
            </ScmFilterField>

            <ScmFilterField label="Issue date to">
              <DatePicker
                id="stock-issue-end-date"
                value={endDate ? String(endDate).slice(0, 10) : ""}
                placeholder="DD/MM/YYYY"
                onChange={(dateStr) => {
                  setPage(1);
                  setEndDate(dateStr);
                }}
              />
            </ScmFilterField>
          </ScmFilterBar>

          {selectedForStatus && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              service={serviceRef.current}
              actionMap={ACTION_MAP}
              statusOptions={STATUS_OPTIONS}
              actionLabels={{ approve_and_issue: "Approve & Issue" }}

              steps={steps}
              rules={TRANSITION_RULES}
              actionToStatus={ACTION_TO_STATUS}
              workflowKind="stock-issue"
              onSuccess={handleReload}
              title="Update Status"
            />
          )}

          {loading && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              Loading stock issues...
            </div>
          )}

          {!loading && error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
              {error}
            </div>
          )}

          {!loading && !error && (
            <ScmDataTable
              title="Issue list"
              description="Issue rows stay inside the current filter and page scope while the live issue feed refreshes behind this table."
              columns={columns}
              data={filteredRecords}
              onRowClicked={(record) => {
                window.open(
                  `/stock-issue-details/${record.id}`,
                  "_blank",
                  "noopener,noreferrer",
                );
              }}
              onSync={() => loadRecords({ showLoading: false })}
              syncing={loading || tableSyncing}
              syncDisabled={loading || tableSyncing}
              syncLabel="Sync stock issues"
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
              expandableRowsComponent={StockIssueExpandedRow}
              onRowExpandToggled={(expanded, row) => {
                if (expanded) {
                  loadStockIssueDetails(row.id);
                }
              }}
            />
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="stock_issue_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}