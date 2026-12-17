import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Icon } from "@iconify/react";
import { ScmAccessScopeNotice, ScmPageHeader } from "@/components/scm";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import QcInspectionService, {
  qcResultLabel,
} from "@/services/QcInspectionService";
import InventorySerialService from "@/services/InventorySerialService";
import QcParameterService from "@/services/QcParameterService";
import GrnService from "@/services/GrnService";
import PurchaseOrderService from "@/services/PurchaseOrderService";
import { filterSectorOptionsByAccess } from "@/utils/scmSectorAccess";
import WarningBadge from "@/components/scm/qc/WarningBadge";
import QcBlockedBanner from "@/components/scm/qc/QcBlockedBanner";
import ScmStatCard from "@/components/scm/ScmStatCard";
import { LabelField, SearchableSelect } from "@/components/ui/FromField";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import useScmMasterData from "@/hooks/useScmMasterData";
import {
  allSectorsForForms,
  getCompanyIdFromSector,
} from "@/utils/scmLocation";
import DatePicker from "@/components/scm/DatePicker";
import useSidebar from "@/hooks/useSidebar";

function evaluateWarning(detail = {}) {
  const rawActualValue = detail.actualValue;

  if (
    rawActualValue === null ||
    typeof rawActualValue === "undefined" ||
    String(rawActualValue).trim() === ""
  ) {
    return false;
  }

  const actual = Number(detail.actualValue);
  const minValue =
    detail.minValue === null ||
    typeof detail.minValue === "undefined" ||
    detail.minValue === ""
      ? null
      : Number(detail.minValue);
  const maxValue =
    detail.maxValue === null ||
    typeof detail.maxValue === "undefined" ||
    detail.maxValue === ""
      ? null
      : Number(detail.maxValue);

  if (!Number.isFinite(actual)) {
    return false;
  }

  if (Number.isFinite(minValue) && actual < minValue) {
    return true;
  }

  if (Number.isFinite(maxValue) && actual > maxValue) {
    return true;
  }

  return false;
}

// Preserves `isMandatory`, `dataType`, and `options` so downstream UI (Required/Optional badge,
// type-specific rendering) can read them from the hydrated row.
function hydrateDetails(parameterPayload = []) {
  return (parameterPayload || []).map((detail) => ({
    id: detail?.id || null,
    parameterId: detail?.parameterId || detail?.id || null,
    parameterName: detail?.name || detail?.parameterName || "Parameter",
    target: detail?.target || detail?.specification || "—",
    tolerance:
      detail?.tolerance ||
      [detail?.minValue, detail?.maxValue]
        .filter(
          (entry) =>
            entry !== null && typeof entry !== "undefined" && entry !== "",
        )
        .join(" to ") ||
      detail?.unit ||
      "—",
    unit: detail?.unit || "",
    actualValue: detail?.actualValue || detail?.actual || "",
    remarks: detail?.remarks || "",
    minValue: detail?.minValue ?? null,
    maxValue: detail?.maxValue ?? null,
    isMandatory: Boolean(detail?.isMandatory),
    dataType: detail?.dataType || detail?.parameter?.dataType || "",
    options: Array.isArray(detail?.options)
      ? detail.options
      : Array.isArray(detail?.parameter?.options)
        ? detail.parameter.options
        : [],
    // Preserve the deductions array (with `source`) so the single-line form
    // doesn't accidentally clear existing deductions on save.
    deductions: Array.isArray(detail?.deductions)
      ? detail.deductions
      : detail?.deductionType
        ? [
            {
              deductionType: detail.deductionType,
              deductionQtyFlat: detail?.deductionQtyFlat ?? null,
              deductionQtyPercentage: detail?.deductionQtyPercentage ?? null,
              source: detail?.source ?? null,
            },
          ]
        : [],
  }));
}

function mergeDetailRows(nextRows = [], currentRows = []) {
  if (!currentRows.length) {
    return nextRows;
  }

  const currentByParameterId = new Map(
    currentRows.map((detail) => [
      String(detail.parameterId || detail.id || ""),
      detail,
    ]),
  );

  return nextRows.map((detail) => {
    const existing = currentByParameterId.get(
      String(detail.parameterId || detail.id || ""),
    );

    if (!existing) {
      return detail;
    }

    return {
      ...detail,
      actualValue: existing.actualValue,
      remarks: existing.remarks,
      deductions: existing.deductions || detail.deductions || [],
    };
  });
}

// Tracking-correct numeric coercion: a real `0` MUST survive (it means "fully inspected"),
// only null/undefined/"" should fall back. JS `||` collapses real zeros and breaks the
// per-line remaining / pending gate.
function num(value, fallback = 0) {
  if (value === null || typeof value === "undefined" || value === "") {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function isMoistureExceeded(moisture, moistureMax) {
  if (moisture === "" || moisture === null || typeof moisture === "undefined")
    return false;
  if (
    moistureMax === "" ||
    moistureMax === null ||
    typeof moistureMax === "undefined"
  ) {
    // No moistureMax on product — fall back to parameter row's out-of-range signal
    return false;
  }
  return parseFloat(moisture) > parseFloat(moistureMax);
}

// Returns canonical { ordered, accepted, rejected, remaining } for a PO line, where
// `remaining` is derived from the QC-output counters as `ordered - accepted - rejected`
// (clamped at 0) rather than `item.pendingQty`, whose backend default of 0 would
// otherwise make brand-new PO lines look fully inspected.
//
// IMPORTANT: `item.acceptedQty`/`item.rejectedQty` are PO-ITEM-level totals —
// cumulative across every delivery sector, not scoped to the sector currently
// selected. When no sector-scoped `inspection` is passed in, that means THIS
// sector has no QC yet, so accepted/rejected here must be 0 — never fall back
// to the PO-item aggregate, or a completed Sector A shows up as partially/fully
// accepted on Sector B's still-untouched line (Accepted/Rejected/Remaining all
// wrong, even though the sector-scoped status badge is correct).
function deriveLineQtys(item = {}, inspection = null) {
  const fullQty = num(item?.quantity ?? inspection?.receivedQty);
  // Cap to the delivery-scheduled qty for the selected sector when present.
  // This prevents entering more QC qty than this sector is supposed to receive,
  // even when the full PO item qty is higher.
  const ordered =
    item?.scheduledQtyForSector != null && item.scheduledQtyForSector > 0
      ? Math.min(num(item.scheduledQtyForSector), fullQty)
      : fullQty;
  const accepted = inspection ? num(inspection.passedQty) : 0;
  const rejected = inspection ? num(inspection.failedQty) : 0;
  const remaining = Math.max(0, ordered - accepted - rejected);
  return { ordered, accepted, rejected, remaining };
}

function productNameFromItem(item = {}) {
  return (
    item?.productName ||
    item?.product?.productName ||
    item?.product?.name ||
    (item?.productId ? `Product #${item.productId}` : "Product")
  );
}

function ParameterRequirementBadge({ isMandatory }) {
  if (isMandatory) {
    return (
      <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-red-700 dark:bg-red-500/20 dark:text-red-300">
        Required
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-700 dark:text-slate-300">
      Optional
    </span>
  );
}

function MissingParametersBanner({ products = [] }) {
  if (!products.length) {
    return null;
  }

  const labels = products
    .slice(0, 6)
    .map((entry) => entry.name)
    .join(", ");
  const overflow = products.length > 6 ? `, +${products.length - 6} more` : "";

  return (
    <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 shadow-sm dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
      <div className="flex items-start gap-3">
        <WarningBadge label="Heads up" tone="info" />
        <div className="flex-1">
          <p className="font-semibold">
            {products.length} product{products.length > 1 ? "s" : ""} on this PO{" "}
            {products.length > 1 ? "have" : "has"} no QC parameters configured.
          </p>
          <p className="mt-1 text-xs text-sky-700 dark:text-sky-300">
            You can still log quantities, but no parameter checks will run for{" "}
            {products.length > 1 ? "these lines" : "this line"}:{" "}
            <span className="font-medium">
              {labels}
              {overflow}
            </span>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

function ChunkHistoryPanel({ entries = [] }) {
  if (!entries.length) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        No chunks have been recorded yet for this inspection.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
      <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
        <thead className="bg-slate-100 dark:bg-slate-700/50">
          <tr>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Challan
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Lot
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Batch
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Serial
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Expiry
            </th>
            <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Passed Δ
            </th>
            <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Failed Δ
            </th>
            <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Cumulative P / F
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Recorded by
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              When
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Note
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
          {entries.map((entry, index) => (
            <tr key={entry.id || `${entry.recordedAt}-${index}`}>
              <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200">
                {entry.challanNo || "—"}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                {entry.lotNo || "—"}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                {entry.batchNo || "—"}
              </td>
              <td
                className="max-w-[140px] truncate px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300"
                title={entry.serialNo || ""}
              >
                {entry.serialNo || "—"}
              </td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                {entry.expiryDate || "—"}
              </td>
              <td className="px-4 py-3 text-right text-emerald-600 dark:text-emerald-300">
                {Number(entry.passedQtyDelta || 0).toLocaleString()}
              </td>
              <td className="px-4 py-3 text-right text-red-600 dark:text-red-300">
                {Number(entry.failedQtyDelta || 0).toLocaleString()}
              </td>
              <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                {Number(entry.passedQtyTotal || 0).toLocaleString()} /{" "}
                {Number(entry.failedQtyTotal || 0).toLocaleString()}
              </td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                {entry.recordedByName || "—"}
              </td>
              <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                {entry.recordedAt || "—"}
              </td>
              <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                {entry.remarks || "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Small info-icon popover that surfaces the multi-line create workflow guidance
// (previously a dedicated `Workflow guidance` ScmDetailSection on the right column).
// Hover/focus-driven so it remains usable for keyboard users.
function WorkflowGuidanceHint() {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex normal-case">
      <button
        type="button"
        aria-label="Workflow guidance"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        <Icon icon="heroicons:information-circle" className="h-4 w-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-7 z-30 w-80 rounded-xl border border-slate-200 bg-white p-3 text-xs font-normal normal-case text-slate-600 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          <ul className="space-y-1.5">
            <li>- Pick a sector to filter POs that belong to it.</li>
            <li>
              - Tick the lines you want to inspect in this chunk; quantities and
              parameters reveal per line.
            </li>
            <li>
              - A single Challan No applies to every checked line in this save.
            </li>
            <li>
              - Save progress keeps the page open; Save &amp; complete only
              completes lines that have reached their pending qty (or have a
              result picked).
            </li>
          </ul>
        </div>
      )}
    </span>
  );
}

// Compact status pill for the PO Lines table — wraps the three-state badge logic
// (Already complete / In progress XX% + Continue link / Not started) into one
// inline element so each row stays a single ~44px line.
function PoLineStatusPill({
  isAlreadyComplete,
  isInProgress,
  percent,
  onContinue,
}) {
  if (isAlreadyComplete) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-200/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:bg-emerald-500/30 dark:text-emerald-100">
        <Icon icon="heroicons:check-badge" className="h-3 w-3" /> Complete
      </span>
    );
  }
  if (isInProgress) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:bg-amber-500/20 dark:text-amber-200">
          <Icon icon="heroicons:clock" className="h-3 w-3" /> {percent}%
        </span>
        {onContinue && (
          <button
            type="button"
            onClick={onContinue}
            className="rounded-full border border-amber-300 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 hover:bg-amber-100 dark:border-amber-500/40 dark:text-amber-200 dark:hover:bg-amber-500/10"
          >
            Continue
          </button>
        )}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      Not started
    </span>
  );
}

// Tight uppercase label used inside the per-line drawer to match the table's density
// (the shared `LabelField` is intentionally chunkier for top-level forms).
// ---- Serial-tracked products (products.hasSerialTracking) -------------------------------------
// One serial number per unit that passes QC, either typed in or auto-generated by the backend.
function parseSerialList(text) {
  return String(text || "")
    .split(/[\r\n,;]+/)
    .map((serial) => serial.trim())
    .filter(Boolean);
}

// Rewrites a serial entry value with the versioned serials the backend
// assigned for duplicate submissions (SN-1 -> SN-1_v2). Each entry is
// matched case-insensitively and the original separators (newlines,
// commas, semicolons) are preserved so the textarea layout stays as
// typed.
function applySerialResolutions(text, resolutions) {
  const replacements = new Map(
    (Array.isArray(resolutions) ? resolutions : [])
      .filter(
        (resolution) =>
          resolution?.submitted !== undefined &&
          resolution?.assigned !== undefined,
      )
      .map((resolution) => [
        String(resolution.submitted).trim().toLowerCase(),
        String(resolution.assigned),
      ]),
  );

  if (replacements.size === 0) {
    return text || "";
  }

  return String(text || "")
    .split(/([\r\n,;]+)/)
    .map((piece, index) => {
      if (index % 2 !== 0) {
        return piece;
      }

      const replacement = replacements.get(piece.trim().toLowerCase());
      return replacement === undefined ? piece : replacement;
    })
    .join("");
}

// Collects the duplicate-serial resolutions ({ submitted, assigned })
// that ride on a QC save response under `data.resolutions`. Depending
// on the endpoint they surface either directly on the normalized
// payload (record-results), attached to each normalized record (bulk
// create), or on the raw axios response (`res.data.data.resolutions`).
function collectSerialResolutions(saved) {
  if (!saved) {
    return [];
  }

  if (Array.isArray(saved)) {
    // bulkCreateFromPo attaches the envelope-level resolutions to the
    // returned list itself (see QcInspectionService.bulkCreateFromPo).
    const own = Array.isArray(saved.resolutions) ? saved.resolutions : [];
    return own.concat(
      saved.flatMap((entry) =>
        Array.isArray(entry?.resolutions) ? entry.resolutions : [],
      ),
    );
  }

  if (Array.isArray(saved.resolutions)) {
    return saved.resolutions;
  }

  return Array.isArray(saved?.data?.data?.resolutions)
    ? saved.data.data.resolutions
    : [];
}

// Returns an error message, or "" when the serial entry is fine for this save.
function serialEntryError({ productName, passedQty, serialAuto, serialNo }) {
  const passed = Number(passedQty || 0);
  if (passed <= 0) return "";
  const units = Math.round(passed);
  if (Math.abs(passed - units) > 0.0001) {
    return `${productName}: passed quantity must be a whole number for a serial-tracked product.`;
  }
  if (serialAuto) return "";
  const serials = parseSerialList(serialNo);
  if (serials.length === 0) {
    return `${productName}: enter ${units} serial number(s) or tick "Auto-generate" before saving.`;
  }
  if (serials.length !== units) {
    return `${productName}: ${units} unit(s) passed but ${serials.length} serial number(s) entered.`;
  }
  const lower = serials.map((serial) => serial.toLowerCase());
  const repeated = lower.find((serial, index) => lower.indexOf(serial) !== index);
  if (repeated) {
    return `${productName}: serial number "${serials[lower.indexOf(repeated)]}" is entered more than once.`;
  }
  return "";
}

function SerialEntry({ serialAuto, serialNo, passedQty, productId, disabled = false, onChange }) {
  const inventorySerialServiceRef = useRef(null);

  if (!inventorySerialServiceRef.current)
    inventorySerialServiceRef.current = new InventorySerialService();

  const units = Math.round(Number(passedQty || 0));
  const count = parseSerialList(serialNo).length;
  const mismatch = !serialAuto && units > 0 && count !== units;

  // Checks the typed serials against the registry on blur: an
  // already-registered number is versioned by the backend
  // (SN-1 -> SN-1_v2), so the user is told which serial was
  // assigned and the entry is rewritten to match. Failures are
  // ignored — save-time validation still guards duplicates.
  async function checkDuplicateSerials() {
    const list = parseSerialList(serialNo);
    if (list.length === 0) {
      return;
    }

    try {
      const response =
        await inventorySerialServiceRef.current.resolveDuplicates(
          list,
          list,
          { productId },
        );
      const resolutions = Array.isArray(response)
        ? response
        : Array.isArray(response?.resolutions)
          ? response.resolutions
          : [];

      resolutions.forEach((resolution) => {
        toast.info(
          `Serial ${resolution.submitted} is already assigned. New serial ${resolution.assigned} has been assigned.`,
        );
      });

      if (resolutions.length > 0) {
        onChange({ serialNo: applySerialResolutions(serialNo, resolutions) });
      }
    } catch (err) {
      // Ignore — save-time validation still guards duplicate serials.
    }
  }

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <DenseLabel>
          Serial No(s) <span className="text-red-500">*</span>
        </DenseLabel>
        <label className="flex cursor-pointer items-center gap-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
          <input
            type="checkbox"
            checked={Boolean(serialAuto)}
            disabled={disabled}
            onChange={(event) =>
              onChange({
                serialAuto: event.target.checked,
                serialNo: event.target.checked ? "" : serialNo || "",
              })
            }
            className="h-3 w-3 rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
          />
          Auto-generate
        </label>
      </div>
      {serialAuto ? (
        <p className="rounded-lg border border-dashed border-slate-300 px-2.5 py-2 text-xs text-slate-500 dark:border-slate-600 dark:text-slate-400">
          {units > 0
            ? `${units} serial number(s) will be generated when you save.`
            : "Serial numbers are generated for the passed quantity when you save."}
        </p>
      ) : (
        <>
          <textarea
            rows={2}
            value={serialNo || ""}
            disabled={disabled}
            onChange={(event) => onChange({ serialNo: event.target.value })}
            onBlur={checkDuplicateSerials}
            placeholder="One per line, or comma-separated"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
          />
          <p
            className={`mt-1 text-[10px] tabular-nums ${
              mismatch ? "text-amber-600 dark:text-amber-400" : "text-slate-400"
            }`}
          >
            {count} of {units} entered
          </p>
        </>
      )}
    </div>
  );
}

function DenseLabel({ children }) {
  return (
    <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
      {children}
    </span>
  );
}

// =====================================================================================
// Multi-line sector-first create flow (default for /qc-inspection-create without poItemId)
// =====================================================================================
function QcInspectionMultiLineCreate({ user }) {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const qcInspectionServiceRef = useRef(null);
  const qcParameterServiceRef = useRef(null);
  const purchaseOrderServiceRef = useRef(null);
  const grnServiceRef = useRef(null);
  const productParameterCacheRef = useRef({});

  if (!qcInspectionServiceRef.current)
    qcInspectionServiceRef.current = new QcInspectionService();
  if (!qcParameterServiceRef.current)
    qcParameterServiceRef.current = new QcParameterService();
  if (!purchaseOrderServiceRef.current)
    purchaseOrderServiceRef.current = new PurchaseOrderService();
  if (!grnServiceRef.current) grnServiceRef.current = new GrnService();

  const {
    selectorOptions,
    loading: masterDataLoading,
    error: masterDataError,
  } = useScmMasterData({ scope: "core" });
  const scopedSectorOptions = selectorOptions.sectors || [];

  const accessibleSectorOptions = useMemo(
    () => filterSectorOptionsByAccess(scopedSectorOptions, user),
    [scopedSectorOptions, user],
  );

  const sectorOptions = useMemo(
    () => allSectorsForForms(accessibleSectorOptions),
    [accessibleSectorOptions],
  );


  const [sectorId, setSectorId] = useState("");
  const [poId, setPoId] = useState("");
  const [poRecord, setPoRecord] = useState(null);
  const [poOptions, setPoOptions] = useState([]);
  const [poOptionsLoading, setPoOptionsLoading] = useState(true);
  const [poLoading, setPoLoading] = useState(false);
  const [paramsLoading, setParamsLoading] = useState(false);
  const [challanNo, setChallanNo] = useState("");
  const [previewLotNo, setPreviewLotNo] = useState("");
  const [remarks, setRemarks] = useState("");
  const [lineStates, setLineStates] = useState(() => new Map());
  // Existing QC inspections for the selected PO, keyed by `poItemId` (string).
  // Each entry is the most-recent non-cancelled inspection for that line; consumers read
  // `.status` and `.progressPercent` to render badges / gate the checkbox.
  const [existingInspectionsByLine, setExistingInspectionsByLine] = useState(
    () => new Map(),
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState(false);
  // Warning-only: fires when the selected PO has already met its ordered/
  // scheduled qty. Purely informational — over-delivery QC is allowed, so
  // this never blocks anything, it just tells the user why the PO is
  // flagged before they carry on.
  const [qtyLimitAlert, setQtyLimitAlert] = useState(null);
  // Bumped after a successful submit so the eligible-PO dropdown refetches
  // (a PO that just hit its QC cap should drop out of the list).
  const [poRefreshTick, setPoRefreshTick] = useState(0);

  const derivedCompanyId = useMemo(
    () => getCompanyIdFromSector(scopedSectorOptions, sectorId),
    [scopedSectorOptions, sectorId],
  );

  // Initial PO load — backed by the dedicated /qc-inspections/eligible-pos
  // endpoint which already filters by active status and excludes fully-
  // inspected POs server-side. Each row carries qcStatus = 'in_progress' |
  // 'not_started' so we can decorate the dropdown label.
  useEffect(() => {
    let active = true;

    (async () => {
      setPoOptionsLoading(true);
      try {
        const records = await qcInspectionServiceRef.current.getEligiblePos({
          per_page: 200,
        });
        if (!active) return;
        setPoOptions(Array.isArray(records) ? records : []);
      } catch (err) {
        if (active) {
          setError(
            qcInspectionServiceRef.current.getErrorMessage(
              err,
              "Failed to load eligible purchase orders",
            ),
          );
        }
      } finally {
        if (active) {
          setPoOptionsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [poRefreshTick]);

  // const sectorScopedPos = useMemo(() => {
  //   if (!sectorId) {
  //     return poOptions;
  //   }

  //   return poOptions.filter((record) => {
  //     const recordSectorId = record?.sectorId || record?.sector?.id || null;
  //     if (!recordSectorId) {
  //       return false;
  //     }
  //     return String(recordSectorId) === String(sectorId);
  //   });
  // }, [poOptions, sectorId]);

  // The /qc-inspections/eligible-pos endpoint is *meant* to already exclude
  // POs sitting at "fully_ordered" (order fully placed with the vendor, but
  // nothing received/GRN'd yet - so there's nothing to QC), the same way
  // the legacy single-line flow's client-side status whitelist does. That
  // hasn't held true in practice, so this filters it out defensively too
  // rather than relying solely on the backend.
  const activePoOptions = useMemo(
    () =>
      poOptions.filter(
        (record) =>
          String(record?.status || "").toLowerCase() !== "fully_ordered",
      ),
    [poOptions],
  );

  const sectorScopedPos = useMemo(() => {
    if (!sectorId) return activePoOptions;

    return activePoOptions.filter((record) => {
      const schedules = record?.deliverySchedules || [];

      if (schedules.length === 0) {
        // Single-delivery PO: match on the PO's own sectorId
        const recordSectorId = record?.sectorId || record?.sector?.id;
        return String(recordSectorId) === String(sectorId);
      }

      // Multi-delivery PO: at least one schedule must target this sector
      return schedules.some((s) => String(s.sectorId) === String(sectorId));
    });
  }, [activePoOptions, sectorId]);

  // const sectorScopedPos = useMemo(() => {
  //   if (!sectorId) {
  //     return poOptions;
  //   }

  //   return poOptions
  //     .map((record) => {
  //       const allSchedules = record?.deliverySchedules || [];

  //       // Multi-delivery PO
  //       if (allSchedules.length > 0) {
  //         const matchingSchedules = allSchedules.filter(
  //           (s) => String(s.sectorId) === String(sectorId)
  //         );

  //         return {
  //           ...record,
  //           deliverySchedules: matchingSchedules,
  //         };
  //       }

  //       // Single-delivery PO
  //       const recordSectorId = record?.sectorId || record?.sector?.id;

  //       if (String(recordSectorId) === String(sectorId)) {
  //         return record;
  //       }

  //       return null;
  //     })
  //     .filter(
  //       (record) =>
  //         record &&
  //         (
  //           !record.deliverySchedules || // single delivery
  //           record.deliverySchedules.length > 0 // multi delivery
  //         )
  //     );
  // }, [poOptions, sectorId]);

  // Fallback refetch when the local sector filter yields nothing. The
  // eligible-pos endpoint is server-filtered for active status; we still
  // refresh on demand in case the user changes sector before initial load
  // is done.
  useEffect(() => {
    if (!sectorId || poOptionsLoading) {
      return;
    }
    if (sectorScopedPos.length > 0) {
      return;
    }

    let active = true;
    setPoOptionsLoading(true);

    (async () => {
      try {
        const records = await qcInspectionServiceRef.current.getEligiblePos({
          sectorId,
          per_page: 200,
        });
        if (!active) return;

        setPoOptions((current) => {
          const byId = new Map(
            current.map((entry) => [String(entry.id), entry]),
          );
          (Array.isArray(records) ? records : []).forEach((entry) => {
            byId.set(String(entry.id), entry);
          });
          return Array.from(byId.values());
        });
      } catch (err) {
        if (active) {
          setError(
            qcInspectionServiceRef.current.getErrorMessage(
              err,
              "Failed to refresh POs for sector",
            ),
          );
        }
      } finally {
        if (active) {
          setPoOptionsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [sectorId, sectorScopedPos.length, poOptionsLoading]);

  const poSelectOptions = useMemo(
    () =>
      sectorScopedPos.map((record) => {
        const baseLabel = `${record.poNo || record.code || `PO #${record.id}`} - ${record.vendorName || ""}`;
        const suffix =
          record.qcStatus === "in_progress"
            ? " (in progress)"
            : record.qcStatus === "completed"
              ? " (qty limit reached)"
              : "";
        return { value: String(record.id), label: `${baseLabel}${suffix}` };
      }),
    [sectorScopedPos],
  );

  function handleSectorChange(nextValue) {
    setSectorId(nextValue);
    setPoId("");
    setPoRecord(null);
    setLineStates(new Map());
    setExistingInspectionsByLine(new Map());
    productParameterCacheRef.current = {};
  }

  function handlePoChange(nextValue) {
    setPoId(nextValue);
    setPoRecord(null);
    setLineStates(new Map());
    setExistingInspectionsByLine(new Map());

    const selected = sectorScopedPos.find(
      (record) => String(record.id) === String(nextValue),
    );
    if (selected?.qcStatus === "completed") {
      setQtyLimitAlert(selected);
    }
  }


  const handleReset = () => {
  setSectorId("");
  setPoId("");
  setPoRecord(null);

  setChallanNo("");
  setPreviewLotNo("");
  setRemarks("");

  setLineStates(new Map());
  setExistingInspectionsByLine(new Map());

  setError("");
  setQtyLimitAlert(null);

  productParameterCacheRef.current = {};
};

  // Builds a map of existing inspections keyed by `poItemId:sectorId`.
  // Sector is included in the key so a completed sector-3 inspection for item 101
  // does NOT block or pollute the sector-8 inspection for the same item.
  //
  // A PO item can have MORE THAN ONE qc_inspections row over its lifetime —
  // e.g. a fresh cycle starts once the previous row for this item+sector hits
  // 'received' (see bulkCreateFromPo). Qty already committed by an earlier,
  // now-closed row still counts against the item's cap, so this must SUM
  // passedQty/failedQty across every non-cancelled row in the group, not just
  // read the latest one — otherwise Remaining/Accepted here goes stale (still
  // shows room) while the backend cap check (which does sum across every row)
  // correctly rejects the next chunk, producing a confusing mismatch.
  // Everything else (id, status, progressPercent, chunkLogs, batchNo) still
  // comes from the latest row, since that's the one "Continue" and the badge
  // should point at.
  function buildInspectionMap(records = []) {
    const sorted = [...(records || [])].sort((a, b) =>
      String(b?.created_at || b?.inspectedAt || "").localeCompare(
        String(a?.created_at || a?.inspectedAt || ""),
      ),
    );

    const groups = new Map();
    sorted.forEach((record) => {
      if (!record?.poItemId) return;
      if (record?.status === "cancelled") return;
      const key = `${record.poItemId}:${record.sectorId ?? ""}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(record);
    });

    const next = new Map();
    groups.forEach((groupRecords, key) => {
      const latest = groupRecords[0]; // sorted newest-first above
      const totalPassedQty = groupRecords.reduce(
        (sum, record) => sum + num(record.passedQty),
        0,
      );
      const totalFailedQty = groupRecords.reduce(
        (sum, record) => sum + num(record.failedQty),
        0,
      );
      next.set(key, {
        ...latest,
        passedQty: totalPassedQty,
        failedQty: totalFailedQty,
      });
    });

    return next;
  }

  // load PO record + prefetch parameters per unique product when a PO is picked
  useEffect(() => {
    if (!poId) {
      return;
    }

    let active = true;
    setPoLoading(true);
    setParamsLoading(true);
    setError("");

    (async () => {
      try {
        // Fetch the PO snapshot AND the existing inspections for this PO in parallel so
        // per-line badges (Already complete / In progress / Not started) can render in
        // the same paint as the cards themselves.
        const [record, inspectionsForPo] = await Promise.all([
          purchaseOrderServiceRef.current.getOne(poId),
          qcInspectionServiceRef.current
            .getByPo(poId)
            .catch((inspectionsErr) => {
              console.warn("[QcInspectionForm] getByPo failed", inspectionsErr);
              return [];
            }),
        ]);
        if (!active) return;
        setPoRecord(record);
        setExistingInspectionsByLine(buildInspectionMap(inspectionsForPo));

        const uniqueProductIds = Array.from(
          new Set(
            (record.items || [])
              .map((item) => item?.productId || item?.product?.id)
              .filter(Boolean)
              .map((value) => String(value)),
          ),
        );

        const productFetches = uniqueProductIds.map(async (productKey) => {
          if (productParameterCacheRef.current[productKey]) {
            return;
          }
          try {
            productParameterCacheRef.current[productKey] =
              await qcParameterServiceRef.current.getForProduct(productKey);
          } catch (paramErr) {
            productParameterCacheRef.current[productKey] = [];
            console.warn(
              "[QcInspectionForm] failed to load parameters for product",
              productKey,
              paramErr,
            );
          }
        });

        await Promise.all(productFetches);
        if (!active) return;

        // seed per-line state (unchecked, empty)
        const nextStates = new Map();
        (record.items || []).forEach((item) => {
          const key = String(item.id);
          nextStates.set(key, {
            checked: false,
            passedQty: "",
            failedQty: "",
            notes: "",
            markComplete: false,
            lineResult: "",
            batchNo: "",
            newBatchPerChunk: false,
            serialNo: "",
            serialAuto: false,
            hasSerialTracking: Boolean(item?.product?.hasSerialTracking),
            expiryDate: "",
            warrantyDays: "",
            expiryTouched: false,
            moisture: "",
            fungus: "",
            packagesQty: "",
            packagingType: "",
            packagesWeight: "",
            deductions: [],
            parameterRows: hydrateDetails(
              productParameterCacheRef.current[
                String(item.productId || item?.product?.id || "")
              ] || [],
            ),
          });
        });
        setLineStates(nextStates);
      } catch (err) {
        if (active) {
          setError(
            qcInspectionServiceRef.current.getErrorMessage(
              err,
              "Failed to load purchase order",
            ),
          );
        }
      } finally {
        if (active) {
          setPoLoading(false);
          setParamsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [poId]);

  function updateLineState(poItemId, updater) {
    setLineStates((current) => {
      const next = new Map(current);
      const entry = next.get(String(poItemId)) || {
        checked: false,
        challanQty: "",
        sampleQty: "",
        passedQty: "",
        failedQty: "",
        notes: "",
        markComplete: false,
        lineResult: "",
        newBatchPerChunk: false,
        moisture: "",
        fungus: "",
        packagesQty: "",
        packagingType: "",
        packagesWeight: "",
        deductions: [],
        parameterRows: [],
      };
      const updated =
        typeof updater === "function"
          ? updater(entry)
          : { ...entry, ...updater };
      next.set(String(poItemId), updated);
      return next;
    });
  }

  // Ensures an empty deduction row exists for "moisture"/"fungus" whenever
  // that parameter is currently out of range, and removes it again once
  // back in range — without touching a row's contents while it's present,
  // so it doesn't clobber whatever type/qty the user has already typed in.
  function syncOutOfRangeDeductionRows(deductions, flags) {
    let rows = [...(deductions || [])];
    const has = (src) => rows.some((r) => r.source === src);
    const ensure = (src, on) => {
      if (on && !has(src)) {
        rows = [
          {
            deductionType: "",
            deductionQtyFlat: "",
            deductionQtyPercentage: "",
            source: src,
          },
          ...rows,
        ];
      } else if (!on && has(src)) {
        rows = rows.filter((r) => r.source !== src);
      }
    };
    ensure("moisture", flags.moistureFlag);
    ensure("fungus", flags.fungusFlag);
    return rows;
  }

  function updateParameterRow(poItemId, index, patch) {
    updateLineState(poItemId, (entry) => {
      const parameterRows = entry.parameterRows.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patch } : row,
      );
      // Whenever any parameter row changes, re-check Moisture/Fungus
      // against their max and keep an auto deduction row present for
      // whichever one is currently out of range.
      const moistureRow = parameterRows.find((row) =>
        row.parameterName?.toLowerCase().includes("moisture"),
      );
      const fungusRow = parameterRows.find((row) =>
        row.parameterName?.toLowerCase().includes("fungus"),
      );
      const moistureFlag = isMoistureExceeded(
        moistureRow?.actualValue,
        moistureRow?.maxValue ?? null,
      );
      const fungusFlag = isMoistureExceeded(
        fungusRow?.actualValue,
        fungusRow?.maxValue ?? null,
      );
      return {
        ...entry,
        parameterRows,
        deductions: syncOutOfRangeDeductionRows(entry.deductions, {
          moistureFlag,
          fungusFlag,
        }),
      };
    });
  }

  // Fixed per-bag tare weight (the weight of the empty bag/sack itself) and
  // rough capacity, used to auto-calculate total packaging weight from a
  // bag/sack count. Only relevant when the PO item's price did NOT already
  // account for packaging (withPackaging === false), since then QC has to
  // work out and deduct the packaging's own weight from what was received.
  const PACKAGING_TARE_KG = {
    plastic: { tareKg: 0.1, capacityKg: 50 }, // 100gm tare, ~50kg capacity
    sack: { tareKg: 0.8, capacityKg: 60 }, // 800gm tare, ~60kg capacity
  };

  // Keeps a single auto-managed "packaging" deduction row in sync with
  // packagesQty × per-bag tare weight, without disturbing any deduction
  // rows the user added manually. Removes the row entirely once there's
  // nothing to deduct.
  function syncPackagingDeductionRows(deductions, computedWeight) {
    const rest = (deductions || []).filter((row) => row?.source !== "packaging");
    if (!computedWeight || Number(computedWeight) <= 0) return rest;
    return [
      {
        deductionType: "flat",
        deductionQtyFlat: String(computedWeight),
        deductionQtyPercentage: "",
        source: "packaging",
      },
      ...rest,
    ];
  }

  function recalcPackaging(poItemId, patch) {
    updateLineState(poItemId, (entry) => {
      const packagingType = patch.packagingType ?? entry.packagingType ?? "";
      const passedQtyValue = patch.passedQty ?? entry.passedQty ?? "";
      const capacityKg = PACKAGING_TARE_KG[packagingType]?.capacityKg;
      const tareKg = PACKAGING_TARE_KG[packagingType]?.tareKg;

      // Packages Qty auto-derives from Passed Qty ÷ bag capacity whenever
      // Passed Qty or Packaging Type changes. If the caller is patching
      // packagesQty directly (the user typed into that field themselves),
      // that explicit value wins instead of the derived one — the field
      // stays editable even though it's normally auto-filled.
      const packagesQty =
        patch.packagesQty !== undefined
          ? patch.packagesQty
          : passedQtyValue !== "" && capacityKg
            ? Math.ceil(parseFloat(passedQtyValue) / capacityKg)
            : (entry.packagesQty ?? "");

      const computedWeight =
        patch.packagesWeight !== undefined
          ? patch.packagesWeight === ""
            ? ""
            : +parseFloat(patch.packagesWeight).toFixed(4)
          : packagesQty !== "" && tareKg
            ? +(parseFloat(packagesQty) * tareKg).toFixed(4)
            : "";

      return {
        ...entry,
        ...(patch.passedQty !== undefined ? { passedQty: patch.passedQty } : {}),
        packagingType,
        packagesQty: packagesQty === "" ? "" : String(packagesQty),
        packagesWeight: computedWeight === "" ? "" : String(computedWeight),
        deductions: syncPackagingDeductionRows(entry.deductions, computedWeight),
      };
    });
  }

  const isMoistureExceeded = (moisture, max) => {
    if (moisture == null || moisture === "" || max == null) return false;
    return parseFloat(moisture) > parseFloat(max);
  };

  // Multi-entry deduction helpers — a single raw-material line can now carry
  // more than one deduction (e.g. a flat qty deduction AND a percentage
  // deduction recorded separately), so deductions live as an array on the
  // line state instead of a single {deductionType, ...} triple.
  function addDeductionRow(poItemId) {
    updateLineState(poItemId, (entry) => ({
      ...entry,
      deductions: [
        ...(entry.deductions || []),
        { deductionType: "", deductionQtyFlat: "", deductionQtyPercentage: "" },
      ],
    }));
  }

  function updateDeductionRow(poItemId, index, patch) {
    updateLineState(poItemId, (entry) => ({
      ...entry,
      deductions: (entry.deductions || []).map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patch } : row,
      ),
    }));
  }

  function removeDeductionRow(poItemId, index) {
    updateLineState(poItemId, (entry) => ({
      ...entry,
      deductions: (entry.deductions || []).filter((_, rowIndex) => rowIndex !== index),
    }));
  }

  // Filter PO items to those relevant for the selected sector, and attach
  // `scheduledQtyForSector` so qty caps use delivery-schedule qty, not full PO qty.
  const poItems = useMemo(() => {
    const allItems = poRecord?.items || [];
    if (!sectorId || !poRecord) return allItems;

    const schedules = poRecord?.deliverySchedules || [];

    // No delivery schedules → single-delivery PO: show all items, no qty cap needed
    if (schedules.length === 0) return allItems;

    const sectorSchedules = schedules.filter(
      (s) => String(s.sectorId) === String(sectorId),
    );

    if (sectorSchedules.length === 0) return allItems;

    // Check if schedules are item-level (poItemId set) or header-level (poItemId null)
    const hasItemLevelSchedules = sectorSchedules.some(
      (s) => s.poItemId != null,
    );

    if (!hasItemLevelSchedules) {
      // Header-level schedules apply to all items; attach total scheduled qty
      const totalScheduledQty = sectorSchedules.reduce(
        (sum, s) => sum + (Number(s.scheduledQty) || 0),
        0,
      );
      return allItems.map((item) => ({
        ...item,
        scheduledQtyForSector: totalScheduledQty > 0 ? totalScheduledQty : null,
      }));
    }

    // Item-level schedules: only show items scheduled for this sector
    const scheduledQtyByItemId = new Map();
    sectorSchedules.forEach((s) => {
      if (s.poItemId != null) {
        const prev = scheduledQtyByItemId.get(String(s.poItemId)) || 0;
        scheduledQtyByItemId.set(
          String(s.poItemId),
          prev + (Number(s.scheduledQty) || 0),
        );
      }
    });

    return allItems
      .filter((item) => scheduledQtyByItemId.has(String(item.id)))
      .map((item) => ({
        ...item,
        scheduledQtyForSector:
          scheduledQtyByItemId.get(String(item.id)) ?? null,
      }));
  }, [poRecord, sectorId]);

  const checkedLines = useMemo(() => {
    return poItems
      .map((item) => {
        const state = lineStates.get(String(item.id));
        return state?.checked ? { item, state } : null;
      })
      .filter(Boolean);
  }, [poItems, lineStates]);

  const checkedPoItemIds = useMemo(
    () => checkedLines.map(({ item }) => item.id),
    [checkedLines],
  );

  const trackingPreviewItemIds = useMemo(() => {
    if (checkedPoItemIds.length) {
      return checkedPoItemIds;
    }
    return poItems.map((item) => item.id).filter(Boolean);
  }, [checkedPoItemIds, poItems]);

  useEffect(() => {
    if (!poId || !trackingPreviewItemIds.length) {
      setPreviewLotNo("");
      return undefined;
    }

    let active = true;
    const timer = setTimeout(async () => {
      try {
        const preview = await qcInspectionServiceRef.current.getTrackingPreview(
          {
            poId,
            challanNo: challanNo.trim() || undefined,
            sectorId: sectorId ? Number(sectorId) : undefined,
            poItemIds: trackingPreviewItemIds,
          },
        );
        if (!active) {
          return;
        }
        setPreviewLotNo(preview.lotNo || "");
        setLineStates((current) => {
          const next = new Map(current);
          (preview.lines || []).forEach((line) => {
            const key = String(line.poItemId);
            const entry = next.get(key);
            if (!entry) {
              return;
            }
            next.set(key, {
              ...entry,
              hasSerialTracking:
                Boolean(line.hasSerialTracking) || Boolean(entry.hasSerialTracking),
              // Never clobber a manually typed batch, and never prefill one
              // while "New batch per chunk" is on — that flag means the
              // backend must mint a fresh number on save.
              batchNo:
                entry.batchTouched || entry.newBatchPerChunk
                  ? entry.batchNo
                  : line.batchNo || "",
              warrantyDays:
                line.warrantyDays !== null &&
                typeof line.warrantyDays !== "undefined"
                  ? String(line.warrantyDays)
                  : "",
              expiryDate: entry.expiryTouched
                ? entry.expiryDate
                : line.expiryDate || "",
            });
          });
          return next;
        });
      } catch (previewErr) {
        console.warn("[QcInspectionForm] tracking preview failed", previewErr);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [poId, challanNo, sectorId, trackingPreviewItemIds]);

  const missingParameterProducts = useMemo(() => {
    const seen = new Map();
    poItems.forEach((item) => {
      const productKey = String(item.productId || item?.product?.id || "");
      if (!productKey) return;
      const list = productParameterCacheRef.current[productKey];
      if (Array.isArray(list) && list.length === 0) {
        if (!seen.has(productKey)) {
          seen.set(productKey, {
            id: productKey,
            name: productNameFromItem(item),
          });
        }
      }
    });
    return Array.from(seen.values());
  }, [poItems, lineStates, paramsLoading]);

  function inspectionForItem(item) {
    // Use the same composite key as buildInspectionMap: poItemId + current sectorId
    const key = `${item?.id}:${sectorId ?? ""}`;
    return existingInspectionsByLine.get(key) || null;
  }

  function lineQtys(item) {
    return deriveLineQtys(item, inspectionForItem(item));
  }

  function lineHasFullProgress(item, state) {
    const { remaining } = lineQtys(item);
    const inspectedThisChunk = num(state.passedQty) + num(state.failedQty);
    return remaining > 0 && inspectedThisChunk >= remaining;
  }

  function lineTracksSerial(item, state) {
    return Boolean(item?.product?.hasSerialTracking || state?.hasSerialTracking);
  }

  function lineCanComplete(item, state) {
    return Boolean(state.lineResult) || lineHasFullProgress(item, state);
  }

  const anyLineEligibleToComplete = checkedLines.some(({ item, state }) =>
    lineCanComplete(item, state),
  );
  // QC qty is allowed to exceed ordered qty — no save-button gate needed.
  const anyCheckedLineExceedsRemaining = false;
  function validateBeforeSubmit({ requireCompleteEligible } = {}) {
    if (!sectorId) {
      toast.error("Pick a sector before saving the chunk.");
      return false;
    }
    if (!poId) {
      toast.error("Pick a PO before saving the chunk.");
      return false;
    }
    if (!checkedLines.length) {
      toast.error("Check at least one PO line to record a chunk.");
      return false;
    }

    const anyHasQty = checkedLines.some(
      ({ state }) =>
        Number(state.passedQty || 0) + Number(state.failedQty || 0) > 0,
    );
    if (anyHasQty && !challanNo.trim()) {
      toast.error(
        "Challan number is required when any checked line has a passed/failed quantity.",
      );
      return false;
    }

    let anyChunkDelta = false;
    for (const { item, state } of checkedLines) {
      const passed = num(state.passedQty);
      const failed = num(state.failedQty);
      const inspectedThisChunk = passed + failed;
      const { remaining } = lineQtys(item);
      if (passed < 0 || failed < 0) {
        toast.error(
          `Negative quantities are not allowed for ${productNameFromItem(item)}.`,
        );
        return false;
      }
      // QC can receive more than the ordered/remaining qty — no hard block here.
      if (Math.abs(passed) > 0.0001 || Math.abs(failed) > 0.0001) {
        anyChunkDelta = true;
      }
    }

    if (anyHasQty && !anyChunkDelta) {
      toast.error(
        "No quantity change for this delivery — enter passed/failed qty for this chunk (not the cumulative total).",
      );
      return false;
    }

    // Any line that actually records a qty this chunk must have its mandatory
    // parameters filled in — regardless of whether this save is a partial
    // "save progress" or a "save & complete". Skipping this let QC chunks be
    // saved (and even completed) with required readings left blank.
    for (const { item, state } of checkedLines) {
      const passed = num(state.passedQty);
      const failed = num(state.failedQty);
      if (Math.abs(passed) <= 0.0001 && Math.abs(failed) <= 0.0001) {
        continue;
      }
      const missingMandatory = (state.parameterRows || []).find(
        (row) =>
          row.isMandatory &&
          !(
            row.actualValue !== "" &&
            row.actualValue !== null &&
            typeof row.actualValue !== "undefined"
          ),
      );
      if (missingMandatory) {
        toast.error(
          `${productNameFromItem(item)}: required parameter "${missingMandatory.parameterName}" must be filled before saving.`,
        );
        return false;
      }
    }

    // Serial-tracked products need a serial number for every unit that passes QC this chunk.
    for (const { item, state } of checkedLines) {
      if (!lineTracksSerial(item, state)) {
        continue;
      }
      const serialError = serialEntryError({
        productName: productNameFromItem(item),
        passedQty: state.passedQty,
        serialAuto: state.serialAuto,
        serialNo: state.serialNo,
      });
      if (serialError) {
        toast.error(serialError);
        return false;
      }
    }

    if (requireCompleteEligible) {
      let hasEligible = false;
      for (const { item, state } of checkedLines) {
        if (!lineCanComplete(item, state)) {
          continue;
        }
        hasEligible = true;
      }
      if (!hasEligible) {
        toast.error(
          "None of the checked lines meet the completion threshold yet.",
        );
        return false;
      }
    }

    return true;
  }

  async function refreshPoRecord() {
    if (!poId) return;
    try {
      // Refresh both the PO snapshot (so `pendingQty`/`acceptedQty`/`rejectedQty` update
      // on the per-line cards) AND the existing-inspections map (so the In progress /
      // Already complete badges flip to their new state) without a full page reload.
      const [next, inspectionsForPo] = await Promise.all([
        purchaseOrderServiceRef.current.getOne(poId),
        qcInspectionServiceRef.current.getByPo(poId).catch((inspectionsErr) => {
          console.warn(
            "[QcInspectionForm] getByPo refresh failed",
            inspectionsErr,
          );
          return null;
        }),
      ]);
      setPoRecord(next);
      if (inspectionsForPo) {
        setExistingInspectionsByLine(buildInspectionMap(inspectionsForPo));
      }
      // preserve current line state (qtys, parameter actuals, checked) — only refresh PO item meta
    } catch (err) {
      console.warn(
        "[QcInspectionForm] PO refresh failed after chunk save",
        err,
      );
    }
  }

  // async function submitChunk({ markCompleteEligible }) {
  //   if (
  //     !validateBeforeSubmit({ requireCompleteEligible: markCompleteEligible })
  //   ) {
  //     return;
  //   }
  //   if (!user?.id) {
  //     toast.error("Authenticated user context is missing.");
  //     return;
  //   }

  //   if (markCompleteEligible) {
  //     setCompleting(true);
  //   } else {
  //     setSaving(true);
  //   }

  //   const linesPayload = checkedLines.map(({ item, state }) => {
  //     const prior = inspectionForItem(item);
  //     const priorPassed = num(prior?.passedQty);
  //     const priorFailed = num(prior?.failedQty);
  //     const chunkPassed = state.passedQty === "" ? 0 : Number(state.passedQty);
  //     const chunkFailed = state.failedQty === "" ? 0 : Number(state.failedQty);
  //     const line = {
  //       poItemId: item.id,
  //       passedQty: priorPassed + chunkPassed,
  //       failedQty: priorFailed + chunkFailed,
  //       markComplete: markCompleteEligible
  //         ? lineCanComplete(item, state)
  //         : false,
  //       remarks: state.notes || "",
  //       serialNo: state.serialNo?.trim() || undefined,
  //       expiryDate: state.expiryDate || undefined,
  //       details: (state.parameterRows || []).map((row) => ({
  //         id: row.id || null,
  //         parameterId: row.parameterId,
  //         parameterName: row.parameterName,
  //         unit: row.unit || null,
  //         actualValue: row.actualValue,
  //         remarks: row.remarks,
  //       })),
  //     };
  //     if (
  //       markCompleteEligible &&
  //       lineCanComplete(item, state) &&
  //       state.lineResult
  //     ) {
  //       line.result = state.lineResult;
  //     }
  //     return line;
  //   });

  //   try {
  //     const saved = await qcInspectionServiceRef.current.bulkCreateFromPo(
  //       poId,
  //       {
  //         challanNo: challanNo.trim() || undefined,
  //         remarks: remarks.trim() || undefined,
  //         lines: linesPayload,
  //       },
  //     );

  //     let parentGrn = null;
  //     try {
  //       const sectorIdNumber = Number(sectorId);
  //       parentGrn = await grnServiceRef.current.createFromQc(poId, {
  //         sectorId:
  //           Number.isFinite(sectorIdNumber) && sectorIdNumber > 0
  //             ? sectorIdNumber
  //             : undefined,
  //       });
  //     } catch (reconcileErr) {
  //       console.warn(
  //         "[QcInspectionForm] GRN reconcile after chunk save failed",
  //         reconcileErr,
  //       );
  //     }

  //     await refreshPoRecord();

  //     setLineStates((current) => {
  //       const next = new Map(current);
  //       for (const [key, state] of next.entries()) {
  //         if (state.checked) {
  //           next.set(key, {
  //             ...state,
  //             passedQty: "",
  //             failedQty: "",
  //             batchNo: "",
  //             serialNo: "",
  //             expiryDate: "",
  //           });
  //         }
  //       }
  //       return next;
  //     });
  //     setChallanNo("");

  //     const grnLabel =
  //       parentGrn?.code ||
  //       parentGrn?.grnNo ||
  //       (parentGrn?.id ? `GRN #${parentGrn.id}` : "");
  //     if (markCompleteEligible) {
  //       const completedCount = saved.filter(
  //         (entry) => entry.status === "completed",
  //       ).length;
  //       toast.success(
  //         `Saved ${saved.length} line(s); ${completedCount} marked complete.${grnLabel ? ` ${grnLabel} updated.` : ""} Enter the next delivery chunk below or open GRN index.`,
  //       );
  //     } else {
  //     const summary = challanNo.trim()
  //       ? `Chunk recorded against challan ${challanNo.trim()} for ${saved.length} line(s).`
  //       : `Chunk recorded for ${saved.length} line(s).`;

  //     toast.success(summary);

  //     // FIX: Redirect back to the index view after a successful multi-line save
  //     prefetchNavigate("/qc-inspections", { source: "workflow-action" });
  //     return;
  //   }
  // } catch (err) {
  //     toast.error(
  //       qcInspectionServiceRef.current.getErrorMessage(
  //         err,
  //         "Failed to save QC chunk",
  //       ),
  //     );
  //   } finally {
  //     setSaving(false);
  //     setCompleting(false);
  //   }
  // }

  async function submitChunk({ markCompleteEligible }) {
    // 1. Get the checked rows
    const checkedRows = Array.from(lineStates.entries())
      .filter(([_, state]) => state.checked)
      .map(([poItemId, state]) => {
        const item = poRecord?.items?.find(
          (i) => String(i.id) === String(poItemId),
        );
        return { item, state };
      });

    if (checkedRows.length === 0) {
      toast.warning("Please select at least one item row to inspect.");
      return;
    }

    // Enforces: sector/PO picked, challanNo present when any line has a
    // passed/failed qty, and mandatory parameters filled for any line with
    // a qty delta. This was previously defined but never called, so chunks
    // could be saved without a challan number or required readings.
    if (
      !validateBeforeSubmit({ requireCompleteEligible: markCompleteEligible })
    ) {
      return;
    }

    // const hasCompletedItem = checkedRows.some(({ item }) => {
    const existingInspectionItem = checkedRows.find(({ item }) => {
      const existingInspection = inspectionForItem(item);

      return ["pending", "in_progress", "completed"].includes(
        existingInspection?.status,
      );
    });

    if (existingInspectionItem) {
      const status = inspectionForItem(existingInspectionItem.item)?.status;

      const proceed = window.confirm(
        `QC status is currently "${status}". Do you want to create / inspect more product?`,
      );

      if (!proceed) {
        return;
      }
    }

    if (markCompleteEligible) {
      setCompleting(true);
    } else {
      setSaving(true);
    }

    // 3. Build lines payload
    const linesPayload = checkedRows.map(({ item, state }) => {
      const chunkChallan = state.challanQty === "" ? 0 : Number(state.challanQty);
      const chunkSample = state.sampleQty === "" ? 0 : Number(state.sampleQty);
      const chunkPassed = state.passedQty === "" ? 0 : Number(state.passedQty);
      const chunkFailed = state.failedQty === "" ? 0 : Number(state.failedQty);

      const line = {
        poItemId: item.id,
        sectorId: sectorId ? Number(sectorId) : undefined,
        challanQty: chunkChallan,
        sampleQty: chunkSample, // sampleQty as Challan qty
        passedQty: chunkPassed,
        failedQty: chunkFailed,
        newBatchPerChunk: Boolean(state.newBatchPerChunk),
        markComplete: markCompleteEligible
          ? lineCanComplete(item, state)
          : false,
        remarks: state.notes || "",
        serialNo:
          lineTracksSerial(item, state) && state.serialAuto
            ? undefined
            : state.serialNo?.trim() || undefined,
        serialAuto: lineTracksSerial(item, state) && Boolean(state.serialAuto),
        expiryDate: state.expiryDate || undefined,
        batchNo: (() => {
          // Checked "New batch per chunk" always means "let the backend mint
          // a fresh number" — a typed or preview-refilled value must never
          // be sent, otherwise the checkbox silently does nothing.
          if (state.newBatchPerChunk) {
            return undefined;
          }
          const typed = state.batchNo?.trim();
          if (typed) return typed;
          const existingInspection = inspectionForItem(item);
          // A 'received' inspection is a closed cycle — its batchNo still
          // owns the unique slot and can never be reused on another row.
          if (existingInspection?.status === "received") {
            return undefined;
          }
          return (
            existingInspection?.batchNo ||
            existingInspection?.chunkLogs?.[0]?.batchNo ||
            undefined
          );
        })(),
          details: (() => {
        // Moisture/Fungus are read straight from their own parameter rows now —
        // there's no separate duplicate input to fall out of sync with them.
        const parameterRows = state.parameterRows || [];
        const fungusRow = parameterRows.find((r) =>
          r.parameterName?.toLowerCase().includes("fungus"),
        );

        // Determine the target detail row for raw-material fields and
        // deductions. The moisture row is primary (the backend conventionally
        // stores packaging fields there), but we fall back to the fungus row,
        // then a packaging-named row, then the first row — so the packaging
        // deduction is never silently dropped when the product has no moisture
        // parameter. The `source` field on each deduction entry lets the index
        // page distinguish packaging vs. moisture vs. fungus deductions.
        const moistureRow = parameterRows.find((r) =>
          r.parameterName?.toLowerCase().includes("moisture"),
        );
        const packagingNamedRow = parameterRows.find((r) =>
          r.parameterName?.toLowerCase().includes("packaging"),
        );
        const targetRow =
          moistureRow || fungusRow || packagingNamedRow || parameterRows[0];
        const targetIndex = targetRow
          ? parameterRows.indexOf(targetRow)
          : -1;

        // Build the complete deductions list (with source) once; the target
        // row receives it, all other rows get an empty array.
        const completeDeductions = (state.deductions || [])
          .filter((d) => d.deductionType === "flat" || d.deductionType === "percentage")
          .map((d) => ({
            deductionType: d.deductionType,
            deductionQtyFlat: d.deductionType === "flat" ? (d.deductionQtyFlat === "" ? null : d.deductionQtyFlat ?? null) : null,
            deductionQtyPercentage: d.deductionType === "percentage" ? (d.deductionQtyPercentage === "" ? null : d.deductionQtyPercentage ?? null) : null,
            source: d.source ?? null,
          }));

        return parameterRows.map((row, index) => {
          const isMoistureRow = row.parameterName?.toLowerCase().includes("moisture");
          const isTargetRow = index === targetIndex;
          return {
            id: row.id || null,
            parameterId: row.parameterId,
            parameterName: row.parameterName,
            unit: row.unit || null,
            actualValue: row.actualValue,
            remarks: row.remarks,
            challanQty: chunkChallan,
            sampleQty: chunkSample,
            // Raw-material scalar fields follow the moisture row when it
            // exists; otherwise they ride on the fallback target row so
            // packaging info and deductions are never silently dropped.
            moisture: isMoistureRow ? (row.actualValue ?? null) : null,
            fungus: isTargetRow ? (fungusRow?.actualValue ?? null) : null,
            packagesQty: isTargetRow ? (state.packagesQty === "" ? null : state.packagesQty ?? null) : null,
            packagesWeight: isTargetRow ? (state.packagesWeight === "" ? null : state.packagesWeight ?? null) : null,
            image: isTargetRow ? (state.image ?? null) : null,
            // Send the full deductions array (with source) to the target row
            // only — the index page uses source to label each entry.
            deductions: isTargetRow ? completeDeductions : [],
          };
        });
        })(),
      };

      return line;
    });
    try {
      const saved = await qcInspectionServiceRef.current.bulkCreateFromPo(
        poId,
        {
          sectorId: sectorId ? Number(sectorId) : undefined,
          challanNo: challanNo.trim() || undefined,
          remarks: remarks.trim() || undefined,
          lines: linesPayload,
        },
      );

      // Surface the duplicate-serial resolutions the backend attached
      // to the bulk response (`data.resolutions`): the user is told
      // which typed serials were already registered, and the affected
      // lines are rewritten with the versioned serials that were
      // registered instead.
      const serialResolutions = collectSerialResolutions(saved);

      serialResolutions.forEach((resolution) => {
        toast.info(
          `Serial ${resolution.submitted} is already assigned. New serial ${resolution.assigned} has been assigned.`,
        );
      });

      if (serialResolutions.length > 0) {
        setLineStates((current) => {
          const next = new Map(current);
          checkedRows.forEach(({ item }) => {
            const key = String(item.id);
            const entry = next.get(key);
            if (!entry?.serialNo) {
              return;
            }

            const updatedSerialNo = applySerialResolutions(
              entry.serialNo,
              serialResolutions,
            );
            if (updatedSerialNo !== entry.serialNo) {
              next.set(key, { ...entry, serialNo: updatedSerialNo });
            }
          });
          return next;
        });
      }

      // After a successful save the form goes back to its clean, just-opened
      // state (same as the Reset button) and the eligible-PO dropdown is
      // refetched so a PO that just reached its QC cap drops out. No
      // refreshPoRecord() here — the PO is being deselected anyway.
      if (markCompleteEligible) {
        const completedCount = saved.filter(
          (entry) => entry.status === "completed",
        ).length;
        toast.success(
          `Saved ${saved.length} line(s); ${completedCount} marked complete. Form cleared for the next entry.`,
        );
      } else {
        const summary = challanNo.trim()
          ? `Chunk recorded against challan ${challanNo.trim()} for ${saved.length} line(s). Form cleared for the next entry.`
          : `Chunk recorded for ${saved.length} line(s). Form cleared for the next entry.`;
        toast.success(summary);
      }

      handleReset();
      setPoRefreshTick((tick) => tick + 1);
    } catch (err) {
      toast.error(
        qcInspectionServiceRef.current.getErrorMessage(
          err,
          "Failed to save QC chunk",
        ),
      );
    } finally {
      setSaving(false);
      setCompleting(false);
    }
  }

  const handleSaveProgress = () => submitChunk({ markCompleteEligible: false });
  const handleSaveAndComplete = () =>
    submitChunk({ markCompleteEligible: true });

  const totalCheckedQty = checkedLines.reduce(
    (sum, { state }) =>
      sum + Number(state.passedQty || 0) + Number(state.failedQty || 0),
    0,
  );
  const totalPassed = checkedLines.reduce(
    (sum, { state }) => sum + Number(state.passedQty || 0),
    0,
  );
  const totalFailed = checkedLines.reduce(
    (sum, { state }) => sum + Number(state.failedQty || 0),
    0,
  );

  return (
    <div className="space-y-4 pb-32">
      <ScmPageHeader
        title="New QC Inspection"
        subtitle="Sector-first multi-line QC capture — pick a sector + PO, then process selected lines in a single chunk."
        backLink="/qc-inspections"
      />

      {qtyLimitAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-5 shadow-xl dark:border-amber-500/30 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <Icon
                icon="heroicons:exclamation-triangle"
                className="mt-0.5 h-6 w-6 flex-shrink-0 text-amber-500"
              />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  This PO has already met its ordered qty
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {qtyLimitAlert.poNo || qtyLimitAlert.code || `PO #${qtyLimitAlert.id}`}
                  {" "}has reached its ordered/scheduled quantity for this
                  sector. You can still record QC here — this is treated as
                  an over-delivery — but double check the delivered qty
                  before continuing.
                </p>
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <ScmActionButton
                label="Got it, continue"
                variant="primary"
                onClick={() => setQtyLimitAlert(null)}
              />
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      )}
      {masterDataError && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          {masterDataError}
        </div>
      )}

      <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/60 px-4 py-2 text-xs font-medium shadow-sm dark:border-slate-700/60 dark:bg-slate-900/60">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-2.5 py-1 tabular-nums text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">
          <Icon icon="heroicons:check-circle" className="h-3.5 w-3.5" />{" "}
          {checkedLines.length} / {poItems.length} lines
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 tabular-nums text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200">
          <Icon icon="heroicons:check-badge" className="h-3.5 w-3.5" /> Passed{" "}
          {totalPassed}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 tabular-nums ${totalFailed > 0 ? "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-200" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}
        >
          <Icon icon="heroicons:exclamation-triangle" className="h-3.5 w-3.5" />{" "}
          Failed {totalFailed}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-2.5 py-1 tabular-nums text-sky-700 dark:bg-sky-500/20 dark:text-sky-200">
          <Icon
            icon="heroicons:clipboard-document-check"
            className="h-3.5 w-3.5"
          />{" "}
          Total {totalCheckedQty}
        </span>
        {challanNo.trim() ? (
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200">
            <Icon icon="heroicons:document-text" className="h-3.5 w-3.5" />{" "}
            {challanNo.trim()}
          </span>
        ) : null}
      </section>

      <ScmDetailSection
        title="Inspection Info"
        className="mb-0"
        actions={<WorkflowGuidanceHint />}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <LabelField required>Sector</LabelField>
            <SearchableSelect
              value={sectorId}
              onChange={(event) => handleSectorChange(event.target.value)}
              options={sectorOptions}
              placeholder={
                masterDataLoading ? "Loading sectors..." : "Select sector"
              }
            />
          </div>
          <div className="lg:col-span-3">
            <LabelField required>PO Reference</LabelField>
            <SearchableSelect
              value={poId}
              onChange={(event) => handlePoChange(event.target.value)}
              options={poSelectOptions}
              placeholder={
                !sectorId
                  ? "Pick a sector first"
                  : poOptionsLoading
                    ? "Loading POs..."
                    : "Select PO"
              }
              disabled={!sectorId}
            />
          </div>
          <div className="lg:col-span-2">
            <LabelField>Challan No</LabelField>
            <input
              value={challanNo}
              onChange={(event) => setChallanNo(event.target.value)}
              maxLength={100}
              placeholder="e.g. CH-2026-001 (required once any line has qty)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </div>
          <div className="lg:col-span-2">
            <LabelField>Lot No</LabelField>
            <input
              value={previewLotNo}
              readOnly
              placeholder="Assigned on save"
              className="w-full cursor-not-allowed rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
            />
          </div>
          <div className="lg:col-span-2">
            <LabelField>Remarks (this chunk)</LabelField>
            <input
              value={remarks}
              onChange={(event) => setRemarks(event.target.value)}
              placeholder="Optional remark stored on each inspection"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </div>
        </div>
      </ScmDetailSection>

      {missingParameterProducts.length > 0 && (
        <MissingParametersBanner products={missingParameterProducts} />
      )}

      <ScmDetailSection title="PO Lines" className="mb-0">
        {!poId && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Pick a sector and a PO above to load its lines for inspection.
          </p>
        )}
        {poLoading && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Loading PO lines...
          </p>
        )}
        {poId && !poLoading && poItems.length === 0 && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Selected PO has no inspectable items.
          </p>
        )}

        {poItems.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
              <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="w-10 px-2 py-2"></th>
                  <th className="px-3 py-2 text-left font-semibold">Product</th>
                  <th className="px-3 py-2 text-right font-semibold">
                    Ordered
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    Accepted
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    Rejected
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    Remaining
                  </th>
                  <th className="px-3 py-2 text-left font-semibold">Status</th>
                  <th className="w-10 px-2 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                {poItems.map((item) => {
                  const key = String(item.id);
                  const state = lineStates.get(key) || {
                    checked: false,
                    passedQty: "",
                    failedQty: "",
                    notes: "",
                    markComplete: false,
                    lineResult: "",
                    parameterRows: [],
                  };
                  // Use the same composite key as buildInspectionMap: poItemId:sectorId
                  // Using only `key` (plain poItemId) caused the lookup to always miss,
                  // falling back to PO-level aggregated acceptedQty/rejectedQty which
                  // includes all sectors — making Sector A's completion bleed into Sector B.
                  const inspectionKey = `${item.id}:${sectorId ?? ""}`;
                  const existingInspection = existingInspectionsByLine.get(inspectionKey) ?? null;
                  const {
                    ordered,
                    accepted: alreadyAccepted,
                    rejected: alreadyRejected,
                    remaining,
                  } = deriveLineQtys(item, existingInspection);
                  const existingStatus = existingInspection?.status || null;
                  // Badge display: show "Complete" once the target qty is met
                  // (status 'completed' OR 'received').
                  const isAlreadyComplete =
                    existingStatus === "completed" || existingStatus === "received";
                  const isInProgress =
                    !isAlreadyComplete && existingStatus === "in_progress";
                  // Row locking is qty-driven, not status-driven: a line stays
                  // open for a new/multi QC chunk as long as its committed qty
                  // (accepted + rejected) hasn't reached `ordered` (the sector-
                  // scheduled cap, or full PO item qty with no sector). Over-
                  // delivery is fine right up to that cap — `bulkCreateFromPo`
                  // reopens a 'completed' inspection, or starts a fresh cycle
                  // after 'received', whenever the line is still eligible.
                  // Once `remaining` hits 0 the line is done for good and shows
                  // read-only alongside the other items on this PO.
                  const lineLocked = remaining <= 0;
                  const productId = item?.productId || item?.product?.id || "";
                  const productLabel = productNameFromItem(item);
                  const productHasNoParams =
                    Array.isArray(
                      productParameterCacheRef.current[String(productId)],
                    ) &&
                    productParameterCacheRef.current[String(productId)]
                      .length === 0;
                  const inspectedThisChunk =
                    num(state.passedQty) + num(state.failedQty);
                  // chunkExceedsRemaining removed — QC qty may exceed ordered qty.
                  const eligibleToComplete =
                    !lineLocked && lineCanComplete(item, state);
                  const inProgressPercent = isInProgress
                    ? num(existingInspection?.progressPercent)
                    : 0;

                  return (
                    <React.Fragment key={key}>
                      <tr
                        className={`${state.checked ? "bg-emerald-50/50 dark:bg-emerald-500/5" : "hover:bg-slate-50 dark:hover:bg-slate-800/40"} ${lineLocked ? "opacity-60" : ""}`}
                      >
                        <td className="px-2 py-2 align-middle">
                          <input
                            type="checkbox"
                            checked={state.checked}
                            disabled={lineLocked}
                            onChange={(event) =>
                              updateLineState(key, {
                                checked: event.target.checked,
                              })
                            }
                            className="h-4 w-4 rounded border-slate-400 text-emerald-600 focus:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-800 dark:text-slate-100">
                            {productLabel}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            #{productId || "—"} · UOM {item.uomName || item.uom || "—"}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-200">
                          {ordered.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-emerald-700 dark:text-emerald-300">
                          {alreadyAccepted.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-red-700 dark:text-red-300">
                          {alreadyRejected.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                          {remaining.toLocaleString()}
                        </td>
                        <td className="px-3 py-2">
                          <PoLineStatusPill
                            isAlreadyComplete={isAlreadyComplete}
                            isInProgress={isInProgress}
                            percent={inProgressPercent}
                            onContinue={
                              existingInspection
                                ? () =>
                                    prefetchNavigate(
                                      `/qc-inspection-update/${existingInspection.id}`,
                                      { source: "action-button" },
                                    )
                                : null
                            }
                          />
                        </td>
                        <td className="px-2 py-2 text-right">
                          {!lineLocked && (
                            <button
                              type="button"
                              onClick={() =>
                                updateLineState(key, {
                                  checked: !state.checked,
                                })
                              }
                              aria-label={
                                state.checked ? "Collapse line" : "Expand line"
                              }
                              className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                              <Icon
                                icon={
                                  state.checked
                                    ? "heroicons:chevron-up"
                                    : "heroicons:chevron-down"
                                }
                                className="h-4 w-4"
                              />
                            </button>
                          )}
                        </td>
                      </tr>
                      {state.checked && (
                        <tr className="bg-slate-50/70 dark:bg-slate-900/40">
                          <td></td>
                          <td colSpan={7} className="px-4 py-3">
                            <div className="grid gap-3 lg:grid-cols-[3fr_1fr]">
                              <div className="space-y-3">
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                                  <div>
                                    <DenseLabel>
                                      Challan Qty
                                    </DenseLabel>
                                    <input
                                      type="number"
                                      min="0"
                                      step="any"
                                       value={state.challanQty}
                                      onChange={(event) =>
                                        updateLineState(key, {
                                          challanQty: event.target.value,
                                        })
                                      }
                                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                                    />
                                  </div>
                                  
                                  <div>
                                    <DenseLabel>
                                      Passed Qty
                                    </DenseLabel>
                                    <input
                                      type="number"
                                      min="0"
                                      step="any"
                                      value={state.passedQty}
                                      onChange={(event) =>
                                        recalcPackaging(key, {
                                          passedQty: event.target.value,
                                        })
                                      }
                                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                                    />
                                  </div>
                                  <div>
                                    <DenseLabel>
                                      Failed Qty
                                    </DenseLabel>
                                    <input
                                      type="number"
                                      min="0"
                                      step="any"
                                      value={state.failedQty}
                                      onChange={(event) =>
                                        updateLineState(key, {
                                          failedQty: event.target.value,
                                        })
                                      }
                                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                                    />
                                  </div>
                                  <div>
                                    <DenseLabel>Mark complete</DenseLabel>
                                    <label
                                      className={`flex h-9 items-center gap-2 rounded-lg border bg-white px-3 text-xs font-medium dark:bg-slate-900 ${eligibleToComplete ? "border-slate-300 text-slate-700 dark:border-slate-600 dark:text-slate-200" : "cursor-not-allowed border-slate-200 text-slate-400 dark:border-slate-700 dark:text-slate-500"}`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={state.markComplete}
                                        disabled={!eligibleToComplete}
                                        onChange={(event) =>
                                          updateLineState(key, {
                                            markComplete: event.target.checked,
                                          })
                                        }
                                        className="h-3.5 w-3.5 rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                                      />
                                      <span>Yes</span>
                                    </label>
                                  </div>
                                  <div>
                                    <DenseLabel>Result</DenseLabel>
                                    <div className="flex h-9 w-full items-center rounded-lg border border-slate-200 bg-slate-100 px-2 text-xs font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                                      Auto (from qty)
                                    </div>
                                  </div>
                                  <div>
                                    <div className="mb-1 flex items-center justify-between">
                                      <DenseLabel>Batch No</DenseLabel>
                                      <label className="flex cursor-pointer items-center gap-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                        <input
                                          type="checkbox"
                                          checked={
                                            state.newBatchPerChunk ?? false
                                          }
                                          onChange={(event) =>
                                            updateLineState(key, {
                                              newBatchPerChunk:
                                                event.target.checked,

                                              batchNo: "",
                                              batchTouched: false,
                                            })
                                          }
                                          className="h-3 w-3 rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                                        />
                                        New batch per chunk
                                      </label>
                                    </div>
                                    {(() => {
                                      const existingInspection =
                                        inspectionForItem(item);
                                      const priorBatches = Array.from(
                                        new Set(
                                          (existingInspection?.chunkLogs || [])
                                            .map((chunk) => chunk.batchNo)
                                            .filter(Boolean),
                                        ),
                                      );
                                      // Only hint at reusing a batch from a row
                                      // that's still open — a 'received' row's
                                      // batch is closed and can never be reused
                                      // on another row (unique constraint), so
                                      // hinting it here would be misleading.
                                      const reuseBatch =
                                        !state.newBatchPerChunk &&
                                        existingInspection?.status !== "received"
                                          ? existingInspection?.batchNo ||
                                            priorBatches[0] ||
                                            null
                                          : null;
                                      const datalistId = `batchNo_options_${key}`;
                                      return (
                                        <>
                                          {priorBatches.length > 0 && (
                                            <datalist id={datalistId}>
                                              {priorBatches.map((b) => (
                                                <option key={b} value={b} />
                                              ))}
                                            </datalist>
                                          )}
                                          <input
                                            value={state.batchNo || ""}
                                            onChange={(event) =>
                                              updateLineState(key, {
                                                batchNo: event.target.value,
                                                batchTouched: true,
                                              })
                                            }
                                            list={
                                              priorBatches.length > 0
                                                ? datalistId
                                                : undefined
                                            }
                                            placeholder={
                                              !state.newBatchPerChunk
                                                ? reuseBatch
                                                  ? `Reusing: ${reuseBatch}`
                                                  : "Same batch (auto on first chunk)"
                                                : "Auto-new batch on save"
                                            }
                                            className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-700 focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                                          />
                                        </>
                                      );
                                    })()}
                                  </div>
{lineTracksSerial(item, state) ? (
  <SerialEntry
    serialAuto={state.serialAuto}
    serialNo={state.serialNo}
    passedQty={state.passedQty}
    productId={productId}
    onChange={(patch) => updateLineState(key, patch)}
  />
) : (
                                  <div>
                                    <DenseLabel>Serial No(s)</DenseLabel>
                                    <input
                                      value={state.serialNo || ""}
                                      onChange={(event) =>
                                        updateLineState(key, {
                                          serialNo: event.target.value,
                                        })
                                      }
                                      placeholder="Comma-separated if multiple"
                                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                                    />
                                  </div>
)}
                                  <div>
                                    <DenseLabel>Expiry Date</DenseLabel>
                                    <DatePicker
                                      id={`expiry_date_${key}`}
                                      value={state.expiryDate || ""}
                                      placeholder="DD/MM/YYYY"
                                      onChange={(dateStr) =>
                                        updateLineState(key, {
                                          expiryDate: dateStr,
                                          expiryTouched: true,
                                        })
                                      }
                                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                                    />
                                  </div>
                                  <div>
                                    <DenseLabel>
                                      Warranty Days{" "}
                                      <span className="text-[9px] font-normal normal-case text-slate-400">
                                        (from delivery date)
                                      </span>
                                    </DenseLabel>
                                    <input
                                      value={state.warrantyDays ?? ""}
                                      readOnly
                                      placeholder="—"
                                      title="Warranty counts from PO delivery/expected date. Expiry = delivery date + warranty days."
                                      className="h-9 w-full cursor-not-allowed rounded-lg border border-slate-300 bg-slate-100 px-2.5 text-xs text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                                    />
                                  </div>
                                </div>
                                <div>
                                  <div className="flex items-center justify-between">
                                    <DenseLabel>Line note</DenseLabel>
                                    <span className="text-[10px] tabular-nums text-slate-400">
                                      Remaining: {remaining}
                                    </span>
                                  </div>
                                  <textarea
                                    rows={2}
                                    value={state.notes}
                                    onChange={(event) =>
                                      updateLineState(key, {
                                        notes: event.target.value,
                                      })
                                    }
                                    placeholder="Optional per-line note"
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                                  />
                                </div>
                              </div>

                              <div>
                                {productHasNoParams ? (
                                  <div className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                    No QC parameters configured. Quantity-only
                                    inspection.
                                  </div>
                                ) : (
                                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
                                    <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-700">
                                      <thead className="bg-slate-100 text-[10px] uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                                        <tr>
                                          <th className="px-2 py-1.5 text-left font-semibold">
                                            Parameter
                                          </th>
                                          <th className="px-2 py-1.5 text-left font-semibold">
                                            Range
                                          </th>
                                          <th className="px-2 py-1.5 text-left font-semibold">
                                            Actual
                                          </th>
                                          <th className="px-2 py-1.5 text-left font-semibold">
                                            Note
                                          </th>
                                          <th className="px-2 py-1.5 text-left font-semibold">
                                            Req
                                          </th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
                                        {(state.parameterRows || []).map(
                                          (row, rowIndex) => {
                                            const warning =
                                              evaluateWarning(row);
                                            return (
                                              <tr
                                                key={
                                                  row.id ||
                                                  `${row.parameterId}-${rowIndex}`
                                                }
                                              >
                                                <td className="px-2 py-1.5 font-medium text-slate-700 dark:text-slate-200">
                                                  {row.parameterName}
                                                  {row.unit ? (
                                                    <span className="ml-1 text-[10px] text-slate-400">
                                                      ({row.unit})
                                                    </span>
                                                  ) : null}
                                                </td>
                                                <td className="px-2 py-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                                  {row.tolerance ||
                                                    row.target ||
                                                    "—"}
                                                </td>
                                                <td className="px-2 py-1.5">
                                                  <input
                                                    value={row.actualValue}
                                                    onChange={(event) =>
                                                      updateParameterRow(
                                                        key,
                                                        rowIndex,
                                                        {
                                                          actualValue:
                                                            event.target.value,
                                                        },
                                                      )
                                                    }
                                                    className={`w-full rounded-md border px-2 py-1 text-xs tabular-nums dark:bg-slate-900 dark:text-slate-200 ${warning ? "border-amber-400 bg-amber-50 dark:border-amber-500/60 dark:bg-amber-500/10" : "border-slate-300 bg-white dark:border-slate-600"}`}
                                                  />
                                                  {warning && (
                                                    <p className="mt-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                                      Out of range
                                                    </p>
                                                  )}
                                                </td>
                                                <td className="px-2 py-1.5">
                                                  <input
                                                    value={row.remarks || ""}
                                                    onChange={(event) =>
                                                      updateParameterRow(
                                                        key,
                                                        rowIndex,
                                                        {
                                                          remarks:
                                                            event.target.value,
                                                        },
                                                      )
                                                    }
                                                    placeholder="Optional"
                                                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                                                  />
                                                </td>
                                                <td className="px-2 py-1.5">
                                                  <ParameterRequirementBadge
                                                    isMandatory={
                                                      row.isMandatory
                                                    }
                                                  />
                                                </td>
                                              </tr>
                                            );
                                          },
                                        )}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                      {state.checked && item?.product?.isRawMaterial && (
                        <tr className="bg-amber-50/60 dark:bg-amber-900/10">
                          <td></td>
                          <td colSpan={7} className="px-4 pb-3 pt-0">
                            <div className="rounded border border-amber-200 bg-amber-50 p-3 dark:border-amber-700/40 dark:bg-amber-900/20">
                              <p className="mb-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                                Raw Material — Moisture, Fungus &amp; Deduction
                              </p>
                              {(() => {
                                const moistureParam = (
                                  state.parameterRows || []
                                ).find((row) =>
                                  row.parameterName
                                    ?.toLowerCase()
                                    .includes("moisture"),
                                );
                                const fungusParam = (
                                  state.parameterRows || []
                                ).find((row) =>
                                  row.parameterName
                                    ?.toLowerCase()
                                    .includes("fungus"),
                                );
                                const moistureFlag = isMoistureExceeded(
                                  moistureParam?.actualValue,
                                  moistureParam?.maxValue ?? null,
                                );
                                const fungusFlag = isMoistureExceeded(
                                  fungusParam?.actualValue,
                                  fungusParam?.maxValue ?? null,
                                );
                                const deductionRows = state.deductions || [];
                                // Rows for out-of-range moisture/fungus are now added
                                // automatically (see updateParameterRow) — this just
                                // decides whether to show the explanatory note.
                                const autoRowNote =
                                  moistureFlag && fungusFlag
                                    ? "Moisture and fungus are both out of range — a deduction row was added for each below. Fill in the type and qty."
                                    : moistureFlag
                                      ? "Moisture is out of range — a deduction row was added below. Fill in the type and qty."
                                      : fungusFlag
                                        ? "Fungus is out of range — a deduction row was added below. Fill in the type and qty."
                                        : null;

                                return (
                                  <>
                              <div className="mb-2 grid grid-cols-2 gap-2">
                                <div>
                                  <label className="text-xs text-slate-600 dark:text-slate-400">
                                    Moisture (%){" "}
                                    {moistureFlag && (
                                      <span className="text-red-600 dark:text-red-400">
                                        Out of range
                                      </span>
                                    )}
                                  </label>
                                  <input
                                    type="text"
                                    readOnly
                                    disabled
                                    className="h-8 w-full cursor-not-allowed rounded border border-slate-200 bg-slate-100 px-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                    value={
                                      moistureParam?.actualValue === "" ||
                                      moistureParam?.actualValue == null
                                        ? "—"
                                        : moistureParam.actualValue
                                    }
                                  />
                                  <p className="mt-0.5 text-[10px] text-slate-500">
                                    From the Moisture parameter row above
                                    {moistureParam?.maxValue != null
                                      ? ` (max ${moistureParam.maxValue})`
                                      : ""}
                                    .
                                  </p>
                                </div>
                                <div>
                                  <label className="text-xs text-slate-600 dark:text-slate-400">
                                    Fungus (%){" "}
                                    {fungusFlag && (
                                      <span className="text-red-600 dark:text-red-400">
                                        Out of range
                                      </span>
                                    )}
                                  </label>
                                  <input
                                    type="text"
                                    readOnly
                                    disabled
                                    className="h-8 w-full cursor-not-allowed rounded border border-slate-200 bg-slate-100 px-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                    value={
                                      fungusParam?.actualValue === "" ||
                                      fungusParam?.actualValue == null
                                        ? "—"
                                        : fungusParam.actualValue
                                    }
                                  />
                                  <p className="mt-0.5 text-[10px] text-slate-500">
                                    From the Fungus parameter row above
                                    {fungusParam?.maxValue != null
                                      ? ` (max ${fungusParam.maxValue})`
                                      : ""}
                                    .
                                  </p>
                                </div>
                                {/* <div>
                                  <label className="text-xs text-slate-600 dark:text-slate-400">
                                    Photo
                                  </label>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-600 dark:bg-slate-900"
                                    onChange={(e) =>
                                      updateLineState(key, {
                                        image: e.target.files[0],
                                      })
                                    }
                                  />
                                </div> */}
                              </div>

                              {item?.withPackaging === false && (
                                <div className="mb-2 rounded border border-amber-200/70 bg-white/60 p-2 dark:border-amber-700/30 dark:bg-slate-900/40">
                                  <p className="mb-2 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                    This PO item's price excludes packaging (
                                    withPackaging: false). Packages Qty and
                                    Weight auto-calculate from Passed Qty ÷
                                    bag capacity — edit either field directly
                                    if the actual count/weight differs.
                                  </p>
                                  <div className="grid grid-cols-3 gap-2">
                                    <div>
                                      <label className="text-xs text-slate-600 dark:text-slate-400">
                                        Packaging Type
                                      </label>
                                      <select
                                        className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                                        value={state.packagingType ?? ""}
                                        onChange={(e) =>
                                          recalcPackaging(key, {
                                            packagingType: e.target.value,
                                          })
                                        }
                                      >
                                        <option value="">— Select —</option>
                                        <option value="plastic">
                                          Plastic bag (~50kg, 100gm tare)
                                        </option>
                                        <option value="sack">
                                          Sack bag (~60kg, 800gm tare)
                                        </option>
                                      </select>
                                    </div>
                                    <div>
                                      <label className="text-xs text-slate-600 dark:text-slate-400">
                                        Packages Qty (auto)
                                      </label>
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                                        value={state.packagesQty ?? ""}
                                        onChange={(e) =>
                                          recalcPackaging(key, {
                                            packagesQty: e.target.value,
                                          })
                                        }
                                      />
                                    </div>
                                    <div>
                                      <label className="text-xs text-slate-600 dark:text-slate-400">
                                        Packages Weight (kg, auto)
                                      </label>
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                                        value={state.packagesWeight ?? ""}
                                        onChange={(e) =>
                                          recalcPackaging(key, {
                                            packagesWeight: e.target.value,
                                          })
                                        }
                                      />
                                    </div>
                                  </div>
                                  {state.packagesWeight && (
                                    <p className="mt-1 text-[11px] text-slate-500">
                                      Added to Deductions below as a flat
                                      qty deduction — kept in sync as you
                                      change qty/type.
                                    </p>
                                  )}
                                </div>
                              )}

                              <div className="mt-2">
                                    <div className="mb-1 flex items-center justify-between">
                                      <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                                        Deductions
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() => addDeductionRow(key)}
                                        className="text-xs font-semibold text-amber-700 hover:underline dark:text-amber-300"
                                      >
                                        + Add deduction
                                      </button>
                                    </div>

                                    {autoRowNote && (
                                      <p className="mb-2 text-[11px] text-amber-700 dark:text-amber-300">
                                        {autoRowNote}
                                      </p>
                                    )}

                                    {deductionRows.map((row, dIndex) => {
                                      const isAutoPackaging = row.source === "packaging";
                                      const isAutoMoisture = row.source === "moisture";
                                      const isAutoFungus = row.source === "fungus";
                                      return (
                                      <div
                                        key={dIndex}
                                        className="mb-2 grid grid-cols-3 gap-2 rounded border border-amber-200/70 bg-white/60 p-2 dark:border-amber-700/30 dark:bg-slate-900/40"
                                      >
                                        <div>
                                          <label className="text-xs text-slate-600 dark:text-slate-400">
                                            Deduction Type{" "}
                                            {isAutoPackaging && (
                                              <span className="text-amber-600 dark:text-amber-400">
                                                (auto — packaging)
                                              </span>
                                            )}
                                            {isAutoMoisture && (
                                              <span className="text-amber-600 dark:text-amber-400">
                                                (auto — moisture out of range)
                                              </span>
                                            )}
                                            {isAutoFungus && (
                                              <span className="text-amber-600 dark:text-amber-400">
                                                (auto — fungus out of range)
                                              </span>
                                            )}
                                          </label>
                                          <select
                                            disabled={isAutoPackaging}
                                            className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:disabled:bg-slate-800"
                                            value={row.deductionType ?? ""}
                                            onChange={(e) =>
                                              updateDeductionRow(key, dIndex, {
                                                deductionType: e.target.value,
                                                deductionQtyFlat: "",
                                                deductionQtyPercentage: "",
                                              })
                                            }
                                          >
                                            <option value="">— Select —</option>
                                            <option value="flat">Flat Qty</option>
                                            <option value="percentage">
                                              Percentage
                                            </option>

                                          </select>
                                        </div>

                                        {row.deductionType === "flat" && (
                                          <div>
                                            <label className="text-xs text-slate-600 dark:text-slate-400">
                                              Deduction Qty
                                            </label>
                                            <input
                                              type="number"
                                              step="0.0001"
                                              min="0"
                                              disabled={isAutoPackaging}
                                              className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:disabled:bg-slate-800"
                                              value={row.deductionQtyFlat ?? ""}
                                              onChange={(e) =>
                                                updateDeductionRow(key, dIndex, {
                                                  deductionQtyFlat: e.target.value,
                                                })
                                              }
                                            />
                                          </div>
                                        )}

                                        {row.deductionType === "percentage" && (
                                          <div>
                                            <label className="text-xs text-slate-600 dark:text-slate-400">
                                              Deduction %
                                            </label>
                                            <input
                                              type="number"
                                              step="0.01"
                                              min="0"
                                              max="100"
                                              className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                                              value={
                                                row.deductionQtyPercentage ?? ""
                                              }
                                              onChange={(e) =>
                                                updateDeductionRow(key, dIndex, {
                                                  deductionQtyPercentage:
                                                    e.target.value,
                                                })
                                              }
                                            />
                                            {row.deductionQtyPercentage &&
                                              state.passedQty && (
                                                <p className="mt-1 text-xs text-slate-500">
                                                  ={" "}
                                                  {(
                                                    (parseFloat(
                                                      row.deductionQtyPercentage,
                                                    ) /
                                                      100) *
                                                    parseFloat(state.passedQty)
                                                  ).toFixed(4)}{" "}
                                                  {item.uom || ""}
                                                </p>
                                              )}
                                          </div>
                                        )}

                                        <div className="flex items-end justify-end">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              removeDeductionRow(key, dIndex)
                                            }
                                            className="h-8 rounded border border-red-200 px-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/10"
                                          >
                                            Remove
                                          </button>
                                        </div>
                                      </div>
                                      );
                                    })}
                                  </div>
                                  </>
                                );
                              })()}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </ScmDetailSection>

      <div className="sticky bottom-0 z-20 rounded-2xl border border-slate-200/80 bg-white/95 px-5 py-3.5 shadow-[0_-12px_40px_-12px_rgba(15,23,42,0.25)] backdrop-blur-md dark:border-slate-700/60 dark:bg-slate-900/95">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {checkedLines.length} line(s) selected
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-1 font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">
            {totalCheckedQty} units in this chunk
          </span>
          {challanNo.trim() ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200">
              Challan: {challanNo.trim()}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ScmActionButton
            icon="heroicons:bookmark"
            label={saving ? "Saving..." : "Save progress"}
            variant="secondary"
            onClick={handleSaveProgress}
            disabled={
              saving ||
              completing ||
              !checkedLines.length ||
              anyCheckedLineExceedsRemaining
            }
          />
          <ScmActionButton
            icon="heroicons:check-badge"
            label={completing ? "Completing..." : "Save & complete (selected)"}
            variant="primary"
            onClick={handleSaveAndComplete}
            disabled={
              completing ||
              saving ||
              !anyLineEligibleToComplete ||
              anyCheckedLineExceedsRemaining
            }
          />

           <ScmActionButton
            type="button"
            variant="danger"
             label="Reset"
            onClick={handleReset}
            disabled={saving || completing}
          >
            {/* <Icon icon="heroicons:arrow-path" className="mr-2 h-4 w-4" /> */}
            
          </ScmActionButton>
          <ScmActionButton
            icon="heroicons:x-mark"
            label="Cancel"
            variant="secondary"
            onClick={() => navigate("/qc-inspections")}
          />
        </div>
      </div>
    </div>
  );
}

// =====================================================================================
// Single-line form (used for edit-mode and create + ?poItemId= legacy single-line flow)
// =====================================================================================
function QcInspectionSingleLineForm({ isEdit, id, initialPoId }) {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [form, setForm] = useState({
    poId: "",
    poItemId: "",
    grnId: "",
    grnItemId: "",
    companyId: "",
    sectorId: "",
    receivedQty: 0,
    sampleQty: 0,
    passedQty: 0,
    failedQty: 0,
    inspectedQty: 0,
    progressPercent: 0,
    status: "pending",
    result: "pending",
    remarks: "",
    challanNo: "",
    lotNo: "",
    batchNo: "",
    serialNo: "",
    serialAuto: false,
    hasSerialTracking: false,
    expiryDate: "",
    warrantyDays: "",
    expiryTouched: false,
  });
  // "" = auto (only completes once the PO qty is fully inspected);
  // "early" = close early, accepting what has been received so far.
  const [completionResult, setCompletionResult] = useState("");
  const [grnOptions, setGrnOptions] = useState([]);
  const [grnRecord, setGrnRecord] = useState(null);
  const [poOptions, setPoOptions] = useState([]);
  const [poRecord, setPoRecord] = useState(null);
  const [detailRows, setDetailRows] = useState([]);
  const [chunkLogs, setChunkLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [error, setError] = useState("");
  const [infoSyncing, setInfoSyncing] = useState(false);
  const [parametersSyncing, setParametersSyncing] = useState(false);
  const qcInspectionServiceRef = useRef(null);
  const qcParameterServiceRef = useRef(null);
  const grnServiceRef = useRef(null);
  const purchaseOrderServiceRef = useRef(null);
  const productParameterCacheRef = useRef({});

  if (!qcInspectionServiceRef.current)
    qcInspectionServiceRef.current = new QcInspectionService();
  if (!qcParameterServiceRef.current)
    qcParameterServiceRef.current = new QcParameterService();
  if (!grnServiceRef.current) grnServiceRef.current = new GrnService();
  if (!purchaseOrderServiceRef.current)
    purchaseOrderServiceRef.current = new PurchaseOrderService();

  const selectedItem = useMemo(
    () =>
      grnRecord?.items?.find(
        (item) => Number(item.id) === Number(form.grnItemId),
      ) || null,
    [form.grnItemId, grnRecord],
  );
  const selectedPoItem = useMemo(
    () =>
      poRecord?.items?.find(
        (item) => Number(item.id) === Number(form.poItemId),
      ) || null,
    [form.poItemId, poRecord],
  );
  const warningCount = useMemo(
    () => detailRows.filter((detail) => evaluateWarning(detail)).length,
    [detailRows],
  );
  const grnSelectOptions = useMemo(
    () =>
      grnOptions.map((record) => ({
        value: String(record.id),
        label: `${record.code} - ${record.vendorName}`,
      })),
    [grnOptions],
  );
  const grnLineOptions = useMemo(
    () =>
      (grnRecord?.items || []).map((item) => ({
        value: String(item.id),
        label: `${item.productName} - Qty ${item.receivedQty}`,
      })),
    [grnRecord?.items],
  );
  const poLineOptions = useMemo(
    () =>
      (poRecord?.items || []).map((item) => ({
        value: String(item.id),
        label: `${item.productName} - Qty ${item.quantity}`,
      })),
    [poRecord?.items],
  );
  const poSelectOptions = useMemo(
    () =>
      poOptions.map((record) => {
        const baseLabel = `${record.poNo || record.code || `PO #${record.id}`} - ${record.vendorName || ""}`;
        const suffix =
          record.qcStatus === "in_progress" ? " (in progress)" : "";
        return { value: String(record.id), label: `${baseLabel}${suffix}` };
      }),
    [poOptions],
  );
  const parameterCount = detailRows.length;
  const warningFreeCount = Math.max(parameterCount - warningCount, 0);
  const receivedQtyNumber = Number(form.receivedQty || 0);
  const passedQtyNumber = Number(form.passedQty || 0);
  const failedQtyNumber = Number(form.failedQty || 0);
  const inspectedQtyNumber = passedQtyNumber + failedQtyNumber;
  const progressPercent =
    receivedQtyNumber > 0
      ? Math.min(
          100,
          Math.round((inspectedQtyNumber / receivedQtyNumber) * 100),
        )
      : 0;
  useEffect(() => {
    if (isEdit || !form.poId || !form.poItemId) {
      return undefined;
    }

    let active = true;
    const timer = setTimeout(async () => {
      try {
        const preview = await qcInspectionServiceRef.current.getTrackingPreview(
          {
            poId: form.poId,
            challanNo: form.challanNo?.trim() || undefined,
            poItemIds: [form.poItemId],
          },
        );
        if (!active) {
          return;
        }
        const line = (preview.lines || [])[0] || {};
        setForm((current) => ({
          ...current,
          lotNo: preview.lotNo || "",
          hasSerialTracking:
            Boolean(line.hasSerialTracking) || Boolean(current.hasSerialTracking),
          batchNo: line.batchNo || current.batchNo || "",
          warrantyDays:
            line.warrantyDays !== null &&
            typeof line.warrantyDays !== "undefined"
              ? String(line.warrantyDays)
              : current.warrantyDays,
          expiryDate: current.expiryTouched
            ? current.expiryDate
            : line.expiryDate || current.expiryDate || "",
        }));
      } catch (previewErr) {
        console.warn(
          "[QcInspectionSingleLineForm] tracking preview failed",
          previewErr,
        );
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isEdit, form.poId, form.poItemId, form.challanNo]);

  const qtyError = useMemo(() => {
    if (passedQtyNumber < 0 || failedQtyNumber < 0) {
      return "Passed/Failed quantities cannot be negative.";
    }
    if (receivedQtyNumber > 0 && inspectedQtyNumber > receivedQtyNumber) {
      return `Passed + Failed (${inspectedQtyNumber}) exceeds Received Qty (${receivedQtyNumber}).`;
    }
    return "";
  }, [passedQtyNumber, failedQtyNumber, inspectedQtyNumber, receivedQtyNumber]);
  const qtyValid = !qtyError;
  const isProgressComplete =
    receivedQtyNumber > 0 && inspectedQtyNumber >= receivedQtyNumber;
  const canMarkComplete =
    qtyValid &&
    isEdit &&
    receivedQtyNumber > 0 &&
    (isProgressComplete || completionResult === "early");
  const isCompletedRecord = form.status === "completed";
  const selectedGrnLabel = useMemo(
    () =>
      grnSelectOptions.find(
        (option) => option.value === String(form.grnId || ""),
      )?.label || "No GRN selected",
    [form.grnId, grnSelectOptions],
  );
  const selectedPoLabel = useMemo(
    () => poRecord?.code || (form.poId ? `PO #${form.poId}` : "No PO selected"),
    [form.poId, poRecord],
  );
  const selectedLineLabel = useMemo(() => {
    if (isEdit) {
      return (
        grnLineOptions.find(
          (option) => option.value === String(form.grnItemId || ""),
        )?.label ||
        selectedItem?.productName ||
        "No line selected"
      );
    }
    return (
      poLineOptions.find(
        (option) => option.value === String(form.poItemId || ""),
      )?.label ||
      selectedPoItem?.productName ||
      "No line selected"
    );
  }, [
    form.grnItemId,
    form.poItemId,
    grnLineOptions,
    poLineOptions,
    selectedItem?.productName,
    selectedPoItem?.productName,
    isEdit,
  ]);

  function updateForm(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function resolveCompanyId(record = {}) {
    return record?.company?.id || record?.companyId || "";
  }

  function resolveSectorId(record = {}) {
    return record?.sector?.id || record?.sectorId || "";
  }

  function handleGrnChange(value) {
    setGrnRecord(null);
    setForm((current) => ({
      ...current,
      grnId: value,
      grnItemId: "",
      companyId: "",
      sectorId: "",
      receivedQty: 0,
      sampleQty: 0,
      passedQty: 0,
      failedQty: 0,
    }));
  }

  function handlePoChange(value) {
    setPoRecord(null);
    setForm((current) => ({
      ...current,
      poId: value,
      poItemId: "",
      companyId: "",
      sectorId: "",
      receivedQty: 0,
      sampleQty: 0,
      passedQty: 0,
      failedQty: 0,
    }));
    setDetailRows([]);
  }

  async function loadParametersForProduct(productId, { merge = false } = {}) {
    if (!productId) {
      if (!merge) setDetailRows([]);
      return [];
    }

    const cacheKey = String(productId);
    let parameterList = productParameterCacheRef.current[cacheKey];

    if (!parameterList) {
      parameterList =
        await qcParameterServiceRef.current.getForProduct(productId);
      productParameterCacheRef.current[cacheKey] = parameterList;
    }

    const hydrated = hydrateDetails(parameterList);
    setDetailRows((current) =>
      merge ? mergeDetailRows(hydrated, current) : hydrated,
    );
    return hydrated;
  }

  useEffect(() => {
    let active = true;

    async function loadReferenceData() {
      setLoading(true);
      setError("");

      try {
        const [poResponse, grnResponse] = await Promise.all([
          purchaseOrderServiceRef.current.getAll({ per_page: 100 }),
          isEdit
            ? grnServiceRef.current.getAll({ per_page: 100 })
            : Promise.resolve({ items: [] }),
        ]);

        if (!active) {
          return;
        }

        const availablePos = (poResponse.items || []).filter((record) =>
          ["approved", "sent", "partially_received"].includes(record.status),
        );
        setPoOptions(availablePos);
        if (isEdit) {
          const availableGrns = (grnResponse.items || []).filter((record) =>
            ["pending_qc", "completed", "verified"].includes(record.status),
          );
          setGrnOptions(availableGrns);
        }

        if (isEdit) {
          const record = await qcInspectionServiceRef.current.getOne(id);
          if (!active) {
            return;
          }

          setForm({
            poId: record.poId ? String(record.poId) : "",
            poItemId: record.poItemId ? String(record.poItemId) : "",
            grnId: record.grnId ? String(record.grnId) : "",
            grnItemId: record.grnItemId ? String(record.grnItemId) : "",
            companyId: record.companyId ? String(record.companyId) : "",
            sectorId: record.sectorId ? String(record.sectorId) : "",
            receivedQty: record.receivedQty || 0,
            challanQty: record.challanQty || 0,
            sampleQty: record.sampleQty || 0,
            passedQty: Number(record.passedQty || 0),
            failedQty: Number(record.failedQty || 0),
            inspectedQty: Number(record.inspectedQty || 0),
            progressPercent: Number(record.progressPercent || 0),
            status: record.status || "pending",
            result: record.result || "pending",
            remarks: record.remarks || "",
            challanNo: record.challanNo || "",
            lotNo: record.lotNo || "",
            batchNo: record.batchNo || "",
            serialNo: record.serialNo || "",
            serialAuto: false,
            hasSerialTracking: Boolean(record.hasSerialTracking),
            expiryDate: record.expiryDate || "",
            warrantyDays:
              record.warrantyDays !== null &&
              typeof record.warrantyDays !== "undefined"
                ? String(record.warrantyDays)
                : "",
            expiryTouched: false,
          });
          setDetailRows(hydrateDetails(record.details || []));
          setChunkLogs(Array.isArray(record.chunkLogs) ? record.chunkLogs : []);
          setCompletionResult("");

          if (record.poId) {
            const linkedPo = await purchaseOrderServiceRef.current.getOne(
              record.poId,
            );
            if (active) {
              setPoRecord(linkedPo);
            }
          }

          if (record.grnId) {
            const currentGrn = await grnServiceRef.current.getOne(record.grnId);
            if (active) {
              setGrnRecord(currentGrn);
            }
          }
        }
        if (!isEdit && initialPoId) {
          const po = await purchaseOrderServiceRef.current.getOne(initialPoId);
          if (!active) {
            return;
          }
          setPoRecord(po);
          const firstPoItem = po.items?.[0] || null;
          const companyId = resolveCompanyId(po);
          const sectorId = resolveSectorId(po);
          setForm((current) => ({
            ...current,
            poId: String(po.id),
            poItemId:
              current.poItemId ||
              (firstPoItem?.id ? String(firstPoItem.id) : ""),
            companyId:
              current.companyId || (companyId ? String(companyId) : ""),
            sectorId: current.sectorId || (sectorId ? String(sectorId) : ""),
            receivedQty: current.receivedQty || firstPoItem?.quantity || 0,
            challanQty: current.challanQty || firstPoItem?.quantity || 0,
            sampleQty: current.sampleQty || firstPoItem?.quantity || 0,
          }));

          if (firstPoItem?.productId && active) {
            try {
              await loadParametersForProduct(firstPoItem.productId);
            } catch (paramErr) {
              setError(
                qcInspectionServiceRef.current.getErrorMessage(
                  paramErr,
                  "Failed to load QC parameters for product",
                ),
              );
            }
          }
        }
      } catch (err) {
        if (active) {
          setError(
            qcInspectionServiceRef.current.getErrorMessage(
              err,
              "Failed to load QC form data",
            ),
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadReferenceData();
    return () => {
      active = false;
    };
  }, [id, isEdit, initialPoId]);

  useEffect(() => {
    if (isEdit || !form.poId) {
      return;
    }

    if (poRecord?.id && String(poRecord.id) === String(form.poId)) {
      return;
    }

    let active = true;

    async function loadPo() {
      try {
        const record = await purchaseOrderServiceRef.current.getOne(form.poId);
        if (!active) {
          return;
        }

        setPoRecord(record);
        const firstItem = record.items?.[0] || null;
        const companyId = resolveCompanyId(record);
        const sectorId = resolveSectorId(record);
        setForm((current) => ({
          ...current,
          poItemId:
            current.poItemId || (firstItem?.id ? String(firstItem.id) : ""),
          companyId: current.companyId || (companyId ? String(companyId) : ""),
          sectorId: current.sectorId || (sectorId ? String(sectorId) : ""),
          receivedQty: current.receivedQty || firstItem?.quantity || 0,
          challanQty: current.challanQty || firstItem?.quantity || 0,
          sampleQty: current.sampleQty || firstItem?.quantity || 0,
        }));
      } catch (err) {
        if (active) {
          setError(
            qcInspectionServiceRef.current.getErrorMessage(
              err,
              "Failed to load selected PO",
            ),
          );
        }
      }
    }

    loadPo();
    return () => {
      active = false;
    };
  }, [form.poId, isEdit, poRecord?.id]);

  useEffect(() => {
    if (!form.grnId || isEdit) {
      return;
    }

    let active = true;

    async function loadGrn() {
      try {
        const record = await grnServiceRef.current.getOne(form.grnId);
        if (!active) {
          return;
        }

        setGrnRecord(record);
        const firstItem = record.items?.[0] || null;
        setForm((current) => ({
          ...current,
          grnItemId:
            current.grnItemId || (firstItem?.id ? String(firstItem.id) : ""),
          companyId:
            current.companyId ||
            (record.companyId ? String(record.companyId) : ""),
          sectorId:
            current.sectorId ||
            (record.sectorId ? String(record.sectorId) : ""),
          receivedQty: current.receivedQty || firstItem?.receivedQty || 0,
          challanQty: current.challanQty || firstItem?.quantity || 0,
          sampleQty: current.sampleQty || firstItem?.receivedQty || 0,
        }));
      } catch (err) {
        if (active) {
          setError(
            qcInspectionServiceRef.current.getErrorMessage(
              err,
              "Failed to load selected GRN",
            ),
          );
        }
      }
    }

    loadGrn();
    return () => {
      active = false;
    };
  }, [form.grnId, isEdit]);

  useEffect(() => {
    if (!selectedItem && !selectedPoItem) {
      return;
    }

    setForm((current) => ({
      ...current,
      receivedQty: selectedPoItem
        ? selectedPoItem.quantity || 0
        : selectedItem?.receivedQty || 0,
      sampleQty:
        current.sampleQty ||
        (selectedPoItem
          ? selectedPoItem.quantity || 0
          : selectedItem?.receivedQty || 0),
    }));
  }, [selectedItem, selectedPoItem]);

  useEffect(() => {
    if (isEdit) {
      return;
    }

    const productId = selectedPoItem?.productId || selectedPoItem?.product?.id;
    if (!productId) {
      return;
    }

    let active = true;

    (async () => {
      try {
        const cacheKey = String(productId);
        let parameterList = productParameterCacheRef.current[cacheKey];
        if (!parameterList) {
          parameterList =
            await qcParameterServiceRef.current.getForProduct(productId);
          productParameterCacheRef.current[cacheKey] = parameterList;
        }
        if (!active) return;
        setDetailRows(hydrateDetails(parameterList));
      } catch (err) {
        if (active) {
          setError(
            qcInspectionServiceRef.current.getErrorMessage(
              err,
              "Failed to load QC parameters for product",
            ),
          );
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [selectedPoItem, isEdit]);

  const syncInspectionInfoSection = async () => {
    setInfoSyncing(true);
    setError("");

    try {
      const [poResponse, grnResponse] = await Promise.all([
        purchaseOrderServiceRef.current.getAll({ per_page: 100 }),
        isEdit
          ? grnServiceRef.current.getAll({ per_page: 100 })
          : Promise.resolve({ items: [] }),
      ]);

      const availablePos = (poResponse.items || []).filter((record) =>
        ["approved", "sent", "partially_received"].includes(record.status),
      );
      setPoOptions(availablePos);
      if (isEdit) {
        const availableGrns = (grnResponse.items || []).filter((record) =>
          ["pending_qc", "completed", "verified"].includes(record.status),
        );
        setGrnOptions(availableGrns);
      }

      if (isEdit && form.grnId) {
        const record = await grnServiceRef.current.getOne(form.grnId);
        if (record) {
          setGrnRecord(record);
          const firstItem = record.items?.[0] || null;
          setForm((current) => ({
            ...current,
            grnItemId:
              current.grnItemId || (firstItem?.id ? String(firstItem.id) : ""),
            companyId:
              current.companyId ||
              (record.companyId ? String(record.companyId) : ""),
            sectorId:
              current.sectorId ||
              (record.sectorId ? String(record.sectorId) : ""),
            receivedQty: current.grnItemId
              ? current.receivedQty
              : current.receivedQty || firstItem?.receivedQty || 0,
            challanQty: current.challanQty || firstItem?.quantity || 0,
            sampleQty: current.sampleQty || firstItem?.receivedQty || 0,
          }));
        }
      } else if (!isEdit && form.poId) {
        const record = await purchaseOrderServiceRef.current.getOne(form.poId);
        setPoRecord(record);
        const firstItem = record.items?.[0] || null;
        const companyId = resolveCompanyId(record);
        const sectorId = resolveSectorId(record);
        setForm((current) => ({
          ...current,
          poItemId:
            current.poItemId || (firstItem?.id ? String(firstItem.id) : ""),
          companyId: current.companyId || (companyId ? String(companyId) : ""),
          sectorId: current.sectorId || (sectorId ? String(sectorId) : ""),
          receivedQty: current.receivedQty || firstItem?.quantity || 0,
          challanQty: current.challanQty || firstItem?.quantity || 0,
          sampleQty: current.sampleQty || firstItem?.quantity || 0,
        }));
      }
    } catch (err) {
      setError(
        qcInspectionServiceRef.current.getErrorMessage(
          err,
          "Failed to refresh inspection info",
        ),
      );
    } finally {
      setInfoSyncing(false);
    }
  };

  const syncParameterSection = async () => {
    setParametersSyncing(true);
    setError("");

    try {
      if (isEdit) {
        const record = await qcInspectionServiceRef.current.getOne(id);
        setDetailRows((current) =>
          mergeDetailRows(hydrateDetails(record.details || []), current),
        );
        setChunkLogs(Array.isArray(record.chunkLogs) ? record.chunkLogs : []);
      } else {
        const productId =
          selectedPoItem?.productId || selectedPoItem?.product?.id;
        if (!productId) {
          toast.info(
            "Select a PO line first so we can refresh its product-specific parameters.",
          );
          return;
        }
        const cacheKey = String(productId);
        const parameterList =
          await qcParameterServiceRef.current.getForProduct(productId);
        productParameterCacheRef.current[cacheKey] = parameterList;
        setDetailRows((current) =>
          mergeDetailRows(hydrateDetails(parameterList), current),
        );
      }
    } catch (err) {
      setError(
        qcInspectionServiceRef.current.getErrorMessage(
          err,
          "Failed to refresh parameter checks",
        ),
      );
    } finally {
      setParametersSyncing(false);
    }
  };

  function hydrateFromRecord(record) {
    setForm((current) => ({
      ...current,
      poId: record?.poId ? String(record.poId) : current.poId,
      poItemId: record?.poItemId ? String(record.poItemId) : current.poItemId,
      grnId: record?.grnId ? String(record.grnId) : current.grnId,
      grnItemId: record?.grnItemId
        ? String(record.grnItemId)
        : current.grnItemId,
      companyId: record?.companyId
        ? String(record.companyId)
        : current.companyId,
      sectorId: record?.sectorId ? String(record.sectorId) : current.sectorId,
      receivedQty: Number(record?.receivedQty ?? current.receivedQty ?? 0),
      challanQty: Number(record?.challanQty ?? current.challanQty ?? 0),
      sampleQty: Number(record?.sampleQty ?? current.sampleQty ?? 0),
      passedQty: Number(record?.passedQty ?? 0),
      failedQty: Number(record?.failedQty ?? 0),
      inspectedQty: Number(record?.inspectedQty ?? 0),
      progressPercent: Number(record?.progressPercent ?? 0),
      status: record?.status || current.status,
      result: record?.result || current.result,
      remarks:
        typeof record?.remarks === "string" ? record.remarks : current.remarks,
      challanNo:
        typeof record?.challanNo === "string"
          ? record.challanNo
          : current.challanNo,
      lotNo: record?.lotNo || current.lotNo,
      batchNo: record?.batchNo || current.batchNo,
      // Serials were registered by this save, so a tracked product starts the next entry blank.
      serialNo:
        record?.hasSerialTracking || current.hasSerialTracking
          ? ""
          : record?.serialNo || current.serialNo,
      serialAuto: false,
      hasSerialTracking:
        Boolean(record?.hasSerialTracking) || Boolean(current.hasSerialTracking),
      expiryDate: record?.expiryDate || current.expiryDate,
      warrantyDays:
        record?.warrantyDays !== null &&
        typeof record?.warrantyDays !== "undefined"
          ? String(record.warrantyDays)
          : current.warrantyDays,
    }));
    setDetailRows(hydrateDetails(record?.details || []));
    setChunkLogs(Array.isArray(record?.chunkLogs) ? record.chunkLogs : []);
  }

  async function persistInspection({ markComplete = false } = {}) {
    if (!isEdit && (!form.poId || !form.poItemId)) {
      toast.error("Select a PO line before saving the inspection.");
      return;
    }

    if (!qtyValid) {
      toast.error(qtyError || "Fix Passed/Failed quantities before saving.");
      return;
    }

    if (!isEdit) {
      const resolvedSectorId =
        form.sectorId ||
        (resolveSectorId(poRecord) ? String(resolveSectorId(poRecord)) : "");

      if (!resolvedSectorId) {
        toast.error(
          "Selected PO is missing sector mapping. Refresh PO data or pick another PO before saving.",
        );
        return;
      }
    }

    if (!user?.id) {
      toast.error("Authenticated user context is missing.");
      return;
    }

    const tracksSerialNow = Boolean(
      form.hasSerialTracking || selectedPoItem?.product?.hasSerialTracking,
    );
    if (tracksSerialNow) {
      const serialError = serialEntryError({
        productName:
          selectedPoItem?.product?.productName || form.productName || "This product",
        passedQty: passedQtyNumber,
        serialAuto: form.serialAuto,
        serialNo: form.serialNo,
      });
      if (serialError) {
        toast.error(serialError);
        return;
      }
    }

    const hasQtyThisSave = passedQtyNumber > 0 || failedQtyNumber > 0;

    if (hasQtyThisSave && !String(form.challanNo || "").trim()) {
      toast.error(
        "Challan number is required when passed/failed quantity is entered.",
      );
      return;
    }

    if (hasQtyThisSave) {
      const missingMandatory = (detailRows || []).find(
        (row) =>
          row.isMandatory &&
          !(
            row.actualValue !== "" &&
            row.actualValue !== null &&
            typeof row.actualValue !== "undefined"
          ),
      );
      if (missingMandatory) {
        toast.error(
          `Required parameter "${missingMandatory.parameterName || missingMandatory.name}" must be filled before saving.`,
        );
        return;
      }
    }

    if (markComplete) {
      setCompleting(true);
    } else {
      setSaving(true);
    }

    try {
      let recordId = id;

      if (isEdit) {
        await qcInspectionServiceRef.current.update(id, {
          remarks: form.remarks,
        });
      } else {
        const created = await qcInspectionServiceRef.current.create({
          ...form,
          productId: selectedPoItem?.productId,
          createdBy: user.id,
        });
        recordId = created.id;
      }

      const payloadExtras = {
        passedQty: passedQtyNumber,
        failedQty: failedQtyNumber,
        challanNo: form.challanNo || "",
        serialNo:
          tracksSerialNow && form.serialAuto
            ? undefined
            : form.serialNo?.trim() || undefined,
        serialAuto: tracksSerialNow && form.serialAuto ? true : undefined,
        expiryDate: form.expiryDate || undefined,
      };

      if (markComplete) {
        payloadExtras.markComplete = true;
        // Result itself is computed by the backend; this only signals
        // "close early" for a not-fully-inspected PO line.
        if (completionResult === "early" && !isProgressComplete) {
          payloadExtras.result = "partial_pass";
        }
      }

      const updated = await qcInspectionServiceRef.current.recordResults(
        recordId,
        {
          remarks: form.remarks,
          details: detailRows,
          ...payloadExtras,
        },
      );

      // Surface the duplicate-serial resolutions the backend attached
      // to the record-results response (`data.resolutions`): the user
      // is told which typed serials were already registered, and the
      // form's serial entry is rewritten with the versioned serials
      // that were registered instead.
      const serialResolutions = collectSerialResolutions(updated);

      serialResolutions.forEach((resolution) => {
        toast.info(
          `Serial ${resolution.submitted} is already assigned. New serial ${resolution.assigned} has been assigned.`,
        );
      });

      if (serialResolutions.length > 0) {
        setForm((current) => ({
          ...current,
          serialNo: applySerialResolutions(current.serialNo, serialResolutions),
        }));
      }

      if (markComplete) {
        toast.success(
          `QC inspection completed (${updated?.result || payloadExtras.result}).`,
        );
        prefetchNavigate(`/qc-inspections`, { source: "workflow-action" });
        return;
      }

      hydrateFromRecord(updated);

      if (!isEdit) {
        const pct = Number(updated?.progressPercent ?? progressPercent);
        toast.success(`Progress saved (${pct}%).`);
        prefetchNavigate("/qc-inspections", { source: "workflow-action" });
        return;
      }

      // FIX: Instead of just displaying a toast banner, append a redirect after updating
      const pct = Number(updated?.progressPercent ?? progressPercent);
      if (warningCount > 0) {
        toast.warning(`Progress saved (${pct}%) — warnings remain for review.`);
      } else {
        toast.success(`Progress saved (${pct}%).`);
      }

      prefetchNavigate("/qc-inspections", { source: "workflow-action" });
      return;
    } catch (err) {
      toast.error(
        qcInspectionServiceRef.current.getErrorMessage(
          err,
          "Failed to save QC inspection",
        ),
      );
    } finally {
      setSaving(false);
      setCompleting(false);
    }
  }

  const handleSaveProgress = () => persistInspection({ markComplete: false });
  const handleSaveAndComplete = () => persistInspection({ markComplete: true });

  if (loading) {
    return (
      <div className="py-20 text-center text-slate-500">Loading QC form...</div>
    );
  }

  return (
    <div className="space-y-5 pb-28">
      <ScmPageHeader
        title={
          isEdit
            ? isCompletedRecord
              ? "QC Inspection (Audit)"
              : "Update QC Inspection"
            : "New QC Inspection"
        }
        subtitle={
          isEdit
            ? isCompletedRecord
              ? "Inspection is completed — opened in read-only audit mode."
              : "Continue capturing results — Save progress to keep working, or Save & complete when finished."
            : "Create inspection from PO line before GRN creation (PO -> QC -> GRN)."
        }
        backLink="/qc-inspections"
      />

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      )}

      {isCompletedRecord && (
        <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
          This inspection is <strong>completed</strong> (result:{" "}
          {qcResultLabel(form.result)}).
          Form is locked for view / audit only.
        </div>
      )}

      <QcBlockedBanner
        count={warningCount}
        onResolve={() =>
          toast.info(
            isEdit
              ? "Use the inspection detail screen to resolve live warning logs before completion."
              : "Save the inspection first so warning logs can be created and resolved from the detail screen.",
          )
        }
      />

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
        <div className="flex flex-col gap-5 px-5 py-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
              QC session
            </p>
            <h2 className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">
              {isEdit
                ? "Inspection update in progress"
                : "Create a new inspection session"}
            </h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Keep source context, inspected progress, and warning status
              aligned before saving the inspection result set.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-900/70">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                {isEdit ? "Source GRN" : "Source PO"}
              </p>
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                {isEdit ? selectedGrnLabel : selectedPoLabel}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {selectedLineLabel}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-900/70">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Routing
              </p>
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                Status: {form.status}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Company {form.companyId || "—"} • Sector {form.sectorId || "—"}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-900/70">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Challan
              </p>
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                {form.challanNo || "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isEdit
                  ? "Editable below for the next chunk."
                  : "Capture baseline QC results."}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-[28px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_20px_45px_-28px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-[linear-gradient(145deg,_rgba(15,23,42,0.95),_rgba(30,41,59,0.92))]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="mb-2 truncate text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                Inspected
              </p>
              <h3 className="text-3xl font-black tracking-tight text-slate-900 dark:text-white">
                {progressPercent}%
              </h3>
              <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                {inspectedQtyNumber} of {receivedQtyNumber} units inspected
              </p>
            </div>
            <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-sky-500/15 ring-1 ring-inset ring-white/40 dark:ring-slate-200/10">
              <span className="text-xl text-sky-500">%</span>
            </div>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className={`h-full rounded-full transition-all duration-300 ${progressPercent >= 100 ? "bg-emerald-500" : progressPercent >= 60 ? "bg-sky-500" : "bg-amber-500"}`}
              style={{
                width: `${Math.max(0, Math.min(progressPercent, 100))}%`,
              }}
            />
          </div>
        </div>
        <ScmStatCard
          title="Parameter checks"
          value={parameterCount}
          trendLabel="Rows loaded for measurement capture"
          icon="heroicons:clipboard-document-list"
          iconBg="bg-indigo-500/15"
          iconColor="text-indigo-500"
        />
        <ScmStatCard
          title="Warnings"
          value={warningCount}
          trendLabel={
            warningCount > 0
              ? "Requires review before completion"
              : "All checks currently within range"
          }
          icon="heroicons:exclamation-triangle"
          iconBg={warningCount > 0 ? "bg-amber-500/15" : "bg-emerald-500/15"}
          iconColor={warningCount > 0 ? "text-amber-500" : "text-emerald-500"}
        />
        <ScmStatCard
          title="Clean checks"
          value={warningFreeCount}
          trendLabel={`Out of ${parameterCount} loaded rows`}
          icon="heroicons:check-badge"
          iconBg="bg-emerald-500/15"
          iconColor="text-emerald-500"
        />
        <ScmStatCard
          title="Inspection readiness"
          value={
            isEdit
              ? form.grnId && form.grnItemId
                ? "Ready"
                : "Pending"
              : form.poId && form.poItemId
                ? "Ready"
                : "Pending"
          }
          trendLabel={
            isEdit
              ? form.grnId && form.grnItemId
                ? "Source and line selected"
                : "Select GRN and line to continue"
              : form.poId && form.poItemId
                ? "PO source and line selected"
                : "Select PO and line to continue"
          }
          icon="heroicons:flag"
          iconBg="bg-slate-500/15"
          iconColor="text-slate-500"
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[3fr_1fr]">
        <div className="space-y-5">
          <ScmDetailSection
            title="Inspection Info"
            className="mb-0"
            onSync={syncInspectionInfoSection}
            syncing={infoSyncing}
            syncDisabled={saving}
            syncLabel="Refresh inspection info"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {!isEdit && (
                <div>
                  <LabelField>PO Reference *</LabelField>
                  <SearchableSelect
                    value={form.poId}
                    onChange={(event) => handlePoChange(event.target.value)}
                    options={poSelectOptions}
                    placeholder="Select PO"
                    disabled={Boolean(initialPoId)}
                  />
                </div>
              )}
              {isEdit && (
                <div>
                  <LabelField>GRN Reference *</LabelField>
                  <SearchableSelect
                    value={form.grnId}
                    onChange={(event) => handleGrnChange(event.target.value)}
                    options={grnSelectOptions}
                    placeholder="Select GRN"
                    disabled={isEdit}
                  />
                </div>
              )}
              {isEdit && (
                <div>
                  <LabelField>GRN Line *</LabelField>
                  <SearchableSelect
                    value={form.grnItemId}
                    onChange={(event) =>
                      updateForm("grnItemId", event.target.value)
                    }
                    options={grnLineOptions}
                    placeholder="Select line"
                    disabled={isEdit || !grnRecord?.items?.length}
                  />
                </div>
              )}
              {!isEdit && (
                <div>
                  <LabelField>PO Line *</LabelField>
                  <SearchableSelect
                    value={form.poItemId}
                    onChange={(event) =>
                      updateForm("poItemId", event.target.value)
                    }
                    options={poLineOptions}
                    placeholder="Select PO line"
                    disabled={isEdit || !poRecord?.items?.length}
                  />
                </div>
              )}
              <div>
                <LabelField>Challan No</LabelField>
                <input
                  value={form.challanNo}
                  onChange={(event) =>
                    updateForm("challanNo", event.target.value)
                  }
                  maxLength={100}
                  disabled={isCompletedRecord}
                  placeholder="Latest challan for this inspection"
                  className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 ${isCompletedRecord ? "cursor-not-allowed bg-slate-100 dark:bg-slate-800" : ""}`}
                />
              </div>
              <div>
                <LabelField>Lot No</LabelField>
                <input
                  value={form.lotNo}
                  readOnly
                  placeholder="Assigned on save"
                  className="w-full cursor-not-allowed rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <LabelField>Batch No</LabelField>
                <input
                  value={form.batchNo}
                  readOnly
                  placeholder="Assigned on save"
                  className="w-full cursor-not-allowed rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
{form.hasSerialTracking || selectedPoItem?.product?.hasSerialTracking ? (
  <SerialEntry
    serialAuto={form.serialAuto}
    serialNo={form.serialNo}
    passedQty={passedQtyNumber}
    productId={selectedPoItem?.productId}
    disabled={isCompletedRecord}
    onChange={(patch) => setForm((current) => ({ ...current, ...patch }))}
  />
) : (
              <div>
                <LabelField>Serial No(s)</LabelField>
                <input
                  value={form.serialNo}
                  onChange={(event) =>
                    updateForm("serialNo", event.target.value)
                  }
                  maxLength={500}
                  disabled={isCompletedRecord}
                  placeholder="Comma-separated if multiple"
                  className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 ${isCompletedRecord ? "cursor-not-allowed bg-slate-100 dark:bg-slate-800" : ""}`}
                />
              </div>
)}
              <div>
                <LabelField>Expiry Date</LabelField>
                <DatePicker
                  id="expiry_date_single"
                  value={form.expiryDate || ""}
                  placeholder="DD/MM/YYYY"
                  onChange={(dateStr) =>
                    setForm((current) => ({
                      ...current,
                      expiryDate: dateStr,
                      expiryTouched: true,
                    }))
                  }
                  disabled={isCompletedRecord || isEdit}
                  className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 ${isCompletedRecord || isEdit ? "cursor-not-allowed bg-slate-100 dark:bg-slate-800" : ""}`}
                />
              </div>
              <div>
                <LabelField>Warranty Days</LabelField>
                <input
                  value={form.warrantyDays ?? ""}
                  readOnly
                  placeholder="—"
                  className="w-full cursor-not-allowed rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Received Qty
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.receivedQty}
                  onChange={(event) =>
                    updateForm("receivedQty", event.target.value)
                  }
                  disabled
                  className="w-full rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Passed Qty
                </label>
                <input
                  type="number"
                  min="0"
                  max={receivedQtyNumber || undefined}
                  step="any"
                  value={form.passedQty}
                  onChange={(event) =>
                    updateForm(
                      "passedQty",
                      event.target.value === ""
                        ? 0
                        : Number(event.target.value),
                    )
                  }
                  disabled={isCompletedRecord}
                  className={`w-full rounded-lg border px-3 py-2 text-sm focus:ring-1 dark:bg-slate-900 dark:text-slate-200 ${qtyError ? "border-red-400 focus:border-red-500 focus:ring-red-400" : "border-slate-300 focus:border-green-500 focus:ring-green-500 dark:border-slate-600"}`}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Failed Qty
                </label>
                <input
                  type="number"
                  min="0"
                  max={receivedQtyNumber || undefined}
                  step="any"
                  value={form.failedQty}
                  onChange={(event) =>
                    updateForm(
                      "failedQty",
                      event.target.value === ""
                        ? 0
                        : Number(event.target.value),
                    )
                  }
                  disabled={isCompletedRecord}
                  className={`w-full rounded-lg border px-3 py-2 text-sm focus:ring-1 dark:bg-slate-900 dark:text-slate-200 ${qtyError ? "border-red-400 focus:border-red-500 focus:ring-red-400" : "border-slate-300 focus:border-green-500 focus:ring-green-500 dark:border-slate-600"}`}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Product
                </label>
                <input
                  value={
                    (isEdit
                      ? selectedItem?.productName
                      : selectedPoItem?.productName) || ""
                  }
                  disabled
                  className="w-full rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
            </div>
            {qtyError && (
              <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                {qtyError}
              </p>
            )}

            <div className="mt-4 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60 md:grid-cols-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                  Inspection source
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                  {isEdit
                    ? form.grnId
                      ? "GRN-linked quality checkpoint"
                      : "Select a GRN to continue"
                    : form.poId
                      ? "PO-linked quality checkpoint before GRN"
                      : "Select a PO to continue"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                  Inspected scope
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                  {inspectedQtyNumber} of {receivedQtyNumber} units inspected (
                  {progressPercent}%)
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                  Parameter readiness
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                  {parameterCount} checks loaded for result capture
                </p>
              </div>
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Parameter checks"
            className="mb-0"
            onSync={syncParameterSection}
            syncing={parametersSyncing}
            syncDisabled={saving}
            syncLabel="Refresh parameter checks"
          >
            <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                  Loaded parameters
                </p>
                <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                  {parameterCount}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                  Warnings
                </p>
                <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                  {warningCount}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                  Clean checks
                </p>
                <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                  {warningFreeCount}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                  Inspected
                </p>
                <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                  {progressPercent}%
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
              <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
                <thead className="bg-slate-100 dark:bg-slate-700/50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Parameter
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Target
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Tolerance
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Actual
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      State
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Note
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Required
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
                  {detailRows.map((detail, index) => {
                    const warning = evaluateWarning(detail);

                    return (
                      <tr key={detail.id || `${detail.parameterId}-${index}`}>
                        <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200">
                          {detail.parameterName}
                        </td>
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                          {detail.target}
                        </td>
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                          {detail.tolerance}
                        </td>
                        <td className="px-4 py-3">
                          <input
                            value={detail.actualValue}
                            disabled={isCompletedRecord}
                            jsxonChange={(event) => {
                              updateParameterRow(key, rowIndex, {
                                actualValue: event.target.value,
                              });

                              if (
                                row.parameterName
                                  ?.toLowerCase()
                                  .includes("moisture")
                              ) {
                                updateLineState(key, {
                                  moisture: event.target.value,
                                });
                              }
                            }}
                            className={`w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-900 dark:text-slate-200 ${warning ? "border-amber-400 bg-amber-50 dark:border-amber-500/60 dark:bg-amber-500/10" : "border-slate-300 bg-white dark:border-slate-600"} ${isCompletedRecord ? "cursor-not-allowed bg-slate-100 dark:bg-slate-800" : ""}`}
                          />
                        </td>
                        <td className="px-4 py-3">
                          {warning ? (
                            <WarningBadge label="Warning" />
                          ) : (
                            <WarningBadge label="Pass" tone="accepted" />
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <input
                            value={detail.remarks}
                            disabled={isCompletedRecord}
                            onChange={(event) =>
                              setDetailRows((current) =>
                                current.map((entry, rowIndex) =>
                                  rowIndex === index
                                    ? { ...entry, remarks: event.target.value }
                                    : entry,
                                ),
                              )
                            }
                            placeholder="Optional note"
                            className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 ${isCompletedRecord ? "cursor-not-allowed bg-slate-100 dark:bg-slate-800" : ""}`}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <ParameterRequirementBadge
                            isMandatory={detail.isMandatory}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ScmDetailSection>

          {isEdit && (
            <ScmDetailSection title="Chunk history" className="mb-0">
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                Append-only audit of every chunk recorded against this
                inspection (most recent first).
              </p>
              <ChunkHistoryPanel
                entries={[...chunkLogs].sort((a, b) =>
                  String(b.recordedAt || "").localeCompare(
                    String(a.recordedAt || ""),
                  ),
                )}
              />
            </ScmDetailSection>
          )}
        </div>

        <div className="space-y-5">
          <ScmDetailSection title="Inspection Notes" className="mb-0">
            <textarea
              value={form.remarks}
              disabled={isCompletedRecord}
              onChange={(event) => updateForm("remarks", event.target.value)}
              rows={6}
              className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 ${isCompletedRecord ? "cursor-not-allowed bg-slate-100 dark:bg-slate-800" : ""}`}
              placeholder="Inspection notes, warning context, or observations..."
            />
          </ScmDetailSection>

          <section className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
              Workflow guidance
            </p>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
              <li>- Refresh inspection info when source records change.</li>
              <li>
                - Refresh parameter checks to pull latest limits while
                preserving entered measurements.
              </li>
              <li>
                - Save inspection before resolving warning logs from details
                workflow.
              </li>
              <li>
                - Update Challan No before each Save progress click to record
                the chunk source.
              </li>
            </ul>
          </section>
        </div>
      </div>

      <div className="sticky bottom-0 z-20 rounded-2xl border border-slate-200/80 bg-white/95 px-5 py-3.5 shadow-[0_-12px_40px_-12px_rgba(15,23,42,0.25)] backdrop-blur-md dark:border-slate-700/60 dark:bg-slate-900/95">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {parameterCount} parameters
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${warningCount > 0 ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200"}`}
          >
            {warningCount} warnings
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-1 font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">
            {progressPercent}% inspected
          </span>
          {qtyError && (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-1 font-semibold text-red-700 dark:bg-red-500/20 dark:text-red-200">
              {qtyError}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ScmActionButton
            icon="heroicons:bookmark"
            label={saving ? "Saving..." : "Save progress"}
            variant="secondary"
            onClick={handleSaveProgress}
            disabled={saving || completing || !qtyValid || isCompletedRecord}
          />
          {isEdit && (
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Complete as
              </label>
              <select
                value={completionResult}
                onChange={(event) => setCompletionResult(event.target.value)}
                disabled={completing || isCompletedRecord}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="">Auto (when fully inspected)</option>
                <option value="early">Close early</option>
              </select>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Result: {qcResultLabel(form.result)}
              </span>
            </div>
          )}
          <ScmActionButton
            icon="heroicons:check-badge"
            label={completing ? "Completing..." : "Save & complete"}
            variant="primary"
            onClick={handleSaveAndComplete}
            disabled={
              completing || saving || !canMarkComplete || isCompletedRecord
            }
          />
          <ScmActionButton
            icon="heroicons:x-mark"
            label="Cancel"
            variant="secondary"
            onClick={() =>
              prefetchNavigate(
                isEdit ? `/qc-inspection-details/${id}` : "/qc-inspections",
                { source: "action-button" },
              )
            }
          />
        </div>
      </div>
    </div>
  );
}

// =====================================================================================
// Top-level wrapper: pick flow based on isEdit + ?poItemId query
// =====================================================================================
export default function QcInspectionForm() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { user } = useSelector((state) => state.auth);
  const isEdit = Boolean(id);
  // Either ?poItemId= or ?poId= forces the legacy single-line flow (PO-specific create link).
  const queryPoItemId = searchParams.get("poItemId") || "";
  const queryPoId = searchParams.get("poId") || "";
  const forceSingleLine = Boolean(queryPoItemId || queryPoId);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.qcInspection.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.qcInspection.update],
    user?.permissions || [],
  );

 const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  // Default the sidebar to collapsed when landing on Recheck, and restore
  // whatever it was before once the user navigates away from this page.
  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  
  const canAccessForm = isEdit ? canUpdate : canCreate;

  if (!canAccessForm) {
    return (
      <div className="mb-4">
        <ScmAccessScopeNotice
          title="QC inspection action not allowed"
          message={
            isEdit
              ? "This account does not have QC-inspection update permission, so the live form is unavailable."
              : "This account does not have QC-inspection create permission, so the live form is unavailable."
          }
        />
      </div>
    );
  }

  if (!isEdit && !forceSingleLine) {
    return <QcInspectionMultiLineCreate user={user} />;
  }

  return (
    <QcInspectionSingleLineForm
      isEdit={isEdit}
      id={id}
      initialPoId={queryPoId}
    />
  );
}