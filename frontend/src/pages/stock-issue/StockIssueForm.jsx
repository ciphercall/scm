import { useEffect, useMemo, useRef, useState, Fragment } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Icon } from "@iconify/react";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  UomSelect,
} from "@/components/scm";
import {
  normalizeUomFromApi,
  resolveDefaultUomId,
  maxOperationalQtyFromBaseStock,
  formatBaseQuantityHint,
} from "@/utils/uomUtils";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { LabelField, SearchableSelect } from "@/components/ui/FromField";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import MaterialIssueService from "@/services/MaterialIssueService";
import ProductService from "@/services/ProductService";
import ProjectService from "@/services/ProjectService";
import FlockService from "@/services/FlockService";
import TransportService from "@/services/TransportService";
import EmployeeService from "@/services/EmployeeService";
import SectorService from "@/services/SectorService";
import QuarantineService from "@/services/QuarantineService";
import { useGlobalData } from "@/context/GlobalDataContext"; // TODO: fix path if your context file lives elsewhere
import StockService from "@/services/StockService";
import DepartmentService from "@/services/DepartmentService";
import ProductRequestService from "@/services/ProductRequestService";
import IssueSerialEntry, {
  issueSerialError,
  replaceSerialLine,
} from "./IssueSerialEntry";
import { createDraftItem } from "@/helpers/draftItemKeys";
import { allSectorsForForms } from "@/utils/scmLocation";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import useProductSelectorSearch from "@/hooks/useProductSelectorSearch";
import DatePicker from "@/components/scm/DatePicker";
import { formatProductDisplayName } from "@/utils/scmProduct";

import { todayDate } from "@/utils/dateOnly";

const materialIssueService = new MaterialIssueService();
const productService = new ProductService();
const projectService = new ProjectService();
const sectorService = new SectorService();
const stockService = new StockService();
const departmentService = new DepartmentService();
const transportService = new TransportService();
const productRequestService = new ProductRequestService();
const quarantineService = new QuarantineService();
const employeeService = new EmployeeService();

// Identity keys for matching a local employee row against the HRM-side rows
// returned by EmployeeService.getBySector(). Employee codes (emp-1711) are the
// reliable link; HRM ids are secondary. Bare local ids are never used since
// they can collide with HRM ids of different people.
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

const FORM_CONTROL_CLASS =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const TEXTAREA_CLASS =
  "min-h-[96px] w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const READ_ONLY_CLASS =
  "flex h-[30px] items-center rounded border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";
const emptyItem = {
  id: null,
  productId: "",
  stockId: "",
  batchKey: "",
  batchNo: "",
  lotNo: "",
  requestedQty: "",
  uomId: "",
  // Set when this line was auto-filled from a selected product request
  // (format: "<requestId>-<requestItemId>"), so we can add/remove lines
  // as requestIds are toggled without touching manually-added lines.
  sourceRequestItemId: null,
  sourceMode: "manual",
  // Fixed at line-creation time from the originating request item's qty.
  // Unlike requestedQty (which the user can edit down), this never changes,
  // so it always reflects "what was actually requested" — the ceiling a
  // request-sourced line is allowed to reach, independent of stock.
  stockCondition: "good",
  // Serial-tracked products (hasSerialTracking): Auto = in-stock serials first, create the rest;
  // otherwise the typed serial numbers are used (missing ones are created on save).
  serialNo: "",
  serialAuto: false,
  requestCapQty: null,
};

const createStockIssueItem = (overrides = {}) =>
  createDraftItem(emptyItem, overrides, {
    prefix: "stock-issue-item",
    stableFields: ["id"],
  });

function today() {
  return todayDate();
}

function FieldGroup({ label, required = false, children }) {
  return (
    <div>
      <LabelField required={required} className="pb-1.5">
        {label}
      </LabelField>
      {children}
    </div>
  );
}

// What was actually issued, by name — "Electric Kettle" or
// "Electric Kettle +2 more" — instead of a bare line-count.
function issueHistoryItemsLabel(record) {
  const lineItems = Array.isArray(record.items) ? record.items : [];
  const names = lineItems
    .map((item) => item.productName)
    .filter((name) => name && name !== "-");

  if (names.length === 0) return "-";
  if (names.length === 1) return names[0];
  return `${names[0]} +${names.length - 1} more`;
}

const ISSUE_STATUS_TONES = {
  draft: "text-slate-400",
  pending_approval: "text-amber-400",
  approved: "text-cyan-400",
  partially_issued: "text-orange-400",
  issued: "text-indigo-400",
  completed: "text-emerald-400",
  cancelled: "text-rose-400",
};

// One column of the "Sector / Issue Type / Product" Issue History panel —
// a scrollable stack of compact issue cards, styled after the PO/QC/GRN
// vendor-history cards used elsewhere in SCM.
function IssueHistoryColumn({
  title,
  subtitle,
  tone,
  loading,
  records,
  emptyMessage,
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
      <p className={`text-xs font-bold uppercase tracking-wide ${tone}`}>
        {title}
      </p>
      <p className="mt-0.5 text-[11px] text-slate-400">{subtitle}</p>

      <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
        {loading ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Loading…
          </div>
        ) : records.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            {emptyMessage}
          </div>
        ) : (
          records.map((record) => (
            <div
              key={record.id}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                  {record.issueNo || `#${record.id}`}
                </span>
                <span
                  className={`text-[11px] font-semibold ${ISSUE_STATUS_TONES[record.status] || "text-slate-400"}`}
                >
                  {record.statusLabel}
                </span>
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>{record.issueDate || "-"}</span>
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  {formatQty(record.totalRequestedQty)} qty
                </span>
              </div>
              <div
                className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400"
                title={issueHistoryItemsLabel(record)}
              >
                {issueHistoryItemsLabel(record)}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// Generic searchable multi-select dropdown: shows selected items as removable
// chips inside the closed field, and a filterable checkbox list when open.
// Used for "Problem Type" and "Requests Against This Vehicle" so we don't
// dump every option on screen at once.
function MultiSelectDropdown({
  options = [],
  selected = [],
  onChange,
  placeholder = "Select…",
  emptyMessage = "No options available.",
  loading = false,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return options;
    const query = search.trim().toLowerCase();
    return options.filter((option) =>
      String(option.label || "")
        .toLowerCase()
        .includes(query),
    );
  }, [options, search]);

  const selectedItems = useMemo(
    () =>
      selected
        .map((value) => {
          const match = options.find((option) => option.value === value);
          return match ? { value, label: match.label } : null;
        })
        .filter(Boolean),
    [selected, options],
  );

  function toggleValue(value) {
    const exists = selected.includes(value);
    onChange(
      exists
        ? selected.filter((entry) => entry !== value)
        : [...selected, value],
    );
  }

  function removeValue(value, event) {
    event.stopPropagation();
    onChange(selected.filter((entry) => entry !== value));
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex min-h-[30px] w-full flex-wrap items-center gap-1 rounded border border-gray-300 bg-white px-2 py-1 text-left text-xs outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500 ${
          disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
        }`}
      >
        {selectedItems.length === 0 ? (
          <span className="text-slate-400">
            {loading ? "Loading…" : placeholder}
          </span>
        ) : (
          selectedItems.map((item) => (
            <span
              key={item.value}
              className="flex items-center gap-1 rounded-full border border-green-500 bg-green-50 px-2 py-0.5 text-[11px] font-medium text-green-700 dark:bg-green-900/30 dark:text-green-300"
            >
              {item.label}
              <Icon
                icon="mdi:close"
                className="h-3 w-3 cursor-pointer"
                onClick={(event) => removeValue(item.value, event)}
              />
            </span>
          ))
        )}
        <Icon
          icon="mdi:chevron-down"
          className="ml-auto h-4 w-4 flex-shrink-0 text-slate-400"
        />
      </button>

      {open && !disabled && (
        <div className="absolute z-20 mt-1 w-full rounded border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-gray-800">
          <div className="border-b border-slate-100 p-1.5 dark:border-slate-700">
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search…"
              className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-xs outline-none focus:border-green-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-50"
            />
          </div>
          <div className="max-h-52 overflow-y-auto p-1">
            {filteredOptions.length === 0 ? (
              <div className="px-2 py-2 text-xs text-slate-400">
                {emptyMessage}
              </div>
            ) : (
              filteredOptions.map((option) => {
                const checked = selected.includes(option.value);
                return (
                  <label
                    key={option.value}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleValue(option.value)}
                    />
                    <span className="text-slate-700 dark:text-slate-200">
                      {option.label}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

function buildSectorOption(sector = {}) {
  const sectorName =
    sector.name ||
    sector.salesPointName ||
    sector.code ||
    `Sector ${sector.id}`;

  const storeType = sector.storeType || "Sub Store";
  const isMainStore = storeType === "Main Store";

  return {
    value: String(sector.id),

    label: (
      <div className="flex items-center gap-2">
        <span>{sectorName}</span>

        <span
          className={`rounded px-2 py-[2px] text-[10px] font-semibold ${
            isMainStore
              ? "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300"
              : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
          }`}
        >
          {storeType}
        </span>
      </div>
    ),

    searchLabel: `${sectorName} ${storeType}`,
  };
}

function buildProjectOption(project = {}) {
  const projectName =
    project.projectName || project.name || `Project ${project.id}`;
  const projectCode = project.projectCode || project.code;

  return {
    value: String(project.id),
    label: projectCode ? `${projectName} • ${projectCode}` : projectName,
  };
}

function buildGeneralOption(item = {}) {
  return {
    value: String(item.id),
    label: item.nameEn || item.name || item.title || `Option ${item.id}`,
  };
}

function getSnapshotAvailableQty(entry = {}) {
  return Number(entry.availableQty ?? entry.quantity ?? entry.balanceQty ?? 0);
}

function getSnapshotQuarantineQty(entry = {}) {
  return Number(entry.quarantineQty ?? entry.quarantineQuantity ?? 0);
}

function getIssuableQty(entry = {}) {
  if (!entry) return 0;
  // Issuable stock is strictly good + available: used stock is always
  // custody-backed and any other pool (in_custody/quarantine/etc.) is
  // excluded even if the API row leaks through.
  if (String(entry.stockPool || "available") !== "available") return 0;
  if (entry.stockCondition && entry.stockCondition !== "good") return 0;
  if (entry.status === "quarantine") return 0;
  return Number(entry.availableQty ?? 0);
}

function getStockRowId(entry = {}) {
  return (
    entry?.id ??
    entry?.stockId ??
    entry?.stock_id ??
    entry?.batchId ??
    entry?.batch_id ??
    entry?.stock?.id ??
    null
  );
}

// get batch

function getBatchKey(entry = {}) {
  const realId = getStockRowId(entry);
  if (realId != null) return `id:${realId}`;

  const parts = [
    entry?.productId,
    entry?.batchNo,
    entry?.lotNo,
    entry?.expiryDate,
    entry?.stockCondition,
    entry?.status,
  ].filter((part) => part !== undefined && part !== null && part !== "");

  return parts.length ? `composite:${parts.join("|")}` : null;
}

export default function StockIssueForm() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const isEditMode = Boolean(id);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [contextSyncing, setContextSyncing] = useState(false);
  const [linesSyncing, setLinesSyncing] = useState(false);
  const [stockLoading, setStockLoading] = useState(false);
  const [error, setError] = useState("");

  const [sectors, setSectors] = useState([]);
  const [projects, setProjects] = useState([]);
  const productSearch = useProductSelectorSearch();
  const products = productSearch.records;
  const [flocks, setFlocks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [sourceStock, setSourceStock] = useState([]);
  const [stockSectorId, setStockSectorId] = useState("");
  const [stockConditionFilter, setStockConditionFilter] = useState("good");
  const [existingItems, setExistingItems] = useState([]);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.stockIssue.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.stockIssue.update],
    user?.permissions || [],
  );
  const canSubmit = isEditMode ? canUpdate : canCreate;
  const [existingRecord, setExistingRecord] = useState(null);
  const getInitialFormState = () => ({
    sectorId: "",
    issueDate: today(),
    issueType: "", // sector, department, project, flock, employee,Vehicle
    issueTypeId: "",
    // Sector issues always restock as 'used' (sector-custodied stock).
    // The 'good' option was removed from the create/update UI.
    destinationCondition: "used",
    flockId: "",
    departmentId: "",
    employeeId: "",
    vehicleId: "",
    projectId: "",
    remarks: "",
    // Vehicle Wise only
    driverId: "",
    mechanicId: "",
    oddoMeter: "",
    problemType: [], // multi-select
    requestIds: [], // multi-select — product requests raised against the target vehicle
    quarantineEntryIds: [],
  });

  // const [allProductOptions, setAllProductOptions] = useState([]);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [isProductsLoading, setIsProductsLoading] = useState(false);
  const [form, setForm] = useState(() => getInitialFormState());
  const [items, setItems] = useState([createStockIssueItem()]);
  const [categoryFilters, setCategoryFilters] = useState({});
  async function loadReferenceData() {
    const [sectorList, projectList, departmentList] = await Promise.all([
      sectorService.getSectorFilterList(),
      projectService.getSelector({ limit: 500 }),
      departmentService.getSelector({ limit: 500 }),
    ]);

    const normalizedProjects =
      projectList && Array.isArray(projectList.data)
        ? projectList.data
        : projectList?.data?.data || [];

    return {
      sectors: sectorService.normalizeList(sectorList),
      projects: normalizedProjects, // Use the safely extracted array directly
      products: [],
      departments: departmentService.normalizeList(departmentList),

      flocks: [],
      employees: [],
    };
  }
  async function loadSectorSnapshot(
    sectorId,
    condition = stockConditionFilter,
  ) {
    if (!sectorId) {
      setSourceStock([]);
      setStockSectorId("");
      return;
    }

    setStockLoading(true);

    try {
      const snapshot = await stockService.getCurrentSnapshot({
        sectorId,
        stockPool: "available",
        stockCondition:
          condition && condition !== "all" ? condition : undefined,
      });
      setSourceStock(Array.isArray(snapshot) ? snapshot : []);

      setStockSectorId(String(sectorId));
    } catch {
      setSourceStock([]);
      setStockSectorId(String(sectorId));
    } finally {
      setStockLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function loadForm() {
      if (!canSubmit) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      let createdIssueId = null;

      try {
        const [references, existingRecord] = await Promise.all([
          loadReferenceData(),
          isEditMode ? materialIssueService.getOne(id) : Promise.resolve(null),
        ]);

        if (!active) {
          return;
        }

        setSectors(references.sectors);
        setProjects(references.projects);
        setDepartments(references.departments);
        setFlocks(references.flocks);
        setEmployees(references.employees);

        if (existingRecord) {
          const typeIdByIssueType = {
            sector: existingRecord.sectorId,
            // department: existingRecord.departmentId,
            project: existingRecord.projectId,
            flock: existingRecord.flockId,
            employee: existingRecord.employeeId,
            vehicle: existingRecord.vehicleId,
          };
          const resolvedIssueTypeId =
            typeIdByIssueType[existingRecord.issueType] ??
            existingRecord.issueTypeId;

          setForm({
            companyId: existingRecord.companyId
              ? String(existingRecord.companyId)
              : "",
            sectorId: existingRecord.sectorId
              ? String(existingRecord.sectorId)
              : "",
            issueDate: existingRecord.issueDate || today(),
            issueType: existingRecord.issueType || "",
            issueTypeId: resolvedIssueTypeId ? String(resolvedIssueTypeId) : "",
            destinationCondition: existingRecord.destinationCondition || "used",
            // departmentId: existingRecord.departmentId ? String(existingRecord.departmentId) : "",
            projectId: existingRecord.projectId
              ? String(existingRecord.projectId)
              : "",
            flockId: existingRecord.flockId
              ? String(existingRecord.flockId)
              : "",
            employeeId: existingRecord.employeeId
              ? String(existingRecord.employeeId)
              : "",
            vehicleId: existingRecord.vehicleId
              ? String(existingRecord.vehicleId)
              : "",
            remarks: existingRecord.remarks || "",
            driverId: existingRecord.driverId
              ? String(existingRecord.driverId)
              : "",
            mechanicId: existingRecord.mechanicId
              ? String(existingRecord.mechanicId)
              : "",
            oddoMeter:
              existingRecord.oddoMeter != null
                ? String(existingRecord.oddoMeter)
                : "",
            problemType: Array.isArray(existingRecord.problemType)
              ? existingRecord.problemType
              : [],
            requestIds: Array.isArray(existingRecord.requestIds)
              ? existingRecord.requestIds.map(String)
              : [],
            quarantineEntryIds: Array.isArray(existingRecord.quarantineEntryIds)
              ? existingRecord.quarantineEntryIds.map(String)
              : [],
          });
          setItems(
            existingRecord.items?.length
              ? existingRecord.items.map((item) =>
                  createStockIssueItem({
                    id: item.id,
                    productId: item.productId ? String(item.productId) : "",
                    stockId: item.stockId ? String(item.stockId) : "",
                    batchNo: item.batchNo || "",
                    lotNo: item.lotNo || "",
                    batchKey: item.stockId
                      ? getBatchKey({ id: item.stockId })
                      : getBatchKey({
                          productId: item.productId,
                          batchNo: item.batchNo,
                          lotNo: item.lotNo,
                          stockCondition: item.stockCondition,
                          status: "available",
                        }),
                    requestedQty:
                      item.requestedQty != null
                        ? String(item.requestedQty)
                        : "",
                    stockCondition: item.stockCondition || "good",
                    serialNo: item.serialNo || "",
                    serialAuto: false,
                    ...normalizeUomFromApi(item),
                  }),
                )
              : [createStockIssueItem()],
          );
          setExistingItems(existingRecord.items || []);
          await productSearch.hydrateIds(
            (existingRecord.items || [])
              .map((item) => item.productId)
              .filter(Boolean),
          );

          setStockConditionFilter("good");
          if (existingRecord.sectorId) {
            await loadSectorSnapshot(existingRecord.sectorId, "good");
          }
        }
      } catch (loadError) {
        if (active) {
          setError(
            materialIssueService.getErrorMessage(
              loadError,
              "Failed to load the stock issue form.",
            ),
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadForm().catch(() => undefined);

    return () => {
      active = false;
    };
  }, [canSubmit, id, isEditMode]);

  useEffect(() => {
    loadSectorSnapshot(form.sectorId).catch(() => undefined);
  }, [form.sectorId, stockConditionFilter]);

  const conditionAvailableByProductId = useMemo(() => {
    return sourceStock.reduce((map, item) => {
      const key = String(item.productId);
      map[key] = (map[key] || 0) + getIssuableQty(item);
      return map;
    }, {});
  }, [sourceStock]);

  const unitByProductId = useMemo(() => {
    return sourceStock.reduce((map, item) => {
      const key = String(item.productId);
      if (!map[key] && item.unit) map[key] = item.unit;
      return map;
    }, {});
  }, [sourceStock]);

  const [productCatalog, setProductCatalog] = useState([]); // raw products, fetched once

  useEffect(() => {
    let active = true;
    setIsProductsLoading(true);
    productService
      .getSelector({ limit: 10000 })
      .then((res) => {
        if (!active) return;
        setProductCatalog(Array.isArray(res) ? res : res?.data || []);
      })
      .catch(() => {
        if (active) setProductCatalog([]);
      })
      .finally(() => {
        if (active) setIsProductsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Personal products (isPersonal) can only be issued employee-wise.
  const personalProductIds = useMemo(
    () =>
      new Set(
        productCatalog
          .filter(
            (p) =>
              p?.isPersonal === true ||
              p?.isPersonal === 1 ||
              p?.isPersonal === "1",
          )
          .map((p) => String(p.id)),
      ),
    [productCatalog],
  );
  const personalRestricted =
    Boolean(form.issueType) && form.issueType !== "employee";
  const isBlockedPersonalProduct = (productId) =>
    personalRestricted && personalProductIds.has(String(productId));
  const notifyPersonalBlocked = () =>
    toast.error(
      "This is a personal product — it can only be issued employee-wise. Switch the issue type to Employee to issue it.",
    );
  const personalBtnCls = (productId) =>
    isBlockedPersonalProduct(productId)
      ? "opacity-50 cursor-not-allowed !bg-slate-400 hover:!bg-slate-400"
      : "";

  const conditionLabel = stockConditionFilter === "good" ? "Good" : "All";

  const formatProductOptionLabel = (option, { context }) => {
    const qty = Number(option.conditionQty ?? 0).toLocaleString();
    const unit = option.unit ?? "Pcs";
    const marker = option.isPersonalBlocked
      ? "Personal · Employee only"
      : `${option.conditionLabel}: ${qty} ${unit}`;

    if (context === "value") {
      return (
        <div className="flex w-full items-center justify-between gap-2 overflow-hidden">
          <span className="truncate font-bold text-green-600 dark:text-green-400">
            {option.label}
          </span>
          <span className="shrink-0 font-bold text-emerald-600 dark:text-amber-400">
            {marker}
          </span>
        </div>
      );
    }

    return (
      <div className="flex w-full items-center justify-between gap-2">
        <span className="font-bold text-green-600 dark:text-green-400">
          {option.label}
        </span>
        <span className="shrink-0 font-bold text-emerald-600 dark:text-amber-400">
          {marker}
        </span>
      </div>
    );
  };

  const allProductOptions = useMemo(() => {
    return productCatalog.map((prod) => {
      const baseLabel = formatProductDisplayName(prod);
      const key = String(prod.id);
      const availableQty = conditionAvailableByProductId[key] ?? 0;
      const unit = unitByProductId[key] || prod?.unit?.name || "Pcs";

      return {
        value: key,
        label: baseLabel,
        conditionLabel: conditionLabel,
        isPersonalBlocked: personalRestricted && personalProductIds.has(key),
        isDisabled: personalRestricted && personalProductIds.has(key),
        conditionQty: availableQty,
        unit,
        raw: prod,
      };
    });
  }, [
    productCatalog,
    conditionAvailableByProductId,
    unitByProductId,
    conditionLabel,
    personalRestricted,
    personalProductIds,
  ]);

  const handleQuickIssue = () => {
    if (!selectedProductId) return;

    if (isBlockedPersonalProduct(selectedProductId)) {
      toast.error(
        "This is a personal product — it can only be issued employee-wise.",
      );
      return;
    }

    const batchItems = sourceStock.filter(
      (entry) => String(entry.productId) === selectedProductId,
    );

    if (batchItems.length === 0) {
      toast.error("No stock found for this product in the selected sector.");
      return;
    }

    addProductFifoFromGroup(batchItems);

    setSelectedProductId("");
  };

  const sectorInitializedRef = useRef(false);
  const previousSectorIdRef = useRef(form.sectorId);

  const sourceStockByProductId = useMemo(
    () =>
      sourceStock.reduce((map, entry) => {
        map[String(entry.productId)] = entry;
        return map;
      }, {}),
    [sourceStock],
  );

  const sourceStockByStockId = useMemo(
    () =>
      sourceStock.reduce((map, entry) => {
        const key = getBatchKey(entry);
        if (key != null) {
          map[key] = entry;
        }
        return map;
      }, {}),
    [sourceStock],
  );

  const totalIssuableByProductId = useMemo(
    () =>
      sourceStock.reduce((map, entry) => {
        const key = String(entry.productId);
        map[key] = (map[key] || 0) + getIssuableQty(entry);
        return map;
      }, {}),
    [sourceStock],
  );

  useEffect(() => {
    if (loading) return;

    if (!sectorInitializedRef.current) {
      sectorInitializedRef.current = true;
      previousSectorIdRef.current = form.sectorId;
      return;
    }

    if (previousSectorIdRef.current === form.sectorId) return;

    if (String(stockSectorId) !== String(form.sectorId)) return;

    previousSectorIdRef.current = form.sectorId;

    setItems((current) => {
      const retained = current.filter((item) => {
        if (!item.productId) return true;

        if (item.batchKey) {
          return Boolean(sourceStockByStockId[item.batchKey]);
        }
        return Boolean(sourceStockByProductId[String(item.productId)]);
      });

      if (retained.length !== current.length) {
        toast.info(
          "Removed issue line(s) for batches not available in the newly selected sector.",
        );
      }

      return retained.length ? retained : [createStockIssueItem()];
    });
  }, [
    form.sectorId,
    stockSectorId,
    sourceStockByProductId,
    sourceStockByStockId,
    loading,
  ]);

  const filteredSectors = useMemo(() => allSectorsForForms(sectors), [sectors]);

  const sectorOptions = useMemo(
    () => filteredSectors.map((sector) => buildSectorOption(sector)),
    [filteredSectors],
  );

  const departmentOptions = useMemo(
    () =>
      departments.map((dept) => ({
        value: String(dept.id),
        label: dept.name,
      })),
    [departments],
  );

  const projectOptions = useMemo(
    () =>
      projects
        .filter((project) => {
          if (!form.sectorId) return true;
          const projectSectorId = String(
            project.sectorId || project.sector?.id || "",
          );
          return !projectSectorId || projectSectorId === String(form.sectorId);
        })
        .map((project) => buildProjectOption(project)),
    [projects, form.sectorId],
  );

  const { employeesData, fetchData: fetchGlobalData } = useGlobalData();

  useEffect(() => {
    fetchGlobalData("employees");
  }, [fetchGlobalData]);

  // HRM's sectorId numbering is unrelated to our local SCM sectorId, so we
  // can't filter employees by id — resolve the SCM sector's NAME instead
  // and match on that (exact, case-insensitive — same comparison
  // EmployeeSyncService::fetchGroupedBySector() already does server-side).
  const currentSectorName = useMemo(() => {
    const sector = filteredSectors.find(
      (s) => String(s.id) === String(form.sectorId),
    );
    return sector?.name || sector?.sectorName || "";
  }, [filteredSectors, form.sectorId]);

  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [employeeLoading, setEmployeeLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setEmployeeLoading(true);

    // Use employeesData from GlobalDataContext (loaded via sales-employees-flat)
    // instead of the broken HRM join in getBySector — avoids a second HRM call
    // and the hrm_employee_id → local id join mismatch. employeesData lacks
    // sector info (salesEmployeesFlat hardcodes sectorName = null), so show
    // all employees regardless of sector filter.
    const allEmployees = Array.isArray(employeesData) ? employeesData : [];

    const options = allEmployees.map((emp) => ({
      value: String(emp.value ?? emp.employeeId ?? emp.id),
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
      setEmployeeLoading(false);
    }

    return () => {
      active = false;
    };
  }, [employeesData]);

  // Approved employees of the selected sector via EmployeeService.getBySector().
  // null = no sector selected (show everyone).
  const [sectorEmployeeKeys, setSectorEmployeeKeys] = useState(null);
  const [sectorEmployeesLoading, setSectorEmployeesLoading] = useState(false);

  useEffect(() => {
    if (!form.sectorId || !currentSectorName) {
      setSectorEmployeeKeys(null);
      setSectorEmployeesLoading(false);
      return undefined;
    }

    let active = true;
    setSectorEmployeesLoading(true);

    employeeService
      .getBySector(currentSectorName)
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
  }, [form.sectorId, currentSectorName]);

  // Target Employee options: everyone, or only the selected sector's approved
  // employees. An already-selected employee (e.g. when editing an existing
  // issue) is always kept so the saved value never disappears.
  const visibleEmployeeOptions = useMemo(() => {
    if (!sectorEmployeeKeys) return employeeOptions;
    return employeeOptions
      .filter(
        (option) =>
          String(option.value) === String(form.issueTypeId) ||
          (option.matchKeys || []).some((key) => sectorEmployeeKeys.has(key)),
      )
      .map((option) =>
        option.label.includes(` - ${currentSectorName}`)
          ? option
          : { ...option, label: `${option.label} - ${currentSectorName}` },
      );
  }, [
    employeeOptions,
    sectorEmployeeKeys,
    currentSectorName,
    form.issueTypeId,
  ]);

  // When the user switches sector, drop a previously picked employee so it
  // can't silently stay outside the new sector. Skips the initial load
  // (previous sector empty) so editing an existing issue isn't affected.
  const prevEmployeeSectorRef = useRef(form.sectorId);
  useEffect(() => {
    const prev = prevEmployeeSectorRef.current;
    prevEmployeeSectorRef.current = form.sectorId;
    if (!prev || String(prev) === String(form.sectorId)) return;
    if (form.issueType !== "employee" || !form.issueTypeId) return;
    setForm((current) =>
      current.issueType === "employee"
        ? { ...current, issueTypeId: "", employeeId: "" }
        : current,
    );
  }, [form.sectorId]);

  // Raw vehicle records (kept as-is so we can filter by sector below,
  // whatever shape the sectorId field comes back in).
  const [vehicles, setVehicles] = useState([]);

  useEffect(() => {
    let active = true;

    const loadVehicles = async () => {
      try {
        // Ask the API to scope the list to the current sector when we can;
        // we still filter client-side below as a safety net.
        const data = await transportService.getVehicleActiveList(
          form.sectorId ? { sectorId: form.sectorId } : undefined,
        );
        if (active) setVehicles(Array.isArray(data) ? data : data?.data || []);
      } catch {
        if (active) setVehicles([]);
      }
    };

    loadVehicles();
    return () => {
      active = false;
    };
  }, [form.sectorId]);

  // Sector-filtered vehicle options. Falls back to showing everything the
  // API returned if a vehicle record doesn't carry sector info, so this
  // never hides vehicles we simply can't identify a sector for.
  const vehicleOptions = useMemo(() => {
    if (!form.sectorId) return vehicles;

    return vehicles.filter((vehicle) => {
      const vehicleSectorId =
        vehicle.sectorId ?? vehicle.sector_id ?? vehicle.sector?.id ?? null;
      if (vehicleSectorId == null) return true;
      return String(vehicleSectorId) === String(form.sectorId);
    });
  }, [vehicles, form.sectorId]);

  // If the sector changes and the currently selected vehicle isn't in the
  // filtered list anymore, clear it (and anything derived from it) instead
  // of leaving a stale, invisible selection behind.
  useEffect(() => {
    if (form.issueType !== "vehicle" || !form.vehicleId) return;
    const stillValid = vehicleOptions.some(
      (option) => String(option.value) === String(form.vehicleId),
    );
    if (!stillValid) {
      setForm((current) => ({
        ...current,
        vehicleId: "",
        issueTypeId: "",
        requestIds: [],
        quarantineEntryIds: [],
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.sectorId]);

  const [driverOptions, setDriverOptions] = useState([]);
  const [mechanicOptions, setMechanicOptions] = useState([]);
  const [problemTypeOptions, setProblemTypeOptions] = useState([]);

  const [vehicleRequestRecords, setVehicleRequestRecords] = useState([]);
  const [vehicleRequestsLoading, setVehicleRequestsLoading] = useState(false);

  const vehicleRequestOptions = useMemo(
    () =>
      vehicleRequestRecords.map((req) => {
        const hasRemainingQty = (req.items || []).some((item) => {
          const requested = Number(item.requestedQty || 0);
          const issued = Number(item.issuedQty || 0);
          return requested - issued > 0;
        });
        return {
          value: String(req.id),
          label:
            (req.requestNo || req.code || `Request ${req.id}`) +
            (hasRemainingQty ? "" : " (Fulfilled)"),
        };
      }),
    [vehicleRequestRecords],
  );

  const [vehicleQuarantineRecords, setVehicleQuarantineRecords] = useState([]);
  const [vehicleQuarantineLoading, setVehicleQuarantineLoading] =
    useState(false);

  const vehicleQuarantineOptions = useMemo(
    () =>
      vehicleQuarantineRecords.map((entry) => {
        const itemCount = entry.items?.length || 0;
        return {
          value: String(entry.id),
          label: `${entry.entryNo || entry.code || `QRN-${entry.id}`} (${itemCount} item${itemCount === 1 ? "" : "s"})`,
        };
      }),
    [vehicleQuarantineRecords],
  );

  useEffect(() => {
    if (form.issueType !== "vehicle") return;
    if (
      driverOptions.length ||
      mechanicOptions.length ||
      problemTypeOptions.length
    )
      return;

    const loadVehicleWiseOptions = async () => {
      try {
        const [drivers, mechanics, problemTypes] = await Promise.all([
          transportService.getDriverList(),
          transportService.getMechanicList(),
          transportService.getIssueTypeList(),
        ]);
        setDriverOptions(drivers);
        setMechanicOptions(mechanics);
        setProblemTypeOptions(problemTypes);
      } catch {
        setDriverOptions([]);
        setMechanicOptions([]);
        setProblemTypeOptions([]);
      }
    };

    loadVehicleWiseOptions();
  }, [form.issueType]);

  useEffect(() => {
    if (form.issueType !== "vehicle" || !form.vehicleId) {
      setVehicleQuarantineRecords([]);
      return;
    }

    let active = true;
    setVehicleQuarantineLoading(true);

    // form.vehicleId is the EXTERNAL transport-API id. QuarantineEntry.sourceId
    // stores the LOCAL vehicles.id instead (see TransportVehicleEnsureService),
    // so the backend resolves externalTransportId -> local id (scoped by the
    // company the given sectorId belongs to) before filtering. We only need
    // to guard status client-side now.
    quarantineService
      .getAll({
        source: "vehicle",
        sourceId: form.vehicleId,
        sectorId: form.sectorId,
        withItems: true,
        excludeTransferred: true,
        limit: 1000,
      })
      .then((response) => {
        if (!active) return;
        // quarantineService.getAll() returns { items, meta } via
        // unwrapPaginatedItems() — NOT { data, meta } — so read .items.
        const list = Array.isArray(response)
          ? response
          : response?.items || response?.data || [];

        // Cancelled/closed entries are done — nothing left to draw against.
        const ISSUABLE_QUARANTINE_STATUSES = [
          "pending_review",
          "under_review",
          "decided",
        ];
        const scoped = list.filter((entry) => {
          if (entry.source !== "vehicle") return false;
          if (!ISSUABLE_QUARANTINE_STATUSES.includes(entry.status))
            return false;
          return true;
        });
        setVehicleQuarantineRecords(scoped);
      })
      .catch(() => {
        if (active) setVehicleQuarantineRecords([]);
      })
      .finally(() => {
        if (active) setVehicleQuarantineLoading(false);
      });

    return () => {
      active = false;
    };
  }, [form.issueType, form.vehicleId, form.sectorId]);

  // Once a target vehicle is chosen, pull the product requests
  useEffect(() => {
    if (form.issueType !== "vehicle" || !form.vehicleId) {
      setVehicleRequestRecords([]);
      return;
    }

    let active = true;
    setVehicleRequestsLoading(true);

    productRequestService
      .getSelector({ vehicleId: form.vehicleId, limit: 1000, excludeIssued: 1 })
      .then((response) => {
        if (!active) return;
        const list = Array.isArray(response) ? response : response?.data || [];

        // only keep requests that have vehicleId matching the selected vehicle
        const ISSUABLE_REQUEST_STATUSES = [
          "transfer",
          "partially_fulfilled",
          "fulfilled",
        ];

        const ISSUABLE_REQUEST_TYPES = [
          "transfer",
          "vehicle_maintenance",
          "transport",
        ];
        const scoped = list.filter((req) => {
          if (
            req.vehicleId == null ||
            String(req.vehicleId) !== String(form.vehicleId)
          ) {
            return false;
          }

          if (!ISSUABLE_REQUEST_STATUSES.includes(req.status)) {
            return false;
          }
          if (!ISSUABLE_REQUEST_TYPES.includes(req.requestType)) {
            return false;
          }
          return true;
        });
        setVehicleRequestRecords(scoped);
      })
      .catch(() => {
        if (active) setVehicleRequestRecords([]);
      })
      .finally(() => {
        if (active) setVehicleRequestsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [form.issueType, form.vehicleId]);

  const [flockOptions, setFlockOptions] = useState([]);
  const flockService = new FlockService();
  useEffect(() => {
    let active = true;

    const loadFlocks = async () => {
      try {
        const result = await flockService.getFlocks({ perPage: 500 });
        const rows = result?.data || [];
        if (!active) return;
        setFlockOptions(
          rows.map((flock) => ({
            value: String(flock.id),
            label: `${flock.flockName}${flock.flockType ? ` (${flock.flockType}${flock.breed ? `, ${flock.breed}` : ""})` : ""}`,
            sectorId: flock.sector?.id,
          })),
        );
      } catch (err) {
        if (active) setFlockOptions([]);
      }
    };

    loadFlocks();

    return () => {
      active = false;
    };
  }, []);

  // Sector-scoped flock list: a flock with no sectorId on record is kept
  // (can't be excluded on missing data), everything else must match the
  // currently selected Source Issuing Sector.
  const filteredFlockOptions = useMemo(() => {
    if (!form.sectorId) return flockOptions;

    return flockOptions.filter(
      (option) =>
        !option.sectorId || String(option.sectorId) === String(form.sectorId),
    );
  }, [flockOptions, form.sectorId]);

  // If the sector changes out from under an already-selected flock (same
  // pattern as the project-sector guard above), drop the now-invalid
  // selection instead of silently keeping a flock outside the new sector.
  useEffect(() => {
    if (form.issueType !== "flock") return;
    if (!form.sectorId || !form.issueTypeId) return;

    const selectedFlock = flockOptions.find(
      (option) => option.value === String(form.issueTypeId),
    );

    if (
      selectedFlock?.sectorId &&
      String(selectedFlock.sectorId) !== String(form.sectorId)
    ) {
      setForm((current) => ({ ...current, issueTypeId: "" }));
    }
  }, [form.sectorId, form.issueTypeId, form.issueType, flockOptions]);

  // const flockOptions = useMemo(
  //   () => flocks.map((flock) => buildGeneralOption(flock)),
  //   [flocks],
  // );

  // const employeeOptions = useMemo(
  //   () => employees.map((emp) => buildGeneralOption(emp)),
  //   [employees],
  // );

  useEffect(() => {
    if (form.issueType !== "project") return;
    if (!form.sectorId || !form.projectId) return;

    const selectedProject = projects.find(
      (project) => String(project.id) === String(form.projectId),
    );

    const projectSectorId = String(
      selectedProject?.sectorId || selectedProject?.sector?.id || "",
    );

    if (projectSectorId && projectSectorId !== String(form.sectorId)) {
      setForm((current) => ({ ...current, projectId: "" }));
    }
  }, [form.sectorId, form.projectId, form.issueType, projects]);

  useEffect(() => {
    if (form.issueType === "sector" && form.sectorId) {
      setForm((current) => ({
        ...current,
        issueTypeId: String(form.sectorId),
      }));
    }
  }, [form.sectorId, form.issueType]);

  function updateCategoryFilter(category, key, value) {
    setCategoryFilters((prev) => ({
      ...prev,
      [category]: {
        ...prev[category],
        [key]: value,
      },
    }));
  }

  const sectorName = useMemo(
    () =>
      sectorOptions.find((entry) => entry.value === form.sectorId)?.label ||
      sectors.find((sector) => String(sector.id) === String(form.sectorId))
        ?.name ||
      "Sector pending",
    [form.sectorId, sectorOptions, sectors],
  );

  // Plain-text sector name for places (like the Issue History subtitle)
  // that interpolate into a template string — `sectorName` above can
  // resolve to a JSX node (buildSectorOption's badge layout), which
  // stringifies to "[object Object]" if dropped into a template literal.
  const sectorPlainName = useMemo(
    () =>
      sectors.find((sector) => String(sector.id) === String(form.sectorId))
        ?.name ||
      sectorOptions.find((entry) => entry.value === form.sectorId)
        ?.searchLabel ||
      "",
    [form.sectorId, sectorOptions, sectors],
  );

  const validItemCount = useMemo(
    () =>
      items.filter((item) => item.productId && Number(item.requestedQty) > 0)
        .length,
    [items],
  );

  const totalRequestedQty = useMemo(
    () =>
      items
        .filter((item) => item.productId)
        .reduce((sum, item) => sum + Number(item.requestedQty || 0), 0),
    [items],
  );

  // Mirrors the per-row stock check rendered in the Issue Lines table:
  // any line that's out of stock, or asking for more than is actually on
  // hand, blocks submission (shown with a red border in the table).
  const hasBlockingStockIssues = useMemo(() => {
    return items
      .filter((item) => item.productId)
      .some((item) => {
        const stockEntry = item.batchKey
          ? sourceStockByStockId[item.batchKey]
          : sourceStockByProductId[String(item.productId)];
        const isAutoFifo = item.sourceMode === "auto_fifo";
        const baseAvailableQty = isAutoFifo
          ? totalIssuableByProductId[String(item.productId)] || 0
          : stockEntry
            ? getIssuableQty(stockEntry)
            : 0;
        const maxAvailableQty = maxOperationalQtyFromBaseStock(
          baseAvailableQty,
          item.conversionFactor ?? 1,
        );
        const typedQty = Number(item.requestedQty) || 0;
        const outOfStock = maxAvailableQty <= 0;
        const shortOnStock = !outOfStock && typedQty > maxAvailableQty;
        return outOfStock || shortOnStock;
      });
  }, [
    items,
    sourceStockByStockId,
    sourceStockByProductId,
    totalIssuableByProductId,
  ]);

  const issueTypeOptions = useMemo(
    () => [
      { value: "sector", label: "Sector Wise" },
      // { value: "department", label: "Department Wise" },
      { value: "employee", label: "Employee Wise" },
      { value: "vehicle", label: "Vehicle Wise" },
      { value: "project", label: "Project Wise" },
      { value: "flock", label: "Flock Wise" },
    ],
    [],
  );

  // ---------------------------------------------------------------------
  // ISSUE HISTORY — replaces the old Company/Source Route/Issue Lines/
  // Requested Qty summary cards with a small tabbed "last 10 issues" panel:
  // Sector Wise (scoped to the selected Source Issuing Sector), Issue Type
  // Wise (scoped to the selected Issue Type + its target, e.g. flock/
  // department/project/employee/vehicle), and Product Wise (scoped to
  // whichever product is currently highlighted in the sector stock
  // snapshot, falling back to the first product already added as a line).
  // ---------------------------------------------------------------------
  const issueTypeIdParamMap = {
    sector: "sectorId",
    // department: "departmentId",
    project: "projectId",
    flock: "flockId",
    employee: "employeeId",
    vehicle: "vehicleId",
  };

  const issueHistoryProductId = useMemo(() => {
    if (selectedProductId) return selectedProductId;
    return items.find((item) => item.productId)?.productId || "";
  }, [selectedProductId, items]);

  const issueHistoryProductName = useMemo(() => {
    if (!issueHistoryProductId) return "";
    const match =
      allProductOptions.find(
        (option) => option.value === String(issueHistoryProductId),
      ) || products.find((p) => String(p.id) === String(issueHistoryProductId));
    return match?.label || match?.name || match?.productName || "";
  }, [issueHistoryProductId, allProductOptions, products]);

  const issueTypeLabel =
    issueTypeOptions.find((option) => option.value === form.issueType)?.label ||
    form.issueType;

  const [sectorHistory, setSectorHistory] = useState({
    loading: false,
    records: [],
  });
  const [typeHistory, setTypeHistory] = useState({
    loading: false,
    records: [],
  });
  const [productHistory, setProductHistory] = useState({
    loading: false,
    records: [],
  });

  // Three independent "last 10" lookups, one per column — each fires only
  // once its own scoping value is present, and clears itself when that
  // value goes away (e.g. sector deselected).
  useEffect(() => {
    let active = true;
    if (!form.sectorId) {
      setSectorHistory({ loading: false, records: [] });
      return undefined;
    }
    setSectorHistory((current) => ({ ...current, loading: true }));
    materialIssueService
      .getAll({ limit: 10, sectorId: form.sectorId })
      .then((result) => {
        if (active)
          setSectorHistory({ loading: false, records: result?.items || [] });
      })
      .catch(() => {
        if (active) setSectorHistory({ loading: false, records: [] });
      });
    return () => {
      active = false;
    };
  }, [form.sectorId]);

  useEffect(() => {
    let active = true;
    if (!form.issueType) {
      setTypeHistory({ loading: false, records: [] });
      return undefined;
    }
    const params = { limit: 10, issueType: form.issueType };
    const idParam = issueTypeIdParamMap[form.issueType];
    if (idParam && form.issueTypeId) {
      params[idParam] = form.issueTypeId;
    }
    setTypeHistory((current) => ({ ...current, loading: true }));
    materialIssueService
      .getAll(params)
      .then((result) => {
        if (active)
          setTypeHistory({ loading: false, records: result?.items || [] });
      })
      .catch(() => {
        if (active) setTypeHistory({ loading: false, records: [] });
      });
    return () => {
      active = false;
    };
  }, [form.issueType, form.issueTypeId]);

  useEffect(() => {
    let active = true;
    if (!issueHistoryProductId) {
      setProductHistory({ loading: false, records: [] });
      return undefined;
    }
    setProductHistory((current) => ({ ...current, loading: true }));
    materialIssueService
      .getAll({ limit: 10, productId: issueHistoryProductId })
      .then((result) => {
        if (active)
          setProductHistory({ loading: false, records: result?.items || [] });
      })
      .catch(() => {
        if (active) setProductHistory({ loading: false, records: [] });
      });
    return () => {
      active = false;
    };
  }, [issueHistoryProductId]);

  const groupedStock = useMemo(() => {
    return sourceStock.reduce((acc, item) => {
      const category =
        item.categoryName || item.category?.name || "Uncategorized";

      if (!acc[category]) {
        acc[category] = [];
      }

      acc[category].push(item);

      return acc;
    }, {});
  }, [sourceStock]);

  const [expandedCategories, setExpandedCategories] = useState({});

  const toggleCategory = (category) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  };

  const [expandedBatches, setExpandedBatches] = useState({});

  const toggleBatch = (prodId) => {
    setExpandedBatches((prev) => ({
      ...prev,
      [prodId]: !prev[prodId],
    }));
  };

  function handleIssueTypeChange(event) {
    const selectedType = event.target.value;

    // Personal products are employee-wise only: drop them when switching away.
    if (selectedType && selectedType !== "employee") {
      const hasPersonalLine = items.some(
        (item) =>
          item.productId && personalProductIds.has(String(item.productId)),
      );
      if (hasPersonalLine) {
        setItems((current) => {
          const kept = current.filter(
            (item) =>
              !(
                item.productId && personalProductIds.has(String(item.productId))
              ),
          );
          return kept.length ? kept : [createStockIssueItem()];
        });
        toast.info(
          "Personal products were removed — they can only be issued employee-wise.",
        );
      }
    }

    setForm((current) => {
      let initialIssueTypeId = "";

      if (selectedType === "sector" && current.sectorId) {
        initialIssueTypeId = String(current.sectorId);
      }

      return {
        ...current,
        issueType: selectedType,
        destinationCondition:
          selectedType === "sector" ? "used" : current.destinationCondition,
        // issueTypeId: initialIssueTypeId,
        issueTypeId:
          selectedType === "employee"
            ? current.employeeId || current.issueTypeId
            : current.issueTypeId,
        // departmentId: selectedType === "department" ? initialIssueTypeId : "",
        projectId: selectedType === "project" ? initialIssueTypeId : "",
        flockId: selectedType === "flock" ? initialIssueTypeId : "",
        vehicleId: selectedType === "vehicle" ? initialIssueTypeId : "",
        employeeId: selectedType === "employee" ? initialIssueTypeId : "",
        driverId: selectedType === "vehicle" ? current.driverId : "",
        mechanicId: selectedType === "vehicle" ? current.mechanicId : "",
        oddoMeter: selectedType === "vehicle" ? current.oddoMeter : "",
        problemType: selectedType === "vehicle" ? current.problemType : [],
        requestIds: selectedType === "vehicle" ? current.requestIds : [],
        remarks:
          existingRecord?.remarks ||
          existingRecord?.note ||
          existingRecord?.notes ||
          "",
      };
    });
  }
  function setFormValue(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function handleDynamicTypeSelection(val) {
    setForm((current) => ({
      ...current,
      issueTypeId: val,
      // departmentId: current.issueType === "department" ? val : "",
      projectId: current.issueType === "project" ? val : "",
      flockId: current.issueType === "flock" ? val : "",
      vehicleId: current.issueType === "vehicle" ? val : "",
      employeeId: current.issueType === "employee" ? val : "",
      requestIds:
        current.issueType === "vehicle" && current.vehicleId !== val
          ? []
          : current.requestIds,
    }));
  }

  function toggleMultiSelectValue(key, value) {
    setForm((current) => {
      const list = Array.isArray(current[key]) ? current[key] : [];
      const exists = list.includes(value);
      return {
        ...current,
        [key]: exists
          ? list.filter((entry) => entry !== value)
          : [...list, value],
      };
    });
  }

  // NOTE: identify the line by clientKey, not by array index. The Issue
  // Lines table renders `items.filter(item => item.productId).map(...)`,
  // so the `index` a row receives is its position in that FILTERED list,
  // not its real position in `items` (e.g. a blank draft line with no
  // productId can sit ahead of it in the real array and throw indices off
  // by one). Matching on clientKey mirrors the remove-line handler below,
  // which was already written this way.
  function updateLine(clientKey, key, value) {
    setItems((current) =>
      current.map((item) =>
        item.clientKey === clientKey ? { ...item, [key]: value } : item,
      ),
    );
  }

  // Duplicate serials typed on an issue line come back from the save
  // response as resolutions ({ submitted, assigned }). Toast each one
  // and rewrite the affected line's serial list to the versioned
  // values so the form reflects what was actually assigned.
  function applySerialResolutions(response) {
    const resolutions =
      response?.resolutions || response?.data?.resolutions || [];

    if (!Array.isArray(resolutions) || resolutions.length === 0) return;

    resolutions.forEach((resolution) => {
      toast.info(
        `Serial ${resolution.submitted} is already assigned. New serial ${resolution.assigned} has been assigned.`,
      );

      items.forEach((item) => {
        const serialNo = String(item.serialNo || "");
        const nextSerialNo = replaceSerialLine(
          serialNo,
          resolution.submitted,
          resolution.assigned,
        );

        if (nextSerialNo !== serialNo) {
          updateLine(item.clientKey, "serialNo", nextSerialNo);
        }
      });
    });
  }

  async function updateLineUom(clientKey, value) {
    const productId = items.find(
      (item) => item.clientKey === clientKey,
    )?.productId;
    let conversionFactor = 1;

    if (productId && value) {
      try {
        const options = await productService.getUnitOptions(productId, {
          usage: "issue",
        });
        const match = options.find((row) => String(row.id) === String(value));
        conversionFactor = Number(match?.conversionFactor ?? 1) || 1;
      } catch (error) {
        console.error("Failed to load UOM conversion factor:", error);
      }
    }

    setItems((current) =>
      current.map((item) =>
        item.clientKey === clientKey
          ? { ...item, uomId: value, conversionFactor }
          : item,
      ),
    );
  }

  function appendLine(prefill = {}) {
    setItems((current) => [...current, createStockIssueItem(prefill)]);
  }

  function addProductFromSnapshot(entry) {
    if (isBlockedPersonalProduct(entry?.productId)) {
      notifyPersonalBlocked();
      return;
    }
    const stockId = getStockRowId(entry);
    const batchKey = getBatchKey(entry);

    const issuableQty = getIssuableQty(entry);
    if (issuableQty <= 0) {
      toast.error(
        "This batch has no issuable stock (it's fully used or in quarantine).",
      );
      return;
    }

    if (entry.product) {
      productSearch.mergeRecords([entry.product]);
    } else if (entry.productId) {
      productSearch.hydrateIds([entry.productId]);
    }

    setItems((current) => {
      if (batchKey) {
        const alreadyAdded = current.some((item) => item.batchKey === batchKey);
        if (alreadyAdded) {
          toast.info("This batch is already on the issue lines.");
          return current;
        }
      }

      const payload = {
        productId: String(entry.productId),
        stockId: stockId != null ? String(stockId) : "",
        batchKey: batchKey || "",
        batchNo: entry.batchNo || "",
        lotNo: entry.lotNo || "",
        requestedQty: "",
        // Source stock is always good — used stock is custody-backed and
        // can never be picked for issue.
        stockCondition:
          entry.stockCondition && entry.stockCondition !== "used"
            ? entry.stockCondition
            : "good",
        ...normalizeUomFromApi(entry),
      };

      const next = [...current];
      const emptyIndex = next.findIndex((item) => !item.productId);

      if (emptyIndex >= 0) {
        next[emptyIndex] = { ...next[emptyIndex], ...payload };
        return next;
      }

      return [...next, createStockIssueItem(payload)];
    });
  }

  //  used fifo method to add product from group of batches for the same product

  function addProductFifoFromGroup(batchItems = []) {
    const primaryItem = batchItems[0];
    if (!primaryItem) return;

    if (isBlockedPersonalProduct(primaryItem.productId)) {
      toast.error(
        "This is a personal product — it can only be issued employee-wise.",
      );
      return;
    }

    const productId = String(primaryItem.productId);
    const totalIssuable = batchItems.reduce(
      (sum, entry) => sum + getIssuableQty(entry),
      0,
    );

    if (totalIssuable <= 0) {
      toast.error(
        "This product has no issuable stock across its batches (fully used or in quarantine).",
      );
      return;
    }

    if (primaryItem.product) {
      productSearch.mergeRecords([primaryItem.product]);
    } else if (productId) {
      productSearch.hydrateIds([productId]);
    }

    setItems((current) => {
      const alreadyAdded = current.some(
        (item) =>
          item.sourceMode === "auto_fifo" &&
          String(item.productId) === productId,
      );
      if (alreadyAdded) {
        toast.info("An  line for this product is already added.");
        return current;
      }

      const payload = {
        productId,
        stockId: "",
        batchKey: "",
        batchNo: "",
        lotNo: "",
        requestedQty: "",
        sourceMode: "auto_fifo",
        // Source stock is always good — used stock is custody-backed and
        // can never be picked for issue.
        stockCondition:
          primaryItem.stockCondition && primaryItem.stockCondition !== "used"
            ? primaryItem.stockCondition
            : "good",
        ...normalizeUomFromApi(primaryItem),
      };

      const next = [...current];
      const emptyIndex = next.findIndex((item) => !item.productId);

      if (emptyIndex >= 0) {
        next[emptyIndex] = { ...next[emptyIndex], ...payload };
        return next;
      }

      return [...next, createStockIssueItem(payload)];
    });
  }

  // Auto-fill issue lines from the items of each selected product request.
  // Every auto-added line is tagged with sourceRequestItemId so toggling a
  // request on/off only adds or removes the lines that came from it —
  // manually added lines are left untouched. Stock/batch is left for the
  // user (or auto-FIFO) to resolve, since the request only tells us what
  // product + quantity is needed, not which batch to draw from.
  useEffect(() => {
    if (form.issueType !== "vehicle") return;

    // Merge the selected requests' embedded products so the Issue Lines
    // table can resolve names immediately (same pattern as the quarantine
    // prefill below) instead of waiting for a manual sync.
    const requestProducts = [];
    form.requestIds.map(String).forEach((reqId) => {
      const request = vehicleRequestRecords.find(
        (req) => String(req.id) === reqId,
      );
      request?.items?.forEach((requestItem) => {
        if (requestItem.product) {
          requestProducts.push(requestItem.product);
        }
      });
    });
    if (requestProducts.length) {
      productSearch.mergeRecords(requestProducts);
    }

    setItems((current) => {
      const selectedIds = form.requestIds.map(String);

      const retained = current.filter((item) => {
        if (!item.sourceRequestItemId) return true;
        const [reqId] = item.sourceRequestItemId.split("-");
        return selectedIds.includes(reqId);
      });

      const existingKeys = new Set(
        retained.map((item) => item.sourceRequestItemId).filter(Boolean),
      );

      const additions = [];
      selectedIds.forEach((reqId) => {
        const request = vehicleRequestRecords.find(
          (req) => String(req.id) === reqId,
        );
        if (!request || !Array.isArray(request.items)) return;

        request.items.forEach((requestItem) => {
          const key = `${reqId}-${requestItem.id}`;
          if (existingKeys.has(key)) return;

          // Prefill with what's actually still outstanding on this line,
          // not the original requestedQty and not the API's `pendingQty`
          // (which comes back negative for issued items rather than 0).
          const isFulfilled = request.status === "fulfilled";

          const remainingQty = isFulfilled
            ? Number(requestItem.requestedQty || 0)
            : Math.max(
                Number(requestItem.requestedQty || 0) -
                  Number(requestItem.issuedQty || 0),
                0,
              );

          if (remainingQty <= 0) return;

          additions.push(
            createStockIssueItem({
              productId: String(requestItem.productId),
              requestedQty: String(remainingQty),
              sourceMode: "auto_fifo",
              sourceRequestItemId: key,
              // Ceiling for this line: you can issue less than what was
              // requested, but never more, regardless of stock on hand.
              requestCapQty: Number(remainingQty) || 0,
              ...normalizeUomFromApi(requestItem),
            }),
          );
        });
      });

      if (!additions.length && retained.length === current.length) {
        return current;
      }

      const result = [...retained, ...additions];
      return result.length ? result : [createStockIssueItem()];
    });
  }, [form.requestIds, vehicleRequestRecords, form.issueType]);

  // Auto-fill issue lines from the items of each selected quarantine
  // ("Recheck") entry — same add/remove-by-tag pattern as the request
  // prefill above, keyed on sourceQuarantineItemId.
  useEffect(() => {
    if (form.issueType !== "vehicle") return;

    // The line item only carries productId — without this merge, the
    // Issue Lines table can't resolve a name until the user manually hits
    // "refresh" (syncLinesSection), since `products` here is
    // productSearch.records, not the full catalog. Computed outside
    // setItems since mergeRecords is a side effect and the updater below
    // may run more than once per commit.
    const selectedIds = form.quarantineEntryIds.map(String);
    const productsToMerge = [];
    selectedIds.forEach((entryId) => {
      const entry = vehicleQuarantineRecords.find(
        (record) => String(record.id) === entryId,
      );
      entry?.items?.forEach((quarantineItem) => {
        if (quarantineItem.product) {
          productsToMerge.push(quarantineItem.product);
        }
      });
    });
    if (productsToMerge.length) {
      productSearch.mergeRecords(productsToMerge);
    }

    setItems((current) => {
      const selectedIds = form.quarantineEntryIds.map(String);

      const retained = current.filter((item) => {
        if (!item.sourceQuarantineItemId) return true;
        const [entryId] = item.sourceQuarantineItemId.split("-");
        return selectedIds.includes(entryId);
      });

      const existingKeys = new Set(
        retained.map((item) => item.sourceQuarantineItemId).filter(Boolean),
      );

      const additions = [];
      selectedIds.forEach((entryId) => {
        const entry = vehicleQuarantineRecords.find(
          (record) => String(record.id) === entryId,
        );
        if (!entry || !Array.isArray(entry.items)) return;

        entry.items.forEach((quarantineItem) => {
          const key = `${entryId}-${quarantineItem.id}`;
          if (existingKeys.has(key)) return;

          const qty = Number(quarantineItem.quantity || 0);
          if (qty <= 0) return;

          additions.push(
            createStockIssueItem({
              productId: String(quarantineItem.productId),
              requestedQty: String(qty),
              sourceMode: "auto_fifo",
              sourceQuarantineItemId: key,
              requestCapQty: qty,
              ...normalizeUomFromApi(quarantineItem),
            }),
          );
        });
      });

      if (!additions.length && retained.length === current.length) {
        return current;
      }

      const result = [...retained, ...additions];
      return result.length ? result : [createStockIssueItem()];
    });
  }, [form.quarantineEntryIds, vehicleQuarantineRecords, form.issueType]);

  async function syncContextSection() {
    setContextSyncing(true);
    setError("");

    try {
      const references = await loadReferenceData();
      setSectors(references.sectors);
      setProjects(references.projects);
      setFlocks(references.flocks);
      setEmployees(references.employees);
      toast.success("Issue context refreshed.");
    } catch (syncError) {
      const message = materialIssueService.getErrorMessage(
        syncError,
        "Failed to refresh issue context.",
      );
      setError(message);
      toast.error(message);
    } finally {
      setContextSyncing(false);
    }
  }

  async function syncLinesSection() {
    setLinesSyncing(true);
    setError("");

    try {
      const snapshot = form.sectorId
        ? await stockService.getCurrentSnapshot({
            sectorId: form.sectorId,
            stockPool: "available",
            stockCondition:
              stockConditionFilter !== "all" ? stockConditionFilter : undefined,
          })
        : [];
      setSourceStock(Array.isArray(snapshot) ? snapshot : []);
      await productSearch.hydrateIds(items.map((item) => item.productId));
      toast.success("Issue products and sector stock refreshed.");
    } catch (syncError) {
      const message = materialIssueService.getErrorMessage(
        syncError,
        "Failed to refresh issue lines.",
      );
      setError(message);
      toast.error(message);
    } finally {
      setLinesSyncing(false);
    }
  }

  async function handleSubmit() {
    if (!canSubmit) {
      toast.error(
        `You do not have permission to ${isEditMode ? "update" : "create"} stock issues.`,
      );
      return;
    }

    if (!user?.id) {
      toast.error(
        "The current user session is missing the id required for issue actions.",
      );
      return;
    }

    if (hasBlockingStockIssues) {
      toast.error(
        "One or more lines are out of stock or exceed what's available — fix the highlighted line(s) before issuing.",
      );
      return;
    }

    if (
      !form.sectorId ||
      !form.issueDate ||
      !form.issueType ||
      !form.issueTypeId
    ) {
      toast.error(
        "Please complete all required fields including target selection.",
      );
      return;
    }

    if (
      form.issueType === "sector" &&
      String(form.sectorId) !== String(form.issueTypeId)
    ) {
      toast.error(
        "Cross-sector issuing is not allowed. The target sector must match the issuing source sector.",
      );
      return;
    }
    if (form.issueType === "project" && form.projectId) {
      const selectedProject = projects.find(
        (p) => String(p.id) === String(form.projectId),
      );
      const projectSectorId = String(
        selectedProject?.sectorId || selectedProject?.sector?.id || "",
      );

      if (projectSectorId && projectSectorId !== String(form.sectorId)) {
        toast.error(
          "The selected project does not belong to the issuing sector.",
        );
        setForm((current) => ({ ...current, projectId: "" }));
        return;
      }
    }

    let freshSnapshot = sourceStock;
    if (form.sectorId) {
      try {
        const snapshot = await stockService.getCurrentSnapshot({
          sectorId: form.sectorId,
          stockPool: "available",
          stockCondition:
            stockConditionFilter !== "all" ? stockConditionFilter : undefined,
        });
        freshSnapshot = Array.isArray(snapshot) ? snapshot : [];
        setSourceStock(freshSnapshot);
        setStockSectorId(String(form.sectorId));
      } catch {
        // If the refresh itself fails, fall back to whatever was already
        // loaded rather than blocking submission entirely.
      }
    }

    const freshStockByBatchKey = freshSnapshot.reduce((map, entry) => {
      const key = getBatchKey(entry);
      if (key != null) map[key] = entry;
      return map;
    }, {});

    const validItems = items
      .map((item) => ({
        ...item,
        productId: Number(item.productId),
        stockId: item.stockId ? Number(item.stockId) : null,
        requestedQty: Number(item.requestedQty),
        requestItemId: item.sourceRequestItemId
          ? Number(item.sourceRequestItemId.split("-")[1])
          : null,
      }))
      .filter((item) => item.productId && item.requestedQty > 0);

    // Serial-tracked products must have exactly one explicitly chosen/entered serial per unit.
    const serialProblem = validItems
      .map((item) => {
        const serialProduct =
          products.find((p) => String(p.id) === String(item.productId)) || {};
        if (!serialProduct.hasSerialTracking) return "";
        return issueSerialError({
          productName:
            serialProduct.name ||
            serialProduct.productName ||
            `Product ${item.productId}`,
          qty: item.requestedQty,
          serialAuto: item.serialAuto,
          serialNo: item.serialNo,
        });
      })
      .find(Boolean);

    if (serialProblem) {
      toast.error(serialProblem);
      return;
    }

    // For vehicle issues tied to product requests: don't allow issuing
    // until every line of every selected request is fully covered — no
    // partial issues against a request.
    if (form.issueType === "vehicle" && form.requestIds.length > 0) {
      const qtyBySourceKey = validItems.reduce((map, item) => {
        if (!item.sourceRequestItemId) return map;
        map[item.sourceRequestItemId] =
          (map[item.sourceRequestItemId] || 0) + item.requestedQty;
        return map;
      }, {});

      const shortfalls = [];
      form.requestIds.forEach((reqId) => {
        const request = vehicleRequestRecords.find(
          (req) => String(req.id) === String(reqId),
        );
        if (!request || !Array.isArray(request.items)) return;

        request.items.forEach((requestItem) => {
          const key = `${reqId}-${requestItem.id}`;
          // Same fix as the prefill above: derive what's actually still
          // required from requestedQty - issuedQty rather than the
          // unreliable `pendingQty` field, so a partially-issued line
          // isn't asked to cover its full original qty again.
          const required = Math.max(
            Number(requestItem.requestedQty || 0) -
              Number(requestItem.issuedQty || 0),
            0,
          );
          const covered = qtyBySourceKey[key] || 0;

          if (required > 0 && covered < required) {
            const productName =
              requestItem.product?.productName ||
              requestItem.product?.name ||
              `Product ${requestItem.productId}`;
            shortfalls.push(
              `${request.requestNo || `Request ${reqId}`} – ${productName}: needs ${required}, only ${covered} on this issue`,
            );
          }
        });
      });

      if (shortfalls.length > 0) {
        toast.error(
          `Every selected request must be fully covered before issuing — ${shortfalls.join("; ")}.`,
        );
        return;
      }
    }

    // Batch-accurate guard: block submission if any line asks for more than
    // its own selected batch actually has available (good, non-quarantine),
    // using the snapshot we just re-fetched above so this reflects live
    // stock, not whatever was on screen when the page first loaded.
    const freshTotalByProductId = freshSnapshot.reduce((map, entry) => {
      const key = String(entry.productId);
      map[key] = (map[key] || 0) + getIssuableQty(entry);
      return map;
    }, {});

    const overCapacityLines = validItems.filter((item) => {
      if (item.sourceMode === "auto_fifo") {
        const totalAvailable =
          freshTotalByProductId[String(item.productId)] || 0;
        return item.requestedQty > totalAvailable;
      }
      if (!item.batchKey) return false;
      const stockEntry = freshStockByBatchKey[item.batchKey];
      if (!stockEntry) return false;
      return item.requestedQty > getIssuableQty(stockEntry);
    });

    if (overCapacityLines.length > 0) {
      const product = (id) => products.find((p) => String(p.id) === String(id));
      const details = overCapacityLines
        .map((item) => {
          const name =
            product(item.productId)?.name ||
            product(item.productId)?.productName ||
            `Product ${item.productId}`;

          if (item.sourceMode === "auto_fifo") {
            const totalAvailable =
              freshTotalByProductId[String(item.productId)] || 0;
            return `${name} requested ${item.requestedQty}, only ${totalAvailable} available now across all batches`;
          }

          const stockEntry = freshStockByBatchKey[item.batchKey];
          return `${name}${item.batchNo || item.lotNo ? ` (Batch ${item.batchNo || item.lotNo})` : ""}: requested ${item.requestedQty}, only ${getIssuableQty(stockEntry)} available now`;
        })
        .join("; ");

      toast.error(
        `Stock changed since this page loaded — please adjust: ${details}`,
      );
      return;
    }

    if (
      !form.sectorId ||
      !form.issueDate ||
      !form.issueType ||
      !form.issueTypeId
    ) {
      toast.error(
        "Please complete all required fields including target selection.",
      );
      return;
    }

    if (validItems.length === 0) {
      toast.error("Add at least one issue line with a product and quantity.");
      return;
    }

    if (form.issueType !== "employee") {
      const personalLines = validItems.filter((item) =>
        personalProductIds.has(String(item.productId)),
      );
      if (personalLines.length > 0) {
        toast.error(
          "Personal products can only be issued employee-wise. Remove them or switch the issue type to Employee.",
        );
        return;
      }
    }

    setSaving(true);
    setError("");
    let createdIssueId = null;
    try {
      const payload = {
        sectorId: Number(form.sectorId),
        issueDate: form.issueDate,
        issueType: form.issueType,
        issueTypeId: Number(form.issueTypeId),
        // departmentId: form.departmentId ? Number(form.departmentId) : null,
        projectId: form.projectId ? Number(form.projectId) : null,
        flockId: form.flockId ? Number(form.flockId) : null,
        requestedBy:
          form.issueType === "employee"
            ? Number(form.issueTypeId)
            : Number(user.id),
        createdBy: Number(user.id),
        remarks: form.remarks || null,
        destinationCondition: form.issueType === "sector" ? "used" : null,
        ...(form.issueType === "vehicle"
          ? {
              driverId: form.driverId ? Number(form.driverId) : null,
              mechanicId: form.mechanicId ? Number(form.mechanicId) : null,
              oddoMeter: form.oddoMeter ? Number(form.oddoMeter) : null,
              problemType: form.problemType.length ? form.problemType : null,
              requestIds: form.requestIds.length
                ? form.requestIds.map(Number)
                : null,
              quarantineEntryIds: form.quarantineEntryIds.length
                ? form.quarantineEntryIds.map(Number)
                : null,
            }
          : {}),
      };

      const issue = isEditMode
        ? await materialIssueService.update(id, payload)
        : await materialIssueService.create(payload);

      if (!isEditMode) createdIssueId = issue.id;

      // Line-level duplicate-serial resolutions ride on the addItem /
      // updateItem responses inside syncItems; header-level ones (none in
      // practice today) ride on the issue itself.
      const syncResolutions = await materialIssueService.syncItems(
        issue.id,
        validItems,
        existingItems,
      );

      applySerialResolutions({
        resolutions: [
          ...(Array.isArray(issue?.resolutions) ? issue.resolutions : []),
          ...syncResolutions,
        ],
      });
      toast.success(`Stock issue ${isEditMode ? "updated" : "created"}.`);
      prefetchNavigate(`/stock-issues`, { source: "workflow-action" });
    } catch (saveError) {
      console.error(
        "Save failed:",
        saveError?.response?.status,
        saveError?.response?.data,
      );
      if (createdIssueId) {
        try {
          await materialIssueService.delete(createdIssueId);
        } catch (cleanupError) {
          console.error("Failed to roll back draft issue:", cleanupError);
        }
      }

      const message = materialIssueService.getErrorMessage(
        saveError,
        `Unable to ${isEditMode ? "update" : "create"} the stock issue.`,
      );
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    if (isEditMode) {
      // Re-pull the saved record instead of blanking out an existing one.
      setError("");
      navigate(0);
      return;
    }

    setForm(getInitialFormState());
    setItems([createStockIssueItem()]);
    setExistingItems([]);
    setCategoryFilters({});
    setExpandedCategories({});
    setExpandedBatches({});
    setSourceStock([]);
    setStockSectorId("");
    setStockConditionFilter("good");
    setError("");
  }

  if (!canSubmit) {
    return (
      <ScmAccessScopeNotice
        title={`Stock issue ${isEditMode ? "update" : "create"} not allowed`}
        message={`This account does not have stock-issue ${isEditMode ? "update" : "create"} permission, so the issue form is unavailable.`}
      />
    );
  }

  if (loading) {
    return (
      <div className="space-y-4 pb-24">
        <div className="h-12 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-700" />
        <div className="h-28 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700" />
        <div className="h-[520px] animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-28">
      <ScmPageHeader
        title={isEditMode ? "Update Stock Issue" : "Create Stock Issue"}
        backLink="/stock-issues"
      />

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          <Icon
            icon="heroicons:exclamation-triangle"
            className="mt-0.5 shrink-0 text-base"
          />
          <span>{error}</span>
        </div>
      )}

      <section className="grid gap-3 md:grid-cols-3">
        <IssueHistoryColumn
          title="Sector Issues"
          subtitle={
            form.sectorId
              ? `${sectorHistory.records.length} of last 10 · ${sectorPlainName}`
              : "Select a source sector"
          }
          tone="text-sky-500 dark:text-sky-400"
          loading={sectorHistory.loading}
          records={sectorHistory.records}
          emptyMessage={
            form.sectorId
              ? "No previous issues from this sector."
              : "Select a source sector to see its issue history."
          }
        />
        <IssueHistoryColumn
          title="Issue Type Issues"
          subtitle={
            form.issueType
              ? `${typeHistory.records.length} of last 10 · ${issueTypeLabel}`
              : "Select an issue type"
          }
          tone="text-fuchsia-500 dark:text-fuchsia-400"
          loading={typeHistory.loading}
          records={typeHistory.records}
          emptyMessage={
            form.issueType
              ? "No previous issues for this issue type."
              : "Select an issue type to see its history."
          }
        />
        <IssueHistoryColumn
          title="Product Issues"
          subtitle={
            issueHistoryProductId
              ? `${productHistory.records.length} of last 10${issueHistoryProductName ? ` · ${issueHistoryProductName}` : ""}`
              : "Pick a product below"
          }
          tone="text-emerald-500 dark:text-emerald-400"
          loading={productHistory.loading}
          records={productHistory.records}
          emptyMessage={
            issueHistoryProductId
              ? "No previous issues for this product."
              : "Pick a product to see its issue history."
          }
        />
      </section>

      <ScmDetailSection
        title="Issue Settings"
        onSync={syncContextSection}
        syncing={contextSyncing}
        syncDisabled={contextSyncing || saving}
        syncLabel="Sync issue settings"
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <FieldGroup label="Source Issuing Sector" required>
            <SearchableSelect
              options={sectorOptions}
              value={form.sectorId}
              onChange={(event) => setFormValue("sectorId", event.target.value)}
              placeholder="Select source sector"
              filterOption={(option, input) =>
                (option.data.searchLabel || "")
                  .toLowerCase()
                  .includes(input.toLowerCase())
              }
            />
          </FieldGroup>

          <FieldGroup label="Stock Condition" required>
            <SearchableSelect
              options={[
                // Only good stock is issuable — used stock is custodied and
                // must be returned to good before it can be issued again.
                { value: "good", label: "Good only" },
              ]}
              value={stockConditionFilter}
              onChange={(event) => setStockConditionFilter(event.target.value)}
              placeholder="Select stock condition"
            />
          </FieldGroup>

          <FieldGroup label="Issue Type" required>
            <SearchableSelect
              options={issueTypeOptions}
              value={form.issueType}
              onChange={handleIssueTypeChange}
              placeholder="Select issue type"
            />
          </FieldGroup>

          {form.issueType === "sector" && (
            <FieldGroup label=" Sector">
              <div className={READ_ONLY_CLASS}>{sectorName}</div>
            </FieldGroup>
          )}

          {/* {form.issueType === "department" && (
            <FieldGroup label="Target Department" required>
              <SearchableSelect
                options={departmentOptions}
                value={form.issueTypeId}
                onChange={(event) =>
                  handleDynamicTypeSelection(event.target.value)
                }
                placeholder="Select target department"
              />
            </FieldGroup>
          )} */}

          {form.issueType === "project" && (
            <FieldGroup label="Target Project" required>
              <SearchableSelect
                options={projectOptions}
                value={form.issueTypeId}
                onChange={(event) =>
                  handleDynamicTypeSelection(event.target.value)
                }
                placeholder="Select target project"
              />
            </FieldGroup>
          )}

          {form.issueType === "flock" && (
            <FieldGroup label="Target Flock" required>
              <SearchableSelect
                options={filteredFlockOptions}
                value={form.issueTypeId}
                onChange={(event) =>
                  handleDynamicTypeSelection(event.target.value)
                }
                placeholder="Select target flock"
              />
            </FieldGroup>
          )}

          {form.issueType === "employee" && (
            <FieldGroup label="Target Employee" required>
              <SearchableSelect
                options={visibleEmployeeOptions}
                value={form.issueTypeId}
                isLoading={employeeLoading || sectorEmployeesLoading}
                onChange={(event) =>
                  handleDynamicTypeSelection(event.target.value)
                }
                placeholder={
                  employeeLoading || sectorEmployeesLoading
                    ? "Loading employees…"
                    : "Select target employee"
                }
              />
            </FieldGroup>
          )}

          {/* {form.issueType === "employee" && (
            <FieldGroup label="Target Employee" required>
              <SearchableSelect
                options={employeeOptions}
                value={form.issueTypeId}
                onChange={(event) =>
                  handleDynamicTypeSelection(event.target.value)
                }
                placeholder="Select target employee"
              />
            </FieldGroup>
          )} */}
          {form.issueType === "vehicle" && (
            <FieldGroup label="Target Vehicle" required>
              <SearchableSelect
                options={vehicleOptions}
                value={form.issueTypeId}
                onChange={(event) =>
                  handleDynamicTypeSelection(event.target.value)
                }
                placeholder="Select target vehicle"
              />
            </FieldGroup>
          )}

          {form.issueType === "vehicle" && (
            <>
              <FieldGroup label="Driver">
                <SearchableSelect
                  options={driverOptions}
                  value={form.driverId}
                  onChange={(event) =>
                    setFormValue("driverId", event.target.value)
                  }
                  placeholder="Select driver"
                />
              </FieldGroup>

              <FieldGroup label="Mechanic">
                <SearchableSelect
                  options={mechanicOptions}
                  value={form.mechanicId}
                  onChange={(event) =>
                    setFormValue("mechanicId", event.target.value)
                  }
                  placeholder="Select mechanic"
                />
              </FieldGroup>

              <FieldGroup label="Odometer">
                <input
                  type="number"
                  min="0"
                  value={form.oddoMeter}
                  onChange={(event) =>
                    setFormValue("oddoMeter", event.target.value)
                  }
                  className={FORM_CONTROL_CLASS}
                  placeholder="Odometer reading"
                />
              </FieldGroup>

              <div className="md:col-span-2 xl:col-span-3">
                <FieldGroup label="Problem Type (select one or more)">
                  <MultiSelectDropdown
                    options={problemTypeOptions}
                    selected={form.problemType}
                    onChange={(values) => setFormValue("problemType", values)}
                    placeholder="Select problem type(s)"
                    loading={problemTypeOptions.length === 0}
                    emptyMessage="No problem types available."
                  />
                </FieldGroup>
              </div>

              <div className="md:col-span-2 xl:col-span-3">
                <FieldGroup label="Requests Against This Vehicle (select one or more)">
                  {!form.vehicleId ? (
                    <div className="text-xs text-slate-400">
                      Select a target vehicle to see its requests.
                    </div>
                  ) : form.quarantineEntryIds.length > 0 ? (
                    <div className="text-xs text-slate-400">
                      Clear the quarantine selection below to issue against a
                      request instead.
                    </div>
                  ) : (
                    <MultiSelectDropdown
                      options={vehicleRequestOptions}
                      selected={form.requestIds}
                      onChange={(values) => setFormValue("requestIds", values)}
                      placeholder="Select request(s)"
                      loading={vehicleRequestsLoading}
                      emptyMessage="No requests found for this vehicle."
                    />
                  )}
                </FieldGroup>
              </div>

              <div className="md:col-span-2 xl:col-span-3">
                <FieldGroup label="Recheck Against This Vehicle (select one or more)">
                  {!form.vehicleId ? (
                    <div className="text-xs text-slate-400">
                      Select a target vehicle to see its quarantine entries.
                    </div>
                  ) : form.requestIds.length > 0 ? (
                    <div className="text-xs text-slate-400">
                      Clear the request selection above to issue against
                      quarantine instead.
                    </div>
                  ) : (
                    <MultiSelectDropdown
                      options={vehicleQuarantineOptions}
                      selected={form.quarantineEntryIds}
                      onChange={(values) =>
                        setFormValue("quarantineEntryIds", values)
                      }
                      placeholder="Select quarantine entr(y/ies)"
                      loading={vehicleQuarantineLoading}
                      emptyMessage="No quarantine entries found for this vehicle."
                    />
                  )}
                </FieldGroup>
              </div>
            </>
          )}

          <FieldGroup label="Issue Date" required>
            <DatePicker
              id="issue_date"
              value={form.issueDate || ""}
              placeholder="DD/MM/YYYY"
              onChange={(dateStr) => setFormValue("issueDate", dateStr)}
              className={FORM_CONTROL_CLASS}
            />
          </FieldGroup>

          <div className="md:col-span-2 xl:col-span-3">
            <FieldGroup label="Remarks">
              <textarea
                rows={4}
                value={form.remarks}
                onChange={(event) =>
                  setFormValue("remarks", event.target.value)
                }
                className={TEXTAREA_CLASS}
                placeholder="Purpose, destination, or handling notes for the issuing team"
              />
            </FieldGroup>
          </div>
        </div>
      </ScmDetailSection>

      <div className="grid gap-4 xl:grid-cols-12">
        {/* LEFT PANEL: SECTOR STOCK SNAPSHOT (Scrollable container for huge data) */}
        {/* LEFT PANEL: SECTOR STOCK SNAPSHOT (Scrollable container for huge data) */}
        <div className="custom-scrollbar max-h-[650px] overflow-y-auto rounded-xl border border-transparent pr-1 xl:col-span-7">
          <ScmDetailSection
            title="Sector Stock Snapshot"
            onSync={syncLinesSection}
            syncing={linesSyncing}
            syncDisabled={linesSyncing || saving}
            syncLabel="Sync stock"
          >
            {!form.sectorId ? (
              <div className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">
                Select an issuing sector to load products.
              </div>
            ) : (
              <>
                {personalRestricted &&
                  sourceStock.some((entry) =>
                    personalProductIds.has(String(entry.productId)),
                  ) && (
                    <div className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-300">
                      Personal products are disabled for this issue type — they
                      can only be issued employee-wise.
                    </div>
                  )}
                <div className="mb-4 flex items-center gap-2">
                  {/* Searchable Product Dropdown */}
                  <div className="flex-1">
                    <SearchableSelect
                      options={allProductOptions}
                      value={selectedProductId}
                      onChange={(event) => {
                        if (isBlockedPersonalProduct(event.target.value)) {
                          notifyPersonalBlocked();
                          return;
                        }
                        setSelectedProductId(event.target.value);
                      }}
                      isLoading={isProductsLoading}
                      placeholder="Select product to issue..."
                      formatOptionLabel={formatProductOptionLabel}
                    />{" "}
                  </div>

                  {/* Quick Issue Button */}
                  <button
                    type="button"
                    onClick={handleQuickIssue}
                    disabled={!selectedProductId}
                    className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:bg-slate-700"
                  >
                    Issue
                  </button>
                </div>

                {stockLoading ? (
                  <div className="h-48 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
                ) : (
                  <div className="space-y-3">
                    {Object.entries(groupedStock).map(
                      ([category, products]) => {
                        const filters = categoryFilters[category] || {};

                        const subCategories = [
                          ...new Set(
                            products
                              .map(
                                (p) =>
                                  p.subcategoryName ||
                                  p.subCategory?.name ||
                                  "",
                              )
                              .filter(Boolean),
                          ),
                        ];

                        const filteredProducts = products.filter((product) => {
                          const subCategory =
                            product.subcategoryName ||
                            product.subCategory?.name ||
                            "";

                          const matchesSubCategory =
                            !filters.subCategory ||
                            subCategory === filters.subCategory;

                          const matchesProduct =
                            !filters.product ||
                            product.productName
                              ?.toLowerCase()
                              .includes(filters.product.toLowerCase());

                          return matchesSubCategory && matchesProduct;
                        });

                        // Group filtered items by productId to identify multi-batch items
                        const productsByGroup = filteredProducts.reduce(
                          (acc, item) => {
                            if (!acc[item.productId]) {
                              acc[item.productId] = [];
                            }
                            acc[item.productId].push(item);
                            return acc;
                          },
                          {},
                        );

                        return (
                          <div
                            key={category}
                            className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700"
                          >
                            {/* CATEGORY HEADER */}
                            <button
                              type="button"
                              onClick={() => toggleCategory(category)}
                              className="flex w-full items-center justify-between bg-slate-50 px-4 py-2 dark:bg-slate-800"
                            >
                              <div className="flex flex-1 items-center justify-between gap-4">
                                <div>
                                  <h3 className="text-xs font-semibold">
                                    {category}
                                  </h3>
                                  <p className="text-[11px] text-slate-500">
                                    {filteredProducts.length} Stock Records
                                  </p>
                                </div>
                              </div>
                              <span className="text-xs font-bold">
                                {expandedCategories[category] ? "−" : "+"}
                              </span>
                            </button>

                            {/* CATEGORY BODY */}
                            {expandedCategories[category] && (
                              <div>
                                {/* FILTER BAR */}
                                <div className="border-b border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-900">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                      Filter:
                                    </span>
                                    <select
                                      value={filters.subCategory || ""}
                                      onChange={(e) =>
                                        updateCategoryFilter(
                                          category,
                                          "subCategory",
                                          e.target.value,
                                        )
                                      }
                                      className="h-7 rounded border border-slate-300 bg-white px-2 text-[11px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50"
                                    >
                                      <option value="">
                                        All Sub Categories
                                      </option>
                                      {subCategories.map((sub) => (
                                        <option key={sub} value={sub}>
                                          {sub}
                                        </option>
                                      ))}
                                    </select>

                                    <input
                                      type="text"
                                      value={filters.product || ""}
                                      onChange={(e) =>
                                        updateCategoryFilter(
                                          category,
                                          "product",
                                          e.target.value,
                                        )
                                      }
                                      placeholder="Search product..."
                                      className="h-7 min-w-[150px] flex-1 rounded border border-slate-300 bg-white px-2 text-[11px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50"
                                    />
                                  </div>
                                </div>

                                {/* COMPACT TABLE */}
                                <div className="custom-scrollbar max-h-[350px] overflow-x-auto">
                                  <table className="w-full border-collapse border border-slate-300 text-xs dark:border-slate-700">
                                    <thead>
                                      <tr className="bg-slate-100 text-slate-600 dark:bg-slate-900/50 dark:text-slate-400">
                                        <th className="border border-slate-300 px-2 py-1 text-left align-middle font-semibold dark:border-slate-700">
                                          Product Details
                                        </th>
                                        <th className="w-20 border border-slate-300 px-2 py-1 text-center align-middle font-semibold dark:border-slate-700">
                                          Recheck
                                        </th>
                                        <th className="w-20 border border-slate-300 px-2 py-1 text-center align-middle font-semibold dark:border-slate-700">
                                          Used
                                        </th>
                                        <th className="w-20 border border-slate-300 px-2 py-1 text-center align-middle font-semibold dark:border-slate-700">
                                          Available
                                        </th>
                                        <th className="w-16 border border-slate-300 px-2 py-1 text-right align-middle font-semibold dark:border-slate-700">
                                          Action
                                        </th>
                                      </tr>
                                    </thead>

                                    <tbody>
                                      {Object.entries(productsByGroup).map(
                                        ([prodId, items]) => {
                                          const hasMultipleBatches =
                                            items.length > 1;
                                          const primaryItem = items[0];
                                          const isBatchExpanded =
                                            !!expandedBatches[prodId];

                                          return (
                                            <Fragment key={`group-${prodId}`}>
                                              {/* MAIN PRODUCT ENTRY ROW */}
                                              <tr className="border-b border-slate-200 transition-colors hover:bg-slate-50/40 dark:border-slate-700 dark:hover:bg-slate-800/30">
                                                {hasMultipleBatches ? (
                                                  /* RED MARK COMPLIANCE: SINGLE FULL-WIDTH TD FOR MULTI-BATCH TITLES */
                                                  <td
                                                    colSpan={5}
                                                    onClick={() =>
                                                      toggleBatch(prodId)
                                                    }
                                                    className="cursor-pointer select-none border border-slate-300 bg-slate-50/50 px-2 py-1 align-middle dark:border-slate-700 dark:bg-slate-800/40"
                                                  >
                                                    <div className="flex w-full items-center justify-between">
                                                      <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                                                        <span className="text-[10px] font-bold text-slate-400">
                                                          {isBatchExpanded
                                                            ? "▼"
                                                            : "▶"}
                                                        </span>
                                                        <span className="rounded bg-emerald-50 px-1 text-[10px] font-bold text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                                                          {items.length} Batches
                                                        </span>
                                                        <span className="max-w-[350px] truncate">
                                                          {
                                                            primaryItem.productName
                                                          }
                                                        </span>
                                                        <span className="ml-2 font-mono text-[9px] font-normal text-slate-400 dark:text-slate-500">
                                                          (Code:{" "}
                                                          {prodId || "N/A"})
                                                        </span>
                                                        {isBlockedPersonalProduct(
                                                          prodId,
                                                        ) && (
                                                          <span className="ml-1 rounded bg-amber-100 px-1 text-[9px] font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                                                            Personal · Employee
                                                            only
                                                          </span>
                                                        )}
                                                      </div>
                                                      <div className="mr-2 flex items-center gap-2">
                                                        <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                                                          Total Avail:{" "}
                                                          {items.reduce(
                                                            (sum, i) =>
                                                              sum +
                                                              (i.stockCondition ===
                                                                "good" &&
                                                              i.status !==
                                                                "quarantine"
                                                                ? i.availableQty
                                                                : 0),
                                                            0,
                                                          )}{" "}
                                                          {primaryItem?.unit}
                                                        </span>
                                                        <button
                                                          type="button"
                                                          onClick={(event) => {
                                                            event.stopPropagation();
                                                            addProductFifoFromGroup(
                                                              items,
                                                            );
                                                          }}
                                                          title="Add one line for this product; the system will draw from the oldest batches first to fulfil the quantity."
                                                          className={`rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 ${personalBtnCls(prodId)}`}
                                                        >
                                                          Issue Total
                                                        </button>
                                                      </div>
                                                    </div>
                                                  </td>
                                                ) : (
                                                  /* STANDARD ROW ARCHITECTURE FOR SINGLE ITEM BATCHES */
                                                  <>
                                                    <td className="border border-slate-300 px-2 py-1 align-middle dark:border-slate-700">
                                                      <div className="max-w-[220px] truncate font-medium text-slate-900 dark:text-slate-100">
                                                        {
                                                          primaryItem.productName
                                                        }
                                                      </div>
                                                      <div className="font-mono text-[9px] leading-none text-slate-400 dark:text-slate-500">
                                                        Code: {prodId || "N/A"}
                                                        {isBlockedPersonalProduct(
                                                          prodId,
                                                        ) && (
                                                          <span className="ml-1 rounded bg-amber-100 px-1 text-[9px] font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                                                            Personal · Employee
                                                            only
                                                          </span>
                                                        )}
                                                      </div>
                                                    </td>

                                                    <td className="border border-slate-300 px-2 py-1 text-center align-middle text-[11px] dark:border-slate-700">
                                                      {primaryItem.status ===
                                                      "quarantine"
                                                        ? primaryItem.availableQty
                                                        : 0}
                                                      <span className="ml-0.5 text-[10px] text-slate-400">
                                                        {primaryItem?.unit}
                                                      </span>
                                                    </td>

                                                    <td className="border border-slate-300 px-2 py-1 text-center align-middle text-[11px] dark:border-slate-700">
                                                      {primaryItem.stockCondition ===
                                                      "used"
                                                        ? primaryItem.availableQty
                                                        : 0}
                                                      <span className="ml-0.5 text-[10px] text-slate-400">
                                                        {primaryItem?.unit}
                                                      </span>
                                                    </td>

                                                    <td className="border border-slate-300 px-2 py-1 text-center align-middle text-[11px] font-medium text-emerald-600 dark:border-slate-700 dark:text-emerald-400">
                                                      {primaryItem.stockCondition ===
                                                        "good" &&
                                                      primaryItem.status !==
                                                        "quarantine"
                                                        ? primaryItem.availableQty
                                                        : 0}
                                                      <span className="ml-0.5 text-[10px] font-normal text-slate-400">
                                                        {primaryItem?.unit}
                                                      </span>
                                                    </td>

                                                    <td className="border border-slate-300 px-2 py-1 text-right align-middle dark:border-slate-700">
                                                      <button
                                                        type="button"
                                                        onClick={() =>
                                                          addProductFromSnapshot(
                                                            primaryItem,
                                                          )
                                                        }
                                                        className={`rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-medium text-white shadow-sm transition-colors hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 ${personalBtnCls(prodId)}`}
                                                      >
                                                        Issue
                                                      </button>
                                                    </td>
                                                  </>
                                                )}
                                              </tr>

                                              {/* YELLOW MARK COMPLIANCE: CONDITIONAL COLLAPSIBLE INNER BATCH ROWS */}
                                              {hasMultipleBatches &&
                                                isBatchExpanded &&
                                                items.map(
                                                  (batchItem, index) => (
                                                    <tr
                                                      key={`batch-${prodId}-${index}`}
                                                      className="border-b border-slate-200/60 bg-slate-50/70 text-[11px] dark:border-slate-700/60 dark:bg-slate-800/20"
                                                    >
                                                      <td className="border border-slate-300 py-0.5 pl-6 pr-2 align-middle text-slate-600 dark:border-slate-700 dark:text-slate-400">
                                                        <div className="flex items-center gap-1">
                                                          <span className="font-mono text-slate-300">
                                                            └─
                                                          </span>
                                                          <span className="rounded border border-slate-200 bg-white px-1 font-mono text-[10px] text-slate-700 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-300">
                                                            Batch:{" "}
                                                            {batchItem.batchNo ||
                                                              batchItem.lotNo ||
                                                              `#${index + 1}`}
                                                          </span>
                                                          {batchItem.expiryDate && (
                                                            <span className="truncate text-[9px] text-amber-600 dark:text-amber-400">
                                                              (Exp:{" "}
                                                              {batchItem.expiryDate.slice(
                                                                0,
                                                                10,
                                                              )}
                                                              )
                                                            </span>
                                                          )}
                                                        </div>
                                                      </td>

                                                      <td className="border border-slate-300 px-2 py-0.5 text-center align-middle text-slate-500 dark:border-slate-700">
                                                        {batchItem.status ===
                                                        "quarantine"
                                                          ? batchItem.availableQty
                                                          : 0}
                                                        <span className="ml-0.5 text-[9px] text-slate-400">
                                                          {batchItem?.unit}
                                                        </span>
                                                      </td>

                                                      <td className="border border-slate-300 px-2 py-0.5 text-center align-middle text-slate-500 dark:border-slate-700">
                                                        {batchItem.stockCondition ===
                                                        "used"
                                                          ? batchItem.availableQty
                                                          : 0}
                                                        <span className="ml-0.5 text-[9px] text-slate-400">
                                                          {batchItem?.unit}
                                                        </span>
                                                      </td>

                                                      <td className="border border-slate-300 px-2 py-0.5 text-center align-middle font-medium text-emerald-600 dark:border-slate-700 dark:text-emerald-400">
                                                        {batchItem.stockCondition ===
                                                          "good" &&
                                                        batchItem.status !==
                                                          "quarantine"
                                                          ? batchItem.availableQty
                                                          : 0}
                                                        <span className="ml-0.5 text-[9px] font-normal text-slate-400">
                                                          {batchItem?.unit}
                                                        </span>
                                                      </td>

                                                      <td className="border border-slate-300 px-2 py-0.5 text-right align-middle dark:border-slate-700">
                                                        <button
                                                          type="button"
                                                          onClick={() =>
                                                            addProductFromSnapshot(
                                                              batchItem,
                                                            )
                                                          }
                                                          className={`rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-medium text-white shadow-sm transition-colors hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 ${personalBtnCls(prodId)}`}
                                                        >
                                                          Issue
                                                        </button>
                                                      </td>
                                                    </tr>
                                                  ),
                                                )}
                                            </Fragment>
                                          );
                                        },
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      },
                    )}
                  </div>
                )}
              </>
            )}
          </ScmDetailSection>
        </div>
        {/* RIGHT PANEL: ISSUE LINES */}
        <div className="xl:col-span-5">
          <ScmDetailSection
            title="Issue Lines"
            onSync={syncLinesSection}
            syncing={linesSyncing}
            syncDisabled={linesSyncing || saving}
            syncLabel="Sync issue lines"
          >
            <div className="overflow-x-auto">
              <table className="w-full table-fixed text-sm">
                <colgroup>
                  <col className="w-[32%]" />
                  <col className="w-[12%]" />
                  <col className="w-[26%]" />
                  <col className="w-[18%]" />
                  <col className="w-[12%]" />
                </colgroup>
                <thead className="bg-slate-100 dark:bg-slate-900">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold">
                      Product
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold">
                      Available
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold">
                      Unit
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold">
                      Qty
                    </th>
                    <th className="px-3 py-2 text-center text-xs font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {items
                    .filter((item) => item.productId)
                    .map((item, index) => {
                      const stockEntry = item.batchKey
                        ? sourceStockByStockId[item.batchKey]
                        : sourceStockByProductId[String(item.productId)];

                      const isAutoFifo = item.sourceMode === "auto_fifo";

                      const baseAvailableQty = isAutoFifo
                        ? totalIssuableByProductId[String(item.productId)] || 0
                        : stockEntry
                          ? getIssuableQty(stockEntry)
                          : 0;

                      const maxAvailableQty = maxOperationalQtyFromBaseStock(
                        baseAvailableQty,
                        item.conversionFactor ?? 1,
                      );

                      // Request-sourced lines are capped by what was
                      // requested (you can issue less, never more) —
                      // separately from whether stock can actually cover
                      // that amount. Non-request lines are capped by stock
                      // only, same as before.
                      const isRequestLine = Boolean(item.sourceRequestItemId);
                      const requestCapQty = isRequestLine
                        ? Number(item.requestCapQty) || 0
                        : null;
                      const typingCap = isRequestLine
                        ? requestCapQty
                        : maxAvailableQty;

                      const typedQty = Number(item.requestedQty) || 0;
                      const outOfStock = maxAvailableQty <= 0;
                      const shortOnStock =
                        !outOfStock && typedQty > maxAvailableQty;
                      const hasStockProblem = outOfStock || shortOnStock;

                      const product =
                        products.find(
                          (p) => String(p.id) === String(item.productId),
                        ) || {};

                      return (
                        <tr
                          key={item.clientKey}
                          className="border-t border-slate-200 align-top dark:border-slate-700"
                        >
                          <td className="px-3 py-3">
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              <span className="min-w-0 whitespace-normal break-words font-medium leading-snug text-slate-900 dark:text-slate-100">
                                {product.name ||
                                  product.productName ||
                                  `Product ${item.productId}`}
                              </span>
                              {isAutoFifo ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                                  <Icon
                                    icon="heroicons:arrow-path"
                                    className="text-[9px]"
                                  />
                                  all batches
                                </span>
                              ) : item.batchNo || item.lotNo ? (
                                <span className="font-mono text-[10px] text-slate-400">
                                  Batch: {item.batchNo || item.lotNo}
                                </span>
                              ) : null}
                              <span
                                className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                                  item.stockCondition === "used"
                                    ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                                    : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                                }`}
                              >
                                {item.stockCondition === "used"
                                  ? "Used (Custody)"
                                  : "Good"}
                              </span>
                              {item.sourceRequestItemId && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-1.5 py-0.5 text-[9px] font-semibold text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                                  <Icon
                                    icon="heroicons:document-text"
                                    className="text-[9px]"
                                  />
                                  From request{" "}
                                  {vehicleRequestOptions.find(
                                    (option) =>
                                      option.value ===
                                      item.sourceRequestItemId.split("-")[0],
                                  )?.label || ""}
                                </span>
                              )}
                            </div>

                            {product.hasSerialTracking ? (
                              <IssueSerialEntry
                                productId={item.productId}
                                sectorId={form.sectorId}
                                itemId={item.id}
                                qty={item.requestedQty}
                                serialAuto={item.serialAuto}
                                serialNo={item.serialNo}
                                onChange={(patch) =>
                                  setItems((current) =>
                                    current.map((entry) =>
                                      entry.clientKey === item.clientKey
                                        ? { ...entry, ...patch }
                                        : entry,
                                    ),
                                  )
                                }
                              />
                            ) : null}
                          </td>

                          <td className="px-3 py-3 font-semibold text-slate-700 dark:text-slate-300">
                            {isAutoFifo || stockEntry
                              ? formatQty(maxAvailableQty)
                              : "-"}
                          </td>

                          <td className="px-3 py-3">
                            <UomSelect
                              value={item.uomId}
                              onChange={(value) =>
                                updateLineUom(item.clientKey, value)
                              }
                              productId={item.productId}
                              usage="issue"
                            />
                          </td>

                          <td className="px-3 py-3">
                            <div className="flex flex-col gap-1">
                              <input
                                type="number"
                                min="1"
                                // Dynamically sets standard input step parameters
                                disabled={outOfStock}
                                max={typingCap > 0 ? typingCap : undefined}
                                value={item.requestedQty}
                                onChange={(e) => {
                                  const inputVal = Number(e.target.value);

                                  if (outOfStock) {
                                    // No stock at all — don't let this line
                                    // carry any qty, request or not.
                                    updateLine(
                                      item.clientKey,
                                      "requestedQty",
                                      "0",
                                    );
                                  } else if (
                                    typingCap > 0 &&
                                    inputVal > typingCap
                                  ) {
                                    // Request lines: never let it climb past
                                    // what was requested. Non-request lines:
                                    // never let it climb past what's in stock.
                                    updateLine(
                                      item.clientKey,
                                      "requestedQty",
                                      String(typingCap),
                                    );
                                  } else {
                                    updateLine(
                                      item.clientKey,
                                      "requestedQty",
                                      e.target.value,
                                    );
                                  }
                                }}
                                className={`w-full max-w-[92px] rounded border px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-800 ${
                                  hasStockProblem
                                    ? "border-rose-500 text-rose-600 focus:border-rose-500 focus:ring-rose-500"
                                    : typingCap > 0 && typedQty >= typingCap
                                      ? "border-amber-500 text-amber-600 focus:border-amber-500 focus:ring-amber-500"
                                      : "border-slate-300 text-slate-900 dark:border-slate-700 dark:text-slate-100"
                                }`}
                              />
                              {/* Stock/request warning messages */}
                              {outOfStock ? (
                                <span className="max-w-[96px] text-[10px] font-medium text-rose-600">
                                  Out of stock — can't issue
                                </span>
                              ) : shortOnStock ? (
                                <span className="max-w-[96px] text-[10px] font-medium text-rose-600">
                                  Only {formatQty(maxAvailableQty)} in stock
                                </span>
                              ) : isRequestLine &&
                                typedQty >= requestCapQty &&
                                requestCapQty > 0 ? (
                                <span className="max-w-[96px] text-[10px] font-medium text-amber-600">
                                  Requested qty is {formatQty(requestCapQty)}
                                </span>
                              ) : (
                                !isRequestLine &&
                                typedQty >= maxAvailableQty &&
                                maxAvailableQty > 0 && (
                                  <span className="max-w-[96px] text-[10px] font-medium text-amber-600">
                                    Max available is{" "}
                                    {formatQty(maxAvailableQty)}
                                  </span>
                                )
                              )}
                              {formatBaseQuantityHint(
                                item.requestedQty,
                                item.conversionFactor,
                                product.unitName ||
                                  product.unit?.name ||
                                  "base",
                              ) ? (
                                <span className="block text-[10px] text-slate-500">
                                  {formatBaseQuantityHint(
                                    item.requestedQty,
                                    item.conversionFactor,
                                    product.unitName ||
                                      product.unit?.name ||
                                      "base",
                                  )}
                                </span>
                              ) : null}
                            </div>
                          </td>

                          <td className="px-3 py-3 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setItems((current) =>
                                  current.filter(
                                    (entry) =>
                                      entry.clientKey !== item.clientKey,
                                  ),
                                )
                              }
                              className="rounded bg-rose-600 px-2 py-1 text-xs font-bold text-white transition-colors hover:bg-rose-700"
                            >
                              X
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <div className="text-sm text-slate-500">
                {validItemCount} line{validItemCount !== 1 ? "s" : ""} •{" "}
                {formatQty(totalRequestedQty)} total qty
              </div>
              {hasBlockingStockIssues && (
                <div className="text-xs font-medium text-rose-600">
                  Fix the line(s) marked in red before issuing.
                </div>
              )}
            </div>
          </ScmDetailSection>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <ScmActionButton
          icon="heroicons:x-mark"
          label="Cancel"
          variant="secondary"
          onClick={() =>
            prefetchNavigate("/stock-issues", { source: "action-button" })
          }
          disabled={saving}
        />
        <ScmActionButton
          icon="heroicons:arrow-path"
          label="Reset"
          variant="secondary"
          onClick={handleReset}
          disabled={saving}
        />
        <ScmActionButton
          icon="heroicons:check"
          label={
            saving ? "Saving..." : isEditMode ? "Update Issue" : "Save Issue"
          }
          variant="primary"
          onClick={handleSubmit}
          disabled={saving || hasBlockingStockIssues}
        />
      </div>
    </div>
  );
}
