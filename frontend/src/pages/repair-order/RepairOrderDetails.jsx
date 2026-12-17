import React, { useCallback, useEffect, useMemo, useState,useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmSearchableSelect, ScmStatusBadge, StockReturnModal } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import RepairOrderService from "@/services/RepairOrderService";
import useSidebar from "@/hooks/useSidebar";
import ProductService from "@/services/ProductService";
import { sectorLabel } from "@/services/SectorService";
import RepairMaterialsEditor, { materialToRow } from "./RepairMaterialsEditor";

const repairOrderService = new RepairOrderService();
const productService = new ProductService();

const FORM_CONTROL_CLASS = "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const TEXTAREA_CLASS = "min-h-[72px] w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

const OUTCOME_OPTIONS = [
  { value: "repaired", label: "Fully Repaired" },
  { value: "partially_repaired", label: "Partially Repaired" },
  { value: "scrap_sale", label: "Scrap Sale" },
  { value: "wastage", label: "Wastage" },
];

const OUTCOME_BADGES = {
  pending: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  repaired: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  partially_repaired: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  unrepairable: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  scrap_sale: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300",
  wastage: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
};

// Outcomes where the whole line failed; "unrepairable" is the legacy value (treated as wastage).
const FAILED_OUTCOMES = ["scrap_sale", "wastage", "unrepairable"];

const FAILED_DISPOSITION_OPTIONS = [
  { value: "scrap_sale", label: "Scrap Sale" },
  { value: "wastage", label: "Wastage" },
  { value: "return_to_sector", label: "Return to sector" },
];

const FAILED_DISPOSITION_LABELS = {
  scrap_sale: "Scrap sale",
  wastage: "Wastage",
  return_to_sector: "Return to sector",
};

const FAILED_DISPOSITION_HINTS = {
  scrap_sale: "A draft Scrap Sale is created for the failed units.",
  wastage: "A draft Wastage is created for the failed units.",
  return_to_sector: "Failed units go back to the quarantine sector; no draft is created.",
};

const OUTCOME_HINTS = {
  scrap_sale: "A draft Scrap Sale will be created when the order is completed.",
  wastage: "A draft Wastage will be created when the order is completed.",
};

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

const COST_STATUSES = ["reserved", "consumed"];

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

// Material cost per repair line (keyed by repair item id) + materials not tied to any line.
function buildMaterialCostMap(materials = []) {
  const map = {};
  let unassigned = 0;

  (materials || []).forEach((material) => {
    if (material.status && !COST_STATUSES.includes(material.status)) return;

    const total = Number(material.totalCost ?? Number(material.quantity || 0) * Number(material.unitCost || 0));
    const itemId = material.repairOrderItemId ?? material.repair_order_item_id;

    if (itemId) {
      map[itemId] = (map[itemId] || 0) + total;
    } else {
      unassigned += total;
    }
  });

  return { map, unassigned: round2(unassigned) };
}

function formatRepairTypeLabel(value) {
  return value === "external" ? "External Vendor" : "Internal Workshop";
}

function formatOutcomeLabel(value) {
  return String(value || "pending")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getRepairTypeTone(value) {
  return value === "external"
    ? "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300"
    : "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300";
}

function buildWorkshopLabel(record = {}) {
  if (record.repairType === "external") {
    return record.repairVendorName || "Vendor / workshop pending";
  }

  return "Internal workshop";
}

function buildStatusTone(status) {
  if (status === "completed" || status === "returned_to_stock") {
    return "emerald";
  }

  if (status === "in_repair") {
    return "rose";
  }

  if (status === "pending_approval" || status === "approved") {
    return "amber";
  }

  return "slate";
}

function buildOutcomeDraft(item, autoCost = 0) {
  const quantity = Number(item.quantity || 0);
  const repairOutcome = item.repairOutcome || "pending";

  if (repairOutcome === "repaired") {
    return {
      itemId: item.id,
      repairOutcome,
      repairedQty: Number(item.repairedQty || quantity),
      failedQty: Number(item.failedQty || 0),
      actualRepairCost: Number(item.actualRepairCost || autoCost || 0),
      repairNotes: item.repairNotes || "",
    };
  }

  if (FAILED_OUTCOMES.includes(repairOutcome)) {
    return {
      itemId: item.id,
      repairOutcome: repairOutcome === "unrepairable" ? "wastage" : repairOutcome,
      repairedQty: Number(item.repairedQty || 0),
      failedQty: Number(item.failedQty || quantity),
      actualRepairCost: Number(item.actualRepairCost || autoCost || 0),
      repairNotes: item.repairNotes || "",
    };
  }

  if (repairOutcome === "partially_repaired") {
    return {
      itemId: item.id,
      repairOutcome,
      repairedQty: Number(item.repairedQty || quantity),
      failedQty: Number(item.failedQty || 0),
      actualRepairCost: Number(item.actualRepairCost || autoCost || 0),
      repairNotes: item.repairNotes || "",
    };
  }

  return {
    itemId: item.id,
    repairOutcome: "repaired",
    repairedQty: quantity,
    failedQty: 0,
    actualRepairCost: Number(item.actualRepairCost || autoCost || 0),
    repairNotes: item.repairNotes || "",
  };
}

// Repaired + failed must equal the line quantity: changing one recalculates the other,
// and the outcome follows the split.
function applyQtyChange(current, field, rawValue, quantity) {
  const typed = rawValue === "" ? "" : Math.min(Math.max(Number(rawValue) || 0, 0), quantity);
  const typedNumber = typed === "" ? 0 : typed;
  const other = Math.round((quantity - typedNumber) * 10000) / 10000;

  const repairedQty = field === "repairedQty" ? typed : other;
  const failedQty = field === "failedQty" ? typed : other;
  const repairedNumber = Number(repairedQty || 0);

  let repairOutcome;
  if (repairedNumber >= quantity) {
    repairOutcome = "repaired";
  } else if (repairedNumber > 0) {
    repairOutcome = "partially_repaired";
  } else {
    repairOutcome = ["scrap_sale", "wastage"].includes(current.repairOutcome) ? current.repairOutcome : "wastage";
  }

  return {
    ...current,
    repairedQty,
    failedQty,
    repairOutcome,
    failedDisposition:
      repairOutcome === "scrap_sale" || repairOutcome === "wastage"
        ? repairOutcome
        : current.failedDisposition || "wastage",
  };
}

function applyOutcomePreset(outcome, quantity, currentDraft) {
  if (outcome === "repaired") {
    return {
      ...currentDraft,
      repairOutcome: outcome,
      repairedQty: quantity,
      failedQty: 0,
    };
  }

  if (FAILED_OUTCOMES.includes(outcome)) {
    return {
      ...currentDraft,
      repairOutcome: outcome,
      repairedQty: 0,
      failedQty: quantity,
      failedDisposition: outcome === "unrepairable" ? "wastage" : outcome,
    };
  }

  const repairedQty = Number(currentDraft.repairedQty || 0);
  const failedQty = Number(currentDraft.failedQty || 0);

  if (Math.abs((repairedQty + failedQty) - quantity) > 0.0001) {
    return {
      ...currentDraft,
      repairOutcome: outcome,
      repairedQty: quantity,
      failedQty: 0,
    };
  }

  return {
    ...currentDraft,
    repairOutcome: outcome,
  };
}

export default function RepairOrderDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [outcomeEditing, setOutcomeEditing] = useState(null);
  const [returnOpen, setReturnOpen] = useState(false);
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [materialRows, setMaterialRows] = useState([]);
  const [materialsDirty, setMaterialsDirty] = useState(false);
  const [products, setProducts] = useState([]);
  const [materialSectorId, setMaterialSectorId] = useState(null);
  const [sectorOptions, setSectorOptions] = useState([]);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.repairOrder.read], user?.permissions || []);
  const canReadPrice = authorizationService.canRender([permissions.repairOrder.price], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.repairOrder.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.repairOrder.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.repairOrder.print], user?.permissions || []);
  const printView = useDocumentPrintView("repair_order_summary_report", { canPrint });

  const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadRecord = useCallback(async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const data = await repairOrderService.getOne(id);
      setRecord(data);
    } catch (loadError) {
      setError(repairOrderService.getErrorMessage(loadError, "Failed to load repair order."));
      setRecord(null);
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }, [id]);

  const refreshRecord = useCallback(async () => {
    const data = await repairOrderService.getOne(id);
    setRecord(data);
    return data;
  }, [id]);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    loadRecord();
  }, [canRead, loadRecord]);

  // Reset the editable material list whenever fresh data is loaded from the server.
  useEffect(() => {
    if (!record) return;
    setMaterialRows((record.materials || []).map((material) => materialToRow(material)));
    setMaterialsDirty(false);

    const firstWithSector = (record.materials || []).find((material) => material.sectorId ?? material.sector_id);
    const initialSector =
      firstWithSector?.sectorId ??
      firstWithSector?.sector_id ??
      record.quarantine_entry?.quarantineSectorId ??
      record.quarantine_entry?.sectorId ??
      record.returnSectorId ??
      null;
    setMaterialSectorId(initialSector ? String(initialSector) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record?.materials]);

  useEffect(() => {
    if (!canUpdate) return;
    productService
      .getSelector({ status: "approved", limit: 10000 })
      .then((list) => setProducts(productService.normalizeList(list)))
      .catch(() => {});
  }, [canUpdate]);

  useEffect(() => {
    if (!canUpdate) return;
    repairOrderService
      .getMaterialSectors()
      .then((list) => setSectorOptions((list || []).map((sector) => ({ value: String(sector.id), label: sectorLabel(sector) }))))
      .catch(() => {});
  }, [canUpdate]);

  const materialCosts = useMemo(() => buildMaterialCostMap(record?.materials), [record?.materials]);

  // Auto actual cost for a line = estimated repair cost + materials used on that line.
  const autoCostFor = (item) => round2(Number(item.estimatedRepairCost || 0) + (materialCosts.map[item.id] || 0));

  const syncRecordSections = async () => {
    setRecordSyncing(true);
    setError("");

    try {
      await refreshRecord();
    } catch (loadError) {
      const message = repairOrderService.getErrorMessage(loadError, "Failed to refresh repair order details.");
      setError(message);
      toast.error(message);
    } finally {
      setRecordSyncing(false);
    }
  };

  const runAction = async (successMessage, action) => {
    setActionBusy(true);
    setError("");

    try {
      await action();
      await refreshRecord();
      toast.success(successMessage);
    } catch (actionError) {
      const message = repairOrderService.getErrorMessage(actionError, "Repair order action failed.");
      setError(message);
      toast.error(message);
    } finally {
      setActionBusy(false);
    }
  };

  const beginOutcomeEdit = (item) => {
    setOutcomeEditing({
      ...buildOutcomeDraft(item, autoCostFor(item)),
      failedDisposition:
        item.failedDisposition ||
        (["scrap_sale", "wastage"].includes(item.repairOutcome) ? item.repairOutcome : "wastage"),
    });
  };

  const saveOutcome = (item) => {
    if (!outcomeEditing || outcomeEditing.itemId !== item.id) {
      return;
    }

    const repairedQty = Number(outcomeEditing.repairedQty || 0);
    const failedQty = Number(outcomeEditing.failedQty || 0);
    const actualRepairCost = Number(outcomeEditing.actualRepairCost || 0);
    const quantity = Number(item.quantity || 0);

    if (repairedQty < 0 || failedQty < 0) {
      toast.error("Repair quantities must be zero or greater.");
      return;
    }

    if (actualRepairCost < 0) {
      toast.error("Actual repair cost must be zero or greater.");
      return;
    }

    if (Math.abs((repairedQty + failedQty) - quantity) > 0.0001) {
      toast.error("Repaired and failed quantities must exactly match the queued quantity.");
      return;
    }

    if (repairedQty + 0.0001 < Number(item.releasedQty || 0)) {
      toast.error(`${item.releasedQty} unit(s) were already sent back to stock, so the repaired quantity cannot be lower.`);
      return;
    }

    setRecord((current) => ({
      ...current,
      items: current.items.map((entry) => entry.id === item.id ? {
        ...entry,
        repairOutcome: outcomeEditing.repairOutcome,
        failedDisposition: failedQty > 0 ? outcomeEditing.failedDisposition || "wastage" : null,
        repairedQty,
        failedQty,
        actualRepairCost,
        repairNotes: outcomeEditing.repairNotes,
      } : entry),
    }));
    setOutcomeEditing(null);
  };

  const buildCompletionPayload = () => {
    const items = record?.items || [];

    if (!items.length) {
      throw new Error("No items are queued for repair completion.");
    }

    return items.map((item) => {
      const repairedQty = Number(item.repairedQty || 0);
      const failedQty = Number(item.failedQty || 0);
      const quantity = Number(item.quantity || 0);

      if (!item.repairOutcome || item.repairOutcome === "pending") {
        throw new Error("Record outcomes for every repair item before completing the order.");
      }

      if (Math.abs((repairedQty + failedQty) - quantity) > 0.0001) {
        throw new Error(`Repair outcome quantities must match the queued quantity for ${item.productName || item.product?.productName || `item ${item.id}`}.`);
      }

      return {
        id: item.id,
        repairOutcome: item.repairOutcome === "unrepairable" ? "wastage" : item.repairOutcome,
        failedDisposition: failedQty > 0 ? item.failedDisposition || "wastage" : null,
        repairedQty,
        failedQty,
        actualRepairCost: Number(item.actualRepairCost || 0),
        repairNotes: item.repairNotes || "",
      };
    });
  };

  const handleMaterialRowsChange = (next) => {
    setMaterialRows(next);
    setMaterialsDirty(true);
  };

  const handleMaterialSectorChange = (value) => {
    const next = value ? String(value) : null;
    if (next === materialSectorId) return;

    setMaterialSectorId(next);
    setMaterialRows((rows) => rows.map((row) => ({ ...row, sectorId: next })));
    setMaterialsDirty(true);
  };

  const saveMaterials = async () => {
    if (materialRows.some((row) => row.productId && !(Number(row.quantity) > 0))) {
      toast.error("Each repair material needs a quantity greater than zero.");
      return;
    }

    const rows = materialRows
      .filter((row) => row.productId && Number(row.quantity) > 0)
      .map((row) => ({ ...row, sectorId: materialSectorId || row.sectorId || null }));
    await runAction("Repair materials saved.", () => repairOrderService.syncMaterials(id, rows, record?.materials || []));
  };

  const handleComplete = async () => {
    if (materialsDirty) {
      toast.error("Save the repair material changes before completing the order.");
      return;
    }

    if (outcomeEditing) {
      toast.error("Save or cancel the current line outcome before completing the order.");
      return;
    }

    let itemOutcomes;
    try {
      itemOutcomes = buildCompletionPayload();
    } catch (completionError) {
      toast.error(completionError.message);
      return;
    }

    await runAction("Repair order completed.", () => repairOrderService.complete(id, itemOutcomes));
  };

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Repair order access required"
        message="This account does not have repair order read permission."
      />
    );
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        Loading repair order...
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
    return <div className="py-20 text-center text-slate-500">Repair order not found.</div>;
  }

  const items = record.items || [];
  const pendingItemCount = items.filter((item) => !item.repairOutcome || item.repairOutcome === "pending").length;
  const repairedQtyTotal = items.reduce((sum, item) => sum + Number(item.repairedQty || 0), 0);
  const failedQtyTotal = items.reduce((sum, item) => sum + Number(item.failedQty || 0), 0);
  const repairedItemCount = items.filter((item) => item.repairOutcome === "repaired").length;
  const partialItemCount = items.filter((item) => item.repairOutcome === "partially_repaired").length;
  const scrapSaleItemCount = items.filter((item) => item.repairOutcome === "scrap_sale").length;
  const wastageItemCount = items.filter((item) => ["wastage", "unrepairable"].includes(item.repairOutcome)).length;
  const timelineRows = [
    ["Order created", record.createdAt || record.repairDate || "-", record.createdByName ? `By ${record.createdByName}` : "Created in SCM"],
    ["Approval", record.approvedAt || "-", record.approvedByName || "Not approved yet"],
    ["Completion", record.completedAt || "-", record.completedByName || "Not completed yet"],
    ["Return sector", record.return_sector?.name || "-", record.quarantine_entry?.entryNo || "No quarantine reference"],
  ];
  const isInRepair = record.status === "in_repair";
  const interactionLocked = recordSyncing || actionBusy;

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader title={record.code} subtitle="Repair order details" backLink="/repair-orders">
        <ScmActionButton
          icon="heroicons:arrow-path"
          label="Refresh"
          variant="secondary"
          onClick={syncRecordSections}
          disabled={loading || recordSyncing || actionBusy}
        />
        <ScmActionButton
          icon="heroicons:printer"
          label="Preview Print"
          variant="secondary"
          onClick={() => printView.openSinglePreview(record)}
          disabled={!canPrint || loading || recordSyncing || actionBusy}
        />
        {record.canEdit && canUpdate && (
          <ScmActionButton
            icon="heroicons:pencil-square"
            label="Edit"
            variant="secondary"
            onClick={() => navigate(`/repair-order-update/${id}`)}
          />
        )}
        {record.canSubmit && canUpdate && (
          <ScmActionButton
            icon="heroicons:paper-airplane"
            label={actionBusy ? "Processing..." : "Submit"}
            variant="primary"
            onClick={() => runAction("Repair order submitted for approval.", () => repairOrderService.submit(id))}
            disabled={actionBusy}
          />
        )}
        {record.canApprove && canApprove && (
          <ScmActionButton
            icon="heroicons:check-badge"
            label={actionBusy ? "Processing..." : "Approve"}
            variant="success"
            onClick={() => runAction("Repair order approved.", () => repairOrderService.approve(id))}
            disabled={actionBusy}
          />
        )}
        {record.canStartRepair && canUpdate && (
          <ScmActionButton
            icon="heroicons:wrench-screwdriver"
            label={actionBusy ? "Processing..." : "Start Repair"}
            variant="info"
            onClick={() => runAction("Repair work started.", () => repairOrderService.startRepair(id))}
            disabled={actionBusy}
          />
        )}
        {record.canComplete && canUpdate && (
          <ScmActionButton
            icon="heroicons:check-circle"
            label={actionBusy ? "Processing..." : "Mark Complete"}
            variant="success"
            onClick={handleComplete}
            disabled={actionBusy}
          />
        )}
        {record.canRelease && canApprove && (
          <ScmActionButton
            icon="heroicons:arrow-uturn-left"
            label={actionBusy ? "Processing..." : "Send Repaired to Stock"}
            variant="primary"
            onClick={() => setReleaseOpen(true)}
            disabled={actionBusy || Boolean(outcomeEditing)}
          />
        )}
        {record.canReturnToStock && canApprove && (
          <ScmActionButton
            icon="heroicons:arrow-uturn-left"
            label={actionBusy ? "Processing..." : "Return to Stock"}
            variant="primary"
            onClick={() => setReturnOpen(true)}
            disabled={actionBusy}
          />
        )}
        {record.canCancel && canApprove && (
          <ScmActionButton
            icon="heroicons:x-circle"
            label={actionBusy ? "Processing..." : "Cancel"}
            variant="danger"
            onClick={() => runAction("Repair order cancelled.", () => repairOrderService.cancel(id))}
            disabled={actionBusy}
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
              Repair execution command
            </div>
            <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              {record.quarantineCode || "Manual repair intake"}
            </h2>
            <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
              <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${getRepairTypeTone(record.repairType)}`}>
                {formatRepairTypeLabel(record.repairType)}
              </span>
              <span className="mx-2">•</span>
              {buildWorkshopLabel(record)}
              <span className="mx-2">•</span>
              {record.totalItems} line{Number(record.totalItems || 0) === 1 ? "" : "s"}
            </p>
          </div>

          <div className="flex flex-col items-start gap-2 lg:items-end">
            <ScmStatusBadge status={record.status} />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {isInRepair
                ? "Capture repaired and failed quantities for every line before the order can be completed."
                : record.status === "completed"
                  ? "The repair work is complete and repaired units can now be posted back to inventory."
                  : record.status === "returned_to_stock"
                    ? "This order has already posted repaired quantities back into stock."
                    : "This order is still moving through approval and repair execution."}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <SummaryCard
            label="Workflow"
            value={record.status.replace(/_/g, " ")}
            note="Current lifecycle state for this repair order."
            tone={buildStatusTone(record.status)}
          />
          <SummaryCard
            label="Total quantity"
            value={Number(record.totalQty || 0).toLocaleString()}
            note="Units currently queued inside the repair order."
            tone="cyan"
          />
          {canReadPrice && (
                  <>
          <SummaryCard
            label="Estimated cost"
            value={formatCurrency(record.estimatedCost)}
            note="Expected cost baseline captured at draft time."
            tone="amber"
          />
          
          <SummaryCard
            label="Actual cost"
            value={formatCurrency(record.actualCost)}
            note="Actual repair cost only updates once item outcomes are captured."
            tone="emerald"
          />
          </>
        )}
          <SummaryCard
            label="Pending lines"
            value={pendingItemCount}
            note={`${Number(repairedQtyTotal || 0).toLocaleString()} repaired units and ${Number(failedQtyTotal || 0).toLocaleString()} failed units are currently recorded.`}
            tone={pendingItemCount > 0 ? "rose" : "slate"}
          />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_320px]">
          <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-700/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Repair brief</p>
            <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
              {record.description || "No repair narrative was recorded. Use the source quarantine reference, repair lane, and line-level outcome sheet below as the working execution brief for this order."}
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
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Workshop</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">{buildWorkshopLabel(record)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Return sector</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">{record.returnSectorName || "Return sector pending"}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Estimated duration</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">{Number(record.estimatedDays || 0)} day{Number(record.estimatedDays || 0) === 1 ? "" : "s"}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_340px]">
        <div className="space-y-4">
          <ScmDetailSection
            title="Repair profile"
            subtitle="Core source, timing, and ownership metadata for this repair order."
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={interactionLocked || Boolean(outcomeEditing)}
            syncLabel="Sync repair profile"
          >
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
              <ScmDetailItem label="Repair No" value={record.code} />
              <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
              <ScmDetailItem label="Repair Date" value={record.repairDate || "-"} />
              <ScmDetailItem label="Repair Lane" value={formatRepairTypeLabel(record.repairType)} />
              <ScmDetailItem label="Workshop" value={buildWorkshopLabel(record)} />
              <ScmDetailItem label="Recheck Ref" value={record.quarantine_entry?.entryNo || "-"} />
              <ScmDetailItem label="Return Sector" value={record.return_sector?.name || "-"} />
              <ScmDetailItem label="Created By" value={record.createdByName || "-"} />
              <ScmDetailItem label="Approved By" value={record.approvedByName || "-"} />
              <ScmDetailItem label="Approved At" value={record.approvedAt || "-"} />
              <ScmDetailItem label="Completed By" value={record.completedByName || "-"} />
              <ScmDetailItem label="Completed At" value={record.completedAt || "-"} />
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Repair queue"
            subtitle="Capture item-level outcomes here while the order is in repair, then complete the order once every line has a repaired and failed quantity recorded."
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={interactionLocked || Boolean(outcomeEditing)}
            syncLabel="Sync repair queue"
          >
            <div className="mb-4 rounded-2xl border border-cyan-200 bg-cyan-50/80 px-4 py-3 text-sm text-cyan-900 dark:border-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-100">
              The backend now requires a full set of line outcomes before completion. This page keeps the repair quantity split visible so completion cannot bypass the item-level recovery decision.
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
              <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
                <thead className="bg-slate-100 dark:bg-slate-700/50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">#</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Product</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Qty</th>
                    {canReadPrice && (
                  <>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Est. cost</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Material cost</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Actual cost<span className="block text-[10px] font-normal normal-case tracking-normal text-slate-400">est. + material</span></th>
                    </>
                    )}
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Outcome</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Repaired</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Failed</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Notes</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
                  {items.map((item, index) => {
                    const isEditing = outcomeEditing?.itemId === item.id;
                    const quantity = Number(item.quantity || 0);
                    const estimatedCost = Number(item.estimatedRepairCost || 0);
                    const materialCost = round2(materialCosts.map[item.id] || 0);
                    const autoCost = autoCostFor(item);
                    const hasRecordedCost = Number(item.actualRepairCost || 0) > 0;
                    const shownActual = hasRecordedCost ? Number(item.actualRepairCost) : autoCost;
                    const costAdjusted = hasRecordedCost && round2(item.actualRepairCost) !== autoCost;

                    return (
                      <tr key={item.id || item.quarantineItemId || item.productId || `repair-item-${index}`}>
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{index + 1}</td>
                        <td className="px-4 py-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">{item.productName || item.product?.productName || item.productId}</p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.uom || item.unit?.name || "No UOM"}</p>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-700 dark:text-slate-200">
                          {quantity.toLocaleString()}
                          {Number(item.releasedQty) > 0 && (
                            <p className="mt-1 text-[10px] font-normal text-emerald-600">{Number(item.releasedQty).toLocaleString()} sent to stock</p>
                          )}
                        </td>
                        {canReadPrice && (
                          <>
                            <td className="px-4 py-3 text-right text-amber-600">{formatCurrency(estimatedCost)}</td>
                            <td className="px-4 py-3 text-right text-sky-600">{formatCurrency(materialCost)}</td>
                            {isEditing ? (
                              <td className="px-4 py-3 align-top">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={outcomeEditing.actualRepairCost}
                                  onChange={(event) => setOutcomeEditing((current) => ({ ...current, actualRepairCost: event.target.value }))}
                                  className={`${FORM_CONTROL_CLASS} text-right`}
                                />
                                <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                                  <span>{formatCurrency(estimatedCost)} + {formatCurrency(materialCost)}</span>
                                  <button
                                    type="button"
                                    onClick={() => setOutcomeEditing((current) => ({ ...current, actualRepairCost: autoCost }))}
                                    className="font-semibold text-emerald-600 hover:underline"
                                  >
                                    Auto
                                  </button>
                                </div>
                              </td>
                            ) : (
                              <td className="px-4 py-3 text-right">
                                <p className="text-emerald-600">{formatCurrency(shownActual)}</p>
                                <p className="mt-0.5 text-[10px] text-slate-400">
                                  {costAdjusted ? "Adjusted manually" : `${formatCurrency(estimatedCost)} + ${formatCurrency(materialCost)}`}
                                </p>
                              </td>
                            )}
                          </>
                        )}
                        {isEditing ? (
                          <>
                            <td className="min-w-[220px] px-4 py-3 align-top">
                              <ScmSearchableSelect
                                value={outcomeEditing.repairOutcome}
                                onChange={(value) => setOutcomeEditing((current) => applyOutcomePreset(value || "repaired", quantity, current))}
                                options={OUTCOME_OPTIONS}
                                placeholder="Select outcome"
                                isClearable={false}
                                isDisabled={actionBusy}
                              />
                              {OUTCOME_HINTS[outcomeEditing.repairOutcome] && (
                                <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">{OUTCOME_HINTS[outcomeEditing.repairOutcome]}</p>
                              )}
                            </td>
                            <td className="px-4 py-3 align-top">
                              <input
                                type="number"
                                min="0"
                                max={quantity}
                                value={outcomeEditing.repairedQty}
                                onChange={(event) => setOutcomeEditing((current) => applyQtyChange(current, "repairedQty", event.target.value, quantity))}
                                className={`${FORM_CONTROL_CLASS} text-right`}
                              />
                            </td>
                            <td className="px-4 py-3 align-top">
                              <input
                                type="number"
                                min="0"
                                max={quantity}
                                value={outcomeEditing.failedQty}
                                onChange={(event) => setOutcomeEditing((current) => applyQtyChange(current, "failedQty", event.target.value, quantity))}
                                className={`${FORM_CONTROL_CLASS} text-right`}
                              />
                              {outcomeEditing.repairOutcome === "partially_repaired" && Number(outcomeEditing.failedQty) > 0 && (
                                <div className="mt-2 min-w-[160px]">
                                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                                    Failed qty action
                                  </p>
                                  <select
                                    value={outcomeEditing.failedDisposition || "wastage"}
                                    onChange={(event) => setOutcomeEditing((current) => ({ ...current, failedDisposition: event.target.value }))}
                                    className={FORM_CONTROL_CLASS}
                                  >
                                    {FAILED_DISPOSITION_OPTIONS.map((option) => (
                                      <option key={option.value} value={option.value}>{option.label}</option>
                                    ))}
                                  </select>
                                  <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                                    {FAILED_DISPOSITION_HINTS[outcomeEditing.failedDisposition || "wastage"]}
                                  </p>
                                </div>
                              )}
                            </td>
                            <td className="min-w-[220px] px-4 py-3 align-top">
                              <textarea
                                rows={2}
                                value={outcomeEditing.repairNotes}
                                onChange={(event) => setOutcomeEditing((current) => ({ ...current, repairNotes: event.target.value }))}
                                className={TEXTAREA_CLASS}
                                placeholder="Add repair notes for this line."
                              />
                            </td>
                            <td className="px-4 py-3 text-right align-top">
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => saveOutcome(item)}
                                  className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                                >
                                  Apply
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setOutcomeEditing(null)}
                                  className="rounded-xl bg-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-4 py-3">
                              <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${OUTCOME_BADGES[item.repairOutcome || "pending"] || OUTCOME_BADGES.pending}`}>
                                {formatOutcomeLabel(item.repairOutcome || "pending")}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-200">{Number(item.repairedQty || 0).toLocaleString()}</td>
                            <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-200">
                              {Number(item.failedQty || 0).toLocaleString()}
                              {Number(item.failedQty || 0) > 0 && FAILED_DISPOSITION_LABELS[item.failedDisposition] && (
                                <p className="mt-0.5 text-[10px] text-slate-400">→ {FAILED_DISPOSITION_LABELS[item.failedDisposition]}</p>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">{item.repairNotes || "-"}</td>
                            <td className="px-4 py-3 text-right">
                              {isInRepair && canUpdate ? (
                                <button
                                  type="button"
                                  onClick={() => beginOutcomeEdit(item)}
                                  className="rounded-xl bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 transition hover:bg-sky-100 dark:bg-sky-900/20 dark:text-sky-300 dark:hover:bg-sky-900/40"
                                >
                                  {item.repairOutcome && item.repairOutcome !== "pending" ? "Edit" : "Record"}
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">Locked</span>
                              )}
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {canReadPrice && materialCosts.unassigned > 0 && (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {formatCurrency(materialCosts.unassigned)} of materials are not assigned to a line (set "Used on") and are not counted in any line's cost.
              </p>
            )}
          </ScmDetailSection>

          <ScmDetailSection
            title="Repair materials"
            subtitle="Materials used for this repair. Reserved materials are deducted from the quarantine sector's stock when the order is completed."
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={interactionLocked || Boolean(outcomeEditing)}
            syncLabel="Sync repair materials"
          >
            {record.canManageMaterials && canUpdate && (
              <div className="mb-3 max-w-sm">
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Issue materials from (stock sector)
                </p>
                <ScmSearchableSelect
                  value={materialSectorId}
                  onChange={handleMaterialSectorChange}
                  options={sectorOptions}
                  placeholder="Select stock sector"
                  isClearable={false}
                  isDisabled={interactionLocked}
                />
              </div>
            )}
            <RepairMaterialsEditor
              rows={materialRows}
              onChange={handleMaterialRowsChange}
              products={products}
              repairItems={items}
              canEdit={Boolean(record.canManageMaterials && canUpdate)}
              canReadPrice={canReadPrice}
              disabled={interactionLocked}
              stockRepairOrderId={record.id}
              stockSectorId={materialSectorId}
            />
            {record.canManageMaterials && canUpdate && (
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={saveMaterials}
                  disabled={interactionLocked || !materialsDirty}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Save materials
                </button>
              </div>
            )}
          </ScmDetailSection>

          <ScmDetailSection
            title="Repair timeline"
            subtitle="Key checkpoints for approval, execution, completion, and stock return traceability."
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={interactionLocked || Boolean(outcomeEditing)}
            syncLabel="Sync repair timeline"
          >
            <ScmItemsTable headers={["Checkpoint", "Date / Ref", "Signal"]} rows={timelineRows} />
          </ScmDetailSection>
        </div>

        <section className="min-w-0 rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90 xl:sticky xl:top-4 xl:self-start">
          <div>
            <div className="mb-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Recovery context
            </div>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">Operational side rail</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Outcome mix, downstream stock-return readiness, and workflow hints for this repair order.
            </p>
          </div>

          <div className="mt-4 space-y-3">
            <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Outcome mix</p>
              <div className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                <div className="flex items-center justify-between gap-3">
                  <span>Fully repaired</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{repairedItemCount}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>Partially repaired</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{partialItemCount}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>Scrap sale</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{scrapSaleItemCount}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>Wastage</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{wastageItemCount}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>Pending</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{pendingItemCount}</span>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Downstream readiness</p>
              <p className="mt-2 text-sm leading-6 text-cyan-900/80 dark:text-cyan-100/80">
                {record.status === "completed"
                  ? `${Number(repairedQtyTotal || 0).toLocaleString()} repaired units are ready for stock return${record.returnSectorName ? ` into ${record.returnSectorName}` : " once a return sector is confirmed"}.`
                  : record.status === "returned_to_stock"
                    ? "The repair order has already posted repaired units back into stock, so downstream recovery work should continue from the returned inventory position."
                    : "Return-to-stock stays locked until the repair queue is completed with item-level repaired and failed quantities for every line."}
              </p>
            </div>

            <div className="rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Workflow hint</p>
              <p className="mt-2 text-sm leading-6 text-amber-900/80 dark:text-amber-100/80">
                {record.canSubmit
                  ? "Submit the draft once the repair lane, return sector, and line estimates are complete so the approval lane can take over."
                  : record.canApprove
                    ? "Approve the order to release it into active repair execution."
                    : record.canStartRepair
                      ? "Start the repair once the workshop is ready to capture actual outcomes."
                      : record.canComplete
                        ? "Record repaired and failed quantities for every line, apply the edits, and then complete the order."
                        : record.canReturnToStock
                          ? "Post repaired stock back into inventory when the repair work is fully complete."
                          : "This order is currently in a terminal state or waiting on an upstream workflow action."}
              </p>
            </div>
          </div>
        </section>
      </div>

      <StockReturnModal
        open={returnOpen}
        onClose={() => setReturnOpen(false)}
        title="Return repaired stock"
        subtitle="Choose whether successfully repaired units should return to the quarantine source sector or company main inventory."
        companyId={record?.companyId}
        sourceSectorId={record?.sourceSectorId}
        sourceSectorName={record?.sourceSectorName}
        lines={(record?.items || [])
          .map((item) => ({ item, left: Number(item.repairedQty || 0) - Number(item.releasedQty || 0) }))
          .filter(({ left }) => left > 0)
          .map(({ item, left }) => ({
            id: item.id,
            productName: item.productName,
            maxQty: left,
            defaultQty: left,
          }))}
        running={actionBusy}
        onSubmit={async (payload) => {
          await runAction("Repaired stock returned to inventory.", () => repairOrderService.returnToStock(id, payload));
          setReturnOpen(false);
        }}
      />

      <StockReturnModal
        open={releaseOpen}
        onClose={() => setReleaseOpen(false)}
        title="Send repaired units to stock"
        subtitle="Only the units you enter are returned now. The remaining units stay in repair."
        companyId={record?.companyId}
        sourceSectorId={record?.sourceSectorId}
        sourceSectorName={record?.sourceSectorName}
        lines={(record?.items || [])
          .map((item) => ({ item, open: Number(item.quantity || 0) - Number(item.releasedQty || 0) }))
          .filter(({ open }) => open > 0)
          .map(({ item, open }) => ({
            id: item.id,
            productName: item.productName,
            maxQty: open,
            defaultQty: 0,
          }))}
        running={actionBusy}
        onSubmit={async (payload) => {
          await runAction("Repaired units sent back to stock.", () => repairOrderService.releaseRepaired(id, payload));
          setReleaseOpen(false);
        }}
      />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="repair_order_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
