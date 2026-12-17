import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  ScmSearchableSelect,
  UomSelect,
} from "@/components/scm";
import {
  normalizeUomFromApi,
  resolveDefaultUomId,
  maxOperationalQtyFromBaseStock,
  formatBaseQuantityHint,
} from "@/utils/uomUtils";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import CycleCountPlanService from "@/services/CycleCountPlanService";
import DepartmentService from "@/services/DepartmentService";
import EmployeeService from "@/services/EmployeeService";
import FlockService from "@/services/FlockService";
import GrnService from "@/services/GrnService";
import InventorySerialService from "@/services/InventorySerialService";
import ProductService from "@/services/ProductService";
import ProductionOutputService from "@/services/ProductionOutputService";
import ProjectService from "@/services/ProjectService";
import QcInspectionService from "@/services/QcInspectionService";
import QuarantineEntityService from "@/services/QuarantineEntityService";
import SectorService, { sectorLabel } from "@/services/SectorService";
import QuarantineService from "@/services/QuarantineService";
import StockService from "@/services/StockService";
import TransportVehicleService from "@/services/TransportVehicleService";
import VehicleService from "@/services/VehicleService";
import { createDraftItem } from "@/helpers/draftItemKeys";
import {
  formatProductOptionLabel,
  resolveProductUnitCost,
  resolveProductUnitCostFromCatalog,
} from "@/utils/scmProduct";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";
import EntityAssociatedStockModal from "@/pages/quarantine/EntityAssociatedStockModal";
import { todayDate } from "@/utils/dateOnly";

const cycleCountPlanService = new CycleCountPlanService();
const departmentService = new DepartmentService();
const employeeService = new EmployeeService();
const flockService = new FlockService();
const grnService = new GrnService();
const inventorySerialService = new InventorySerialService();
const productService = new ProductService();
const productionOutputService = new ProductionOutputService();
const projectService = new ProjectService();
const qcInspectionService = new QcInspectionService();
const quarantineEntityService = new QuarantineEntityService();
const sectorService = new SectorService();
const quarantineService = new QuarantineService();
const stockService = new StockService();
const transportVehicleService = new TransportVehicleService();
const vehicleService = new VehicleService();

const FORM_CONTROL_CLASS =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const TEXTAREA_CLASS =
  "min-h-[96px] w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const READ_ONLY_CLASS =
  "flex h-[30px] items-center rounded border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

const emptyItem = {
  id: null,
  stockId: "",
  // "auto" = line draws from ALL good batches (FIFO); "manual" = one chosen batch
  batchMode: "manual",
  productId: "",
  quantity: 1,
  isTransferAble: "No",
  baseAvailableQty: null,
  conversionFactor: 1,
  uomId: "",
  unitCost: 0,
  batchNo: "",
  lotNo: "",
  serialNo: "",
  historicalSerialNos: "",
  condition: "damaged",
  productName: "",
  remarks: "",
};

const createQuarantineItem = (overrides = {}) =>
  createDraftItem(emptyItem, overrides, {
    prefix: "quarantine-item",
    stableFields: ["id"],
  });

// ---- Serial number helpers (line serialNo is stored as "SN-1, SN-2") ----------
const parseSerialNos = (value) => {
  const list = Array.isArray(value) ? value : String(value ?? "").split(",");
  const seen = new Set();

  return list
    .map((entry) => String(entry).trim())
    .filter((entry) => {
      if (!entry) return false;
      const key = entry.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

// true / false when the product record carries the flag, undefined when the
// product list payload does not include it at all.
const serialTrackingFlag = (product) => {
  const raw = product?.hasSerialTracking ?? product?.has_serial_tracking;
  if ([true, 1, "1", "true"].includes(raw)) return true;
  if ([false, 0, "0", "false"].includes(raw)) return false;
  return undefined;
};

const isSerialTrackedProduct = (product) => serialTrackingFlag(product) === true;

function SerialMultiSelect({
  options,
  value,
  onChange,
  max = 0,
  disabled = false,
  loading = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [panelStyle, setPanelStyle] = useState({});
  const rootRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    // The panel is position:fixed (the table scrolls horizontally), so close it
    // whenever the page moves underneath it.
    const handleMove = (event) => {
      if (rootRef.current && rootRef.current.contains(event.target)) return;
      setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("scroll", handleMove, true);
    window.addEventListener("resize", handleMove);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("scroll", handleMove, true);
      window.removeEventListener("resize", handleMove);
    };
  }, [open]);

  const limitReached = max > 0 && value.length >= max;
  const needle = query.trim().toLowerCase();
  const visible = options.filter((option) =>
    option.label.toLowerCase().includes(needle),
  );

  const toggleOpen = () => {
    if (disabled) return;
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setPanelStyle({
        position: "fixed",
        top: rect.bottom + 4,
        left: rect.left,
        width: Math.max(rect.width, 260),
        zIndex: 60,
      });
      setQuery("");
    }
    setOpen((current) => !current);
  };

  const toggleSerial = (serial) => {
    const candidate = options.find((option) => option.value === serial);
    if (value.includes(serial)) {
      onChange(value.filter((entry) => entry !== serial));
    } else if (!limitReached && candidate && !candidate.disabled) {
      onChange([...value, serial]);
    }
  };

  const summary = loading
    ? "Loading serials..."
    : value.length
      ? `${value.length}${max > 0 ? ` / ${max}` : ""} selected`
      : "Select serial no";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleOpen}
        disabled={disabled}
        className={`${FORM_CONTROL_CLASS} flex items-center justify-between text-left disabled:cursor-not-allowed disabled:opacity-60`}
      >
        <span className={value.length ? "" : "text-slate-400"}>{summary}</span>
        <span className="ml-2 text-[10px] text-slate-400">▾</span>
      </button>

      {value.length > 0 ? (
        <div className="mt-1 flex flex-wrap gap-1">
          {value.map((serial) => (
            <span
              key={serial}
              className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
            >
              {serial}
              {!disabled ? (
                <button
                  type="button"
                  aria-label={`Remove ${serial}`}
                  onClick={() => toggleSerial(serial)}
                  className="leading-none hover:text-rose-600"
                >
                  ×
                </button>
              ) : null}
            </span>
          ))}
        </div>
      ) : null}

      {open ? (
        <div
          style={panelStyle}
          className="rounded border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-800"
        >
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search serial no"
            className={`${FORM_CONTROL_CLASS} mb-2`}
          />
          <div className="max-h-48 overflow-y-auto">
            {visible.length === 0 ? (
              <p className="px-1 py-2 text-xs text-slate-500 dark:text-slate-400">
                {loading ? "Loading serials..." : "No serial numbers available"}
              </p>
            ) : (
              visible.map((option) => {
                const checked = value.includes(option.value);
                const blocked = Boolean(option.disabled) || (!checked && limitReached);

                return (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-xs hover:bg-slate-50 dark:hover:bg-slate-700 ${
                      blocked ? "cursor-not-allowed opacity-50" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={blocked}
                      onChange={() => toggleSerial(option.value)}
                    />
                    <span className="font-mono">{option.label}</span>
                    {option.disabled ? (
                      <span className="ml-auto text-[10px] text-rose-600">{option.reason || "Already used / unavailable"}</span>
                    ) : null}
                  </label>
                );
              })
            )}
          </div>
          {max > 0 ? (
            <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400">
              Up to {max} serial number{max === 1 ? "" : "s"} for this quantity.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const SOURCE_OPTIONS = [
  { value: "production", label: "Production" },
  { value: "receiving", label: "Receiving" },
  { value: "stock_good", label: "Current Stock (Good)" },
  // "stock_used" intentionally removed — used-condition stock is always
  // custody-backed and cannot be quarantined directly from stock.
  { value: "stock_check", label: "Stock Check" },
  { value: "sector", label: "Sector Wise" },
  { value: "department", label: "Department Wise" },
  { value: "employee", label: "Employee Wise" },
  { value: "vehicle", label: "Vehicle Wise" },
  { value: "project", label: "Project Wise" },
  { value: "flock", label: "Flock Wise" },
  { value: "customer_return", label: "Customer Return" },
  { value: "qc_failed", label: "QC Failed" },
  { value: "other", label: "Other" },
];

const ENTITY_SOURCES = [
  "sector",
  "department",
  "employee",
  "vehicle",
  "project",
  "flock",
];

function isStockSource(source) {
  return source === "stock_good";
}

function isEntitySource(source) {
  return ENTITY_SOURCES.includes(source) || source === "transport_vehicle";
}

function custodyTypeForSource(source) {
  if (source === "transport_vehicle") {
    return "vehicle";
  }
  return source;
}

function normalizeEntitySource(source) {
  return source === "transport_vehicle" ? "vehicle" : source;
}

// Stock availability is always tracked in base units. The cap shown/enforced
// on the quantity input must be re-derived whenever the line's UOM changes,
// not frozen at whatever the base quantity was when the row was created.
function getLineMaxQty(item) {
  const base = Number(item?.baseAvailableQty);
  if (!Number.isFinite(base) || base <= 0) {
    return null;
  }
  const operational = maxOperationalQtyFromBaseStock(
    base,
    item?.conversionFactor ?? 1,
  );
  return operational > 0 ? operational : null;
}

// A batch (stock row) can hold several custody assignments; its usable qty is
// the sum of their open balances, not just the first assignment's.
function sumCustodyBalanceForStock(rows, match) {
  const total = (rows || [])
    .filter(
      (row) =>
        String(row.stockId) === String(match?.stockId) &&
        Number(row.balanceQty || 0) > 0,
    )
    .reduce((sum, row) => sum + Number(row.balanceQty || 0), 0);
  return total > 0 ? total : Number(match?.balanceQty || 0);
}

// One option per stock row (batch) from an entity's open custody: the open
// balances of all assignments on that row are summed. Oldest batch first.
function buildEntityBatchRows(custodyItems, productId) {
  const byStock = new Map();
  (custodyItems || []).forEach((row) => {
    const balance = Number(row.balanceQty || 0);
    if (!row.stockId || balance <= 0) {
      return;
    }
    const key = String(row.stockId);
    const existing = byStock.get(key);
    if (existing) {
      existing.availableQty += balance;
    } else {
      byStock.set(key, {
        id: row.stockId,
        productId: row.productId || productId,
        batchNo: row.batchNo || "",
        lotNo: row.lotNo || "",
        serialNo: "", // batch stock aggregate may contain already-used serials
        historicalSerialNos: row.serialNo || "",
        unitCost: Number(row.unitCost || 0),
        acquiredAt: row.acquiredAt || row.stockAcquiredAt || null,
        availableQty: balance,
      });
    }
  });
  return Array.from(byStock.values()).sort(compareFifo);
}

const AUTO_BATCH = "__auto__";

// FIFO order: oldest acquired batch first, then lowest id.
const fifoTime = (record) => {
  const t = Date.parse(
    record?.acquiredAt || record?.createdAt || record?.created_at || "",
  );
  return Number.isFinite(t) ? t : 0;
};
const compareFifo = (a, b) =>
  fifoTime(a) - fifoTime(b) || Number(a?.id || 0) - Number(b?.id || 0);

const CONDITION_OPTIONS = [
  { value: "good-intact", label: "Good-intact" },
  { value: "good-used", label: "Good-used" },
  { value: "used", label: "Used" },
  { value: "damaged", label: "Damaged" },
  { value: "defective", label: "Defective" },
  { value: "expired", label: "Expired" },
  { value: "contaminated", label: "Contaminated" },
  { value: "suspected", label: "Suspected" },
  { value: "other", label: "Other" },
];

function resolveUserOriginSectorId(user, sectors = []) {
  const managed = Array.isArray(user?.sectors) ? user.sectors : [];
  for (const entry of managed) {
    const candidate = String(entry?.sectorId || entry?.id || "");
    if (candidate && sectors.some((sector) => String(sector.id) === candidate)) {
      return candidate;
    }
  }
  if (sectors.length === 1) {
    return String(sectors[0].id);
  }
  return "";
}

function today() {
  return todayDate();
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

function FieldGroup({ label, required = false, children }) {
  return (
    <div>
      <label className="pb-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
        {label}
        {required ? " *" : ""}
      </label>
      {children}
    </div>
  );
}

// Simple non-LaTeX formatting for currency and prose outputs

function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString()}`;
}

function formatSourceLabel(value) {
  return String(value || "other")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getGrnReferenceValue(grn = {}) {
  return grn.code || grn.grnNo || "";
}

function formatGrnOption(grn = {}) {
  const reference = getGrnReferenceValue(grn) || `GRN-${grn.id || ""}`;
  const details = [grn.vendorName, grn.sectorName, grn.grnDate]
    .filter(Boolean)
    .join(" / ");
  return details ? `${reference} - ${details}` : reference;
}

function getProductionReferenceValue(record = {}) {
  return record.code || record.outputNo || "";
}

function formatProductionOption(record = {}) {
  const reference =
    getProductionReferenceValue(record) || `OUT-${record.id || ""}`;
  const details = [record.workOrderCode, record.productName, record.outputDate]
    .filter(Boolean)
    .join(" / ");
  return details ? `${reference} - ${details}` : reference;
}

function getStockCheckReferenceValue(record = {}) {
  return record.code || record.planNo || "";
}

function formatStockCheckOption(record = {}) {
  const reference =
    getStockCheckReferenceValue(record) || `CCP-${record.id || ""}`;
  const details = [
    record.sectorName,
    record.status,
    record.scheduledDate || record.endDate,
  ]
    .filter(Boolean)
    .join(" / ");
  return details ? `${reference} - ${details}` : reference;
}

function getQcReferenceValue(record = {}) {
  return record.code || record.inspectionNo || "";
}

function formatQcOption(record = {}) {
  const reference = getQcReferenceValue(record) || `QC-${record.id || ""}`;
  const details = [
    record.grnRef,
    record.productName,
    record.result || record.status,
  ]
    .filter(Boolean)
    .join(" / ");
  return details ? `${reference} - ${details}` : reference;
}

function formatBatchLabel(record = {}) {
  const batch = record.batchNo || "No batch";
  const available = Number(record.availableQty || 0).toLocaleString();
  return `${batch} · avail ${available}`;
}

function getStockReferenceValue(record = {}) {
  return record?.id ? `stock:${record.id}` : "";
}

function formatStockOption(record = {}) {
  const productName =
    record.productName ||
    record.product?.name ||
    `Product #${record.productId || ""}`;
  const batch = record.batchNo || "—";
  const available = Number(record.availableQty || 0).toLocaleString();
  const uom = record.uom || record.unit || "";
  return `${productName} · ${batch} · avail ${available}${uom ? ` ${uom}` : ""}`;
}

function createSourceReferenceOption(reference, source, overrides = {}) {
  return {
    id: overrides.id || `${source}-${reference}`,
    reference,
    label: overrides.label || reference,
    sectorId: overrides.sectorId || null,
    sourceId: overrides.sourceId || null,
    sourceType: overrides.sourceType || null,
    stockId: overrides.stockId || null,
    stockRecord: overrides.stockRecord || null,
  };
}

function getSourceReferenceLabel(source) {
  switch (source) {
    case "production":
      return "Production Output";
    case "receiving":
      return "GRN Reference";
    case "stock_good":
      return "Stock Item";
    case "stock_check":
      return "Stock Check Reference";
    case "sector":
      return "Sector selection";
    case "department":
      return "Department selection";
    case "employee":
      return "Employee selection";
    case "vehicle":
    case "transport_vehicle":
      return "Vehicle selection";
    case "project":
      return "Project selection";
    case "flock":
      return "Flock selection";
    case "customer_return":
      return "Customer Return Reference";
    case "qc_failed":
      return "QC Failed Reference";
    default:
      return "Source Reference";
  }
}

function getSourceReferencePlaceholder(source, loading, hasOptions) {
  if (loading) {
    return "Loading references...";
  }

  switch (source) {
    case "production":
      return hasOptions
        ? "Select production output"
        : "No production outputs available";
    case "receiving":
      return hasOptions
        ? "Select GRN reference"
        : "No GRN references available";
    case "stock_good":
      return hasOptions
        ? "Select a product to add"
        : "No approved products found";
    case "stock_check":
      return hasOptions
        ? "Select stock check reference"
        : "No stock checks available";
    case "sector":
      return hasOptions ? "Select sector" : "No sectors available";
    case "department":
      return hasOptions ? "Select department" : "No departments available";
    case "employee":
      return hasOptions ? "Select employee" : "No employees available";
    case "vehicle":
    case "transport_vehicle":
      return hasOptions
        ? "Select a vehicle"
        : "No active vehicles available";
    case "project":
      return hasOptions ? "Select project" : "No projects available";
    case "flock":
      return hasOptions ? "Select flock" : "No flocks available";
    case "customer_return":
      return hasOptions
        ? "Select customer return"
        : "No customer returns available";
    case "qc_failed":
      return hasOptions
        ? "Select QC inspection"
        : "No failed QC inspections available";
    default:
      return hasOptions ? "Select source reference" : "No references available";
  }
}

function sourceUsesLiveOptions(source) {
  return [
    "production",
    "receiving",
    "stock_good",
    "stock_check",
    "sector",
    "department",
    "employee",
    "vehicle",
    "transport_vehicle",
    "project",
    "flock",
    "customer_return",
    "qc_failed",
    "other",
  ].includes(source);
}

function getSourceGuidance(source) {
  switch (source) {
    case "production":
      return "Link the quarantine intake to a posted production output so downstream repair or wastage can trace the originating batch.";
    case "receiving":
      return "Use a GRN-backed reference when damaged or suspect stock is discovered immediately after receipt or putaway staging.";
    case "stock_good":
      return "Pick from all approved products. The first matching good/available stock row in the selected sector is used for each line.";
    case "stock_check":
      return "Use a completed or approved stock check reference when the quarantine intake comes from a counted variance or inspection sweep.";
    case "sector":
    case "department":
    case "employee":
    case "vehicle":
    case "transport_vehicle":
    case "project":
    case "flock":
      return "Select the holding entity, then pick line products. Custody is checked per product. For vehicle source only, missing custody opens a permission-gated modal to record previously unrecorded belongings. Associated stocks appear in this rail.";
    case "customer_return":
      return "Customer-return quarantine still uses a freeform source link until a dedicated return-reference list is exposed in the API.";
    case "qc_failed":
      return "QC-failed quarantine keeps the failed inspection visible so review decisions can stay attached to the quality result.";
    default:
      return "Other-source quarantine keeps the intake flexible when the originating document is operational but not yet API-backed.";
  }
}

async function fetchAllPages(fetchPage, maxItems = 100000) {
  const allItems = [];
  let page = 1;
  let lastPage = 1;

  do {
    const response = await fetchPage(page);
    const items = Array.isArray(response?.items)
      ? response.items
      : Array.isArray(response?.data)
        ? response.data
        : [];
    allItems.push(...items);

    const meta = response?.meta || {};
    lastPage = meta.lastPage || meta.last_page || 1;
    page += 1;

    if (allItems.length >= maxItems) {
      break;
    }
  } while (page <= lastPage);

  return allItems;
}

export default function QuarantineForm() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const isEditMode = Boolean(id);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [contextSyncing, setContextSyncing] = useState(false);
  const [itemsSyncing, setItemsSyncing] = useState(false);
  const [error, setError] = useState("");
  const [sectors, setSectors] = useState([]);
  const [products, setProducts] = useState([]);
  // "<productId>:<sectorId>" -> serial rows (null while loading, undefined = not requested)
  const [serialOptionsMap, setSerialOptionsMap] = useState({});
  const [serialTrackingByProduct, setSerialTrackingByProduct] = useState({});
  const [sourceReferenceOptions, setSourceReferenceOptions] = useState([]);
  const [sourceReferenceLoading, setSourceReferenceLoading] = useState(false);
  const [existingItems, setExistingItems] = useState([]);
  const [entityStockModalOpen, setEntityStockModalOpen] = useState(false);
  const [entityStockModalLine, setEntityStockModalLine] = useState(null);
  const [entityMeta, setEntityMeta] = useState(null);
  // "source:entityId" the current lines were built for; a change clears the lines.
  const entityKeyRef = useRef(null);
  // Good/available stock rows (one per batch) keyed by `${sectorId}:${productId}`,
  // used to switch a line's batch or add another batch for the same product.
  const [batchRowsByKey, setBatchRowsByKey] = useState({});
  // Open custody rows (one per stock row/batch) for entity-wise sources, keyed by
  // productId. Lets a Recheck line switch to another batch the entity holds.
  const [entityBatchRows, setEntityBatchRows] = useState({});
  const [custodyRefreshTick, setCustodyRefreshTick] = useState(0);
  const [associatedStocks, setAssociatedStocks] = useState([]);
  const [associatedStocksLoading, setAssociatedStocksLoading] = useState(false);
  const [maintenanceHistory, setMaintenanceHistory] = useState([]);
  const [maintenanceLoading, setMaintenanceLoading] = useState(false);
  const [maintenanceError, setMaintenanceError] = useState("");
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.quarantine.create],
    user?.permissions || [],
  );
  const canRecordVehicleStock = authorizationService.canRender(
    [permissions.quarantine.vehicleStockRecord],
    user?.permissions || [],
  );

   const canReadPrice = authorizationService.canRender(
    [permissions.quarantine.price],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.quarantine.update],
    user?.permissions || [],
  );
  const canSubmit = isEditMode ? canUpdate : canCreate;
  const [form, setForm] = useState({
    sectorId: "",
    quarantineSectorId: "",
    entryDate: today(),
    source: "stock_check",
    sourceReference: "",
    description: "",
    remarks: "",
  });
  const [items, setItems] = useState([createQuarantineItem()]);

  const loadSourceOptions = async ({
    source = form.source,
    sectorId = form.sectorId,
    sourceReference = form.sourceReference,
  } = {}) => {
    if (!sourceUsesLiveOptions(source)) {
      setSourceReferenceOptions([]);
      setSourceReferenceLoading(false);
      return;
    }

    setSourceReferenceLoading(true);

    try {
      let nextOptions = [];

      switch (source) {
        case "production": {
          const records = await fetchAllPages((page) =>
            productionOutputService.getAll({
              page,
              limit: 500,
              status: "posted",
            }),
          );
          nextOptions = records
            .filter((record) => record.status !== "reversed")
            .map((record) =>
              createSourceReferenceOption(
                getProductionReferenceValue(record),
                source,
                {
                  id: record.id,
                  label: formatProductionOption(record),
                  sectorId: record.sectorId,
                  sourceId: record.id,
                  sourceType: "App\\Models\\ProductionOutput",
                },
              ),
            );
          break;
        }
        case "receiving": {
          const records = await fetchAllPages((page) =>
            grnService.getAll({ page, limit: 100 }),
          );
          nextOptions = records.map((grn) =>
            createSourceReferenceOption(getGrnReferenceValue(grn), source, {
              id: grn.id,
              label: formatGrnOption(grn),
              sectorId: grn.sectorId,
              sourceId: grn.id,
              sourceType: "App\\Models\\GoodsReceiveNote",
            }),
          );
          break;
        }
        case "stock_good": {
          if (!sectorId) {
            nextOptions = [];
            break;
          }

          const normalizedProducts = await productService.getAllUnpaged({
            status: "approved",
            hasStock: false,
          });

          nextOptions = normalizedProducts.map((product) =>
            createSourceReferenceOption(String(product.id), source, {
              id: product.id,
              label: `${product.productName || product.name || `Product #${product.id}`}${product.productId ? ` · ${product.productId}` : ""}`,
              sourceId: product.id,
              sourceType: "App\\Models\\Product",
              productRecord: product,
            }),
          );
          break;
        }
        case "stock_check": {
          const records = await fetchAllPages((page) =>
            cycleCountPlanService.getAll({
              page,
              limit: 500,
              sectorId: sectorId || undefined,
            }),
          );
          nextOptions = records
            .filter((record) =>
              ["completed", "approved"].includes(record.status),
            )
            .map((record) =>
              createSourceReferenceOption(
                getStockCheckReferenceValue(record),
                source,
                {
                  id: record.id,
                  label: formatStockCheckOption(record),
                  sectorId: record.sectorId,
                  sourceId: record.id,
                  sourceType: "App\\Models\\CycleCountPlan",
                },
              ),
            );
          break;
        }
        case "sector": {
          const normalized = sectorService.normalizeList(
            await sectorService.getSectorFilterList(),
          );
          const scoped = sectorId
            ? normalized.filter((row) => String(row.id) === String(sectorId))
            : normalized;
          nextOptions = scoped.map((sector) =>
            createSourceReferenceOption(String(sector.id), source, {
              id: sector.id,
              label: sectorLabel(sector, String(sector.id)),
              sectorId: sector.id,
              sourceId: sector.id,
              sourceType: "App\\Models\\Sector",
              entityId: sector.id,
            }),
          );
          break;
        }
        case "department": {
          const list = await departmentService.getSelector({ limit: 500 });
          const normalized = departmentService.normalizeList(list);
          nextOptions = normalized.map((dept) =>
            createSourceReferenceOption(String(dept.id), source, {
              id: dept.id,
              label: dept.name || dept.nameEn || `Department #${dept.id}`,
              sectorId: dept.sectorId || null,
              sourceId: dept.id,
              sourceType: "App\\Models\\Department",
              entityId: dept.id,
            }),
          );
          break;
        }
        case "employee": {
          const employees = await employeeService.getSalesEmpList();
          const list = Array.isArray(employees)
            ? employees
            : employees?.items || employees?.data || [];
          nextOptions = list.map((emp) => {
            const empId = emp.id || emp.employeeId || emp.userId;
            const label =
              emp.name ||
              emp.fullName ||
              emp.employeeName ||
              [emp.firstName, emp.lastName].filter(Boolean).join(" ") ||
              `Employee #${empId}`;
            return createSourceReferenceOption(String(empId), source, {
              id: empId,
              label,
              sectorId: emp.sectorId || null,
              sourceId: empId,
              sourceType: "App\\Models\\Employee",
              entityId: empId,
            });
          });
          break;
        }
        case "vehicle":
        case "transport_vehicle": {
          const vehicles = await transportVehicleService.getActiveList();
          nextOptions = vehicles.map((vehicle) =>
            createSourceReferenceOption(String(vehicle.id), source, {
              id: vehicle.id,
              label: vehicle.label,
              sourceId: null,
              sourceType: "App\\Models\\Vehicle",
              entityId: vehicle.id,
              externalTransportId: vehicle.id,
              transportVehicle: vehicle,
            }),
          );
          break;
        }
        case "project": {
          const list = await projectService.getSelector({ limit: 500 });
          const normalized = projectService.normalizeList(list);
          nextOptions = normalized.map((project) =>
            createSourceReferenceOption(String(project.id), source, {
              id: project.id,
              label: project.name || project.code || `Project #${project.id}`,
              sectorId: project.sectorId || null,
              sourceId: project.id,
              sourceType: "App\\Models\\Project",
              entityId: project.id,
            }),
          );
          break;
        }
        case "flock": {
          const flockOptions = await flockService.getFlockOptionsDemo();
          const list = Array.isArray(flockOptions)
            ? flockOptions
            : flockOptions?.items || [];
          nextOptions = list.map((flock) => {
            const flockId = flock.value || flock.id;
            const label = flock.label || flock.name || `Flock #${flockId}`;
            return createSourceReferenceOption(String(flockId), source, {
              id: flockId,
              label,
              sectorId: flock.sectorId || null,
              sourceId: flockId,
              sourceType: "App\\Models\\Flock",
              entityId: flockId,
            });
          });
          break;
        }
        case "qc_failed": {
          const records = await fetchAllPages((page) =>
            qcInspectionService.getAll({ page, limit: 500 }),
          );
          nextOptions = records
            .filter(
              (record) =>
                record.status === "completed" &&
                (record.result === "failed" ||
                  Number(record.failedQty || 0) > 0),
            )
            .map((record) =>
              createSourceReferenceOption(getQcReferenceValue(record), source, {
                id: record.id,
                label: formatQcOption(record),
                sectorId: record.sectorId,
                sourceId: record.id,
                sourceType: "App\\Models\\QcInspection",
              }),
            );
          break;
        }
        default:
          nextOptions = [];
          break;
      }

      const filteredOptions = sectorId
        ? nextOptions.filter(
            (option) =>
              !option.sectorId || String(option.sectorId) === String(sectorId),
          )
        : nextOptions;

      const finalOptions =
        sourceReference &&
        !filteredOptions.some((option) => option.reference === sourceReference)
          ? [
              createSourceReferenceOption(sourceReference, source),
              ...filteredOptions,
            ]
          : filteredOptions;

      setSourceReferenceOptions(finalOptions);
    } catch (_loadError) {
      setSourceReferenceOptions(
        sourceReference
          ? [createSourceReferenceOption(sourceReference, source)]
          : [],
      );
    } finally {
      setSourceReferenceLoading(false);
    }
  };

  const loadQuarantineContext = async () => {
    setError("");

    try {
      const sectorList = await sectorService.getSelector();
      setSectors(sectorService.normalizeList(sectorList));
      await loadSourceOptions({
        source: form.source,
        sectorId: form.sectorId,
        sourceReference: form.sourceReference,
      });
    } catch (loadError) {
      const message = quarantineService.getErrorMessage(
        loadError,
        "Failed to refresh quarantine context.",
      );
      setError(message);
      toast.error(message);
    }
  };

  const loadQuarantineProducts = async () => {
    setError("");

    try {
      const productList = await productService.getAllUnpaged({
        status: "approved",
      });
      setProducts(productList);
    } catch (loadError) {
      const message = quarantineService.getErrorMessage(
        loadError,
        "Failed to refresh quarantine products.",
      );
      setError(message);
      toast.error(message);
    }
  };

  const syncQuarantineContextSection = async () => {
    setContextSyncing(true);
    try {
      await loadQuarantineContext();
    } finally {
      setContextSyncing(false);
    }
  };

  const syncQuarantineItemsSection = async () => {
    setItemsSyncing(true);
    try {
      await loadQuarantineProducts();
    } finally {
      setItemsSyncing(false);
    }
  };

  useEffect(() => {
    let active = true;

    async function loadForm() {
      setLoading(true);
      setError("");

      try {
        const [sectorList, productList, existingRecord] = await Promise.all([
          sectorService.getSelector(),
          productService.getAllUnpaged({ status: "approved" }),
          isEditMode ? quarantineService.getOne(id) : Promise.resolve(null),
        ]);

        if (!active) {
          return;
        }

        setSectors(sectorService.normalizeList(sectorList));
        setProducts(productList);

        if (existingRecord) {
          setForm({
            sectorId: existingRecord.sectorId || "",
            quarantineSectorId: existingRecord.quarantineSectorId
              ? String(existingRecord.quarantineSectorId)
              : "",
            entryDate: existingRecord.entryDate || today(),
            source:
              normalizeEntitySource(existingRecord.source) || "stock_check",
            sourceReference: existingRecord.sourceReference || "",
            description: existingRecord.description || "",
            remarks: existingRecord.remarks || "",
          });
          setItems(
            existingRecord.items?.length
              ? existingRecord.items.map((item) =>
                  createQuarantineItem({
                    id: item.id,
                    stockId: item.stockId ? String(item.stockId) : "",
                    productId: item.productId || "",
                    quantity: item.quantity || 1,
                    isTransferAble: item.isTransferAble || "No",
                    uomId: item.uomId ? String(item.uomId) : "",
                    unitCost: item.unitCost || 0,
                    batchNo: item.batchNo || "",
                    lotNo: item.lotNo || "",
                    serialNo: item.serialNo || "",
                    condition: item.condition || "damaged",
                  }),
                )
              : [createQuarantineItem()],
          );
          setExistingItems(existingRecord.items || []);

          // Edit mode: hydrate entity state straight from the stored entry.
          // The stored sourceReference is a display label (vehicle plate,
          // sector/employee name) that never resolves to a live option's
          // numeric entityId — and for vehicles ensure() expects the external
          // transport id, not the stored local vehicles.id — so without this
          // the update page can never pass the entity gate.
          const hydratedSource = normalizeEntitySource(existingRecord.source);
          const storedHolderId = Number(existingRecord.sourceId || 0);
          if (isEntitySource(hydratedSource) && storedHolderId > 0) {
            setEntityMeta({
              source: hydratedSource,
              holderId: storedHolderId,
              custodyType: custodyTypeForSource(hydratedSource),
              sourceType: existingRecord.sourceType || null,
              sourceId: storedHolderId,
              sourceReference: existingRecord.sourceReference || "",
              label:
                existingRecord.sourceDisplayName ||
                existingRecord.sourceReference ||
                `#${storedHolderId}`,
              hasOpenCustody: null,
              custodyAssignments: [],
            });

            if (Number(existingRecord.sectorId)) {
              quarantineEntityService
                .getCustody({
                  source: hydratedSource,
                  holderId: storedHolderId,
                  sectorId: Number(existingRecord.sectorId),
                })
                .then((custody) => {
                  if (!active) return;
                  setAssociatedStocks(custody.items || []);
                  setEntityMeta((current) =>
                    current && current.holderId === storedHolderId
                      ? {
                          ...current,
                          hasOpenCustody: Boolean(custody.hasOpenCustody),
                          custodyAssignments: custody.items || [],
                        }
                      : current,
                  );
                })
                .catch(() => {
                  if (active) {
                    setAssociatedStocks([]);
                  }
                });
            }

            if (hydratedSource === "vehicle") {
              // Maintenance history is keyed by the external transport id —
              // resolve it from the stored local vehicle. vehicle.read may be
              // missing for some quarantine users, so fail silently.
              vehicleService
                .getOne(storedHolderId)
                .then((vehicle) => {
                  const externalId = Number(vehicle?.externalTransportId || 0);
                  if (!externalId || !active) {
                    return;
                  }
                  // Existing quarantine rows store LOCAL sourceId. For the serial
                  // lookup, resolve the EXTERNAL ID without affecting custody.
                  setEntityMeta((current) => current &&
                    Number(current.sourceId) === storedHolderId
                      ? { ...current, externalTransportId: externalId }
                      : current);
                  setMaintenanceLoading(true);
                  setMaintenanceError("");
                  transportVehicleService
                    .getMaintenanceHistory(externalId)
                    .then((history) => {
                      setMaintenanceHistory(history.maintenanceInfo || []);
                      setMaintenanceError("");
                    })
                    .catch((historyError) => {
                      setMaintenanceHistory([]);
                      setMaintenanceError(
                        transportVehicleService.getErrorMessage(
                          historyError,
                          "Failed to load maintenance history.",
                        ),
                      );
                    })
                    .finally(() => setMaintenanceLoading(false));
                })
                .catch(() => {});
            }
          }
        }
      } catch (loadError) {
        if (active) {
          setError(
            quarantineService.getErrorMessage(
              loadError,
              "Failed to load the quarantine form.",
            ),
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadForm();

    return () => {
      active = false;
    };
  }, [id, isEditMode]);

  useEffect(() => {
    if (isEditMode || form.sectorId || !sectors.length) {
      return;
    }

    const originSectorId = resolveUserOriginSectorId(user, sectors);
    if (originSectorId) {
      setForm((current) => ({ ...current, sectorId: originSectorId }));
    }
  }, [form.sectorId, isEditMode, sectors, user]);

  useEffect(() => {
    loadSourceOptions({
      source: form.source,
      sectorId: form.sectorId,
      sourceReference: form.sourceReference,
    });
  }, [form.sectorId, form.source]);

  useEffect(() => {
    async function loadSourceItems() {
      // Entity cleared: the lines belonged to it, so drop them.
      if (
        form.source &&
        !form.sourceReference &&
        isEntitySource(form.source) &&
        entityKeyRef.current
      ) {
        entityKeyRef.current = null;
        setEntityMeta(null);
        setAssociatedStocks([]);
        setEntityBatchRows({});
        setItems([createQuarantineItem()]);
        return;
      }

      if (!form.source || !form.sourceReference) {
        return;
      }

      if (isStockSource(form.source)) {
        const selected = sourceReferenceOptions.find(
          (option) => option.reference === form.sourceReference,
        );

        if (!selected?.sourceId) {
          return;
        }

        if (!form.sectorId) {
          toast.error("Select a sector before choosing a stock product.");
          updateForm("sourceReference", "");
          return;
        }

        const productId = Number(selected.sourceId);

        try {
          const stocks = await stockService.getAllUnpaged({
            productId,
            sectorId: form.sectorId,
            stockPool: "available",
            stockCondition: "good",
            availablePoolOnly: true,
          });

          const eligible = stocks
            .filter((record) => Number(record.availableQty || 0) > 0)
            .sort(compareFifo);

          // Keep every batch row so the line can show the combined stock and
          // split the quantity across batches (FIFO) when saved.
          setBatchRowsByKey((current) => ({
            ...current,
            [`${form.sectorId}:${productId}`]: eligible,
          }));

          setItems((current) => {
            if (
              current.some(
                (line) =>
                  String(line.productId) === String(productId) && line.stockId,
              )
            ) {
              toast.info(
                "This product is already in the list. Use its Batch dropdown to choose a specific batch.",
              );
              return current;
            }

            const stock = eligible[0];
            if (!stock) {
              toast.info(
                "No good/available stock for this product in the selected sector.",
              );
              return current;
            }

            const product =
              selected.productRecord ||
              products.find((entry) => String(entry.id) === String(productId)) ||
              {};
            const totalBase = eligible.reduce(
              (sum, record) => sum + Number(record.availableQty || 0),
              0,
            );

            return [
              ...current,
              createQuarantineItem({
                batchMode: "auto",
                stockId: String(stock.id), // oldest batch; real split happens on save
                productId: String(productId),
                quantity: 1,
                baseAvailableQty: totalBase,
                ...normalizeUomFromApi(stock),
                unitCost: Number(stock.unitCost || 0),
                batchNo: stock.batchNo || "",
                lotNo: stock.lotNo || "",
                serialNo: "", // choose live eligible serials, not historical stock aggregate
                historicalSerialNos: stock.serialNo || "",
                condition: "suspected",
                productName:
                  stock.productName || product.productName || product.name || "",
              }),
            ];
          });
        } catch (stockError) {
          toast.error(
            stockService.getErrorMessage(
              stockError,
              "Failed to load stock rows for the selected product.",
            ),
          );
        }
        return;
      }

      if (isEntitySource(form.source)) {
        const selected = sourceReferenceOptions.find(
          (option) => option.reference === form.sourceReference,
        );
        const entityId = Number(
          selected?.entityId ||
            selected?.externalTransportId ||
            form.sourceReference,
        );
        if (!Number.isFinite(entityId) || entityId <= 0) {
          return;
        }

        const normalizedSource = normalizeEntitySource(form.source);

        // A different vehicle/employee/... holds different stock: clear the old
        // lines and batch lists so nothing from the previous entity stays on the form.
        const entityKey = `${normalizedSource}:${entityId}`;
        if (entityKeyRef.current && entityKeyRef.current !== entityKey) {
          setEntityBatchRows({});
          setEntityMeta(null);
          setAssociatedStocks([]);
          setItems((current) => {
            if (current.some((line) => line.stockId || line.productId)) {
              toast.info(
                "Lines were cleared because the selected entity changed. Pick products from the new entity's stock.",
              );
            }
            return [createQuarantineItem()];
          });
        }
        entityKeyRef.current = entityKey;

        if (normalizedSource === "vehicle") {
          setMaintenanceLoading(true);
          setMaintenanceError("");
          transportVehicleService
            .getMaintenanceHistory(entityId)
            .then((history) => {
              setMaintenanceHistory(history.maintenanceInfo || []);
              setMaintenanceError("");
            })
            .catch((error) => {
              setMaintenanceHistory([]);
              setMaintenanceError(
                transportVehicleService.getErrorMessage(
                  error,
                  "Failed to load maintenance history.",
                ),
              );
            })
            .finally(() => {
              setMaintenanceLoading(false);
            });
        } else {
          setMaintenanceHistory([]);
          setMaintenanceError("");
        }

        if (!form.sectorId) {
          toast.error("Select an origin sector before choosing an entity source.");
          setEntityMeta(null);
          setAssociatedStocks([]);
          return;
        }

        try {
          const transport = selected?.transportVehicle || {};
          const ensured = await quarantineEntityService.ensure({
            source: normalizedSource,
            sectorId: Number(form.sectorId),
            entityId,
            label: selected?.label,
            externalTransportId:
              normalizedSource === "vehicle" ? entityId : undefined,
            tVehicleNo: transport.tVehicleNo,
            numberPlate: transport.numberPlate,
            purchaseDate: transport.purchaseDate || undefined,
          });

          setEntityMeta({
            source: normalizedSource,
            holderId: ensured.holderId || ensured.sourceId || null,
            custodyType:
              ensured.custodyType || custodyTypeForSource(normalizedSource),
            sourceType: ensured.sourceType || selected?.sourceType || null,
            sourceId: ensured.sourceId || ensured.holderId || null,
            sourceReference:
              ensured.sourceReference || selected?.label || String(entityId),
            label: ensured.label || selected?.label || String(entityId),
            externalTransportId:
              normalizedSource === "vehicle" ? entityId : null,
            hasOpenCustody: ensured.hasOpenCustody,
            custodyAssignments: ensured.custodyAssignments || [],
          });

          setAssociatedStocks(ensured.custodyAssignments || []);
          setEntityStockModalOpen(false);
          setEntityStockModalLine(null);
          // Do not auto-fill lines — wait for per-product selection.
          setItems((current) =>
            current.length ? current : [createQuarantineItem()],
          );
        } catch (error) {
          setEntityMeta(null);
          setAssociatedStocks([]);
          setEntityStockModalOpen(false);
          toast.error(
            quarantineEntityService.getErrorMessage(
              error,
              "Failed to resolve entity for quarantine.",
            ),
          );
        }
        return;
      }

      try {
        let record = null;

        if (form.source === "receiving") {
          const selected = sourceReferenceOptions.find(
            (option) => option.reference === form.sourceReference,
          );

          if (!selected?.sourceId) {
            return;
          }

          record = await grnService.getOne(selected.sourceId);

          const grnItems = record?.items?.length
            ? record.items
            : (record?.chunks || []).flatMap((chunk) => chunk.items || []);

          if (grnItems.length) {
            const mappedItems = grnItems.map((item) =>
              createQuarantineItem({
                productId: String(item.productId || ""),
                quantity:
                  item.rejectedQty || item.receivedQty || item.acceptedQty || 1,
                ...normalizeUomFromApi(item),
                unitCost: item.unitPrice || item.unitCost || item.cost || 0,
                batchNo: item.batchNo || "",
                lotNo: item.lotNo || "",
                serialNo: item.serialNo || "",
                condition: "damaged",
              }),
            );

            setItems(mappedItems);
          }

          if (record?.sectorId) {
            updateForm("sectorId", String(record.sectorId));
          }
        }

        if (form.source === "production") {
          const selected = sourceReferenceOptions.find(
            (option) => option.reference === form.sourceReference,
          );

          if (!selected?.sourceId) {
            return;
          }

          record = await productionOutputService.getOne(selected.sourceId);

          const mappedItems = [
            createQuarantineItem({
              productId: String(record.productId || ""),
              quantity: record.goodQty || record.actualQty || 1,
              ...normalizeUomFromApi(record),
              unitCost: record.unitCost || 0,
              batchNo: record.batchNo || "",
              lotNo: record.lotNo || "",
              serialNo: record.serialNo || "",
              condition: "defective",
            }),
          ];

          setItems(mappedItems);

          if (record?.sectorId) {
            updateForm("sectorId", String(record.sectorId));
          }
        }

        if (form.source === "qc_failed") {
          const selected = sourceReferenceOptions.find(
            (option) => option.reference === form.sourceReference,
          );

          if (!selected?.sourceId) {
            return;
          }

          record = await qcInspectionService.getOne(selected.sourceId);

          const mappedItems = [
            createQuarantineItem({
              productId: String(record.productId || ""),
              quantity: record.failedQty || 1,
              ...normalizeUomFromApi(record),
              unitCost: 0,
              batchNo: record.batchNo || "",
              lotNo: record.lotNo || "",
              serialNo: record.serialNo || "",
              condition: "defective",
            }),
          ];

          setItems(mappedItems);

          if (record?.sectorId) {
            updateForm("sectorId", String(record.sectorId));
          }
        }
      } catch (error) {
        console.error("Failed to auto load quarantine items", error);
      }
    }

    loadSourceItems();
  }, [form.source, form.sourceReference]);

  const stockBatchProductKey = useMemo(
    () =>
      Array.from(
        new Set(items.map((line) => String(line.productId || "")).filter(Boolean)),
      )
        .sort()
        .join(","),
    [items],
  );

  useEffect(() => {
    if (!isStockSource(form.source) || !form.sectorId || !stockBatchProductKey) {
      return undefined;
    }

    let cancelled = false;

    stockBatchProductKey.split(",").forEach(async (productId) => {
      const key = `${form.sectorId}:${productId}`;
      if (batchRowsByKey[key]) {
        return;
      }

      try {
        const rows = await stockService.getAllUnpaged({
          productId,
          sectorId: form.sectorId,
          stockPool: "available",
          stockCondition: "good",
          availablePoolOnly: true,
        });

        if (cancelled) {
          return;
        }

        const eligible = (rows || [])
          .filter((record) => Number(record.availableQty || 0) > 0)
          .sort(compareFifo);

        setBatchRowsByKey((current) => ({ ...current, [key]: eligible }));
      } catch {
        // Keep the read-only batch if the batch list cannot be loaded.
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.source, form.sectorId, stockBatchProductKey]);

  // Entity-wise sources (vehicle, sector, employee ...): load the entity's open
  // custody per product so each batch it holds can be picked on the line.
  useEffect(() => {
    if (
      !isEntitySource(form.source) ||
      !entityMeta?.holderId ||
      !form.sectorId ||
      !stockBatchProductKey
    ) {
      return undefined;
    }

    let cancelled = false;

    stockBatchProductKey.split(",").forEach(async (productId) => {
      try {
        const custody = await quarantineEntityService.getCustody({
          source: normalizeEntitySource(form.source),
          holderId: entityMeta.holderId,
          sectorId: Number(form.sectorId),
          productId: Number(productId),
        });

        if (cancelled) {
          return;
        }

        const rows = buildEntityBatchRows(custody?.items, productId);
        setEntityBatchRows((current) => ({ ...current, [productId]: rows }));
      } catch {
        // Keep the current batch if the custody list cannot be loaded.
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    form.source,
    form.sectorId,
    entityMeta?.holderId,
    stockBatchProductKey,
    custodyRefreshTick,
  ]);

  const getBatchRows = (line) =>
    isEntitySource(form.source)
      ? entityBatchRows[String(line?.productId)] || []
      : batchRowsByKey[`${form.sectorId}:${line?.productId}`] || [];

  // Batches the line may use: every available batch of the product that no OTHER
  // line already uses (plus the line's own current batch, even if it is now empty).
  const getBatchOptions = (line) => {
    const takenElsewhere = new Set(
      items
        .filter((entry) => entry.clientKey !== line.clientKey)
        .map((entry) => String(entry.stockId))
        .filter(Boolean),
    );

    const options = getBatchRows(line)
      .filter((record) => !takenElsewhere.has(String(record.id)))
      .map((record) => ({
        value: String(record.id),
        label: formatBatchLabel(record),
      }));

    if (
      line.stockId &&
      !options.some((option) => option.value === String(line.stockId))
    ) {
      options.unshift({
        value: String(line.stockId),
        label: `${line.batchNo || "No batch"} (current)`,
      });
    }

    return options;
  };

  // Auto (FIFO) line: draws from every good batch of the product that no OTHER
  // line already uses. Serial-tracked products work too: the serials are picked
  // batch by batch following the same FIFO split (see getAutoSerialPlan).
  const isAutoLine = (line) =>
    (isStockSource(form.source) || isEntitySource(form.source)) &&
    line?.batchMode === "auto";

  const getAutoCaps = (line) => {
    const takenElsewhere = new Set(
      items
        .filter((entry) => entry.clientKey !== line.clientKey)
        .map((entry) => String(entry.stockId))
        .filter(Boolean),
    );
    return getBatchRows(line)
      .filter((row) => !takenElsewhere.has(String(row.id)))
      .slice()
      .sort(compareFifo)
      .map((row) => ({
        row,
        cap:
          getLineMaxQty({
            baseAvailableQty: row.availableQty,
            conversionFactor: line.conversionFactor,
          }) || 0,
      }));
  };

  // Max qty for a line: combined stock of all batches (auto) or the chosen batch.
  const resolveLineMax = (line) =>
    isAutoLine(line)
      ? getAutoCaps(line).reduce((sum, entry) => sum + entry.cap, 0) || null
      : getLineMaxQty(line);

  // Greedy FIFO split of a quantity over the batches, oldest first.
  const allocateFifo = (line, qty) => {
    let remaining = Number(qty) || 0;
    const slices = [];
    for (const { row, cap } of getAutoCaps(line)) {
      if (remaining <= 0.0001) break;
      const take = Math.min(remaining, cap);
      if (take <= 0.0001) continue;
      slices.push({ row, qty: Number(take.toFixed(4)) });
      remaining -= take;
    }
    return { slices, shortage: Math.max(0, remaining) };
  };

  // Serial-tracked auto line: eligible serials are taken batch by batch, in the
  // same FIFO order as the quantity split. Returns one serial list per slice.
  const getAutoSerialPlan = (line) => {
    const scope = serialScope(line);
    const rows = scope ? serialOptionsMap[scope.key] : null;
    const takenElsewhere = new Set(
      items
        .filter(
          (entry) =>
            entry.clientKey !== line.clientKey &&
            String(entry.productId) === String(line.productId),
        )
        .flatMap((entry) => parseSerialNos(entry.serialNo))
        .map((serial) => serial.toLowerCase()),
    );
    const unusable = ["quarantine", "scrapped", "lost", "disposed", "in_transfer", "under_repair"];
    const eligible = (Array.isArray(rows) ? rows : []).filter(
      (row) =>
        row?.serial_no &&
        row.selectable !== false &&
        !unusable.includes(String(row.status || "").toLowerCase()) &&
        !takenElsewhere.has(String(row.serial_no).toLowerCase()),
    );
    const assigned = new Set();
    const pick = (pool, count) => {
      const out = [];
      for (const row of pool) {
        if (out.length >= count) break;
        const key = String(row.serial_no).toLowerCase();
        if (assigned.has(key)) continue;
        assigned.add(key);
        out.push(String(row.serial_no));
      }
      return out;
    };
    // Entity-held serials are not tied to a batch row; stock serials are.
    const batchTied = !isEntitySource(form.source);

    return allocateFifo(line, line.quantity).slices.map((slice) => {
      const need = Math.floor(Number(slice.qty) || 0);
      const own = batchTied
        ? eligible.filter((row) => row.stockId && String(row.stockId) === String(slice.row.id))
        : [];
      const picked = pick(own, need);
      if (picked.length < need) {
        picked.push(
          ...pick(
            eligible.filter((row) => !batchTied || !row.stockId),
            need - picked.length,
          ),
        );
      }
      return picked;
    });
  };

  // Turn each auto line into one line per batch (new lines only).
  const expandAutoLines = (lines) =>
    lines.flatMap((item) => {
      if (!isAutoLine(item)) return [item];
      const { slices } = allocateFifo(item, item.quantity);
      const serialPlan = isLineSerialTracked(item) ? getAutoSerialPlan(item) : null;
      return slices.map((slice, sliceIndex) => ({
        ...item,
        clientKey: `${item.clientKey}-b${sliceIndex}`,
        stockId: Number(slice.row.id),
        batchNo: slice.row.batchNo || "",
        lotNo: slice.row.lotNo || "",
        quantity: slice.qty,
        baseAvailableQty: Number(slice.row.availableQty || 0),
        unitCost:
          Number(slice.row.unitCost || 0) > 0
            ? Number(slice.row.unitCost)
            : Number(item.unitCost || 0),
        serialNo: serialPlan ? (serialPlan[sliceIndex] || []).join(", ") : "",
      }));
    });

  const handleUseAutoBatch = (index) => {
    setItems((current) =>
      current.map((item, itemIndex) => {
        if (itemIndex !== index) return item;
        const first = getAutoCaps(item)[0]?.row;
        return {
          ...item,
          batchMode: "auto",
          ...(first
            ? {
                stockId: String(first.id),
                batchNo: first.batchNo || "",
                lotNo: first.lotNo || "",
                historicalSerialNos: first.serialNo || "",
                unitCost:
                  Number(first.unitCost || 0) > 0
                    ? Number(first.unitCost)
                    : Number(item.unitCost || 0),
              }
            : {}),
        };
      }),
    );
  };

  // Switch this line to another batch of the same product.
  const handleBatchChange = (index, stockId) => {
    const line = items[index];
    const row = getBatchRows(line).find(
      (record) => String(record.id) === String(stockId),
    );
    if (!line || !row) {
      return;
    }

    setItems((current) =>
      current.map((item, itemIndex) => {
        if (itemIndex !== index) {
          return item;
        }

        const next = {
          ...item,
          batchMode: "manual",
          stockId: String(row.id),
          batchNo: row.batchNo || "",
          lotNo: row.lotNo || "",
          serialNo: "", // batch stock aggregate may contain already-used serials
          historicalSerialNos: row.serialNo || "",
          baseAvailableQty: Number(row.availableQty || 0),
          unitCost:
            Number(row.unitCost || 0) > 0
              ? Number(row.unitCost)
              : Number(item.unitCost || 0),
        };

        const max = getLineMaxQty(next);
        if (max && Number(next.quantity) > max) {
          next.quantity = max;
        }
        return next;
      }),
    );
  };

  // Add a new line for another batch of the same product (multi-batch quarantine).
  const handleAddBatchLine = (index, stockId) => {
    const line = items[index];
    const row = getBatchRows(line).find(
      (record) => String(record.id) === String(stockId),
    );
    if (!line || !row) {
      return;
    }

    setItems((current) => {
      const next = [...current];
      next.splice(
        index + 1,
        0,
        createQuarantineItem({
          stockId: String(row.id),
          productId: line.productId,
          quantity: 1,
          baseAvailableQty: Number(row.availableQty || 0),
          conversionFactor: line.conversionFactor,
          uomId: line.uomId,
          uomName: line.uomName,
          unitCost: Number(row.unitCost || 0),
          batchNo: row.batchNo || "",
          lotNo: row.lotNo || "",
          serialNo: "", // batch stock aggregate may contain already-used serials
          historicalSerialNos: row.serialNo || "",
          condition: line.condition,
          isTransferAble: line.isTransferAble,
          productName: line.productName,
          remarks: line.remarks,
        }),
      );
      return next;
    });
  };

  const updateForm = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));

  const updateItem = (index, key, value) =>
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [key]: value } : item,
      ),
    );

  const updateLineUom = async (index, value, uomOption) => {
    const currentItem = items[index];
    if (!currentItem) return;

    const productId = currentItem.productId;
    let nextConversionFactor = 1;

    // 1. Resolve conversion factor from option properties or fetch fallback from API
    if (uomOption?.conversionFactor) {
      nextConversionFactor = Number(uomOption.conversionFactor) || 1;
    } else if (productId && value) {
      try {
        const options = await productService.getUnitOptions(productId, {
          usage: "quarantine",
        });
        const match = options.find((row) => String(row.id) === String(value));
        nextConversionFactor = Number(match?.conversionFactor ?? 1) || 1;
      } catch (error) {
        console.error("Failed to load UOM conversion factor:", error);
      }
    }

    // 2. Re-calculate Unit Cost according to the conversion factor ratio change
    const previousFactor = Number(currentItem.conversionFactor) || 1;
    const currentUnitCost = Number(currentItem.unitCost) || 0;

    // Base cost = cost / previous factor -> New cost = base cost * next factor
    const baseCost = currentUnitCost / previousFactor;
    const standardUnitCost = Number(
      (baseCost * nextConversionFactor).toFixed(4),
    );

    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              uomId: value,
              conversionFactor: nextConversionFactor,
              unitCost: standardUnitCost,
            }
          : item,
      ),
    );
  };

  const handleProductChange = async (index, productId, option = null) => {
    if (!productId) {
      setItems((current) =>
        current.map((item, itemIndex) =>
          itemIndex === index
            ? {
                ...item,
                productId: "",
                stockId: "",
                baseAvailableQty: null,
                batchNo: "",
                lotNo: "",
                serialNo: "",
                uomId: "",
                uomName: "",
                conversionFactor: 1,
                unitCost: 0,
              }
            : item,
        ),
      );
      return;
    }

    const product =
      option?.raw ||
      products.find((entry) => String(entry.id) === String(productId));
    const normalizedUom = normalizeUomFromApi(product || {});
    const catalogUnitCost = await resolveProductUnitCostFromCatalog(
      product,
      productId,
      productService,
    );

    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              productId,
              stockId: "",
              baseAvailableQty: null,
              batchNo: "",
              lotNo: "",
              serialNo: "",
              uomId: resolveDefaultUomId(product),
              uomName: normalizedUom.uomName,
              conversionFactor: 1,
              unitCost: catalogUnitCost,
              productName: product?.productName || product?.name || "",
            }
          : item,
      ),
    );

    if (
      !isEntitySource(form.source) ||
      !entityMeta?.holderId ||
      !productId ||
      !form.sectorId
    ) {
      return;
    }

    try {
      const custody = await quarantineEntityService.getCustody({
        source: normalizeEntitySource(form.source),
        holderId: entityMeta.holderId,
        sectorId: Number(form.sectorId),
        productId: Number(productId),
      });

      // Batches the entity holds, oldest first; the line starts on the oldest
      // one in Auto (FIFO) mode and can draw on every batch.
      const entityRows = buildEntityBatchRows(custody?.items, productId);
      setEntityBatchRows((current) => ({
        ...current,
        [String(productId)]: entityRows,
      }));
      const firstRow = entityRows[0];
      const openRows = (custody?.items || []).filter(
        (row) => Number(row.balanceQty || 0) > 0 && row.stockId,
      );
      const match =
        openRows.find(
          (row) => firstRow && String(row.stockId) === String(firstRow.id),
        ) || openRows[0];

      if (match) {
        const matchCost = Number(match.unitCost || 0);
        const fallbackPrice = resolveProductUnitCost(product);

        setItems((current) =>
          current.map((item, itemIndex) =>
            itemIndex === index
              ? {
                  ...item,
                  batchMode: "auto",
                  productId: String(productId),
                  stockId: String(match.stockId),
                  quantity: Number(match.balanceQty || 1),
                  baseAvailableQty: sumCustodyBalanceForStock(
                    custody?.items,
                    match,
                  ),
                  uomId: match.uomId
                    ? String(match.uomId)
                    : resolveDefaultUomId(product),
                  uomName: normalizeUomFromApi(match).uomName,
                  unitCost: matchCost > 0 ? matchCost : fallbackPrice,
                  batchNo: match.batchNo || "",
                  lotNo: match.lotNo || "",
                  serialNo: "", // never preselect serials from custody aggregates
                  historicalSerialNos: match.serialNo || "",
                  condition: "suspected",
                  productName: product?.productName || product?.name || "",
                }
              : item,
          ),
        );
        return;
      }

      const normalizedSource = normalizeEntitySource(form.source);
      const entityLabel = formatSourceLabel(form.source).toLowerCase();

      // Open custody parked under another sector cannot be drawn from the
      // chosen origin sector — name the sector instead of offering settlement.
      const otherSectorNames = custody?.openCustodySectorNames || [];
      if (otherSectorNames.length > 0) {
        toast.error(
          `Open custody for this product exists on the selected ${entityLabel} under sector${otherSectorNames.length > 1 ? "s" : ""}: ${otherSectorNames.join(", ")}. Switch the origin sector to use it.`,
        );
        handleProductChange(index, "", null);
        return;
      }

     
            // Non-vehicle sources: a booked product+entity custody is settled for
      // good. Vehicle wise may re-record stock, so fall through to the modal.
      if (custody?.hasPriorCustody && normalizedSource !== "vehicle") {
        toast.error(
          `No open custody for this product on the selected ${entityLabel} — it was already recorded and later returned or emptied, so the opening balance cannot be settled again.`,
        );
        handleProductChange(index, "", null);
        return;
      }

      if (normalizedSource !== 'vehicle') {
        toast.error(
          `No open custody for this product on the selected ${entityLabel}. Record the custody first.`,
        );
        handleProductChange(index, "", null);
        return;
      }

      if (!canRecordVehicleStock) {
        toast.error(
          "You do not have permission to record ad-hoc vehicle stock. Ask an admin to grant the quarantine.vehicle_stock_record permission.",
        );
        handleProductChange(index, "", null);
        return;
      }

      setEntityStockModalLine({
        index,
        productId: String(productId),
        productLabel:
          formatProductOptionLabel(product) || `Product #${productId}`,
      });
      setEntityStockModalOpen(true);
    } catch (error) {
      toast.error(
        quarantineEntityService.getErrorMessage(
          error,
          "Failed to check entity custody for this product.",
        ),
      );
    }
  };

  const refreshEntityAssociatedStocks = async () => {
    setCustodyRefreshTick((tick) => tick + 1);
    if (
      !entityMeta?.holderId ||
      !form.sectorId ||
      !isEntitySource(form.source)
    ) {
      setAssociatedStocks([]);
      return [];
    }
    setAssociatedStocksLoading(true);
    try {
      const custody = await quarantineEntityService.getCustody({
        source: normalizeEntitySource(form.source),
        holderId: entityMeta.holderId,
        sectorId: Number(form.sectorId),
      });
      const custodyItems = custody.items || [];
      setAssociatedStocks(custodyItems);
      setEntityMeta((current) =>
        current
          ? {
              ...current,
              hasOpenCustody: custody.hasOpenCustody,
            }
          : null,
      );
      return custodyItems;
    } catch {
      setAssociatedStocks([]);
      return [];
    } finally {
      setAssociatedStocksLoading(false);
    }
  };

  const applyCustodyToModalLine = async (recordedAssignment = null) => {
    if (!entityStockModalLine || !entityMeta?.holderId) {
      await refreshEntityAssociatedStocks();
      return;
    }

  const { index, productId, requestedQty } = entityStockModalLine;
    try {
      let match = null;
      let custodyRows = [];
      if (recordedAssignment?.stockId && Number(recordedAssignment.balanceQty || 0) > 0) {
        match = recordedAssignment;
      } else {
        const custody = await quarantineEntityService.getCustody({
          source: normalizeEntitySource(form.source),
          holderId: entityMeta.holderId,
          sectorId: Number(form.sectorId),
          productId: Number(productId),
        });
        custodyRows = custody.items || [];
        match = custodyRows.find(
          (row) => Number(row.balanceQty || 0) > 0 && row.stockId,
        );
      }
      if (match) {
        const product = products.find(
          (p) => String(p.id) === String(productId),
        );
        const matchCost = Number(match.unitCost);
        const fallbackPrice = resolveProductUnitCost(product);

        setItems((current) =>
          current.map((item, itemIndex) =>
            itemIndex === index
              ? {
                  ...item,
                  productId: String(productId),
                  stockId: String(match.stockId),
                  quantity: requestedQty
                    ? Math.min(
                        Number(requestedQty),
                        sumCustodyBalanceForStock(custodyRows, match) ||
                          Number(match.balanceQty || 0),
                      )
                    : Number(match.balanceQty || 1),
                  baseAvailableQty:
                    sumCustodyBalanceForStock(custodyRows, match) ||
                    Number(match.balanceQty || 0),
                  uomId: match.uomId
                    ? String(match.uomId)
                    : resolveDefaultUomId(product),
                  uomName: normalizeUomFromApi(match).uomName,
                  unitCost: matchCost > 0 ? matchCost : fallbackPrice,
                  batchNo: match.batchNo || "",
                  lotNo: match.lotNo || "",
                  serialNo: "", // never preselect serials from custody aggregates
                  historicalSerialNos: match.serialNo || "",
                  condition: "suspected",
                  productName: product?.productName || product?.name || "",
                }
              : item,
          ),
        );
      }
    } finally {
      await refreshEntityAssociatedStocks();
      setEntityStockModalLine(null);
    }
  };

  const selectedSourceReference =
    sourceReferenceOptions.find(
      (option) => option.reference === form.sourceReference,
    ) || null;
  const sourceReferenceLabel = getSourceReferenceLabel(form.source);
  const sourceReferencePlaceholder =
    (isStockSource(form.source) || isEntitySource(form.source)) &&
    !form.sectorId
      ? "Select sector first"
      : getSourceReferencePlaceholder(
          form.source,
          sourceReferenceLoading,
          sourceReferenceOptions.length > 0,
        );
  const sectorOptions = useMemo(
    () =>
      sectors.map((sector) => ({
        value: String(sector.id),
        label: sectorLabel(sector, String(sector.id)),
      })),
    [sectors],
  );
  const sourceReferenceSelectOptions = useMemo(
    () =>
      sourceReferenceOptions.map((option) => ({
        value: option.reference,
        label: option.label,
      })),
    [sourceReferenceOptions],
  );
  const productOptions = useMemo(
    () =>
      products.map((product) => ({
        value: String(product.id),
        label: formatProductOptionLabel(product),
        raw: product,
      })),
    [products],
  );
  const findProduct = (productId) =>
    products.find((entry) => String(entry.id) === String(productId));

  // Where a line's serial choices come from: serials HELD by the entity for
  // entity sources (vehicle/employee/...), in-stock serials of the sector otherwise.
  const serialScope = (item) => {
    if (!item?.productId) return null;

    if (isEntitySource(form.source)) {
      // Quarantine custody lookup may use LOCAL vehicles.id, but InventorySerial
      // always uses vehicles.externalTransportId for a vehicle holder.
      const holderId = form.source === "vehicle"
        ? entityMeta?.externalTransportId
        : (entityMeta?.holderId || entityMeta?.sourceId);
      const holderType = form.source === "vehicle"
        ? "vehicle"
        : (entityMeta?.custodyType || custodyTypeForSource(form.source));
      if (!holderId) return null;

      return {
        key: `held:${holderType}:${holderId}:${item.productId}`,
        fetch: () =>
          inventorySerialService.getHeldWithTracking({
            productId: item.productId,
            holderType,
            holderId,
          }),
      };
    }

    if (!form.sectorId) return null;

    return {
      key: `${item.productId}:${form.sectorId}`,
      fetch: () =>
        inventorySerialService.getAvailable({
          productId: item.productId,
          sectorId: form.sectorId,
        }),
    };
  };

  useEffect(() => {
    items.forEach((item) => {
      // Skip products explicitly flagged as not serial-tracked.
      // Always check the holder endpoint for an entity source: its response
      // includes the authoritative DB flag even if ProductService dropped it.
      if (!isEntitySource(form.source) &&
          serialTrackingFlag(findProduct(item.productId)) !== true) return;

      const scope = serialScope(item);
      if (!scope || serialOptionsMap[scope.key] !== undefined) return;

      setSerialOptionsMap((current) => ({ ...current, [scope.key]: null }));
      scope
        .fetch()
        .then((result) => {
          const rows = Array.isArray(result) ? result : result?.items;
          if (typeof result?.hasSerialTracking === "boolean") {
            setSerialTrackingByProduct((current) => ({
              ...current,
              [item.productId]: result.hasSerialTracking,
            }));
          }
          setSerialOptionsMap((current) => ({
            ...current,
            [scope.key]: Array.isArray(rows) ? rows : [],
          }));
        })
        .catch(() =>
          setSerialOptionsMap((current) => ({ ...current, [scope.key]: [] })),
        );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, products, form.sectorId, form.source, entityMeta, serialOptionsMap]);

  // Only explicitly serial-tracked products display the multi-select.
  // Never infer serial tracking from an available serial or a missing API flag.
  const isLineSerialTracked = (item) => {
    const verifiedFlag = serialTrackingByProduct[item.productId];
    if (typeof verifiedFlag === "boolean") return verifiedFlag;
    return serialTrackingFlag(findProduct(item.productId)) === true;
  };

  const getSerialOptions = (item, index) => {
    const scope = serialScope(item);
    const rows = scope ? serialOptionsMap[scope.key] : null;
    const selected = parseSerialNos(item.serialNo);
    const takenElsewhere = new Set(
      items
        .filter((line, lineIndex) =>
          lineIndex !== index && String(line.productId) === String(item.productId))
        .flatMap((line) => parseSerialNos(line.serialNo))
        .map((serial) => serial.toLowerCase()),
    );

    // The held/available API is the only authority for whether a serial may be
    // selected. Stock.serialNo is a historical aggregate, NOT an availability list.
    const options = (Array.isArray(rows) ? rows : [])
      .filter((row) =>
        row?.serial_no &&
        (isEntitySource(form.source) || !item.stockId || !row.stockId ||
          String(row.stockId) === String(item.stockId)))
      .map((row) => {
        const serial = String(row.serial_no);
        const status = String(row.status || "").toLowerCase();
        const used = ["quarantine", "scrapped", "lost", "disposed", "in_transfer", "under_repair"].includes(status);
        const duplicated = takenElsewhere.has(serial.toLowerCase());
        return {
          value: serial, label: serial,
          disabled: used || duplicated || row.selectable === false,
          // /held supplies ONLY currently issued/in-use serials for this holder.
          reason: duplicated ? "Selected on another line" :
            (used ? `Already used (${status})` : (row.selectable === false ? "Unavailable" : "")),
        };
      });

    // Old rows may carry serial strings already consumed by previous quarantine
    // entries. Show them disabled for transparency; never silently make them
    // re-selectable just because they appeared in the stock aggregate.
    const known = new Set(options.map((option) => option.value.toLowerCase()));
    const historical = [...selected, ...parseSerialNos(item.historicalSerialNos)];
    historical.forEach((serial) => {
      if (!known.has(serial.toLowerCase())) {
        options.push({ value: serial, label: serial,
          disabled: true, reason: "Not eligible for selected holder (already used, inactive, or assigned elsewhere)" });
        known.add(serial.toLowerCase());
      }
    });
    return options;
  };

  const selectedSectorName = useMemo(
    () =>
      sectorOptions.find((option) => option.value === String(form.sectorId))
        ?.label || "Unassigned",
    [form.sectorId, sectorOptions],
  );
  const selectedQuarantineSectorName = useMemo(
    () =>
      sectorOptions.find(
        (option) => option.value === String(form.quarantineSectorId),
      )?.label || "Unassigned",
    [form.quarantineSectorId, sectorOptions],
  );

  const totalLineCount = items.length;
  const totalQty = items.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0,
  );
  const totalValue = items.reduce(
    (sum, item) =>
      sum + Number(item.quantity || 0) * Number(item.unitCost || 0),
    0,
  );

  function handleSourceChange(nextSource) {
    entityKeyRef.current = null;
    setEntityBatchRows({});
    setForm((current) => ({
      ...current,
      source: nextSource,
      sourceReference: "",
    }));
    setEntityMeta(null);
    setAssociatedStocks([]);
    setMaintenanceHistory([]);
    setMaintenanceError("");
    setEntityStockModalOpen(false);
    setEntityStockModalLine(null);

    if (isStockSource(nextSource) || isEntitySource(nextSource)) {
      setItems(isEntitySource(nextSource) ? [createQuarantineItem()] : []);
      return;
    }

    if (isStockSource(form.source) || isEntitySource(form.source)) {
      setItems([createQuarantineItem()]);
    }
  }

  // const handleQuantityBlur = (index) => {
  //   setItems((current) =>
  //     current.map((item, itemIndex) => {
  //       if (itemIndex !== index) {
  //         return item;
  //       }

  //       const maxQty = getLineMaxQty(item);
  //       let quantity = Number(item.quantity);

  //       if (!Number.isFinite(quantity) || quantity <= 0) {
  //         quantity = 1;
  //       }

  //       if (maxQty && quantity > maxQty) {
  //         quantity = maxQty;
  //       }

  //       return { ...item, quantity };
  //     }),
  //   );
  // };

const handleQuantityBlur = (index) => {
  const line = items[index];
  const requestedQty = Number(line?.quantity);
  const maxQty = line ? resolveLineMax(line) : null;

  // Vehicle wise: required qty is more than the used (custody) qty on the vehicle
  const exceedsUsedQty =
    normalizeEntitySource(form.source) === "vehicle" &&
    Boolean(entityMeta?.holderId) &&
    Boolean(line?.productId) &&
    Boolean(line?.stockId) &&
    Number.isFinite(requestedQty) &&
    Boolean(maxQty) &&
    requestedQty > maxQty + 0.0001;

  setItems((current) =>
    current.map((item, itemIndex) => {
      if (itemIndex !== index) {
        return item;
      }

      const lineMax = resolveLineMax(item);
      let quantity = Number(item.quantity);

      if (!Number.isFinite(quantity) || quantity <= 0) {
        quantity = 1;
      }

      if (lineMax && quantity > lineMax) {
        quantity = lineMax;
      }

      return { ...item, quantity };
    }),
  );

  if (!exceedsUsedQty) {
    return;
  }

  if (!canRecordVehicleStock) {
    toast.error(
      `Only ${Number(maxQty).toLocaleString()} used on this vehicle, but ${requestedQty.toLocaleString()} required. You do not have permission to record vehicle stock (quarantine.vehicle_stock_record).`,
    );
    return;
  }

  setEntityStockModalLine({
    index,
    productId: String(line.productId),
    productLabel:
      productOptions.find(
        (option) => String(option.value) === String(line.productId),
      )?.label ||
      line.productName ||
      `Product #${line.productId}`,
    requestedQty, // remember what the user actually needed
  });
  setEntityStockModalOpen(true);
};


  async function handleSubmit() {
    if (!canSubmit) {
      toast.error(
        `You do not have permission to ${isEditMode ? "update" : "create"} quarantine entries.`,
      );
      return;
    }

    const validItems = items
      .map((item, index) => ({
        ...item,
        _originalIndex: index,
        productId: Number(item.productId),
        stockId: item.stockId ? Number(item.stockId) : null,
        quantity: Number(item.quantity),
        unitCost: Number(item.unitCost || 0),
      }))
      .filter((item) => item.productId && item.quantity > 0);

    if (!form.sectorId || !form.quarantineSectorId || !form.entryDate) {
      toast.error("Origin sector, quarantine sector, and date are required.");
      return;
    }

    if (validItems.length === 0) {
      toast.error(
        isStockSource(form.source)
          ? "Select at least one product from the picker to build the quarantine list."
          : isEntitySource(form.source)
            ? "Select at least one product with open custody to build the quarantine list."
            : "Add at least one item with a product and quantity.",
      );
      return;
    }

    const serialOverLine = validItems.find(
      (item) =>
        parseSerialNos(item.serialNo).length > Math.floor(item.quantity) &&
        isLineSerialTracked(item),
    );

    if (serialOverLine) {
      toast.error(
        `Line ${serialOverLine._originalIndex + 1}: you selected more serial numbers than the line quantity.`,
      );
      return;
    }

    const usedSerialLine = validItems.find((item) => {
      if (!isLineSerialTracked(item)) return false;
      const choices = getSerialOptions(item, item._originalIndex);
      const bySerial = new Map(choices.map((option) => [option.value.toLowerCase(), option]));
      return parseSerialNos(item.serialNo).some((serial) => {
        const option = bySerial.get(serial.toLowerCase());
        return !option || option.disabled;
      });
    });
    if (usedSerialLine) {
      toast.error(`Line ${usedSerialLine._originalIndex + 1}: an already-used or unavailable serial is selected. Remove it and choose an eligible serial.`);
      return;
    }

    const autoShortLine = validItems.find(
      (item) =>
        isAutoLine(item) &&
        allocateFifo(item, item.quantity).shortage > 0.0001,
    );
    if (autoShortLine) {
      toast.error(
        `Line ${autoShortLine._originalIndex + 1}: quantity exceeds the combined available stock of all batches.`,
      );
      return;
    }

    if (isStockSource(form.source)) {
      const missingStockLine = validItems.find((item) => !item.stockId);
      if (missingStockLine) {
        toast.error(
          "Every line from current stock must reference a stock row.",
        );
        return;
      }

      const overCapLine = validItems.find((item) => {
        if (isAutoLine(item)) return false;
        const sourceLine = items.find(
          (line) => String(line.stockId) === String(item.stockId),
        );
        const maxQty = getLineMaxQty(sourceLine);
        return Boolean(maxQty) && item.quantity > maxQty;
      });

      if (overCapLine) {
        toast.error(
          "One or more quantities exceed the available stock for that row.",
        );
        return;
      }
    }

    if (isEntitySource(form.source)) {
      if (!entityMeta?.holderId) {
        toast.error("Select an entity and wait for SCM sync before saving.");
        return;
      }
      const missingStockLine = validItems.find((item) => !item.stockId);
      if (missingStockLine) {
        toast.error(
          "Every entity quarantine line must reference a custody stock row. Select a product to check or assign custody.",
        );
        return;
      }

      const freshStocks = await refreshEntityAssociatedStocks();
      // const staleLines = validItems.filter((item) => {
      //   const match = (freshStocks || []).find(
      //     (stock) =>
      //       String(stock.stockId) === String(item.stockId) &&
      //       Number(stock.productId) === Number(item.productId) &&
      //       Number(stock.balanceQty || 0) + 0.0001 >= Number(item.quantity),
      //   );
      //   return !match;
      // });

      const isSubmitted = isEditMode; // this form only edits draft/pending_review; draft holds nothing yet

const staleLines = validItems.filter((item) => {
  const original = (existingItems || []).find(
    (e) => String(e.stockId) === String(item.stockId),
  );
  const alreadyHeld = Number(original?.quantity || 0);

  const match = (freshStocks || []).find(
    (stock) =>
      String(stock.stockId) === String(item.stockId) &&
      Number(stock.productId) === Number(item.productId) &&
      Number(stock.balanceQty || 0) + alreadyHeld + 0.0001 >= Number(item.quantity),
  );
  return !match;
});

    //   if (staleLines.length > 0) {
    //     // A stale line means custody existed when it was picked — the balance
    //     // changed or emptied since. Never re-open the settlement modal for
    //     // it; the user must re-check or remove the affected lines.
    //     toast.error(
    //       "One or more entity custody assignments are no longer valid. Re-check or remove the affected stock lines.",
    //     );
    //     return;
    //   }
    // }

    if (isEntitySource(form.source)) {
  const holder =
    entityMeta?.sourceId ||
    entityMeta?.holderId ||
    (normalizeEntitySource(form.source) === "sector" ? Number(form.sectorId) : 0);
  if (!holder) {
    toast.error("Select the entity for this source before saving.");
    return;
  }
}
    }

    // Auto (FIFO) lines become one saved line per batch.
    const submitItems = expandAutoLines(validItems);

    setSaving(true);
    setError("");

    try {
      const headerPayload = {
        sectorId: Number(form.sectorId),
        quarantineSectorId: Number(form.quarantineSectorId),
        entryDate: form.entryDate,
        source: normalizeEntitySource(form.source),
        sourceReference: isEntitySource(form.source)
          ? entityMeta?.sourceReference || form.sourceReference || null
          : form.sourceReference || null,
        sourceType: isEntitySource(form.source)
          ? entityMeta?.sourceType || selectedSourceReference?.sourceType || null
          : selectedSourceReference?.sourceType || null,
        sourceId: isEntitySource(form.source)
          ? entityMeta?.sourceId || entityMeta?.holderId || null
          : selectedSourceReference?.sourceId || null,
        description: form.description || null,
        remarks: form.remarks || null,
      };

      let record;
      if (isEditMode) {
        record = await quarantineService.update(id, headerPayload);
        await quarantineService.syncItems(record.id, submitItems, existingItems);
      } else {
        record = await quarantineService.create({
          ...headerPayload,
          items: submitItems.map((item) => ({
            productId: item.productId,
            stockId: item.stockId || null,
            quantity: item.quantity,
            uomId: item.uomId ? Number(item.uomId) : null,
            unitCost: item.unitCost || 0,
            batchNo: item.batchNo || null,
            lotNo: item.lotNo || null,
            serialNo: isLineSerialTracked(item) ? (item.serialNo || null) : null,
            condition: item.condition || "damaged",
            isTransferAble: item.isTransferAble || "No",
            remarks: item.remarks || null,
          })),
        });
      }

      toast.success(`Recheck entry ${isEditMode ? "updated" : "created"}.`);
      prefetchNavigate(`/quarantine`, { source: "workflow-action" });
    } catch (saveError) {
      const message = quarantineService.getErrorMessage(
        saveError,
        `Unable to ${isEditMode ? "update" : "create"} the quarantine entry.`,
      );
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        Loading quarantine form...
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-4 pb-6">
      {!canSubmit && (
        <div className="mb-4">
          <ScmAccessScopeNotice
            title={`Recheck ${isEditMode ? "update" : "create"} not allowed`}
            message={`This account does not have quarantine ${isEditMode ? "update" : "create"} permission.`}
          />
        </div>
      )}

      <ScmPageHeader
        title={isEditMode ? "Update Recheck Entry" : "New Recheck Entry"}
        subtitle="Capture suspect stock intake with source traceability, live sector context, and a clear downstream disposition brief"
        backLink="/quarantine"
      />

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard
          label="Disposition source"
          value={formatSourceLabel(form.source)}
          note={
            selectedSourceReference?.label ||
            "Choose the upstream source reference that best explains why this stock is entering quarantine."
          }
          tone="slate"
        />
        <SummaryCard
          label="Origin sector"
          value={selectedSectorName}
          note="Origin sector drives stock lookup and pool moves on submit. Recheck sector is reference-only."
          tone="cyan"
        />
        <SummaryCard
          label="Recheck sector"
          value={selectedQuarantineSectorName}
          note="Recorded as the quarantine destination reference only — no stock transfer is performed to this sector."
          tone="slate"
        />
        <SummaryCard
          label="Capture lines"
          value={totalLineCount}
          note={`${Number(totalQty || 0).toLocaleString()} total units are currently staged in the draft.`}
          tone="amber"
        />
        <SummaryCard
          label="Estimated hold value"
          value={formatCurrency(totalValue)}
          note={
            products.length
              ? `${products.length} live product options are currently available for line capture.`
              : "No live product options have been loaded yet."
          }
          tone="emerald"
        />
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_340px]">
        <div className="space-y-4">
          <ScmDetailSection
            title="Recheck context"
            subtitle="Set the intake date, origin and quarantine sectors, and upstream source before capturing the affected stock lines."
            className="mb-0"
            onSync={syncQuarantineContextSection}
            syncing={loading || contextSyncing || sourceReferenceLoading}
            syncDisabled={
              loading ||
              contextSyncing ||
              sourceReferenceLoading ||
              saving ||
              !canSubmit
            }
            syncLabel="Sync quarantine context"
          >
            <div className="grid gap-4 xl:grid-cols-3">
              <FieldGroup label="Origin sector" required>
                <ScmSearchableSelect
                  value={form.sectorId}
                  onChange={(value) => updateForm("sectorId", value)}
                  options={sectorOptions}
                  placeholder="Select origin sector"
                  isDisabled={!canSubmit || saving}
                />
              </FieldGroup>

              <FieldGroup label="Recheck sector" required>
                <ScmSearchableSelect
                  value={form.quarantineSectorId}
                  onChange={(value) => updateForm("quarantineSectorId", value)}
                  options={sectorOptions}
                  placeholder="Select quarantine sector"
                  isDisabled={!canSubmit || saving}
                />
              </FieldGroup>

              <FieldGroup label="Entry date" required>
                <DatePicker
                  id="entry_date"
                  value={form.entryDate || ""}
                  placeholder="DD/MM/YYYY"
                  onChange={(dateStr) => updateForm("entryDate", dateStr)}
                  className={FORM_CONTROL_CLASS}
                />
              </FieldGroup>

              <FieldGroup label="Source" required>
                <ScmSearchableSelect
                  value={form.source}
                  onChange={(value) => handleSourceChange(value || "other")}
                  options={SOURCE_OPTIONS}
                  placeholder="Select source"
                  isDisabled={!canSubmit || saving}
                  isClearable={false}
                />
              </FieldGroup>

              <div className="xl:col-span-3">
                <FieldGroup label={sourceReferenceLabel}>
                  <ScmSearchableSelect
                    value={form.sourceReference}
                    onChange={(value) => updateForm("sourceReference", value)}
                    options={sourceReferenceSelectOptions}
                    placeholder={sourceReferencePlaceholder}
                    isDisabled={
                      sourceReferenceLoading ||
                      !canSubmit ||
                      saving ||
                      ((isStockSource(form.source) ||
                        isEntitySource(form.source)) &&
                        !form.sectorId)
                    }
                  />
                  {!sourceReferenceLoading &&
                    isStockSource(form.source) &&
                    !form.sectorId && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        Select a sector first to load the approved product list.
                      </p>
                    )}
                  {!sourceReferenceLoading &&
                    sourceReferenceOptions.length === 0 &&
                    ["customer_return", "other"].includes(form.source) && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        No live source references are available for this source
                        yet.
                      </p>
                    )}
                  {!sourceReferenceLoading &&
                    isStockSource(form.source) &&
                    form.sectorId &&
                    sourceReferenceOptions.length === 0 && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        No approved products found.
                      </p>
                    )}
                </FieldGroup>
              </div>

              <div className="xl:col-span-3">
                <FieldGroup label="Description">
                  <textarea
                    rows={4}
                    value={form.description}
                    onChange={(event) =>
                      updateForm("description", event.target.value)
                    }
                    className={TEXTAREA_CLASS}
                    placeholder="Summarize why this stock is being isolated and what the review team should notice first."
                  />
                </FieldGroup>
              </div>
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Recheck lines"
            className="mb-0"
            onSync={syncQuarantineItemsSection}
            syncing={loading || itemsSyncing}
            syncDisabled={loading || itemsSyncing || saving || !canSubmit}
            syncLabel="Sync quarantine items"
          >
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
              <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
                <thead className="bg-slate-100 dark:bg-slate-700/50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      #
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Product
                    </th>
                    <th className="min-w-[250px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Qty / UOM
                    </th>
                    <th className="min-w-[130px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Transferable
                    </th>
                    {canReadPrice && (
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        Unit cost
                      </th>
                    )}
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Product condition
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Batch
                    </th>
                    <th className="min-w-[220px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Serial No
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Notes
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
                  {items.map((item, index) => {
                    const autoLine = isAutoLine(item);
                    const lineMaxQty = resolveLineMax(item);
                    const autoPlan = autoLine
                      ? allocateFifo(item, item.quantity)
                      : null;
                    const serialTracked = isLineSerialTracked(item);
                    const serialScopeKey = serialScope(item)?.key;
                    const autoSerials =
                      autoLine && serialTracked ? getAutoSerialPlan(item).flat() : [];
                    const batchOptions =
                      (isStockSource(form.source) ||
                        isEntitySource(form.source)) &&
                      item.stockId
                        ? getBatchOptions(item)
                        : [];
                    const addBatchOptions = autoLine
                      ? []
                      : batchOptions.filter(
                          (option) => option.value !== String(item.stockId),
                        );
                    const selectBatchOptions =
                      ((isStockSource(form.source) ||
                        isEntitySource(form.source)) &&
                        batchOptions.length > 1) ||
                      autoLine
                        ? [
                            {
                              value: AUTO_BATCH,
                              label: `Auto (FIFO) · all batches · avail ${Number(lineMaxQty || 0).toLocaleString()}`,
                            },
                            ...batchOptions,
                          ]
                        : batchOptions;
                    return (
                    <tr key={item.clientKey}>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                        {index + 1}
                      </td>
                      <td className="min-w-[280px] px-4 py-3">
                        {item.stockId ? (
                          <div className={READ_ONLY_CLASS}>
                            {productOptions.find(
                              (option) =>
                                String(option.value) === String(item.productId),
                            )?.label || item.productName || `Product #${item.productId}`}
                          </div>
                        ) : (
                          <ScmSearchableSelect
                            value={item.productId}
                            onChange={(value, option) =>
                              handleProductChange(index, value, option)
                            }
                            options={productOptions}
                            placeholder="Select product"
                            isDisabled={!canSubmit || saving}
                          />
                        )}
                      </td>
                      <td className="min-w-[250px] px-4 py-3">
                        <div className="grid grid-cols-[minmax(90px,1fr)_minmax(110px,1fr)] gap-2">
                          <div>
                            <input
                              type="number"
                              min="0.0001"
                              max={lineMaxQty || undefined}
                              step="0.0001"
                              value={item.quantity}
                              onChange={(event) =>
                                updateItem(index, "quantity", event.target.value)
                              }
                              onBlur={() => handleQuantityBlur(index)}
                              className={`${FORM_CONTROL_CLASS} text-right`}
                            />
                            {lineMaxQty ? (
                              <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                                Max: {Number(lineMaxQty).toLocaleString()}
                                {autoLine
                                  ? " · all batches"
                                  : isStockSource(form.source) ||
                                      isEntitySource(form.source)
                                    ? " · this batch"
                                    : ""}
                              </p>
                            ) : null}
                            {formatBaseQuantityHint(
                              item.quantity,
                              item.conversionFactor,
                              "base units",
                            ) ? (
                              <p className="mt-0.5 text-[10px] text-slate-400 dark:text-slate-500">
                                {formatBaseQuantityHint(
                                  item.quantity,
                                  item.conversionFactor,
                                  "base units",
                                )}
                              </p>
                            ) : null}
                          </div>
                          {item.productId ? (
                            <UomSelect
                              value={item.uomId}
                              onChange={(value, option) =>
                                updateLineUom(index, value, option)
                              }
                              productId={item.productId}
                              usage="quarantine"
                            />
                          ) : (
                            <div className={READ_ONLY_CLASS}>—</div>
                          )}
                        </div>
                      </td>
                      <td className="min-w-[130px] px-4 py-3">
                        <select
                          value={item.isTransferAble || "No"}
                          onChange={(event) =>
                            updateItem(index, "isTransferAble", event.target.value)
                          }
                          disabled={!canSubmit || saving}
                          className={FORM_CONTROL_CLASS}
                        >
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </select>
                      </td>
                      {canReadPrice && (
                        <td className="min-w-[140px] px-4 py-3">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unitCost}
                            onChange={(event) =>
                              updateItem(index, "unitCost", event.target.value)
                            }
                            className={`${FORM_CONTROL_CLASS} text-right`}
                          />
                      </td>
                      )}
                      <td className="min-w-[190px] px-4 py-3">
                        <ScmSearchableSelect
                          value={item.condition}
                          onChange={(value) =>
                            updateItem(index, "condition", value || "damaged")
                          }
                          options={CONDITION_OPTIONS}
                          placeholder="Select product condition"
                          isDisabled={!canSubmit || saving}
                          isClearable={false}
                        />
                      </td>
                      <td className="min-w-[200px] px-4 py-3">
                        {batchOptions.length > 1 ||
                        (batchOptions.length === 1 && canSubmit) ? (
                          <div className="space-y-1">
                            <ScmSearchableSelect
                              value={autoLine ? AUTO_BATCH : String(item.stockId)}
                              onChange={(value) =>
                                value &&
                                (value === AUTO_BATCH
                                  ? handleUseAutoBatch(index)
                                  : handleBatchChange(index, value))
                              }
                              options={selectBatchOptions}
                              placeholder="Select batch"
                              isDisabled={!canSubmit || saving}
                              isClearable={false}
                            />
                            {autoLine && autoPlan?.slices.length ? (
                              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                FIFO:{" "}
                                {autoPlan.slices
                                  .map(
                                    (slice) =>
                                      `${slice.row.batchNo || "No batch"} × ${Number(slice.qty).toLocaleString()}`,
                                  )
                                  .join(" → ")}
                              </p>
                            ) : null}
                            {autoLine && autoPlan?.shortage > 0.0001 ? (
                              <p className="text-[10px] text-red-500">
                                Exceeds combined stock by{" "}
                                {Number(autoPlan.shortage).toLocaleString()}
                              </p>
                            ) : null}
                            {canSubmit && addBatchOptions.length > 0 ? (
                              <ScmSearchableSelect
                                value=""
                                onChange={(value) =>
                                  value && handleAddBatchLine(index, value)
                                }
                                options={addBatchOptions}
                                placeholder="+ Add another batch"
                                isDisabled={saving}
                                isClearable={false}
                              />
                            ) : null}
                          </div>
                        ) : item.stockId ? (
                          <div className={READ_ONLY_CLASS}>
                            {item.batchNo || "—"}
                          </div>
                        ) : (
                          <input
                            value={item.batchNo}
                            onChange={(event) =>
                              updateItem(index, "batchNo", event.target.value)
                            }
                            className={FORM_CONTROL_CLASS}
                            placeholder="Optional batch tag"
                          />
                        )}
                      </td>
                      <td className="min-w-[220px] px-4 py-3">
                        {serialTracked && autoLine ? (
                          <div>
                            <div className={READ_ONLY_CLASS} title={autoSerials.join(", ")}>
                              {autoSerials.length
                                ? `Auto: ${autoSerials.slice(0, 3).join(", ")}${
                                    autoSerials.length > 3
                                      ? ` +${autoSerials.length - 3} more`
                                      : ""
                                  }`
                                : "Auto (FIFO)"}
                            </div>
                            {serialOptionsMap[serialScopeKey] !== null &&
                            autoSerials.length < Math.floor(Number(item.quantity) || 0) ? (
                              <p className="text-[10px] text-red-500">
                                Only {autoSerials.length} eligible serial(s) found
                              </p>
                            ) : null}
                          </div>
                        ) : serialTracked ? (
                          <SerialMultiSelect
                            options={getSerialOptions(item, index)}
                            value={parseSerialNos(item.serialNo)}
                            onChange={(next) => {
                              // Only eligible API choices can be selected. Do not
                              // copy stock-history strings into option state.
                              updateItem(index, "serialNo", next.join(", "));
                            }}
                            max={Math.floor(Number(item.quantity) || 0)}
                            disabled={!canSubmit || saving}
                            loading={serialOptionsMap[serialScopeKey] === null}
                          />
                        ) : (
                          <div className={READ_ONLY_CLASS}>—</div>
                        )}
                      </td>
                      <td className="min-w-[200px] px-4 py-3">
                        <input
                          value={item.remarks}
                          onChange={(event) =>
                            updateItem(index, "remarks", event.target.value)
                          }
                          className={FORM_CONTROL_CLASS}
                          placeholder="Optional notes for this line"
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {items.length > 1 || isStockSource(form.source) ? (
                          <button
                            type="button"
                            onClick={() =>
                              setItems((current) =>
                                current.filter(
                                  (entry) => entry.clientKey !== item.clientKey,
                                ),
                              )
                            }
                            className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:bg-rose-900/20 dark:text-rose-300 dark:hover:bg-rose-900/40"
                          >
                            Remove
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Keep one line
                          </span>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              {!isStockSource(form.source) ? (
                <button
                  type="button"
                  onClick={() =>
                    setItems((current) => [...current, createQuarantineItem()])
                  }
                  className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
                >
                  + Add quarantine item
                </button>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Use the stock picker above to append more rows from current
                  inventory.
                </p>
              )}
              {canReadPrice && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Draft estimate: {Number(totalQty || 0).toLocaleString()} units •{" "}
                  {formatCurrency(totalValue)}
                </p>
              )}
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Remarks & narrative"
            subtitle="Keep the handoff note tight so the review team can move quickly once the entry lands in the queue."
          >
            <textarea
              rows={4}
              value={form.remarks}
              onChange={(event) => updateForm("remarks", event.target.value)}
              className={TEXTAREA_CLASS}
              placeholder="Add handling instructions, physical observations, or reviewer notes that should stay attached to this quarantine entry."
            />
          </ScmDetailSection>

          <div className="flex flex-wrap gap-3">
            <ScmActionButton
              icon="heroicons:check"
              label={
                saving
                  ? "Saving..."
                  : isEditMode
                    ? "Update Entry"
                    : "Save Entry"
              }
              variant="primary"
              onClick={handleSubmit}
              disabled={!canSubmit || saving}
            />
            <ScmActionButton
              icon="heroicons:x-mark"
              label="Cancel"
              variant="secondary"
              onClick={() =>
                prefetchNavigate("/quarantine", { source: "action-button" })
              }
            />
          </div>
        </div>

        <section className="min-w-0 rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90 xl:sticky xl:top-4 xl:self-start">
          <div>
            <div className="mb-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Intake posture
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">
                Selected source lane
              </p>
              <p className="mt-2 text-sm leading-6 text-cyan-900/80 dark:text-cyan-100/80">
                {getSourceGuidance(form.source)}
              </p>
            </div>

            <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                Live draft brief
              </p>
              <div className="mt-3 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    Source reference
                  </p>
                  <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {selectedSourceReference?.label ||
                      "No live reference selected"}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    Intake date
                  </p>
                  <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {form.entryDate || today()}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    Capture scope
                  </p>
                  <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {totalLineCount} line{totalLineCount === 1 ? "" : "s"} •{" "}
                    {Number(totalQty || 0).toLocaleString()} units
                  </p>
                </div>
              </div>
            </div>

            {isEntitySource(form.source) && entityMeta && (
              <div className="rounded-[18px] border border-indigo-200/80 bg-indigo-50/90 p-3 dark:border-indigo-900/40 dark:bg-indigo-950/20">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-700 dark:text-indigo-300">
                  Entity
                </p>
                <p className="mt-2 text-sm leading-6 text-indigo-900/80 dark:text-indigo-100/80">
                  {entityMeta.label || "Entity resolved"}
                </p>
              </div>
            )}

            {isEntitySource(form.source) &&
              (associatedStocksLoading || associatedStocks.length > 0) && (
                <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                    Associated stocks
                  </p>
                  {associatedStocksLoading ? (
                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                      Loading...
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                      {associatedStocks.map((stock) => (
                        <li
                          key={`${stock.productId}-${stock.id}`}
                          className="flex justify-between gap-2"
                        >
                          <span className="truncate">
                            {stock.productName ||
                              `Product #${stock.productId}`}
                          </span>
                          <span className="shrink-0 font-medium">
                            {Number(stock.balanceQty || 0).toLocaleString()}{" "}
                            {stock.uomName || ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

            {normalizeEntitySource(form.source) === "vehicle" &&
              (maintenanceLoading ||
                maintenanceError ||
                maintenanceHistory.length > 0) && (
                <div className="rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
                    Vehicle maintenance
                  </p>
                  {maintenanceLoading ? (
                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                      Loading...
                    </p>
                  ) : maintenanceError ? (
                    <p className="mt-2 text-sm text-rose-600 dark:text-rose-400">
                      {maintenanceError}
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                      {maintenanceHistory.map((record, idx) => (
                        <li key={`maint-${record.id || idx}`}>
                          <p className="font-medium">
                            {record.maintenanceType ||
                              record.type ||
                              "Maintenance"}
                          </p>
                          {record.description && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {record.description}
                            </p>
                          )}
                          {record.date && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {record.date}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
          </div>
        </section>
      </div>

      <EntityAssociatedStockModal
        activeModal={entityStockModalOpen}
        onClose={() => {
          setEntityStockModalOpen(false);
          setEntityStockModalLine(null);
        }}
        source={
          entityMeta?.source ||
          normalizeEntitySource(form.source)
        }
        custodyType={
          entityMeta?.custodyType ||
          custodyTypeForSource(form.source)
        }
        holderId={entityMeta?.holderId}
        sectorId={form.sectorId}
        productId={entityStockModalLine?.productId}
        productLabel={entityStockModalLine?.productLabel}
        entityLabel={entityMeta?.label || selectedSourceReference?.label}
        canRecord={canRecordVehicleStock}
        onAssigned={applyCustodyToModalLine}
      />
    </div>
  );
}