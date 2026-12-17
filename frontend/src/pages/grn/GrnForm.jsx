import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Icon } from "@iconify/react";
import { ScmAccessScopeNotice, ScmPageHeader } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { LabelField,InputField, SearchableSelect } from "@/components/ui/FromField";
import { normalizeUomFromApi } from "@/utils/uomUtils";
import { toast } from "react-toastify";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import PurchaseOrderService from "@/services/PurchaseOrderService";
import GrnService from "@/services/GrnService";
import QcInspectionService from "@/services/QcInspectionService";
import TransportService from "@/services/TransportService";
import EmployeeService from "@/services/EmployeeService";
import SalesService from "@/services/SalesService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";
import { useGlobalData } from '@/context/GlobalDataContext'; 
import { useStockAlertConfigGate } from "@/components/scm/StockAlertConfigPromptModal";
import { todayDate, addDaysToDateOnly } from "@/utils/dateOnly";
import {
  resolveAccessibleSectorIdSet,
  sectorIdIsAllowed,
} from "@/utils/scmSectorAccess";

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */


function todayIso() {
  return todayDate();
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function computeDefaultExpiry(po, poItem) {
  const warrantyDays = poItem?.warrantyDays;
  const poDate = po?.poDate || po?.orderDate;
  if (warrantyDays === null || typeof warrantyDays === "undefined" || warrantyDays === "" || !poDate) {
    return "";
  }
  return addDaysToDateOnly(poDate, warrantyDays);
}

// QC outcomes feed PO eligibility for QC-first GRN creation. The backend uses
// the latest passed/waived completed inspection per PO line, so we group by
// poId and surface a stable preview list per PO.
function buildPoEligibilityList(passedInspections = []) {
  const grouped = new Map();

  for (const inspection of passedInspections) {
    const poId = inspection?.poId;
    if (!poId) continue;

    const existing = grouped.get(String(poId)) || {
      poId: String(poId),
      poRef: inspection?.poRef || "",
      inspections: [],
      passedQty: 0,
      failedQty: 0,
      receivedQty: 0,
      latestInspectedAt: "",
    };

    existing.inspections.push(inspection);
    existing.passedQty += toNumber(inspection?.passedQty, 0);
    existing.failedQty += toNumber(inspection?.failedQty, 0);
    existing.receivedQty += toNumber(inspection?.receivedQty || inspection?.sampleQty, 0);
    if (inspection?.poRef && !existing.poRef) {
      existing.poRef = inspection.poRef;
    }
    if (inspection?.inspectedAt && inspection.inspectedAt > existing.latestInspectedAt) {
      existing.latestInspectedAt = inspection.inspectedAt;
    }

    grouped.set(String(poId), existing);
  }

  return Array.from(grouped.values()).sort((a, b) => {
    if (b.latestInspectedAt && a.latestInspectedAt) {
      return b.latestInspectedAt.localeCompare(a.latestInspectedAt);
    }
    return Number(b.poId) - Number(a.poId);
  });
}

// Build the create-time preview of GRN line items derived from PO + the
// latest passed/waived QC inspection per PO line. This mirrors the backend's
// createFromQcOutcome behavior so the UI shows what will actually be persisted.
//
// One row per PENDING QC CHUNK, not one aggregated row per PO item: the
// backend (createFromQcOutcome) creates a separate chunk GRN — with its own
// prorated unload bill — for every not-yet-GRN'd QcChunkLog under the
// inspection. Showing only the aggregated total here hid that split (and the
// per-chunk labour cost) until after the GRN was already created. Falls back
// to a single aggregated row when an inspection has no chunkLogs data (older
// inspections created before chunk-level tracking).
function buildLinePreview(po, passedInspections = [], rejectedByPoItem = {}) {
  if (!po) return [];

  const inspectionsByPoItem = new Map();
  for (const inspection of passedInspections) {
    const key = inspection?.poItemId ? String(inspection.poItemId) : "";
    if (!key) continue;
    // Prefer the most recent inspection (we already sort by id desc upstream).
    if (!inspectionsByPoItem.has(key)) {
      inspectionsByPoItem.set(key, inspection);
    }
  }

  const rows = [];

  for (const poItem of po.items || []) {
    const key = poItem?.id ? String(poItem.id) : "";
    const inspection = inspectionsByPoItem.get(key);
    if (!inspection) continue;

    const orderedQty = toNumber(poItem?.quantity, 0);
    const qcDetails = Array.isArray(inspection?.details) ? inspection.details : [];
    const expiryDate = inspection?.expiryDate || computeDefaultExpiry(po, poItem);
    const warrantyDays =
      inspection?.warrantyDays ??
      poItem?.warrantyDays ??
      inspection?.purchaseOrderItem?.warrantyDays ??
      "";
    const shared = {
      productId: poItem?.product?.id ? String(poItem.product.id) : String(poItem?.productId || ""),
      productName: poItem?.productName || poItem?.product?.productName || poItem?.product?.name || "-",
      uomId: poItem?.uomId || poItem?.unit?.id || poItem?.product?.unitId || null,
      uomName: poItem?.unit?.name || poItem?.product?.unit?.name || "", // for display only
      unitPrice: toNumber(poItem?.unitPrice, 0),
      orderedQty,
      inspectionNo: inspection?.code || inspection?.inspectionNo || "",
      inspectionResult: inspection?.result || "",
      qcDetails,
      expiryDate,
      warrantyDays,
    };

    // Chunks already linked to a GRN are done — only pending ones are still
    // eligible for this create action, mirroring the backend's
    // whereDoesntHave('grn') filter.
    const pendingChunks = (Array.isArray(inspection?.chunkLogs) ? inspection.chunkLogs : []).filter(
      (log) => !log?.grnId && !log?.grn,
    );

    if (pendingChunks.length === 0) {
      // Fallback: no chunk-level data available, show the old aggregated row.
      const receivedQty = toNumber(inspection?.receivedQty ?? inspection?.sampleQty ?? orderedQty, 0);
      const acceptedQty = toNumber(inspection?.passedQty, 0);
      const rejectedQty = toNumber(rejectedByPoItem[key], 0);
      const pendingQcQty = Math.max(receivedQty - (acceptedQty + rejectedQty), 0);
      rows.push({
        ...shared,
        rowKey: key,
        poItemId: key,
        chunkLogId: null,
        receivedQty,
        acceptedQty,
        rejectedQty,
        pendingQcQty,
        // No chunk-level data on this fallback path — the inspection's own
        // challanQty/challanNo fields are the only source available.
        challanQty: toNumber(inspection?.challanQty, 0),
        challanNo: inspection?.challanNo || "",
      });
      continue;
    }

    for (const log of pendingChunks) {
      const passedDelta = Math.max(0, toNumber(log?.passedQtyDelta, 0));
      const failedDelta = Math.max(0, toNumber(log?.failedQtyDelta, 0));
      const receivedQty = passedDelta + failedDelta;
      rows.push({
        ...shared,
        rowKey: `${key}::${log.id}`,
        poItemId: key,
        chunkLogId: log.id,
        recordedAt: log?.recordedAt || "",
        receivedQty,
        acceptedQty: passedDelta,
        rejectedQty: failedDelta,
        pendingQcQty: Math.max(receivedQty - (passedDelta + failedDelta), 0),
        // Each chunk carries its own challan qty/no — this is what
        // QcService::recordResults actually persisted onto this chunk row.
        challanQty: toNumber(log?.challanQty, 0),
        challanNo: log?.challanNo || "",
      });
    }
  }

  return rows;
}

// Maps the `source` discriminator on a deduction entry to a human-readable
// reason label. The source is set by the create page when a deduction is
// auto-generated for a specific reading (packaging weight, moisture excess,
// fungus excess) vs. a manual entry.
const DEDUCTION_SOURCE_LABEL = {
  packaging: "Package",
  moisture: "Moisture",
  fungus: "Fungus",
};

// Labels a deduction entry by checking the `source` field first (authoritative
// when present), then falls back to amount-matching against the detail's own
// moisture/fungus/packagesWeight values for legacy records saved before
// `source` was persisted.
function labelDeductionReason(entry, detail) {
  if (entry?.source && DEDUCTION_SOURCE_LABEL[entry.source]) {
    return DEDUCTION_SOURCE_LABEL[entry.source];
  }
  const amount =
    entry?.deductionType === "percentage" ? entry?.deductionQtyPercentage : entry?.deductionQtyFlat;
  const amountNum =
    amount !== null && typeof amount !== "undefined" && amount !== "" ? Number(amount) : null;

  const candidates = [
    { label: "Package", value: detail?.packagesWeight },
    { label: "Fungus", value: detail?.fungus },
    { label: "Moisture", value: detail?.moisture },
  ];

  if (amountNum !== null && Number.isFinite(amountNum)) {
    const match = candidates.find((c) => {
      const cv = c.value !== null && typeof c.value !== "undefined" && c.value !== "" ? Number(c.value) : null;
      return cv !== null && Number.isFinite(cv) && Math.abs(cv - amountNum) < 0.005;
    });
    if (match) return match.label;
  }

  // Percentage deductions with no exact value match are conventionally the
  // moisture-excess charge — it's the only percentage-based reading here.
  if (entry?.deductionType === "percentage") return "Moisture";

  return detail?.parameterName || detail?.name || "Deduction";
}

// Flattens every deduction entry across a set of QC detail rows into a
// labeled, display-ready list.
function collectDeductionEntries(details = []) {
  const entries = [];

  (details || []).forEach((detail) => {
    const list = Array.isArray(detail?.deductions) ? detail.deductions : [];
    list.forEach((d) => {
      const flat = d?.deductionQtyFlat;
      const pct = d?.deductionQtyPercentage;
      const hasFlat = flat !== null && typeof flat !== "undefined" && flat !== "";
      const hasPct = pct !== null && typeof pct !== "undefined" && pct !== "";
      if (!hasFlat && !hasPct) return;

      entries.push({
        source: d?.source ?? null,
        parameterName: labelDeductionReason(d, detail),
        type: d?.deductionType || (hasPct ? "percentage" : "flat"),
        flat: hasFlat ? Number(flat) : null,
        pct: hasPct ? Number(pct) : null,
      });
    });
  });

  return entries;
}

// Packaging (qty/weight) is recorded per raw-material line, not per
// parameter, so every detail row on the same inspection carries the same
// values — just take the first non-empty one.
function summarizePackaging(details = []) {
  let packagesQty = null;
  let packagesWeight = null;

  for (const detail of details || []) {
    if (packagesQty === null && detail?.packagesQty !== "" && detail?.packagesQty != null) {
      packagesQty = detail.packagesQty;
    }
    if (packagesWeight === null && detail?.packagesWeight !== "" && detail?.packagesWeight != null) {
      packagesWeight = detail.packagesWeight;
    }
  }

  return { packagesQty, packagesWeight };
}

// Read-only "N pcs · N kg" summary for a packaging cell.
function formatPackaging({ packagesQty, packagesWeight }) {
  const parts = [];
  if (packagesQty !== null && packagesQty !== "") parts.push(`${packagesQty} pcs`);
  if (packagesWeight !== null && packagesWeight !== "") parts.push(`${packagesWeight} kg`);
  return parts.length ? parts.join(" · ") : "—";
}

// Shared read-only deductions cell: every entry listed directly in the
// column (label + amount), stacked — no hover/tooltip required to read them.
// Returns "—" when there's nothing to show.
function DeductionsCell({ details }) {
  const entries = collectDeductionEntries(details);
  if (entries.length === 0) {
    return <span className="text-slate-400">—</span>;
  }

  return (
    <div className="space-y-0.5 text-left text-xs">
      {entries.map((d, i) => (
        <div key={i} className="whitespace-nowrap">
          <span className="font-semibold text-amber-700 dark:text-amber-300">{d.parameterName}</span>
          {": "}
          <span className="text-slate-700 dark:text-slate-300">
            {d.type === "percentage" ? `${d.pct}%` : `${d.flat} qty`}
          </span>
        </div>
      ))}
    </div>
  );
}

function loadPassedQcInspectionsFactory(qcInspectionService) {
  return async function loadPassedQcInspections() {
    const response = await qcInspectionService.getAll({ limit: 200, status: ["in_progress","completed"] });
    return (response.items || []).filter((record) =>
      ["passed", "waived", "partial", "fully_pass", "partial_pass", "pass_with_deduct", "pass_with_reject"].includes(String(record.result || "").toLowerCase()),
    );
  };
}

/* ------------------------------------------------------------------ */
/* Mode dispatcher                                                     */
/* ------------------------------------------------------------------ */

export default function GrnForm() {
  const { id } = useParams();
  if (id) {
    return <GrnEditForm grnId={id} />;
  }
  return <GrnCreateForm />;
}

/* ------------------------------------------------------------------ */
/* Create mode (rebuilt)                                               */
/* ------------------------------------------------------------------ */

function GrnCreateForm() {
  const [searchParams] = useSearchParams();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [sectorId, setSectorId] = useState("");
  const [sectorsList, setSectorsList] = useState([]);
  const [qcSummary, setQcSummary] = useState({ passedCount: 0, failedCount: 0, total: 0, inspections: [] });
  const [loadingContext, setLoadingContext] = useState(false);
  const [rejectedByPoItem, setRejectedByPoItem] = useState({});


  const purchaseOrderServiceRef = useRef(null);
  const grnServiceRef = useRef(null);
  const qcInspectionServiceRef = useRef(null);
  const transportServiceRef = useRef(null);
  const salesServiceRef = useRef(null);
  const employeeServiceRef = useRef(null);

  if (!purchaseOrderServiceRef.current) purchaseOrderServiceRef.current = new PurchaseOrderService();
  if (!grnServiceRef.current) grnServiceRef.current = new GrnService();
  if (!qcInspectionServiceRef.current) qcInspectionServiceRef.current = new QcInspectionService();
  if (!transportServiceRef.current) transportServiceRef.current = new TransportService();
  if (!salesServiceRef.current) salesServiceRef.current = new SalesService();
  if (!employeeServiceRef.current) employeeServiceRef.current = new EmployeeService();

  const purchaseOrderService = purchaseOrderServiceRef.current;
  const grnService = grnServiceRef.current;
  const qcInspectionService = qcInspectionServiceRef.current;
  const transportService = transportServiceRef.current;
  const salesService = salesServiceRef.current;
  const employeeService = employeeServiceRef.current;

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.grn.create],
    user?.permissions || [],
  );



  const [passedInspections, setPassedInspections] = useState([]);
  const [contextLoading, setContextLoading] = useState(true);
  const [contextError, setContextError] = useState("");
  const [poId, setPoId] = useState("");
  const [selectedPo, setSelectedPo] = useState(null);
  const [poLoading, setPoLoading] = useState(false);
  const [poError, setPoError] = useState("");
  const [contextSyncing, setContextSyncing] = useState(false);
  const [linesSyncing, setLinesSyncing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [metadata, setMetadata] = useState({
    note: "",
   unloadBy: null, 
  unloadById: null,
  unloadBill: "",
  //  weightScaleId: "",
  });
  const [acceptedOverrides, setAcceptedOverrides] = useState({});
  const [expiryOverrides, setExpiryOverrides] = useState({});
  const { promptMissingConfigs, modal: stockAlertConfigModal } = useStockAlertConfigGate();


  const { 
    fetchData, 
    vendorData, 
    dealersData, 
    loading 
  } = useGlobalData();

    const allowedSectorIds = useMemo(() => {
  return resolveAccessibleSectorIdSet(user, user?.dataAccess || []);
}, [user]);

// 2. Filter derived sector list so only assigned sectors appear in dropdown
const derivedSectorsList = useMemo(() => {
  const grouped = new Map();

  for (const inspection of passedInspections) {
    const value = inspection?.sectorId ? String(inspection.sectorId) : "";
    if (!value) continue;

    // Client-side validation: Check if user is allowed to access this sector
    if (!sectorIdIsAllowed(value, allowedSectorIds)) {
      continue;
    }

    const label =
      inspection?.sectorName ||
      inspection?.sector?.name ||
      `Sector #${value}`;
    const entry = grouped.get(value) || { value, label, count: 0 };
    entry.count += 1;
    if (!entry.label && label) entry.label = label;
    grouped.set(value, entry);
  }

  return Array.from(grouped.values())
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((entry) => ({
      value: entry.value,
      label: `${entry.label} · ${entry.count} QC outcome${entry.count === 1 ? "s" : ""}`,
    }));
}, [passedInspections, allowedSectorIds]);

  // Optional initial seeds from upstream callers (PO detail / QC detail handoff).
  const initialPoId = searchParams.get("poId") || "";
  const initialQcInspectionId = searchParams.get("qcInspectionId") || "";

  const loadPassedQc = useMemo(
    () => loadPassedQcInspectionsFactory(qcInspectionService),
    [qcInspectionService],
  );


  // Employee/Labour options come straight from the Transport/Sales list
  // APIs — same source GrnChunkEditModal uses — fetched once per type and
  // cached for the life of the form.
  const [partyOptions, setPartyOptions] = useState({labour: [] });
  const [partyLoading, setPartyLoading] = useState(false);
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);

  // "Unload By: Employee" is scoped to the GRN's selected sector — the
  // employee list comes from the HRM by-sector endpoint (same pattern used
  // on Material Return / Current Stock / Used Stock), resolved from the
  // sector's raw name via the loaded QC inspections rather than sectorsList
  // (whose labels are decorated with a QC-outcome count).
  useEffect(() => {
    if (!sectorId) {
      setEmployeeOptions([]);
      return;
    }

    const inspectionForSector = passedInspections.find(
      (inspection) => String(inspection?.sectorId || "") === String(sectorId),
    );
    const sectorNameForApi =
      inspectionForSector?.sectorName || inspectionForSector?.sector?.name || "";

    if (!sectorNameForApi) {
      setEmployeeOptions([]);
      return;
    }

    let cancelled = false;
    setEmployeesLoading(true);
    employeeService
      .getBySector(sectorNameForApi)
      .then((groups) => {
        if (cancelled) return;
        const flatEmployees = (groups || []).flatMap((group) => group.employees || []);
        const options = flatEmployees.map((emp) => {
          const id = emp.id ?? emp.employeeId ?? emp.value;
          const name =
            emp.employeeName ||
            emp.fullName ||
            emp.name ||
            `${emp.first_name || ""} ${emp.last_name || ""}`.trim() ||
            `Employee #${id}`;
          const empNo = emp.empNo || emp.emp_id || emp.empId || "";
          return {
            value: String(id),
            label: empNo ? `${name} (${empNo})` : name,
          };
        });
        setEmployeeOptions(options);

        setMetadata((current) =>
          current.unloadBy === "employee" &&
          current.unloadById &&
          !options.some((o) => o.value === String(current.unloadById))
            ? { ...current, unloadById: null }
            : current,
        );
      })
      .catch(() => {
        if (!cancelled) setEmployeeOptions([]);
      })
      .finally(() => {
        if (!cancelled) setEmployeesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sectorId, passedInspections, employeeService]);

 useEffect(() => {
  if (!metadata.unloadBy) return;

  if (metadata.unloadBy === "vendor") fetchData("vendor");
  if (metadata.unloadBy === "dealer") fetchData("dealers");

  if (metadata.unloadBy === "employee") fetchData("vendor");

  if (metadata.unloadBy === "labour" && partyOptions.labour.length === 0) {
    setPartyLoading(true);
    salesService
      .getLabourInfoList()
      .then((response) => {
        // Supports both shapes: [] and { data: [] }
        const list = Array.isArray(response)
          ? response
          : Array.isArray(response?.data)
            ? response.data
            : [];

        setPartyOptions((prev) => ({ ...prev, labour: list }));
      })
      .catch(() => toast.error("Failed to load labour list"))
      .finally(() => setPartyLoading(false));
  }
}, [metadata.unloadBy, fetchData, transportService, salesService,  partyOptions.labour.length]);


const dynamicUnloadOptions = useMemo(() => {
  switch (metadata.unloadBy) {
    case "vendor":
      return (vendorData || []).map(v => ({
        value: String(v.id || v.value || ""),
        label: v.label || v.name || v.vendorName || `Vendor #${v.id}`
      }));

    // case "employee":
    //   return partyOptions.employee;

     case "employee":
  return employeeOptions;

    case "dealer":
      return (dealersData || []).map(d => ({
        value: String(d.id || d.value || ""),
        label: d.label || d.name || d.dealerName || `Dealer #${d.id}`
      }));

    case "labour":
      return (partyOptions.labour || []).map((labour) => ({
        value: String(labour.id || labour.value || ""),
        label:
          labour.label ||
          [
            labour.labourName || labour.name || `Labour #${labour.id}`,
            labour.depot?.name || null,
          ]
            .filter(Boolean)
            .join(" - "),
      }));

    default:
      return [];
  }
}, [metadata.unloadBy, vendorData, dealersData, employeeOptions, partyOptions]);

// Selected labour master row. The labour API carries the configured per-unit
// contract prices (fPrice / cPrice / oPrice) and unit information.
const selectedLabour = useMemo(() => {
  if (metadata.unloadBy !== "labour" || !metadata.unloadById) return null;

  return (partyOptions.labour || []).find(
    (labour) => String(labour?.id || labour?.value || "") === String(metadata.unloadById),
  ) || null;
}, [metadata.unloadBy, metadata.unloadById, partyOptions.labour]);

const selectedLabourRate = useMemo(() => {
  if (!selectedLabour) return 0;

  // Existing labour setup normally keeps the applicable rate in one of these
  // fields. Prefer the first positive configured value, then fall back to 0.
  const rates = [selectedLabour.fPrice, selectedLabour.cPrice, selectedLabour.oPrice]
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value));

  return rates.find((value) => value > 0) ?? rates[0] ?? 0;
}, [selectedLabour]);

const selectedLabourUnit =
  selectedLabour?.unit?.name || selectedLabour?.name || "unit";


  // Initial QC outcomes load.
  useEffect(() => {
    if (!canCreate) {
      setContextLoading(false);
      return undefined;
    }

    let isMounted = true;
    setContextLoading(true);
    setContextError("");

    (async () => {
      try {
        const inspections = await loadPassedQc();
        if (!isMounted) return;
        setPassedInspections(inspections);
      } catch (err) {
        if (!isMounted) return;
        setContextError(
          qcInspectionService.getErrorMessage(err, "Failed to load passed/waived/partial QC outcomes"),
        );
      } finally {
        if (isMounted) setContextLoading(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [canCreate, loadPassedQc, qcInspectionService]);

  // Consolidated delivery-context fetch (PO + sector). Uses GrnService so
  // VITE_API_BASE_URL is applied — relative /api hits the Vercel SPA HTML.
  useEffect(() => {
    if (!poId || !sectorId) {
      setQcSummary({ passedCount: 0, failedCount: 0, total: 0, inspections: [] });
      return undefined;
    }

    let isMounted = true;
    setLoadingContext(true);

    (async () => {
      try {
        const data = await grnService.getDeliveryContext(poId, sectorId);
        if (!isMounted) return;

        if (data?.qcSummary) {
          setQcSummary({
            passedCount: data.qcSummary.passedCount || 0,
            failedCount: data.qcSummary.failedCount || 0,
            total: data.qcSummary.total || 0,
            inspections: Array.isArray(data.qcSummary.inspections)
              ? data.qcSummary.inspections
              : [],
          });
        }
        setRejectedByPoItem(data?.rejectedByPoItem || {});
      } catch (err) {
        if (!isMounted) return;
        console.error("Error auto-filling delivery context:", err);
        toast.error(
          grnService.getErrorMessage(err, "Failed to load sector context"),
        );
      } finally {
        if (isMounted) setLoadingContext(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [grnService, poId, sectorId]);

  // Hydrate PO whenever the user picks one (or it gets seeded).
  useEffect(() => {
    if (!canCreate || !poId) {
      setSelectedPo(null);
      return undefined;
    }

    let isMounted = true;
    setPoLoading(true);
    setPoError("");

    (async () => {
      try {
        const record = await purchaseOrderService.getOne(poId);
        if (!isMounted) return;
        setSelectedPo(record);
      } catch (err) {
        if (!isMounted) return;
        setSelectedPo(null);
        setPoError(
          purchaseOrderService.getErrorMessage(err, "Failed to load purchase-order context"),
        );
      } finally {
        if (isMounted) setPoLoading(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [canCreate, poId, purchaseOrderService]);

  // Sector list is derived purely from the loaded QC outcomes. A sector
  // only surfaces once it has at least one passed/waived inspection, so
  // the dropdown can never offer an option that yields zero PO eligibility.
  // const derivedSectorsList = useMemo(() => {
  //   const grouped = new Map();
  //   for (const inspection of passedInspections) {
  //     const value = inspection?.sectorId ? String(inspection.sectorId) : "";
  //     if (!value) continue;
  //     const label =
  //       inspection?.sectorName ||
  //       inspection?.sector?.name ||
  //       `Sector #${value}`;
  //     const entry = grouped.get(value) || { value, label, count: 0 };
  //     entry.count += 1;
  //     if (!entry.label && label) entry.label = label;
  //     grouped.set(value, entry);
  //   }
  //   return Array.from(grouped.values())
  //     .sort((a, b) => a.label.localeCompare(b.label))
  //     .map((entry) => ({
  //       value: entry.value,
  //       label: `${entry.label} · ${entry.count} QC outcome${entry.count === 1 ? "" : "s"}`,
  //     }));
  // }, [passedInspections]);

  useEffect(() => {
    setSectorsList(derivedSectorsList);
  }, [derivedSectorsList]);

  const sectorPassedInspections = useMemo(() => {
    if (!sectorId) return [];
    return passedInspections.filter(
      (inspection) => String(inspection.sectorId || "") === String(sectorId),
    );
  }, [passedInspections, sectorId]);

  const eligibility = useMemo(
    () => buildPoEligibilityList(sectorPassedInspections),
    [sectorPassedInspections],
  );

  const poOptions = useMemo(
    () =>
      eligibility.map((entry) => ({
        value: entry.poId,
        label: `${entry.poRef || `PO #${entry.poId}`} · ${entry.inspections.length} QC outcome${entry.inspections.length === 1 ? "" : "s"}`,
      })),
    [eligibility],
  );

  const poInspections = useMemo(() => {
    if (!poId || !sectorId) return [];
    return sectorPassedInspections
      .filter((inspection) => String(inspection.poId) === String(poId))
      .sort((a, b) => Number(b.id) - Number(a.id));
  }, [poId, sectorId, sectorPassedInspections]);

  const linePreview = useMemo(
  () => buildLinePreview(selectedPo, poInspections, rejectedByPoItem),
  [poInspections, selectedPo, rejectedByPoItem],
);

  // Clear poId when the new sector no longer surfaces it.
  useEffect(() => {
    if (!sectorId || !poId) return;
    if (!eligibility.some((entry) => String(entry.poId) === String(poId))) {
      setPoId("");
    }
  }, [eligibility, poId, sectorId]);

  // Reset any per-line accepted/expiry overrides when the lineup changes.
  useEffect(() => {
    setAcceptedOverrides({});
    setExpiryOverrides({});
  }, [poId, sectorId]);

  const clampedAcceptedFor = (line) => {
    const raw = acceptedOverrides[line.rowKey];
    if (typeof raw === "undefined" || raw === "") {
      return Number(line.acceptedQty) || 0;
    }
    const numeric = Number(raw);
    if (!Number.isFinite(numeric)) return 0;
    const max = Number(line.acceptedQty) || 0;
    return Math.max(0, Math.min(numeric, max));
  };

  const rawAcceptedFor = (line) => {
    const raw = acceptedOverrides[line.rowKey];
    if (typeof raw === "undefined") return String(line.acceptedQty ?? 0);
    return raw;
  };

  const handleAcceptedChange = (line, nextValue) => {
    setAcceptedOverrides((previous) => ({ ...previous, [line.rowKey]: nextValue }));
  };

  const handleAcceptedBlur = (line) => {
    setAcceptedOverrides((previous) => {
      const raw = previous[line.rowKey];
      if (typeof raw === "undefined") return previous;
      const numeric = Number(raw);
      const max = Number(line.acceptedQty) || 0;
      if (!Number.isFinite(numeric) || numeric < 0) {
        return { ...previous, [line.rowKey]: "0" };
      }
      if (numeric > max) {
        return { ...previous, [line.rowKey]: String(max) };
      }
      return previous;
    });
  };

  const resolvedExpiryFor = (line) => {
    const override = expiryOverrides[line.poItemId];
    if (override?.expiryTouched) {
      return override.expiryDate || "";
    }
    return line.expiryDate || "";
  };

  const handleExpiryChange = (line, dateStr) => {
    setExpiryOverrides((previous) => ({
      ...previous,
      [line.poItemId]: { expiryDate: dateStr, expiryTouched: true },
    }));
  };

  const previewTotals = useMemo(() => {
    return linePreview.reduce(
      (acc, line) => {
        const raw = acceptedOverrides[line.rowKey];
        let editedAccepted = Number(line.acceptedQty) || 0;
        if (typeof raw !== "undefined" && raw !== "") {
          const numeric = Number(raw);
          if (Number.isFinite(numeric)) {
            editedAccepted = Math.max(0, Math.min(numeric, Number(line.acceptedQty) || 0));
          } else {
            editedAccepted = 0;
          }
        }
        acc.received += line.receivedQty;
        acc.accepted += editedAccepted;
        acc.rejected += line.rejectedQty;
        acc.pending += line.pendingQcQty;
        acc.value += editedAccepted * line.unitPrice;
        return acc;
      },
      { received: 0, accepted: 0, rejected: 0, pending: 0, value: 0 },
    );
  }, [acceptedOverrides, linePreview]);

  // When a labour is selected, automatically calculate the unload bill from
  // the labour's configured per-unit rate × the total ACCEPTED quantity.
  // Example: 0.16 / kg × 20 kg = 3.20.
  useEffect(() => {
    if (metadata.unloadBy !== "labour" || !selectedLabour) return;

    const qty = Number(previewTotals.accepted || 0);
    const rate = Number(selectedLabourRate || 0);
    const calculatedBill = qty * rate;
    const nextBill = Number.isFinite(calculatedBill)
      ? calculatedBill.toFixed(2)
      : "0.00";

    setMetadata((current) =>
      String(current.unloadBill ?? "") === nextBill
        ? current
        : { ...current, unloadBill: nextBill },
    );
  }, [
    metadata.unloadBy,
    metadata.unloadById,
    previewTotals.accepted,
    selectedLabour,
    selectedLabourRate,
  ]);

  const vendorLabel = selectedPo?.vendorName || "Awaiting PO selection";
  const companyLabel =
    selectedPo?.company?.nameEn || selectedPo?.company?.name || selectedPo?.companyName || "Awaiting PO selection";
  const sectorLabel = selectedPo?.sector?.name || selectedPo?.sectorName || "Awaiting PO selection";
  const expectedDelivery = selectedPo?.expectedDelivery || selectedPo?.expectedDeliveryDate || "";

  const setMetadataValue = (key, value) =>
    setMetadata((previous) => ({ ...previous, [key]: value }));

  const refreshContext = async () => {
    if (!canCreate) return;
    setContextSyncing(true);
    setContextError("");
    try {
      const inspections = await loadPassedQc();
      setPassedInspections(inspections);
    } catch (err) {
      setContextError(
        qcInspectionService.getErrorMessage(err, "Failed to refresh QC outcomes"),
      );
    } finally {
      setContextSyncing(false);
    }
  };

  const refreshLines = async () => {
    if (!canCreate || !poId) return;
    setLinesSyncing(true);
    setPoError("");
    try {
      const [record, inspections] = await Promise.all([
        purchaseOrderService.getOne(poId),
        loadPassedQc(),
      ]);
      setSelectedPo(record);
      setPassedInspections(inspections);
    } catch (err) {
      setPoError(
        purchaseOrderService.getErrorMessage(err, "Failed to refresh PO line preview"),
      );
    } finally {
      setLinesSyncing(false);
    }
  };

  const handleReset = () => {
    setSectorId("");
    setPoId("");
    setMetadata({
      note: "",
      unloadBy: null,
      unloadById: null,
      unloadBill: "",
    });
    setAcceptedOverrides({});
    setExpiryOverrides({});
    setSubmitError("");
  };

  const validate = () => {
    if (!sectorId) {
      return "Select a sector with passed/waived/partial QC outcomes to continue.";
    }
    if (!poId) {
      return "Select a purchase order with passed/waived/partial QC outcomes to continue.";
    }
    if (!selectedPo) {
      return "Purchase-order context is still loading. Try again in a moment.";
    }
    if (!poInspections.length) {
      return "The selected sector + PO has no passed or waived or partial QC outcomes available for receiving.";
    }
    if (!linePreview.length) {
      return "No PO lines map to passed/waived QC outcomes yet. Refresh PO and QC data, then retry.";
    }
    for (const line of linePreview) {
      const raw = acceptedOverrides[line.rowKey];
      const numeric = typeof raw === "undefined" || raw === "" ? Number(line.acceptedQty) : Number(raw);
      if (!Number.isFinite(numeric) || Number.isNaN(numeric)) {
        return `Invalid accepted quantity for ${line.productName || "PO line"}.`;
      }
      if (numeric < 0) {
        return `Accepted quantity for ${line.productName || "PO line"} cannot be negative.`;
      }
      const cap = Number(line.acceptedQty) || 0;
      if (numeric > cap + 0.0001) {
        return `Accepted quantity for ${line.productName || "PO line"} cannot exceed ${cap}.`;
      }
    }
    if (!linePreview.some((line) => clampedAcceptedFor(line) > 0)) {
      return "All accepted quantities are zero; nothing to post as stock.";
    }
    return "";
  };

  const handleSubmit = async () => {
    if (!canCreate) {
      toast.error("You do not have permission to create GRNs.");
      return;
    }

    const blockingMessage = validate();
    if (blockingMessage) {
      setSubmitError(blockingMessage);
      toast.error(blockingMessage);
      return;
    }

    setSubmitError("");

    try {
      const productsForAlert = linePreview
        .filter((line) => clampedAcceptedFor(line) > 0)
        .map((line) => ({
          id: line.productId,
          name: line.productName || line.sku || `Product #${line.productId}`,
        }));
      const sectorMeta = (sectorsList || []).find(
        (sector) => String(sector.id || sector.value) === String(sectorId),
      );
      const companyId =
        selectedPo?.companyId ||
        selectedPo?.company?.id ||
        sectorMeta?.companyId ||
        sectorMeta?.company?.id ||
        user?.companyId;

      await promptMissingConfigs({
        sectorId,
        companyId,
        sectorLabel: sectorMeta?.name || sectorMeta?.label || sectorMeta?.salesPointName || "",
        products: productsForAlert,
      });

      setSubmitting(true);

      // linePreview now has one row per pending QC chunk, so several rows can
      // share the same poItemId. The backend still expects a single
      // accepted-qty cap per PO item (it fills chunks in sequence order up to
      // that cap — see applyAcceptedQtyOverrides), so sum this item's
      // per-chunk accepted values back into one override per poItemId before
      // sending.
      const overridesByPoItem = new Map();
      for (const line of linePreview) {
        const existing = overridesByPoItem.get(line.poItemId) || { poItemId: line.poItemId, acceptedQty: 0 };
        existing.acceptedQty += clampedAcceptedFor(line);
        const expiryDate = resolvedExpiryFor(line);
        if (expiryDate && !existing.expiryDate) {
          existing.expiryDate = expiryDate;
        }
        overridesByPoItem.set(line.poItemId, existing);
      }
      const overrideItems = Array.from(overridesByPoItem.values());
      const created = await grnService.createFromQc(poId, {
        sectorId,
        unloadBy: metadata.unloadBy,
        unloadById: metadata.unloadById,
        unloadBill: metadata.unloadBill,
     // weightScaleId: metadata.weightScaleId || null,
        items: overrideItems,
      });

      // Persist optional GRN note via PUT after QC-driven create.
      // Do not run this PUT for unload-only metadata — buildPayload used to
      // default missing unload keys to null and wipe values saved by from-qc.
      const note = String(metadata.note || "").trim();
      if (note) {
        try {
          await grnService.update(created.id, {
            poId: created.poId,
            vendorId: created.vendorId,
            companyId: created.companyId,
            sectorId: created.sectorId,
            grnDate: created.grnDate,
            note,
            requiresQc: created.requiresQc,
            unloadBy: metadata.unloadBy,
            unloadById: metadata.unloadById,
            unloadBill: metadata.unloadBill,
          });
        } catch (metadataError) {
          toast.warn(
            grnService.getErrorMessage(
              metadataError,
              "GRN was created, but the note could not be saved. Edit the GRN to retry.",
            ),
          );
        }
      }

      toast.success("GRN created from QC outcome ");
      prefetchNavigate(`/grn`);
    } catch (err) {
      const message = grnService.getErrorMessage(err, "Failed to create GRN from QC outcome");
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!canCreate) {
    return (
      <div>
        <ScmPageHeader
          title="Create GRN"
          subtitle="QC-first goods receipt requires create permission."
          backLink="/grn"
        />
        <div className="mt-4">
          <ScmAccessScopeNotice
            title="GRN action not allowed"
            message="This account does not have GRN create permission, so the receiving form is unavailable."
          />
        </div>
      </div>
    );
  }

  return (
    <div>
      {stockAlertConfigModal}
      <ScmPageHeader
        title="Create GRN"
        subtitle="Receive against passed or waived or partial QC outcomes. Submitting posts adjusted stock and completes the GRN."
        backLink="/grn"
      >
        <ScmActionButton
          icon="heroicons:arrow-uturn-left"
          label="Cancel"
          variant="secondary"
          onClick={() => prefetchNavigate("/grn", { source: "action-button" })}
          disabled={submitting}
        />
        <ScmActionButton
          icon="heroicons:arrow-path"
          label="Reset"
          variant="secondary"
          onClick={handleReset}
          disabled={submitting}
        />
        <ScmActionButton
          icon="heroicons:check-badge"
          label={submitting ? "Posting..." : "Create GRN"}
          variant="primary"
          onClick={handleSubmit}
          disabled={submitting || !poId || !linePreview.length}
        />
      </ScmPageHeader>

      <section className="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <PreviewStat
          label="Source PO"
          value={selectedPo?.code || (poId ? `PO #${poId}` : "Pick a PO")}
          hint={poInspections.length ? `${poInspections.length} passed/waived/partial QC outcome${poInspections.length === 1 ? "" : "s"}` : "Eligible POs come from completed QC results."}
        />
        <PreviewStat
          label="Vendor"
          value={vendorLabel}
          hint={`Company: ${companyLabel}`}
        />
        <PreviewStat
          label="Receiving scope"
          value={sectorLabel}
          hint={expectedDelivery ? `Expected delivery: ${expectedDelivery}` : "Sector inherits from the selected PO."}
        />
        <PreviewStat
          label="Receivable lines"
          value={linePreview.length.toLocaleString()}
          hint={`${previewTotals.received.toLocaleString()} units inspected, ${previewTotals.accepted.toLocaleString()} accepted.`}
        />
        <PreviewStat
          tone="emerald"
          label="Stock value to post"
          value={previewTotals.value.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          hint="Accepted qty × unit price across the PO lines."
        />
      </section>

      <PoNotesPanel selectedPo={selectedPo} />

      {(submitError || contextError || poError) && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {submitError || contextError || poError}
        </div>
      )}

    <ScmDetailSection 
  title="Receipt Context & Unload Details" 
  subtitle="Capture cargo arrival, tracking data, and targeted stock sector assignment."
  className="mb-4"
>
  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
    <div>
      <LabelField required>Select Sector</LabelField>
      <SearchableSelect
        value={sectorId}
        onChange={(event) => setSectorId(event.target.value)}
        options={sectorsList}
        placeholder={
          contextLoading
            ? "Loading QC outcomes..."
            : sectorsList.length === 0
              ? "No sectors with passed/waived/partial QC yet"
              : "Select a Sector"
        }
        disabled={contextLoading || submitting}
      />
    </div>

    <div>
      <LabelField required>Purchase order with passed / waived / partial QC</LabelField>
      <SearchableSelect
        value={poId}
        onChange={(event) => setPoId(event.target.value)}
        options={poOptions}
        placeholder={
          !sectorId
            ? "Select a sector first"
            : poOptions.length === 0
              ? "No POs available for this sector"
              : "Select a PO that passed QC"
        }
        disabled={!sectorId || contextLoading || submitting}
      />
    </div>

{/* Unload By Field */}
<div>
  <LabelField>Unload By (Type)</LabelField>
  <SearchableSelect
    value={metadata.unloadBy}
    onChange={(e) => {
  setMetadataValue("unloadBy", e.target.value || null);
  setMetadataValue("unloadById", null);
}}
    options={[
      { value: "employee", label: "Employee" },
      { value: "labour",   label: "Labour"   },
      { value: "vendor",   label: "Vendor"   },
      { value: "dealer",   label: "Dealer"   },
    ]}
    placeholder="Select unload party type"
    disabled={submitting}
  />
</div>

{/* ── Unload Person — conditional on type ── */}
{metadata.unloadBy && (
  <div>
    <LabelField>
      {metadata.unloadBy === "employee" ? "Employee" :
       metadata.unloadBy === "labour"   ? "Labour"   :
       metadata.unloadBy === "vendor"   ? "Vendor"   : "Dealer"}
    </LabelField>
    <SearchableSelect
      // Extract the raw string/number value from metadata safely
      value={metadata.unloadById}
      onChange={(e) => {
        setMetadataValue("unloadById", e.target.value || null);
      }}
      options={dynamicUnloadOptions}
      placeholder={
        metadata.unloadBy === "employee" && !sectorId
          ? "Select a sector first"
          : metadata.unloadBy === "employee" && employeesLoading
            ? "Loading employees for this sector..."
            : (loading || partyLoading) ? "Loading list from API..." : `Select ${metadata.unloadBy}`
      }
      disabled={
        submitting ||
        loading ||
        partyLoading ||
        (metadata.unloadBy === "employee" && (!sectorId || employeesLoading))
      }
    />
  </div>
)}

{/* Auto labour contract rate */}
{metadata.unloadBy === "labour" && selectedLabour && (
  <div>
    <LabelField>Labour Cost / Rate</LabelField>
    <InputField
      type="text"
      value={`${Number(selectedLabourRate || 0).toLocaleString(undefined, {
        maximumFractionDigits: 4,
      })} / ${selectedLabourUnit}`}
      readOnly
      disabled
    />
    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
      {`Feed: ${Number(selectedLabour.fPrice || 0).toLocaleString()} · Chicks: ${Number(selectedLabour.cPrice || 0).toLocaleString()} · Other: ${Number(selectedLabour.oPrice || 0).toLocaleString()}`}
    </div>
  </div>
)}

{/* ── Unload Bill ── */}
<div>
  <LabelField>Unload Bill</LabelField>
  <InputField
    type="number"
    min="0"
    step="0.01"
    value={metadata.unloadBill}
    onChange={(e) => setMetadataValue("unloadBill", e.target.value)}
    placeholder="0.00"
    disabled={submitting}
  />
  {metadata.unloadBy === "labour" && selectedLabour && (
    <div className="mt-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
      {`${Number(previewTotals.accepted || 0).toLocaleString()} ${selectedLabourUnit} × ${Number(selectedLabourRate || 0).toLocaleString(undefined, { maximumFractionDigits: 4 })} = ${Number(metadata.unloadBill || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
    </div>
  )}
</div>

{/* ── Weight Scale ── */}
{/* <div>
  <LabelField>Weight Scale</LabelField>
  <SearchableSelect
    value={metadata.weightScaleId}
    onChange={(e) => setMetadataValue("weightScaleId", e.target.value)}
    options={weightScaleOptions}
    placeholder="Select weight scale"
    disabled={submitting}
  />
</div> */}
  </div>
</ScmDetailSection>

      <ScmDetailSection
        title="Receipt Lines"
        subtitle="Lines below are seeded by the backend QC-first flow — one row per pending QC chunk. Each chunk becomes its own GRN with its own share of the labour bill."
        className="mb-4"
        onSync={refreshLines}
        syncing={linesSyncing}
        syncDisabled={!poId || submitting}
        syncLabel="Refresh PO line preview"
      >
        {!poId ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-300">
            Select a purchase order above to preview the receivable lines.
          </div>
        ) : poLoading ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/40">
            Loading PO line context...
          </div>
        ) : !linePreview.length ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
            The PO has no lines that map to passed/waived/partial QC outcomes yet.
          </div>
        ) : (
          <ScmItemsTable
            columns={[
              { header: "Product", accessor: "productName" },
              { header: "UOM", accessor: "uomId", render: (row) => row.uomName || "-" },

              { header: "Ordered", accessor: "orderedQty", render: (row) => row.orderedQty.toLocaleString() },
              { header: "Inspected", accessor: "receivedQty", render: (row) => row.receivedQty.toLocaleString() },
              {
                header: "Accepted",
                accessor: "acceptedQty",
                render: (row) => {
                  const max = Number(row.acceptedQty) || 0;
                  return (
                    <div className="flex flex-col items-end gap-1">
                      <input
                        type="number"
                        min="0"
                        max={max}
                        step="0.0001"
                        value={rawAcceptedFor(row)}
                        onChange={(event) => handleAcceptedChange(row, event.target.value)}
                        onBlur={() => handleAcceptedBlur(row)}
                        disabled={submitting}
                        className="w-24 rounded-md border border-emerald-300 bg-white px-2 py-1 text-right text-sm font-semibold text-emerald-700 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200"
                      />
                      <span className="text-[10px] uppercase tracking-tight text-slate-500 dark:text-slate-400">
                        Max: {max.toLocaleString()}
                      </span>
                    </div>
                  );
                },
              },
              {
                header: "Rejected",
                accessor: "rejectedQty",
                render: (row) => (
                  <span className={row.rejectedQty > 0 ? "font-semibold text-rose-700 dark:text-rose-300" : "text-slate-500 dark:text-slate-400"}>
                    {row.rejectedQty.toLocaleString()}
                  </span>
                ),
              },
              {
                header: "Pending",
                accessor: "pendingQcQty",
                render: (row) => row.pendingQcQty.toLocaleString(),
              },
              {
                header: "Unit price",
                accessor: "unitPrice",
                render: (row) => row.unitPrice.toLocaleString(undefined, { maximumFractionDigits: 2 }),
              },
              {
                header: "Line total",
                accessor: "lineTotal",
                render: (row) => {
                  const total = clampedAcceptedFor(row) * (Number(row.unitPrice) || 0);
                  return (
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {total.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </span>
                  );
                },
              },
              {
                // Rate × THIS chunk's own accepted qty — matches exactly what
                // the backend persists onto this row's chunk GRN (it prorates
                // the total unload bill by each chunk's share of the total
                // accepted qty, which for a flat per-unit rate is
                // mathematically identical to rate × this chunk's qty).
                header: "Labour Bill",
                accessor: "labourBill",
                render: (row) => {
                  if (metadata.unloadBy !== "labour" || !selectedLabour) {
                    return <span className="text-slate-400">—</span>;
                  }
                  const bill = clampedAcceptedFor(row) * (Number(selectedLabourRate) || 0);
                  return (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                      {bill.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  );
                },
              },
              {
                header: "QC ref",
                accessor: "inspectionNo",
                render: (row) => (
                  <div className="flex flex-col">
                    <span>{row.inspectionNo || "-"}</span>
                    {row.chunkLogId ? (
                      <span className="text-[10px] uppercase tracking-tight text-slate-400">
                        Chunk #{row.chunkLogId}
                      </span>
                    ) : null}
                  </div>
                ),
              },
              {
                header: "Challan",
                accessor: "challanQty",
                render: (row) => (
                  <div className="flex flex-col items-end leading-tight">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {toNumber(row.challanQty, 0).toLocaleString()}
                    </span>
                    {row.challanNo ? (
                      <span className="font-mono text-[10px] text-slate-400">
                        {row.challanNo}
                      </span>
                    ) : null}
                  </div>
                ),
              },
              {
                header: "Packaging",
                accessor: "packaging",
                render: (row) => (
                  <span className="text-slate-600 dark:text-slate-300">
                    {formatPackaging(summarizePackaging(row.qcDetails))}
                  </span>
                ),
              },
              {
                header: "Deductions",
                accessor: "deductions",
                render: (row) => <DeductionsCell details={row.qcDetails} />,
              },
              {
                header: "Expiry Date",
                accessor: "expiryDate",
                render: (row) => (
                  <DatePicker
                    id={`grn_expiry_${row.rowKey}`}
                    value={resolvedExpiryFor(row)}
                    placeholder="DD/MM/YYYY"
                    onChange={(dateStr) => handleExpiryChange(row, dateStr)}
                    disabled={submitting}
                    className="h-9 w-full min-w-[9rem] rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                  />
                ),
              },
              {
                header: "Warranty Days",
                accessor: "warrantyDays",
                render: (row) => (
                  <input
                    type="text"
                    readOnly
                    value={row.warrantyDays ?? ""}
                    className="h-9 w-20 rounded-lg border border-slate-200 bg-slate-100 px-2.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  />
                ),
              },
            ]}
            data={linePreview}
          />
        )}
        {/* <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
          Submitting calls <code className="rounded bg-slate-100 px-1 py-0.5 text-[10px] dark:bg-slate-800">POST /api/v2/grn/from-qc/{`{po}`}</code>. The backend writes accepted quantities to stock as part of the same transaction.
        </p> */}
      </ScmDetailSection>

      <ScmDetailSection
        title="GRN Notes"
        subtitle="Optional. Saved against the GRN after the QC-first create completes."
        className="mb-4"
      >
        <div className="grid grid-cols-1 gap-3">
          <div>
            <LabelField>Internal note</LabelField>
            <textarea
              value={metadata.note}
              onChange={(event) => setMetadataValue("note", event.target.value)}
              rows={3}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              placeholder="Internal context for finance / supplier-invoice reconciliation."
              disabled={submitting}
            />
          </div>
        </div>
      </ScmDetailSection>

      <div className="sticky bottom-2 mt-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-md backdrop-blur dark:border-slate-700 dark:bg-slate-900/85">
        <div className="text-xs text-slate-600 dark:text-slate-300">
          {/* <span className="font-semibold text-slate-800 dark:text-slate-100">QC-first receiving:</span>{" "}
          create posts the GRN as <span className="font-semibold">completed</span> and writes accepted qty into stock in the same transaction. */}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ScmActionButton
            icon="heroicons:x-mark"
            label="Cancel"
            variant="secondary"
            onClick={() => prefetchNavigate("/grn", { source: "action-button" })}
            disabled={submitting}
          />
          <ScmActionButton
            icon="heroicons:arrow-path"
            label="Reset"
            variant="danger"
            onClick={handleReset}
            disabled={submitting}
          />
          <ScmActionButton
            icon="heroicons:check-badge"
            label={submitting ? "Posting GRN..." : "Create GRN"}
            variant="primary"
            onClick={handleSubmit}
            disabled={submitting || !poId || !linePreview.length}
          />
        </div>
      </div>
    </div>
  );
}

function formatSpec(param) {
  if (!param) return "—";
  const min = param.minValue ?? null;
  const max = param.maxValue ?? null;
  const unit = param.unit || param.parameter?.unit || "";
  const hasMin = min !== null && typeof min !== "undefined" && min !== "";
  const hasMax = max !== null && typeof max !== "undefined" && max !== "";
  if (hasMin && hasMax) {
    return unit ? `${min} - ${max} ${unit}` : `${min} - ${max}`;
  }
  if (hasMin) return unit ? `≥ ${min} ${unit}` : `≥ ${min}`;
  if (hasMax) return unit ? `≤ ${max} ${unit}` : `≤ ${max}`;
  const spec = String(param.specification || "").trim();
  if (spec) return unit ? `${spec} ${unit}`.trim() : spec;
  return "—";
}

function resultBadgeTone(result) {
  const normalized = String(result || "").toLowerCase();
  if (["passed", "waived", "pass", "partial", "fully_pass", "partial_pass", "pass_with_deduct", "pass_with_reject"].includes(normalized)) {
    return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30";
  }
  if (["failed", "fail"].includes(normalized)) {
    return "bg-rose-50 text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30";
  }
  return "bg-slate-100 text-slate-600 ring-1 ring-slate-200 dark:bg-slate-700/50 dark:text-slate-300 dark:ring-slate-600/40";
}

function SectorQcSummaryBlock({ loading, total, passedCount, failedCount, inspections }) {
  const [expandedId, setExpandedId] = useState(null);
  const rows = Array.isArray(inspections) ? inspections : [];

  const renderCount = (value) => (loading ? "--" : Number(value || 0).toLocaleString());

  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
          Sector QC outcomes
        </p>
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <span className="opacity-70">Total</span>
            <span>{renderCount(total)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            <span className="opacity-70">Passed</span>
            <span>{renderCount(passedCount)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
            <span className="opacity-70">Failed</span>
            <span>{renderCount(failedCount)}</span>
          </span>
        </div>
      </div>

      <div className="mt-3">
        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
            {loading ? "Loading QC outcomes..." : "No QC outcomes recorded for this sector yet."}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="grid grid-cols-[1.4fr_1.8fr_0.9fr_0.7fr_0.7fr_0.6fr_auto] items-center gap-2 bg-slate-50/70 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-tight text-slate-500 dark:bg-slate-800/40 dark:text-slate-400">
              <div>Inspection</div>
              <div>Product</div>
              <div>Result</div>
              <div className="text-right">Passed</div>
              <div className="text-right">Failed</div>
              <div className="text-right">Params</div>
              <div />
            </div>
            {rows.map((inspection) => {
              const isOpen = expandedId === inspection.id;
              const params = Array.isArray(inspection.parameters) ? inspection.parameters : [];
              const resultLabel = String(inspection.result || "—").replace(/_/g, " ").toUpperCase();
              return (
                <React.Fragment key={inspection.id ?? inspection.inspectionNo ?? Math.random()}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setExpandedId(isOpen ? null : inspection.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setExpandedId(isOpen ? null : inspection.id);
                      }
                    }}
                    className="grid cursor-pointer grid-cols-[1.4fr_1.8fr_0.9fr_0.7fr_0.7fr_0.6fr_auto] items-center gap-2 border-t border-slate-100 px-3 py-2 text-xs tabular-nums hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/40"
                  >
                    <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
                      {inspection.code || inspection.inspectionNo || "—"}
                    </div>
                    <div className="truncate text-slate-700 dark:text-slate-300" title={inspection.productName || ""}>
                      {inspection.productCode ? (
                        <span className="mr-1 rounded bg-slate-100 px-1 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {inspection.productCode}
                        </span>
                      ) : null}
                      {inspection.productName || "—"}
                    </div>
                    <div>
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-tight ${resultBadgeTone(inspection.result)}`}>
                        {resultLabel}
                      </span>
                    </div>
                    <div className="text-right font-semibold text-emerald-700 dark:text-emerald-300">
                      {toNumber(inspection.passedQty, 0).toLocaleString()}
                    </div>
                    <div className={`text-right font-semibold ${toNumber(inspection.failedQty, 0) > 0 ? "text-rose-700 dark:text-rose-300" : "text-slate-500 dark:text-slate-400"}`}>
                      {toNumber(inspection.failedQty, 0).toLocaleString()}
                    </div>
                    <div className="text-right text-slate-600 dark:text-slate-300">
                      {params.length}
                    </div>
                    <div className="flex items-center justify-end">
                      <Icon
                        icon="heroicons:chevron-right"
                        className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${isOpen ? "rotate-90" : ""}`}
                      />
                    </div>
                  </div>
                  {isOpen ? (
                    <div className="border-t border-slate-100 bg-slate-50/60 px-3 py-3 dark:border-slate-800 dark:bg-slate-900/40">
                      {params.length === 0 ? (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          No recorded parameters for this inspection.
                        </p>
                      ) : (
                        <ScmItemsTable
                          columns={[
                            {
                              header: "Parameter",
                              accessor: "parameterName",
                              render: (row) => {
                                const name = row.parameterName || row.parameter?.parameterName || row.parameter?.name || "—";
                                const unit = row.unit || row.parameter?.unit || "";
                                return (
                                  <span className="flex items-center gap-2">
                                    <span className="font-medium text-slate-800 dark:text-slate-100">{name}</span>
                                    {unit ? (
                                      <span className="rounded bg-slate-100 px-1 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                        {unit}
                                      </span>
                                    ) : null}
                                  </span>
                                );
                              },
                            },
                            {
                              header: "Specification",
                              accessor: "specification",
                              render: (row) => (
                                <span className="text-slate-600 tabular-nums dark:text-slate-300">{formatSpec(row)}</span>
                              ),
                            },
                            {
                              header: "Actual",
                              accessor: "actualValue",
                              render: (row) => {
                                const value = row.actualValue;
                                const empty = value === null || typeof value === "undefined" || value === "";
                                return (
                                  <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                                    {empty ? "—" : String(value)}
                                  </span>
                                );
                              },
                            },
                            {
                              header: "State",
                              accessor: "isPassed",
                              render: (row) => {
                                if (row.isPassed === true) {
                                  return (
                                    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                                      Pass
                                    </span>
                                  );
                                }
                                if (row.isPassed === false) {
                                  return (
                                    <span className="inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30">
                                      Fail
                                    </span>
                                  );
                                }
                                return (
                                  <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600 ring-1 ring-slate-200 dark:bg-slate-700/50 dark:text-slate-300 dark:ring-slate-600/40">
                                    Pending
                                  </span>
                                );
                              },
                            },
                            {
                              header: "Remarks",
                              accessor: "remarks",
                              render: (row) => {
                                const remarks = String(row.remarks || "").trim();
                                if (!remarks) return <span className="text-slate-400">—</span>;
                                const truncated = remarks.length > 50 ? `${remarks.slice(0, 50)}…` : remarks;
                                return (
                                  <span className="text-slate-600 dark:text-slate-300" title={remarks}>
                                    {truncated}
                                  </span>
                                );
                              },
                            },
                          ]}
                          data={params}
                        />
                      )}
                    </div>
                  ) : null}
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function PreviewStat({ label, value, hint, tone = "slate" }) {
  const wrapperClass =
    tone === "emerald"
      ? "rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 shadow-sm dark:border-emerald-500/30 dark:bg-emerald-500/10"
      : "rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-700 dark:bg-slate-900/60";
  const labelClass =
    tone === "emerald"
      ? "text-[10px] font-bold uppercase tracking-tight text-emerald-700 dark:text-emerald-200"
      : "text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400";
  const valueClass =
    tone === "emerald"
      ? "mt-1 text-base font-bold text-emerald-900 dark:text-emerald-50"
      : "mt-1 text-base font-bold text-slate-900 dark:text-white";
  const hintClass =
    tone === "emerald"
      ? "mt-1 text-[11px] text-emerald-700/80 dark:text-emerald-200/80"
      : "mt-1 text-[11px] text-slate-500 dark:text-slate-400";

  return (
    <div className={wrapperClass}>
      <p className={labelClass}>{label}</p>
      <p className={valueClass}>{value || "-"}</p>
      {hint ? <p className={hintClass}>{hint}</p> : null}
    </div>
  );
}

// Surfaces the *source PO's* own note / internal remark / requisition
// justification on the GRN screen so receivers can see why/what was
// ordered without leaving this page. Read-only — these live on the PO
// (and, for justification, the PR it was raised from), not on the GRN.
function PoNotesPanel({ selectedPo }) {
  if (!selectedPo) return null;

  const vendorNote = String(selectedPo?.note || "").trim();
  const internalRemark = String(selectedPo?.internalNote || "").trim();
  // Justification lives on the source Purchase Requisition, not the PO
  // itself — PurchaseOrderResource nests it under `purchaseRequisition`.
  const justification = String(
    selectedPo?.purchaseRequisition?.justification || "",
  ).trim();

  if (!vendorNote && !internalRemark && !justification) return null;

  const fields = [
    { label: "PO Note (Vendor)", value: vendorNote },
    { label: "PO Remark (Internal)", value: internalRemark },
    { label: "Justification", value: justification },
  ];

  return (
    <section className="mb-4 grid gap-2 sm:grid-cols-3">
      {fields.map((f) => (
        <div
          key={f.label}
          className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-700 dark:bg-slate-900/60"
        >
          <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">
            {f.label}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">
            {f.value || <span className="text-slate-400">—</span>}
          </p>
        </div>
      ))}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Edit mode (preserved behavior, isolated state)                      */
/* ------------------------------------------------------------------ */

function GrnEditForm({ grnId }) {
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);

  const purchaseOrderServiceRef = useRef(null);
  const grnServiceRef = useRef(null);
  const qcInspectionServiceRef = useRef(null);

  if (!purchaseOrderServiceRef.current) purchaseOrderServiceRef.current = new PurchaseOrderService();
  if (!grnServiceRef.current) grnServiceRef.current = new GrnService();
  if (!qcInspectionServiceRef.current) qcInspectionServiceRef.current = new QcInspectionService();

  const purchaseOrderService = purchaseOrderServiceRef.current;
  const grnService = grnServiceRef.current;
  const qcInspectionService = qcInspectionServiceRef.current;

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canUpdate = authorizationService.canRender(
    [permissions.grn.update],
    user?.permissions || [],
  );

  const [form, setForm] = useState({
    poId: "",
    vendorId: "",
    companyId: "",
    sectorId: "",
    grnDate: todayIso(),
    requiresQc: true,
    note: "",
  });
  const [items, setItems] = useState([]);
  const [chunkBills, setChunkBills] = useState([]);
  const [qcDetailsByPoItem, setQcDetailsByPoItem] = useState({});
  const [record, setRecord] = useState(null);
  const [selectedPo, setSelectedPo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (key, value) => setForm((previous) => ({ ...previous, [key]: value }));

  const updateItemField = (row, field, value) => {
    setItems((previous) => {
      const index = previous.indexOf(row);
      if (index < 0) return previous;
      const next = [...previous];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const updateChunkBillField = (chunkId, field, value) => {
    setChunkBills((previous) =>
      previous.map((bill) => (bill.id === chunkId ? { ...bill, [field]: value } : bill)),
    );
  };

  // Items live on whichever GRN row actually received them. Once a PO has
  // multiple chunks (deliveries), the parent's own items list is empty —
  // every line is under record.chunks[].items instead. Flatten those here,
  // tagging each row with the chunk it belongs to so edits get saved back
  // to the right place.
  const normalizeItem = (item, chunkId, chunkCode, qcDetails = []) => ({
    id: item.id || null,
    chunkId,
    chunkCode: chunkCode || "",
    poItemId: item.poItemId ? String(item.poItemId) : "",
    productId: item.productId ? String(item.productId) : "",
    productName: item.productName || "",
    ...normalizeUomFromApi(item),
    orderedQty: toNumber(item.orderedQty, 0),
    receivedQty: toNumber(item.receivedQty, 0),
    acceptedQty: toNumber(item.acceptedQty, 0),
    rejectedQty: toNumber(item.rejectedQty, 0),
    pendingQcQty: toNumber(item.pendingQcQty, 0),
    unitPrice: toNumber(item.unitPrice, 0),
    batchNo: item.batchNo || "",
    expiryDate: item.expiryDate || "",
    remarks: item.remarks || "",
    // The specific QC chunk that produced this delivery — precise per-chunk
    // packaging/deductions, not just an aggregate for the whole PO line.
    qcDetails: Array.isArray(qcDetails) ? qcDetails : [],
  });

  const buildItemsFromRecord = (loaded) => {
    const chunkList = Array.isArray(loaded.chunks) ? loaded.chunks : [];
    if (chunkList.length > 0) {
      return chunkList.flatMap((chunk) =>
        (chunk.items || []).map((item) =>
          normalizeItem(
            item,
            chunk.id,
            chunk.code || chunk.grnNo || `#${chunk.id}`,
            chunk.qcChunkLog?.parameterResults || [],
          ),
        ),
      );
    }
    return (loaded.items || []).map((item) =>
      normalizeItem(
        item,
        loaded.id,
        loaded.code || loaded.grnNo || `#${loaded.id}`,
        loaded.qcChunkLog?.parameterResults || [],
      ),
    );
  };

  // Each chunk is its own unload/delivery event with its own bill. When a
  // GRN has no chunks yet, it's the single unload event itself.
  const buildChunkBillsFromRecord = (loaded) => {
    const chunkList = Array.isArray(loaded.chunks) ? loaded.chunks : [];
    const source = chunkList.length > 0 ? chunkList : [loaded];
    return source.map((row) => ({
      id: row.id,
      code: row.code || row.grnNo || `#${row.id}`,
      poId: row.poId,
      vendorId: row.vendorId,
      companyId: row.companyId,
      sectorId: row.sectorId,
      grnDate: row.grnDate,
      unloadBy: row.unloadBy || "",
      unloadById: row.unloadById || "",
      unloadBill: row.unloadBill != null ? String(row.unloadBill) : "0",
    }));
  };

  const loadGrn = useCallback(async () => {
    if (!canUpdate) {
      setLoading(false);
      return;
    }

    setError("");

    try {
      const loaded = await grnService.getOne(grnId);

      setRecord(loaded);

      setForm({
        poId: loaded.poId ? String(loaded.poId) : "",
        vendorId: loaded.vendorId ? String(loaded.vendorId) : "",
        companyId: loaded.companyId ? String(loaded.companyId) : "",
        sectorId: loaded.sectorId ? String(loaded.sectorId) : "",
        grnDate: loaded.grnDate || todayIso(),
        requiresQc: Boolean(loaded.requiresQc),
        note: loaded.note || "",
      });

      setItems(buildItemsFromRecord(loaded));
      setChunkBills(buildChunkBillsFromRecord(loaded));

      if (loaded.poId) {
        try {
          const po = await purchaseOrderService.getOne(loaded.poId);
          setSelectedPo(po);
        } catch {
          // PO context is non-blocking for the edit form.
        }

        try {
          const inspections = await qcInspectionService.getByPo(loaded.poId);
          const map = {};
          (inspections || []).forEach((inspection) => {
            const key = inspection?.poItemId ? String(inspection.poItemId) : "";
            if (!key) return;
            map[key] = (map[key] || []).concat(
              Array.isArray(inspection?.details) ? inspection.details : [],
            );
          });
          setQcDetailsByPoItem(map);
        } catch {
          // Read-only packaging/deduction info just won't show if this fails.
        }
      }
    } catch (err) {
      setError(grnService.getErrorMessage(err, "Failed to load GRN"));
    }
  }, [canUpdate, grnId, grnService, purchaseOrderService, qcInspectionService]);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    loadGrn().finally(() => {
      if (isMounted) setLoading(false);
    });
    return () => {
      isMounted = false;
    };
  }, [loadGrn]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await loadGrn();
      toast.success("GRN refreshed");
    } finally {
      setRefreshing(false);
    }
  };

  const stockValuePosted = useMemo(
    () =>
      items.reduce(
        (acc, it) => acc + Number(it.acceptedQty || 0) * Number(it.unitPrice || 0),
        0,
      ),
    [items],
  );

  const unloadBillTotal = useMemo(
    () => chunkBills.reduce((acc, bill) => acc + toNumber(bill.unloadBill, 0), 0),
    [chunkBills],
  );

  const vendorLabel = record?.vendorName || selectedPo?.vendorName || "-";
  const companyLabel = record?.companyName || "-";
  const sectorLabel = record?.sectorName || "-";
  const poRefLabel = record?.poRef || (form.poId ? `PO #${form.poId}` : "-");
  const statusLabel = record?.status || "-";

  const handleSubmit = async () => {
    if (!canUpdate) {
      toast.error("You do not have permission to update GRNs.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const submitForm = { ...form };
      await grnService.update(grnId, submitForm);

      // Each chunk (or the GRN itself, if it has no chunks) is its own
      // unload/delivery event — save its unload bill back to that chunk,
      // not the parent, so the parent's total stays a true sum of chunks.
      for (const bill of chunkBills) {
        await grnService.update(bill.id, {
          poId: bill.poId,
          vendorId: bill.vendorId,
          companyId: bill.companyId,
          sectorId: bill.sectorId,
          grnDate: bill.grnDate,
          unloadBy: bill.unloadBy || null,
          unloadById: bill.unloadById || null,
          unloadBill: bill.unloadBill === "" ? 0 : bill.unloadBill,
        });
      }

      // Each line item is saved back to the chunk GRN that actually
      // received it, not necessarily this parent.
      for (const item of items) {
        if (item.id) {
          await grnService.updateItem(item.chunkId || grnId, item.id, item);
        }
      }

      toast.success("GRN updated");
      await loadGrn();
    } catch (err) {
      const message = grnService.getErrorMessage(err, "Failed to save GRN");
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-slate-500 dark:text-slate-400">
        Loading GRN form...
      </div>
    );
  }

  if (!canUpdate) {
    return (
      <div>
        <ScmPageHeader
          title="Update GRN"
          subtitle="Editing requires GRN update permission."
          backLink="/grn"
        />
        <div className="mt-4">
          <ScmAccessScopeNotice
            title="GRN action not allowed"
            message="This account does not have GRN update permission, so the draft form is unavailable."
          />
        </div>
      </div>
    );
  }

  const readOnlyInputClass =
    "w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200";
  const editableInputClass =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200";
  const cellInputClass =
    "rounded-md border border-slate-300 bg-white px-2 py-1 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200";
  const onTone =
    "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30";
  const offTone =
    "bg-slate-100 text-slate-600 ring-1 ring-slate-200 dark:bg-slate-700/50 dark:text-slate-300 dark:ring-slate-600/40";

  return (
    <div>
      <ScmPageHeader
        title="Update GRN"
        subtitle="Edit receiving metadata, per-line notes, and quantities. Editable regardless of GRN status."
        backLink={`/grn-details/${grnId}`}
      >
        <ScmActionButton
          icon="heroicons:x-mark"
          label="Cancel"
          variant="secondary"
          onClick={() => prefetchNavigate(`/grn-details/${grnId}`, { source: "action-button" })}
          disabled={saving}
        />
        <ScmActionButton
          icon="heroicons:arrow-path"
          label={refreshing ? "Refreshing..." : "Refresh"}
          variant="secondary"
          onClick={handleRefresh}
          disabled={saving || refreshing || loading}
        />
        <ScmActionButton
          icon="heroicons:check"
          label={saving ? "Saving..." : "Update GRN"}
          variant="primary"
          onClick={handleSubmit}
          disabled={saving}
        />
      </ScmPageHeader>

      <section className="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <PreviewStat
          label="GRN no"
          value={record?.code || `GRN #${grnId}`}
        />
        <PreviewStat
          label="Source PO"
          value={poRefLabel}
        />
        <PreviewStat
          label="Vendor"
          value={vendorLabel}
          hint={`Company: ${companyLabel}`}
        />
        <PreviewStat
          label="Receiving scope"
          value={sectorLabel}
          hint={`Status: ${statusLabel}`}
        />
        <PreviewStat
          tone="emerald"
          label="Stock value posted"
          value={stockValuePosted.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          hint="Accepted qty × unit price across the GRN lines."
        />
        <PreviewStat
          label="Unload bill (total)"
          value={unloadBillTotal.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          hint={
            chunkBills.length > 1
              ? `Sum of ${chunkBills.length} unload bills across chunks — edit below.`
              : "Total unload cost recorded against this GRN."
          }
        />
      </section>

      <PoNotesPanel selectedPo={selectedPo} />

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      )}

      <ScmDetailSection
        title="Receipt Context"
        subtitle="Structural fields shown here are informational; edit the source PO/QC records to change them."
        className="mb-4"
      >
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div>
            <LabelField>GRN date</LabelField>
            <input
              type="date"
              value={form.grnDate || ""}
              readOnly
              className={readOnlyInputClass}
            />
          </div>
          <div>
            <LabelField>Company</LabelField>
            <input
              value={companyLabel}
              readOnly
              className={readOnlyInputClass}
            />
          </div>
          <div>
            <LabelField>Sector</LabelField>
            <input
              value={sectorLabel}
              readOnly
              className={readOnlyInputClass}
            />
          </div>
          <div>
            <LabelField>PO ref</LabelField>
            <input
              value={poRefLabel}
              readOnly
              className={readOnlyInputClass}
            />
          </div>
          <div>
            <LabelField>Vendor</LabelField>
            <input
              value={vendorLabel}
              readOnly
              className={readOnlyInputClass}
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-tight ${form.requiresQc ? onTone : offTone}`}
          >
            QC {form.requiresQc ? "Required" : "Not required"}
          </span>
        </div>
      </ScmDetailSection>

      <ScmDetailSection
        title="Unload Bills by Chunk"
        subtitle="Each delivery/chunk under this PO can carry its own unload bill; the total above is the live sum of these."
        className="mb-4"
      >
        <ScmItemsTable
          columns={[
            {
              header: "Chunk",
              accessor: "code",
              render: (row) => row.code,
            },
            {
              header: "Unload bill",
              accessor: "unloadBill",
              render: (row) => (
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={row.unloadBill}
                  onChange={(event) => updateChunkBillField(row.id, "unloadBill", event.target.value)}
                  disabled={saving}
                  className={`w-32 ${cellInputClass}`}
                />
              ),
            },
          ]}
          data={chunkBills}
        />
      </ScmDetailSection>

      <ScmDetailSection
        title="Receipt Lines"
        subtitle="Quantities and pricing are read-only. Batch, expiry, and remarks can be amended per chunk."
        className="mb-4"
      >
        {items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-300">
            This GRN has no recorded lines.
          </div>
        ) : (
          <ScmItemsTable
            columns={[
              {
                header: "Chunk",
                accessor: "chunkCode",
                render: (row) => row.chunkCode || "-",
              },
              {
                header: "Product",
                accessor: "productName",
                render: (row) => row.productName || "-",
              },
              { 
                header: "UOM", 
                accessor: "uom", 
                render: (row) => row.uomName || row.uom || "—", 
              },
              {
                header: "Ordered",
                accessor: "orderedQty",
                render: (row) =>
                  Number(row.orderedQty || 0).toLocaleString(undefined, { maximumFractionDigits: 2 }),
              },
              {
                header: "Received",
                accessor: "receivedQty",
                render: (row) =>
                  Number(row.receivedQty || 0).toLocaleString(undefined, { maximumFractionDigits: 2 }),
              },
              {
                header: "Accepted",
                accessor: "acceptedQty",
                render: (row) => (
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                    {Number(row.acceptedQty || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </span>
                ),
              },
              {
                header: "Rejected",
                accessor: "rejectedQty",
                render: (row) => (
                  <span
                    className={
                      Number(row.rejectedQty || 0) > 0
                        ? "font-semibold text-rose-700 dark:text-rose-300"
                        : "text-slate-500 dark:text-slate-400"
                    }
                  >
                    {Number(row.rejectedQty || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </span>
                ),
              },
              {
                header: "Unit price",
                accessor: "unitPrice",
                render: (row) =>
                  Number(row.unitPrice || 0).toLocaleString(undefined, { maximumFractionDigits: 2 }),
              },
              {
                header: "Line total",
                accessor: "lineTotal",
                render: (row) => (
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {(Number(row.acceptedQty || 0) * Number(row.unitPrice || 0)).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </span>
                ),
              },
              {
                header: "Packaging",
                accessor: "packaging",
                render: (row) => {
                  const details = row.qcDetails?.length ? row.qcDetails : qcDetailsByPoItem[row.poItemId] || [];
                  return (
                    <span className="text-slate-600 dark:text-slate-300">
                      {formatPackaging(summarizePackaging(details))}
                    </span>
                  );
                },
              },
              {
                header: "Deductions",
                accessor: "deductions",
                render: (row) => {
                  const details = row.qcDetails?.length ? row.qcDetails : qcDetailsByPoItem[row.poItemId] || [];
                  return <DeductionsCell details={details} />;
                },
              },
              {
                header: "Batch no",
                accessor: "batchNo",
                render: (row) => (
                  <input
                    value={row.batchNo || ""}
                    onChange={(event) => updateItemField(row, "batchNo", event.target.value)}
                    maxLength={100}
                    disabled={saving}
                    className={`w-32 ${cellInputClass}`}
                  />
                ),
              },
              {
                header: "Expiry",
                accessor: "expiryDate",
                render: (row) => (
                  <input
                    type="date"
                    value={row.expiryDate || ""}
                    onChange={(event) => updateItemField(row, "expiryDate", event.target.value)}
                    disabled={saving}
                    className={`w-36 ${cellInputClass}`}
                  />
                ),
              },
              {
                header: "Remarks",
                accessor: "remarks",
                render: (row) => (
                  <input
                    value={row.remarks || ""}
                    onChange={(event) => updateItemField(row, "remarks", event.target.value)}
                    maxLength={255}
                    disabled={saving}
                    className={`w-48 ${cellInputClass}`}
                  />
                ),
              },
            ]}
            data={items}
          />
        )}
      </ScmDetailSection>

      <ScmDetailSection
        title="GRN Notes"
        subtitle="Editable internal note. Saved against this GRN without re-posting stock."
        className="mb-4"
      >
        <div className="grid grid-cols-1 gap-3">
          <div>
            <LabelField>Internal note</LabelField>
            <textarea
              value={form.note}
              onChange={(event) => set("note", event.target.value)}
              rows={3}
              className={editableInputClass}
              placeholder="Internal context for finance / supplier-invoice reconciliation."
              disabled={saving}
            />
          </div>
        </div>
      </ScmDetailSection>

      <div className="sticky bottom-2 mt-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-md backdrop-blur dark:border-slate-700 dark:bg-slate-900/85">
        <div className="text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-800 dark:text-slate-100">Note:</span>{" "}
          editing here updates the GRN record directly; it does not automatically re-post or reverse stock
          already posted from this GRN.
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ScmActionButton
            icon="heroicons:x-mark"
            label="Cancel"
            variant="secondary"
            onClick={() => prefetchNavigate(`/grn-details/${grnId}`, { source: "action-button" })}
            disabled={saving}
          />
          <ScmActionButton
            icon="heroicons:check"
            label={saving ? "Saving..." : "Update GRN"}
            variant="primary"
            onClick={handleSubmit}
            disabled={saving}
          />
        </div>
      </div>
    </div>
  );
}