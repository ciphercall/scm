import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmActionButton, ScmPageHeader, ScmSearchableSelect } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection } from "@/components/scm/ScmDetailParts";
import {
  PRODUCTION_TYPE_OPTIONS,
  UOM_TOTAL_ACCENTS,
  buildUomTotals,
  formatBomSelectorLabel,
} from "@/constant/bomOptions";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import BomService from "@/services/BomService";
import WorkOrderService from "@/services/WorkOrderService";
import SectorService, { sectorCodeOf, sectorLabel } from "@/services/SectorService";
import StockService from "@/services/StockService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

import { todayDate } from "@/utils/dateOnly";

const bomService = new BomService();
const workOrderService = new WorkOrderService();
const sectorService = new SectorService();
const stockService = new StockService();

function todayValue() {
  return todayDate();
}

// Sorts rows a→z by product name (case-insensitive, natural numeric order).
// Rows with no resolvable name are grouped together (kept in their original
// relative order) after the named rows, instead of being scattered by index.
function sortRowsByProductName(items = [], getName) {
  return items
    .map((item, index) => ({ item, index, name: String(getName(item) || "").trim() }))
    .sort((a, b) => {
      const aHasName = a.name.length > 0;
      const bHasName = b.name.length > 0;
      if (aHasName !== bHasName) {
        return aHasName ? -1 : 1;
      }
      if (!aHasName) {
        return a.index - b.index;
      }
      const cmp = a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
      return cmp !== 0 ? cmp : a.index - b.index;
    })
    .map(({ item }) => item);
}

// Orders rows by quantity: "desc" = highest qty first, "asc" = lowest qty first.
// Ties fall back to the a→z product-name order so the list stays stable.
function sortRowsByQty(items = [], getQty, getName, order = "desc") {
  return sortRowsByProductName(items, getName).sort((a, b) => {
    const diff = (Number(getQty(a)) || 0) - (Number(getQty(b)) || 0);
    return order === "desc" ? -diff : diff;
  });
}

// Consume a product's stock batches oldest-acquired-first (FIFO) to fulfil a
// required quantity, returning the qty-weighted average unit cost across
// only the batch(es) actually drawn on, plus which batches those were.
// `batches` must already be sorted oldest-acquiredAt-first.
function consumeFifo(batches, requiredQty) {
  let remaining = Number(requiredQty) || 0;
  let totalCost = 0;
  let consumedQty = 0;
  const usedBatches = [];

  for (const batch of batches || []) {
    if (remaining <= 0) break;
    const batchQty = Number(batch.availableQty) || 0;
    if (batchQty <= 0) continue;

    const take = Math.min(remaining, batchQty);
    totalCost += take * Number(batch.unitCost || 0);
    consumedQty += take;
    remaining -= take;
    usedBatches.push({ batchNo: batch.batchNo, qty: take, unitCost: Number(batch.unitCost || 0) });
  }

  return {
    avgUnitCost: consumedQty > 0 ? totalCost / consumedQty : 0,
    consumedQty,
    shortfallQty: Math.max(remaining, 0),
    batches: usedBatches,
  };
}

// For a secret-coded product, the masked `secretCode` is what everyone sees
// by default. The real `productName` only surfaces when the viewer holds
// workOrder.viewSecretName AND the page toggle is on. Non-secret products
// always just show their normal name — this function only ever masks
// products where isSecretCode is true.
function secretAwareName(product, fallbackName, canViewSecretName, revealSecretNames) {
  if (!product?.isSecretCode) {
    return fallbackName || product?.productName || "Unknown Product";
  }
  if (canViewSecretName && revealSecretNames) {
    return product?.productName || fallbackName || "Unknown Product";
  }
  return product?.secretCode || "Secret-coded product";
}

function bomLiteFields(bom = {}) {
  return {
    id: bom.id,
    bomNo: bom.bomNo || bom.code || "",
    name: bom.name || "",
    productId: bom.productId || null,
    productName: bom.productName || "",
    productCode: bom.productCode || bom.sku || "",
    sku: bom.productCode || bom.sku || "",
    version: bom.version || "",
    outputUom: bom.outputUom || "",
    outputQty: bom.outputQty || 0,
    bomCategory: bom.bomCategory || "",
    status: bom.status || "",
    companyId: bom.companyId || null,
  };
}

export default function WorkOrderForm() {
  const location = useLocation();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const isEditMode = Boolean(id);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender([permissions.workOrder.create], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.workOrder.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.workOrder.approve], user?.permissions || []);
  const canSubmit = isEditMode ? canUpdate : canCreate;
  // Gates the "Reveal secret names" toggle on this form — same permission
  // as the Work Order index page. Requires a `viewSecretName` key under
  // `permissions.workOrder` in @/constant/permissions (and the matching
  // backend permission) — add it there if it doesn't exist yet.
  const canViewSecretName = authorizationService.canRender([permissions.workOrder.viewSecretName], user?.permissions || []);
  // Gates the "Change batch" checkbox in the BOM component preview. Requires a
  // `changeBatch` key under `permissions.workOrder` (and the matching backend permission).
  const canChangeBatch = authorizationService.canRender([permissions.workOrder.changeBatch], user?.permissions || []);
  // Page-wide toggle: on by default for permitted users, so secret-coded products keep showing
  // their masked productName in the output-product field and BOM component
  // preview until a permitted user explicitly reveals them.
  const [revealSecretNames, setRevealSecretNames] = useState(true);
  // BOM component preview: "desc" = highest scaled qty first, "asc" = lowest first.
  const [qtySortOrder, setQtySortOrder] = useState("desc");
  // Batch override: unchecked by default => pure auto-FIFO. When checked (permitted
  // users only) each product row gets a dropdown; { [productId]: batchNo }.
  const [allowBatchChange, setAllowBatchChange] = useState(false);
  const [batchOverrides, setBatchOverrides] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [contextSyncing, setContextSyncing] = useState(false);
  const [previewSyncing, setPreviewSyncing] = useState(false);
  const [error, setError] = useState("");
  const [record, setRecord] = useState(null);
  const [boms, setBoms] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [selectedBomDetail, setSelectedBomDetail] = useState(null);
  const [productionStock, setProductionStock] = useState({});
  const [stockLoading, setStockLoading] = useState(false);
  const initialBomId = location.state?.bomId || "";
  const [form, setForm] = useState({
    bomId: initialBomId,
    sectorId: "",
    destinationSectorId: "",
    plannedQty: 1,
    productionType: "",
    estimatedOverheadCost: 0,
    plannedStartDate: todayValue(),
    plannedEndDate: todayValue(),
    instructions: "",
    remarks: "",
  });

  const loadWorkOrderBoms = async () => {
    const bomList = await bomService.getSelector({ status: "active" });
    let nextBoms = Array.isArray(bomList) ? bomList : [];
    const selectedBomId = form.bomId;

    if (selectedBomId && !nextBoms.some((bom) => String(bom.id) === String(selectedBomId))) {
      const currentBom = await bomService.getOne(selectedBomId).catch(() => null);

      if (currentBom) {
        nextBoms = [bomLiteFields(currentBom), ...nextBoms];
      }
    }

    setBoms(nextBoms);
  };

  const loadWorkOrderSectors = async () => {
    const sectorResult = await sectorService.getSectorFilterList();
    setSectors(sectorResult || []);
  };

  const syncWorkOrderSetupSection = async () => {
    setContextSyncing(true);
    setError("");

    try {
      await Promise.all([
        loadWorkOrderBoms(),
        loadWorkOrderSectors(),
      ]);
    } catch (loadError) {
      const message = workOrderService.getErrorMessage(loadError, "Failed to refresh work-order setup.");
      setError(message);
      toast.error(message);
    } finally {
      setContextSyncing(false);
    }
  };

  const syncWorkOrderPreviewSection = async () => {
    setPreviewSyncing(true);
    setError("");

    try {
      await loadWorkOrderBoms();

      if (form.bomId) {
        const detail = await bomService.getOne(form.bomId);
        setSelectedBomDetail(detail);
      }
    } catch (loadError) {
      const message = workOrderService.getErrorMessage(loadError, "Failed to refresh BOM preview.");
      setError(message);
      toast.error(message);
    } finally {
      setPreviewSyncing(false);
    }
  };

  useEffect(() => {
    let active = true;

    async function loadForm() {
      setLoading(true);
      setError("");

      try {
        const [bomList, sectorResult, existingRecord] = await Promise.all([
          bomService.getSelector({ status: "active" }),
          sectorService.getSectorFilterList(),
          isEditMode ? workOrderService.getOne(id) : Promise.resolve(null),
        ]);

        if (!active) {
          return;
        }

        setBoms(Array.isArray(bomList) ? bomList : []);
        setSectors(sectorResult || []);
        setRecord(existingRecord);

        if (existingRecord) {
          setForm({
            bomId: existingRecord.bomId || "",
            sectorId: existingRecord.sectorId || "",
            destinationSectorId: existingRecord.sectorId || "",
            plannedQty: existingRecord.plannedQty || 1,
            productionType: existingRecord.productionType || "",
            // estimatedOverheadCost is entered/edited here as a per-unit (per-plannedQty)
            // figure, but the backend stores/returns it as a total. Convert back.
            estimatedOverheadCost: Number(existingRecord.plannedQty) > 0
              ? Number(existingRecord.estimatedOverheadCost || 0) / Number(existingRecord.plannedQty)
              : Number(existingRecord.estimatedOverheadCost || 0),
            plannedStartDate: existingRecord.plannedStartDate || todayValue(),
            plannedEndDate: existingRecord.plannedEndDate || todayValue(),
            instructions: existingRecord.instructions || "",
            remarks: existingRecord.remarks || "",
          });
        } else {
          setForm((current) => {
            const resolvedBomId = current.bomId || initialBomId || "";
            const resolvedBom = bomList?.find((bom) => String(bom.id) === String(resolvedBomId));
            const resolvedSector = current.sectorId || "";
            return {
              ...current,
              bomId: resolvedBomId,
              sectorId: resolvedSector,
              destinationSectorId: resolvedSector,
              plannedQty: resolvedBom?.outputQty ? Number(resolvedBom.outputQty) : current.plannedQty,
              productionType: current.productionType || resolvedBom?.bomCategory || "",
              estimatedOverheadCost: current.estimatedOverheadCost || 0,
            };
          });
        }
      } catch (loadError) {
        if (active) {
          setError(workOrderService.getErrorMessage(loadError, "Failed to load work-order form."));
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
  }, [id, initialBomId, isEditMode]);

  const selectedBomLite = boms.find((bom) => String(bom.id) === String(form.bomId)) || null;
  const sectorOptions = useMemo(
    () => (sectors || []).map((sector) => ({
      value: String(sector.id),
      // `Name (SectorCode)` — the code is HRM-assigned and read-only.
      label: sectorLabel(
        { ...sector, name: sector.name || sector.salesPointName },
        `Sector ${sector.id}`,
      ),
      code: sectorCodeOf(sector),
      searchLabel: `${sector.name || ""} ${sector.salesPointName || ""}`.trim(),
    })),
    [sectors],
  );
  const selectableBoms = useMemo(
    () =>
      boms.filter(
        (bom) =>
          String((bom.status || "").toLowerCase()) === "active" ||
          String(bom.id) === String(form.bomId),
      ),
    [boms, form.bomId],
  );
  const bomOptions = useMemo(
    () => selectableBoms.map((bom) => ({ value: String(bom.id), label: formatBomSelectorLabel(bom) })),
    [selectableBoms],
  );
  const productionTypeOptions = useMemo(
    () => PRODUCTION_TYPE_OPTIONS.map((option) => ({ value: option, label: option })),
    [],
  );
  const selectedBom = selectedBomDetail && String(selectedBomDetail.id) === String(form.bomId)
    ? selectedBomDetail
    : selectedBomLite
      ? { ...selectedBomLite, code: selectedBomLite.bomNo || selectedBomLite.code, items: [] }
      : null;
  const plannedUom = selectedBom?.outputUom || record?.uom || "";
  const previewLines = useMemo(() => {
    const items = Array.isArray(selectedBom?.items) ? selectedBom.items : [];
    const outputQty = Number(selectedBom?.outputQty) || 1;
    const plannedQty = Number(form.plannedQty) || 0;

    return sortRowsByQty(
      items.map((component) => {
        const baseQty = Number(component.quantityWithScrap || component.quantity || 0);
        const scaledQty = (baseQty / outputQty) * plannedQty;
        const bomWiseUnitCost = Number(component.unitCost || 0);

        // Running unit cost should reflect FIFO consumption of the selected
        // production sector's actual stock batches for the quantity this
        // work order needs — oldest batch first, spanning as many batches as
        // required — not a flat average of all sector stock, and not the
        // product's static, org-wide basePrice. basePrice is only a fallback
        // before a sector is picked (or if the sector has no batches at all).
        const sectorStock = form.sectorId ? productionStock[component.productId] : undefined;
        let runningUnitCost;
        let consumedBatches = [];

        if (sectorStock && sectorStock.batches.length > 0) {
          // A manually picked batch is drawn first; any remainder falls back to FIFO.
          const pickedBatchNo = allowBatchChange && canChangeBatch ? batchOverrides[component.productId] : null;
          const orderedBatches = pickedBatchNo
            ? [
                ...sectorStock.batches.filter((batch) => batch.batchNo === pickedBatchNo),
                ...sectorStock.batches.filter((batch) => batch.batchNo !== pickedBatchNo),
              ]
            : sectorStock.batches;
          const fifo = consumeFifo(orderedBatches, scaledQty);
          runningUnitCost = fifo.consumedQty > 0
            ? fifo.avgUnitCost
            : Number(component.product?.basePrice || component.basePrice || 0);
          consumedBatches = fifo.batches;
        } else {
          runningUnitCost = Number(component.product?.basePrice || component.basePrice || 0);
        }

        return {
          ...component,
          scaledQty,
          bomWiseUnitCost,
          bomWiseTotalCost: scaledQty * bomWiseUnitCost,
          runningUnitCost,
          runningTotalCost: scaledQty * runningUnitCost,
          consumedBatches,
          uom: component.uomName || component.uom || "",
        };
      }),
      (component) => component.scaledQty,
      (component) => component.productName,
      qtySortOrder,
    );
  }, [selectedBom, form.plannedQty, form.sectorId, productionStock, qtySortOrder, allowBatchChange, batchOverrides, canChangeBatch]);
  const previewUomTotals = useMemo(
    () => buildUomTotals(previewLines, { qtyKey: "scaledQty", uomKey: "uom" }),
    [previewLines],
  );
  const previewBomTotalCost = useMemo(
    () => previewLines.reduce((sum, line) => sum + (Number(line.bomWiseTotalCost) || 0), 0),
    [previewLines],
  );
  const previewRunningTotalCost = useMemo(
    () => previewLines.reduce((sum, line) => sum + (Number(line.runningTotalCost) || 0), 0),
    [previewLines],
  );
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const handleBomChange = (value) => {
    const bom = boms.find((candidate) => String(candidate.id) === String(value));
    setForm((current) => ({
      ...current,
      bomId: value,
      plannedQty: bom?.outputQty ? Number(bom.outputQty) : current.plannedQty,
      productionType: bom?.bomCategory || current.productionType,
    }));
  };

  const handleSectorChange = (value) => {
    setForm((current) => ({
      ...current,
      sectorId: value,
      destinationSectorId: value,
    }));
  };

  // Destination sector is always locked to the production sector.
  useEffect(() => {
    if (form.sectorId) {
      setForm((current) => ({
        ...current,
        destinationSectorId: current.sectorId,
      }));
    }
  }, [form.sectorId]);

  // Lazy-load BOM details (with items) only when a BOM is selected for the component preview
  useEffect(() => {
    if (!form.bomId) {
      setSelectedBomDetail(null);
      return;
    }
    if (selectedBomDetail && String(selectedBomDetail.id) === String(form.bomId)) {
      return;
    }
    let active = true;
    bomService.getOne(form.bomId).then((detail) => {
      if (active) setSelectedBomDetail(detail);
    }).catch(() => {});
    return () => { active = false; };
  }, [form.bomId]);

  // Auto-fill the overhead cost (per unit) when a BOM is picked in create mode.
  // Priority: the output product's own overHeadCost (already per unit/Kg), then the
  // BOM's overheadCost (defined for its own outputQty, so divide to get per-unit).
  // Runs once per selected BOM so the user's manual edits are never overwritten.
  const overheadAutofillBomRef = useRef(null);
  useEffect(() => {
    if (isEditMode) return;
    if (!form.bomId) {
      overheadAutofillBomRef.current = null;
      return;
    }
    // Wait for the full BOM detail (the lite selector row has no product/overhead data).
    if (!selectedBomDetail || String(selectedBomDetail.id) !== String(form.bomId)) return;
    if (overheadAutofillBomRef.current === String(selectedBomDetail.id)) return;
    overheadAutofillBomRef.current = String(selectedBomDetail.id);

    const product = selectedBomDetail.product || {};
    const productOverhead = Number(product.overHeadCost ?? product.overheadCost ?? 0);
    let overheadPerUnit = 0;
    if (productOverhead > 0) {
      overheadPerUnit = productOverhead;
    } else if (Number(selectedBomDetail.overheadCost) > 0) {
      overheadPerUnit = Number(selectedBomDetail.overheadCost) / (Number(selectedBomDetail.outputQty) || 1);
    }
    setForm((current) => ({ ...current, estimatedOverheadCost: overheadPerUnit }));
  }, [selectedBomDetail, form.bomId, isEditMode]);

  // Overrides are tied to a sector's batches and a BOM's products, so drop them when either changes.
  useEffect(() => {
    setBatchOverrides({});
  }, [form.sectorId, form.bomId]);

  const handleToggleBatchChange = (checked) => {
    setAllowBatchChange(checked);
    if (!checked) setBatchOverrides({}); // back to pure auto-FIFO
  };

  const buildBatchSelections = () => {
    if (!allowBatchChange || !canChangeBatch) return undefined;
    const selections = Object.entries(batchOverrides)
      .filter(([, batchNo]) => batchNo)
      .map(([productId, batchNo]) => ({ productId: Number(productId), batchNo }));
    return selections.length > 0 ? selections : undefined;
  };

  // Pull current available stock at the production sector so material lines can flag shortfalls
  // before the work order is released.
  useEffect(() => {
    if (!form.sectorId) {
      setProductionStock({});
      return;
    }
    let active = true;
    setStockLoading(true);
    stockService.getCurrentSnapshot({ sectorId: form.sectorId, stockPool: "available" }).then((rows) => {
      if (!active) return;
      const byProduct = {};
      (rows || []).forEach((row) => {
        if (!row.productId) return;
        const qty = Number(row.availableQty || 0);
        // Batch-level rows carry their own unitCost; only fall back to a
        // pre-aggregated avgUnitPrice if a row has no per-batch cost.
        const unitCost = Number(row.unitCost ?? row.avgUnitPrice ?? 0);
        const entry = byProduct[row.productId] || { availableQty: 0, batches: [] };

        entry.availableQty += qty;
        entry.batches.push({
          batchNo: row.batchNo || null,
          availableQty: qty,
          unitCost,
          acquiredAt: row.acquiredAt || null,
        });
        byProduct[row.productId] = entry;
      });

      // FIFO: oldest acquiredAt consumed first. Rows with no acquiredAt sort last.
      Object.values(byProduct).forEach((entry) => {
        entry.batches.sort((a, b) => {
          if (!a.acquiredAt && !b.acquiredAt) return 0;
          if (!a.acquiredAt) return 1;
          if (!b.acquiredAt) return -1;
          return new Date(a.acquiredAt) - new Date(b.acquiredAt);
        });
      });

      setProductionStock(byProduct);
    }).catch(() => {
      if (active) setProductionStock({});
    }).finally(() => {
      if (active) setStockLoading(false);
    });
    return () => { active = false; };
  }, [form.sectorId]);

  async function handleSubmit() {
    if (!canSubmit) {
      toast.error(`You do not have permission to ${isEditMode ? "update" : "create"} work orders.`);
      return;
    }

    if (!form.bomId || !form.sectorId || Number(form.plannedQty) <= 0) {
      toast.error("BOM, sector, and planned quantity are required.");
      return;
    }

    if (isEditMode && record?.status !== "draft") {
      toast.error("Only draft work orders can be updated.");
      return;
    }

    setSaving(true);
    try {
      let savedRecord;

      if (isEditMode) {
        savedRecord = await workOrderService.update(id, {
          companyId: record.companyId,
          sectorId: Number(form.sectorId),
          destinationSectorId: Number(form.sectorId),
          batchSelections: buildBatchSelections(),
          bomId: Number(form.bomId),
          productId: record.productId,
          plannedQty: Number(form.plannedQty),
          uom: plannedUom || null,
          productionType: form.productionType || null,
          // form.estimatedOverheadCost is per-unit in the UI; the backend expects a total.
          estimatedOverheadCost: Number(form.estimatedOverheadCost || 0) * Number(form.plannedQty || 0),
          plannedStartDate: form.plannedStartDate,
          plannedEndDate: form.plannedEndDate,
          instructions: form.instructions.trim() || null,
          remarks: form.remarks.trim() || null,
        });
      } else {
        savedRecord = await workOrderService.createFromBom(form.bomId, {
          sectorId: Number(form.sectorId),
          destinationSectorId: Number(form.sectorId),
          batchSelections: buildBatchSelections(),
          plannedQty: Number(form.plannedQty),
          uom: plannedUom || null,
          productionType: form.productionType || null,
          // form.estimatedOverheadCost is per-unit in the UI; the backend expects a total.
          estimatedOverheadCost: Number(form.estimatedOverheadCost || 0) * Number(form.plannedQty || 0),
          plannedStartDate: form.plannedStartDate,
          plannedEndDate: form.plannedEndDate,
          instructions: form.instructions.trim() || null,
          remarks: form.remarks.trim() || null,
        });

        if (canApprove) {
          await workOrderService.submit(savedRecord.id);
          await workOrderService.approve(savedRecord.id);
          await workOrderService.release(savedRecord.id);
          await workOrderService.allocateMaterials(savedRecord.id);
          await workOrderService.releaseMaterials(savedRecord.id);
        }
      }

      toast.success(`Work order ${isEditMode ? "updated" : canApprove ? "created and released" : "created"} successfully.`);
      prefetchNavigate(`/work-orders`, { source: "workflow-action" });
    } catch (submitError) {
      toast.error(workOrderService.getErrorMessage(submitError, `Failed to ${isEditMode ? "update" : "create"} work order.`));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading work-order form...</div>;
  }

  return (
    <div>
      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}
      {!canSubmit && <div className="mb-4"><ScmAccessScopeNotice title={`Work order ${isEditMode ? "update" : "create"} not allowed`} message={`This account does not have work-order ${isEditMode ? "update" : "create"} permission, so the work-order form is unavailable.`} /></div>}
      {isEditMode && record?.status !== "draft" && <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">Only draft work orders can be edited with the current backend contract.</div>}

      <ScmPageHeader title={isEditMode ? "Update Work Order" : "New Work Order"} subtitle="Release production against an active BOM" backLink="/work-orders">
        {/* Secret product name reveal — only rendered for users holding
            workOrder.viewSecretName. Applies to the Output product field and
            every row in the BOM component preview below. */}
        <ScmActionButton
          icon={qtySortOrder === "desc" ? "heroicons:bars-arrow-down" : "heroicons:bars-arrow-up"}
          label={qtySortOrder === "desc" ? "Qty: Highest first" : "Qty: Lowest first"}
          variant="info"
          onClick={() => setQtySortOrder((prev) => (prev === "desc" ? "asc" : "desc"))}
        />
        {canViewSecretName && (
          <ScmActionButton
            icon={revealSecretNames ? "heroicons:eye-slash" : "heroicons:eye"}
            label={revealSecretNames ? "Hide Secret Names" : "Reveal Secret Names"}
            variant="warning"
            onClick={() => setRevealSecretNames((prev) => !prev)}
          />
        )}
      </ScmPageHeader>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Workflow policy</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
            {canApprove ? "Auto submit, approve, release, allocate & issue materials" : "Create in draft"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Lifecycle stage</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
            {record?.status || "draft"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Selected BOM</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
            {selectedBom?.code || selectedBom?.bomNo || "Not selected"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Planned output</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
            {Number(form.plannedQty || 0).toLocaleString()}
          </p>
        </div>
      </div>

      <ScmDetailSection title="Work order setup" className="mb-6" onSync={syncWorkOrderSetupSection} syncing={loading || contextSyncing} syncDisabled={loading || contextSyncing || saving || !canSubmit} syncLabel="Sync work-order setup">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            BOM reference
            <div className="mt-1">
              <ScmSearchableSelect
                inputId="workOrderBom"
                options={bomOptions}
                value={form.bomId ? String(form.bomId) : ""}
                onChange={(value) => handleBomChange(value)}
                placeholder="Select BOM"
                isClearable={false}
                isDisabled={isEditMode || Boolean(initialBomId)}
              />
            </div>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Output product
            {(() => {
              const outputProduct = selectedBom?.product || record?.product;
              const fallbackName = selectedBomLite?.productName || selectedBom?.productName || record?.productName || "";
              const displayName = secretAwareName(outputProduct, fallbackName, canViewSecretName, revealSecretNames);
              const isRevealed = !!outputProduct?.isSecretCode && canViewSecretName && revealSecretNames;
              return (
                <>
                  <input disabled value={displayName} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400" />
                  {outputProduct?.isSecretCode ? (
                    isRevealed ? (
                      <p className="mt-1 flex items-center gap-1 text-xs font-normal text-emerald-600 dark:text-emerald-400">
                        <span aria-hidden>🔓</span> Real name revealed
                      </p>
                    ) : (
                      <p className="mt-1 flex items-center gap-1 text-xs font-normal text-amber-600 dark:text-amber-400">
                        <span aria-hidden>🔒</span> Secret-coded product — showing code name
                      </p>
                    )
                  ) : null}
                </>
              );
            })()}
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Production sector
            <ScmSearchableSelect
              inputId="workOrderSector"
              options={sectorOptions}
              value={String(form.sectorId)}
              onChange={(value) => handleSectorChange(value)}
              placeholder="Select production sector..."
              isClearable={false}
              isDisabled={!canSubmit}
              className="mt-1"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Destination sector
            <div className="mt-1">
              <ScmSearchableSelect
                inputId="workOrderDestinationSector"
                options={sectorOptions}
                value={form.destinationSectorId ? String(form.destinationSectorId) : ""}
                onChange={() => {}}
                placeholder="Same as production sector"
                isClearable={false}
                isDisabled
              />
            </div>
            <span className="mt-1 block text-xs font-normal text-slate-400 dark:text-slate-500">Where finished output stock is posted on completion</span>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Production type
            <div className="mt-1">
              <ScmSearchableSelect
                inputId="workOrderProductionType"
                options={productionTypeOptions}
                value={form.productionType ? String(form.productionType) : ""}
                onChange={(value) => update("productionType", value)}
                placeholder="Select type"
              />
            </div>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Status
            <input disabled value={record?.status || (canApprove ? "will be released" : "draft")} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400" />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Planned quantity
            <input
              type="number"
              min="1"
              value={form.plannedQty}
              disabled={isEditMode}
              onChange={(event) => update("plannedQty", event.target.value)}
              placeholder="Enter quantity"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Unit
            <input disabled value={plannedUom} placeholder="From BOM" className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400" />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Start date
            <input type="date" value={form.plannedStartDate} onChange={(event) => update("plannedStartDate", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Due date
            <input type="date" value={form.plannedEndDate} onChange={(event) => update("plannedEndDate", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </label>
        </div>
      </ScmDetailSection>

      <ScmDetailSection
        title={(
          <span className="inline-flex items-center gap-4">
            <span>BOM component preview</span>
            {canChangeBatch && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-normal normal-case text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300"
                  checked={allowBatchChange}
                  disabled={!form.sectorId || saving}
                  onChange={(event) => handleToggleBatchChange(event.target.checked)}
                />
                Change batch
              </label>
            )}
          </span>
        )}
        className="mb-6" onSync={syncWorkOrderPreviewSection} syncing={loading || previewSyncing} syncDisabled={loading || previewSyncing || saving || !canSubmit} syncLabel="Sync BOM preview">
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
          <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
            <thead className="bg-slate-100 dark:bg-slate-700/50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Material</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Base qty</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Scaled qty</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">BOM wise unit cost</th>
                <th className="bg-emerald-100 px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">Running unit cost</th>
                <th className="bg-emerald-100 px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">Running total cost</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Stock at production sector</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
              {previewLines.map((component) => {
                const availableQty = productionStock[component.productId]?.availableQty;
                const hasShortfall = form.sectorId && !stockLoading && availableQty !== undefined && availableQty + 0.0001 < component.scaledQty;

                return (
                  <tr key={component.id || component.productName}>
                    <td className="px-4 py-3 text-base text-slate-700 dark:text-slate-200">
                      {(() => {
                        const isSecret = !!component.product?.isSecretCode;
                        const isRevealed = isSecret && canViewSecretName && revealSecretNames;
                        const displayName = secretAwareName(component.product, component.productName, canViewSecretName, revealSecretNames);
                        return (
                          <span className="inline-flex items-center gap-1">
                            {isSecret && (
                              <span
                                aria-hidden
                                title={isRevealed ? "Real name revealed" : "Secret-coded product"}
                                className={isRevealed ? "text-emerald-500" : "text-amber-500"}
                              >
                                {isRevealed ? "🔓" : "🔒"}
                              </span>
                            )}
                            {displayName}
                          </span>
                        );
                      })()}
                      {form.sectorId && component.consumedBatches?.length > 0 && (
                        <div className="mt-0.5 text-xs font-normal text-slate-400 dark:text-slate-500">
                          Batch: {component.consumedBatches.map((batch) => batch.batchNo).filter(Boolean).join(", ")}
                        </div>
                      )}
                      {allowBatchChange && canChangeBatch && form.sectorId && (
                        <div className="mt-1 w-full max-w-xs text-xs">
                          <ScmSearchableSelect
                            inputId={`workOrderBatch-${component.productId}`}
                            options={[
                              { value: "", label: "Auto (FIFO)", searchLabel: "auto fifo" },
                              ...(productionStock[component.productId]?.batches || [])
                                .filter((batch) => batch.batchNo && batch.availableQty > 0)
                                .map((batch) => ({
                                  value: batch.batchNo,
                                  label: `${batch.batchNo} — ${Number(batch.availableQty).toFixed(2)} ${component.uom} @ ${Number(batch.unitCost).toFixed(2)}`,
                                  searchLabel: batch.batchNo,
                                })),
                            ]}
                            value={batchOverrides[component.productId] || ""}
                            onChange={(value) => setBatchOverrides((current) => ({ ...current, [component.productId]: value || "" }))}
                            placeholder="Auto (FIFO)"
                            isClearable={false}
                          />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-base text-slate-500 dark:text-slate-400">{component.quantityWithScrap || component.quantity} {component.uom}</td>
                    <td className="px-4 py-3 text-right text-base font-semibold text-slate-700 dark:text-slate-200">{component.scaledQty.toFixed(4)} {component.uom}</td>
                    <td className="px-4 py-3 text-right text-base text-slate-500 dark:text-slate-400">{component.bomWiseUnitCost.toFixed(2)}</td>
                    <td className="bg-emerald-50 px-4 py-3 text-right text-base font-bold text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300">{component.runningUnitCost.toFixed(2)}</td>
                    <td className="bg-emerald-50 px-4 py-3 text-right text-base font-bold text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300">{component.runningTotalCost.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right text-base">
                      {!form.sectorId ? (
                        <span className="text-slate-400 dark:text-slate-500">Select a production sector</span>
                      ) : stockLoading ? (
                        <span className="text-slate-400 dark:text-slate-500">Loading...</span>
                      ) : (
                        <span className={hasShortfall ? "font-semibold text-rose-600 dark:text-rose-300" : "font-semibold text-emerald-600 dark:text-emerald-300"}>
                          {(availableQty ?? 0).toFixed ? (availableQty ?? 0).toFixed(4) : availableQty ?? 0} {component.uom}
                          {hasShortfall && <span className="ml-1 text-xs font-normal">(short {(component.scaledQty - (availableQty || 0)).toFixed(4)})</span>}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {(previewUomTotals.length > 0 || previewLines.length > 0) && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-700">
            <div className="flex max-w-2xl flex-wrap items-center gap-x-3 gap-y-1">
              {previewUomTotals.map((entry, index) => (
                <span
                  key={entry.uom}
                  className={`text-sm font-semibold tabular-nums ${UOM_TOTAL_ACCENTS[index % UOM_TOTAL_ACCENTS.length]}`}
                >
                  {Number(entry.qty).toLocaleString(undefined, { maximumFractionDigits: 4 })} {entry.uom}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                {`Overhead cost${plannedUom ? ` (per ${plannedUom})` : " (per unit)"}`}
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.estimatedOverheadCost}
                  onChange={(event) => update("estimatedOverheadCost", Number(event.target.value))}
                  disabled={!canSubmit}
                  className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-sm disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                />
              </label>
              {(() => {
                const plannedQty = Number(form.plannedQty) || 0;
                const overheadPerUnit = Number(form.estimatedOverheadCost || 0);
                const overheadTotal = overheadPerUnit * plannedQty;
                const bomTotalWithOverhead = previewBomTotalCost + overheadTotal;
                const runningTotalWithOverhead = previewRunningTotalCost + overheadTotal;
                const bomUnitCost = plannedQty > 0 ? bomTotalWithOverhead / plannedQty : 0;
                const runningUnitCost = plannedQty > 0 ? runningTotalWithOverhead / plannedQty : 0;
                const uomSuffix = plannedUom ? ` / ${plannedUom}` : "";

                return (
                  <>
                    {/* <span className="text-sm font-bold text-blue-600 dark:text-blue-400">
                      BOM wise total: ৳{bomTotalWithOverhead.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </span> */}
                    <span className="text-sm  text-blue-500 dark:text-blue-300">
                      BOM unit cost: ৳{bomUnitCost.toFixed(2)}{uomSuffix}
                    </span>
                    <span className="rounded-md bg-emerald-100 px-2.5 py-1 text-sm font-bold text-emerald-800 ring-1 ring-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-200 dark:ring-emerald-700">
                      Running unit cost: ৳{runningUnitCost.toFixed(2)}{uomSuffix}
                    </span>
                    <span className="rounded-md bg-emerald-100 px-2.5 py-1 text-sm font-bold text-emerald-800 ring-1 ring-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-200 dark:ring-emerald-700">
                      Running total: ৳{runningTotalWithOverhead.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </span>
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </ScmDetailSection>

      <ScmDetailSection title="Cost summary" className="mb-6">
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          {isEditMode
            ? "Populated by the backend as materials are consumed and costs are recalculated; not editable here."
            : "Estimated from the BOM preview above; the overhead cost can be adjusted in the BOM component preview."}
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ScmDetailItem label="Estimated material cost" value={Number((isEditMode ? record?.estimatedMaterialCost : previewBomTotalCost) || 0).toFixed(2)} />
          <ScmDetailItem label="Actual material cost with overhead" value={(Number(record?.actualMaterialCost || 0) + Number(record?.actualOverheadCost || 0)).toFixed(2)} />
          <ScmDetailItem label="Estimated labor cost" value={Number((isEditMode ? record?.estimatedLaborCost : selectedBom?.laborCost) || 0).toFixed(2)} />
          <ScmDetailItem label="Actual labor cost" value={Number(record?.actualLaborCost || 0).toFixed(2)} />
          <ScmDetailItem label={`Estimated overhead cost${plannedUom ? ` (per ${plannedUom})` : " (per unit)"}`} value={Number(form.estimatedOverheadCost || 0).toFixed(2)} />
          <ScmDetailItem label="Actual overhead cost" value={Number(record?.actualOverheadCost || 0).toFixed(2)} />
          <ScmDetailItem label="Total estimated cost" value={Number((isEditMode ? record?.totalEstimatedCost : (previewBomTotalCost + Number(form.estimatedOverheadCost || 0) * Number(form.plannedQty || 0) + Number(selectedBom?.laborCost || 0))) || 0).toFixed(2)} />
          <ScmDetailItem label="Total actual cost" value={Number(record?.totalActualCost || 0).toFixed(2)} />
          <ScmDetailItem
            label={`Unit cost${plannedUom ? ` (per ${plannedUom})` : ""}`}
            value={(() => {
              const plannedQty = Number(form.plannedQty) || Number(record?.plannedQty) || 0;
              const unitCost = isEditMode
                ? Number(record?.unitCost || 0)
                : (plannedQty > 0
                    ? (previewRunningTotalCost / plannedQty) + Number(form.estimatedOverheadCost || 0) + (Number(selectedBom?.laborCost || 0) / plannedQty)
                    : 0);
              const uomLabel = plannedUom || record?.uom || "";
              const suffix = isEditMode && record?.unitCostBasis === "actual" ? " (actual)" : " (est.)";
              return unitCost > 0 ? `৳${unitCost.toFixed(2)}${uomLabel ? ` / ${uomLabel}` : ""}${suffix}` : "-";
            })()}
          />
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Release notes" className="mb-6">
        <textarea rows={2} value={form.remarks} onChange={(event) => update("remarks", event.target.value)} className="mb-4 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" placeholder="Shift, tooling, yield expectation, or production constraints" />
        <textarea rows={2} value={form.instructions} onChange={(event) => update("instructions", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" placeholder="Execution instructions for operators" />
      </ScmDetailSection>

      <div className="flex flex-wrap gap-3">
        <ScmActionButton icon="heroicons:play" label={saving ? (isEditMode ? "Updating..." : canApprove ? "Creating and releasing..." : "Creating...") : (isEditMode ? "Update work order" : canApprove ? "Create and release work order" : "Create work order")} variant="primary" onClick={handleSubmit} disabled={!canSubmit || saving || (isEditMode && record?.status !== "draft")} />
        <ScmActionButton icon="heroicons:x-mark" label="Cancel" variant="secondary" onClick={() => prefetchNavigate("/work-orders", { source: "action-button" })} />
      </div>
    </div>
  );
}