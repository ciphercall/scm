import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmSearchableSelect, ScmStatusBadge, StockReturnModal } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import TransferableCell from "@/components/scm/TransferableCell";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import QuarantineService from "@/services/QuarantineService";
import QuarantineReturnDecisionPanel, {
  QuarantineStockBalances,
  DEFAULT_RETURN_DECISION_DESTINATION,
  buildReturnDecisionPayload,
  validateReturnDecision,
} from "@/components/scm/QuarantineReturnDecisionPanel";
import RepairOrderService from "@/services/RepairOrderService";
import ScrapSaleService from "@/services/ScrapSaleService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

const quarantineService = new QuarantineService();
const repairOrderService = new RepairOrderService();
const scrapSaleService = new ScrapSaleService();

const FORM_CONTROL_CLASS = "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const TEXTAREA_CLASS = "min-h-[72px] w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

const conditionBadge = {
  "good-intact": "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  "good-used": "bg-lime-100 text-lime-700 dark:bg-lime-900/30 dark:text-lime-300",
  used: "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300",
  damaged: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  defective: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300",
  expired: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  contaminated: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
  suspected: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300",
  other: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const decisionBadge = {
  pending: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
  repair: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  scrap: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  wastage: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  return_to_stock: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
};

const DECISION_OPTIONS = [
  { value: "repair", label: "Send to Repair" },
  { value: "scrap", label: "Sell as Scrap" },
  { value: "wastage", label: "Send to Wastage" },
  { value: "return_to_stock", label: "Return to Stock" },
];

const PRODUCT_TYPE_OPTIONS = [
  { value: "Iron", label: "Iron" },
  { value: "Hard Pipe", label: "Hard Pipe" },
  { value: "Plastic Botol", label: "Plastic Botol" },
  { value: "Tin + sheet", label: "Tin + sheet" },
  { value: "Plastic Drum (30 Ltr)", label: "Plastic Drum (30 Ltr)" },
  { value: "Cartoon", label: "Cartoon" },
  { value: "Reject Mobil", label: "Reject Mobil" },
  { value: "Polithin pipe", label: "Polithin pipe" },
  { value: "Plastic Drum (25-30 Ltr)", label: "Plastic Drum (25-30 Ltr)" },
  { value: "Tin+sheet", label: "Tin+sheet" },
  { value: "Gi Net+Sheet", label: "Gi Net+Sheet" },
  { value: "Nest box pad", label: "Nest box pad" },
  { value: "Plastic", label: "Plastic" },
  { value: "Tin+GI net", label: "Tin+GI net" },
  { value: "Reject Polythin Pipe", label: "Reject Polythin Pipe" },
  { value: "GI Net", label: "GI Net" },
  { value: "Machine water tray", label: "Machine water tray" },
  { value: "Eggs Caret", label: "Eggs Caret" },
  { value: "Paper", label: "Paper" },
  { value: "Gunny Bag-01 no", label: "Gunny Bag-01 no" },
  { value: "Gunny Bag-02 no", label: "Gunny Bag-02 no" },
  { value: "Gunny Bag-03 no", label: "Gunny Bag-03 no" },
  { value: "Plastic Bag", label: "Plastic Bag" },
  { value: "Wastage Feed", label: "Wastage Feed" },
  { value: "Plastic Container (30 Ltr)", label: "Plastic Container (30 Ltr)" },
  { value: "Tin-Sheet", label: "Tin-Sheet" },
  { value: "Sheet/Teen", label: "Sheet/Teen" },
  { value: "Dia", label: "Dia" },
  { value: "A/c", label: "A/c" },
  { value: "Piston", label: "Piston" },
  { value: "Liner", label: "Liner" },
  { value: "Wastage Motor", label: "Wastage Motor" },
  { value: "Copper Wire", label: "Copper Wire" },
  { value: "Shoe", label: "Shoe" },
  { value: "Pick up Tire", label: "Pick up Tire" },
  { value: "Battery", label: "Battery" },
  { value: "Filter", label: "Filter" },
  { value: "Burnable Wastage", label: "Burnable Wastage" },

  // New graded types
  { value: "Plastic Bag - A", label: "Plastic Bag - A" },
  { value: "Plastic Bag - B", label: "Plastic Bag - B" },
  { value: "Plastic Bag - C", label: "Plastic Bag - C" },
  { value: "Jute Bag - A", label: "Jute Bag - A" },
  { value: "Jute Bag - B", label: "Jute Bag - B" },
  { value: "Jute Bag - C", label: "Jute Bag - C" },
];

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan:
      "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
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
<div className="pointer-events-none absolute left-4 right-4 bottom-[calc(100%+12px)] z-[9999] opacity-0 transition-all duration-200 group-hover:pointer-events-auto group-hover:opacity-100">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-600 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          {note}
        </div>
      </div>
    </div>
  );
}
function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString()}`;
}

function formatSourceLabel(value) {
  return String(value || "other")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

// A quarantine decision operates on exact serial identities; never consume
// the first N serials solely because the decision quantity is N.
function parseDecisionSerials(value) {
  const seen = new Set();
  return (Array.isArray(value) ? value : String(value ?? "").split(","))
    .map((serial) => String(serial ?? "").trim())
    .filter((serial) => {
      const key = serial.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function isDecisionSerialTracked(item) {
  const raw = item?.product?.hasSerialTracking ?? item?.hasSerialTracking;
  return raw === true || raw === 1 || raw === "1" || raw === "true";
}

function DecisionSerialPicker({ options, selected, onChange, quantity, disabled }) {
  const [search, setSearch] = useState("");
  const max = Math.max(0, Number(quantity) || 0);
  const filtered = options.filter((serial) => serial.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="relative min-w-[210px]">
      <label className="pb-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Serial No</label>
      <details className="group relative" onClick={(event) => event.stopPropagation()}>
        <summary className={`${FORM_CONTROL_CLASS} flex cursor-pointer list-none items-center justify-between gap-2`}>
          <span className="truncate">{selected.length} / {max} selected</span>
          <span className="text-slate-400">▾</span>
        </summary>
        <div className="absolute left-0 top-full z-[80] mt-1 w-[290px] max-w-[calc(100vw-48px)] rounded-lg border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
            placeholder="Search serial number" className={FORM_CONTROL_CLASS} disabled={disabled} />
          <div className="mt-2 max-h-52 space-y-1 overflow-y-auto">
            {filtered.map((serial) => {
              const checked = selected.includes(serial);
              return <label key={serial} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800">
                <input type="checkbox" checked={checked} disabled={disabled || (!checked && selected.length >= max)}
                  onChange={(event) => onChange(event.target.checked ? [...selected, serial] : selected.filter((value) => value !== serial))} />
                <span className="break-all">{serial}</span>
              </label>;
            })}
            {filtered.length === 0 && <p className="px-2 py-2 text-xs text-slate-400">No matching serials</p>}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Choose exact serials for this decision. Others remain pending.</p>
        </div>
      </details>
    </div>
  );
}

function formatDecisionLabel(value) {
  return String(value || "pending")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

// Backend flags each recheck item with isTransferAble ("Yes"/"No").
// Returns true / false, or null when the API did not send the flag.
function getTransferableState(item = {}) {
  const raw = item.isTransferAble ?? item.isTransferable ?? item.is_transfer_able;
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw === "boolean") return raw;
  return String(raw).trim().toLowerCase() === "yes";
}

function TransferableBadge({ item }) {
  const state = getTransferableState(item);
  if (state === null) return <span className="text-slate-400">—</span>;
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
        state
          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
          : "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
      }`}
    >
      {state ? "Yes" : "No"}
    </span>
  );
}

function buildLaneTone(status) {
  if (status === "closed") {
    return "emerald";
  }

  if (status === "under_review") {
    return "rose";
  }

  if (status === "pending_review") {
    return "cyan";
  }

  if (status === "decided") {
    return "amber";
  }

  return "slate";
}

export default function QuarantineDetails() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [error, setError] = useState("");
  const [runningAction, setRunningAction] = useState(false);
  const [decidingItemId, setDecidingItemId] = useState(null);
  const [decisionForm, setDecisionForm] = useState({
    decision: "repair",
    decisionQty: 0,
    remarks: "",
    productType: "",
    serialNumbers: [],
    ...DEFAULT_RETURN_DECISION_DESTINATION,
  });  
  const [selectedItemIds, setSelectedItemIds] = useState([]);
  const [bulkDecision, setBulkDecision] = useState({ decision: "repair", remarks: "", productType: "", ...DEFAULT_RETURN_DECISION_DESTINATION });
  const [returnOpen, setReturnOpen] = useState(false);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.quarantine.read], user?.permissions || []);
   const canReadPrice = authorizationService.canRender(
    [permissions.quarantine.price],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender([permissions.quarantine.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.quarantine.approve], user?.permissions || []);
  const canJustify = authorizationService.canRender([permissions.quarantine.justification], user?.permissions || []);
  // Approvers and justification holders can decide lines and see stock balances while deciding.
  const canDecideItems = canApprove || canJustify;
  const canPrint = authorizationService.canRender([permissions.quarantine.print], user?.permissions || []);
  const canCreateWastage = authorizationService.canRender([permissions.wastage?.create], user?.permissions || []);
  const canCreateRepair = authorizationService.canRender([permissions.repairOrder?.create], user?.permissions || []);
  const canCreateScrap = authorizationService.canRender([permissions.scrapSale?.create], user?.permissions || []);
  const printView = useDocumentPrintView("quarantine_summary_report", { canPrint });

  async function loadRecord({ showLoading = true, preserveDecisionState = false } = {}) {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const nextRecord = await quarantineService.getOne(id);
      setRecord(nextRecord);

      if (preserveDecisionState && decidingItemId) {
        const itemStillExists = (nextRecord.items || []).some((item) => Number(item.id) === Number(decidingItemId));

        if (!itemStillExists) {
          setDecidingItemId(null);
          setDecisionForm({ decision: "repair", decisionQty: 0, remarks: "", productType: "", serialNumbers: [], ...DEFAULT_RETURN_DECISION_DESTINATION });
        }
      }
    } catch (loadError) {
      setError(quarantineService.getErrorMessage(loadError, "Failed to load quarantine details."));
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }

  async function syncRecordSections() {
    setRecordSyncing(true);
    try {
      await loadRecord({ showLoading: false, preserveDecisionState: true });
    } finally {
      setRecordSyncing(false);
    }
  }

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    loadRecord();
    return undefined;
  }, [canRead, id]);

  async function refreshRecord() {
    await loadRecord({ showLoading: false, preserveDecisionState: true });
  }

  async function runAction(action, successMessage) {
    setRunningAction(true);
    setError("");

    try {
      await action();
      await refreshRecord();
      toast.success(successMessage);
    } catch (actionError) {
      const message = quarantineService.getErrorMessage(actionError, "Action failed.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }

  const [updatingTransferableId, setUpdatingTransferableId] = useState(null);

  // Transferable can be corrected while the entry is in review / decided,
  // until the item goes out on a transfer (then it shows "Transferred").
  const canEditTransferable =
    canDecideItems && ["pending_review", "under_review", "decided"].includes(record?.status);

  async function handleTransferableChange(item, nextValue) {
    setUpdatingTransferableId(item.id);
    try {
      await quarantineService.setItemTransferable(record.id, item.id, nextValue);
      await refreshRecord();
      toast.success(`Transferable set to ${nextValue}.`);
    } catch (updateError) {
      toast.error(quarantineService.getErrorMessage(updateError, "Failed to update Transferable."));
    } finally {
      setUpdatingTransferableId(null);
    }
  }

  async function handleDecideItem(itemId) {
    const decidingItem = (record?.items || []).find((row) => Number(row.id) === Number(itemId));
    const eligibleSerials = parseDecisionSerials(decidingItem?.serialNo);
    if (isDecisionSerialTracked(decidingItem) && eligibleSerials.length > 0) {
      const qty = Number(decisionForm.decisionQty);
      if (!Number.isInteger(qty) || qty <= 0 || decisionForm.serialNumbers.length !== qty) {
        toast.error(`Select exactly ${qty} serial number(s) for this decision.`);
        return;
      }
    }
     if (
    ["scrap", "wastage"].includes(decisionForm.decision) &&
    !decisionForm.productType
  ) {
    toast.error("Product type is required for scrap or wastage.");
    return;
  }

    const returnDecisionError = validateReturnDecision(decisionForm.decision, decisionForm);
    if (returnDecisionError) {
      toast.error(returnDecisionError);
      return;
    }

    setRunningAction(true);
    setError("");

    try {
      await quarantineService.decideItem(record.id, itemId, {
        ...buildReturnDecisionPayload(decisionForm.decision, decisionForm),
        decision: decisionForm.decision,
        decisionQty: Number(decisionForm.decisionQty),
        decisionRemarks: decisionForm.remarks,
        serialNumbers: decisionForm.serialNumbers,
        productType:
          ["scrap", "wastage"].includes(decisionForm.decision)
          ? decisionForm.productType
          : null,
      });
      await refreshRecord();
      setDecidingItemId(null);
      setDecisionForm({
      decision: "repair",
      decisionQty: 0,
      remarks: "",
      productType: "",
      serialNumbers: [],
      ...DEFAULT_RETURN_DECISION_DESTINATION,
    });
      toast.success(
        decisionForm.decision === "return_to_stock"
          ? "Item decided and returned to stock."
          : "Item decision recorded.",
      );
    } catch (actionError) {
      const message = quarantineService.getErrorMessage(actionError, "Failed to record item decision.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }

  async function handleCreateRepairOrder() {
    setRunningAction(true);
    setError("");

    try {
      const order = await repairOrderService.createFromQuarantine(record.id, { repairType: "internal" });
      toast.success("Repair order created from quarantine.");
      prefetchNavigate(`/repair-order-details/${order.id}`, { source: "workflow-action" });
    } catch (actionError) {
      const message = repairOrderService.getErrorMessage(actionError, "Unable to create repair order.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }

  async function handleCreateScrapSale() {
    setRunningAction(true);
    setError("");

    try {
      const sale = await scrapSaleService.createFromQuarantine(record.id, {});
      toast.success("Scrap sale created from quarantine.");
      prefetchNavigate(`/scrap-sale-details/${sale.id}`, { source: "workflow-action" });
    } catch (actionError) {
      const message = scrapSaleService.getErrorMessage(actionError, "Unable to create scrap sale.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }

  function handleCreateWastage() {
    navigate(`/wastage-create?quarantineEntryId=${record.id}`);
  }

  const pendingItems = useMemo(() => {
    return (record?.items || []).filter((item) => item.decision === "pending");
  }, [record?.items]);

  const pendingItemIds = useMemo(() => pendingItems.map((item) => item.id), [pendingItems]);

  const allPendingSelected = pendingItemIds.length > 0 && pendingItemIds.every((itemId) => selectedItemIds.includes(itemId));

  const toggleItemSelection = useCallback((itemId) => {
    setSelectedItemIds((current) =>
      current.includes(itemId) ? current.filter((id) => id !== itemId) : [...current, itemId]
    );
  }, []);

  const toggleSelectAll = useCallback(() => {
    if (allPendingSelected) {
      setSelectedItemIds([]);
    } else {
      setSelectedItemIds([...pendingItemIds]);
    }
  }, [allPendingSelected, pendingItemIds]);

  const clearSelection = useCallback(() => {
    setSelectedItemIds([]);
  }, []);

  const selectedTotalQty = useMemo(() => {
    return pendingItems
      .filter((item) => selectedItemIds.includes(item.id))
      .reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  }, [pendingItems, selectedItemIds]);

  async function handleBulkDecide() {
    if (selectedItemIds.length === 0) return;

    if (["scrap", "wastage"].includes(bulkDecision.decision) && !bulkDecision.productType) {
      toast.error("Product type is required for scrap or wastage.");
      return;
    }

    const bulkReturnError = validateReturnDecision(bulkDecision.decision, bulkDecision);
    if (bulkReturnError) {
      toast.error(bulkReturnError);
      return;
    }

    setRunningAction(true);
    setError("");

    try {
      for (const itemId of selectedItemIds) {
        await quarantineService.decideItem(record.id, itemId, {
          ...buildReturnDecisionPayload(bulkDecision.decision, bulkDecision),
          decision: bulkDecision.decision,
          decisionQty: Number(
            pendingItems.find((item) => item.id === itemId)?.quantity || 0
          ),
          decisionRemarks: bulkDecision.remarks,
          productType: ["scrap", "wastage"].includes(bulkDecision.decision)
            ? bulkDecision.productType
            : null,
        });
      }

      const count = selectedItemIds.length;
      await refreshRecord();
      setSelectedItemIds([]);
      setBulkDecision({ decision: "repair", remarks: "", productType: "", ...DEFAULT_RETURN_DECISION_DESTINATION });
      toast.success(
        bulkDecision.decision === "return_to_stock"
          ? `${count} item${count === 1 ? "" : "s"} decided and returned to stock.`
          : `${count} item${count === 1 ? "" : "s"} decided successfully.`,
      );
    } catch (actionError) {
      const message = quarantineService.getErrorMessage(actionError, "Bulk decision failed.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }

  if (!canRead) {
    return <ScmAccessScopeNotice title="Recheck access required" message="This account does not have quarantine read permission." />;
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        Loading quarantine entry...
      </div>
    );
  }

  if (error && !record) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
        {error}
      </div>
    );
  }

  if (!record) {
    return <div className="py-20 text-center text-slate-500">Record not found.</div>;
  }

  const hasRepairItems = record.repairItems?.length > 0;
  const hasScrapItems = record.scrapItems?.length > 0;
  const hasWastageItems = record.wastageItems?.length > 0;
  const pendingDecisionCount = record.pendingItems?.length || 0;
  const decidedCount = record.decidedItems?.length || 0;
  const showCheckboxes = record.canDecide && canDecideItems;
  const balanceSectors = [
    { id: record.sectorId, name: record.sectorName, label: "Origin" },
    { id: record.quarantineSectorId, name: record.quarantineSectorName, label: "Recheck" },
  ];
  const itemColumnSpan = showCheckboxes ? 13 : 11;
  const timelineRows = [
    ["Entry captured", record.createdAt || record.entryDate || "-", record.createdByName ? `By ${record.createdByName}` : "Created in SCM"],
    ["Review started", record.reviewedAt || "-", record.reviewedByName ? `Reviewed by ${record.reviewedByName}` : "No reviewer recorded yet"],
    ["Source trace", record.sourceDisplayName || record.sourceReference || "-", formatSourceLabel(record.source)],
    ["Last updated", record.updatedAt || "-", formatDecisionLabel(record.status)],
  ];

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader title={record.code} subtitle="Recheck entry details" backLink="/quarantine">
        <ScmActionButton
          icon="heroicons:arrow-path"
          label="Refresh"
          variant="secondary"
          onClick={syncRecordSections}
          disabled={loading || recordSyncing || runningAction}
        />
        <ScmActionButton
          icon="heroicons:printer"
          label="Preview Print"
          variant="secondary"
          onClick={() => printView.openSinglePreview(record)}
          disabled={!canPrint || loading || recordSyncing || runningAction}
        />
        {canUpdate && record.canEdit && (
          <ScmActionButton
            icon="heroicons:pencil-square"
            label="Edit"
            variant="secondary"
            onClick={() => navigate(`/quarantine-update/${record.id}`)}
          />
        )}
        {record.canSubmit && canUpdate && (
          <ScmActionButton
            icon="heroicons:paper-airplane"
            label={runningAction ? "Processing..." : "Submit"}
            variant="primary"
            onClick={() => runAction(() => quarantineService.submit(record.id), "Recheck entry submitted for review.")}
            disabled={runningAction}
          />
        )}
        {record.canStartReview && canApprove && (
          <ScmActionButton
            icon="heroicons:magnifying-glass"
            label={runningAction ? "Processing..." : "Start Review"}
            variant="info"
            onClick={() => runAction(() => quarantineService.startReview(record.id), "Review started.")}
            disabled={runningAction}
          />
        )}
        {record.canClose && canApprove && (
          <ScmActionButton
            icon="heroicons:archive-box-arrow-down"
            label={runningAction ? "Processing..." : "Return Clear Items"}
            variant="primary"
            onClick={() => setReturnOpen(true)}
            disabled={runningAction}
          />
        )}
        {record.status === "decided" && hasRepairItems && canCreateRepair && (
          <ScmActionButton
            icon="heroicons:wrench-screwdriver"
            label="Create Repair Order"
            variant="info"
            onClick={handleCreateRepairOrder}
            disabled={runningAction}
          />
        )}
        {record.status === "decided" && hasScrapItems && canCreateScrap && (
          <ScmActionButton
            icon="heroicons:currency-dollar"
            label="Create Scrap Sale"
            variant="warning"
            onClick={handleCreateScrapSale}
            disabled={runningAction}
          />
        )}
        {record.status === "decided" && hasWastageItems && canCreateWastage && (
          <ScmActionButton
            icon="heroicons:exclamation-triangle"
            label="Create Wastage"
            variant="danger"
            onClick={handleCreateWastage}
            disabled={runningAction}
          />
        )}
        {record.canCancel && canApprove && (
          <ScmActionButton
            icon="heroicons:no-symbol"
            label={runningAction ? "Processing..." : "Cancel"}
            variant="danger"
            onClick={() => runAction(() => quarantineService.cancel(record.id), "Recheck entry cancelled.")}
            disabled={runningAction}
          />
        )}
      </ScmPageHeader>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      <section className="rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="inline-flex rounded-full bg-cyan-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300">
              Recovery command
            </div>
            <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              {record.sectorName || "Unassigned origin sector"}
            </h2>
            <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
              Recheck sector: {record.quarantineSectorName || "—"} • {formatSourceLabel(record.source)} • {record.sourceDisplayName || record.sourceReference || "No source reference"} • {record.totalItems} captured line{Number(record.totalItems || 0) === 1 ? "" : "s"}
            </p>
          </div>

          <div className="flex flex-col items-start gap-2 lg:items-end">
            <ScmStatusBadge status={record.status} />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {record.canDecide
                ? "Reviewers can assign repair, scrap, wastage, or return-to-stock decisions line by line."
                : record.canClose
                  ? "All lines have a decision and the entry can now post return-to-stock updates."
                  : record.status === "closed"
                    ? "This quarantine entry has been closed and routed into the selected recovery lanes."
                    : "This entry is still moving through the quarantine workflow."}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <SummaryCard
            label="Workflow"
            value={formatDecisionLabel(record.status)}
            note="Current lifecycle state for this quarantine entry."
            tone={buildLaneTone(record.status)}
          />
          <SummaryCard
            label="Held quantity"
            value={Number(record.totalQty || 0).toLocaleString()}
            note="Total stock quantity currently attached to this quarantine entry."
            tone="cyan"
          />
          <SummaryCard
            label="Hold value"
            value={formatCurrency(record.totalValue)}
            note="Estimated value still moving through quarantine review and downstream recovery."
            tone="amber"
          />
          <SummaryCard
            label="Pending decisions"
            value={pendingDecisionCount}
            note={pendingDecisionCount > 0 ? "Lines still waiting on disposition." : "All lines have a recorded disposition."}
            tone={pendingDecisionCount > 0 ? "rose" : "emerald"}
          />
          <SummaryCard
            label="Decided lines"
            value={decidedCount}
            note={`${record.returnItems?.length || 0} line${(record.returnItems?.length || 0) === 1 ? "" : "s"} tagged for return to stock.`}
            tone="slate"
          />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_320px]">
          <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-700/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Disposition brief</p>
            <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
              {record.description || "No quarantine narrative was recorded. Use the source reference, item conditions, and reviewer notes below as the working brief for recovery decisions."}
            </p>
            {record.remarks && (
              <div className="mt-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-3 text-sm text-slate-600 dark:border-slate-700/70 dark:bg-slate-900/60 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">Remarks:</span> {record.remarks}
              </div>
            )}
          </div>

          <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-700/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Quick trace</p>
            <div className="mt-3 space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Created by</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">{record.createdByName || "Unknown user"}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Reviewed by</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">{record.reviewedByName || "No reviewer recorded"}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Entry date</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">{record.entryDate || "-"}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_340px]">
        <div className="space-y-4">
          <ScmDetailSection
            title="Recheck profile"
            subtitle="Core intake metadata, source trace, ownership, and workflow visibility for this entry."
            onSync={syncRecordSections}
            syncing={loading || recordSyncing}
            syncDisabled={loading || recordSyncing || runningAction}
            syncLabel="Sync quarantine profile"
          >
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
              <ScmDetailItem label="Entry No" value={record.code} />
              <ScmDetailItem label="Origin sector" value={record.sectorName} />
              <ScmDetailItem label="Recheck sector" value={record.quarantineSectorName || "—"} />
              <ScmDetailItem label="Source" value={formatSourceLabel(record.source)} />
              <ScmDetailItem label="Entry Date" value={record.entryDate || "-"} />
              <ScmDetailItem label="Source Reference" value={record.sourceDisplayName || record.sourceReference || "-"} />
              <ScmDetailItem label="Created By" value={record.createdByName || "-"} />
              <ScmDetailItem label="Reviewed By" value={record.reviewedByName || "-"} />
              <ScmDetailItem label="Created At" value={record.createdAt || "-"} />
              <ScmDetailItem label="Updated At" value={record.updatedAt || "-"} />
              <ScmDetailItem label="Total Items" value={record.totalItems} />
              <ScmDetailItem label="Total Qty" value={record.totalQty} />
              {canReadPrice && (
                <ScmDetailItem label="Total Value" value={<span className="font-semibold text-amber-600">{formatCurrency(record.totalValue)}</span>} />
              )}
              <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Disposition queue"
            subtitle="Review each isolated line, capture the disposition decision, and keep audit remarks attached to the exact stock movement."
            onSync={syncRecordSections}
            syncing={loading || recordSyncing}
            syncDisabled={loading || recordSyncing || runningAction}
            syncLabel="Sync disposition queue"
          >
            <div className="mb-4 rounded-2xl border border-cyan-200 bg-cyan-50/80 px-4 py-3 text-sm text-cyan-900 dark:border-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-100">
              Pending lines stay in review until a disposition is recorded. Once all decisions are captured, the entry can push return-to-stock quantities and spawn repair, scrap sale, or wastage flows from the same record.
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
              <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
                <thead className="bg-slate-100 dark:bg-slate-700/50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">#</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Product</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Serial no</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Qty</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">UOM</th>
                    {canReadPrice && (
                  <>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Unit cost</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Total</th>
                    </>
                    )}
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Product condition</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Decision</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Transferable</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Batch</th>
                    {showCheckboxes && (
                      <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={allPendingSelected}
                          onChange={toggleSelectAll}
                          className="h-4 w-4 rounded border-slate-300 text-green-600 focus:ring-green-500 dark:border-slate-600"
                        />
                      </th>
                    )}
                    {record.canDecide && canDecideItems && (
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
                  {(record.items || []).map((item, index) => (
                    <React.Fragment key={item.id || item.productId || item.batchNo || item.serialNo || `quarantine-detail-item-${index}`}>
                      <tr>
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{index + 1}</td>
                        <td className="px-4 py-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">{item.productName}</p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.sku || "No SKU"}</p>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-200 break-words max-w-[220px]">
                          {item.serialNo ? String(item.serialNo).split(",").map((s) => s.trim()).filter(Boolean).map((s) => <div key={s}>{s}</div>) : "-"}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-700 dark:text-slate-200">{item.quantity}</td>
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{item.uom || item.unit?.name || "-"}</td>
                        {canReadPrice && (
                          <>
                        <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-200">{formatCurrency(item.unitCost)}</td>
                        <td className="px-4 py-3 text-right font-medium text-amber-600">{formatCurrency(item.totalCost)}</td>

                        </>
                        )}
                        <td className="px-4 py-3">
                          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${conditionBadge[item.condition] || conditionBadge.other}`}>
                            {formatDecisionLabel(item.condition)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${decisionBadge[item.decision] || decisionBadge.pending}`}>
                              {formatDecisionLabel(item.decision)}
                            </span>
                            {item.decision !== "pending" && (
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Qty {Number(item.decisionQty || 0).toLocaleString()}
                                {item.productType ? ` • Type: ${item.productType}` : ""}
                                {item.decisionRemarks ? ` • ${item.decisionRemarks}` : ""}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <TransferableCell
                            item={item}
                            canEdit={canEditTransferable}
                            busy={updatingTransferableId === item.id}
                            onChange={(value) => handleTransferableChange(item, value)}
                          />
                        </td>
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{item.batchNo || item.lotNo || item.serialNo || "-"}</td>
                        {showCheckboxes && (
                          <td className="px-4 py-3 text-center">
                            {item.decision === "pending" ? (
                              <input
                                type="checkbox"
                                checked={selectedItemIds.includes(item.id)}
                                onChange={() => toggleItemSelection(item.id)}
                                className="h-4 w-4 rounded border-slate-300 text-green-600 focus:ring-green-500 dark:border-slate-600"
                              />
                            ) : (
                              <span className="text-xs text-slate-400">Recorded</span>
                            )}
                          </td>
                        )}
                        {record.canDecide && canDecideItems && (
                          <td className="px-4 py-3 text-right">
                            {item.decision === "pending" ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setDecidingItemId(item.id);
                                  setDecisionForm({
                                    decision: "repair",
                                    decisionQty: item.quantity,
                                    remarks: "",
                                    productType: "",
                                    serialNumbers: [],
                                    ...DEFAULT_RETURN_DECISION_DESTINATION,
                                  });
                                }}
                                className="rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 dark:bg-blue-900/30 dark:text-blue-300 dark:hover:bg-blue-900/50"
                              >
                                Decide
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">Recorded</span>
                            )}
                          </td>
                        )}
                      </tr>

                      {decidingItemId === item.id && (
                        <tr className="bg-blue-50/50 dark:bg-blue-900/10">
                          <td colSpan={itemColumnSpan} className="px-4 py-4">
                           <div className="grid gap-4 lg:grid-cols-[170px_170px_100px_minmax(210px,1fr)_minmax(140px,1fr)_auto] lg:items-end">
                              <div>
                                <label className="pb-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Decision</label>
                                <ScmSearchableSelect
                                  value={decisionForm.decision}
                                  onChange={(value) =>
                                    setDecisionForm((current) => {
                                      const nextDecision = value || "repair";

                                      return {
                                        ...current,
                                        decision: nextDecision,
                                        productType: ["scrap", "wastage"].includes(nextDecision)
                                          ? current.productType
                                          : "",
                                      };
                                    })
                                  }
                                  options={DECISION_OPTIONS}
                                  placeholder="Select decision"
                                  isClearable={false}
                                  isDisabled={runningAction}
                                />
                              </div>
                              {["scrap", "wastage"].includes(decisionForm.decision) && (
                                <div>
                                  <label className="pb-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                                    Product Type{" "}
                                    <span className="text-rose-500">*</span>
                                  </label>

                                  <ScmSearchableSelect
                                    value={decisionForm.productType}
                                    onChange={(value) =>
                                      setDecisionForm((current) => ({
                                        ...current,
                                        productType: value || "",
                                      }))
                                    }
                                    options={PRODUCT_TYPE_OPTIONS}
                                    placeholder="Select product type"
                                    isClearable={false}
                                    isDisabled={runningAction}
                                  />
                                </div>
                              )}
                              <div>
                                <label className="pb-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Qty</label>
                                <input
                                  type="number"
                                  min="0"
                                  max={item.quantity}
                                  value={decisionForm.decisionQty}
                                  onChange={(event) => setDecisionForm((current) => ({ ...current, decisionQty: event.target.value, serialNumbers: current.serialNumbers.slice(0, Math.max(0, Math.floor(Number(event.target.value) || 0))) }))}
                                  className={`${FORM_CONTROL_CLASS} text-right`}
                                />
                              </div>
                              {isDecisionSerialTracked(item) && (
                                <DecisionSerialPicker
                                  options={parseDecisionSerials(item.serialNo)}
                                  selected={decisionForm.serialNumbers}
                                  onChange={(serialNumbers) => setDecisionForm((current) => ({ ...current, serialNumbers }))}
                                  quantity={decisionForm.decisionQty}
                                  disabled={runningAction}
                                />
                              )}
                              <div>
                                <label className="pb-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Remarks</label>
                                <textarea
                                  rows={2}
                                  value={decisionForm.remarks}
                                  onChange={(event) => setDecisionForm((current) => ({ ...current, remarks: event.target.value }))}
                                  className={TEXTAREA_CLASS}
                                  placeholder="Add reviewer notes for this disposition decision."
                                />
                              </div>
                              <div className="flex flex-wrap justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleDecideItem(item.id)}
                                  disabled={runningAction}
                                  className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {runningAction ? "Saving..." : "Confirm"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDecidingItemId(null)}
                                  className="rounded-xl bg-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                            <div className="mt-4">
                              <QuarantineStockBalances
                                show={canDecideItems}
                                lines={[item]}
                                sectors={balanceSectors}
                              />
                            </div>
                            {decisionForm.decision === "return_to_stock" && (
                              <div className="mt-4">
                                <QuarantineReturnDecisionPanel
                                  sourceSectorId={record?.sectorId}
                                  sourceSectorName={record?.sectorName}
                                  value={{
                                    returnDestination: decisionForm.returnDestination,
                                    mainSectorId: decisionForm.mainSectorId,
                                  }}
                                  onChange={(next) =>
                                    setDecisionForm((current) => ({
                                      ...current,
                                      returnDestination: next.returnDestination,
                                      mainSectorId: next.mainSectorId || null,
                                    }))
                                  }
                                  lines={[item]}
                                  showBalance={canDecideItems}
                                  disabled={runningAction}
                                />
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            {showCheckboxes && selectedItemIds.length > 0 && (
              <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                      {selectedItemIds.length} item{selectedItemIds.length === 1 ? "" : "s"} selected
                    </span>
                    <span className="text-xs text-emerald-700 dark:text-emerald-300">
                      Total qty: {Number(selectedTotalQty).toLocaleString()}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="text-xs font-medium text-emerald-700 underline transition hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-emerald-100"
                  >
                    Clear selection
                  </button>
                </div>

                <div
                  className={`grid gap-4 lg:items-end ${
                    ["scrap", "wastage"].includes(bulkDecision.decision)
                      ? "lg:grid-cols-[200px_220px_minmax(0,1fr)_auto]"
                      : "lg:grid-cols-[200px_minmax(0,1fr)_auto]"
                  }`}
                >
                  <div>
                    <label className="pb-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Decision</label>
                    <ScmSearchableSelect
                      value={bulkDecision.decision}
                      onChange={(value) =>
                        setBulkDecision((current) => {
                          const nextDecision = value || "repair";
                          return {
                            ...current,
                            decision: nextDecision,
                            productType: ["scrap", "wastage"].includes(nextDecision)
                              ? current.productType
                              : "",
                          };
                        })
                      }
                      options={DECISION_OPTIONS}
                      placeholder="Select decision"
                      isClearable={false}
                      isDisabled={runningAction}
                    />
                  </div>
                  {["scrap", "wastage"].includes(bulkDecision.decision) && (
                    <div>
                      <label className="pb-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                        Product Type <span className="text-rose-500">*</span>
                      </label>
                      <ScmSearchableSelect
                        value={bulkDecision.productType}
                        onChange={(value) =>
                          setBulkDecision((current) => ({ ...current, productType: value || "" }))
                        }
                        options={PRODUCT_TYPE_OPTIONS}
                        placeholder="Select product type"
                        isClearable={false}
                        isDisabled={runningAction}
                      />
                    </div>
                  )}
                  <div>
                    <label className="pb-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Remarks</label>
                    <textarea
                      rows={2}
                      value={bulkDecision.remarks}
                      onChange={(event) => setBulkDecision((current) => ({ ...current, remarks: event.target.value }))}
                      className={TEXTAREA_CLASS}
                      placeholder="Add reviewer notes for this bulk disposition decision."
                      disabled={runningAction}
                    />
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleBulkDecide}
                      disabled={runningAction}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {runningAction ? "Deciding..." : `Apply to ${selectedItemIds.length} Item${selectedItemIds.length === 1 ? "" : "s"}`}
                    </button>
                    <button
                      type="button"
                      onClick={clearSelection}
                      disabled={runningAction}
                      className="rounded-xl bg-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-300 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
                <div className="mt-4">
                  <QuarantineStockBalances
                    show={canDecideItems}
                    lines={pendingItems.filter((entry) => selectedItemIds.includes(entry.id))}
                    sectors={balanceSectors}
                  />
                </div>
                {bulkDecision.decision === "return_to_stock" && (
                  <div className="mt-4">
                    <QuarantineReturnDecisionPanel
                      sourceSectorId={record?.sectorId}
                      sourceSectorName={record?.sectorName}
                      value={{
                        returnDestination: bulkDecision.returnDestination,
                        mainSectorId: bulkDecision.mainSectorId,
                      }}
                      onChange={(next) =>
                        setBulkDecision((current) => ({
                          ...current,
                          returnDestination: next.returnDestination,
                          mainSectorId: next.mainSectorId || null,
                        }))
                      }
                      lines={pendingItems.filter((entry) => selectedItemIds.includes(entry.id))}
                      showBalance={canDecideItems}
                      disabled={runningAction}
                    />
                  </div>
                )}
              </div>
            )}
          </ScmDetailSection>

          {record.stockReturnHistory?.length > 0 && (
            <ScmDetailSection title="Stock return history" subtitle="Posted return destinations for cleared quarantine lines.">
              <ScmItemsTable
                columns={[
                  { key: "productName", label: "Product" },
                  { key: "returnQty", label: "Qty", align: "right" },
                  { key: "returnSectorName", label: "Destination sector" },
                  { key: "returnDestination", label: "Destination type" },
                  { key: "returnedAt", label: "Returned at" },
                ]}
                rows={record.stockReturnHistory}
              />
            </ScmDetailSection>
          )}

          {record.decidedItems?.length > 0 && (
            <ScmDetailSection
              title="Decision timeline"
              subtitle="Recorded checkpoints and trace metadata for this quarantine batch."
              onSync={syncRecordSections}
              syncing={loading || recordSyncing}
              syncDisabled={loading || recordSyncing || runningAction}
              syncLabel="Sync decision timeline"
            >
              <ScmItemsTable headers={["Checkpoint", "Date / Ref", "Signal"]} rows={timelineRows} />
            </ScmDetailSection>
          )}
        </div>

        <section className="min-w-0 rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90 xl:sticky xl:top-4 xl:self-start">
          <div>
            <div className="mb-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Recovery context
            </div>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">Operational side rail</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Decision mix, downstream readiness, and workflow hints for the current quarantine entry.
            </p>
          </div>

          <div className="mt-4 space-y-3">
            <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Decision mix</p>
              <div className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                <div className="flex items-center justify-between gap-3">
                  <span>Repair</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{record.repairItems?.length || 0}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>Scrap</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{record.scrapItems?.length || 0}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>Wastage</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{record.wastageItems?.length || 0}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>Return to stock</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{record.returnItems?.length || 0}</span>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Downstream readiness</p>
              <p className="mt-2 text-sm leading-6 text-cyan-900/80 dark:text-cyan-100/80">
                {record.status === "decided"
                  ? "This entry is ready to branch into repair, scrap sale, wastage, and return-to-stock flows according to the recorded item decisions."
                  : record.canDecide
                    ? "Downstream create actions remain locked until item-level dispositions are fully recorded."
                    : "Keep the workflow moving through submit or review before downstream recovery actions become available."}
              </p>
            </div>

            <div className="rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Workflow hint</p>
              <p className="mt-2 text-sm leading-6 text-amber-900/80 dark:text-amber-100/80">
                {record.canSubmit
                  ? "Submit the draft once the intake narrative and item list are complete so a reviewer can take ownership."
                  : record.canStartReview
                    ? "Start review to unlock line-level decisions for the quarantine stock." 
                    : record.canClose
                      ? "Post return-to-stock updates now that every line has a recorded decision."
                      : record.status === "closed"
                        ? "Use the linked downstream documents to continue repair, scrap, wastage, or stock restoration work."
                        : "This entry is currently waiting on upstream workflow changes or downstream document creation."}
              </p>
            </div>
          </div>
        </section>
      </div>

      <StockReturnModal
        open={returnOpen}
        onClose={() => setReturnOpen(false)}
        title="Return cleared items to stock"
        subtitle="Choose whether returned quarantine stock should land in the source sector or company main inventory."
        companyId={record?.companyId}
        sourceSectorId={record?.sectorId}
        sourceSectorName={record?.sectorName}
        lines={(record?.returnItems || []).map((item) => ({
          id: item.id,
          productName: item.productName,
          maxQty: item.decisionQty,
          defaultQty: item.decisionQty,
        }))}
        running={runningAction}
        onSubmit={async (payload) => {
          await runAction(
            () => quarantineService.returnToStock(record.id, payload),
            "Return-to-stock actions posted and entry closed.",
          );
          setReturnOpen(false);
        }}
      />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="quarantine_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}