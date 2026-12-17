import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Icon } from "@iconify/react";
import { createPortal } from "react-dom";
import { ScmAccessScopeNotice, ScmAsyncProductSelect, ScmPageHeader, UomSelect } from "@/components/scm";
import { normalizeUomFromApi, resolveDefaultUomId } from "@/utils/uomUtils";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import {
  ScmDetailItem,
  ScmDetailSection,
} from "@/components/scm/ScmDetailParts";
import { LabelField, SearchableSelect } from "@/components/ui/FromField";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import CompanyService from "@/services/CompanyService";
import MaterialIssueService from "@/services/MaterialIssueService";
import MaterialReturnService from "@/services/MaterialReturnService";
import ProjectService from "@/services/ProjectService";
import SectorService, { sectorCodeOf, sectorLabel } from "@/services/SectorService";
import FlockService from "@/services/FlockService";
import EmployeeService from "@/services/EmployeeService";
import TransportService from "@/services/TransportService";
import DepartmentService from "@/services/DepartmentService";
import { createDraftItem } from "@/helpers/draftItemKeys";
import {
  allSectorsForForms,
  getCompanyIdFromSector,
} from "@/utils/scmLocation";
import { formatProductOptionLabel, getProductBaseName } from "@/utils/scmProduct";
import useProductSelectorSearch from "@/hooks/useProductSelectorSearch";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";

import { todayDate } from "@/utils/dateOnly";

// ─── Service Instances ────────────────────────────────────────────────────────
const companyService = new CompanyService();
const materialIssueService = new MaterialIssueService();
const materialReturnService = new MaterialReturnService();

// Serial selection is line-specific and only rendered when hasSerialTracking is true.
// The serial is not consumed until the return is accepted.
// productId -> serial-tracked?, filled by the pickers so handleSubmit can require serials.
const serialTrackedProducts = new Map();

function ReturnSerialPicker({ line, sectorId, companyId, holderType, holderId, issueItemId, onChange }) {
  const [result, setResult] = useState({ hasSerialTracking: false, data: [] });
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [panelPosition, setPanelPosition] = useState({});
  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => {
    let active = true;
    if (!line.productId || !sectorId) {
      setResult({ hasSerialTracking: false, data: [] });
      return undefined;
    }
    setLoading(true);
    setLoadError("");
    materialReturnService
      .getSerialOptions({ productId: line.productId, sectorId, companyId, holderType, holderId, issueItemId: issueItemId || undefined })
      .then((payload) => {
        if (!active) return;
        serialTrackedProducts.set(String(line.productId), Boolean(payload?.hasSerialTracking));
        setResult(payload);
      })
      .catch((error) => {
        if (active) {
          setResult({ hasSerialTracking: false, data: [] });
          setLoadError(error?.response?.data?.message || "Unable to load serials");
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [line.productId, sectorId, companyId, holderType, holderId, issueItemId]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => {
      if (!triggerRef.current?.contains(event.target) && !panelRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const closeOnScroll = (event) => {
      if (panelRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const closeOnEscape = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("scroll", closeOnScroll, true);
    window.addEventListener("resize", closeOnScroll);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("scroll", closeOnScroll, true);
      window.removeEventListener("resize", closeOnScroll);
    };
  }, [open]);

  // Never show the control for untracked products. Keep visible while loading
  // so existing rows don't shift unpredictably when the product changes.
  if (!result.hasSerialTracking && !loading && !loadError) return null;

  const selected = [...new Set(String(line.serialNo || "").split(",").map((x) => x.trim()).filter(Boolean))];
  const max = Math.max(0, Math.floor(Number(line.returnedQty) || 0));
  const choices = Array.isArray(result.data) ? result.data : [];
  const visible = choices.filter((serial) =>
    String(serial.serial_no || "").toLowerCase().includes(query.trim().toLowerCase())
  );
  const invalidSelected = selected.some((name) => !choices.some((s) => s.serial_no === name));

  const toggle = (name) => {
    const next = selected.includes(name)
      ? selected.filter((x) => x !== name)
      : selected.length < max ? [...selected, name] : selected;
    onChange(next.join(", "));
  };

const remove = (name) => onChange(selected.filter((x) => x !== name).join(", "));
const selectAll = () => onChange(visible.slice(0, max).map((s) => s.serial_no).join(", "));

  const showPanel = () => {
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const width = Math.max(270, rect.width);
      const enoughBelow = window.innerHeight - rect.bottom > 270;
      setPanelPosition({
        position: "fixed",
        left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
        top: enoughBelow ? rect.bottom + 4 : Math.max(8, rect.top - 272),
        width,
        zIndex: 9999,
      });
      setQuery("");
    }
    setOpen((prev) => !prev);
  };

  return (
    <div className="min-w-0">
      <FieldGroup label="*Serial No">
        <button
          type="button"
          ref={triggerRef}
          onClick={showPanel}
          className={`${FORM_CONTROL_CLASS} flex items-center justify-between gap-1 text-left ${invalidSelected ? "border-rose-400" : ""}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          title={selected.join(", ") || "Select eligible serial numbers"}
        >
          <span className="min-w-0 truncate">
            {loading ? "Loading serials..." : selected.length ? `${selected.length} / ${max} selected` : `Select serial (${max})`}
          </span>
          <Icon icon="heroicons:chevron-down" className="shrink-0 text-sm" />
        </button>
      </FieldGroup>
      {selected.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {selected.map((name) => {
            const known = choices.some((s) => s.serial_no === name);
            return (
              <span
                key={name}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] ${
                  known
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
                    : "border-rose-300 bg-rose-50 text-rose-700"
                }`}
                title={known ? name : "Not in the eligible list"}
              >
                {name}
                <button type="button" onClick={() => remove(name)} className="leading-none hover:text-rose-600" aria-label={`Remove ${name}`}>
                  ×
                </button>
              </span>
            );
          })}
        </div>
      )}
      {loadError && <p className="mt-0.5 text-[10px] text-rose-600">{loadError}</p>}
      {invalidSelected && <p className="mt-0.5 text-[10px] text-rose-600">Invalid saved serial</p>}
      {open && createPortal(
        <div
          ref={panelRef}
          style={panelPosition}
          className="rounded-md border border-slate-200 bg-white p-2 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          role="listbox"
          aria-multiselectable="true"
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search serial no"
            className="mb-2 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            autoFocus
          />
          <div className="max-h-40 space-y-0.5 overflow-y-auto">
            {visible.map((serial) => {
              const checked = selected.includes(serial.serial_no);
              return (
                <label key={serial.id ?? serial.serial_no} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!checked && selected.length >= max}
                    onChange={() => toggle(serial.serial_no)}
                  />
                  <span className="truncate">{serial.serial_no}</span>
                </label>
              );
            })}
            {!loading && visible.length === 0 && (
              <p className="px-1 py-2 text-xs text-slate-500">No matching eligible serials.</p>
            )}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 text-[10px] text-slate-500 dark:border-slate-700">
            <span>{selected.length} / {max} selected</span>
            <div className="flex gap-3">
              {selected.length > 0 && <button type="button" className="text-rose-600" onClick={() => onChange("")}>Clear</button>}
              <button type="button" className="font-semibold text-emerald-600" onClick={() => setOpen(false)}>Done</button>
            </div>
          </div>
        </div>, document.body
      )}
    </div>
  );
}

const projectService = new ProjectService();
const sectorService = new SectorService();
const flockService = new FlockService();
const transportService = new TransportService();
const employeeService = new EmployeeService();
const departmentService = new DepartmentService();

// ─── Style Constants ──────────────────────────────────────────────────────────
const FORM_CONTROL_CLASS =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const TEXTAREA_CLASS =
  "min-h-[96px] w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const READ_ONLY_CLASS =
  "flex h-[30px] items-center rounded border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function today() {
  return todayDate();
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

function formatLabel(value) {
  return String(value || "draft")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function resolveIssueLineBatch(issueLine = {}) {
  return (
    issueLine.batchNo ||
    issueLine.batch_no ||
    issueLine.stock?.batchNo ||
    issueLine.stock?.batch_no ||
    ""
  );
}

function resolveIssueLineLot(issueLine = {}) {
  return (
    issueLine.lotNo ||
    issueLine.lot_no ||
    issueLine.stock?.lotNo ||
    issueLine.stock?.lot_no ||
    ""
  );
}

function resolveIssueLineSerial(issueLine = {}) {
  return (
    issueLine.serialNo ||
    issueLine.serial_no ||
    issueLine.stock?.serialNo ||
    issueLine.stock?.serial_no ||
    ""
  );
}

function resolveIssueLineProductName(issueLine = {}) {
  return (
    issueLine.productName ||
    issueLine.product?.productName ||
    issueLine.product?.name ||
    (issueLine.productId ? `Product ${issueLine.productId}` : "Unknown product")
  );
}

// ─── Option Builders ──────────────────────────────────────────────────────────
function buildSectorOption(sector = {}) {
  const companyName = sector?.company?.nameEn || sector?.company?.name || "";
  const code = sectorCodeOf(sector);
  // `Name (SectorCode)` — the code is HRM-assigned and read-only.
  const sectorName = sectorLabel(
    { ...sector, name: sector.name || sector.salesPointName },
    code !== "" ? `Sector ${code}` : `Sector ${sector.id}`,
  );

  return {
    value: String(sector.id),
    label: companyName ? `${sectorName} • ${companyName}` : sectorName,
    code,
  };
}

function buildIssueOption(issue = {}) {
  const sectorLabel =
    issue.sectorName ||
    issue.sector ||
    "Unknown sector";

  const issuedTo = issue.departmentName || issue.department
    ? `Dept: ${issue.departmentName || issue.department}`
    : issue.projectName || issue.project
    ? `Project: ${issue.projectName || issue.project}`
    : issue.employeeName
    ? `Employee: ${issue.employeeName}`
    : issue.flockName
    ? `Flock: ${issue.flockName}`
    : issue.vehicleName
    ? `Vehicle: ${issue.vehicleName}`
    : "Sector-wise";

  const status = issue.status
    ? ` • ${formatLabel(issue.status)}`
    : "";

  return {
    value: String(issue.id),
    label: `${issue.issueNo || issue.code || `Issue ${issue.id}`} • ${sectorLabel} • ${issuedTo}${status}`,
  };
}

function buildProductOption(product = {}) {
  return {
    value: String(product.id),
    label: formatProductOptionLabel(product),
    uomId: resolveDefaultUomId(product, "issue"),
    uomName: product.unit?.name || product.unitName || product.uom || "pcs",
    unitCost: product.unitCost || product.unit_cost || product.cost || 0,
    raw: product,
  };
}

// Rich label for the product dropdown option/selected value:
// **Name(Id)** in bold/colored, followed by -category-subcategory in a
// smaller, non-bold, muted style. Mirrors the treatment used in the other
// SCM forms (ProductRequestForm, PurchaseOrderForm, StockReceiveForm).
function renderUnassignedProductOption(option = {}) {
  const item = option?.raw;
  if (!item) return <span>{option?.label}</span>;

  const extra = [item.batchNo, item.lotNo, item.serialNo].filter(Boolean).join(" / ");

  return (
    <span className="flex min-w-0 flex-col truncate">
      <span className="truncate">
        {item.productName}
        {item.sku ? (
          <span className="ml-1 font-semibold text-emerald-600 dark:text-emerald-400">
            ({item.sku})
          </span>
        ) : null}
        {item.sourceKind && item.sourceKind !== "issue" ? (
          <span className="ml-2 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
            {item.sourceKind === "mixed" ? "Opening + issue" : "Opening balance"}
          </span>
        ) : null}
      </span>
      {extra ? (
        <span className="truncate text-[10px] text-slate-400 dark:text-slate-500">
          {extra} · {formatQty(item.qty)} {item.uom || "pcs"}
        </span>
      ) : (
        <span className="truncate text-[10px] text-slate-400 dark:text-slate-500">
          {formatQty(item.qty)} {item.uom || "pcs"} in {item.sectorName}
        </span>
      )}
    </span>
  );
}

function renderProductOptionLabel(option = {}) {
  const product = option?.raw || option;

  // Issue-scoped fallback entries (no matching catalog product loaded) only
  // have a plain label — nothing to enrich, so just show it as-is.
  if (!option?.raw && !product?.id) {
    return <span>{option?.label}</span>;
  }

  const category = product?.category?.name || product?.categoryName || "";
  const subCategory =
    product?.subCategory?.subCategoryName ||
    product?.subCategoryName ||
    "";
  const code =
    product?.productId ||
    product?.sku ||
    product?.productCode ||
    product?.code ||
    "";

  let baseName = String(getProductBaseName(product) || "").trim();
  if (code && baseName.includes(code)) {
    baseName = baseName.replace(code, "").trim();
  }
  baseName = baseName.replace(/[-()]+$/g, "").trim();

  const meta = [category, subCategory].filter(Boolean).join("-");

  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1">
      <span className="font-bold text-orange-600 dark:text-orange-400">
        {baseName}
        {code ? `(${code})` : ""}
      </span>
      {meta ? (
        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
          -{meta}
        </span>
      ) : null}
    </span>
  );
}

function buildGeneralOption(item = {}, nameField = "name") {
  return {
    value: String(item.id),
    label: item[nameField] || item.name || `${item.id}`,
  };
}

const ISSUE_TYPE_OPTIONS = [
  { value: "department", label: "Department" },
  { value: "project", label: "Project" },
  { value: "employee", label: "Employee" },
  { value: "flock", label: "Flock" },
  { value: "vehicle", label: "Vehicle" },
  { value: "sector", label: "Sector" },
];

function getIssueTypeLabel(value) {
  return ISSUE_TYPE_OPTIONS.find((opt) => opt.value === value)?.label || "Other";
}

// Best-effort product/condition matching against an issue summary record.
// Falls back to "no filter" when the list endpoint didn't return item-level
// detail for that issue, so the cascade never silently hides everything.
function issueMatchesProduct(issue = {}, productId) {
  if (!productId) return true;
  if (!Array.isArray(issue.items) || issue.items.length === 0) return true;
  return issue.items.some((line) => String(line.productId) === String(productId));
}

// Resolves the specific department/project/employee/flock/vehicle id an
// issue belongs to, keyed off the same issue-type values used by
// ISSUE_TYPE_OPTIONS.
function resolveIssueTypeValueId(issue = {}, issueType) {
  switch (issueType) {
    case "department":
      return issue.departmentId;
    case "project":
      return issue.projectId;
    case "employee":
      return issue.employeeId;
    case "flock":
      return issue.flockId;
    case "vehicle":
      return issue.vehicleId;
    default:
      return null;
  }
}

// Second-tier cascade filter: once "Issue Type" narrows to e.g. Employee,
// this narrows further to one specific employee/department/etc. Falls back
// to "no filter" (same style as the matchers above) when the issue summary
// doesn't carry the specific id, so it never silently hides everything.
function issueMatchesTypeValue(issue = {}, issueType, typeValueId) {
  if (!typeValueId) return true;
  const resolved = resolveIssueTypeValueId(issue, issueType);
  if (resolved === undefined || resolved === null || resolved === "") return true;
  return String(resolved) === String(typeValueId);
}

// An issue is "fully returned" once every line's issuedQty has already been
// returned — nothing left to bring back, so it shouldn't clutter the Issue
// Reference picker. Falls back to "keep it visible" when there's no
// item-level detail to check, same fallback style as the matchers above.
function issueHasReturnableQty(issue = {}) {
  if (!Array.isArray(issue.items) || issue.items.length === 0) return true;
  return issue.items.some((line) => {
    const returnable = Number(line.issuedQty || 0) - Number(line.returnedQty || 0);
    return returnable > 0;
  });
}

// ─── Draft Line Helpers ───────────────────────────────────────────────────────
const emptyLine = {
  id: null,
  issueItemId: null,
  stockId: null,
  productId: "",
  returnedQty: "1",
  acceptedQty: "0",
  rejectedQty: "0",
  uomId: "",
  custodyType: null,
  custodyHolderId: null,
  condition: "good",
  batchNo: "",
  lotNo: "",
  serialNo: "",
  inspectionRemarks: "",
  remarks: "",
};

const createMaterialReturnLine = (overrides = {}) =>
  createDraftItem(emptyLine, overrides, {
    prefix: "material-return-line",
    stableFields: ["id", "issueItemId"],
  });

function toFormItem(item = {}) {
  return createMaterialReturnLine({
    id: item.id || null,
    issueItemId: item.issueItemId || null,
    stockId: item.stockId || null,
    productId: item.productId ? String(item.productId) : "",
    returnedQty: String(item.returnedQty ?? 1),
    acceptedQty: String(item.acceptedQty ?? 0),
    rejectedQty: String(item.rejectedQty ?? 0),
    ...normalizeUomFromApi(item),
    custodyType: item.custodyType || null,
    custodyHolderId: item.custodyHolderId != null ? String(item.custodyHolderId) : null,
    condition: item.condition || "good",
    batchNo: item.batchNo || resolveIssueLineBatch(item),
    lotNo: item.lotNo || resolveIssueLineLot(item),
    serialNo: item.serialNo ?? "",
    inspectionRemarks: item.inspectionRemarks || "",
    remarks: item.remarks || "",
  });
}

function buildFreshIssueLines(issueItems = []) {

  const nextItems = issueItems
    .filter((item) => {
      const returnable =
        Number(item.issuedQty || 0) -
        Number(item.returnedQty || 0);

      return returnable > 0;
    })
    .map((item) => {

      const returnableQty =
        Number(item.issuedQty || 0) -
        Number(item.returnedQty || 0);

      return createMaterialReturnLine({
        issueItemId: item.id,
        productId: String(item.productId),
        returnedQty: String(returnableQty),
        ...normalizeUomFromApi(item),
        acceptedQty:"0",
        rejectedQty:"0",
        condition:"good",
        batchNo: resolveIssueLineBatch(item),
        lotNo: resolveIssueLineLot(item),
        serialNo: ""
      });
    });

  return nextItems.length
    ? nextItems
    : [createMaterialReturnLine()];
}

// ─── Sub-components ───────────────────────────────────────────────────────────
function SummaryCard({ label, value, sub, tone = "slate" }) {
  const toneClasses = {
    slate: "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald: "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber: "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
    violet: "border-violet-200 bg-violet-50/70 dark:border-violet-500/20 dark:bg-violet-500/10",
  };
  return (
    <div className={`rounded-2xl border px-4 py-3 shadow-sm ${toneClasses[tone] || toneClasses.slate}`}>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-1.5 truncate text-lg font-semibold text-slate-900 dark:text-white">
        {value}
      </p>
      {sub && (
        <p className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-slate-500">{sub}</p>
      )}
    </div>
  );
}

function FieldGroup({ label, required = false, hint, children }) {
  return (
    <div>
      <LabelField required={required} className="pb-1.5">
        {label}
      </LabelField>
      {children}
      {hint && (
        <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">{hint}</p>
      )}
    </div>
  );
}

/**
 * Auto-fill badge shown next to a read-only field to communicate it was
 * populated from the linked issue.
 */
function AutoFilledBadge() {
  return (
    <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
      <Icon icon="heroicons:link-solid" className="text-[10px]" />
      Auto-filled
    </span>
  );
}

// ─── Step Badge ───────────────────────────────────────────────────────────────
function StepHeader({ step, title, subtitle, done }) {
  return (
    <div className="flex items-start gap-3">
      <div
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          done
            ? "bg-emerald-500 text-white"
            : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
        }`}
      >
        {done ? <Icon icon="heroicons:check" className="text-sm" /> : step}
      </div>
      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</p>
        {subtitle && (
          <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function MaterialReturnForm() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const isEditMode = Boolean(id);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [contextSyncing, setContextSyncing] = useState(false);
  const [linesSyncing, setLinesSyncing] = useState(false);
  const [error, setError] = useState("");

  // Reference data
  const [companies, setCompanies] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [projects, setProjects] = useState([]);
  const productSearch = useProductSelectorSearch();
  const products = productSearch.records;
  const [issues, setIssues] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [flocks, setFlocks] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);

  const [selectedIssueRecords, setSelectedIssueRecords] = useState([]);
  const [existingItems, setExistingItems] = useState([]);
  const [custodyProducts, setCustodyProducts] = useState([]);
  const [custodyProductsLoading, setCustodyProductsLoading] = useState(false);
  const [productIssues, setProductIssues] = useState([]);
  const [productIssuesLoading, setProductIssuesLoading] = useState(false);

  // Cascade filters that narrow the Issue Reference picker: sector (form
  // state) → issue type → product → issue id.
  const [issueTypeFilter, setIssueTypeFilter] = useState("");
  // Specific department/project/employee/flock/vehicle id, once a type is chosen above.
  const [issueTypeValueFilter, setIssueTypeValueFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  // Multi-select of custody stock rows for sector mode —
  // each selected stock row becomes one direct return line in Step 4.
  const [selectedStockIds, setSelectedStockIds] = useState([]);

  // Sector returns are custody-driven: the product picker lists custody
  // stock rows directly. The issue sidebar still shows — sector issues can
  // also be linked to the return alongside direct custody lines.
  const isDirectCustodyMode = useMemo(
    () => issueTypeFilter === "sector",
    [issueTypeFilter],
  );

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender([permissions.materialReturn.create], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.materialReturn.update], user?.permissions || []);
  const canSubmit = isEditMode ? canUpdate : canCreate;

  const getInitialFormState = () => ({
    companyId: "",
    sectorId: "",      // Step 1: FIRST choose sector
    issueIds: [],      // Step 2: multi-select, filtered by sector → type → product
    returnDate: today(),
    returnReason: "",
    remarks: "",
    // Auto-filled from selected issue(s) (read-only) — kept for
    // backward-compat with the single-issue payload shape; when multiple
    // issues are selected these reflect the first one, full context per
    // issue is shown in the per-issue cards instead.
    departmentId: "",
    projectId: "",
    employeeId: "",
    flockId: "",
    vehicleId: "",
    issuedToType: "",  // "department" | "project" | "employee" | "flock" | "vehicle"
  });

  const [form, setForm] = useState(() => getInitialFormState());

  const [items, setItems] = useState([createMaterialReturnLine()]);

  // ─── Load Reference Data ───────────────────────────────────────────────────
  async function loadReferenceData() {
    const [
      companyList,
      sectorList,
      projectList,
      issueResult,
      departmentList,
      flockList,
      vehicleList,
    ] = await Promise.all([
      companyService.getSelector(),
      sectorService.getSectorFilterList(),
      projectService.getSelector({ limit: 500 }),
      materialIssueService.getAll({ limit: 500 }),
      departmentService.getSelector({ limit: 500 }),
      flockService.getFlockOptions().catch(() => []),
      transportService.getVehicleActiveList().catch(() => []),
    ]);

    return {
      companies: companyService.normalizeList(companyList),
      sectors: sectorService.normalizeList(sectorList),
      projects:
        Array.isArray(projectList?.data)
          ? projectList.data
          : projectList?.data?.data || projectService.normalizeList(projectList) || [],
      products: [],
      issues:
  issueResult.items ||
  issueResult.data ||
  issueResult.data?.data ||
  [],
      departments: departmentService.normalizeList(departmentList),
      flocks: flockList || [],
      vehicles: vehicleList || [],
    };
  }

  // Employees are loaded per-sector (not in the bulk reference load above)
  // since the HRM-backed by-sector endpoint is keyed on sector name and can
  // return a large payload across all sectors if left unscoped. Re-runs
  // whenever the chosen sector changes or the sector list itself refreshes.
  // async function loadEmployeesForSector(sectorId) {
  //   if (!sectorId) {
  //     setEmployees([]);
  //     return;
  //   }

  //   const sectorRecord = sectors.find((s) => String(s.id) === String(sectorId));
  //   const sectorNameForApi =
  //     sectorRecord?.name || sectorRecord?.salesPointName || sectorRecord?.code || "";

  //   setEmployeesLoading(true);
  //   try {
  //     const groups = await employeeService.getBySector(sectorNameForApi || null);
  //     const flatEmployees = (groups || []).flatMap((group) => group.employees || []);
  //     const normalized = employeeService.normalizeList(flatEmployees);
  //     setEmployees(normalized);

  //     // Drop a previously-picked employee that doesn't belong to this sector.
  //     setForm((current) =>
  //       current.employeeId && !normalized.some((e) => e.value === current.employeeId)
  //         ? { ...current, employeeId: "" }
  //         : current,
  //     );
  //   } catch {
  //     setEmployees([]);
  //   } finally {
  //     setEmployeesLoading(false);
  //   }
  // }

  async function loadEmployeesForSector(sectorId) {
  if (!sectorId) {
    setEmployees([]);
    return;
  }

  const sectorRecord = sectors.find((s) => String(s.id) === String(sectorId));
  const sectorNameForApi =
    sectorRecord?.name || sectorRecord?.salesPointName || sectorRecord?.code || "";

  setEmployeesLoading(true);
  try {
    const [groups, localEmployees] = await Promise.all([
      employeeService.getBySector(sectorNameForApi || null),
      employeeService.getSalesEmpList().catch(() => []),
    ]);

    // HRM id -> local employees.id (what material issues / custody store)
    const localByHrmId = new Map();
    const localByCode = new Map();
    (localEmployees || []).forEach((l) => {
      if (l.hrmEmployeeId != null) {
        localByHrmId.set(String(l.hrmEmployeeId), l.employeeId);
      }
      // employeeName looks like "Md. Siam Ali (emp-1851)"
      const m = /\(([^)]+)\)\s*$/.exec(l.employeeName || "");
      if (m) localByCode.set(m[1].trim().toLowerCase(), l.employeeId);
    });

    const flatEmployees = (groups || []).flatMap((g) => g.employees || []);
    const normalized = employeeService
      .normalizeList(flatEmployees)
      .map((e) => {
        const code = String(e.emp_id || e.empId || e.employeeCode || "")
          .trim()
          .toLowerCase();
        const localId =
          localByHrmId.get(String(e.employeeId)) ??
          (code ? localByCode.get(code) : undefined);
        if (localId == null) return null; // no local record => can't have issues/custody
        return { ...e, hrmEmployeeId: String(e.employeeId), value: String(localId) };
      })
      .filter(Boolean);

    setEmployees(normalized);

    setForm((current) =>
      current.employeeId && !normalized.some((e) => e.value === String(current.employeeId))
        ? { ...current, employeeId: "" }
        : current,
    );
  } catch {
    setEmployees([]);
  } finally {
    setEmployeesLoading(false);
  }
}

  // Refetch the sector-scoped employee list whenever the selected sector
  // changes, or whenever the sector reference list itself refreshes (e.g.
  // after "Refresh context") since that's what resolves sectorId → sectorName.
  useEffect(() => {
    loadEmployeesForSector(form.sectorId);
  }, [form.sectorId, sectors]);

  // Load custody-based product list for the selected issue type and sector.
  // This mirrors Current Stock: it returns every product with an active custody
  // assignment of the requested type in this sector, regardless of issue status.
  useEffect(() => {
    if (!form.sectorId || !issueTypeFilter) {
      setCustodyProducts([]);
      setProductFilter("");
      setSelectedStockIds([]);
      setProductIssues([]);
      return;
    }

    let active = true;
    setCustodyProductsLoading(true);

    const params = {};
    if (issueTypeValueFilter) {
      params.issueTypeValueId = issueTypeValueFilter;
    }

    materialReturnService
      .getCustodyProducts(form.sectorId, issueTypeFilter, params)
      .then((items) => {
        if (active) {
          setCustodyProducts(items || []);
        }
      })
      .catch(() => {
        if (active) {
          setCustodyProducts([]);
        }
      })
      .finally(() => {
        if (active) {
          setCustodyProductsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [form.sectorId, issueTypeFilter, issueTypeValueFilter]);

  // Once an issue type is chosen, load the matching material issues; picking
  // a product narrows the same list further. `statuses` must be a comma
  // string — buildQuery serializes arrays as repeated keys and PHP only keeps
  // the last one. Sector mode lists sector issues too — they can be linked
  // to the return alongside the direct custody rows.
  useEffect(() => {
    if (!form.sectorId || !issueTypeFilter) {
      setProductIssues([]);
      return;
    }

    let active = true;
    setProductIssuesLoading(true);

    const params = {
      issueType: issueTypeFilter,
      productId: productFilter,
      statuses: 'issued,partially_issued,completed',
      limit: 'all',
    };

    params.sectorId = form.sectorId;
    if (issueTypeValueFilter) {
      const holderParam =
        {
          employee: 'employeeId',
          department: 'departmentId',
          project: 'projectId',
          flock: 'flockId',
          vehicle: 'vehicleId',
        }[issueTypeFilter] || null;
      if (holderParam) {
        params[holderParam] = issueTypeValueFilter;
      }
    }

    materialIssueService
      .getAll(params)
      .then((result) => {
        if (!active) return;
        const records = result.items || result.data || [];
        setProductIssues(records);
      })
      .catch(() => {
        if (active) {
          setProductIssues([]);
        }
      })
      .finally(() => {
        if (active) {
          setProductIssuesLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [form.sectorId, issueTypeFilter, issueTypeValueFilter, productFilter]);

  // NOTE: the old single-product auto-fallback was replaced by the
  // "Direct custody" picker (orphanCustodyOptions) so the user chooses the
  // stock rows explicitly, same as sector direct-custody mode.

  // ─── Initial Load / Edit Load ──────────────────────────────────────────────
  useEffect(() => {
    let active = true;

    async function loadForm() {
      if (!canSubmit) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const [references, existingRecord] = await Promise.all([
          loadReferenceData(),
          isEditMode ? materialReturnService.getOne(id) : Promise.resolve(null),
        ]);

        if (!active) return;

        setCompanies(references.companies);
        setSectors(references.sectors);
        setProjects(references.projects);
        setIssues(references.issues);
        setDepartments(references.departments);
        setFlocks(references.flocks);
        setVehicles(references.vehicles);

        if (existingRecord) {
          setForm({
            companyId: existingRecord.companyId ? String(existingRecord.companyId) : "",
            sectorId: existingRecord.sectorId ? String(existingRecord.sectorId) : "",
            issueIds: existingRecord.issueId ? [String(existingRecord.issueId)] : [],
            returnDate: existingRecord.returnDate || today(),
            returnReason: existingRecord.returnReason || "",
            remarks: existingRecord.remarks || "",
            departmentId: existingRecord.departmentId ? String(existingRecord.departmentId) : "",
            projectId: existingRecord.projectId ? String(existingRecord.projectId) : "",
            employeeId: existingRecord.employeeId ? String(existingRecord.employeeId) : "",
            flockId: existingRecord.flockId ? String(existingRecord.flockId) : "",
            vehicleId: existingRecord.vehicleId ? String(existingRecord.vehicleId) : "",
            issuedToType: existingRecord.issueType || "",
          });
          const initialItems = existingRecord.items?.length
            ? existingRecord.items.map((item) => toFormItem(item))
            : [createMaterialReturnLine()];
          setItems(initialItems);
          setSelectedStockIds(
            initialItems
              .filter((item) => item.stockId && !item.issueItemId)
              .map((item) => String(item.stockId)),
          );
          await productSearch.hydrateIds(
            (existingRecord.items || [])
              .map((item) => item.productId)
              .filter(Boolean),
          );
          setExistingItems(existingRecord.items || []);

          // The saved record only carries one "primary" issueId (current
          // schema limitation — see note near handleSubmit), but individual
          // lines may reference issueItemIds from other issues too if this
          // record was built from a multi-issue return. Collect every
          // distinct issue that shows up so the edit view reflects all of
          // them, not just the primary one.
          const issueIdsToHydrate = new Set();
          if (existingRecord.issueId) {
            issueIdsToHydrate.add(String(existingRecord.issueId));
          }
          (existingRecord.items || []).forEach((item) => {
            if (item.issueId) {
              issueIdsToHydrate.add(String(item.issueId));
            }
          });

          if (issueIdsToHydrate.size > 0) {
            try {
              const records = await Promise.all(
                Array.from(issueIdsToHydrate).map((issueId) =>
                  materialIssueService.getOne(issueId).catch(() => null),
                ),
              );
              if (active) {
                setSelectedIssueRecords(records.filter(Boolean));
                setForm((prev) => ({
                  ...prev,
                  issueIds: Array.from(issueIdsToHydrate),
                }));
              }
            } catch {
              if (active) setSelectedIssueRecords([]);
            }
          }
        }
      } catch (loadError) {
        if (active) {
          setError(
            materialReturnService.getErrorMessage(loadError, "Failed to load the material return form."),
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadForm().catch(() => undefined);
    return () => {
      active = false;
    };
  }, [canSubmit, id, isEditMode]);

  // ─── Auto-set company when only one exists ─────────────────────────────────
  useEffect(() => {
    if (companies.length === 1 && !form.companyId) {
      setFormValue("companyId", String(companies[0].id));
    }
  }, [companies, form.companyId]);

  // ─── Derive company from sector ────────────────────────────────────────────
  useEffect(() => {
    const derivedCompanyId = getCompanyIdFromSector(sectors, form.sectorId);
    if (derivedCompanyId && derivedCompanyId !== String(form.companyId || "")) {
      setFormValue("companyId", derivedCompanyId);
    }
  }, [form.sectorId, sectors]);

  // ─── When sector changes: drop any selected issues that don't belong ──────
  useEffect(() => {
    if (!form.sectorId) return;
    if (!form.issueIds.length) return;

    const staleIds = form.issueIds.filter((issueId) => {
      const currentIssue = issues.find((i) => String(i.id) === String(issueId));
      const issueSectorId = String(currentIssue?.sectorId || "");
      return issueSectorId && issueSectorId !== String(form.sectorId);
    });

    if (staleIds.length === 0) return;

    setFormValue(
      "issueIds",
      form.issueIds.filter((issueId) => !staleIds.includes(issueId)),
    );
    setSelectedIssueRecords((prev) => {
      const dropped = prev.filter((r) => staleIds.includes(String(r.id)));
      const kept = prev.filter((r) => !staleIds.includes(String(r.id)));
      dropped.forEach((issueRecord) => {
        setItems((current) => removeIssueLinesFromItems(current, issueRecord));
      });
      return kept;
    });
    toast.info("Some selected issues were cleared — they belong to a different sector.");
  }, [form.sectorId]);

  // ─── Keep dependent cascade filters from going stale ───────────────────────
  // Changing the issue type invalidates any specific department/employee/etc
  // value that was picked for the previous type, and the product selection.
  useEffect(() => {
    setIssueTypeValueFilter("");
    setProductFilter("");
    setProductIssues([]);
    setFormValue("issueIds", []);
    setSelectedIssueRecords([]);
    setItems([createMaterialReturnLine()]);
  }, [issueTypeFilter]);


  // ─── Form helpers ──────────────────────────────────────────────────────────
  function setFormValue(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateLine(index, key, value) {
    setItems((current) => {
      const next = [...current];
      next[index] = { ...next[index], [key]: value };
      return next;
    });
  }


  const renderReturnSerialPicker = (item, index) => {
    if (!item?.productId) return null;
    const issue = selectedIssueRecords.find((record) =>
      (record.items || []).some((li) => String(li.id) === String(item.issueItemId))
    );
    const type = item.custodyType || issue?.issueType || issueTypeFilter || '';
    const holderKeys = { vehicle: 'vehicleId', employee: 'employeeId', department: 'departmentId', project: 'projectId', flock: 'flockId', sector: 'sectorId' };
    const holder = item.custodyHolderId || issue?.[holderKeys[type]] || issue?.issueTypeId || (type === 'sector' ? form.sectorId : issueTypeValueFilter);
    return <ReturnSerialPicker line={item} sectorId={form.sectorId} companyId={form.companyId}
      holderType={type} holderId={holder} issueItemId={item.issueItemId}
      onChange={(value) => updateLine(index, 'serialNo', value)} />;
  };

  function removeLine(index) {
  const targetItem = items[index];
  const targetKey = targetItem?.clientKey;

  setItems((current) => {
    if (current.length === 1) return [createMaterialReturnLine()];
    return current.filter((line) => line.clientKey !== targetKey);
  });

  if (targetItem?.id) {
    setExistingItems((current) =>
      current.filter((e) => String(e.id) !== String(targetItem.id))
    );
  }
}
  function appendLine() {
    setItems((current) => [...current, createMaterialReturnLine()]);
  }

  // Add a direct return line from a custody product when no matching issue exists.
  function addCustodyDirectLine(custody) {
    setItems((current) => {
      const cleaned = current.filter((line) => line.productId || line.issueItemId || line.stockId);
      const defaultQty = custody.qty > 0 ? custody.qty : 1;

      return [
        ...cleaned,
        createMaterialReturnLine({
          stockId: custody.stockId,
          productId: String(custody.productId),
          returnedQty: String(defaultQty),
          uomId: custody.uomId ? String(custody.uomId) : "",
          custodyType: issueTypeFilter || null,
          custodyHolderId: issueTypeFilter === "sector" ? form.sectorId : (issueTypeValueFilter || null),
          acceptedQty: "0",
          rejectedQty: "0",
          condition: "good",
          batchNo: custody.batchNo || "",
          lotNo: custody.lotNo || "",
          serialNo: "",
        }),
      ];
    });
  }

  // Multi-select product picker for sector mode. Each selected stock row
  // becomes one direct custody return line; deselecting removes the
  // picker-created line. Issue lines and manual lines are left untouched.
  function syncDirectLines(values) {
    const selectedSet = new Set((values || []).map(String));
    setItems((current) => {
      const kept = current.filter(
        (line) =>
          !line.stockId ||
          line.id ||
          selectedSet.has(String(line.stockId)),
      );

      const existingStockIds = new Set(kept.map((line) => String(line.stockId)));
      const additions = [];

      (values || []).forEach((value) => {
        if (existingStockIds.has(String(value))) return;
        const source = custodyProducts.find((c) => String(c.stockId) === String(value));
        if (!source) return;

        const defaultQty = source.qty > 0 ? source.qty : 1;
        additions.push(
          createMaterialReturnLine({
            stockId: source.stockId,
            productId: String(source.productId),
            returnedQty: String(defaultQty),
            uomId: source.uomId ? String(source.uomId) : "",
            custodyType: issueTypeFilter || null,
            custodyHolderId:
              issueTypeFilter === "sector"
                ? form.sectorId
                : issueTypeValueFilter || null,
            acceptedQty: "0",
            rejectedQty: "0",
            condition: "good",
            batchNo: source.batchNo || "",
            lotNo: source.lotNo || "",
            serialNo: "",
          }),
        );
      });

      const next = [
        ...kept.filter((line) => line.productId || line.issueItemId || line.stockId),
        ...additions,
      ];
      return next.length ? next : [createMaterialReturnLine()];
    });
  }

  // One-click add/remove of an issue line into the return. Checking a box
  // adds a fully-formed return line (qty defaulted to whatever is still
  // returnable); unchecking removes that line from what gets submitted —
  // the issue line itself stays visible so it can be re-checked later.
  function toggleIssueLine(issueLine, nextChecked) {
    setItems((current) => {
      const exists = current.some(
        (line) => String(line.issueItemId) === String(issueLine.id),
      );

      if (nextChecked && !exists) {
        // Drop any still-blank placeholder line before adding a real one.
        const cleaned = current.filter((line) => line.productId || line.issueItemId);
        const returnableQty = Math.max(
          Number(issueLine.issuedQty || 0) - Number(issueLine.returnedQty || 0),
          0,
        );
        const defaultQty = returnableQty > 0 ? returnableQty : 1;

        return [
          ...cleaned,
          createMaterialReturnLine({
            issueItemId: issueLine.id,
            productId: String(issueLine.productId),
            returnedQty: String(defaultQty),
            ...normalizeUomFromApi(issueLine),
            acceptedQty: "0",
            rejectedQty: "0",
            condition: "good",
            batchNo: resolveIssueLineBatch(issueLine),
            lotNo: resolveIssueLineLot(issueLine),
            serialNo: "",
          }),
        ];
      }

      if (!nextChecked && exists) {
        return current.filter(
          (line) => String(line.issueItemId) !== String(issueLine.id),
        );
      }

      return current;
    });
  }

  // ─── Multi-issue selection ──────────────────────────────────────────────
  // Checking an issue only makes its lines *available* in Step 4 — nothing
  // is auto-selected. The user ticks each line they actually want to return
  // (see toggleIssueLine). Existing items are preserved so several issues
  // can still be combined into one return.
  function addIssueLinesToItems(currentItems /*, issueRecord */) {
    const cleaned = currentItems.filter((line) => line.productId || line.issueItemId);
    return cleaned.length ? cleaned : [createMaterialReturnLine()];
  }

  function removeIssueLinesFromItems(currentItems, issueRecord) {
    const idsToRemove = new Set((issueRecord.items || []).map((i) => String(i.id)));
    const filtered = currentItems.filter(
      (line) => !idsToRemove.has(String(line.issueItemId)),
    );
    return filtered.length ? filtered : [createMaterialReturnLine()];
  }

  // Checking/unchecking an issue in the Step 2 picker. Checking loads that
  // issue's full record and merges its returnable lines in; unchecking
  // drops that issue's lines back out. Multiple issues can be checked at
  // once — that's what lets one return cover several source issues.
  async function toggleIssueSelection(issue, nextChecked) {
    const issueIdStr = String(issue.id ?? issue.value);

    if (nextChecked) {
      if (!form.issueIds.includes(issueIdStr)) {
        setFormValue("issueIds", [...form.issueIds, issueIdStr]);
      }

      try {
        const response = await materialIssueService.getOne(issueIdStr);
        const issueRecord = response.data || response;

        setSelectedIssueRecords((prev) =>
          prev.some((r) => String(r.id) === issueIdStr) ? prev : [...prev, issueRecord],
        );
        setItems((current) => addIssueLinesToItems(current, issueRecord));

        if (!form.sectorId && issueRecord.sectorId) {
          setFormValue("sectorId", String(issueRecord.sectorId));
        }
      } catch {
        setError("Failed to load the selected issue.");
        setFormValue(
          "issueIds",
          form.issueIds.filter((val) => val !== issueIdStr),
        );
      }
      return;
    }

    setFormValue(
      "issueIds",
      form.issueIds.filter((val) => val !== issueIdStr),
    );

    const target = selectedIssueRecords.find((r) => String(r.id) === issueIdStr);
    setSelectedIssueRecords((prev) => prev.filter((r) => String(r.id) !== issueIdStr));
    if (target) {
      setItems((current) => removeIssueLinesFromItems(current, target));
    }
  }

  // ─── Sync handlers ─────────────────────────────────────────────────────────
  async function syncContextSection() {
    setContextSyncing(true);
    setError("");
    try {
      const references = await loadReferenceData();
      setCompanies(references.companies);
      setSectors(references.sectors);
      setProjects(references.projects);
      setIssues(references.issues);
      setDepartments(references.departments);
      setFlocks(references.flocks);
      setVehicles(references.vehicles);
      toast.success("Return context refreshed.");
    } catch (syncError) {
      const message = materialReturnService.getErrorMessage(syncError, "Failed to refresh return context.");
      setError(message);
      toast.error(message);
    } finally {
      setContextSyncing(false);
    }
  }

async function syncReturnLinesSection() {
  if (
    items.some((item) => item.issueItemId) &&
    !window.confirm(
      "Refreshing will reset your line selections back to the current issue data. Continue?",
    )
  ) {
    return;
  }

  setLinesSyncing(true);
  setError("");

  try {
    if (form.issueIds.length) {
      const records = await Promise.all(
        form.issueIds.map((issueId) =>
          materialIssueService.getOne(issueId).then((res) => res.data || res),
        ),
      );

      setSelectedIssueRecords(records);
      setItems(
        records.reduce(
          (acc, issueRecord) => addIssueLinesToItems(acc, issueRecord),
          [],
        ),
      );
    }

    toast.success("Return lines refreshed.");

  } catch (syncError) {

    const message = materialReturnService.getErrorMessage(
      syncError,
      "Failed to refresh return lines."
    );

    setError(message);
    toast.error(message);

  } finally {
    setLinesSyncing(false);
  }
}
  // ─── Submit ────────────────────────────────────────────────────────────────
  async function handleSubmit() {
    if (!canSubmit) {
      toast.error(`You do not have permission to ${isEditMode ? "update" : "create"} material returns.`);
      return;
    }

    if (!form.sectorId) {
      toast.error("Please select a sector first.");
      return;
    }

    if (!form.issueIds.length && validItemCount === 0) {
      toast.error("Please select a product and at least one issue or return line.");
      return;
    }

    if (!form.returnDate) {
      toast.error("Return date is required.");
      return;
    }

    // Sector-lock validation: return sector must match every selected issue's sector
    const mismatchedIssue = selectedIssueRecords.find(
      (issueRecord) => issueRecord?.sectorId && String(issueRecord.sectorId) !== String(form.sectorId),
    );
    if (mismatchedIssue) {
      toast.error("Return sector must match the original issue sector. You cannot return across sectors.");
      return;
    }

    // A line with a product chosen must have a real (>0) returned quantity —
    // never silently drop an incomplete/zero-value line, block the submit
    // and tell the person exactly what to fix instead.
    const incompleteLine = items.find((item) => {
      if (!item.productId) return false;
      const qty = Number(item.returnedQty);
      return !Number.isFinite(qty) || qty <= 0;
    });
    if (incompleteLine) {
      toast.error("Every return line with a product selected needs a returned quantity greater than 0.");
      return;
    }

    // Serial-tracked products: exactly one serial per returned unit is required.
    const serialMissingLine = items.find((item) => {
      if (!item.productId || !serialTrackedProducts.get(String(item.productId))) return false;
      const qty = Math.floor(Number(item.returnedQty) || 0);
      const picked = String(item.serialNo || "").split(",").map((x) => x.trim()).filter(Boolean);
      return qty > 0 && picked.length !== qty;
    });
    if (serialMissingLine) {
      const need = Math.floor(Number(serialMissingLine.returnedQty) || 0);
      toast.error(`Serial No is required: select exactly ${need} serial number(s) for each serial-tracked return line.`);
      return;
    }

   const validItems = items
  .map((item) => {
    const issueRecord = selectedIssueRecords.find(
      (issue) =>
        (issue.items || []).some(
          (line) =>
            String(line.id) === String(item.issueItemId)
        )
    );

    const sourceType = String(
      issueRecord?.issueType || ""
    ).toLowerCase();

    const issueHolderFields = {
      employee: "employeeId",
      vehicle: "vehicleId",
      flock: "flockId",
      department: "departmentId",
      project: "projectId",
    };

    const issueHolderId =
      sourceType === "sector"
        ? issueRecord?.issueTypeId ??
          issueRecord?.sectorId
        : issueRecord?.[
            issueHolderFields[sourceType]
          ] ?? issueRecord?.issueTypeId;

    const custodyType =
      item.custodyType ||
      (item.issueItemId ? sourceType : issueTypeFilter) ||
      null;

    const custodyHolderId =
      item.custodyHolderId ??
      (item.issueItemId
        ? issueHolderId
        : issueTypeFilter === "sector"
          ? form.sectorId
          : issueTypeValueFilter || null);

    return {
      ...item,

      productId: Number(item.productId),

      issueItemId: item.issueItemId
        ? Number(item.issueItemId)
        : null,

      // Do not invent a stock ID.
      // Preserve the exact selected stock reference.
      stockId: item.stockId
        ? Number(item.stockId)
        : null,

      returnedQty: Number(item.returnedQty),
      acceptedQty: Number(item.acceptedQty || 0),
      rejectedQty: Number(item.rejectedQty || 0),

      custodyType,

      custodyHolderId:
        custodyHolderId != null &&
        custodyHolderId !== ""
          ? Number(custodyHolderId)
          : null,
    };
  })
  .filter(
    (item) =>
      item.productId > 0 &&
      item.returnedQty > 0
  );

    if (validItems.length === 0) {
      toast.error("Add at least one return line with a product and returned quantity.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      // NOTE: `material_returns.issueId` is a single-column FK on the
      // current schema, so only the first selected issue can be stored as
      // the record's "primary" issue there. Every line still carries its
      // own issueItemId (see validItems above), which is what actually
      // ties each return line back to its real source issue — that part
      // works correctly for any number of issues. Storing the full list of
      // selected issues against the return itself would need a schema
      // change (e.g. a material_return_issues pivot table).
      const primaryIssueId = form.issueIds[0];
      const HOLDER_FIELD_MAP = {
          department: "departmentId",
          project: "projectId",
          employee: "employeeId",
          flock: "flockId",
          vehicle: "vehicleId",
        };

        const selectedHolderField = HOLDER_FIELD_MAP[issueTypeFilter];

        const selectedHolderId =
          issueTypeValueFilter &&
          Number.isInteger(Number(issueTypeValueFilter)) &&
          Number(issueTypeValueFilter) > 0
            ? Number(issueTypeValueFilter)
            : null;

        const selectedHolderData = {};

        if (selectedHolderField && selectedHolderId) {
          selectedHolderData[selectedHolderField] = selectedHolderId;
        }

        // A single linked issue can supply its own holder.
        // For multiple issues, don't arbitrarily copy a holder
        // from the first issue to the whole return header.
        const sourceIssue =
          selectedIssueRecords.length === 1
            ? selectedIssueRecords[0]
            : null;

        const resolveHeaderId = (field) => {
          if (
            selectedHolderField === field &&
            selectedHolderId !== null
          ) {
            return selectedHolderId;
          }

          if (sourceIssue?.[field] != null) {
            return Number(sourceIssue[field]);
          }

          return form[field] ? Number(form[field]) : null;
        };

      const payload = {
        companyId: Number(form.companyId),
        sectorId: Number(form.sectorId),

        issueId: primaryIssueId
          ? Number(primaryIssueId)
          : null,

        issueIds: form.issueIds.map(Number),

        returnDate: form.returnDate,
        returnReason: form.returnReason || null,
        remarks: form.remarks || null,

        returnedBy: Number(user.id),
        createdBy: Number(user.id),

        departmentId: resolveHeaderId("departmentId"),
        projectId: resolveHeaderId("projectId"),
        employeeId: resolveHeaderId("employeeId"),
        flockId: resolveHeaderId("flockId"),
        vehicleId: resolveHeaderId("vehicleId"),

        // Preserve the original issue's ID-based type
        // where a type-specific selection exists.
        returnTypeId: selectedHolderId,
      };

      const materialReturn = isEditMode
        ? await materialReturnService.update(id, payload)
        : await materialReturnService.create(payload);

      await materialReturnService.syncItems(materialReturn.id, validItems, existingItems);

      setExistingItems(validItems.map((item) => ({ ...item })));

      toast.success(`Material return ${isEditMode ? "updated" : "created"} successfully.`);
      prefetchNavigate("/material-returns", { source: "workflow-action" });
    } catch (saveError) {
      const message = materialReturnService.getErrorMessage(
        saveError,
        `Unable to ${isEditMode ? "update" : "create"} the material return.`,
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
    setItems([createMaterialReturnLine()]);
    setSelectedIssueRecords([]);
    setExistingItems([]);
    setUnassignedItems([]);
    setIssueTypeFilter("");
    setIssueTypeValueFilter("");
    setProductFilter("");
    setSelectedStockIds([]);
    setError("");
  }

  // ─── Derived / Memo ────────────────────────────────────────────────────────
  const filteredSectors = useMemo(() => allSectorsForForms(sectors), [sectors]);

  const sectorOptions = useMemo(
    () => filteredSectors.map((sector) => buildSectorOption(sector)),
    [filteredSectors],
  );

  /**
   * KEY BUSINESS LOGIC:
   * Issues are narrowed by a cascade: sector → issue type → product →
   * stock condition. Only "completed" issues (i.e. fully issued, so there
   * is something real to return) ever show up here — and issues that have
   * already been fully returned (nothing left to return) are excluded too.
   */
  const sectorFilteredIssues = useMemo(
    () =>
      issues.filter((issue) => {
        const status = String(issue.status || "").trim().toLowerCase();
        return (
          String(issue.sectorId) === String(form.sectorId) &&
          status === "completed" &&
          issueHasReturnableQty(issue)
        );
      }),
    [issues, form.sectorId],
  );

  const issueTypeFilteredIssues = useMemo(
    () =>
      issueTypeFilter
        ? sectorFilteredIssues.filter(
            (issue) => (issue.issueType || "sector") === issueTypeFilter,
          )
        : sectorFilteredIssues,
    [sectorFilteredIssues, issueTypeFilter],
  );

  // Second-tier: once a type (e.g. Employee) is chosen, narrow to the one
  // specific department/project/employee/flock/vehicle selected.
  const issueTypeValueFilteredIssues = useMemo(
    () =>
      issueTypeValueFilter
        ? issueTypeFilteredIssues.filter((issue) =>
            issueMatchesTypeValue(issue, issueTypeFilter, issueTypeValueFilter),
          )
        : issueTypeFilteredIssues,
    [issueTypeFilteredIssues, issueTypeFilter, issueTypeValueFilter],
  );

  const productFilteredIssues = useMemo(
    () =>
      productFilter
        ? issueTypeValueFilteredIssues.filter((issue) =>
            issueMatchesProduct(issue, productFilter),
          )
        : issueTypeValueFilteredIssues,
    [issueTypeValueFilteredIssues, productFilter],
  );

  const filteredIssues = productFilteredIssues;

  // Sector mode: the multi-select picks custody stock rows — map them to
  // productIds so the issue sidebar narrows to issues containing those
  // products (empty selection shows every sector issue).
  const selectedCustodyProductIds = useMemo(() => {
    const ids = new Set();
    (selectedStockIds || []).forEach((stockId) => {
      const row = custodyProducts.find((c) => String(c.stockId) === String(stockId));
      if (row?.productId != null) ids.add(String(row.productId));
    });
    return ids;
  }, [selectedStockIds, custodyProducts]);

  // Issues still available to pick — once an issue is checked (added to
  // form.issueIds) it drops out of this list, since it now lives in Step 4
  // instead. When a product is selected we only show issues for that product;
  // in sector mode the custody stock-row selection narrows it by product.
  const availableIssues = useMemo(
    () => productIssues.filter((issue) =>
      !form.issueIds.includes(String(issue.id))
      && issueHasReturnableQty(issue)
      && (!isDirectCustodyMode
        || selectedCustodyProductIds.size === 0
        || !Array.isArray(issue.items) || issue.items.length === 0
        || issue.items.some((line) => selectedCustodyProductIds.has(String(line.productId)))),
    ),
    [productIssues, form.issueIds, isDirectCustodyMode, selectedCustodyProductIds],
  );

  const issueOptions = useMemo(
    () => filteredIssues.map(buildIssueOption),
    [filteredIssues],
  );

  // Product filter is scoped to only products that actually appear on the
  // currently cascaded issues (sector → type → specific value) — never the
  // full catalog. If none of the in-scope issues issued anything, this
  // comes back empty and the dropdown shows "No product is issued".
  const issueScopedProductOptions = useMemo(() => {
    const map = new Map();

    issueTypeValueFilteredIssues.forEach((issue) => {
      (issue.items || []).forEach((line) => {
        const productId = String(line.productId ?? "");
        if (!productId || map.has(productId)) return;
        const product = products.find((p) => String(p.id) === productId);
        map.set(
          productId,
          product
            ? buildProductOption(product)
            : { value: productId, label: resolveIssueLineProductName(line) },
        );
      });
    });

    return Array.from(map.values());
  }, [issueTypeValueFilteredIssues, products]);

  const custodyProductOptions = useMemo(() => {
    return (custodyProducts || []).map((item) => {
      const extra = [item.batchNo, item.lotNo, item.serialNo].filter(Boolean).join(" / ");
      const label = extra
        ? `${item.productName} (${item.sku}) · ${extra}`
        : `${item.productName} (${item.sku})`;

      return {
        value: String(item.stockId),
        productValue: String(item.productId),
        label,
        secondary: `${formatQty(item.qty)} ${item.uom || "pcs"} in ${item.sectorName}`,
        raw: item,
      };
    });
  }, [custodyProducts]);

  // Entity modes pick product, not stock row — the issue(s) for that product
  // are then loaded. Sector mode picks stock rows directly.
  const entityProductOptions = useMemo(() => {
    const map = new Map();
    (custodyProducts || []).forEach((item) => {
      const productId = String(item.productId);
      if (map.has(productId)) return;
      map.set(productId, {
        value: productId,
        productValue: productId,
        label: [item.productName, item.sku].filter(Boolean).join(" "),
        raw: item,
      });
    });
    return Array.from(map.values());
  }, [custodyProducts]);

  const currentProductOptions = custodyProductOptions;

  // Entity modes (vehicle/employee/...): custody stock rows whose product has
  // NO issue line left to return against (issue fully returned, or the custody
  // row isn't tied to any visible issue). These are offered as a direct
  // custody return, exactly like sector mode. Products that still have a
  // returnable issue line keep using the Issue Reference flow.
  const orphanCustodyOptions = useMemo(() => {
    if (isDirectCustodyMode || productIssuesLoading || custodyProductsLoading) return [];

    // An issue summary without item detail can't be ruled out -> don't offer direct rows.
    if (productIssues.some((issue) => !Array.isArray(issue.items) || issue.items.length === 0)) {
      return [];
    }

    const coveredProductIds = new Set();
    productIssues.forEach((issue) => {
      (issue.items || []).forEach((line) => {
        const returnable = Number(line.issuedQty || 0) - Number(line.returnedQty || 0);
        if (returnable > 0) coveredProductIds.add(String(line.productId));
      });
    });

    return custodyProductOptions.filter((opt) => {
      if (productFilter && String(opt.productValue) !== String(productFilter)) return false;

      // Custody that isn't backed by an issue (opening balance etc.) can never
      // be returned through an Issue Reference, so always offer it directly —
      // even if the same product also has a returnable issue elsewhere.
      if (opt.raw?.sourceKind && opt.raw.sourceKind !== "issue") return true;

      return !coveredProductIds.has(String(opt.productValue));
    });
  }, [
    isDirectCustodyMode,
    productIssues,
    productIssuesLoading,
    custodyProductsLoading,
    custodyProductOptions,
    productFilter,
  ]);

  // If the product filter no longer appears among the products actually
  // available at this cascade level (type/type-value changed), drop it
  // rather than leaving a filter selected that silently hides everything.
  useEffect(() => {
    if (!productFilter) return;
    const pool = entityProductOptions;
    if (!pool.some((opt) => String(opt.value) === String(productFilter))) {
      setProductFilter("");
    }
  }, [entityProductOptions, productFilter]);


  const departmentOptions = useMemo(
    () => departments.map((dept) => ({ value: String(dept.id), label: dept.name || dept.nameEn })),
    [departments],
  );

  const projectOptions = useMemo(
    () => projects.map((p) => ({
      value: String(p.id),
      label: p.projectCode ? `${p.projectName || p.name} • ${p.projectCode}` : (p.projectName || p.name || `Project ${p.id}`),
    })),
    [projects],
  );

  // const employeeOptions = useMemo(
  //   () => employees.map((e) => ({ value: String(e.id || e.value), label: e.fullName || e.name || e.label || `Employee ${e.id}` })),
  //   [employees],
  // );

  // const flockOptions = useMemo(
  //   () => flocks.map((f) => ({ value: String(f.id || f.value), label: f.flockNumber || f.name || f.label || `Flock ${f.id}` })),
  //   [flocks],
  // );

  // const vehicleOptions = useMemo(
  //   () => vehicles.map((v) => ({ value: String(v.id || v.value), label: v.licensePlate || v.name || v.label || `Vehicle ${v.id}` })),
  //   [vehicles],
  // );

const employeeOptions = useMemo(
  () =>
    employees.map((e) => {
      const name =
        e.label ||
        e.fullName ||
        e.name ||
        e.employeeName ||
        `${e.first_name || ""} ${e.last_name || ""}`.trim();

      const empCode = e.emp_id || e.empId ? ` (${e.emp_id || e.empId})` : "";

      return {
        value: String(e.value ?? e.id),
        label: name ? `${name}${empCode}` : `Employee #${e.value ?? e.id}`,
      };
    }),
  [employees],
);


const flockOptions = useMemo(
  () =>
    flocks.map((f) => ({
      value: String(f.value ?? f.id),
      label: f.label ?? `Flock ${f.value ?? f.id}`,
    })),
  [flocks],
);


const vehicleOptions = useMemo(
  () =>
    vehicles.map((v) => ({
      value: String(v.value ?? v.id),
      label: v.label ?? `Vehicle ${v.value ?? v.id}`,
    })),
  [vehicles],
);

  // Options for the second-tier "specific value" picker, keyed by issue type.
  const issueTypeValueOptionsMap = {
    department: departmentOptions,
    project: projectOptions,
    employee: employeeOptions,
    flock: flockOptions,
    vehicle: vehicleOptions,
  };
  const issueTypeValueOptions = issueTypeValueOptionsMap[issueTypeFilter] || [];

  const sectorName = useMemo(
    () =>
      sectorOptions.find((o) => o.value === form.sectorId)?.label ||
      sectors.find((s) => String(s.id) === String(form.sectorId))?.name ||
      "Sector pending",
    [form.sectorId, sectorOptions, sectors],
  );

  const companyName = useMemo(
    () =>
      companies.find((c) => String(c.id) === String(form.companyId))?.nameEn ||
      companies.find((c) => String(c.id) === String(form.companyId))?.name ||
      "Company pending",
    [companies, form.companyId],
  );

  // Per-issue "issued to" label — called per selected issue record rather
  // than memoized, since it's a small pure lookup.
  function getIssuedToLabel(issueRecord) {
    if (!issueRecord) return null;
    const type = issueRecord.issueType || "";
    if (type === "department" && issueRecord.departmentName)
      return { type: "Department", value: issueRecord.departmentName };
    if (type === "project" && issueRecord.projectName)
      return { type: "Project", value: issueRecord.projectName };
    if (type === "employee" && issueRecord.employeeName)
      return { type: "Employee", value: issueRecord.employeeName };
    if (type === "flock" && issueRecord.flockName)
      return { type: "Flock", value: issueRecord.flockName };
    if (type === "vehicle" && issueRecord.vehicleName)
      return { type: "Vehicle", value: issueRecord.vehicleName };
    return { type: "Sector", value: issueRecord.sectorName || sectorName };
  }

  const issuedToSummaryLabel = useMemo(() => {
    if (selectedIssueRecords.length === 0) return undefined;
    if (selectedIssueRecords.length === 1) {
      const label = getIssuedToLabel(selectedIssueRecords[0]);
      return label ? `${label.type}: ${label.value}` : undefined;
    }
    return `${selectedIssueRecords.length} issues selected`;
  }, [selectedIssueRecords]);

  const validItemCount = useMemo(
    () => items.filter((item) => item.productId && Number(item.returnedQty || 0) > 0).length,
    [items],
  );

  const totalReturnedQty = useMemo(
    () => items.reduce((sum, item) => sum + Number(item.returnedQty || 0), 0),
    [items],
  );

  const inspectionBalanceQty = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum + Math.max(Number(item.returnedQty || 0) - Number(item.acceptedQty || 0) - Number(item.rejectedQty || 0), 0),
        0,
      ),
    [items],
  );

  // Flatten every selected issue's items into one list for the Step 4
  // picker, tagging each line with which issue it came from so a
  // multi-issue return stays easy to audit.
  const combinedIssueLines = useMemo(
    () =>
      selectedIssueRecords.flatMap((record) =>
        (record.items || []).map((line) => ({
          ...line,
          sourceIssueId: record.id,
          sourceIssueNo: record.issueNo || `Issue ${record.id}`,
          sourceIssueStatus: record.status,
          sourceIssueSectorName: record.sectorName || sectorName,
          sourceIssueType: record.issueType || "sector",
          sourceIssueRequestedByName: record.requestedByName,
        })),
      ),
    [selectedIssueRecords, sectorName],
  );

  // Same lines, grouped by product for display — one card per product in
  // Step 4, with each contributing issue's line nested inside. The
  // underlying `items` array (what actually gets submitted) still keeps
  // every issue's line fully separate; this is purely a display grouping.
  const groupedIssueLines = useMemo(() => {
    const order = [];
    const map = new Map();

    combinedIssueLines.forEach((line) => {
      const key = String(line.productId);
      if (!map.has(key)) {
        map.set(key, {
          productId: line.productId,
          productName: resolveIssueLineProductName(line),
          lines: [],
        });
        order.push(key);
      }
      map.get(key).lines.push(line);
    });

    return order.map((key) => map.get(key));
  }, [combinedIssueLines]);

  // Direct stock return lines (no issue record) for Step 4.
  const directCustodyItems = useMemo(
    () => items.filter((item) => item.productId && !item.issueItemId),
    [items],
  );

  // Helper to resolve the product display data for a direct custody line.
  const getDirectLineProduct = (item) => {
    return custodyProductOptions.find(
      (opt) => String(opt.value) === String(item.stockId),
    );
  };

  // ─── Step Completion Tracking ──────────────────────────────────────────────
  const step1Done = Boolean(form.sectorId);
  const step2Done = isDirectCustodyMode
    ? step1Done && (selectedStockIds.length > 0 || validItemCount > 0)
    : step1Done && (Boolean(productFilter) || form.issueIds.length > 0 || validItemCount > 0);
  const step3Done = step2Done && Boolean(form.returnDate);
  const step4Done = step3Done && validItemCount > 0;

  // ─── Guard Renders ─────────────────────────────────────────────────────────
  if (!canSubmit) {
    return (
      <div className="space-y-5 pb-10">
        <ScmPageHeader
          title={isEditMode ? "Update Material Return" : "Create Material Return"}
          subtitle="Return internal items back into controlled inventory."
          backLink="/material-returns"
        />
        <ScmAccessScopeNotice
          title={`Material return ${isEditMode ? "update" : "create"} not allowed`}
          message={`This account does not have material-return ${isEditMode ? "update" : "create"} permission.`}
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4 pb-10">
        <div className="h-12 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-700" />
        <div className="h-28 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700" />
        <div className="h-[460px] animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700" />
      </div>
    );
  }

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-5 pb-10">
      <ScmPageHeader
        title={isEditMode ? "Update Material Return" : "Create Material Return"}
        subtitle="Return materials against an issue or return non-entity used stock — sector-locked, auto-filled, and ready to inspect."
        backLink="/material-returns"
      />

      {/* ── Error Banner ── */}
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          <Icon icon="heroicons:exclamation-triangle" className="mt-0.5 shrink-0 text-base" />
          <span>{error}</span>
        </div>
      )}

      {/* ── Summary Cards ── */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Return Sector"
          value={sectorName}
          sub={companyName}
          tone="slate"
        />
        <SummaryCard
          label="Issue Source"
          value={
            form.issueIds.length > 0
              ? form.issueIds.length === 1
                ? selectedIssueRecords[0]?.issueNo || `Issue ${form.issueIds[0]}`
                : `${form.issueIds.length} issues`
              : form.sectorId
              ? isDirectCustodyMode
                ? "Direct custody return"
                : "Select issue(s)"
              : "Select sector first"
          }
          sub={issuedToSummaryLabel}
          tone="cyan"
        />
        <SummaryCard
          label="Return Lines"
          value={`${validItemCount} valid`}
          sub={`${items.length} total`}
          tone="amber"
        />
        <SummaryCard
          label="Return Quantity"
          value={formatQty(totalReturnedQty)}
          sub={`${formatQty(inspectionBalanceQty)} pending inspection`}
          tone="emerald"
        />
      </section>

      <div className="space-y-5">

          <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
            {/* ── Left: Step 1 & 2 cascade + Step 3 details ── */}
            <div className="space-y-5">
              {/* ══ STEP 1 & 2: Sector → Type/Product → Issue/Unassigned ══ */}
              <ScmDetailSection
                title="Step 1 & 2 — Sector, Source & Product"
                subtitle="Return against issued items, or return non-entity used stock from this sector."
                onSync={syncContextSection}
                syncing={contextSyncing}
                syncDisabled={contextSyncing || saving}
                syncLabel="Refresh data"
              >
                {/* Step progress */}
                <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
                  <StepHeader step="1" title="Choose Sector"  done={step1Done} />
                  <Icon icon="heroicons:arrow-right" className="hidden text-slate-400 sm:block" />
                  <StepHeader step="2" title={isDirectCustodyMode ? "Select Products" : "Select Issue(s)"}  done={step2Done} />
                  <Icon icon="heroicons:arrow-right" className="hidden text-slate-400 sm:block" />
                  <StepHeader step="3" title="Confirm Details"  done={step3Done} />
                  <Icon icon="heroicons:arrow-right" className="hidden text-slate-400 sm:block" />
                  <StepHeader step="4" title="Review Lines"  done={step4Done} />
                </div>

                {/* ── Cascade: Sector → Issue Type → Product ── */}
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <FieldGroup
                    label="Return Sector"
                    required
                  >
                    <SearchableSelect
                      options={sectorOptions}
                      value={form.sectorId}
                      onChange={(event) => {
                        const newSectorId = event.target.value;
                        setFormValue("sectorId", newSectorId);
                        setSelectedStockIds([]);
                        setFormValue("issueIds", []);
                        setSelectedIssueRecords([]);
                        setProductFilter("");
                        setItems([createMaterialReturnLine()]);
                      }}
                      placeholder="Select sector first"
                    />
                  </FieldGroup>

                  <FieldGroup label="Issue Type" >
                    <SearchableSelect
                      options={ISSUE_TYPE_OPTIONS}
                      value={issueTypeFilter}
                      onChange={(event) => {
                        setIssueTypeFilter(event.target.value);
                        setIssueTypeValueFilter("");
                        setProductFilter("");
                        setSelectedStockIds([]);
                        setFormValue("issueIds", []);
                        setSelectedIssueRecords([]);
                      }}
                      placeholder="Select issue type"
                      isDisabled={!form.sectorId}
                    />
                  </FieldGroup>

                  {issueTypeFilter === "employee" && employeesLoading && (
                    <FieldGroup label="Select Employee">
                      <div className={READ_ONLY_CLASS}>Loading employees for this sector…</div>
                    </FieldGroup>
                  )}

                  {issueTypeFilter && issueTypeValueOptions.length > 0 && (
                    <FieldGroup label={`Select ${getIssueTypeLabel(issueTypeFilter)}`}>
                      <SearchableSelect
                        options={[
                          { value: "", label: `All ${getIssueTypeLabel(issueTypeFilter).toLowerCase()}s` },
                          ...issueTypeValueOptions,
                        ]}
                        value={issueTypeValueFilter}
                        onChange={(event) => setIssueTypeValueFilter(event.target.value)}
                        placeholder={`All ${getIssueTypeLabel(issueTypeFilter).toLowerCase()}s`}
                        isDisabled={!form.sectorId}
                      />
                    </FieldGroup>
                  )}

                  {isDirectCustodyMode ? (
                    <FieldGroup label="Products / stock rows">
                      <SearchableSelect
                        options={currentProductOptions}
                        value={selectedStockIds}
                        isMultiple
                        formatOptionLabel={renderUnassignedProductOption}
                        onChange={(event) => {
                          const values = event.target.value || [];
                          setSelectedStockIds(values);
                          syncDirectLines(values);
                        }}
                        placeholder={
                          currentProductOptions.length
                            ? "Select custody stock rows to return"
                            : custodyProductsLoading
                              ? "Loading…"
                              : "No product in custody"
                        }
                        isDisabled={!form.sectorId || custodyProductsLoading || currentProductOptions.length === 0}
                      />
                    </FieldGroup>
                  ) : (
                    <>
                    <FieldGroup label="Product">
                      <SearchableSelect
                        options={
                          entityProductOptions.length
                            ? [{ value: "", label: "All products" }, ...entityProductOptions]
                            : [{ value: "", label: custodyProductsLoading ? "Loading…" : "No product in custody" }]
                        }
                        value={productFilter}
                        formatOptionLabel={renderProductOptionLabel}
                        onChange={(event) => {
                          setProductFilter(event.target.value);
                          setFormValue("issueIds", []);
                          setSelectedIssueRecords([]);
                          setSelectedStockIds([]);
                          setItems([createMaterialReturnLine()]);
                        }}
                        placeholder={entityProductOptions.length ? "All products" : custodyProductsLoading ? "Loading…" : "No product in custody"}
                        isDisabled={!form.sectorId || custodyProductsLoading || entityProductOptions.length === 0}
                      />
                    </FieldGroup>

                    {orphanCustodyOptions.length > 0 && (
                      <div className="sm:col-span-2">
                        <FieldGroup label="Direct custody (no issue left to return against)">
                          <SearchableSelect
                            options={orphanCustodyOptions}
                            value={selectedStockIds}
                            isMultiple
                            formatOptionLabel={renderUnassignedProductOption}
                            onChange={(event) => {
                              const values = event.target.value || [];
                              setSelectedStockIds(values);
                              syncDirectLines(values);
                            }}
                            placeholder="Select custody stock rows to return"
                          />
                        </FieldGroup>
                      </div>
                    )}
                    </>
                  )}
                </div>
              </ScmDetailSection>

              {/* ══ STEP 3: Return Details ══ */}
              <ScmDetailSection
                title="Step 3 — Return Details"
                subtitle="Set the return date and reason."
              >
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <FieldGroup label="Return Date" required>
                    <DatePicker
                      id="return_date"
                      value={form.returnDate || ""}
                      placeholder="DD/MM/YYYY"
                      onChange={(dateStr) => setFormValue("returnDate", dateStr)}
                      className={FORM_CONTROL_CLASS}
                    />
                  </FieldGroup>

                  <FieldGroup label="Return Reason">
                    <input
                      value={form.returnReason}
                      onChange={(event) => setFormValue("returnReason", event.target.value)}
                      className={FORM_CONTROL_CLASS}
                      placeholder="e.g. Unused, damage, project complete"
                    />
                  </FieldGroup>

                  <div className="sm:col-span-2 xl:col-span-3">
                    <FieldGroup label="Notes">
                      <textarea
                        rows={3}
                        value={form.remarks}
                        onChange={(event) => setFormValue("remarks", event.target.value)}
                        className={TEXTAREA_CLASS}
                        placeholder="Audit note for inspection, routing, or restocking context"
                      />
                    </FieldGroup>
                  </div>
                </div>
              </ScmDetailSection>
            </div>

            <div>
              <ScmDetailSection
                title="Issue Reference"
                subtitle="Once checked, an issue moves down into Step 4 and drops off this list."
              >
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Issue Reference <span className="text-rose-500">*</span>{" "}
                    <span className="font-normal text-slate-400">— check every issue to include in this return</span>
                  </p>
                </div>
                {form.sectorId && issueTypeFilter && (
                  <p className="mb-2 text-[11px] text-slate-400 dark:text-slate-500">
                    {form.issueIds.length} selected · {availableIssues.length} more available
                  </p>
                )}

                {!form.sectorId || !issueTypeFilter ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
                    {form.sectorId ? "Select an issue type on the left to see matching issues." : "Select a sector on the left to see available issues."}
                  </div>
                ) : productIssuesLoading ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
                    Loading matching issues…
                  </div>
                ) : availableIssues.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
                    {orphanCustodyOptions.length > 0
                      ? "No issue has returnable quantity left. Pick the stock rows under “Direct custody” on the left."
                      : productIssues.length === 0
                        ? "No matching issues for this sector / issue type."
                        : form.issueIds.length > 0
                          ? "All matching issues are already selected below."
                          : "No issues with returnable quantity."}
                  </div>
                ) : (
                  <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
                    {availableIssues.map((issue) => {
                      const issuedTo = getIssuedToLabel(issue);

                      return (
                        <label
                          key={issue.id}
                          className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-900/70"
                        >
                          <input
                            type="checkbox"
                            checked={false}
                            onChange={(event) => toggleIssueSelection(issue, event.target.checked)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 dark:border-slate-600"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                {issue.issueNo || issue.code || `Issue ${issue.id}`}
                              </span>
                              {issue.status && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                  {formatLabel(issue.status)}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              <span>
                                Sector: <span className="font-medium text-slate-700 dark:text-slate-200">{issue.sectorName || sectorName}</span>
                              </span>
                              <span>
                                Type: <span className="font-medium text-slate-700 dark:text-slate-200">{getIssueTypeLabel(issue.issueType || "sector")}</span>
                              </span>
                              {issuedTo && issuedTo.type !== "Sector" && (
                                <span>
                                  {issuedTo.type}: <span className="font-medium text-slate-700 dark:text-slate-200">{issuedTo.value}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </ScmDetailSection>
            </div>
          </div>

          {/* ══ STEP 4: Return Lines ══ */}
          <ScmDetailSection
            title="Step 4 — Return Lines"
            subtitle={
              selectedIssueRecords.length > 0
                ? "Check the items you're returning. Unchecked issue lines are shown for reference only and won't be submitted."
                : isDirectCustodyMode
                ? "Review the custody stock lines you're returning."
                : "Review the lines you're returning."
            }
            onSync={syncReturnLinesSection}
            syncing={linesSyncing}
            syncDisabled={linesSyncing || saving || (!isDirectCustodyMode && !form.issueIds.length && validItemCount === 0)}
            syncLabel="Refresh lines"
          >
            {!form.issueIds.length && directCustodyItems.length === 0 && validItemCount === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-400 dark:border-slate-700 dark:text-slate-500">
                {isDirectCustodyMode
                  ? "Select stock rows on the left or check issues on the right to add return lines."
                  : "Select a product on the left. If it has returnable issues, check them; otherwise pick its stock row under “Direct custody”."}
              </div>
            )}

            {!isDirectCustodyMode && !form.issueIds.length && productFilter && productIssuesLoading && directCustodyItems.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-400 dark:border-slate-700 dark:text-slate-500">
                Loading matching issues / direct stock line…
              </div>
            )}

            {form.issueIds.length > 0 && (
              <div className="space-y-5">
                {/* ── Issue line picker — one card per product, issue lines nested inside ── */}
                {combinedIssueLines.length ? (
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Issue lines ({combinedIssueLines.length})
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500">
                        {
                          combinedIssueLines.filter((li) =>
                            items.some((it) => String(it.issueItemId) === String(li.id)),
                          ).length
                        }{" "}
                        of {combinedIssueLines.length} selected
                      </p>
                    </div>

                    <div className="space-y-3">
                      {groupedIssueLines.map((group) => {
                        const groupTotalReturnedQty = group.lines.reduce((sum, li) => {
                          const it = items.find((i) => String(i.issueItemId) === String(li.id));
                          return sum + (it ? Number(it.returnedQty || 0) : 0);
                        }, 0);
                        const groupSelectedCount = group.lines.filter((li) =>
                          items.some((it) => String(it.issueItemId) === String(li.id)),
                        ).length;

                        return (
                          <div
                            key={group.productId}
                            className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700"
                          >
                            {/* Product header — one line per product */}
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/40">
                              <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                {group.productName}
                              </span>
                              {group.lines.length > 1 && (
                                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                                  {group.lines.length} sources
                                </span>
                              )}
                              {groupSelectedCount > 0 && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                  <Icon icon="heroicons:check" className="text-[10px]" />
                                  Returning {formatQty(groupTotalReturnedQty)}
                                </span>
                              )}
                            </div>

                            {/* Each contributing issue's line, still separate for submission */}
                            <div className="space-y-2 p-2">
                              {group.lines.map((issueLine) => {
                                const itemIndex = items.findIndex(
                                  (it) => String(it.issueItemId) === String(issueLine.id),
                                );
                                const isSelected = itemIndex > -1;
                                const item = isSelected ? items[itemIndex] : null;

                                const issuedQty = Number(issueLine.issuedQty || 0);
                                const prevReturnedQty = Number(issueLine.returnedQty || 0);
                                const returnableQty = Math.max(issuedQty - prevReturnedQty, 0);
                                const returnedQtyNum = isSelected ? Number(item.returnedQty || 0) : 0;
                                const overReturn = isSelected && returnedQtyNum > returnableQty;

                                const batchNo = resolveIssueLineBatch(issueLine);
                                const lotNo = resolveIssueLineLot(issueLine);
                                const serialNo = resolveIssueLineSerial(issueLine);

                                return (
                                  <div
                                    key={issueLine.id}
                                    className={`rounded-xl border shadow-sm transition-colors ${
                                      overReturn
                                        ? "border-rose-300 bg-rose-50/50 dark:border-rose-800/40 dark:bg-rose-950/20"
                                        : isSelected
                                        ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-800/30 dark:bg-emerald-950/20"
                                        : returnableQty <= 0
                                        ? "border-slate-200 bg-slate-50 opacity-60 dark:border-slate-800 dark:bg-slate-900/40"
                                        : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/70"
                                    }`}
                                  >
                                    <label
                                      className={`flex items-start gap-3 p-3 ${
                                        returnableQty <= 0 && !isSelected ? "cursor-not-allowed" : "cursor-pointer"
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isSelected}
                                        disabled={returnableQty <= 0 && !isSelected}
                                        onChange={(event) => toggleIssueLine(issueLine, event.target.checked)}
                                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 dark:border-slate-600"
                                      />
                                     <div className="min-w-0 flex flex-1 items-center gap-3 whitespace-nowrap overflow-x-auto">
                                        {/* Issue identity row — e.g. "MI-2607-0004  Completed  Sector: Sirajganj Depot  Type: Sector  Requested by: Super Admin f" */}
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                          <span className="text-sm font-semibold text-cyan-700 dark:text-cyan-300">
                                            {issueLine.sourceIssueNo}
                                          </span>
                                          {issueLine.sourceIssueStatus && (
                                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                              {formatLabel(issueLine.sourceIssueStatus)}
                                            </span>
                                          )}
                                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Sector: <span className="font-medium text-slate-700 dark:text-slate-200">{issueLine.sourceIssueSectorName}</span>
                                          </span>
                                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Type: <span className="font-medium text-slate-700 dark:text-slate-200">{getIssueTypeLabel(issueLine.sourceIssueType)}</span>
                                          </span>
                                          {issueLine.sourceIssueRequestedByName && (
                                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                              Requested by: <span className="font-medium text-slate-700 dark:text-slate-200">{issueLine.sourceIssueRequestedByName}</span>
                                            </span>
                                          )}
                                          <button
                                            type="button"
                                            onClick={(event) => {
                                              event.preventDefault();
                                              event.stopPropagation();
                                              toggleIssueSelection({ id: issueLine.sourceIssueId }, false);
                                            }}
                                            title="Remove this issue from the return"
                                            className="ml-auto rounded-lg bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-50 dark:bg-slate-900 dark:ring-rose-900/40"
                                          >
                                            X
                                          </button>
                                        </div>

                                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                          {batchNo && (
                                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                              Batch: {batchNo}
                                            </span>
                                          )}
                                          {lotNo && (
                                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                              Lot: {lotNo}
                                            </span>
                                          )}
                                          {serialNo && (
                                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                              Serial: {serialNo}
                                            </span>
                                          )}
                                          {isSelected && (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                              <Icon icon="heroicons:check" className="text-[10px]" />
                                              Selected
                                            </span>
                                          )}
                                          {overReturn && (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                                              <Icon icon="heroicons:exclamation-triangle" className="text-[10px]" />
                                              Exceeds returnable qty
                                            </span>
                                          )}
                                          {returnableQty <= 0 && (
                                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-400">
                                              Fully returned
                                            </span>
                                          )}
                                        </div>
                                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                          <span>Issued: {formatQty(issuedQty)}</span>
                                          <span>Prev. returned: {formatQty(prevReturnedQty)}</span>
                                          <span>Returnable: {formatQty(returnableQty)}</span>
                                        </div>
                                      </div>
                                    </label>

                                    {/* Editable fields only appear once the line is checked */}
                                    {isSelected && (
                                      <div className="border-t border-emerald-200/70 px-3 pb-3 pt-3 dark:border-emerald-900/30">
                                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                                          <FieldGroup label="Returned Qty" required>
                                            <input
                                              type="number"
                                              min="0.0001"
                                              step="0.0001"
                                              value={item.returnedQty}
                                              onChange={(event) =>
                                                updateLine(itemIndex, "returnedQty", event.target.value)
                                              }
                                              className={`${FORM_CONTROL_CLASS} ${
                                                overReturn ? "border-rose-400 focus:ring-rose-400" : ""
                                              }`}
                                            />
                                          </FieldGroup>

                                          <FieldGroup label="Condition">
                                            <select
                                              value={item.condition}
                                              onChange={(event) => updateLine(itemIndex, "condition", event.target.value)}
                                              className={FORM_CONTROL_CLASS}
                                            >
                                              <option value="good">Good</option>
                                              <option value="damaged">Damaged</option>
                                              <option value="expired">Expired</option>
                                              <option value="needs_repair">Needs repair</option>
                                            </select>
                                          </FieldGroup>

                                          <FieldGroup label="UOM">
                                            <UomSelect
                                              value={item.uomId}
                                              onChange={(value) => updateLine(itemIndex, "uomId", value)}
                                              productId={item.productId}
                                              usage="issue"
                                              disabled={!item.productId}
                                              placeholder="Auto-filled"
                                            />
                                          </FieldGroup>

                                          {renderReturnSerialPicker(item, itemIndex)}
                                          <FieldGroup label="Line Note" >
                                            <input
                                              value={item.remarks}
                                              onChange={(event) => updateLine(itemIndex, "remarks", event.target.value)}
                                              className={FORM_CONTROL_CLASS}
                                              placeholder="Optional note"
                                            />
                                          </FieldGroup>
                                        </div>

                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
                    Selected issue(s) have no lines available to return.
                  </div>
                )}

                {/* ── Manual lines (products not tied to the issue) ── */}
                {items.some((item) => !item.issueItemId) && (
                  <div>
                    <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Manual lines
                    </p>
                    <div className="space-y-3">
                      {items.map((item, index) => {
                        if (item.issueItemId) return null;
                        const returnedQtyNum = Number(item.returnedQty || 0);

                        return (
                          <div
                            key={item.clientKey}
                            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/70"
                          >
                            <div className="mb-3 flex items-center justify-between gap-3">
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                Manual line
                              </span>
                              <button
                                type="button"
                                onClick={() => removeLine(index)}
                                className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-100 dark:bg-rose-950/30 dark:text-rose-300"
                              >
                                Remove
                              </button>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                              <FieldGroup label="Product" required>
                                <ScmAsyncProductSelect
                                  value={item.productId}
                                  onChange={(productId, option) => {
                                    const selectedProduct = option?.raw
                                      || productSearch.getProduct(productId);
                                    updateLine(index, "productId", productId);
                                    if (item.stockId) {
                                      // If the user changes a product that
                                      // came from an unassigned stock row, the
                                      // original stockId is no longer valid.
                                      updateLine(index, "stockId", null);
                                    }
                                    if (selectedProduct) {
                                      updateLine(index, "uomId", resolveDefaultUomId(selectedProduct, "issue"));
                                    }
                                  }}
                                  isDisabled={Boolean(item.stockId)}
                                  searchController={productSearch}
                                  placeholder="Type at least 2 characters to search"
                                />
                              </FieldGroup>

                              <FieldGroup label="Returned Qty" required>
                                <input
                                  type="number"
                                  min="0.0001"
                                  step="0.0001"
                                  value={item.returnedQty}
                                  onChange={(event) => updateLine(index, "returnedQty", event.target.value)}
                                  className={FORM_CONTROL_CLASS}
                                />
                              </FieldGroup>

                              <FieldGroup label="Condition">
                                <select
                                  value={item.condition}
                                  onChange={(event) => updateLine(index, "condition", event.target.value)}
                                  className={FORM_CONTROL_CLASS}
                                >
                                  <option value="good">Good</option>
                                  <option value="damaged">Damaged</option>
                                  <option value="expired">Expired</option>
                                  <option value="needs_repair">Needs repair</option>
                                </select>
                              </FieldGroup>

                              <FieldGroup label="UOM">
                                <UomSelect
                                  value={item.uomId}
                                  onChange={(value) => updateLine(index, "uomId", value)}
                                  productId={item.productId}
                                  usage="issue"
                                  disabled={!item.productId}
                                  placeholder="Auto-filled"
                                />
                              </FieldGroup>

                              {renderReturnSerialPicker(item, index)}
                              <FieldGroup label="Line Note">
                                <input
                                  value={item.remarks}
                                  onChange={(event) => updateLine(index, "remarks", event.target.value)}
                                  className={FORM_CONTROL_CLASS}
                                  placeholder="Optional note"
                                />
                              </FieldGroup>

                              <div className={READ_ONLY_CLASS}>
                                Pending insp.:{" "}
                                {formatQty(
                                  Math.max(
                                    returnedQtyNum -
                                      Number(item.acceptedQty || 0) -
                                      Number(item.rejectedQty || 0),
                                    0,
                                  ),
                                )}
                              </div>
                            </div>

                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => appendLine()}
                  className="mt-2 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-50 dark:bg-slate-900 dark:text-emerald-300 dark:ring-emerald-900/40 dark:hover:bg-emerald-950/20"
                >
                  <Icon icon="heroicons:plus" className="text-sm" />
                  Add manual return line (product not on this issue)
                </button>
              </div>
            )}

            {/* ── Direct custody return lines (no matching issue record) ── */}
            {directCustodyItems.length > 0 && (
              <div className="space-y-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Direct stock return lines
                  </p>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    {directCustodyItems.length} line(s)
                  </p>
                </div>

                {directCustodyItems.map((item, index) => {
                  const originalIndex = items.findIndex(
                    (it) => it.clientKey === item.clientKey,
                  );
                  const option = getDirectLineProduct(item);
                  const productName = option?.raw?.productName || productSearch.getProduct(item.productId)?.productName || "Unknown product";
                  const sku = option?.raw?.sku || "";
                  const custody = option?.raw;
                  const returnedQtyNum = Number(item.returnedQty || 0);
                  const maxQty = Number(custody?.qty || returnedQtyNum || 0);
                  const overReturn = custody && returnedQtyNum > maxQty;

                  const batchNo = item.batchNo || custody?.batchNo;
                  const lotNo = item.lotNo || custody?.lotNo;
                  const serialNo = item.serialNo || custody?.serialNo;

                  return (
                    <div
                      key={item.clientKey}
                      className={`overflow-hidden rounded-2xl border shadow-sm transition-colors ${
                        overReturn
                          ? "border-rose-300 bg-rose-50/50 dark:border-rose-800/40 dark:bg-rose-950/20"
                          : "border-emerald-200 bg-emerald-50/40 dark:border-emerald-800/30 dark:bg-emerald-950/20"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/40">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {productName} {sku && `(${sku})`}
                          </span>
                          {custody && (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                              In custody: {formatQty(custody.qty)} {custody.uom || "pcs"}
                            </span>
                          )}
                          {overReturn && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                              <Icon icon="heroicons:exclamation-triangle" className="text-[10px]" />
                              Exceeds custody qty
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeLine(originalIndex)}
                          className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-50 dark:bg-slate-900 dark:text-rose-300 dark:ring-rose-900/40"
                        >
                          Remove
                        </button>
                      </div>

                      <div className="p-3">
                        <div className="mb-3 flex flex-wrap gap-1.5">
                          {batchNo && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              Batch: {batchNo}
                            </span>
                          )}
                          {lotNo && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              Lot: {lotNo}
                            </span>
                          )}
                          {serialNo && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              Serial: {serialNo}
                            </span>
                          )}
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            Stock ID: {item.stockId}
                          </span>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                          <FieldGroup label="Returned Qty" required>
                            <input
                              type="number"
                              min="0.0001"
                              step="0.0001"
                              value={item.returnedQty}
                              onChange={(event) =>
                                updateLine(originalIndex, "returnedQty", event.target.value)
                              }
                              className={`${FORM_CONTROL_CLASS} ${
                                overReturn ? "border-rose-400 focus:ring-rose-400" : ""
                              }`}
                            />
                          </FieldGroup>

                          <FieldGroup label="Condition">
                            <select
                              value={item.condition}
                              onChange={(event) => updateLine(originalIndex, "condition", event.target.value)}
                              className={FORM_CONTROL_CLASS}
                            >
                              <option value="good">Good</option>
                              <option value="damaged">Damaged</option>
                              <option value="expired">Expired</option>
                              <option value="needs_repair">Needs repair</option>
                            </select>
                          </FieldGroup>

                          <FieldGroup label="UOM">
                            <UomSelect
                              value={item.uomId}
                              onChange={(value) => updateLine(originalIndex, "uomId", value)}
                              productId={item.productId}
                              usage="issue"
                              disabled={!item.productId}
                              placeholder="Auto-filled"
                            />
                          </FieldGroup>

                          {renderReturnSerialPicker(item, originalIndex)}
                          <FieldGroup label="Line Note">
                            <input
                              value={item.remarks}
                              onChange={(event) => updateLine(originalIndex, "remarks", event.target.value)}
                              className={FORM_CONTROL_CLASS}
                              placeholder="Optional note"
                            />
                          </FieldGroup>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </ScmDetailSection>
      </div>

      {/* ── Actions ── */}
      <div className="flex flex-wrap gap-3">
        <ScmActionButton
          icon="heroicons:check"
          label={saving ? "Saving…" : isEditMode ? "Update Return" : "Save Return"}
          variant="primary"
          onClick={handleSubmit}
          disabled={saving || !step2Done}
        />
        <ScmActionButton
          icon="heroicons:x-mark"
          label="Cancel"
          variant="secondary"
          onClick={() => prefetchNavigate("/material-returns", { source: "action-button" })}
        />
        <ScmActionButton
          icon="heroicons:arrow-path"
          label="Reset"
          variant="danger"
          onClick={handleReset}
          disabled={saving}
        />
      </div>
    </div>
  );
}