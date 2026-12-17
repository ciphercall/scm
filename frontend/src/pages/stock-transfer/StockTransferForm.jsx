import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import TransferableCell from "@/components/scm/TransferableCell";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Icon } from "@iconify/react";
import {
  ScmAccessScopeNotice,
  ScmAsyncProductSelect,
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
import CompanyService from "@/services/CompanyService";
import ProductService from "@/services/ProductService";
import SectorService from "@/services/SectorService";
import StockService from "@/services/StockService";
import ProductRequestService from "@/services/ProductRequestService";
import StockTransferService from "@/services/StockTransferService";
import AccountLedgerNameService from "@/services/AccountLedgerNameService";
import SalesService from "@/services/SalesService";
import { createDraftItem } from "@/helpers/draftItemKeys";
import { allSectorsForForms } from "@/utils/scmLocation";
import { filterSectorOptionsByAccess } from "@/utils/scmSectorAccess";
import useProductSelectorSearch from "@/hooks/useProductSelectorSearch";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import { useStockAlertConfigGate } from "@/components/scm/StockAlertConfigPromptModal";
import DatePicker from "@/components/scm/DatePicker";
import QuarantineService from "@/services/QuarantineService";

import { todayDate } from "@/utils/dateOnly";

const companyService = new CompanyService();
const productService = new ProductService();
const sectorService = new SectorService();
const stockService = new StockService();
const stockTransferService = new StockTransferService();
const productRequestService = new ProductRequestService();
const quarantineService = new QuarantineService();
const accountLedgerNameService = new AccountLedgerNameService();
const salesService = new SalesService();

const transportTypeOptions = [
  { value: "truck", label: "Truck" },
  { value: "pickup", label: "Pickup" },
  { value: "van", label: "Van" },
  { value: "mini_truck", label: "Mini Truck" },
];

const transferForOptions = [
  { value: "production", label: "Production" },
  { value: "maintenance", label: "Maintenance" },
  { value: "cleaning_purpose", label: "Cleaning Purpose" },
  { value: "construction", label: "Construction" },
  { value: "project", label: "Project" },
  { value: "sales", label: "Sales" },
  { value: "other", label: "Other" },
];

const OUTSIDE_LABOUR_GROUP_ID = 1;

const labourGroupOptions = [
  { value: "1", label: "Outside Labour" },
  { value: "2", label: "Employee" },
  { value: "3", label: "Inside Labour" },
];

// labourGroupId is stored as unsignedBigInteger on the backend, so every
// comparison against it should be numeric rather than string-based.
function isOutsideLabourGroup(labourGroupId) {
  return Number(labourGroupId) === OUTSIDE_LABOUR_GROUP_ID;
}

const FORM_CONTROL_CLASS =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const TEXTAREA_CLASS =
  "min-h-[96px] w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const READ_ONLY_CLASS =
  "flex h-[30px] items-center rounded border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";
const emptyItem = {
  id: null,
  productId: "",
  requestedQty: "",
  serialNumbers: [],
  uomId: "",
  // Batch / lot tracking so a user can pick a specific batch from the
  // source stock snapshot instead of only the product as a whole.
  stockId: "",
  batchNo: "",
  lotNo: "",
  expiryDate: "",
  condition: "",
  requestItemId: null,
  quarantineItemId: null,
  // Recheck items flagged isTransferAble !== "Yes" stay visible but locked.
  notTransferable: false,
  // Free-text purpose of this transfer line (not DB restricted).
  transferFor: "",
};

const createStockTransferItem = (overrides = {}) =>
  createDraftItem(emptyItem, overrides, {
    prefix: "stock-transfer-item",
    stableFields: ["id"],
  });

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

function FieldGroup({ label, required = false, children, className = "" }) {
  return (
    <div>
      <LabelField required={required} className="pb-1.5">
        {label}
      </LabelField>
      {children}
    </div>
  );
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

function formatTransferDate(value) {
  const [y, m, d] = String(value || "").slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : value || "-";
}

function renderStockTransferProductLabel(option = {}) {
  const product = option?.raw;
  if (!product) {
    return (
      <span className="truncate">
        {option?.label || `Product #${option?.value ?? ""}`}
      </span>
    );
  }

  const label = product?.productName || product?.name || `Product #${product?.id ?? ""}`;
  const code =
    product?.productId || product?.sku || product?.productCode || "";

  return (
    <span className="flex min-w-0 items-center gap-1 truncate">
      <span className="truncate">{label}</span>
      {code ? (
        <span className="shrink-0 text-slate-500 dark:text-slate-400">
          ({code})
        </span>
      ) : null}
    </span>
  );
}

function StockTransferProductInfo({
  product = null,
  sourceGroup = null,
  destinationGroup = null,
  reserved = null,
}) {
  if (!product && !sourceGroup && !destinationGroup) {
    return null;
  }

  const resolvedProduct = product || sourceGroup;
  const category =
    resolvedProduct?.category?.name || resolvedProduct?.categoryName || "";
  const subCategory =
    resolvedProduct?.subCategory?.subCategoryName ||
    resolvedProduct?.subCategory?.name ||
    resolvedProduct?.subCategoryName ||
    "";
  const childCategory =
    resolvedProduct?.childCategory?.childCategoryName ||
    resolvedProduct?.childCategoryName ||
    "";

  const sourceAvailable = Number(sourceGroup?.totalAvailableQty || 0);
  const destinationAvailable = Number(
    destinationGroup?.totalAvailableQty || 0,
  );
  const unit = sourceGroup?.unit || destinationGroup?.unit || product?.unit?.name || "";
  const reservedQty = Number(reserved?.reservedQty || 0);
  const reservedTransfers = Array.isArray(reserved?.transfers) ? reserved.transfers : [];

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 dark:border-emerald-500/30 dark:bg-emerald-950/20">
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-[11px] font-bold uppercase tracking-wider">
        {category ? (
          <span className="text-sky-600 dark:text-sky-400">{category}</span>
        ) : null}
        {category && subCategory ? (
          <span className="text-slate-400 dark:text-slate-500">→</span>
        ) : null}
        {subCategory ? (
          <span className="text-purple-600 dark:text-purple-400">
            {subCategory}
          </span>
        ) : null}
        {subCategory && childCategory ? (
          <span className="text-slate-400 dark:text-slate-500">→</span>
        ) : null}
        {childCategory ? (
          <span className="text-indigo-600 dark:text-indigo-400">
            {childCategory}
          </span>
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-600 shadow-sm dark:bg-slate-900/70 dark:text-slate-300">
          <span className="text-slate-400">Available in source:</span>
          <span className="text-emerald-600 dark:text-emerald-400">
            {formatQty(sourceAvailable)} {unit}
          </span>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-600 shadow-sm dark:bg-slate-900/70 dark:text-slate-300">
          <span className="text-slate-400">Available in destination:</span>
          <span className="text-cyan-600 dark:text-cyan-400">
            {formatQty(destinationAvailable)} {unit}
          </span>
        </div>
        {reservedQty > 0 ? (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700 shadow-sm dark:bg-amber-950/40 dark:text-amber-300">
            <span>Reserved (pending transfers):</span>
            <span>
              {formatQty(reservedQty)} {unit}
            </span>
          </div>
        ) : null}
      </div>

      {reservedQty > 0 ? (
        <div className="mt-2 space-y-0.5 text-[11px] text-amber-700 dark:text-amber-300">
          <div className="font-semibold">
            Stock in sector: {formatQty(sourceAvailable + reservedQty)} {unit} −
            reserved {formatQty(reservedQty)} {unit} = available{" "}
            {formatQty(sourceAvailable)} {unit}
          </div>
          {reservedTransfers.map((t, i) => (
            <div key={`${t.transferId ?? i}-${i}`}>
              {t.transferNo || `#${t.transferId}`}
              {t.toSectorName ? ` → ${t.toSectorName}` : ""}:{" "}
              {formatQty(Number(t.qty || 0))} {unit} (
              {t.status === "approved" ? "Approved" : "Pending approval"}
              {t.transferDate ? `, ${t.transferDate}` : ""})
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// Pending (pending_approval / approved) transfers reserve stock in the source
// sector. Subtract that reservation from the snapshot rows (oldest batch first,
// same FIFO order used at dispatch) so every availability figure on the form
// already shows "available - reserved".
function applyReservations(snapshot = [], reservedList = []) {
  const left = new Map(
    (reservedList || []).map((r) => [String(r.productId), Number(r.reservedQty || 0)]),
  );
  if (!left.size) return snapshot;

  const order = (row) => (row.acquiredAt ? new Date(row.acquiredAt).getTime() : Infinity);
  const sorted = [...snapshot].sort((a, b) => order(a) - order(b) || Number(a.id || 0) - Number(b.id || 0));
  const reducedBy = new Map();

  sorted.forEach((row) => {
    const key = String(row.productId);
    let remaining = left.get(key) || 0;
    if (remaining <= 0) return;
    const avail = Number(row.availableQty || 0);
    const take = Math.min(avail, remaining);
    reducedBy.set(row, take);
    left.set(key, remaining - take);
  });

  return snapshot.map((row) =>
    reducedBy.has(row)
      ? { ...row, availableQty: Math.max(0, Number(row.availableQty || 0) - reducedBy.get(row)), reservedQty: reducedBy.get(row) }
      : row,
  );
}

function getSnapshotQuarantineQty(entry = {}) {
  return entry.status === "quarantine" ? Number(entry.availableQty || 0) : 0;
}

// Source stock is always good + available — `used` rows are custody-backed
// and never land in the available pool. The backend filters the source
// snapshot to stockPool=available, so only non-issuable pools (in_custody,
// quarantine, etc.) must be excluded here.
function getTransferableQty(entry = {}) {
  if (!entry) return 0;
  const pool = String(entry.stockPool || "available");
  if (pool !== "available") return 0;
  if (entry.stockCondition && entry.stockCondition !== "good") return 0;
  if (entry.status === "quarantine") return 0;
  return Number(entry.availableQty || 0);
}

function buildCompanyOption(company = {}) {
  return {
    value: String(company.id),
    label:
      company.nameEn ||
      company.name ||
      company.companyName ||
      `Company ${company.id}`,
  };
}

function buildSectorOption(sector = {}) {
  const companyName = sector?.company?.nameEn || sector?.company?.name || "";
  const sectorName =
    sector.name ||
    sector.salesPointName ||
    sector.code ||
    `Sector ${sector.id}`;

  return {
    value: String(sector.id),
    label: companyName ? `${sectorName} (${companyName})` : sectorName,
  };
}

function mergeById(existing = [], incoming = []) {
  const merged = [...existing];
  (incoming || []).forEach((entry) => {
    if (!entry?.id) {
      return;
    }
    if (!merged.some((item) => String(item.id) === String(entry.id))) {
      merged.push(entry);
    }
  });
  return merged;
}

function mergeSelectOption(options = [], entity, { labelFn }) {
  if (!entity?.id) {
    return options;
  }

  const value = String(entity.id);
  if (options.some((entry) => String(entry.value) === value)) {
    return options;
  }

  return [
    ...options,
    {
      value,
      label: labelFn(entity),
    },
  ];
}
function buildProductRequestOptionLabel(request = {}) {
  const fromSector = request.sector?.name || request.fromSectorName || "N/A";
  const toSector = request.toSector?.name || request.toSectorName || "N/A";

  const rawDate = request.createdAt || request.requiredDate;
  const dateLabel = rawDate
    ? new Date(rawDate).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : null;

  const base = `${request.requestNo || `PR-${request.id}`} (${fromSector} → To → ${toSector})`;

  return dateLabel ? `${base} — ${dateLabel}` : base;
}

// productId -> serial-tracked?, filled by the picker (Laravel's answer) so the save
// guard does not depend on the product list carrying hasSerialTracking.
const transferSerialTracked = new Map();

/** Eligibility is returned by Laravel, never inferred from stale stock.serialNo. */
function TransferSerialPicker({
  productId, fromSectorId, quarantineId, excludeTransferId, quantity, value, onChange,
  reservedByOtherLines = [], disabled = false, saved = false,
}) {
  const [data, setData] = useState({ tracked: false, serials: [], manualAllowed: false });
  const [loadingSerials, setLoadingSerials] = useState(false);
  const [manualText, setManualText] = useState("");
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    let active = true;
    if (!productId || !fromSectorId) {
      setData({ tracked: false, serials: [], manualAllowed: false });
      return () => { active = false; };
    }
    setLoadingSerials(true);
    setLoadError("");
    stockTransferService.axios.get(
      `${stockTransferService.baseURL}/api/v2/stock-transfers/serial-choices`,
      { params: {
        fromSectorId, productId,
        quarantineId: quarantineId || undefined,
        excludeTransferId: excludeTransferId || undefined,
      } },
    ).then((response) => {
      if (!active) return;
      const next = response?.data?.data || { tracked: false, serials: [], manualAllowed: false };
      transferSerialTracked.set(String(productId), Boolean(next.tracked));
      setData(next);
    }).catch((error) => {
      if (active) {
        setLoadError(error?.response?.data?.message || "Serials could not be loaded");
        setData({ tracked: false, serials: [], manualAllowed: false });
      }
    }).finally(() => { if (active) setLoadingSerials(false); });
    return () => { active = false; };
  }, [productId, fromSectorId, quarantineId, excludeTransferId]);

  if (!productId || !data.tracked && !loadError && !loadingSerials) return null;
  const selected = Array.isArray(value) ? value : [];
  const limit = Number(quantity);
  const validLimit = Number.isInteger(limit) && limit > 0;
  const canAdd = validLimit && selected.length < limit;
  const normalized = new Set(selected.map((name) => String(name).trim().toLowerCase()));
  const otherLineReserved = new Set(reservedByOtherLines.map(s => String(s).trim().toLowerCase()));
  const addManual = () => {
    const names = manualText.split(/[,\n\r]+/).map(s => s.trim()).filter(Boolean);
    const next = [...selected];
    const known = new Set(normalized);
    for (const name of names) {
      const lower = name.toLowerCase();
      if (known.has(lower) || otherLineReserved.has(lower)) {
        if (otherLineReserved.has(lower)) toast.error(`${name}: selected on another transfer line`);
        continue;
      }
      if (next.length >= limit) break;
      const alreadyRegistered = data.serials.some(row => row.serial_no.toLowerCase() === lower);
      if (alreadyRegistered) { toast.error(`${name}: registered serial cannot be entered as new`); continue; }
      next.push(name);
      known.add(lower);
    }
    onChange(next);
    setManualText("");
  };
  return (
    <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50/60 p-3 dark:border-sky-700 dark:bg-sky-950/20">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-sky-900 dark:text-sky-200">*Serial numbers (tracking enabled)</span>
        <span className="text-xs font-semibold">{selected.length} / {validLimit ? limit : "?"} selected</span>
      </div>
      {loadingSerials && <p className="text-xs text-slate-500">Checking eligible serials...</p>}
      {loadError && <p className="text-xs text-rose-600">{loadError}</p>}
      {!validLimit && <p className="text-xs text-rose-600">Enter a whole-number quantity first.</p>}
      <div className="max-h-40 space-y-1 overflow-auto">
        {(data.serials || [])
          // Only serials that can actually be transferred are listed (plus ones already
          // ticked on this line). Used/issued/held serials stay hidden; data.serials still
          // keeps them so "new serial" entry can reject an already-registered number.
          .filter((option) => option.eligible || normalized.has(option.serial_no.toLowerCase()))
          .map((option) => {
          const checked = normalized.has(option.serial_no.toLowerCase());
          const selectedElsewhere = otherLineReserved.has(option.serial_no.toLowerCase());
          const optionDisabled = disabled || selectedElsewhere || (!option.eligible && !checked) || (!checked && !canAdd);
          return (
            <label key={option.id} className={`flex items-center gap-2 rounded px-1 py-1 text-xs ${optionDisabled ? "opacity-50" : ""}`}>
              <input type="checkbox" checked={checked} disabled={optionDisabled}
                onChange={() => onChange(checked
                  ? selected.filter(s => s.toLowerCase() !== option.serial_no.toLowerCase())
                  : [...selected, option.serial_no])} />
              <span className="font-mono">{option.serial_no}</span>
              {selectedElsewhere && <span className="text-rose-600">Selected on another line</span>}
              {!option.eligible && !checked && !selectedElsewhere && <span className="text-rose-600">{option.reason || "Already used"}</span>}
            </label>
          );
        })}
      </div>
      {!(data.serials || []).some((o) => o.eligible || normalized.has(o.serial_no.toLowerCase())) && !loadingSerials && !loadError &&
        <p className="text-xs text-slate-500">No available serials in this source. Enter new serial(s) below.</p>}
      {(data.tracked && data.manualAllowed) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input className={`${FORM_CONTROL_CLASS} min-w-[180px] flex-1`} value={manualText}
            onChange={e => setManualText(e.target.value)} disabled={disabled || !canAdd}
            placeholder="New serial(s), comma separated" />
          <button type="button" disabled={disabled || !canAdd || !manualText.trim()}
            onClick={addManual}
            className="rounded bg-emerald-700 px-3 py-1.5 text-xs text-white disabled:opacity-50">Add serial</button>
        </div>
      )}
      {selected.filter(s => !data.serials.some(o => o.serial_no.toLowerCase() === s.toLowerCase())).map(s => (
        <div key={s} className="mt-1 flex items-center gap-2 text-xs">
          <span className="font-mono">{s}</span>
          <span className="text-slate-500">Manual / saved</span>
          {!disabled && <button type="button" className="text-rose-700 underline"
            onClick={() => onChange(selected.filter(v => v !== s))}>Remove</button>}
        </div>
      ))}
      {validLimit && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
        Required: select or enter all {limit} serial number(s), one per unit.
      </p>}
      {selected.length > 0 && selected.length !== limit && validLimit &&
        <p className="mt-1 text-xs text-amber-700">Complete all {limit} serials before saving.</p>}
      {saved && <p className="text-xs text-slate-500">Existing transfer selections</p>}
    </div>
  );
}

export default function StockTransferForm() {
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
  const [companies, setCompanies] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [permittedSectors, setPermittedSectors] = useState([]);
  const productSearch = useProductSelectorSearch();
  const products = productSearch.records;
  const [loadBy, setLoadBy] = useState("");
  const [labourBill, setLabourBill] = useState("");
  const [labourGroupId, setLabourGroupId] = useState("");
  const [transportType, setTransportType] = useState("");
  const [accountHeadId, setAccountHeadId] = useState("");
  const [requestId, setRequestId] = useState("");
  const [labourInfo, setLabourInfo] = useState([]);
  const [sourceStock, setSourceStock] = useState([]);
  const [sourceReserved, setSourceReserved] = useState([]);
  const [destinationStock, setDestinationStock] = useState([]);
  const [stockConditionFilter, setStockConditionFilter] = useState("all");
  const [existingItems, setExistingItems] = useState([]);
  const [productRequests, setProductRequests] = useState([]);
  const [savedLabourGroupName, setSavedLabourGroupName] = useState("");
  const [savedAccountHeadName, setSavedAccountHeadName] = useState("");
  const [accountHeadOptions, setAccountHeadOptions] = useState([]);
  const lastAppliedRequestIdRef = useRef(null);
  const [transferSource, setTransferSource] = useState("request"); // Options: "request" or "quarantine"
  // const [quarantineOptions, setQuarantineOptions] = useState([]);
  const [loadingQuarantines, setLoadingQuarantines] = useState(false);
  const [quarantines, setQuarantines] = useState([]);
  const [selectedQuarantineRecord, setSelectedQuarantineRecord] =
    useState(null);
  const [quarantineLoading, setQuarantineLoading] = useState(false);
  const lastAppliedQuarantineIdRef = useRef(null);
  // Sector-wise "still needs a transfer" summary: under_review entries (not
  // yet decided) plus decided entries that still need stock physically moved
  // (i.e. decision isn't return_to_stock / return_to_sector).
  const [loadingDecidedQuarantines, setLoadingDecidedQuarantines] =
    useState(false);
  const [decidedQuarantines, setDecidedQuarantines] = useState([]);
  const [expandedCategories, setExpandedCategories] = useState({});
  const [expandedBatches, setExpandedBatches] = useState({});
  const [categoryFilters, setCategoryFilters] = useState({});

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.stockTransfer.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.stockTransfer.update],
    user?.permissions || [],
  );
  const canSubmit = isEditMode ? canUpdate : canCreate;
  // Users with the direct-transfer permission may send a direct transfer to
  // ANY sector; everyone else is limited to their own permitted sectors.
  const canDirectTransfer = authorizationService.canRender(
    [permissions.stockTransfer.directTransfer],
    user?.permissions || [],
  );

// Recheck entries are only transferable while nothing else has consumed them.
// An entry stays listed while at least one of its items has not been
// transferred yet; already-transferred items come back flagged `transferred`
// and are shown as "Transferred" instead of hiding the whole entry.
const RECHECK_TRANSFER_FILTERS = {
  withItems: true,
  excludeFullyTransferred: true,
  excludingTransferId: id ? Number(id) : undefined, // edit mode keeps its own lines
  excludeRepaired: true,
  excludeScrapSaled: true,
  excludeWasted: true,
};

  const { promptMissingConfigs, modal: stockAlertConfigModal } =
    useStockAlertConfigGate();
  const [form, setForm] = useState({
    // companyId: "",
    // destinationCompanyId: "",
    fromSectorId: "",
    toSectorId: "",
    requestId: "",
    quarantineId: "",
    loadBy: "",
    labourBill: "",
    labourGroupId: "",
    transportType: "",
    vehicleNo: "",
    driverName: "",
    accountHeadId: "",
    // requestId: "",

    transferDate: today(),
    transferType: "sector_to_sector",
    remarks: "",
  });
  const [items, setItems] = useState([createStockTransferItem()]);

  async function loadReferenceData({ forEdit = false } = {}) {
    const productRequestParams = {
      status: "transfer,partially_fulfilled,partial_purchase,partial_transfer",
      // "partial_purchase,partial_transfer",
      limit: 10000,
    };

    if (!forEdit) {
      productRequestParams.excludeTransferred = true;
    }

    const [
      companyList,
      permittedList,
      allList,
      productRequestList,
      labourList,
    ] = await Promise.all([
      companyService.getSelector(),
      sectorService.getSectorFilterList(),
      sectorService.getSelector(),
      productRequestService.getSelector(productRequestParams),
      salesService.getLabourInfoList(),
    ]);

    return {
      companies: companyService.normalizeList(companyList),
      sectors: sectorService.normalizeList(allList),
      permittedSectors: filterSectorOptionsByAccess(
        sectorService.normalizeList(permittedList),
        user,
      ),
      products: [],
      productRequests: productRequestService.normalizeList(productRequestList),
      labourInfo: labourList,
    };
  }

  //  const quarantineOptions = useMemo(() => {
  //   if (!form.fromSectorId) {
  //     return [];
  //   }

  //   return quarantines
  //     .filter((q) => {
  //       const quarantineSectorId = q.sectorId ?? q.sector?.id ?? "";
  //       return (
  //         String(quarantineSectorId) === String(form.fromSectorId) &&
  //         (q.items || []).some((item) => item.decision === "repair" || item.decision === "scrap" || item.decision === "wastage")
  //       );
  //     })
  //     .map((q) => {
  //       const repairItem = (q.items || []).find(
  //         (item) => item.decision === "repair " || item.decision === "scrap" || item.decision === "wastage"
  //       );

  //       return {
  //         value: String(q.id),
  //         label: [
  //           q.entryNo,
  //           q.source, // category/source
  //           repairItem?.product?.productName,
  //           repairItem?.decision,

  //         ]
  //           .filter(Boolean)
  //           .join(" - "),
  //       };
  //     });
  // }, [quarantines, form.fromSectorId]);

  // Decisions that route stock back where it came from instead of requiring
  // an outbound transfer to be created. Declared before use below.
  const NON_TRANSFERABLE_DECISIONS = ["return_to_stock", "return_to_sector"];

  // Recheck items don't carry their own "status" field — only the parent
  // quarantine entry does. An item is eligible to be pulled into a transfer
  // if it's still awaiting a decision ("pending", from an under_review
  // entry) OR it has already been decided but that decision still requires
  // stock to be physically moved (i.e. isn't return_to_stock/sector).
  // The backend flags each recheck item with `isTransferAble` ("Yes"/"No").
  // Items not flagged "Yes" are still shown on the form, but disabled and
  // marked red, and are never counted or submitted.
  const isTransferAbleItem = (item) =>
    String(item?.isTransferAble ?? "").trim().toLowerCase() === "yes";

  const isUnderReviewItem = (item) => {
    const decision = (item?.decision || "pending").trim().toLowerCase();
    if (decision === "pending") return true;
    return !NON_TRANSFERABLE_DECISIONS.includes(decision);
  };

  // Combined pool of entries a transfer can be created from: not-yet-decided
  // (under_review) entries plus decided entries whose items still need to
  // move somewhere.
const selectableQuarantines = useMemo(() => {
  const byId = new Map();

  [...quarantines, ...decidedQuarantines].forEach((q) => {
    byId.set(String(q.id), q);
  });

  return Array.from(byId.values());
}, [quarantines, decidedQuarantines]);

  const quarantineOptions = useMemo(() => {
    if (!form.fromSectorId) return [];

    return selectableQuarantines.flatMap((q) => {
      // Recheck transfers run in REVERSE. The stock is held at the Recheck
      // sector (`quarantineSectorId`), so that is the "From" sector. The
      // Origin sector (`sectorId`) — the sector that sent the item for
      // recheck — is the "To" sector the item goes back to.
      const recheckSectorId =
        q.quarantineSectorId ?? q.quarantine_sector?.id ?? null;

      if (String(recheckSectorId) !== String(form.fromSectorId)) {
        return [];
      }

      const originSectorId = q.sectorId ?? q.sector?.id ?? null;
      const originSectorName =
        q.sector?.name ||
        q.sectorName ||
        q.sector?.salesPointName ||
        q.sector?.code ||
        (originSectorId ? `Sector ${originSectorId}` : "");

      const statusLabel =
        q.status === "under_review"
          ? "Under review"
          : q.status === "decided"
            ? "Decided"
            : "";

      // Only items that can still go out: Transferable = Yes and not yet
      // transferred. Entries with none left are not listed at all.
      const returnableItems = (q.items || []).filter(
        (item) =>
          isUnderReviewItem(item) &&
          isTransferAbleItem(item) &&
          !item.transferred,
      );

      // Entry has nothing returnable yet — don't list it.
      if (returnableItems.length === 0) return [];

      const productNames = Array.from(
        new Set(
          returnableItems
            .map((item) => item.product?.productName)
            .filter(Boolean),
        ),
      );
      const productSummary =
        productNames.length > 2
          ? `${productNames.slice(0, 2).join(", ")} +${productNames.length - 2} more`
          : productNames.join(", ");

      const totalQty = returnableItems.reduce(
        (sum, item) =>
          sum + Number(item.decisionQty || item.quantity || 0),
        0,
      );

      return [
        {
          value: String(q.id), // one option per quarantine entry
          quarantineId: q.id,
          originSectorId,
          originSectorName,
          label: [
            q.entryNo,
            statusLabel,
            q.source,
            productSummary,
            `${returnableItems.length} item${returnableItems.length === 1 ? "" : "s"}`,
            totalQty && `Qty: ${totalQty}`,
            originSectorName && `Origin: ${originSectorName}`,
          ]
            .filter(Boolean)
            .join(" - "),
        },
      ];
    });
  }, [selectableQuarantines, form.fromSectorId]);

  const quarantinePendingTransferSummary = useMemo(() => {
    // Only show rows for sectors this user actually has access to — same
    // scoping already applied to the "From sector" dropdown — so a person
    // without access to, say, Central Office never sees its pending count.
    const accessibleSectorIds = new Set(
      permittedSectors.map((sector) => String(sector.id)),
    );

    // Group every entry by the sector its stock physically sits in — the
    // Origin sector (`sectorId`), which is also the sector a transfer must
    // be sourced from. The Recheck sector is a reference-only destination.
    const sectorNameById = new Map(
      sectors.map((sector) => [
        String(sector.id),
        sector.name || sector.salesPointName || sector.code || "",
      ]),
    );

    const bySector = new Map();

    // Group by the Recheck sector (`quarantineSectorId`) — that is where the
    // stock is held and therefore the sector a transfer is sourced from.
    const getRecheckSectorId = (entry) =>
      entry.quarantineSectorId ?? entry.quarantine_sector?.id ?? "unknown";

    const getBucket = (entry) => {
      const sectorId = getRecheckSectorId(entry);
      const sectorName =
        entry.quarantine_sector?.name ||
        entry.quarantineSectorName ||
        sectorNameById.get(String(sectorId)) ||
        (sectorId !== "unknown" ? `Sector ${sectorId}` : "Unassigned");

      if (!bySector.has(sectorId)) {
        bySector.set(sectorId, {
          sectorId,
          sectorName,
          underReview: 0,
          decided: 0,
        });
      }
      return bySector.get(sectorId);
    };

    // Under review entries: nothing decided yet, all still pending a
    // transfer once reviewed/decided.
    quarantines.forEach((entry) => {
      const sectorId = getRecheckSectorId(entry);
      if (!accessibleSectorIds.has(String(sectorId))) return;

      // Nothing left that is transferable and untransferred -> not pending.
      if (
        !(entry.items || []).some(
          (item) => isTransferAbleItem(item) && !item.transferred,
        )
      )
        return;

      getBucket(entry).underReview += 1;
    });

    // Decided entries: only count them if at least one item still needs to
    // be physically moved (i.e. its decision isn't a return-to-stock/sector
    // outcome, which doesn't require an outbound transfer here).
    decidedQuarantines.forEach((entry) => {
      const sectorId = getRecheckSectorId(entry);
      if (!accessibleSectorIds.has(String(sectorId))) return;

      const hasTransferableItem = (entry.items || []).some((item) => {
        const decision = String(item.decision || "").toLowerCase();
        return (
          decision &&
          decision !== "pending" &&
          isTransferAbleItem(item) &&
          !item.transferred &&
          !NON_TRANSFERABLE_DECISIONS.includes(decision)
        );
      });

      if (!hasTransferableItem) return;

      getBucket(entry).decided += 1;
    });

    let rows = Array.from(bySector.values())
      .map((row) => ({ ...row, total: row.underReview + row.decided }))
      .filter((row) => row.total > 0)
      .sort((a, b) => a.sectorName.localeCompare(b.sectorName));

    // Once a "From sector" is picked, the panel should reflect only that
    // sector's pending count rather than every sector's — the person is
    // about to build a transfer sourced from this specific sector.
    if (form.fromSectorId) {
      rows = rows.filter(
        (row) => String(row.sectorId) === String(form.fromSectorId),
      );
    }

    return rows;
  }, [
    quarantines,
    decidedQuarantines,
    permittedSectors,
    sectors,
    form.fromSectorId,
  ]);

  const quarantineDisplayItems = useMemo(() => {
    if (!selectedQuarantineRecord) return [];

    const rawItems =
      selectedQuarantineRecord.items ||
      selectedQuarantineRecord.returnItems ||
      [];

    return rawItems.filter(
      (item) =>
        isUnderReviewItem(item) &&
        Number(item.decisionQty || item.quantity || 0) > 0,
    );
  }, [selectedQuarantineRecord]);

  // All items surfaced here already passed isUnderReviewItem (decision:
  // "pending"), so showing the decision itself is redundant — show the
  // item condition (e.g. "defective") instead, which is more informative.
  const quarantineDisplayStatuses = useMemo(() => {
    const conditions = new Set(
      quarantineDisplayItems.map((item) =>
        (item.condition || "").trim().toLowerCase(),
      ),
    );

    return Array.from(conditions)
      .filter(Boolean)
      .map((condition) =>
        condition
          .split("_")
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(" "),
      );
  }, [quarantineDisplayItems]);

  const quarantineQtyByItemId = useMemo(() => {
    const map = {};
    quarantineDisplayItems.forEach((item) => {
      if (item.id != null) {
        map[String(item.id)] = Number(item.decisionQty || item.quantity || 0);
      }
    });
    return map;
  }, [quarantineDisplayItems]);

  // Live Recheck item state (Transferable flag + transferred marker) by id.
  const quarantineItemById = useMemo(() => {
    const map = new Map();
    (selectedQuarantineRecord?.items || []).forEach((item) => {
      if (item.id != null) map.set(String(item.id), item);
    });
    return map;
  }, [selectedQuarantineRecord]);

  const [updatingTransferableId, setUpdatingTransferableId] = useState(null);

  // Saves Transferable straight to the Recheck item (same field the Recheck
  // status-update / decide screen shows), then unlocks / locks the line.
  async function handleTransferableChange(lineItem, nextValue) {
    const quarantineItemId = lineItem.quarantineItemId;
    if (!form.quarantineId || !quarantineItemId) return;

    setUpdatingTransferableId(quarantineItemId);
    try {
      await quarantineService.setItemTransferable(
        form.quarantineId,
        quarantineItemId,
        nextValue,
      );

      setSelectedQuarantineRecord((current) =>
        current
          ? {
              ...current,
              items: (current.items || []).map((row) =>
                String(row.id) === String(quarantineItemId)
                  ? { ...row, isTransferAble: nextValue }
                  : row,
              ),
            }
          : current,
      );
      setItems((current) =>
        current.map((row) =>
          row.clientKey === lineItem.clientKey
            ? { ...row, notTransferable: nextValue !== "Yes" }
            : row,
        ),
      );
      toast.success(`Transferable set to ${nextValue}.`);
    } catch (updateError) {
      toast.error(
        quarantineService.getErrorMessage(
          updateError,
          "Failed to update Transferable.",
        ),
      );
    } finally {
      setUpdatingTransferableId(null);
    }
  }

  const productRequestOptions = useMemo(() => {
    if (!form.fromSectorId) {
      return [];
    }

    return (productRequests || [])
      .filter((request) => {
        const requestFromSectorId = request.toSectorId
          ? String(request.toSectorId)
          : request.toSector?.id
            ? String(request.toSector.id)
            : "";
        return requestFromSectorId === String(form.fromSectorId);
      })
      .map((request) => ({
        value: String(request.id),
        label: buildProductRequestOptionLabel(request),
      }));
  }, [productRequests, form.fromSectorId]);

  const labourGroupOptionsResolved = useMemo(() => {
    let options = [...labourGroupOptions];

    if (form.labourGroupId) {
      options = mergeSelectOption(
        options,
        {
          id: form.labourGroupId,
          name: savedLabourGroupName || `Labour Group #${form.labourGroupId}`,
        },
        {
          labelFn: (entry) => entry.name,
        },
      );
    }

    return options;
  }, [form.labourGroupId, savedLabourGroupName]);

  // Load By and Labour Bill only apply when the labour group is
  // "Outside Labour" (id 1); labourGroupId is an unsignedBigInteger on the
  // backend so this comparison is done numerically.
  const isOutsideLabourSelected = isOutsideLabourGroup(form.labourGroupId);

  const sourceCompanyId = useMemo(() => {
    if (!form.fromSectorId) {
      return "";
    }
    const fromSector = sectors.find(
      (sector) => String(sector.id) === String(form.fromSectorId),
    );
    return String(fromSector?.companyId || fromSector?.company?.id || "");
  }, [form.fromSectorId, sectors]);

  const accountHeadOptionsResolved = useMemo(() => {
    let options = [...accountHeadOptions];

    if (form.accountHeadId) {
      options = mergeSelectOption(
        options,
        {
          id: form.accountHeadId,
          name: savedAccountHeadName || `Account Head #${form.accountHeadId}`,
        },
        {
          labelFn: (entry) => entry.name,
        },
      );
    }

    return options;
  }, [accountHeadOptions, form.accountHeadId, savedAccountHeadName]);

  useEffect(() => {
    let active = true;

    async function loadAccountHeads() {
      if (!sourceCompanyId) {
        if (active) {
          setAccountHeadOptions([]);
        }
        return;
      }

      try {
        const ledgers = await accountLedgerNameService.getSelector({
          companyId: sourceCompanyId,
        });
        if (!active) {
          return;
        }
        const options = (Array.isArray(ledgers) ? ledgers : [])
          .filter((ledger) => ledger?.id != null)
          .map((ledger) => ({
            value: String(ledger.id),
            label: ledger.name || ledger.code || `Ledger #${ledger.id}`,
          }));
        setAccountHeadOptions(options);

        setForm((prev) => {
          if (!prev.accountHeadId) {
            return prev;
          }
          const stillValid = options.some(
            (option) => String(option.value) === String(prev.accountHeadId),
          );
          if (stillValid) {
            return prev;
          }
          return { ...prev, accountHeadId: "" };
        });
      } catch {
        if (active) {
          setAccountHeadOptions([]);
        }
      }
    }

    loadAccountHeads();

    return () => {
      active = false;
    };
  }, [sourceCompanyId]);

  async function loadSourceSnapshot(sectorId) {
    if (!sectorId) {
      setSourceStock([]);
      setSourceReserved([]);
      return;
    }

    setStockLoading(true);

    try {
      const snapshot = await stockService.getCurrentSnapshot({
        sectorId,
        stockPool: "available",
        stockCondition:
          stockConditionFilter !== "all" ? stockConditionFilter : undefined,
      });
      const reserved = await stockTransferService
        .getReservedStock({ fromSectorId: sectorId, excludeTransferId: id })
        .catch(() => []);
      setSourceReserved(reserved);
      setSourceStock(
        Array.isArray(snapshot) ? applyReservations(snapshot, reserved) : [],
      );
    } catch {
      setSourceStock([]);
    } finally {
      setStockLoading(false);
    }
  }

  async function loadDestinationSnapshot(sectorId) {
    if (!sectorId) {
      setDestinationStock([]);
      return;
    }

    try {
      const snapshot = await stockService.getCurrentSnapshot({
        sectorId,
        stockPool: "available",
        forDestination: 1,
      });
      setDestinationStock(Array.isArray(snapshot) ? snapshot : []);
    } catch {
      setDestinationStock([]);
    }
  }

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadForm = useCallback(async () => {
    if (!canSubmit) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [references, existingRecord] = await Promise.all([
        loadReferenceData({ forEdit: isEditMode }),
        isEditMode ? stockTransferService.getOne(id) : Promise.resolve(null),
      ]);

      if (!isMountedRef.current) {
        return;
      }

      let mergedProductRequests = references.productRequests;

      let previousSerialSelections = {};
      if (existingRecord) {
        try {
          const serialResponse = await stockTransferService.axios.get(
            `${stockTransferService.baseURL}/api/v2/stock-transfers/${id}/serial-selections`,
          );
          previousSerialSelections = serialResponse?.data?.data || {};
        } catch (e) {
          console.warn("Could not restore transfer serial selections", e);
        }
      }

      if (existingRecord) {
        setSavedLabourGroupName(existingRecord.labourGroupName || "");
        setSavedAccountHeadName(existingRecord.accountHeadName || "");
        const destinationCompanyId = existingRecord.toSectorId
          ? references.sectors.find(
              (sector) =>
                String(sector.id) === String(existingRecord.toSectorId),
            )?.companyId
          : existingRecord.companyId;

        setForm({
          companyId: existingRecord.companyId
            ? String(existingRecord.companyId)
            : "",

          destinationCompanyId: destinationCompanyId
            ? String(destinationCompanyId)
            : existingRecord.companyId
              ? String(existingRecord.companyId)
              : "",

          fromSectorId: existingRecord.fromSectorId
            ? String(existingRecord.fromSectorId)
            : "",

          toSectorId: existingRecord.toSectorId
            ? String(existingRecord.toSectorId)
            : "",

          loadBy: existingRecord.loadBy ? String(existingRecord.loadBy) : "",

          labourBill: existingRecord.labourBill || "",

          labourGroupId: existingRecord.labourGroupId
            ? String(existingRecord.labourGroupId)
            : "",

          transportType: existingRecord.transportType || "",
          vehicleNo: existingRecord.vehicleNo || "",
          driverName: existingRecord.driverName || "",

          accountHeadId: existingRecord.accountHeadId
            ? String(existingRecord.accountHeadId)
            : "",

          requestId: existingRecord.requestId
            ? String(existingRecord.requestId)
            : "",

          quarantineId: existingRecord.quarantineId
            ? String(existingRecord.quarantineId)
            : "",

          transferDate: existingRecord.transferDate || today(),

          transferType: existingRecord.transferType || "sector_to_sector",

          remarks: existingRecord.remarks || "",
        });
        setItems(
          existingRecord.items?.length
            ? existingRecord.items.map((item) =>
                createStockTransferItem({
                  id: item.id,
                  serialNumbers: previousSerialSelections[String(item.id)] || [],
                  productId: item.productId ? String(item.productId) : "",
                  requestItemId: item.requestItemId || null,
                  quarantineItemId: item.quarantineItemId || null,
                  requestedQty:
                    item.requestedQty != null ? String(item.requestedQty) : "",
                  ...normalizeUomFromApi(item),
                  stockId: item.stockId ? String(item.stockId) : "",
                  batchNo: item.batchNo || "",
                  lotNo: item.lotNo || "",
                  expiryDate: item.expiryDate || "",
                  transferFor: item.transferFor || "",
                }),
              )
            : [createStockTransferItem()],
        );
        setExistingItems(existingRecord.items || []);
        await productSearch.hydrateIds(
          (existingRecord.items || [])
            .map((item) => item.productId)
            .filter(Boolean),
        );

        if (existingRecord.requestId) {
          lastAppliedRequestIdRef.current = String(existingRecord.requestId);
          setTransferSource("request");

          try {
            const linkedRequest = await productRequestService.getOne(
              existingRecord.requestId,
            );
            if (linkedRequest) {
              mergedProductRequests = mergeById(mergedProductRequests, [
                linkedRequest,
              ]);
            }
          } catch (requestError) {
            console.error(
              "Failed to load linked product request:",
              requestError,
            );
            mergedProductRequests = mergeById(mergedProductRequests, [
              {
                id: existingRecord.requestId,
                requestNo:
                  existingRecord.requestNo || `PR-${existingRecord.requestId}`,
              },
            ]);
          }
        }

        if (existingRecord.quarantineId) {
          lastAppliedQuarantineIdRef.current = String(
            existingRecord.quarantineId,
          );
          setTransferSource("quarantine");

          try {
            const linkedQuarantine = await quarantineService.getOne(
              existingRecord.quarantineId,
              { excludingTransferId: id },
            );
            if (isMountedRef.current) {
              setSelectedQuarantineRecord(linkedQuarantine);
              setQuarantines((prev) => mergeById(prev, [linkedQuarantine]));
            }
          } catch (quarantineLoadError) {
            console.error(
              "Failed to load linked quarantine entry:",
              quarantineLoadError,
            );
          }
        }
      } else {
        // No existing record (create mode, or a Reset in create mode):
        // put everything back to its blank starting point.
        setForm({
          fromSectorId: "",
          toSectorId: "",
          requestId: "",
          quarantineId: "",
          loadBy: "",
          labourBill: "",
          labourGroupId: "",
          transportType: "",
          vehicleNo: "",
          driverName: "",
          accountHeadId: "",
          transferDate: today(),
          transferType: "sector_to_sector",
          remarks: "",
        });
        setItems([createStockTransferItem()]);
        setExistingItems([]);
        setSavedLabourGroupName("");
        setSavedAccountHeadName("");
        setTransferSource("request");
        setSelectedQuarantineRecord(null);
        lastAppliedRequestIdRef.current = null;
        lastAppliedQuarantineIdRef.current = null;
      }

      setCompanies(references.companies);
      setSectors(references.sectors);
      setPermittedSectors(references.permittedSectors || []);
      setProductRequests(mergedProductRequests);
      setLabourInfo(references.labourInfo || []);
    } catch (loadError) {
      if (isMountedRef.current) {
        setError(
          stockTransferService.getErrorMessage(
            loadError,
            "Failed to load the stock transfer form.",
          ),
        );
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [canSubmit, id, isEditMode]);

  useEffect(() => {
    loadForm().catch(() => undefined);
  }, [loadForm]);

  useEffect(() => {
    if (!form.fromSectorId || !form.toSectorId) {
      return;
    }

    const fromSector = sectors.find(
      (s) => String(s.id) === String(form.fromSectorId),
    );

    const toSector = sectors.find(
      (s) => String(s.id) === String(form.toSectorId),
    );

    if (!fromSector || !toSector) {
      return;
    }

    const nextTransferType =
      String(fromSector.companyId) === String(toSector.companyId)
        ? "sector_to_sector"
        : "branch_transfer";

    setForm((current) => ({
      ...current,
      transferType: nextTransferType,
    }));
  }, [form.fromSectorId, form.toSectorId, sectors]);

  useEffect(() => {
    let active = true;

    const fetchQuarantines = async () => {
      setLoadingQuarantines(true);

      try {
        // Only "under_review" entries have items ready to move.
        const response = await quarantineService.getAll({
        ...RECHECK_TRANSFER_FILTERS,
        status: "under_review",
        limit: 200,
      });

        if (!active) return;

        setQuarantines(response?.items || response?.data || []);
      } catch (err) {
        console.error("Recheck API fail:", err);
        if (active) setQuarantines([]);
      } finally {
        if (active) setLoadingQuarantines(false);
      }
    };

    fetchQuarantines();

    return () => {
      active = false;
    };
  }, []);

  // Separate fetch for "decided" entries, used only to build the pending
  // transfer summary panel (decided items still need physical movement
  // unless their decision routes them back via return_to_stock/sector).
  useEffect(() => {
    let active = true;

    const fetchDecidedQuarantines = async () => {
      setLoadingDecidedQuarantines(true);

      try {
        const response = await quarantineService.getAll({
        ...RECHECK_TRANSFER_FILTERS,
        status: "decided",
        limit: 500,
      });

        if (!active) return;

        setDecidedQuarantines(response?.items || response?.data || []);
      } catch (err) {
      console.error("Failed to fetch decided quarantines:", err);

      if (active) setDecidedQuarantines([]);
    } finally {
      if (active) setLoadingDecidedQuarantines(false);
    }
  };

  fetchDecidedQuarantines();

  return () => {
    active = false;
  };
}, []);

  useEffect(() => {
    loadSourceSnapshot(form.fromSectorId).catch(() => undefined);
  }, [form.fromSectorId, stockConditionFilter]);

  useEffect(() => {
    loadDestinationSnapshot(form.toSectorId).catch(() => undefined);
  }, [form.toSectorId]);

  const handleReset = () => {
    const confirmMessage = isEditMode
      ? "Discard your unsaved changes and reload this transfer as it was last saved?"
      : "Clear everything you've entered on this transfer?";

    if (!window.confirm(confirmMessage)) {
      return;
    }

    setStockConditionFilter("all");
    setExpandedCategories({});
    setExpandedBatches({});
    setCategoryFilters({});

    loadForm().catch(() => undefined);
  };

  const handleSourceTabChange = (targetMode) => {
    setTransferSource(targetMode);
    setItems([createStockTransferItem()]);
    setSelectedQuarantineRecord(null);
    lastAppliedQuarantineIdRef.current = null;
    lastAppliedRequestIdRef.current = null;
    setForm((prev) => ({
      ...prev,
      requestId: null,
      quarantineId: null,
      fromSectorId: "",
      toSectorId: "",
    }));
  };

  // ==========================================
  // 1. PRODUCT REQUEST AUTO-FILL EFFECT
  // ==========================================
  useEffect(() => {
    // REMOVED: "if (isEditMode) return;" to allow execution on update mode

    if (!form.requestId) {
      return;
    }

    const selectedRequest = productRequests.find(
      (request) => String(request.id) === String(form.requestId),
    );
    if (!selectedRequest) {
      return;
    }

    setForm((current) => ({
      ...current,
      toSectorId: selectedRequest.sectorId
        ? String(selectedRequest.sectorId)
        : selectedRequest.sector?.id
          ? String(selectedRequest.sector.id)
          : current.toSectorId,
    }));

    if (lastAppliedRequestIdRef.current !== String(form.requestId)) {
      if (Array.isArray(selectedRequest.items)) {
        const mappedItems = selectedRequest.items
          .filter((item) => {
            const itemStatusIsTransferReady = [
              "transfer",
              "partial_transfer",
              "partial_purchase",
            ].includes(item.status);

            //  transfer item status is pending so it logic is given that way
            const requestIsTransferButItemPending =
              selectedRequest.status === "transfer" &&
              item.status === "pending" &&
              item.fulfillmentSource === "stock";

            return itemStatusIsTransferReady || requestIsTransferButItemPending;
          })
          .map((item) =>
            createStockTransferItem({
              productId: item.product?.id
                ? String(item.product.id)
                : item.productId
                  ? String(item.productId)
                  : "",
              requestItemId: item.id || null,
              requestedQty: String(
                Number(
                  item.remainingQty ||
                    item.approvedQty ||
                    item.requestedQty ||
                    0,
                ),
              ),
              condition: item.stockCondition || item.condition || "",
              ...normalizeUomFromApi(item),
            }),
          );

        setItems(
          mappedItems.length ? mappedItems : [createStockTransferItem()],
        );
        lastAppliedRequestIdRef.current = String(form.requestId);
      }
    }
  }, [form.requestId, productRequests]);

  // ==========================================
  // 2. QUARANTINE ENTRY HYDRATION EFFECT
  // ==========================================
  // useEffect(() => {
  //   if (transferSource !== "quarantine") {
  //     return;
  //   }

  //   if (!form.quarantineId) {
  //     setSelectedQuarantineRecord(null);
  //     lastAppliedQuarantineIdRef.current = null;
  //     return;
  //   }

  //   let active = true;

  //   async function hydrateQuarantineContext() {
  //     setQuarantineLoading(true);

  //     try {
  //       const record = await quarantineService.getOne(form.quarantineId);

  //       if (!active) return;

  //       setSelectedQuarantineRecord(record);

  //       const ownerSectorId = record.sectorId ?? record.sector?.id ?? null;
  //       const quarantineLocationSectorId =
  //         record.quarantineSectorId ?? record.quarantine_sector?.id ?? null;

  //       if (
  //         ownerSectorId &&
  //         quarantineLocationSectorId &&
  //         String(quarantineLocationSectorId) !== String(ownerSectorId)
  //       ) {
  //         setFormValue("toSectorId", String(ownerSectorId));
  //       }

  //       if (lastAppliedQuarantineIdRef.current !== String(form.quarantineId)) {
  //         const returnItems = (record.items || record.returnItems || []).filter(
  //           (item) =>
  //             VALID_DECISIONS.includes(
  //               (item.decision || "").trim().toLowerCase(),
  //             ) && Number(item.decisionQty || item.quantity || 0) > 0,
  //         );

  //         const mappedItems = returnItems.map((item) =>
  //           createStockTransferItem({
  //             productId: item.productId ? String(item.productId) : "",
  //             quarantineItemId: item.id || null,
  //             requestedQty: String(
  //               Number(item.decisionQty || item.quantity || 0),
  //             ),
  //             ...normalizeUomFromApi(item),
  //             stockId: item.stockId ? String(item.stockId) : "",
  //             batchNo: item.batchNo || "",
  //             lotNo: item.lotNo || "",
  //             expiryDate: item.expiryDate || "",
  //             condition: item.stockCondition || item.condition || "",
  //           }),
  //         );

  //         setItems(
  //           mappedItems.length ? mappedItems : [createStockTransferItem()],
  //         );
  //         lastAppliedQuarantineIdRef.current = String(form.quarantineId);
  //       }
  //     } catch (quarantineError) {
  //       console.error("Failed to load quarantine entry:", quarantineError);
  //       if (active) {
  //         setSelectedQuarantineRecord(null);
  //       }
  //     } finally {
  //       if (active) {
  //         setQuarantineLoading(false);
  //       }
  //     }
  //   }

  //   hydrateQuarantineContext();

  //   return () => {
  //     active = false;
  //   };
  // }, [form.quarantineId, transferSource]);

  useEffect(() => {
    if (transferSource !== "quarantine") {
      return;
    }

    if (!form.quarantineId) {
      setSelectedQuarantineRecord(null);
      lastAppliedQuarantineIdRef.current = null;
      return;
    }

    let active = true;

    async function hydrateQuarantineContext() {
      setQuarantineLoading(true);

      try {
        const record = await quarantineService.getOne(
          form.quarantineId,
          id ? { excludingTransferId: id } : {},
        );

        if (!active) return;

        setSelectedQuarantineRecord(record);

        // The source sector is chosen by the user first (matched against the
        // entry's Origin sector — wherever the stock is physically
        // quarantined). The destination is the Recheck sector — where the
        // item will be rechecked — so it only needs deriving when the entry
        // names one that differs from the origin; otherwise there's nothing
        // to infer and the field should be left empty for manual entry.
        const originSectorId = record.sectorId ?? record.sector?.id ?? null;
        const recheckSectorId =
          record.quarantineSectorId ?? record.quarantine_sector?.id ?? null;
        const isCrossSectorQuarantine =
          Boolean(originSectorId) &&
          Boolean(recheckSectorId) &&
          String(recheckSectorId) !== String(originSectorId);

        // Only touch toSectorId on a genuine new selection (guarded by the
        // same ref used below for item remapping) so edit-mode load — where
        // the ref is pre-seeded to the saved quarantineId — never clobbers
        // an already-saved destination.
        if (lastAppliedQuarantineIdRef.current !== String(form.quarantineId)) {
          if (isCrossSectorQuarantine) {
            setFormValue("toSectorId", String(originSectorId));
          } else {
            // No distinct quarantine sector — nothing to infer. Clear it
            // explicitly (rather than leaving a stale value from whatever
            // entry was previously selected) so the empty "Select
            // destination sector" placeholder tells the user this one
            // needs to be filled in manually.
            setFormValue("toSectorId", "");
          }
        }

        // Only re-map row items if the user changed the actual Recheck record ID drop-down
        if (lastAppliedQuarantineIdRef.current !== String(form.quarantineId)) {
          const returnItems = (record.items || record.returnItems || []).filter(
            (item) =>
              isUnderReviewItem(item) &&
              Number(item.decisionQty || item.quantity || 0) > 0,
          );

          // Untransferred lines first, already-transferred ones (locked) last.
          const orderedItems = [
            ...returnItems.filter((item) => !item.transferred),
            ...returnItems.filter((item) => item.transferred),
          ];

          const mappedItems = orderedItems.map((item) =>
            createStockTransferItem({
              productId: item.productId ? String(item.productId) : "",
              quarantineItemId: item.id || null,
              notTransferable:
                Boolean(item.transferred) || !isTransferAbleItem(item),
              requestedQty: String(
                Number(item.decisionQty || item.quantity || 0),
              ),
              ...normalizeUomFromApi(item),
              stockId: item.stockId ? String(item.stockId) : "",
              batchNo: item.batchNo || "",
              lotNo: item.lotNo || "",
              expiryDate: item.expiryDate || "",
              condition: item.stockCondition || item.condition || "",
            }),
          );

          setItems(
            mappedItems.length ? mappedItems : [createStockTransferItem()],
          );
          lastAppliedQuarantineIdRef.current = String(form.quarantineId);
        }
      } catch (quarantineError) {
        console.error("Failed to load quarantine entry:", quarantineError);
        if (active) {
          setSelectedQuarantineRecord(null);
        }
      } finally {
        if (active) {
          setQuarantineLoading(false);
        }
      }
    }

    hydrateQuarantineContext();

    return () => {
      active = false;
    };
  }, [form.quarantineId, transferSource]);

  const loadByOptions = useMemo(() => {
    return (labourInfo || []).map((labour) => ({
      value: String(labour.id ?? labour.value),
      label: labour.labourName || labour.label || `Labour ${labour.id}`,
    }));
  }, [labourInfo]);

  // const loadByOptions = useMemo(() => {
  //   return labourInfo.map((labour) => ({
  //     value: String(labour.value),
  //     label: [
  //       labour.labourName,
  //       labour.concernPerson && `Concern: ${labour.concernPerson}`,
  //       labour.depotName && `Depot: ${labour.depotName}`,
  //     ]
  //       .filter(Boolean)
  //       .join(" - "),
  //   }));
  // }, [labourInfo]);

  const companyOptions = useMemo(
    () => companies.map((company) => buildCompanyOption(company)),
    [companies],
  );

  const permittedCatalog = useMemo(
    () => allSectorsForForms(permittedSectors),
    [permittedSectors],
  );

  const allCatalog = useMemo(() => allSectorsForForms(sectors), [sectors]);

  // "From sector" must always be scoped to the sectors the current user has
  // access to — irrespective of whether they're sourcing the transfer from a
  // Product Request or a Recheck entry, so it always uses permittedCatalog.
  const sourceCompanySectors = permittedCatalog;

  // "To sector" is always the full, unrestricted sector catalog (a transfer
  // can be sent to any sector) — irrespective of which tab (Product Request
  // vs Recheck) is active.
// Request-linked transfers may go to any sector. Direct transfers may go to
// any sector too, but only for users holding the direct-transfer permission
// (otherwise they see just their permitted sectors). Recheck transfers stay
// limited to the user's assigned (permitted) sectors.
const isRequestLinkedTransfer =
  transferSource === "request" && Boolean(form.requestId);
const isDirectTransfer =
  transferSource === "request" && !form.requestId;

const destinationCompanySectors = useMemo(() => {
  if (isRequestLinkedTransfer) return allCatalog;
  if (isDirectTransfer && canDirectTransfer) {
    // User's own sectors first, then every other sector.
    const permittedIds = new Set(permittedCatalog.map((s) => String(s.id)));
    return [
      ...permittedCatalog,
      ...allCatalog.filter((s) => !permittedIds.has(String(s.id))),
    ];
  }
  return permittedCatalog;
}, [
  isRequestLinkedTransfer,
  isDirectTransfer,
  canDirectTransfer,
  allCatalog,
  permittedCatalog,
]);

const toSectorOptions = useMemo(() => {
  const selectedId = String(form.toSectorId || "");

  const base = destinationCompanySectors.filter(
    (sector) => String(sector.id) !== String(form.fromSectorId),
  );

  // Keep an already-selected value visible (e.g. the Recheck auto-filled
  // origin sector, or an existing record loaded in edit mode) even if it
  // is outside the user's permitted list.
  const hasSelected =
    !selectedId || base.some((sector) => String(sector.id) === selectedId);
  const selectedSector = hasSelected
    ? null
    : allCatalog.find((sector) => String(sector.id) === selectedId);

  return [...base, ...(selectedSector ? [selectedSector] : [])].map(
    (sector) => buildSectorOption(sector),
  );
}, [destinationCompanySectors, allCatalog, form.fromSectorId, form.toSectorId]);

  const fromSectorOptions = useMemo(
    () =>
      sourceCompanySectors
        .filter((sector) => {
          if (String(sector.id) === String(form.fromSectorId)) {
            return true;
          }

          return String(sector.id) !== String(form.toSectorId);
        })
        .map((sector) => buildSectorOption(sector)),
    [sourceCompanySectors, form.toSectorId, form.fromSectorId],
  );

  // const toSectorOptions = useMemo(
  //   () =>
  //     destinationCompanySectors
  //       .filter((sector) => {
  //         if (String(sector.id) === String(form.toSectorId)) {
  //           return true;
  //         }

  //         return String(sector.id) !== String(form.fromSectorId);
  //       })
  //       .map((sector) => buildSectorOption(sector)),
  //   [destinationCompanySectors, form.fromSectorId, form.toSectorId],
  // );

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
        if (entry.id != null) {
          map[String(entry.id)] = entry;
        }
        return map;
      }, {}),
    [sourceStock],
  );

  // available stock

  const groupedSourceStock = useMemo(() => {
    const groups = new Map();

    sourceStock.forEach((entry, idx) => {
      const key = String(entry.productId);

      if (!groups.has(key)) {
        groups.set(key, {
          productId: entry.productId,
          productName: entry.productName,
          sku: entry.sku,
          unit: entry.unit,
          totalAvailableQty: 0,
          batches: [],
        });
      }

      const group = groups.get(key);
      group.totalAvailableQty += Number(entry.availableQty || 0);
      group.batches.push({
        ...entry,
        _rowKey: `${entry.productId}-${entry.id ?? idx}`,
      });
    });

    return Array.from(groups.values());
  }, [sourceStock]);

  const sourceReservedByProductId = useMemo(() => {
    const map = new Map();
    (sourceReserved || []).forEach((r) => map.set(String(r.productId), r));
    return map;
  }, [sourceReserved]);

  const groupedSourceStockByProductId = useMemo(() => {
    const map = new Map();
    groupedSourceStock.forEach((group) => {
      map.set(String(group.productId), group);
    });
    return map;
  }, [groupedSourceStock]);

  const groupedDestinationStock = useMemo(() => {
    const groups = new Map();

    destinationStock.forEach((entry, idx) => {
      const key = String(entry.productId);

      if (!groups.has(key)) {
        groups.set(key, {
          productId: entry.productId,
          productName: entry.productName,
          sku: entry.sku,
          unit: entry.unit,
          totalAvailableQty: 0,
          batches: [],
        });
      }

      const group = groups.get(key);
      group.totalAvailableQty += Number(entry.availableQty || 0);
      group.batches.push({
        ...entry,
        _rowKey: `${entry.productId}-${entry.id ?? idx}`,
      });
    });

    return Array.from(groups.values());
  }, [destinationStock]);

  const groupedDestinationStockByProductId = useMemo(() => {
    const map = new Map();
    groupedDestinationStock.forEach((group) => {
      map.set(String(group.productId), group);
    });
    return map;
  }, [groupedDestinationStock]);

  const groupedStockByCategory = useMemo(() => {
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

  function updateCategoryFilter(category, key, value) {
    setCategoryFilters((prev) => ({
      ...prev,
      [category]: {
        ...prev[category],
        [key]: value,
      },
    }));
  }

  function toggleCategory(category) {
    setExpandedCategories((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  }

  function toggleBatch(prodId) {
    setExpandedBatches((prev) => ({
      ...prev,
      [prodId]: !prev[prodId],
    }));
  }

  // ==========================================
  // DYNAMIC CARD VALUE MAPPING (REQUEST VS QUARANTINE)
  // ==========================================
  const companyName = useMemo(() => {
    if (transferSource === "request" && form.requestId) {
      const selectedRequest = productRequests.find(
        (request) => String(request.id) === String(form.requestId),
      );
      const reqFromCompany =
        selectedRequest?.toSector?.company || selectedRequest?.toSectorCompany;
      if (reqFromCompany) {
        return (
          reqFromCompany.nameEn ||
          reqFromCompany.name ||
          reqFromCompany.companyName
        );
      }
    }

    if (transferSource === "quarantine" && form.quarantineId) {
      const selectedQuarantine = selectableQuarantines.find(
        (q) => String(q.id) === String(form.quarantineId),
      );
      const quarFromCompany =
        selectedQuarantine?.quarantine_sector?.company ||
        selectedQuarantine?.company;
      if (quarFromCompany) {
        return (
          quarFromCompany.nameEn ||
          quarFromCompany.name ||
          quarFromCompany.companyName
        );
      }
    }

    const fallbackSector = sectors.find(
      (s) => String(s.id) === String(form.fromSectorId),
    );
    const fallbackCompany = fallbackSector?.company;
    if (fallbackCompany) {
      return (
        fallbackCompany.nameEn ||
        fallbackCompany.name ||
        fallbackCompany.companyName
      );
    }

    return "Source Pending";
  }, [
    transferSource,
    form.requestId,
    form.quarantineId,
    form.fromSectorId,
    productRequests,
    selectableQuarantines,
    sectors,
  ]);

  const destinationCompanyName = useMemo(() => {
    if (transferSource === "request" && form.requestId) {
      const selectedRequest = productRequests.find(
        (request) => String(request.id) === String(form.requestId),
      );
      const reqToCompany =
        selectedRequest?.sector?.company || selectedRequest?.sectorCompany;
      if (reqToCompany) {
        return (
          reqToCompany.nameEn || reqToCompany.name || reqToCompany.companyName
        );
      }
    }

    if (transferSource === "quarantine" && form.quarantineId) {
      const selectedQuarantine = selectableQuarantines.find(
        (q) => String(q.id) === String(form.quarantineId),
      );
      const quarToCompany =
        selectedQuarantine?.sector?.company ||
        selectedQuarantine?.destinationCompany;
      if (quarToCompany) {
        return (
          quarToCompany.nameEn ||
          quarToCompany.name ||
          quarToCompany.companyName
        );
      }
    }

    const fallbackSector = sectors.find(
      (s) => String(s.id) === String(form.toSectorId),
    );
    const fallbackCompany = fallbackSector?.company;
    if (fallbackCompany) {
      return (
        fallbackCompany.nameEn ||
        fallbackCompany.name ||
        fallbackCompany.companyName
      );
    }

    return "Destination Pending";
  }, [
    transferSource,
    form.requestId,
    form.quarantineId,
    form.toSectorId,
    productRequests,
    selectableQuarantines,
    sectors,
  ]);

  // const destinationCompanyName = useMemo(
  //   () =>
  //     companyOptions.find((entry) => entry.value === form.destinationCompanyId)
  //       ?.label || "Destination company pending",
  //   [companyOptions, form.destinationCompanyId],
  // );

  const fromSectorName = useMemo(
    () =>
      fromSectorOptions.find((entry) => entry.value === form.fromSectorId)
        ?.label ||
      sectors.find((sector) => String(sector.id) === String(form.fromSectorId))
        ?.name ||
      "Source pending",
    [form.fromSectorId, fromSectorOptions, sectors],
  );

  const toSectorName = useMemo(
    () =>
      toSectorOptions.find((entry) => entry.value === form.toSectorId)?.label ||
      sectors.find((sector) => String(sector.id) === String(form.toSectorId))
        ?.name ||
      "Destination pending",
    [form.toSectorId, toSectorOptions, sectors],
  );

  const validItemCount = useMemo(
    () =>
      items.filter(
        (item) =>
          !item.notTransferable &&
          item.productId &&
          Number(item.requestedQty) > 0,
      ).length,
    [items],
  );

  const totalRequestedQty = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          item.notTransferable ? sum : sum + Number(item.requestedQty || 0),
        0,
      ),
    [items],
  );

  function setFormValue(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateLine(index, key, value) {
    setItems((current) => {
      const next = [...current];
      next[index] = { ...next[index], [key]: value, ...(key === "productId" ? { serialNumbers: [] } : {}) };
      return next;
    });
  }

  async function updateLineUom(index, value) {
    const productId = items[index]?.productId;
    let conversionFactor = 1;

    if (productId && value) {
      try {
        const options = await productService.getUnitOptions(productId, {
          usage: "transfer",
        });
        const match = options.find((row) => String(row.id) === String(value));
        conversionFactor = Number(match?.conversionFactor ?? 1) || 1;
      } catch (error) {
        console.error("Failed to load UOM conversion factor:", error);
      }
    }

    setItems((current) => {
      const next = [...current];
      next[index] = {
        ...next[index],
        uomId: value,
        conversionFactor,
      };
      return next;
    });
  }

  // Single source of truth for "how much can this line still transfer".
  // Used by the line card warning, the Save button and the submit guard so
  // they can never disagree.
  function getLineStock(item) {
    const batchStock = item.stockId
      ? sourceStockByStockId[String(item.stockId)]
      : null;
    const productGroup = groupedSourceStockByProductId.get(
      String(item.productId),
    );
    const selectedStock =
      batchStock || sourceStockByProductId[String(item.productId)];
    const quarantineQty =
      transferSource === "quarantine" && item.quarantineItemId
        ? quarantineQtyByItemId[String(item.quarantineItemId)]
        : undefined;
    const baseAvailableQty =
      quarantineQty !== undefined
        ? quarantineQty
        : Number(
            productGroup?.totalAvailableQty ??
              batchStock?.availableQty ??
              selectedStock?.availableQty ??
              0,
          );
    const maxAvailableQty = maxOperationalQtyFromBaseStock(
      baseAvailableQty,
      item.conversionFactor ?? 1,
    );
    const requestedQty = Number(item.requestedQty || 0);
    return {
      baseAvailableQty,
      maxAvailableQty,
      requestedQty,
      // Available must be >= requested; zero stock counts as short too.
      insufficient: requestedQty > 0 && requestedQty > maxAvailableQty + 1e-9,
    };
  }

  const hasStockShortfall = items.some(
    (item) =>
      !item.notTransferable &&
      item.productId &&
      getLineStock(item).insufficient,
  );

  function appendLine(prefill = {}) {
    setItems((current) => [...current, createStockTransferItem(prefill)]);
  }

  function addProductFromSnapshot(entry) {
    setItems((current) => {
      const next = [...current];

      const emptyIndex = next.findIndex((item) => !item.productId);

      const payload = {
        productId: String(entry.productId),
        requestedQty: "",
        ...normalizeUomFromApi(entry),

        // Product-level transfer: backend allocates across batches by FIFO.
        // Do not pin the transfer line to the clicked stock row's batch.
        stockId: "",
        batchNo: "",
        lotNo: "",
        expiryDate: "",
        condition: "",
      };

      if (emptyIndex >= 0) {
        next[emptyIndex] = {
          ...next[emptyIndex],
          ...payload,
        };

        return next;
      }

      return [...next, createStockTransferItem(payload)];
    });
  }

  async function syncContextSection() {
    setContextSyncing(true);
    setError("");

    try {
      const references = await loadReferenceData({ forEdit: isEditMode });
      setCompanies(references.companies);
      setSectors(references.sectors);
      setPermittedSectors(references.permittedSectors || []);
      setProductRequests((prev) => mergeById(prev, references.productRequests));
      toast.success("Transfer context refreshed.");
    } catch (syncError) {
      const message = stockTransferService.getErrorMessage(
        syncError,
        "Failed to refresh transfer context.",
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
      const sourceSnapshot = form.fromSectorId
        ? await stockService.getCurrentSnapshot({
            sectorId: form.fromSectorId,
            stockPool: "available",
            stockCondition:
              stockConditionFilter !== "all" ? stockConditionFilter : undefined,
          })
        : [];
      const sourceReserved = form.fromSectorId
        ? await stockTransferService
            .getReservedStock({ fromSectorId: form.fromSectorId, excludeTransferId: id })
            .catch(() => [])
        : [];
      setSourceReserved(sourceReserved);
      setSourceStock(
        Array.isArray(sourceSnapshot)
          ? applyReservations(sourceSnapshot, sourceReserved)
          : [],
      );

      const destinationSnapshot = form.toSectorId
        ? await stockService.getCurrentSnapshot({
            sectorId: form.toSectorId,
            stockPool: "available",
            forDestination: 1,
          })
        : [];
      setDestinationStock(
        Array.isArray(destinationSnapshot) ? destinationSnapshot : [],
      );

      await productSearch.hydrateIds(items.map((item) => item.productId));
      toast.success("Transfer products and source stock refreshed.");
    } catch (syncError) {
      const message = stockTransferService.getErrorMessage(
        syncError,
        "Failed to refresh transfer lines.",
      );
      setError(message);
      toast.error(message);
    } finally {
      setLinesSyncing(false);
    }
  }

  // async function handleSubmit() {
  //   if (!canSubmit) {
  //     toast.error(
  //       `You do not have permission to ${isEditMode ? "update" : "create"} stock transfers.`,
  //     );
  //     return;
  //   }

  //   if (!user?.id) {
  //     toast.error(
  //       "The current user session is missing the id required for transfer actions.",
  //     );
  //     return;
  //   }

  //   const validItems = items
  //     .map((item) => ({
  //       ...item,
  //       productId: Number(item.productId),
  //       requestedQty: Number(item.requestedQty),
  //       requestItemId: item.requestItemId || null,
  //     }))
  //     .filter((item) => item.productId && item.requestedQty > 0);

  //   if (!form.fromSectorId || !form.toSectorId || !form.transferDate) {
  //     toast.error(
  //       "Company, source sector, destination sector, and transfer date are required.",
  //     );
  //     return;
  //   }

  //   if (Number(form.fromSectorId) === Number(form.toSectorId)) {
  //     toast.error("Source and destination sectors must be different.");
  //     return;
  //   }

  //   if (validItems.length === 0) {
  //     toast.error(
  //       "Add at least one transfer line with a product and quantity.",
  //     );
  //     return;
  //   }

  //   setSaving(true);
  //   setError("");

  //   try {
  //     const payload = {
  //       // companyId: Number(form.companyId),
  //       requestedBy: Number(user.id),
  //       createdBy: Number(user.id),

  //       fromSectorId: Number(form.fromSectorId),
  //       toSectorId: Number(form.toSectorId),

  //       loadBy: form.loadBy || null,

  //       labourBill: Number(form.labourBill || 0),

  //       labourGroupId: form.labourGroupId || null,

  //       transportType: form.transportType || null,

  //       accountHeadId: form.accountHeadId || null,

  //       requestId: form.requestId || null,

  //       transferDate: form.transferDate,
  //       transferType: form.transferType,
  //       remarks: form.remarks || null,
  //     };

  //     const transfer = isEditMode
  //       ? await stockTransferService.update(id, payload)
  //       : await stockTransferService.create(payload);

  //     await stockTransferService.syncItems(
  //       transfer.id,
  //       validItems,
  //       existingItems,
  //     );
  //     toast.success(`Stock transfer ${isEditMode ? "updated" : "created"}.`);
  //     prefetchNavigate(`/stock-transfers`, { source: "workflow-action" });
  //   } catch (saveError) {
  //     const message = stockTransferService.getErrorMessage(
  //       saveError,
  //       `Unable to ${isEditMode ? "update" : "create"} the stock transfer.`,
  //     );
  //     setError(message);
  //     toast.error(message);
  //   } finally {
  //     setSaving(false);
  //   }
  // }
  useEffect(() => {
    console.log("requestId =", form.requestId);

    const selectedRequest = productRequests.find(
      (request) => String(request.id) === String(form.requestId),
    );

    console.log("selectedRequest =", selectedRequest);
  }, [form.requestId, productRequests]);

  async function handleSubmit() {
    if (!canSubmit) {
      toast.error(
        `You do not have permission to ${isEditMode ? "update" : "create"} stock transfers.`,
      );
      return;
    }

    if (!user?.id) {
      toast.error(
        "The current user session is missing the id required for transfer actions.",
      );
      return;
    }

    const validItems = items
      .filter((item) => !item.notTransferable)
      .map((item) => ({
        ...item,
        productId: Number(item.productId),
        requestedQty: Number(item.requestedQty),
        requestItemId:
          transferSource === "request" ? item.requestItemId || null : null,
        quarantineItemId:
          transferSource === "quarantine"
            ? item.quarantineItemId || null
            : null,
      }))
      .filter((item) => item.productId && item.requestedQty > 0);

    if (!form.fromSectorId || !form.toSectorId || !form.transferDate) {
      toast.error(
        "Company, source sector, destination sector, and transfer date are required.",
      );
      return;
    }

    if (Number(form.fromSectorId) === Number(form.toSectorId)) {
      toast.error("Source and destination sectors must be different.");
      return;
    }

    if (validItems.length === 0) {
      toast.error(
        "Add at least one transfer line with a product and quantity.",
      );
      return;
    }

    const shortLines = items
      .filter((item) => item.productId && Number(item.requestedQty) > 0)
      .map((item) => ({ item, stock: getLineStock(item) }))
      .filter(({ stock }) => stock.insufficient);

    if (shortLines.length > 0) {
      const detail = shortLines
        .map(({ item, stock }) => {
          const name =
            item.productName ||
            products.find(
              (product) => Number(product.id) === Number(item.productId),
            )?.productName ||
            `Product #${item.productId}`;
          return `${name} (available ${formatQty(stock.maxAvailableQty)}, requested ${formatQty(stock.requestedQty)})`;
        })
        .join("; ");
      toast.error(`Not enough stock in the source sector: ${detail}`);
      return;
    }

    for (const item of validItems) {
      const product = productSearch.getProduct(String(item.productId)) || {};
      const trackFlag = product.hasSerialTracking ?? product.has_serial_tracking;
      const tracked =
        [true, 1, "1", "true"].includes(trackFlag) ||
        transferSerialTracked.get(String(item.productId)) === true;
      // Serial numbers are required for serial-tracked products: one unique serial per unit.
      const chosen = (item.serialNumbers || []).filter(v => String(v).trim());
      if (tracked &&
          (!Number.isInteger(Number(item.requestedQty)) ||
            chosen.length !== Number(item.requestedQty) ||
            new Set(chosen.map(v => String(v).trim().toLowerCase())).size !== chosen.length)) {
        toast.error(`Product ${product.productName || item.productId}: serial numbers are required: select or enter exactly one unique serial per unit.`);
        return;
      }
    }

    try {
      if (!isEditMode) {
        const findSectorName = (sectorId, fallback) => {
          const sector = (sectors || []).find(
            (s) => String(s.id) === String(sectorId),
          );
          return sector?.name || sector?.salesPointName || fallback;
        };

        const fromSectorName = findSectorName(form.fromSectorId, "সোর্স সেক্টর");
        const toSectorName = findSectorName(form.toSectorId, "গন্তব্য সেক্টর");

        let previousTransfers = [];
        try {
          previousTransfers = await stockTransferService.getPreviousTransfers({
            fromSectorId: Number(form.fromSectorId),   // NEW
            toSectorId: Number(form.toSectorId),
            productIds: validItems.map((item) => item.productId),
          });
        } catch (lookupError) {
          console.warn("Previous transfer check failed", lookupError);
        }

        if (previousTransfers.length > 0) {
          const lines = previousTransfers.map((prev) => {
            const line = validItems.find(
              (item) => Number(item.productId) === Number(prev.productId),
            );
            const name =
              line?.productName ||
              products.find((p) => Number(p.id) === Number(prev.productId))
                ?.productName ||
              `Product #${prev.productId}`;

            return (
              `• ${name} — তারিখ: ${formatTransferDate(prev.transferDate)}, পরিমাণ: ${formatQty(prev.qty)} ${prev.uom || ""}`.trim() +
              ` (ট্রান্সফার নং: ${prev.transferNo})`
            );
          });

          const confirmed = window.confirm(
            `⚠️ সতর্কতা!\n\nআপনি নিচের পণ্য(গুলো) ইতিমধ্যে "${fromSectorName}" সেক্টর থেকে "${toSectorName}" সেক্টরে ট্রান্সফার করেছেন:\n\n${lines.join("\n")}\n\nতবুও কি আপনি নতুন ট্রান্সফার তৈরি করতে চান?`,
          );

          if (!confirmed) {
            return;
          }
        }
        const destinationSector = (sectors || []).find(
          (sector) => String(sector.id) === String(form.toSectorId),
        );
        const companyId =
          destinationSector?.companyId ||
          destinationSector?.company?.id ||
          user?.companyId;

        await promptMissingConfigs({
          sectorId: form.toSectorId,
          companyId,
          sectorLabel:
            destinationSector?.name || destinationSector?.salesPointName || "",
          products: validItems.map((item) => ({
            id: item.productId,
            name:
              item.productName ||
              products.find(
                (product) => Number(product.id) === Number(item.productId),
              )?.productName ||
              `Product #${item.productId}`,
          })),
        });
      }

      setSaving(true);
      setError("");

      const payload = {
        // companyId: Number(form.companyId),
        requestedBy: Number(user.id),
        createdBy: Number(user.id),

        fromSectorId: Number(form.fromSectorId),
        toSectorId: Number(form.toSectorId),

        loadBy: isOutsideLabourSelected ? form.loadBy || null : null,
        labourBill: isOutsideLabourSelected ? Number(form.labourBill || 0) : 0,
        labourGroupId: form.labourGroupId ? Number(form.labourGroupId) : null,
        transportType: form.transportType || null,
        // Vehicle / driver only apply once a transport type is chosen.
        vehicleNo: form.transportType ? form.vehicleNo?.trim() || null : null,
        driverName: form.transportType ? form.driverName?.trim() || null : null,
        accountHeadId: form.accountHeadId || null,

        // Cross-field cleanup to match mode switch state selection targets
        requestId: transferSource === "request" ? form.requestId || null : null,
        quarantineId:
          transferSource === "quarantine" ? form.quarantineId || null : null,

        transferDate: form.transferDate,
        transferType: form.transferType,
        remarks: form.remarks || null,
      };

      const transfer = isEditMode
        ? await stockTransferService.update(id, payload)
        : await stockTransferService.create(payload);

      try {
      await stockTransferService.syncItems(
        transfer.id,
        validItems,
        existingItems,
      );
      // Persist selections against the actual stock_transfer_items IDs.
      const savedTransfer = await stockTransferService.getOne(transfer.id);
      const persistedLines = savedTransfer?.items || [];
      const allocationLines = validItems.map((line) => {
        let matched = line.id ? persistedLines.filter(row => String(row.id) === String(line.id)) : [];
        if (!matched.length) {
          matched = persistedLines.filter(row =>
            String(row.productId) === String(line.productId) &&
            String(row.requestItemId || "") === String(line.requestItemId || "") &&
            String(row.quarantineItemId || "") === String(line.quarantineItemId || ""),
          );
        }
        if (matched.length !== 1) {
          throw new Error(`Cannot uniquely link serials for product ${line.productId}; split duplicate product lines or edit them individually.`);
        }
        return { itemId: Number(matched[0].id), serialNumbers: line.serialNumbers || [] };
      });
      await stockTransferService.axios.post(
        `${stockTransferService.baseURL}/api/v2/stock-transfers/${transfer.id}/serial-selections`,
        { lines: allocationLines },
      );
      } catch (stepError) {
        // Never leave a half-saved draft (e.g. without its required serials) behind.
        if (!isEditMode && transfer?.id) {
          try { await stockTransferService.delete(transfer.id); } catch (cleanupError) {
            console.warn("Could not remove incomplete transfer", cleanupError);
            const base = stockTransferService.getErrorMessage(stepError, "Unable to create the stock transfer.");
            throw new Error(`${base} (An incomplete draft${transfer?.transferNo ? " " + transfer.transferNo : ""} could not be removed automatically - please delete it.)`);
          }
        }
        throw stepError;
      }
      toast.success(`Stock transfer ${isEditMode ? "updated" : "created"}.`);
      prefetchNavigate(`/stock-transfers`, { source: "workflow-action" });
    } catch (saveError) {
      const message = stockTransferService.getErrorMessage(
        saveError,
        `Unable to ${isEditMode ? "update" : "create"} the stock transfer.`,
      );
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  if (!canSubmit) {
    return (
      <ScmAccessScopeNotice
        title={`Stock transfer ${isEditMode ? "update" : "create"} not allowed`}
        message={`This account does not have stock-transfer ${isEditMode ? "update" : "create"} permission, so the transfer form is unavailable.`}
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
      {stockAlertConfigModal}
      <ScmPageHeader
        title={isEditMode ? "Update Stock Transfer" : "Create Stock Transfer"}
        subtitle="Configure source and destination sectors, then capture each movement line with consistently labeled transfer inputs."
        backLink="/stock-transfers"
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

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Source company"
          value={companyName}
          note={
            transferSource === "quarantine"
              ? "The company holding the flagged quarantine asset."
              : "The supplying company resolving the product request."
          }
          tone={transferSource === "quarantine" ? "amber" : "slate"}
        />
        <SummaryCard
          label="Destination company"
          value={destinationCompanyName}
          note={
            fromSectorName === "Source pending" &&
            toSectorName === "Destination pending"
              ? "Pick source and destination sectors to complete the route."
              : `${fromSectorName} → ${toSectorName}`
          }
          tone="cyan"
        />
        <SummaryCard
          label="Transfer lines"
          value={validItemCount}
          note="Only lines with both product and quantity count toward the payload."
          tone="emerald"
        />
        <SummaryCard
          label="Requested qty"
          value={formatQty(totalRequestedQty)}
          note={`Transfer type: ${form.transferType === "branch_transfer" ? "Branch transfer" : "Sector to sector"}.`}
          tone="amber"
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
        <div className="space-y-5">
          <ScmDetailSection
            title="Transfer settings"
            subtitle="Every input is labeled explicitly so the layout stays readable after future UI passes."
            onSync={syncContextSection}
            syncing={contextSyncing}
            syncDisabled={contextSyncing || saving}
            syncLabel="Refresh transfer context"
          >
            <div className="col-span-full mb-6 border-b border-slate-200 dark:border-slate-700">
              <div className="flex space-x-6 pb-1">
                <button
                  type="button"
                  onClick={() => handleSourceTabChange("request")}
                  className={`relative pb-3 text-sm font-medium transition-all ${
                    transferSource === "request"
                      ? "border-b-2 border-primary-500 font-semibold text-primary-600 dark:text-primary-400"
                      : "text-slate-400 hover:text-slate-600 dark:text-slate-500"
                  } ${isEditMode ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
                >
                  Product Request
                </button>
                <button
                  type="button"
                  onClick={() => handleSourceTabChange("quarantine")}
                  className={`relative pb-3 text-sm font-medium transition-all ${
                    transferSource === "quarantine"
                      ? "border-b-2 border-primary-500 font-semibold text-primary-600 dark:text-primary-400"
                      : "text-slate-400 hover:text-slate-600 dark:text-slate-500"
                  } ${isEditMode ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
                >
                  Recheck
                </button>
              </div>
            </div>

            {transferSource === "quarantine" && (
              <div className="col-span-full mb-6 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-900/40">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                      Pending Recheck Transfers
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Grouped by Recheck sector (where the stock is held)
                    </p>
                  </div>
                  {(loadingQuarantines || loadingDecidedQuarantines) && (
                    <span className="text-[11px] text-slate-400">
                      Loading...
                    </span>
                  )}
                </div>

                {quarantinePendingTransferSummary.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    {form.fromSectorId
                      ? "Nothing pending for this sector — all reviewed/decided quarantine entries here already have transfers."
                      : "Nothing pending — all reviewed/decided quarantine entries already have transfers."}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-[11px] uppercase tracking-wide text-slate-400">
                          <th className="pb-2 pr-4">Sector</th>
                          <th className="pb-2 pr-4">Under Review</th>
                          <th className="pb-2 pr-4">Decided</th>
                          <th className="pb-2">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {quarantinePendingTransferSummary.map((row) => (
                          <tr
                            key={row.sectorId}
                            className="border-t border-slate-200 dark:border-slate-700"
                          >
                            <td className="py-1.5 pr-4 font-medium text-slate-700 dark:text-slate-200">
                              {row.sectorName}
                            </td>
                            <td className="py-1.5 pr-4 text-amber-600 dark:text-amber-400">
                              {row.underReview}
                            </td>
                            <td className="py-1.5 pr-4 text-sky-600 dark:text-sky-400">
                              {row.decided}
                            </td>
                            <td className="py-1.5 font-semibold text-slate-800 dark:text-slate-100">
                              {row.total}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Unified 3-column gap grid framework prevents elements crowding */}
            <div className="space-y-4">
              <FieldGroup label="From sector" required>
                <SearchableSelect
                  options={fromSectorOptions}
                  value={form.fromSectorId}
                  disabled={isEditMode}
                  onChange={(event) => {
                    const value = event.target.value;

                    setForm((current) => ({
                      ...current,
                      fromSectorId: value,
                      requestId: "",
                      quarantineId: "",
                    }));
                    setItems([createStockTransferItem()]);
                    setSelectedQuarantineRecord(null);
                    lastAppliedRequestIdRef.current = null;
                    lastAppliedQuarantineIdRef.current = null;
                  }}
                  placeholder="Select source sector"
                  styles={{
                    control: (base) => ({
                      ...base,
                      fontSize: "11px",
                      minHeight: "30px",
                      height: "30px",
                    }),
                    menu: (base) => ({
                      ...base,
                      fontSize: "11px",
                    }),
                    option: (base) => ({
                      ...base,
                      padding: "4px 8px",
                    }),
                  }}
                />
              </FieldGroup>

              <FieldGroup label="Stock condition">
                <SearchableSelect
                  options={[
                    { value: "all", label: "All available" },
                    { value: "good", label: "Good only" },
                  ]}
                  value={stockConditionFilter}
                  onChange={(event) =>
                    setStockConditionFilter(event.target.value)
                  }
                  placeholder="Filter stock condition"
                />
              </FieldGroup>

              {transferSource === "request" ? (
                <div className="flex flex-col gap-1.5">
                  <LabelField required className="pb-1.5">
                    Request Reference
                  </LabelField>
                  <SearchableSelect
                    options={productRequestOptions}
                    value={form.requestId}
                    onChange={(event) =>
                      setFormValue("requestId", event.target.value)
                    }
                    placeholder={
                      !form.fromSectorId
                        ? "Select a source sector first"
                        : productRequestOptions.length === 0
                          ? "No open requests for this sector"
                          : "Select product request..."
                    }
                    isClearable
                    disabled={isEditMode || !form.fromSectorId}
                    styles={{
                      control: (base) => ({
                        ...base,
                        fontSize: "11px",
                        minHeight: "30px",
                        height: "30px",
                      }),
                      menu: (base) => ({
                        ...base,
                        fontSize: "11px",
                      }),
                      option: (base) => ({
                        ...base,
                        padding: "4px 8px",
                      }),
                    }}
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <LabelField required className="pb-1.5">
                    Recheck Reference
                  </LabelField>
                  <SearchableSelect
                    options={quarantineOptions}
                    value={
                      quarantineOptions.find(
                        (option) =>
                          String(option.quarantineId) ===
                          String(form.quarantineId),
                      )?.value ?? ""
                    }
                    onChange={(event) => {
                      const quarantineId = event.target.value || "";
                      setFormValue("quarantineId", quarantineId);
                    }}
                    placeholder={
                      !form.fromSectorId
                        ? "Select a source sector first"
                        : loadingQuarantines || loadingDecidedQuarantines
                          ? "Loading recheck entries..."
                          : quarantineOptions.length === 0
                            ? "No recheck entries (under review or decided) with returnable items for this sector"
                            : "Select quarantine entry..."
                    }
                    isClearable
                    disabled={
                      isEditMode ||
                      loadingQuarantines ||
                      loadingDecidedQuarantines ||
                      !form.fromSectorId
                    }
                    styles={{
                      control: (base) => ({
                        ...base,
                        fontSize: "11px",
                        minHeight: "30px",
                        height: "30px",
                      }),
                      menu: (base) => ({
                        ...base,
                        fontSize: "11px",
                      }),
                      option: (base) => ({
                        ...base,
                        padding: "4px 8px",
                      }),
                    }}
                  />

                  {/* Auto-filled quarantine context */}
                  {quarantineLoading && (
                    <div className="rounded-2xl border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      Loading quarantine entry details...
                    </div>
                  )}

                  {!quarantineLoading && selectedQuarantineRecord && (
                    <div className="space-y-1 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-100">
                      <p className="font-semibold">
                        {selectedQuarantineRecord.code} •{" "}
                        {selectedQuarantineRecord.sectorName}
                      </p>
                      <p>
                        {
                          quarantineDisplayItems.filter(
                            (item) =>
                              isTransferAbleItem(item) && !item.transferred,
                          ).length
                        }{" "}
                        item(s) marked{" "}
                        {quarantineDisplayStatuses.length
                          ? quarantineDisplayStatuses
                              .map((status) => `"${status}"`)
                              .join(" / ")
                          : "\u2014"}{" "}
                        to send back to the origin sector.
                      </p>
                      {quarantineDisplayItems.some(
                        (item) => !isTransferAbleItem(item) && !item.transferred,
                      ) && (
                        <p className="font-semibold text-rose-600 dark:text-rose-400">
                          {
                            quarantineDisplayItems.filter(
                              (item) =>
                                !isTransferAbleItem(item) && !item.transferred,
                            ).length
                          }{" "}
                          item(s) are not transferable and are disabled below.
                        </p>
                      )}
                      {quarantineDisplayItems.some((item) => item.transferred) && (
                        <p className="font-semibold text-sky-700 dark:text-sky-300">
                          {
                            quarantineDisplayItems.filter(
                              (item) => item.transferred,
                            ).length
                          }{" "}
                          item(s) already transferred.
                        </p>
                      )}
                    </div>
                  )}

                  {/* {!quarantineLoading &&
                    form.quarantineId &&
                    selectedQuarantineRecord &&
                    (selectedQuarantineRecord.returnItems || []).length ===
                      0 && (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-xs text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100">
                        This quarantine entry has no items decided as "Repair" yet, so there is nothing to transfer.
                      </div>
                    )} */}
                </div>
              )}

              <FieldGroup label="To sector" required>
                <SearchableSelect
                  options={toSectorOptions}
                  value={form.toSectorId}
                  disabled={Boolean(form.requestId)}
                  onChange={(event) =>
                    setFormValue("toSectorId", event.target.value)
                  }
                  placeholder="Select destination sector"
                  styles={{
                    control: (base) => ({
                      ...base,
                      fontSize: "11px",
                      minHeight: "30px",
                      height: "30px",
                    }),
                    menu: (base) => ({
                      ...base,
                      fontSize: "11px",
                    }),
                    option: (base) => ({
                      ...base,
                      padding: "4px 8px",
                    }),
                  }}
                />
              </FieldGroup>

              <div className="col-span-full grid gap-4 sm:grid-cols-2">
                <FieldGroup label="Transfer date" required>
                  <DatePicker
                    id="transfer_date"
                    value={form.transferDate || ""}
                    placeholder="DD/MM/YYYY"
                    onChange={(dateStr) =>
                      setFormValue("transferDate", dateStr)
                    }
                    className={FORM_CONTROL_CLASS}
                  />
                </FieldGroup>

                <FieldGroup label="Transfer type">
                  <div className={READ_ONLY_CLASS}>
                    {form.transferType === "branch_transfer"
                      ? "Branch transfer"
                      : "Sector to sector"}
                  </div>
                </FieldGroup>
              </div>
              <div className="col-span-full grid gap-4 md:grid-cols-1 xl:grid-cols-1">
                <FieldGroup label="Transport Type">
                  <SearchableSelect
                    options={transportTypeOptions}
                    value={form.transportType}
                    onChange={(event) =>
                      setFormValue("transportType", event.target.value)
                    }
                    placeholder="transport type"
                    styles={{
                      control: (base) => ({
                        ...base,
                        fontSize: "11px",
                        minHeight: "30px",
                        height: "30px",
                      }),
                      menu: (base) => ({
                        ...base,
                        fontSize: "11px",
                      }),
                      option: (base) => ({
                        ...base,
                        padding: "4px 8px",
                      }),
                    }}
                  />
                </FieldGroup>

                {form.transportType && (
                  <>
                    <FieldGroup label="Vehicle No">
                      <input
                        type="text"
                        maxLength={100}
                        value={form.vehicleNo || ""}
                        onChange={(event) =>
                          setFormValue("vehicleNo", event.target.value)
                        }
                        placeholder="Vehicle number"
                        className={FORM_CONTROL_CLASS}
                      />
                    </FieldGroup>
                    <FieldGroup label="Driver Name & Mobile">
                      <input
                        type="text"
                        maxLength={150}
                        value={form.driverName || ""}
                        onChange={(event) =>
                          setFormValue("driverName", event.target.value)
                        }
                        placeholder="Driver Name & Mobile"
                        className={FORM_CONTROL_CLASS}
                      />
                    </FieldGroup>
                  </>
                )}

                <FieldGroup label="Labour Group">
                  <SearchableSelect
                    options={labourGroupOptionsResolved}
                    value={form.labourGroupId}
                    onChange={(event) => {
                      const nextLabourGroupId = event.target.value;

                      setForm((prev) => ({
                        ...prev,
                        labourGroupId: nextLabourGroupId,
                        // Load By / Labour Bill only apply to Outside
                        // Labour — clear them when switching away so a
                        // stale value can't be submitted silently.
                        ...(isOutsideLabourGroup(nextLabourGroupId)
                          ? {}
                          : { loadBy: "", labourBill: "" }),
                      }));
                    }}
                    placeholder="labour group"
                    styles={{
                      control: (base) => ({
                        ...base,
                        fontSize: "11px",
                        minHeight: "30px",
                        height: "30px",
                      }),
                      menu: (base) => ({
                        ...base,
                        fontSize: "11px",
                      }),
                      option: (base) => ({
                        ...base,
                        padding: "4px 8px",
                      }),
                    }}
                  />
                </FieldGroup>

                {isOutsideLabourSelected && (
                  <>
                    <FieldGroup label="Load By">
                      <SearchableSelect
                        name="loadBy"
                        value={form.loadBy ? String(form.loadBy) : ""}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            loadBy: e.target.value,
                          }))
                        }
                        options={loadByOptions}
                        placeholder="Select Labour"
                        isClearable
                        className="col-span-2"
                      />
                    </FieldGroup>
                    <FieldGroup label="Labour Bill">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={form.labourBill}
                        onChange={(event) =>
                          setFormValue("labourBill", event.target.value)
                        }
                        className={FORM_CONTROL_CLASS}
                        placeholder="0.00"
                      />
                    </FieldGroup>
                  </>
                )}

                <FieldGroup label="Account Head">
                  <SearchableSelect
                    options={accountHeadOptionsResolved}
                    value={form.accountHeadId}
                    onChange={(event) =>
                      setFormValue("accountHeadId", event.target.value)
                    }
                    placeholder="account head"
                    styles={{
                      control: (base) => ({
                        ...base,
                        fontSize: "11px",
                        minHeight: "30px",
                        height: "30px",
                      }),
                      menu: (base) => ({
                        ...base,
                        fontSize: "11px",
                      }),
                      option: (base) => ({
                        ...base,
                        padding: "4px 8px",
                      }),
                    }}
                  />
                </FieldGroup>
              </div>

              {/* {form.companyId &&
                form.destinationCompanyId &&
                String(form.companyId) !==
                  String(form.destinationCompanyId) && (
                  <div className="rounded-2xl border border-cyan-200 bg-cyan-50/80 px-4 py-3 text-sm text-cyan-900 dark:border-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-100">
                    Inter-company routing is active. Source stock will be
                    deducted from the source company and received into the
                    destination sector's company inventory.
                  </div>
                )} */}

              <div className="col-span-full">
                <FieldGroup label="Remarks">
                  <textarea
                    rows={4}
                    value={form.remarks}
                    onChange={(event) =>
                      setFormValue("remarks", event.target.value)
                    }
                    className={TEXTAREA_CLASS}
                    placeholder="Routing notes, urgency, or handover details..."
                  />
                </FieldGroup>
              </div>
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Source stock snapshot"
            subtitle="Grouped by category, then batch/lot — expand a category to filter and add stock into the transfer lines."
            onSync={syncLinesSection}
            syncing={linesSyncing || stockLoading}
            syncDisabled={linesSyncing || stockLoading || saving}
            syncLabel="Refresh source stock"
            bodyClassName="flex min-h-[320px] max-h-[560px] flex-col overflow-y-auto pr-1 transition-all duration-200"
          >
            {!form.fromSectorId ? (
              <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Select a source sector to load the current stock snapshot.
              </div>
            ) : stockLoading ? (
              <div className="h-8 space-y-2">
                {[1, 2, 3].map((entry) => (
                  <div
                    key={entry}
                    className="h-8 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-700"
                  />
                ))}
              </div>
            ) : Object.keys(groupedStockByCategory).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No stock records are currently available in this sector.
              </div>
            ) : (
              <div className="space-y-3">
                {Object.entries(groupedStockByCategory).map(
                  ([category, products]) => {
                    const filters = categoryFilters[category] || {};

                    const subCategories = [
                      ...new Set(
                        products
                          .map(
                            (p) =>
                              p.subcategoryName || p.subCategory?.name || "",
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

                    // Group filtered rows by productId to spot multi-batch items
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
                              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {category}
                              </h3>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {filteredProducts.length} Stock Records
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-bold text-slate-500 dark:text-slate-300">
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
                                  <option value="">All Sub Categories</option>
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
                                      Available
                                    </th>
                                    <th className="w-16 border border-slate-300 px-2 py-1 text-right align-middle font-semibold dark:border-slate-700">
                                      Action
                                    </th>
                                  </tr>
                                </thead>

                                <tbody>
                                  {Object.entries(productsByGroup).map(
                                    ([prodId, batchRows]) => {
                                      const hasMultipleBatches =
                                        batchRows.length > 1;
                                      const primaryItem = batchRows[0];
                                      const isBatchExpanded =
                                        !!expandedBatches[prodId];
                                      const primarySelected = items.some(
                                        (item) =>
                                          String(item.productId) ===
                                            String(prodId) &&
                                          String(item.stockId || "") ===
                                            String(primaryItem.id ?? ""),
                                      );

                                      return (
                                        <Fragment key={`group-${prodId}`}>
                                          {/* MAIN PRODUCT ENTRY ROW */}
                                          <tr className="border-b border-slate-200 transition-colors hover:bg-slate-50/40 dark:border-slate-700 dark:hover:bg-slate-800/30">
                                            {hasMultipleBatches ? (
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
                                                      {batchRows.length} Batches
                                                    </span>
                                                    <span className="max-w-[350px] truncate">
                                                      {primaryItem.productName}
                                                    </span>
                                                    <span className="ml-2 font-mono text-[9px] font-normal text-slate-400 dark:text-slate-500">
                                                      (Code: {prodId || "N/A"})
                                                    </span>
                                                  </div>
                                                  <div className="mr-2 text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                                                    Total Avail:{" "}
                                                    {formatQty(
                                                      batchRows.reduce(
                                                        (sum, i) =>
                                                          sum +
                                                          getTransferableQty(i),
                                                        0,
                                                      ),
                                                    )}{" "}
                                                    {primaryItem?.unit}
                                                  </div>
                                                </div>
                                              </td>
                                            ) : (
                                              <>
                                                <td className="border border-slate-300 px-2 py-1 align-middle dark:border-slate-700">
                                                  <div className="max-w-[220px] truncate font-medium text-slate-900 dark:text-slate-100">
                                                    {primaryItem.productName}
                                                  </div>
                                                  <div className="font-mono text-[9px] leading-none text-slate-400 dark:text-slate-500">
                                                    Code: {prodId || "N/A"}
                                                  </div>
                                                </td>

                                                <td className="border border-slate-300 px-2 py-1 text-center align-middle text-[11px] dark:border-slate-700">
                                                  {formatQty(
                                                    getSnapshotQuarantineQty(
                                                      primaryItem,
                                                    ),
                                                  )}
                                                  <span className="ml-0.5 text-[10px] text-slate-400">
                                                    {primaryItem?.unit}
                                                  </span>
                                                </td>

                                                <td className="border border-slate-300 px-2 py-1 text-center align-middle text-[11px] font-medium text-emerald-600 dark:border-slate-700 dark:text-emerald-400">
                                                  {formatQty(
                                                    getTransferableQty(
                                                      primaryItem,
                                                    ),
                                                  )}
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
                                                    className="inline-flex items-center gap-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-medium text-white shadow-sm transition-colors hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600"
                                                  >
                                                    {primarySelected
                                                      ? "Selected"
                                                      : "Add"}
                                                  </button>
                                                </td>
                                              </>
                                            )}
                                          </tr>

                                          {/* COLLAPSIBLE INNER BATCH ROWS */}
                                          {hasMultipleBatches &&
                                            isBatchExpanded &&
                                            batchRows.map(
                                              (batchItem, index) => {
                                                const batchSelected =
                                                  items.some(
                                                    (item) =>
                                                      String(item.productId) ===
                                                        String(prodId) &&
                                                      String(
                                                        item.stockId || "",
                                                      ) ===
                                                        String(
                                                          batchItem.id ?? "",
                                                        ),
                                                  );

                                                return (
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
                                                            {String(
                                                              batchItem.expiryDate,
                                                            ).slice(0, 10)}
                                                            )
                                                          </span>
                                                        )}
                                                        {batchItem.stockCondition && (
                                                          <span className="truncate text-[9px] text-slate-400">
                                                            •{" "}
                                                            {
                                                              batchItem.stockCondition
                                                            }
                                                          </span>
                                                        )}
                                                      </div>
                                                    </td>

                                                    <td className="border border-slate-300 px-2 py-0.5 text-center align-middle text-slate-500 dark:border-slate-700">
                                                      {formatQty(
                                                        getSnapshotQuarantineQty(
                                                          batchItem,
                                                        ),
                                                      )}
                                                      <span className="ml-0.5 text-[9px] text-slate-400">
                                                        {batchItem?.unit}
                                                      </span>
                                                    </td>

                                                    <td className="border border-slate-300 px-2 py-0.5 text-center align-middle font-medium text-emerald-600 dark:border-slate-700 dark:text-emerald-400">
                                                      {formatQty(
                                                        getTransferableQty(
                                                          batchItem,
                                                        ),
                                                      )}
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
                                                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-medium text-white shadow-sm transition-colors hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600"
                                                      >
                                                        {batchSelected
                                                          ? "Selected"
                                                          : "Add"}
                                                      </button>
                                                    </td>
                                                  </tr>
                                                );
                                              },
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
          </ScmDetailSection>
        </div>

        <ScmDetailSection
          title="Transfer lines"
          subtitle="Each editable control keeps its own label so product, quantity, and unit inputs remain clear even on stacked layouts."
          onSync={syncLinesSection}
          syncing={linesSyncing}
          syncDisabled={linesSyncing || saving}
          syncLabel="Refresh transfer lines"
          bodyClassName="min-h-[320px] max-h-[640px] overflow-y-auto pr-1"
        >
          {/* <div className="mb-4 rounded-2xl border border-cyan-200 bg-cyan-50/80 px-4 py-3 text-sm text-cyan-900 dark:border-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-100">
            Product selectors, quantity inputs, and unit fields intentionally
            share the same control height so the transfer workspace stays
            visually aligned after later UI revisions.
          </div> */}

          <div className="space-y-4">
            {items.map((item, index) => {
              const batchStock = item.stockId
                ? sourceStockByStockId[String(item.stockId)]
                : null;
              const productGroup = groupedSourceStockByProductId.get(
                String(item.productId),
              );
              const destinationGroup =
                groupedDestinationStockByProductId.get(String(item.productId));
              const selectedProduct = item.productId
                ? productSearch.getProduct(String(item.productId))
                : null;
              const selectedStock =
                batchStock || sourceStockByProductId[String(item.productId)];
              const quarantineQty =
                transferSource === "quarantine" && item.quarantineItemId
                  ? quarantineQtyByItemId[String(item.quarantineItemId)]
                  : undefined;
              const baseAvailableQty =
                quarantineQty !== undefined
                  ? quarantineQty
                  : batchStock
                    ? Number(batchStock.availableQty || 0)
                    : Number(
                        productGroup?.totalAvailableQty ??
                          selectedStock?.availableQty ??
                          0,
                      );
              const maxAvailableQty = maxOperationalQtyFromBaseStock(
                baseAvailableQty,
                item.conversionFactor ?? 1,
              );
              const requestedQty = Number(item.requestedQty || 0);
              const requestItem = productRequests
                .find((r) => String(r.id) === String(form.requestId))
                ?.items?.find(
                  (rItem) => String(rItem.productId) === String(item.productId),
                );

              const remainingRequestQty = Number(
                requestItem?.remainingQty ||
                  requestItem?.approvedQty ||
                  requestItem?.requestedQty ||
                  0,
              );

              const lineLocked = Boolean(item.notTransferable);
              const quarantineItemInfo = item.quarantineItemId
                ? quarantineItemById.get(String(item.quarantineItemId))
                : null;
              const overAllocated =
                !lineLocked &&
                Boolean(item.productId) &&
                ((requestedQty > 0 && requestedQty > maxAvailableQty + 1e-9) ||
                  (form.requestId && requestedQty > remainingRequestQty));

              return (
                <div
                  key={item.clientKey}
                  className={`rounded-2xl border p-4 shadow-sm ${lineLocked ? "border-rose-400 bg-rose-50/70 dark:border-rose-500/40 dark:bg-rose-500/10" : overAllocated ? "border-amber-300 bg-amber-50/60 dark:border-amber-500/30 dark:bg-amber-500/10" : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/60"}`}
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-700">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                        Transfer line {index + 1}
                      </p>
                      {lineLocked && quarantineItemInfo?.transferred && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/20 dark:text-sky-300">
                          <Icon icon="heroicons:check-circle" className="text-xs" />
                          Transferred
                          {quarantineItemInfo.transferNo
                            ? ` · ${quarantineItemInfo.transferNo}`
                            : ""}{" "}
                          — excluded from this transfer
                        </span>
                      )}
                      {lineLocked && !quarantineItemInfo?.transferred && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/20 dark:text-rose-300">
                          <Icon icon="heroicons:no-symbol" className="text-xs" />
                          Not transferable — excluded from this transfer
                        </span>
                      )}
                      {item.productId && (
                        <div className="mt-2">
                          <StockTransferProductInfo
                            product={selectedProduct}
                            sourceGroup={productGroup}
                            destinationGroup={destinationGroup}
                            reserved={sourceReservedByProductId.get(
                              String(item.productId),
                            )}
                          />
                        </div>
                      )}
                    </div>
                    {quarantineItemInfo && (
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <span>Transferable</span>
                        <TransferableCell
                          item={quarantineItemInfo}
                          canEdit={canSubmit}
                          busy={
                            updatingTransferableId === item.quarantineItemId
                          }
                          onChange={(value) =>
                            handleTransferableChange(item, value)
                          }
                        />
                      </div>
                    )}
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setItems((current) =>
                            current.filter(
                              (entry) => entry.clientKey !== item.clientKey,
                            ),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
                      >
                        <Icon icon="heroicons:x-mark" className="text-sm" />
                        Remove line
                      </button>
                    )}
                  </div>

                  <div className="grid gap-4 md:grid-cols-6 xl:grid-cols-[minmax(0,4fr)_minmax(0,1.4fr)_minmax(0,1.4fr)_minmax(0,2fr)_minmax(0,2.2fr)]">
                    <div className="md:col-span-3 xl:col-span-1">
                      <FieldGroup
                        label="Product"
                        required
                        className="md:col-span-3 xl:col-span-3"
                      >
                        <ScmAsyncProductSelect
                          value={item.productId}
                          isDisabled={
                            lineLocked ||
                            Boolean(form.requestId) ||
                            Boolean(form.quarantineId)
                          }
                          formatOptionLabel={renderStockTransferProductLabel}
                          onChange={(productId, option) => {
                            const selectedProduct =
                              option?.raw ||
                              productSearch.getProduct(productId);

                            updateLine(index, "productId", productId);

                            if (selectedProduct) {
                              updateLine(
                                index,
                                "uomId",
                                resolveDefaultUomId(
                                  selectedProduct,
                                  "transfer",
                                ),
                              );
                            }
                          }}
                          searchController={productSearch}
                          placeholder="Type at least 2 characters to search"
                        />
                      </FieldGroup>
                    </div>

                    <div className="md:col-span-1 xl:col-span-1">
                      <FieldGroup label="Available Stock">
                        <div className={READ_ONLY_CLASS}>
                          {item.productId
                            ? `${formatQty(maxAvailableQty)} ${item.uomName || selectedStock?.unit || "units"}`
                            : "Select a product"}
                        </div>
                      </FieldGroup>
                      {(item.batchNo || item.lotNo) && (
                        <p className="mt-1 truncate text-[11px] text-slate-400 dark:text-slate-500">
                          {item.batchNo
                            ? `Batch ${item.batchNo}`
                            : `Lot ${item.lotNo}`}
                          {item.expiryDate ? ` • exp ${item.expiryDate}` : ""}
                        </p>
                      )}
                      {(batchStock?.stockCondition || item.condition) && (
                        <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Condition:{" "}
                          {batchStock?.stockCondition || item.condition}
                        </p>
                      )}
                    </div>
                    <div className="md:col-span-1 xl:col-span-1">
                      <FieldGroup label="Transfer quantity" required>
                        <input
                          type="number"
                          min="0.0001"
                          step="0.0001"
                          value={item.requestedQty}
                          disabled={lineLocked}
                          onChange={(event) =>
                            updateLine(
                              index,
                              "requestedQty",
                              event.target.value,
                            )
                          }
                          className={`${FORM_CONTROL_CLASS} ${
                            lineLocked
                              ? "cursor-not-allowed border-rose-300 bg-rose-100/60 text-rose-700 dark:bg-rose-500/10"
                              : ""
                          } ${
                            overAllocated
                              ? "border-amber-400 bg-amber-50 focus:border-amber-500 focus:ring-amber-400 dark:bg-amber-900/20"
                              : ""
                          }`}
                        />
                      </FieldGroup>
                    </div>
                    <div className="md:col-span-1 xl:col-span-1 [&_[class*='indicatorContainer']:not(:last-child)]:hidden">
                      <FieldGroup label="Unit of measure">
                        <div
                          className={
                            lineLocked ? "pointer-events-none opacity-60" : ""
                          }
                        >
                        <UomSelect
                          isClearable={false}
                          value={item.uomId}
                          onChange={(value) => updateLineUom(index, value)}
                          productId={item.productId}
                          usage="transfer"
                        />
                        </div>
                      </FieldGroup>
                    </div>
                    <div className="md:col-span-3 xl:col-span-1">
                      <FieldGroup label="Transfer for">
                        <SearchableSelect
                          options={transferForOptions}
                          disabled={lineLocked}
                          value={item.transferFor || ""}
                          onChange={(event) =>
                            updateLine(
                              index,
                              "transferFor",
                              event?.target?.value ?? "",
                            )
                          }
                          placeholder="Select transfer for"
                          styles={{
                            control: (base) => ({
                              ...base,
                              fontSize: "11px",
                              minHeight: "30px",
                              height: "30px",
                            }),
                            menu: (base) => ({ ...base, fontSize: "11px" }),
                            option: (base) => ({
                              ...base,
                              padding: "4px 8px",
                            }),
                          }}
                        />
                      </FieldGroup>
                    </div>
                  </div>

                  <TransferSerialPicker
                    productId={item.productId}
                    fromSectorId={form.fromSectorId}
                    quarantineId={transferSource === "quarantine" ? form.quarantineId : null}
                    excludeTransferId={isEditMode ? id : null}
                    quantity={item.requestedQty}
                    value={item.serialNumbers || []}
                    reservedByOtherLines={items.filter(other => other.clientKey !== item.clientKey)
                      .flatMap(other => other.serialNumbers || [])}
                    onChange={(serialNumbers) => updateLine(index, "serialNumbers", serialNumbers)}
                    disabled={lineLocked || saving}
                    saved={Boolean(item.id)}
                  />

                  {overAllocated && (
                    <div className="mt-3 text-xs">
                      <p className="font-semibold text-amber-700 dark:text-amber-300">
                        Requested quantity exceeds the currently available
                        snapshot.
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-4">
            {!form.requestId && !form.quarantineId && (
              <button
                type="button"
                onClick={() => appendLine()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
              >
                <Icon icon="heroicons:plus-circle" className="text-base" />
                Add transfer line
              </button>
            )}
          </div>
        </ScmDetailSection>
      </div>

      <div className="sticky bottom-0 z-20 rounded-2xl border border-slate-200/80 bg-white/95 px-5 py-3.5 shadow-[0_-8px_32px_-8px_rgba(15,23,42,0.15)] backdrop-blur-sm dark:border-slate-700/60 dark:bg-slate-900/95">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <Icon
                icon="heroicons:clipboard-document-list"
                className="text-base text-emerald-500"
              />
              <span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {validItemCount}
                </span>{" "}
                active line{validItemCount !== 1 ? "s" : ""}
              </span>
            </div>
            <div className="hidden h-4 w-px bg-slate-200 dark:bg-slate-700 sm:block" />
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <Icon icon="heroicons:scale" className="text-sm text-sky-500" />
              <span>
                <span className="font-bold text-sky-600 dark:text-sky-400">
                  {formatQty(totalRequestedQty)}
                </span>{" "}
                total qty
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ScmActionButton
              label="Cancel"
              variant="secondary"
              onClick={() =>
                prefetchNavigate("/stock-transfers", {
                  source: "action-button",
                })
              }
              disabled={saving}
            />
            <ScmActionButton
              icon="heroicons:arrow-path"
              label="Reset"
              variant="danger"
              onClick={handleReset}
              disabled={saving || loading}
            />
            <ScmActionButton
              icon="heroicons:check"
              label={
                saving
                  ? "Saving..."
                  : isEditMode
                    ? "Update Transfer"
                    : "Save Transfer"
              }
              variant="primary"
              onClick={handleSubmit}
              disabled={!canSubmit || saving || hasStockShortfall}
            />
          </div>
        </div>
      </div>
    </div>
  );
}