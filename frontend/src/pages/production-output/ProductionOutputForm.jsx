import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import clsx from "clsx";
import { ScmAccessScopeNotice, ScmActionButton, ScmAsyncProductSelect, ScmPageHeader, ScmSearchableSelect, UomSelect } from "@/components/scm";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import Icon from "@/components/ui/Icon";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import ProductionOutputService from "@/services/ProductionOutputService";
import WorkOrderService from "@/services/WorkOrderService";
import SectorService, { sectorLabel } from "@/services/SectorService";
import StockService from "@/services/StockService";
import DepartmentService from "@/services/DepartmentService";
import SalesService from "@/services/SalesService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import useProductSelectorSearch from "@/hooks/useProductSelectorSearch";
import { convertBaseToOperationalQty, formatUomLabel, resolveDefaultUomId } from "@/utils/uomUtils";
import { resolveLabourCost } from "@/utils/labourCostUtils";

import { todayDate } from "@/utils/dateOnly";

const productionOutputService = new ProductionOutputService();
const workOrderService = new WorkOrderService();
const sectorService = new SectorService();
const stockService = new StockService();
const departmentService = new DepartmentService();
const salesService = new SalesService();
const OUTPUT_ALLOWED_STATUS = "in_progress";
const COMPLETION_LOCKED_STATUSES = new Set(["completed", "closed"]);

function todayValue() {
  return todayDate();
}

function localStockProductName(item) {
  return item?.product?.productName || item?.product?.name || item?.productName || `Product #${item?.productId || ""}`;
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

// Orders rows by quantity: "desc" = highest qty first, "asc" = lowest qty first,
// "name" = a→z by product name only (no qty ordering).
// Ties fall back to the a→z product-name order so the list stays stable.
function sortRowsByQty(items = [], getQty, getName, order = "desc") {
  if (order === "name") {
    return sortRowsByProductName(items, getName);
  }
  return sortRowsByProductName(items, getName).sort((a, b) => {
    const diff = (Number(getQty(a)) || 0) - (Number(getQty(b)) || 0);
    return order === "desc" ? -diff : diff;
  });
}

function buildTopUpQtyDrafts(items = []) {
  return Object.fromEntries(
    (items || [])
      .filter((item) => Number(item.shortfallQty) > 0)
      .map((item) => {
        const factor = Number(item.conversionFactor) || 1;
        const qty = convertBaseToOperationalQty(Number(item.shortfallQty), factor);
        return [item.productId, String(qty)];
      })
  );
}

function buildMaterialDrafts(workOrder, currentDrafts = {}) {
  return Object.fromEntries((workOrder?.items || []).map((material) => [material.id, {
    selected: currentDrafts[material.id]?.selected ?? true,
    requiredQty: currentDrafts[material.id]?.requiredQty ?? material.requiredQty ?? 0,
    issuedQty: currentDrafts[material.id]?.issuedQty ?? material.issuedQty ?? material.requiredQty ?? 0,
  }]));
}

function aggregateStockByProduct(rows = []) {
  const totals = {};
  rows.forEach((row) => {
    const productId = row.productId;
    if (productId == null) {
      return;
    }
    totals[productId] = (totals[productId] || 0) + Number(row.availableQty || 0);
  });
  return totals;
}

async function sumAvailableStock(productId, sectorId) {
  if (!productId || !sectorId) {
    return null;
  }

  const rows = await stockService.getCurrentSnapshot({
    productId,
    sectorId,
    stockPool: "available",
  });

  return (rows || [])
    .filter((row) => String(row.productId) === String(productId) && String(row.sectorId) === String(sectorId))
    .reduce((sum, row) => sum + Number(row.availableQty || 0), 0);
}

function formatStockDisplay({ canRead, loading, qty, uomLabel }) {
  if (!canRead) {
    return "—";
  }

  if (loading) {
    return null;
  }

  if (qty === null || qty === undefined) {
    return "—";
  }

  const amount = Number(qty).toLocaleString();
  return uomLabel ? `${amount} ${uomLabel}` : amount;
}

function finiteNonNegative(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

// For a secret-coded product, the masked `secretCode` is what everyone sees
// by default. The real `productName` only surfaces when the viewer holds
// productionOutput.viewSecretName AND the page toggle is on. Non-secret
// products always just show their normal name.
function secretAwareName(product, fallbackName, canViewSecretName, revealSecretNames) {
  if (!product?.isSecretCode) {
    return fallbackName || product?.productName || "Unknown Product";
  }
  if (canViewSecretName && revealSecretNames) {
    return product?.productName || fallbackName || "Unknown Product";
  }
  return product?.secretCode || "Secret-coded product";
}

function isMaterialRemaining(material) {
  const required = Number(material.requiredQty || 0);
  const consumed = Number(material.consumedQty || 0);
  const returned = Number(material.returnedQty || 0);
  return required - consumed - returned > 0.0001;
}

function firstOutputDraftSaveBlocker({ form, canPostForSelectedOrder }) {
  if (!form.workOrderId) {
    return "Select a work order.";
  }

  if (!form.sectorId) {
    return "Select a production sector.";
  }

  if (!String(form.outputDate || "").trim()) {
    return "Output date is required.";
  }

  if (!form.uomId) {
    return "Select a UOM.";
  }

  const goodQty = finiteNonNegative(form.goodQty);
  const rejectQty = finiteNonNegative(form.rejectQty);
  const reworkQty = finiteNonNegative(form.reworkQty);

  if (![goodQty, rejectQty, reworkQty].every((qty) => Number.isFinite(qty))) {
    return "Good, rejected, and rework quantities must be valid numbers.";
  }

  if (goodQty + rejectQty + reworkQty <= 0) {
    return "At least one output quantity is required.";
  }

  if (form.includeLabour && !form.labourId) {
    return "Select labour when Include labour is checked.";
  }

  if (
    form.includeLabour
    && !(Number.isFinite(Number(form.labourCost)) && Number(form.labourCost) >= 0)
  ) {
    return "Labour cost must be zero or greater.";
  }

  if (!canPostForSelectedOrder) {
    return "Production output draft can only be saved while the work order is in progress.";
  }

  return "";
}

export default function ProductionOutputForm() {
  const prefetchNavigate = usePrefetchNavigate();
  const location = useLocation();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const isEditMode = Boolean(id);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender([permissions.productionOutput.create], user?.permissions || []);
  const canUpdateOutput = authorizationService.canRender([permissions.productionOutput.update], user?.permissions || []);
  const canSubmit = isEditMode ? canUpdateOutput : canCreate;
  const canUpdateWorkOrder = authorizationService.canRender([permissions.workOrder.update], user?.permissions || []);
  const canApproveWorkOrder = authorizationService.canRender([permissions.workOrder.approve], user?.permissions || []);
  const canReadStock =
    authorizationService.canRender([permissions.stockManagement.read], user?.permissions || []) &&
    authorizationService.canRender([permissions.sectorStock.read], user?.permissions || []);
  // Gates the "Reveal secret names" toggle on this form — same pattern as
  // the Work Order form/index (workOrder.viewSecretName). Requires a
  // `viewSecretName` key under `permissions.productionOutput` in
  // @/constant/permissions (and the matching backend permission) — add it
  // there if it doesn't exist yet.
  const canViewSecretName = authorizationService.canRender([permissions.productionOutput.viewSecretName], user?.permissions || []);
  // Page-wide toggle: on by default for permitted users, so secret-coded products keep showing
  // their masked productName in the finished-product field and the
  // work-order materials table until a permitted user explicitly reveals them.
  const [revealSecretNames, setRevealSecretNames] = useState(true);
  // Materials tables: "name" = material A → Z (default), "desc" = highest qty first, "asc" = lowest qty first.
  const [qtySortOrder, setQtySortOrder] = useState("name");
  const extraItemProductSearch = useProductSelectorSearch({ minChars: 0, limit: 1000 });
  const batchNoTouchedRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [contextSyncing, setContextSyncing] = useState(false);
  const [quantitiesSyncing, setQuantitiesSyncing] = useState(false);
  const [materialsSyncing, setMaterialsSyncing] = useState(false);
  const [applyChangesLoading, setApplyChangesLoading] = useState(false);
  const [addingExtraItem, setAddingExtraItem] = useState(false);
  const [showExtraItemForm, setShowExtraItemForm] = useState(false);
  const [extraItemDraft, setExtraItemDraft] = useState({
    productId: "",
    requiredQty: "",
    issuedQty: "",
    extraItemReason: "",
  });
  const [error, setError] = useState("");
  const [workOrders, setWorkOrders] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [existingRecord, setExistingRecord] = useState(null);
  const [workOrderDetail, setWorkOrderDetail] = useState(null);
  const [materialDrafts, setMaterialDrafts] = useState({});
  const [materialStockByProduct, setMaterialStockByProduct] = useState({});
  const [materialStockUnitByProduct, setMaterialStockUnitByProduct] = useState({});
  const [materialStockLoading, setMaterialStockLoading] = useState(false);
  const [localStockSummary, setLocalStockSummary] = useState(null);
  const [localStockLoading, setLocalStockLoading] = useState(false);
  const [topUpLoading, setTopUpLoading] = useState(false);
  const [requestLoading, setRequestLoading] = useState(false);
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [requestForm, setRequestForm] = useState({ departmentId: "", toSectorId: "" });
  const [topUpQtyByProduct, setTopUpQtyByProduct] = useState({});
  const [fgStockQty, setFgStockQty] = useState(null);
  const [fgStockLoading, setFgStockLoading] = useState(false);
  const [costPreview, setCostPreview] = useState(null);
  const [costPreviewLoading, setCostPreviewLoading] = useState(false);
  const [outputUomOption, setOutputUomOption] = useState(null);
  const [labourInfo, setLabourInfo] = useState([]);
  const [labourLoading, setLabourLoading] = useState(false);
  const initialWorkOrderId = location.state?.workOrderId || "";
  const [form, setForm] = useState({
    workOrderId: initialWorkOrderId,
    sectorId: "",
    outputDate: todayValue(),
    goodQty: 0,
    rejectQty: 0,
    reworkQty: 0,
    uomId: "",
    batchNo: "",
    lotNo: "",
    remarks: "",
    includeLabour: false,
    labourId: "",
    labourCost: 0,
  });

  const workOrderOptions = useMemo(() => {
    // Work-order choices are scoped to the selected production sector; the
    // currently-selected order is always kept so its option stays hydrated.
    const scoped = form.sectorId
      ? workOrders.filter(
          (order) =>
            String(order.sectorId) === String(form.sectorId)
            || String(order.id) === String(form.workOrderId)
        )
      : workOrders;

    return scoped.map((order) => ({
      value: String(order.id),
      label: `${order.code || order.workOrderNo} - ${order.productName}`,
    }));
  }, [workOrders, form.sectorId, form.workOrderId]);

  const sectorOptions = useMemo(() => sectors.map((sector) => ({
    value: String(sector.id),
    label: sectorLabel(sector, `Sector #${sector?.id || ""}`),
  })), [sectors]);

  const selectedSector = useMemo(
    () => sectors.find((sector) => String(sector.id) === String(form.sectorId)) || null,
    [form.sectorId, sectors]
  );

  const approvedLabourInfo = useMemo(
    () => (labourInfo || []).filter((labour) => String(labour.status || "").toLowerCase() === "approved"),
    [labourInfo]
  );

  const labourOptions = useMemo(() => {
    const source = approvedLabourInfo.length > 0 ? approvedLabourInfo : (labourInfo || []);
    return source.map((labour) => ({
      value: String(labour.id ?? labour.value),
      label: [
        labour.labourName || labour.label || `Labour ${labour.id}`,
        labour.depotName ? `(${labour.depotName})` : "",
      ].filter(Boolean).join(" "),
    }));
  }, [approvedLabourInfo, labourInfo]);

  const departmentOptions = useMemo(() => departments.map((dept) => ({
    value: String(dept.id),
    label: dept.name || dept.nameEn || `Department #${dept.id}`,
  })), [departments]);

  const localStockByProduct = useMemo(() => {
    const map = {};
    (localStockSummary?.items || []).forEach((item) => {
      if (item?.productId != null) {
        map[item.productId] = item;
      }
    });
    return map;
  }, [localStockSummary]);

  const localStockAssigned = Boolean(localStockSummary?.localStockAssigned);
  const shortfallItems = useMemo(
    () => (localStockSummary?.items || []).filter((item) => Number(item.shortfallQty) > 0),
    [localStockSummary]
  );

  const loadOutputWorkOrders = async (sectorIdOverride, selectedWorkOrderIdOverride) => {
    const effectiveSectorId = sectorIdOverride !== undefined ? sectorIdOverride : form.sectorId;
    const selectedWorkOrderId = selectedWorkOrderIdOverride !== undefined
      ? selectedWorkOrderIdOverride
      : (form.workOrderId || existingRecord?.workOrderId || initialWorkOrderId);
    const params = { status: OUTPUT_ALLOWED_STATUS, limit: 500 };
    if (effectiveSectorId) {
      params.sectorId = effectiveSectorId;
    }

    const orderResult = await workOrderService.getAll(params);
    let nextWorkOrders = orderResult.items || [];

    if (selectedWorkOrderId && !nextWorkOrders.some((order) => String(order.id) === String(selectedWorkOrderId))) {
      const currentOrder = await workOrderService.getOne(selectedWorkOrderId).catch(() => null);

      if (currentOrder) {
        nextWorkOrders = [currentOrder, ...nextWorkOrders];
      }
    }

    setWorkOrders(nextWorkOrders);
  };

  const loadOutputSectors = async () => {
    const sectorResult = await sectorService.getSectorFilterList();
    setSectors(sectorResult || []);
  };

  const loadWorkOrderDetail = useCallback(async ({ preserveDrafts = false } = {}) => {
    if (!form.workOrderId) {
      setWorkOrderDetail(null);
      if (!preserveDrafts) {
        setMaterialDrafts({});
      }
      return null;
    }

    const detail = await workOrderService.getOne(form.workOrderId);
    setWorkOrderDetail(detail);
    setMaterialDrafts((current) => (preserveDrafts ? buildMaterialDrafts(detail, current) : buildMaterialDrafts(detail)));
    return detail;
  }, [form.workOrderId]);

  const loadLocalStock = useCallback(async (workOrderId, { notifyMissing = false } = {}) => {
    if (!workOrderId) {
      setLocalStockSummary(null);
      setTopUpQtyByProduct({});
      return null;
    }

    setLocalStockLoading(true);
    try {
      const summary = await workOrderService.getLocalStock(workOrderId);
      setLocalStockSummary(summary || { localStockAssigned: false, items: [] });
      setTopUpQtyByProduct(buildTopUpQtyDrafts(summary?.items));

      if (notifyMissing && !summary?.localStockAssigned) {
        toast.error("Allocate / fund local stock first (release the work order to fund local stock).");
      }

      return summary;
    } catch (loadError) {
      setLocalStockSummary(null);
      setTopUpQtyByProduct({});
      throw loadError;
    } finally {
      setLocalStockLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadDepartments() {
      try {
        const list = await departmentService.getAll();
        if (active) {
          setDepartments(Array.isArray(list) ? list : []);
        }
      } catch {
        if (active) {
          setDepartments([]);
        }
      }
    }

    loadDepartments();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadLabourInfo() {
      setLabourLoading(true);
      try {
        const list = await salesService.getLabourInfoList();
        if (active) {
          setLabourInfo(Array.isArray(list) ? list : []);
        }
      } catch {
        if (active) {
          setLabourInfo([]);
        }
      } finally {
        if (active) {
          setLabourLoading(false);
        }
      }
    }

    loadLabourInfo();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadForm() {
      setLoading(true);
      setError("");

      try {
        const [orderResult, sectorResult, record] = await Promise.all([
          workOrderService.getAll({ status: OUTPUT_ALLOWED_STATUS, limit: 500 }),
          sectorService.getSectorFilterList(),
          isEditMode ? productionOutputService.getOne(id) : Promise.resolve(null),
        ]);

        if (!active) {
          return;
        }

        setWorkOrders(orderResult.items || []);
        setSectors(sectorResult || []);
        setExistingRecord(record);

        if (record) {
          setForm({
            workOrderId: record.workOrderId || "",
            sectorId: record.sectorId || "",
            outputDate: record.outputDate || todayValue(),
            goodQty: record.goodQty || 0,
            rejectQty: record.rejectQty || 0,
            reworkQty: record.reworkQty || 0,
            uomId: record.uomId ? String(record.uomId) : resolveDefaultUomId(record.product || record),
            batchNo: record.batchNo || "",
            lotNo: record.lotNo || "",
            remarks: record.remarks || "",
            includeLabour: Boolean(record.isLabourBill),
            labourId: record.labourId ? String(record.labourId) : "",
            labourCost: record.labourCost || 0,
          });
        } else {
          // Sector-first flow: only prefill when a work order was deep-linked
          // (e.g. "Record Output" from the work-order details page); the sector
          // is then derived from that work order.
          let nextWorkOrders = orderResult.items || [];
          const defaultWorkOrderId = initialWorkOrderId || "";
          let selectedOrder = defaultWorkOrderId
            ? nextWorkOrders.find((order) => String(order.id) === String(defaultWorkOrderId))
            : null;

          if (defaultWorkOrderId && !selectedOrder) {
            selectedOrder = await workOrderService.getOne(defaultWorkOrderId).catch(() => null);
            if (selectedOrder) {
              nextWorkOrders = [selectedOrder, ...nextWorkOrders];
            }
          }

          const defaultSectorId = selectedOrder?.sectorId || "";

          if (defaultSectorId) {
            const scoped = await workOrderService
              .getAll({ status: OUTPUT_ALLOWED_STATUS, sectorId: defaultSectorId, limit: 500 })
              .catch(() => null);
            if (scoped?.items?.length) {
              const known = new Set(nextWorkOrders.map((order) => String(order.id)));
              scoped.items.forEach((order) => {
                if (!known.has(String(order.id))) {
                  nextWorkOrders.push(order);
                }
              });
            }
          }

          setWorkOrders(nextWorkOrders);
          setForm((current) => ({
            ...current,
            workOrderId: defaultWorkOrderId,
            sectorId: current.sectorId || defaultSectorId,
            uomId: current.uomId || resolveDefaultUomId(selectedOrder?.product || selectedOrder),
          }));
        }
      } catch (loadError) {
        if (active) {
          setError(productionOutputService.getErrorMessage(loadError, "Failed to load production-output form."));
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
  }, [id, initialWorkOrderId, isEditMode]);

  const selectedOrder = useMemo(() => workOrders.find((order) => String(order.id) === String(form.workOrderId)) || null, [form.workOrderId, workOrders]);
  const selectedOrderStatus = selectedOrder?.status || workOrderDetail?.status || "";
  const isCompletionLocked = COMPLETION_LOCKED_STATUSES.has(selectedOrderStatus);
  const canPostForSelectedOrder = selectedOrderStatus === OUTPUT_ALLOWED_STATUS && !isCompletionLocked;
  const isDraftEditable = !isEditMode || existingRecord?.status === "draft";
  const canEditLines = canSubmit && canPostForSelectedOrder && !saving && isDraftEditable;
  const canPostMaterial = canUpdateWorkOrder && canPostForSelectedOrder && !saving && !isEditMode;
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  // Sector-first flow: the work order must belong to the selected sector;
  // changing the sector clears an incompatible work order and all dependent
  // state (materials, local stock, extra-item draft).
  const handleSectorChange = (value) => {
    const nextSectorId = value || "";
    const selected = workOrders.find((order) => String(order.id) === String(form.workOrderId));
    const keepWorkOrderId = selected && String(selected.sectorId) === String(nextSectorId)
      ? form.workOrderId
      : "";

    autoTopUpAttemptedFor.current = null;
    setExtraItemDraft({ productId: "", requiredQty: "", issuedQty: "", extraItemReason: "" });
    setShowExtraItemForm(false);
    setCostPreview(null);
    setForm((current) => ({ ...current, sectorId: nextSectorId, workOrderId: keepWorkOrderId }));

    if (isDraftEditable) {
      loadOutputWorkOrders(nextSectorId, keepWorkOrderId);
    }
  };
  const productId = selectedOrder?.productId || workOrderDetail?.productId || existingRecord?.productId || "";
  const stockUomLabel = formatUomLabel(selectedOrder?.product || selectedOrder || existingRecord, "");
  const fgStockRequestIdRef = useRef(0);
  const materialStockRequestIdRef = useRef(0);
  const autoTopUpAttemptedFor = useRef(null);
  const materialItems = workOrderDetail?.items || [];
  const visibleMaterialItems = useMemo(
    () => sortRowsByQty(
      materialItems.filter((material) => isMaterialRemaining(material)),
      (material) => material.requiredQty,
      // Sort by the name actually shown (secret-coded products sort by their secretCode while masked).
      (material) => secretAwareName(
        material.product,
        material.productName || material.product?.productName || material.product?.name,
        canViewSecretName,
        revealSecretNames,
      ),
      qtySortOrder
    ),
    [materialItems, qtySortOrder, canViewSecretName, revealSecretNames]
  );
  const sortedLocalStockItems = useMemo(
    () => sortRowsByQty(
      localStockSummary?.items || [],
      (item) => item.quantity ?? item.requiredQty,
      localStockProductName,
      qtySortOrder
    ),
    [localStockSummary, qtySortOrder]
  );

  // Instant client-side estimate of the per-unit cost, replicating the
  // backend's cumulative-share consumption math over operational units
  // (exact when the output UOM matches the work-order UOM). The debounced
  // backend preview below refines this with real FIFO layer costs.
  const outputCostEstimate = useMemo(() => {
    if (!form.workOrderId || materialItems.length === 0) {
      return null;
    }

    const goodQty = Number(form.goodQty) || 0;
    const totalQty = goodQty + (Number(form.rejectQty) || 0) + (Number(form.reworkQty) || 0);
    if (totalQty <= 0 || goodQty <= 0) {
      return null;
    }

    const plannedQty = Number(workOrderDetail?.plannedQty || selectedOrder?.plannedQty || 0);
    if (plannedQty <= 0) {
      return null;
    }

    const usedBefore = Number(workOrderDetail?.completedQty || 0)
      + Number(workOrderDetail?.rejectedQty || 0)
      + Number(workOrderDetail?.reworkedQty || 0);
    const cumulativeShare = Math.min(1, (usedBefore + totalQty) / plannedQty);

    let materialCost = 0;
    materialItems.forEach((material) => {
      const factor = Number(material.conversionFactor) || 1;
      const requiredBase = Number(material.baseQuantity) > 0
        ? Number(material.baseQuantity)
        : Number(material.requiredQty || 0) * factor;
      if (requiredBase <= 0) {
        return;
      }

      const local = material.productId != null ? localStockByProduct[material.productId] : null;
      const consumedBefore = local ? Number(local.consumedQty || 0) : 0;
      const availableBase = local
        ? Math.max(0, Number(local.quantity || 0) - Number(local.returnedQty || 0) - consumedBefore)
        : 0;
      const toConsumeBase = Math.min(availableBase, Math.max(0, requiredBase * cumulativeShare - consumedBefore));
      if (toConsumeBase <= 0) {
        return;
      }

      const runningUnitCostBase = Number(material.product?.basePrice || 0);
      const bomUnitCostBase = Number(material.totalCost || 0) > 0
        ? Number(material.totalCost) / requiredBase
        : Number(material.unitCost || 0) / factor;
      materialCost += toConsumeBase * (runningUnitCostBase > 0 ? runningUnitCostBase : bomUnitCostBase);
    });

    const overheadShare = Number(workOrderDetail?.actualOverheadCost || 0) * (totalQty / plannedQty);
    const labourCost = form.includeLabour ? (Number(form.labourCost) || 0) : 0;
    const total = materialCost + labourCost + overheadShare;

    return {
      materialCost,
      labourCost,
      overheadShare,
      totalCost: total,
      unitCost: total / goodQty,
    };
  }, [
    form.workOrderId,
    form.goodQty,
    form.rejectQty,
    form.reworkQty,
    form.includeLabour,
    form.labourCost,
    materialItems,
    localStockByProduct,
    workOrderDetail,
    selectedOrder,
  ]);

  const loadFgStock = useCallback(async () => {
    const requestId = fgStockRequestIdRef.current + 1;
    fgStockRequestIdRef.current = requestId;

    if (!canReadStock || !productId || !form.sectorId) {
      setFgStockQty(null);
      setFgStockLoading(false);
      return;
    }

    setFgStockLoading(true);
    try {
      const qty = await sumAvailableStock(productId, form.sectorId);
      if (fgStockRequestIdRef.current === requestId) {
        setFgStockQty(qty);
      }
    } catch {
      if (fgStockRequestIdRef.current === requestId) {
        setFgStockQty(null);
      }
    } finally {
      if (fgStockRequestIdRef.current === requestId) {
        setFgStockLoading(false);
      }
    }
  }, [canReadStock, form.sectorId, productId]);

  const loadMaterialStockMap = useCallback(async () => {
    const requestId = materialStockRequestIdRef.current + 1;
    materialStockRequestIdRef.current = requestId;

    if (!canReadStock || !form.sectorId) {
      setMaterialStockByProduct({});
      setMaterialStockUnitByProduct({});
      setMaterialStockLoading(false);
      return;
    }

    setMaterialStockLoading(true);
    try {
      const rows = await stockService.getCurrentSnapshot({
        sectorId: form.sectorId,
        stockPool: "available",
      });

      if (materialStockRequestIdRef.current === requestId) {
        setMaterialStockByProduct(aggregateStockByProduct(rows));
        const units = {};
        (rows || []).forEach((row) => {
          if (row.productId != null && !units[row.productId] && row.unit) {
            units[row.productId] = row.unit;
          }
        });
        setMaterialStockUnitByProduct(units);
      }
    } catch {
      if (materialStockRequestIdRef.current === requestId) {
        setMaterialStockByProduct({});
        setMaterialStockUnitByProduct({});
      }
    } finally {
      if (materialStockRequestIdRef.current === requestId) {
        setMaterialStockLoading(false);
      }
    }
  }, [canReadStock, form.sectorId]);

  useEffect(() => {
    loadFgStock();
  }, [loadFgStock]);

  useEffect(() => {
    let active = true;

    async function loadDetail() {
      if (!form.workOrderId) {
        if (active) {
          setWorkOrderDetail(null);
          setMaterialDrafts({});
          setLocalStockSummary(null);
          setTopUpQtyByProduct({});
          setShowRequestForm(false);
          setLocalStockLoading(false);
        }
        return;
      }

      setLocalStockLoading(true);
      try {
        const [detail, summary] = await Promise.all([
          workOrderService.getOne(form.workOrderId),
          workOrderService.getLocalStock(form.workOrderId),
        ]);
        if (!active) {
          return;
        }

        setWorkOrderDetail(detail);
        setMaterialDrafts(buildMaterialDrafts(detail));
        setLocalStockSummary(summary || { localStockAssigned: false, items: [] });
        setTopUpQtyByProduct(buildTopUpQtyDrafts(summary?.items));

        if (!summary?.localStockAssigned) {
          toast.error("Allocate / fund local stock first (release the work order to fund local stock).");
        }
      } catch {
        if (active) {
          setWorkOrderDetail(null);
          setMaterialDrafts({});
          setLocalStockSummary(null);
          setTopUpQtyByProduct({});
        }
      } finally {
        if (active) {
          setLocalStockLoading(false);
        }
      }
    }

    loadDetail();

    return () => {
      active = false;
    };
  }, [form.workOrderId]);

  useEffect(() => {
    loadMaterialStockMap();
  }, [loadMaterialStockMap]);

  // Debounced backend preview — exact FIFO unit cost for the would-be output.
  useEffect(() => {
    if (!canPostForSelectedOrder || !form.workOrderId || !(Number(form.goodQty) > 0)) {
      setCostPreview(null);
      setCostPreviewLoading(false);
      return undefined;
    }

    setCostPreviewLoading(true);
    const timer = setTimeout(() => {
      workOrderService.getOutputCostPreview(form.workOrderId, {
        productId: productId || undefined,
        goodQty: Number(form.goodQty) || 0,
        rejectQty: Number(form.rejectQty) || 0,
        reworkQty: Number(form.reworkQty) || 0,
        uomId: form.uomId || undefined,
        labourCost: form.includeLabour ? (Number(form.labourCost) || 0) : 0,
      })
        .then((preview) => setCostPreview(preview || null))
        .catch(() => setCostPreview(null))
        .finally(() => setCostPreviewLoading(false));
    }, 350);

    return () => {
      clearTimeout(timer);
      setCostPreviewLoading(false);
    };
  }, [
    canPostForSelectedOrder,
    form.workOrderId,
    form.goodQty,
    form.rejectQty,
    form.reworkQty,
    form.uomId,
    form.includeLabour,
    form.labourCost,
    productId,
  ]);

  const outputCostDisplay = costPreview || outputCostEstimate;
  const outputUomLabel = outputUomOption?.label || stockUomLabel || "";

  useEffect(() => {
    if (isEditMode || !canApproveWorkOrder || !canPostForSelectedOrder || !form.workOrderId || !form.sectorId) {
      return;
    }
    if (!localStockSummary || localStockLoading || materialStockLoading || topUpLoading) {
      return;
    }
    if (!localStockAssigned || shortfallItems.length === 0) {
      return;
    }

    const key = `${form.workOrderId}:${form.sectorId}`;
    if (autoTopUpAttemptedFor.current === key) {
      return;
    }

    const items = shortfallItems
      .map((item) => {
        const sectorAvailable = Number(materialStockByProduct[item.productId] ?? 0);
        if (sectorAvailable <= 0.0001) {
          return null;
        }
        const factor = Number(item.conversionFactor) || 1;
        const shortfallOp = convertBaseToOperationalQty(Number(item.shortfallQty), factor);
        const capOp = convertBaseToOperationalQty(sectorAvailable, factor);
        const qty = Math.min(shortfallOp, capOp);
        if (!Number.isFinite(qty) || qty <= 0.0001) {
          return null;
        }
        return { productId: Number(item.productId), qty };
      })
      .filter(Boolean);

    if (items.length === 0) {
      autoTopUpAttemptedFor.current = key;
      return;
    }

    autoTopUpAttemptedFor.current = key;

    (async () => {
      setTopUpLoading(true);
      try {
        const result = await workOrderService.topUpLocalStock(
          form.workOrderId,
          items,
          Number(form.sectorId) || null
        );
        const nextSummary = result?.localStock || (await workOrderService.getLocalStock(form.workOrderId));
        setLocalStockSummary(nextSummary || { localStockAssigned: false, items: [] });
        setTopUpQtyByProduct(buildTopUpQtyDrafts(nextSummary?.items));
        await loadMaterialStockMap();
        toast.success("Local stock auto-funded from sector.");
      } catch (actionError) {
        const message = workOrderService.getErrorMessage(actionError, "Auto top-up could not complete.");
        toast.info(message);
      } finally {
        setTopUpLoading(false);
      }
    })();
  }, [
    isEditMode,
    canApproveWorkOrder,
    canPostForSelectedOrder,
    form.workOrderId,
    form.sectorId,
    localStockSummary,
    localStockLoading,
    materialStockLoading,
    topUpLoading,
    localStockAssigned,
    shortfallItems,
    materialStockByProduct,
    loadMaterialStockMap,
  ]);

  useEffect(() => {
    if (isEditMode || batchNoTouchedRef.current || !form.outputDate) {
      return undefined;
    }

    let active = true;

    productionOutputService.getNextBatchNo(form.outputDate)
      .then((batchNo) => {
        if (active && batchNo && !batchNoTouchedRef.current) {
          setForm((current) => ({ ...current, batchNo }));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [form.outputDate, isEditMode]);

  const syncOutputHeaderSection = async () => {
    setContextSyncing(true);
    setError("");

    try {
      await Promise.all([
        loadOutputWorkOrders(),
        loadOutputSectors(),
        loadFgStock(),
      ]);
    } catch (loadError) {
      const message = productionOutputService.getErrorMessage(loadError, "Failed to refresh production-output context.");
      setError(message);
      toast.error(message);
    } finally {
      setContextSyncing(false);
    }
  };

  const syncLocalStockSection = async () => {
    setError("");

    try {
      await Promise.all([
        loadLocalStock(form.workOrderId, { notifyMissing: true }),
        loadMaterialStockMap(),
      ]);
    } catch (loadError) {
      const message = workOrderService.getErrorMessage(loadError, "Failed to refresh work-order local stock.");
      setError(message);
      toast.error(message);
    }
  };

  const syncMaterialsSection = async () => {
    setMaterialsSyncing(true);
    setError("");

    try {
      await Promise.all([
        loadWorkOrderDetail({ preserveDrafts: true }),
        loadMaterialStockMap(),
        loadLocalStock(form.workOrderId),
      ]);
    } catch (loadError) {
      const message = workOrderService.getErrorMessage(loadError, "Failed to refresh production materials.");
      setError(message);
      toast.error(message);
    } finally {
      setMaterialsSyncing(false);
    }
  };

  const syncOutputQuantitiesSection = async () => {
    setQuantitiesSyncing(true);
    setError("");

    try {
      await loadOutputWorkOrders();
    } catch (loadError) {
      const message = productionOutputService.getErrorMessage(loadError, "Failed to refresh production-output work-order data.");
      setError(message);
      toast.error(message);
    } finally {
      setQuantitiesSyncing(false);
    }
  };

  function updateMaterialDraft(materialId, field, value) {
    setMaterialDrafts((current) => ({
      ...current,
      [materialId]: {
        ...(current[materialId] || { selected: true, requiredQty: 0, issuedQty: 0 }),
        [field]: value,
      },
    }));
  }

  function capQtyAgainstLocalStock(material, rawValue) {
    if (!localStockAssigned || !material?.productId) {
      return rawValue;
    }

    const local = localStockByProduct[material.productId];
    const capBase = local != null ? Number(local.quantity) : 0;
    const factor = Number(material.conversionFactor) || 1;
    const capOperational = convertBaseToOperationalQty(capBase, factor);
    const productLabel = material.productName || "material";

    if (Number(rawValue) > capOperational + 0.0001) {
      toast.error(`Issued qty for ${productLabel} cannot exceed local stock (${capBase.toLocaleString()} ${local.uomName || ""}). Top up or request materials first.`);
      return String(capOperational);
    }

    return rawValue;
  }

  async function refreshWorkOrderDetail({ clearMaterialId = null } = {}) {
    const refreshed = await loadWorkOrderDetail({ preserveDrafts: true });
    await loadLocalStock(form.workOrderId);

    if (clearMaterialId) {
      setMaterialDrafts((current) => buildMaterialDrafts(refreshed, current));
    }

    return refreshed;
  }

  async function handleApplyMaterialChanges() {
    if (!canUpdateWorkOrder || !form.workOrderId) {
      toast.error("You do not have permission to update work-order materials.");
      return;
    }

    const changes = materialItems.filter((material) => {
      if (!isMaterialRemaining(material)) {
        return false;
      }

      const draft = materialDrafts[material.id];
      if (!draft?.selected) {
        return false;
      }

      const reqChanged = Number(draft.requiredQty) !== Number(material.requiredQty || 0);
      const issChanged = Number(draft.issuedQty) !== Number(material.issuedQty || 0);
      return reqChanged || issChanged;
    });

    if (changes.length === 0) {
      toast.info("No material quantity changes to apply.");
      return;
    }

    for (const material of changes) {
      if (!isMaterialRemaining(material)) {
        continue;
      }

      const draft = materialDrafts[material.id];
      const issuedQty = Number(draft.issuedQty);
      if (!localStockAssigned) {
        toast.error("Allocate / fund local stock first (release the work order to fund local stock).");
        return;
      }

      const local = localStockByProduct[material.productId];
      const cap = local != null ? Number(local.quantity) : 0;
      const factor = Number(material.conversionFactor) || 1;
      const issuedBase = issuedQty * factor;
      if (issuedBase > cap + 0.0001) {
        toast.error(`Issued qty for ${material.productName} exceeds local stock (${cap.toLocaleString()} ${local.uomName || ""}). Top up or request materials first.`);
        return;
      }
    }

    setApplyChangesLoading(true);
    try {
      await Promise.all(changes.map((material) => {
        const draft = materialDrafts[material.id];
        return workOrderService.updateItem(form.workOrderId, material.id, {
          requiredQty: Number(draft.requiredQty),
          issuedQty: Number(draft.issuedQty),
        });
      }));

      await refreshWorkOrderDetail();
      toast.success("Material quantities updated.");
    } catch (actionError) {
      toast.error(workOrderService.getErrorMessage(actionError, "Failed to apply material changes."));
    } finally {
      setApplyChangesLoading(false);
    }
  }

  async function handleAddExtraItem() {
    if (!canPostMaterial) {
      toast.error("Material posting is locked for this work order.");
      return;
    }

    if (!extraItemDraft.productId || !extraItemDraft.extraItemReason?.trim()) {
      toast.error("Product and reason for extra item are required.");
      return;
    }

    const requiredQty = Number(extraItemDraft.requiredQty);
    const issuedQty = Number(extraItemDraft.issuedQty || 0);

    if (!Number.isFinite(requiredQty) || requiredQty < 0) {
      toast.error("Enter a valid required quantity.");
      return;
    }

    // An extra item is usually a product the work order has never held, so it has no
    // local (work-order) stock yet. That is not a shortage: if the sector has the
    // stock, pull what is missing from the sector into local stock first, then add
    // the item. Only block when the sector itself cannot cover it.
    const extraProductId = Number(extraItemDraft.productId);
    let topUpNeeded = 0;

    if (issuedQty > 0) {
      const local = localStockByProduct[extraProductId];
      const localQty = local != null ? Number(local.quantity) : 0;
      const alreadyIssued = local != null ? Number(local.issuedToProductionQty || 0) : 0;
      // Extra item input is in the product's base UOM.
      topUpNeeded = Math.max(alreadyIssued + issuedQty - localQty, 0);

      if (topUpNeeded > 0.0001) {
        if (!canApproveWorkOrder) {
          toast.error("This product has no local stock yet and you do not have permission to top it up from the sector. Ask a work-order approver to top up first.");
          return;
        }

        if (canReadStock) {
          const sectorAvailable = Number(materialStockByProduct[extraProductId] ?? 0);
          if (sectorAvailable + 0.0001 < topUpNeeded) {
            toast.error(
              `Insufficient sector stock for this product. Need ${topUpNeeded.toLocaleString()} but only ${sectorAvailable.toLocaleString()} is available in the selected sector.`,
            );
            return;
          }
        }
      }
    }

    setAddingExtraItem(true);
    try {
      if (topUpNeeded > 0.0001) {
        const topUp = await workOrderService.topUpLocalStock(
          form.workOrderId,
          [{ productId: extraProductId, qty: topUpNeeded }],
          Number(form.sectorId) || null,
        );
        const funded = Number(topUp?.results?.[0]?.fundedQty ?? 0);
        if (funded + 0.0001 < topUpNeeded) {
          throw new Error(
            `Only ${funded.toLocaleString()} of ${topUpNeeded.toLocaleString()} could be pulled from the selected sector.`,
          );
        }
        await loadMaterialStockMap();
      }

      await workOrderService.addItem(form.workOrderId, {
        productId: Number(extraItemDraft.productId),
        requiredQty,
        issuedQty,
        extraItemReason: extraItemDraft.extraItemReason.trim(),
      });

      await refreshWorkOrderDetail();
      setExtraItemDraft({ productId: "", requiredQty: "", issuedQty: "", extraItemReason: "" });
      setShowExtraItemForm(false);
      toast.success("Extra material item added.");
    } catch (actionError) {
      toast.error(workOrderService.getErrorMessage(actionError, "Failed to add extra item."));
    } finally {
      setAddingExtraItem(false);
    }
  }

  async function handleTopUpLocalStock() {
    if (!canApproveWorkOrder || !form.workOrderId) {
      toast.error("You do not have permission to top up local stock.");
      return;
    }

    if (!localStockAssigned) {
      toast.error("Allocate / fund local stock first (release the work order to fund local stock).");
      return;
    }

    const items = shortfallItems
      .map((item) => {
        const factor = Number(item.conversionFactor) || 1;
        const draft = topUpQtyByProduct[item.productId];
        const defaultQty = draft != null ? Number(draft) : convertBaseToOperationalQty(Number(item.shortfallQty), factor);
        const qty = Number.isFinite(defaultQty) && defaultQty > 0.0001 ? defaultQty : 0;
        return { productId: Number(item.productId), qty };
      })
      .filter((item) => Number.isFinite(item.qty) && item.qty > 0.0001);

    if (items.length === 0) {
      toast.info("No shortfall quantities to top up.");
      return;
    }

    setTopUpLoading(true);
    try {
      const result = await workOrderService.topUpLocalStock(form.workOrderId, items, Number(form.sectorId) || null);
      const nextSummary = result?.localStock || await workOrderService.getLocalStock(form.workOrderId);
      setLocalStockSummary(nextSummary || { localStockAssigned: false, items: [] });
      setTopUpQtyByProduct(buildTopUpQtyDrafts(nextSummary?.items));
      await loadMaterialStockMap();

      const results = result?.results || [];
      const shortfalls = results.filter((r) => (Number(r?.fundedQty) || 0) < (Number(r?.requestedQty) || 0) - 0.0001);
      if (shortfalls.length > 0) {
        const names = shortfalls
          .map((r) => {
            const product = nextSummary?.items?.find((i) => Number(i.productId) === Number(r.productId))?.product;
            return product?.productName || product?.productId || `Product ${r.productId}`;
          })
          .filter(Boolean)
          .join(", ");
        const detail = names ? ` — ${names}` : "";
        toast.warning(`Local stock topped up partially${detail}. Some products could not be fully funded from the selected sector.`);
      } else if (results.length > 0) {
        toast.success("Local stock topped up from sector.");
      } else {
        toast.info("No quantities were funded from the selected sector.");
      }
    } catch (actionError) {
      toast.error(workOrderService.getErrorMessage(actionError, "Failed to top up local stock."));
    } finally {
      setTopUpLoading(false);
    }
  }

  async function handleRequestLocalStockMaterials() {
    if (!canApproveWorkOrder || !form.workOrderId) {
      toast.error("You do not have permission to request local-stock materials.");
      return;
    }

    if (!requestForm.departmentId) {
      toast.error("Select a department for the materials request.");
      return;
    }

    const items = shortfallItems
      .map((item) => ({
        productId: Number(item.productId),
        qty: Number(item.shortfallQty),
      }))
      .filter((item) => Number.isFinite(item.qty) && item.qty > 0);

    if (items.length === 0) {
      toast.info("No shortfall lines to request.");
      return;
    }

    setRequestLoading(true);
    try {
      await workOrderService.requestLocalStockMaterials(form.workOrderId, {
        departmentId: Number(requestForm.departmentId),
        toSectorId: requestForm.toSectorId ? Number(requestForm.toSectorId) : undefined,
        items,
      });
      await loadLocalStock(form.workOrderId);
      setShowRequestForm(false);
      setRequestForm({ departmentId: "", toSectorId: "" });
      toast.success("Material request created for local-stock shortfall.");
    } catch (actionError) {
      toast.error(workOrderService.getErrorMessage(actionError, "Failed to request materials."));
    } finally {
      setRequestLoading(false);
    }
  }

  function handleLabourToggle(checked) {
    if (!checked) {
      setForm((current) => ({
        ...current,
        includeLabour: false,
        labourId: "",
        labourCost: 0,
      }));
      return;
    }

    const source = approvedLabourInfo.length > 0 ? approvedLabourInfo : labourInfo;
    const defaultLabour = source[0];
    const defaultCost = defaultLabour
      ? resolveLabourCost(defaultLabour)
      : 0;

    setForm((current) => ({
      ...current,
      includeLabour: true,
      labourId: current.labourId || (defaultLabour ? String(defaultLabour.id ?? defaultLabour.value) : ""),
      labourCost: current.labourCost || defaultCost,
    }));
  }

  function handleLabourChange(labourId) {
    const match = (labourInfo || []).find((labour) => String(labour.id ?? labour.value) === String(labourId));
    setForm((current) => ({
      ...current,
      labourId,
      labourCost: match ? resolveLabourCost(match) : current.labourCost,
    }));
  }

  const totalQuantity = Number(form.goodQty || 0) + Number(form.rejectQty || 0) + Number(form.reworkQty || 0);
  const remainingOutputQty = useMemo(() => {
    const planned = Number(workOrderDetail?.plannedQty ?? selectedOrder?.plannedQty ?? 0);
    const completed = Number(workOrderDetail?.completedQty ?? selectedOrder?.completedQty ?? 0);
    const rejected = Number(workOrderDetail?.rejectedQty ?? selectedOrder?.rejectedQty ?? 0);
    const reworked = Number(workOrderDetail?.reworkedQty ?? selectedOrder?.reworkedQty ?? 0);
    return Math.max(0, planned - completed - rejected - reworked);
  }, [workOrderDetail, selectedOrder]);
  const remainingAfterOutput = isDraftEditable
  ? Math.max(0, remainingOutputQty - totalQuantity)
  : remainingOutputQty;
const isShortOfPlan = isDraftEditable && totalQuantity > 0 && remainingAfterOutput > 0;
  const yieldPct = selectedOrder?.plannedQty ? Math.round((Number(form.goodQty || 0) / selectedOrder.plannedQty) * 100) : 0;
  const finishedProductObj = selectedOrder?.product || existingRecord?.product;
  const finishedProductFallbackName = selectedOrder?.productName || selectedOrder?.product?.productName || existingRecord?.productName || "Not selected";
  const finishedProductIsSecret = !!finishedProductObj?.isSecretCode;
  const finishedProductIsRevealed = finishedProductIsSecret && canViewSecretName && revealSecretNames;
  const finishedProductName = secretAwareName(finishedProductObj, finishedProductFallbackName, canViewSecretName, revealSecretNames);
  const finishedProductCode = selectedOrder?.product?.productId || selectedOrder?.product?.sku || existingRecord?.product?.productId || "";
  const fgStockDisplay = formatStockDisplay({
    canRead: canReadStock,
    loading: fgStockLoading,
    qty: fgStockQty,
    uomLabel: stockUomLabel,
  });
  const extraItemProductId = Number(extraItemDraft.productId) || null;
  const extraItemProduct = extraItemProductId != null
    ? extraItemProductSearch.getProduct(extraItemProductId)
    : null;
  const extraItemUomLabel = extraItemProductId != null
    ? (materialStockUnitByProduct[extraItemProductId]
      || extraItemProduct?.unit?.name
      || extraItemProduct?.uomName
      || extraItemProduct?.uom
      || "")
    : "";
  const extraItemStockText = extraItemProductId == null
    ? ""
    : !form.sectorId
      ? "Select a sector to view stock"
      : !canReadStock
        ? "Sector stock: —"
        : materialStockLoading
          ? "Sector stock: loading…"
          : `Sector stock: ${Number(materialStockByProduct[extraItemProductId] ?? 0).toLocaleString()}${extraItemUomLabel ? ` ${extraItemUomLabel}` : ""}`;
  const draftSaveBlocker = firstOutputDraftSaveBlocker({
    form,
    canPostForSelectedOrder,
  });

  async function handleSubmit() {
    if (!canSubmit) {
      toast.error(
        `You do not have permission to ${isEditMode ? "update" : "create"} production outputs.`,
      );
      return;
    }

    if (!isDraftEditable) {
      toast.error("Only draft production outputs can be edited.");
      return;
    }

    if (draftSaveBlocker) {
      toast.error(draftSaveBlocker);
      return;
    }

    const payload = {
      workOrderId: Number(form.workOrderId),
      productId: selectedOrder?.productId || workOrderDetail?.productId,
      sectorId: Number(form.sectorId),
      outputDate: form.outputDate,
      quantity: totalQuantity,
      goodQty: Number(form.goodQty) || 0,
      rejectQty: Number(form.rejectQty) || 0,
      reworkQty: Number(form.reworkQty) || 0,
      uomId: form.uomId ? Number(form.uomId) : null,
      uom: form.uomId ? undefined : "pcs",
      batchNo: form.batchNo || null,
      lotNo: form.lotNo || null,
      remarks: form.remarks.trim() || null,
      isLabourBill: form.includeLabour,
      labourId: form.includeLabour ? Number(form.labourId) : null,
      labourCost: form.includeLabour ? Number(form.labourCost) || 0 : 0,
    };

    setSaving(true);

    try {
      if (isEditMode) {
        await productionOutputService.update(id, payload);
        toast.success("Production output draft updated successfully.");
      } else {
        await productionOutputService.create(payload);
        toast.success("Production output draft created successfully.");
      }

      prefetchNavigate("/production-output", { source: "workflow-action" });
    } catch (submitError) {
      toast.error(
        productionOutputService.getErrorMessage(
          submitError,
          isEditMode
            ? "Failed to update production output draft."
            : "Failed to create production output draft.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading production-output form...</div>;
  }

  return (
    <div>
      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}
      {!canSubmit && (
        <div className="mb-4">
          <ScmAccessScopeNotice
            title={isEditMode ? "Production output update not allowed" : "Production output create not allowed"}
            message={
              isEditMode
                ? "This account does not have production-output update permission."
                : "This account does not have production-output create permission."
            }
          />
        </div>
      )}
      {isEditMode && existingRecord?.status !== "draft" && (
        <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          This production output is {existingRecord?.status || "locked"} and can no longer be edited.
        </div>
      )}
      {selectedOrder && !canPostForSelectedOrder && (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
          Output posting is locked because this work order is {selectedOrderStatus.replace(/_/g, " ")}. Only in-progress work orders can receive new output postings.
        </div>
      )}
      <ScmPageHeader
        title={isEditMode ? "Edit Production Output Draft" : "Record Production Output"}
        subtitle={
          isEditMode
            ? "Edit draft details before final posting"
            : "Save a production output as draft; stock is added only when it is posted"
        }
        backLink="/production-output"
      >
        {/* Secret product name reveal — only rendered for users holding
            productionOutput.viewSecretName. Applies to the finished-product
            field and every row in the work-order materials table below. */}
        <ScmActionButton
          icon={qtySortOrder === "desc" ? "heroicons:bars-arrow-down" : qtySortOrder === "asc" ? "heroicons:bars-arrow-up" : "heroicons:bars-3-bottom-left"}
          label={qtySortOrder === "desc" ? "Qty: Highest first" : qtySortOrder === "asc" ? "Qty: Lowest first" : "Material: A → Z"}
          variant="secondary"
          onClick={() => setQtySortOrder((prev) => (prev === "name" ? "desc" : prev === "desc" ? "asc" : "name"))}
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
          <p className="text-xs uppercase tracking-wide text-slate-500">Work order</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{selectedOrder?.code || selectedOrder?.workOrderNo || "Not selected"}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Planned qty</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{Number(selectedOrder?.plannedQty || 0).toLocaleString()}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Posting qty</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{totalQuantity.toLocaleString()}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Yield</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{yieldPct}%</p>
        </div>
      </div>

      <ScmDetailSection title="Output header" className="mb-6" onSync={syncOutputHeaderSection} syncing={loading || contextSyncing} syncDisabled={loading || contextSyncing || saving || !canSubmit} syncLabel="Sync output header">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1.15fr)_minmax(0,1fr)_auto]">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Production sector
            <div className="mt-1">
              <ScmSearchableSelect
                id="productionOutputSector"
                options={sectorOptions}
                value={form.sectorId ? String(form.sectorId) : ""}
                onChange={handleSectorChange}
                placeholder="Select production sector"
                isDisabled={!isDraftEditable || saving}
              />
            </div>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Work order
            <div className="mt-1">
              <ScmSearchableSelect
                id="productionOutputWorkOrder"
                options={workOrderOptions}
                value={form.workOrderId ? String(form.workOrderId) : ""}
                onChange={(value) => {
                  const match = workOrders.find((order) => String(order.id) === String(value));
                  setForm((current) => ({
                    ...current,
                    workOrderId: value,
                    sectorId: current.sectorId || match?.sectorId || "",
                    uomId: current.uomId || resolveDefaultUomId(match?.product || match),
                  }));
                }}
                placeholder={form.sectorId ? "Select work order" : "Select a sector first"}
                isDisabled={!isDraftEditable || saving || !form.sectorId}
              />
            </div>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Output date
            <input type="date" value={form.outputDate} disabled={!canPostForSelectedOrder || saving || !isDraftEditable} onChange={(event) => update("outputDate", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </label>
          <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-1 lg:w-fit lg:justify-self-end">
            <div className="min-w-[4.5rem] rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Yield</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-200">{yieldPct}%</p>
            </div>
            <div className="min-w-[4.5rem] rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 dark:border-sky-500/30 dark:bg-sky-500/10">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300">FG stock</p>
              {fgStockLoading && canReadStock ? (
                <div className="mt-0.5 flex items-center gap-1 text-xs text-sky-700 dark:text-sky-200">
                  <Icon icon="heroicons:arrow-path" className="animate-spin text-sm" />
                  <span>…</span>
                </div>
              ) : (
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-sky-700 dark:text-sky-200">{fgStockDisplay}</p>
              )}
            </div>
          </div>
        </div>
      </ScmDetailSection>

      <ScmDetailSection
        title="Work order local stock"
        className="mb-6"
        onSync={syncLocalStockSection}
        syncing={loading || localStockLoading}
        syncDisabled={loading || localStockLoading || saving || topUpLoading || requestLoading || !form.workOrderId}
        syncLabel="Sync local stock"
        actions={canApproveWorkOrder && form.workOrderId && localStockAssigned ? (
          <div className="flex flex-wrap gap-2">
            <ScmActionButton
              icon="heroicons:arrow-up-circle"
              label={topUpLoading ? "Topping up..." : "Top up from sector"}
              variant="secondary"
              onClick={handleTopUpLocalStock}
              disabled={topUpLoading || requestLoading || shortfallItems.length === 0 || localStockLoading}
            />
            <ScmActionButton
              icon="heroicons:clipboard-document-list"
              label="Request materials"
              variant="secondary"
              onClick={() => setShowRequestForm((current) => !current)}
              disabled={topUpLoading || requestLoading || shortfallItems.length === 0 || localStockLoading}
            />
          </div>
        ) : null}
      >
        {!form.workOrderId ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Select a work order to load local stock.</p>
        ) : localStockLoading && !localStockSummary ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading local stock...</p>
        ) : !localStockAssigned ? (
          <p className="text-sm text-amber-700 dark:text-amber-200">
            Local stock is not assigned yet. Release the work order to fund local stock before issuing materials.
          </p>
        ) : (
          <>
            {showRequestForm ? (
              <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/40">
                <p className="mb-3 text-sm font-medium text-slate-700 dark:text-slate-200">Request shortfall materials</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm text-slate-600 dark:text-slate-300">
                    Department
                    <div className="mt-1">
                      <ScmSearchableSelect
                        id="localStockRequestDepartment"
                        options={departmentOptions}
                        value={requestForm.departmentId ? String(requestForm.departmentId) : ""}
                        onChange={(value) => setRequestForm((current) => ({ ...current, departmentId: value }))}
                        placeholder="Select department"
                        isDisabled={requestLoading}
                      />
                    </div>
                  </label>
                  <label className="text-sm text-slate-600 dark:text-slate-300">
                    To sector (optional)
                    <div className="mt-1">
                      <ScmSearchableSelect
                        id="localStockRequestToSector"
                        options={sectorOptions}
                        value={requestForm.toSectorId ? String(requestForm.toSectorId) : ""}
                        onChange={(value) => setRequestForm((current) => ({ ...current, toSectorId: value }))}
                        placeholder="Select destination sector"
                        isDisabled={requestLoading}
                      />
                    </div>
                  </label>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <ScmActionButton
                    icon="heroicons:paper-airplane"
                    label={requestLoading ? "Requesting..." : "Create request"}
                    variant="primary"
                    onClick={handleRequestLocalStockMaterials}
                    disabled={requestLoading || !requestForm.departmentId}
                  />
                  <ScmActionButton
                    icon="heroicons:x-mark"
                    label="Cancel"
                    variant="secondary"
                    onClick={() => {
                      setShowRequestForm(false);
                      setRequestForm({ departmentId: "", toSectorId: "" });
                    }}
                    disabled={requestLoading}
                  />
                </div>
              </div>
            ) : null}

            {(localStockSummary?.items || []).length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No local stock lines for this work order.</p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <h4 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">Work order local stock</h4>
                  <div className="overflow-x-auto">
                    <table className="min-w-full border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700">
                          <th className="px-2 py-2 font-semibold">Product</th>
                          <th className="px-2 py-2 font-semibold">Funded qty</th>
                          <th className="px-2 py-2 font-semibold">Issued</th>
                          <th className="px-2 py-2 font-semibold">Remaining after issue</th>
                          <th className="px-2 py-2 font-semibold">Shortfall</th>
                          {canApproveWorkOrder ? <th className="px-2 py-2 font-semibold">Top-up qty</th> : null}
                        </tr>
                      </thead>
                      <tbody>
                        {sortedLocalStockItems.map((item) => {
                          const productLabel = localStockProductName(item);
                          const productCode = item.product?.productId || item.product?.sku || "";
                          const hasShortfall = Number(item.shortfallQty) > 0.0001;
                          const isZeroStock = Number(item.quantity) <= 0.0001 && Number(item.requiredQty) > 0.0001;
                          const rowIsRed = hasShortfall || isZeroStock;
                          const uomName = item.uomName || "";

                          return (
                            <tr
                              key={item.id || item.productId}
                              className={clsx(
                                "border-b",
                                rowIsRed
                                  ? "border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10"
                                  : "border-slate-100 dark:border-slate-800",
                              )}
                            >
                              <td className="px-2 py-2 align-top">
                                <div className="font-medium text-slate-800 dark:text-slate-100">{productLabel}</div>
                                {productCode ? <div className="text-[11px] uppercase text-slate-400">{productCode}</div> : null}
                              </td>
                              <td className="px-2 py-2 align-top text-slate-700 dark:text-slate-200">
                                {Number(item.quantity || 0).toLocaleString()} {uomName}
                              </td>
                              <td className="px-2 py-2 align-top text-slate-700 dark:text-slate-200">
                                {Number(item.issuedToProductionQty || 0).toLocaleString()} {uomName}
                              </td>
                              <td className="px-2 py-2 align-top font-medium text-slate-700 dark:text-slate-200">
                                {Number(item.remainingAfterIssue ?? item.remainingUnconsumedQty ?? 0).toLocaleString()} {uomName}
                              </td>
                              <td className="px-2 py-2 align-top">
                                <span className={hasShortfall ? "font-medium text-red-700 dark:text-red-200" : "text-slate-700 dark:text-slate-200"}>
                                  {Number(item.shortfallQty || 0).toLocaleString()} {uomName}
                                </span>
                              </td>
                              {canApproveWorkOrder ? (
                                <td className="px-2 py-2 align-top">
                                  {hasShortfall ? (
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="number"
                                        min="0"
                                        step="0.0001"
                                        value={topUpQtyByProduct[item.productId] ?? String(convertBaseToOperationalQty(Number(item.shortfallQty), Number(item.conversionFactor) || 1))}
                                        disabled={topUpLoading || requestLoading}
                                        onChange={(event) => setTopUpQtyByProduct((current) => ({
                                          ...current,
                                          [item.productId]: event.target.value,
                                        }))}
                                        className="w-full min-w-[80px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                                      />
                                      {uomName ? <span className="text-xs text-slate-500">{uomName}</span> : null}
                                    </div>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                              ) : null}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3 dark:border-sky-500/30 dark:bg-sky-500/10">
                  <h4 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Production sector stock
                    {selectedSector ? (
                      <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">({sectorLabel(selectedSector, `Sector #${selectedSector?.id || ""}`)})</span>
                    ) : null}
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="min-w-full border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700">
                          <th className="px-2 py-2 font-semibold">Product</th>
                          <th className="px-2 py-2 font-semibold">Sector available</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedLocalStockItems.map((item) => {
                          const productLabel = localStockProductName(item);
                          const productCode = item.product?.productId || item.product?.sku || "";
                          const sectorAvailableQty = item.productId != null ? (materialStockByProduct[item.productId] ?? 0) : null;
                          const hasShortfall = Number(item.shortfallQty) > 0.0001;
                          const isZeroSectorStock = Number(sectorAvailableQty) <= 0.0001;
                          const cannotCoverShortfall = hasShortfall && Number(sectorAvailableQty) < Number(item.shortfallQty) - 0.0001;
                          const rowIsRed = hasShortfall || isZeroSectorStock || cannotCoverShortfall;

                          const sectorStockDisplay = formatStockDisplay({
                            canRead: canReadStock,
                            loading: materialStockLoading,
                            qty: sectorAvailableQty,
                            uomLabel: item.uomName || formatUomLabel(item.product || item, ""),
                          });

                          return (
                            <tr
                              key={`sector-${item.id || item.productId}`}
                              className={clsx(
                                "border-b",
                                rowIsRed
                                  ? "border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10"
                                  : "border-slate-100 dark:border-slate-800",
                              )}
                            >
                              <td className="px-2 py-2 align-top">
                                <div className="font-medium text-slate-800 dark:text-slate-100">{productLabel}</div>
                                {productCode ? <div className="text-[11px] uppercase text-slate-400">{productCode}</div> : null}
                              </td>
                              <td className="px-2 py-2 align-top">
                                {materialStockLoading && canReadStock ? (
                                  <span className="inline-flex items-center gap-1 text-slate-500">
                                    <Icon icon="heroicons:arrow-path" className="animate-spin text-sm" />
                                  </span>
                                ) : (
                                  <span className={clsx("font-medium", rowIsRed ? "text-red-700 dark:text-red-200" : "text-slate-700 dark:text-slate-200")}>
                                    {sectorStockDisplay}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </ScmDetailSection>

      <ScmDetailSection
        title="Materials used"
        className="mb-6"
        onSync={syncMaterialsSection}
        syncing={loading || materialsSyncing}
        syncDisabled={loading || materialsSyncing || saving || applyChangesLoading || !form.workOrderId}
        syncLabel="Sync materials used"
        actions={canUpdateWorkOrder && form.workOrderId ? (
          <ScmActionButton
            icon="heroicons:check-circle"
            label={applyChangesLoading ? "Applying..." : "Apply changes"}
            variant="secondary"
            onClick={handleApplyMaterialChanges}
            disabled={!canPostMaterial || applyChangesLoading || addingExtraItem || topUpLoading || requestLoading}
          />
        ) : null}
      >
        {!form.workOrderId ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Select a work order to load production materials.</p>
        ) : (
          <>
            {canPostMaterial && (
              <div className="mb-4">
                {!showExtraItemForm ? (
                  <ScmActionButton
                    icon="heroicons:plus-circle"
                    label="Add extra item"
                    variant="secondary"
                    onClick={() => setShowExtraItemForm(true)}
                    disabled={addingExtraItem || applyChangesLoading}
                  />
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/40">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Add extra material item</p>
                      {extraItemDraft.productId ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
                          <Icon icon="heroicons:cube" className="text-sm" />
                          {extraItemStockText}
                        </span>
                      ) : null}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="text-sm text-slate-600 dark:text-slate-300">
                        Product
                        <div className="mt-1">
                          <ScmAsyncProductSelect
                            searchController={extraItemProductSearch}
                            value={extraItemDraft.productId}
                            onChange={(value) => setExtraItemDraft((current) => ({ ...current, productId: value }))}
                            placeholder="Search or select product"
                          />
                        </div>
                      </label>
                      <label className="text-sm text-slate-600 dark:text-slate-300">
                        Required
                        <input
                          type="number"
                          min="0"
                          step="0.0001"
                          value={extraItemDraft.requiredQty}
                          onChange={(event) => setExtraItemDraft((current) => ({ ...current, requiredQty: event.target.value }))}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                        />
                      </label>
                      <label className="text-sm text-slate-600 dark:text-slate-300">
                        Issued
                        <input
                          type="number"
                          min="0"
                          step="0.0001"
                          value={extraItemDraft.issuedQty}
                          onChange={(event) => setExtraItemDraft((current) => ({ ...current, issuedQty: event.target.value }))}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                        />
                      </label>
                      <label className="text-sm text-slate-600 dark:text-slate-300 sm:col-span-2 lg:col-span-1">
                        Reason for extra item addition
                        <input
                          value={extraItemDraft.extraItemReason}
                          onChange={(event) => setExtraItemDraft((current) => ({ ...current, extraItemReason: event.target.value }))}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                          placeholder="Required"
                        />
                      </label>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <ScmActionButton
                        icon="heroicons:plus"
                        label={addingExtraItem ? "Adding..." : "Add"}
                        variant="primary"
                        onClick={handleAddExtraItem}
                        disabled={addingExtraItem}
                      />
                      <ScmActionButton
                        icon="heroicons:x-mark"
                        label="Cancel"
                        variant="secondary"
                        onClick={() => {
                          setShowExtraItemForm(false);
                          setExtraItemDraft({ productId: "", requiredQty: "", issuedQty: "", extraItemReason: "" });
                        }}
                        disabled={addingExtraItem}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
            {visibleMaterialItems.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {materialItems.length > 0
                  ? "All configured material lines are fully consumed or returned."
                  : "No material lines are configured for this work order."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700">
                      <th className="px-2 py-2 font-semibold">Edit</th>
                      <th className="px-2 py-2 font-semibold">Product</th>
                      <th className="px-2 py-2 font-semibold">Required</th>
                      <th className="px-2 py-2 font-semibold">Issued</th>
                      <th className="px-2 py-2 font-semibold">Consumed</th>
                      <th className="px-2 py-2 font-semibold">Returned</th>
                      <th className="px-2 py-2 font-semibold">Remaining</th>
                      <th className="px-2 py-2 font-semibold text-right">BOM wise unit cost</th>
                      <th className="px-2 py-2 font-semibold text-right">BOM wise total cost</th>
                      <th className="px-2 py-2 font-semibold text-right">Running unit cost</th>
                      <th className="px-2 py-2 font-semibold text-right">Running total cost</th>
                      {!localStockAssigned ? <th className="px-2 py-2 font-semibold">Prod. stock</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleMaterialItems.map((material) => {
                      const draft = materialDrafts[material.id] || { selected: true, requiredQty: 0, issuedQty: 0 };
                      const localLine = material.productId != null ? localStockByProduct[material.productId] : null;
                      // material.unitCost is the WorkOrderItem's real cost, kept in
                      // sync with the actual FIFO/average price paid when stock was
                      // pulled for this work order (see WorkOrderLocalStockService::
                      // syncItemCostFromMovements). That IS the "running" price — it
                      // should never be re-derived from the product's flat basePrice.
                      // The static planning-time recipe cost instead comes from the
                      // BOM line this item was created from.
                      const bomWiseUnitCost = Number(
                        material.bomItem?.unitCost ?? material.bomUnitCost ?? material.unitCost ?? 0
                      );
                      const runningUnitCost = Number(material.unitCost || 0);
                      const requiredQty = Number(material.requiredQty || 0);
                      const remainingIssuedQty = localStockAssigned && localLine
                        ? Number(localLine.remainingUnconsumedQty ?? localLine.unusedReturnableQty ?? 0)
                        : Math.max(0, (material.issuedQty || 0) - (material.consumedQty || 0) - (material.returnedQty || 0));
                      const materialUomLabel = formatUomLabel(material, "");
                      const stockQty = !localStockAssigned && material.productId != null
                        ? (materialStockByProduct[material.productId] ?? 0)
                        : null;
                      const stockLoading = !localStockAssigned && materialStockLoading;
                      const materialStockDisplay = !localStockAssigned
                        ? formatStockDisplay({
                          canRead: canReadStock,
                          loading: stockLoading,
                          qty: stockQty,
                          uomLabel: materialUomLabel,
                        })
                        : null;
                      const materialCode = material.product?.productId || material.product?.sku || material.sku || "";
                      const isEditable = draft.selected && canUpdateWorkOrder;

                      return (
                        <tr key={material.id || material.productName} className={clsx("border-b border-slate-100 dark:border-slate-800", material.isExtraItem && "bg-amber-50/80 dark:bg-amber-500/10")}>
                          <td className="px-2 py-2 align-top">
                            <input
                              type="checkbox"
                              checked={Boolean(draft.selected)}
                              disabled={!canUpdateWorkOrder || saving}
                              onChange={(event) => updateMaterialDraft(material.id, "selected", event.target.checked)}
                              className="h-4 w-4 rounded border-slate-300"
                            />
                          </td>
                          <td className="px-2 py-2 align-top">
                            <div className="font-medium text-slate-800 dark:text-slate-100">
                              {(() => {
                                const isSecret = !!material.product?.isSecretCode;
                                const isRevealed = isSecret && canViewSecretName && revealSecretNames;
                                const displayName = secretAwareName(material.product, material.productName, canViewSecretName, revealSecretNames);
                                return (
                                  <span className="inline-flex items-center gap-1">
                                    {isSecret && (
                                      <Icon
                                        icon={isRevealed ? "heroicons:lock-open" : "heroicons:lock-closed"}
                                        width={13}
                                        className={isRevealed ? "text-emerald-500" : "text-amber-500"}
                                        title={isRevealed ? "Real name revealed" : "Secret-coded product"}
                                      />
                                    )}
                                    {displayName}
                                  </span>
                                );
                              })()}
                            </div>
                            {materialCode ? (
                              <div className="text-[11px] uppercase text-slate-400">{materialCode}</div>
                            ) : null}
                            {localLine?.batches?.length > 0 && (
                              <div className="mt-0.5 text-xs font-normal text-slate-400 dark:text-slate-500">
                                Batch: {localLine.batches.map((batch) => batch.batchNo).filter(Boolean).join(", ")}
                              </div>
                            )}
                            {material.isExtraItem ? (
                              <div className="mt-1 flex flex-wrap items-center gap-1">
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">Extra</span>
                                {material.extraItemReason ? (
                                  <span className="text-xs text-slate-500 dark:text-slate-400">{material.extraItemReason}</span>
                                ) : null}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-2 py-2 align-top">
                            {isEditable ? (
                              <input
                                type="number"
                                min="0"
                                step="0.0001"
                                value={draft.requiredQty}
                                onChange={(event) => {
                                  updateMaterialDraft(material.id, "requiredQty", event.target.value);
                                }}
                                className="w-full min-w-[80px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                              />
                            ) : (
                              <span className="text-slate-700 dark:text-slate-200">{Number(material.requiredQty || 0).toLocaleString()}</span>
                            )}
                          </td>
                          <td className="px-2 py-2 align-top">
                            {isEditable ? (
                              <input
                                type="number"
                                min="0"
                                step="0.0001"
                                value={draft.issuedQty}
                                onChange={(event) => {
                                  const capped = capQtyAgainstLocalStock(
                                    material,
                                    event.target.value
                                  );
                                  updateMaterialDraft(material.id, "issuedQty", capped);
                                }}
                                className="w-full min-w-[80px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                              />
                            ) : (
                              <span className="text-slate-700 dark:text-slate-200">{Number(material.issuedQty || material.requiredQty || 0).toLocaleString()}</span>
                            )}
                          </td>
                          <td className="px-2 py-2 align-top text-slate-700 dark:text-slate-200">{Number(material.consumedQty || 0).toLocaleString()}</td>
                          <td className="px-2 py-2 align-top text-slate-700 dark:text-slate-200">{Number(material.returnedQty || 0).toLocaleString()}</td>
                          <td className="px-2 py-2 align-top font-medium text-slate-700 dark:text-slate-200">{remainingIssuedQty.toLocaleString()}</td>
                          <td className="px-2 py-2 align-top text-right text-slate-700 dark:text-slate-200">{bomWiseUnitCost.toFixed(2)}</td>
                          <td className="px-2 py-2 align-top text-right text-slate-700 dark:text-slate-200">{(bomWiseUnitCost * requiredQty).toFixed(2)}</td>
                          <td className="px-2 py-2 align-top text-right text-emerald-600 dark:text-emerald-400">{runningUnitCost.toFixed(2)}</td>
                          <td className="px-2 py-2 align-top text-right font-semibold text-emerald-600 dark:text-emerald-400">{(runningUnitCost * requiredQty).toFixed(2)}</td>
                          {!localStockAssigned ? (
                            <td className="px-2 py-2 align-top">
                              {stockLoading && canReadStock ? (
                                <span className="inline-flex items-center gap-1 text-slate-500">
                                  <Icon icon="heroicons:arrow-path" className="animate-spin text-sm" />
                                </span>
                              ) : (
                                <span className="font-medium text-slate-700 dark:text-slate-200">{materialStockDisplay}</span>
                              )}
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </ScmDetailSection>

      <ScmDetailSection title="Output quantities" className="mb-6" onSync={syncOutputQuantitiesSection} syncing={loading || quantitiesSyncing} syncDisabled={loading || quantitiesSyncing || saving || !canSubmit} syncLabel="Sync output quantities">
        <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Planned qty
            <input disabled value={selectedOrder?.plannedQty || 0} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400" />
          </label>
          {/* <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Remaining qty
            <input disabled value={Number(remainingOutputQty || 0).toLocaleString()} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400" />
          </label> */}
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Remaining qty 
            <input
              disabled
              value={Number(remainingAfterOutput || 0).toLocaleString()}
              className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm font-semibold ${
                isShortOfPlan
                  ? "border-red-300 bg-red-50 text-red-600 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-400"
                  : "border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
              }`}
            />
            <span className="mt-1 block text-[11px] font-normal text-slate-500">
              Before this output: {Number(remainingOutputQty || 0).toLocaleString()}
            </span>
            {isShortOfPlan ? (
              <span className="mt-0.5 block text-[11px] font-medium text-red-600 dark:text-red-400">
                Short of plan. You'll be asked whether to complete the work order when posting.
              </span>
            ) : null}
          </label>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Unit cost{outputUomLabel ? ` (per ${outputUomLabel})` : ""}
            </p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-200">
              {costPreviewLoading && !outputCostDisplay
                ? "…"
                : outputCostDisplay && Number(outputCostDisplay.unitCost) > 0
                  ? `৳${Number(outputCostDisplay.unitCost).toFixed(2)}${outputUomLabel ? ` / ${outputUomLabel}` : ""}`
                  : "—"}
            </p>
            <p className="text-[10px] text-emerald-600/80 dark:text-emerald-300/70">
              {costPreview ? "live FIFO preview" : "estimated before posting"}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Total cost (est.)</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100">
              {outputCostDisplay && Number(outputCostDisplay.totalCost) > 0
                ? `৳${Number(outputCostDisplay.totalCost).toFixed(2)}`
                : "—"}
            </p>
            <p className="text-[10px] text-slate-400 dark:text-slate-500">materials + labour + overhead</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700">
                <th className="px-2 py-2 font-semibold">Product</th>
                <th className="px-2 py-2 font-semibold">Good qty</th>
                <th className="px-2 py-2 font-semibold">Rejected qty</th>
                <th className="px-2 py-2 font-semibold">Rework qty</th>
                <th className="px-2 py-2 font-semibold">UOM</th>
                <th className="px-2 py-2 font-semibold">Batch no</th>
                <th className="px-2 py-2 font-semibold">Lot no</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-100 dark:border-slate-800">
                <td className="px-2 py-2 align-top">
                  <div className="font-medium text-slate-800 dark:text-slate-100">
                    <span className="inline-flex items-center gap-1">
                      {finishedProductIsSecret && (
                        <Icon
                          icon={finishedProductIsRevealed ? "heroicons:lock-open" : "heroicons:lock-closed"}
                          width={13}
                          className={finishedProductIsRevealed ? "text-emerald-500" : "text-amber-500"}
                          title={finishedProductIsRevealed ? "Real name revealed" : "Secret-coded product"}
                        />
                      )}
                      {finishedProductName}
                    </span>
                  </div>
                  {finishedProductCode ? (
                    <div className="text-[11px] uppercase text-slate-400">{finishedProductCode}</div>
                  ) : null}
                </td>
                <td className="w-24 px-2 py-2 align-top">
                  {canEditLines ? (
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={form.goodQty === 0 ? "" : form.goodQty}
                      onChange={(event) => update("goodQty", event.target.value === "" ? "" : Number(event.target.value))}
                      className="w-20 max-w-[5.5rem] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    />
                  ) : (
                    <span className="text-slate-700 dark:text-slate-200">{Number(form.goodQty || 0).toLocaleString()}</span>
                  )}
                </td>
                <td className="w-24 px-2 py-2 align-top">
                  {canEditLines ? (
                    <input type="number" min="0" value={form.rejectQty} onChange={(event) => update("rejectQty", Number(event.target.value))} className="w-20 max-w-[5.5rem] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
                  ) : (
                    <span className="text-slate-700 dark:text-slate-200">{Number(form.rejectQty || 0).toLocaleString()}</span>
                  )}
                </td>
                <td className="w-24 px-2 py-2 align-top">
                  {canEditLines ? (
                    <input type="number" min="0" value={form.reworkQty} onChange={(event) => update("reworkQty", Number(event.target.value))} className="w-20 max-w-[5.5rem] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
                  ) : (
                    <span className="text-slate-700 dark:text-slate-200">{Number(form.reworkQty || 0).toLocaleString()}</span>
                  )}
                </td>
                <td className="w-40 min-w-[10rem] px-2 py-2 align-top">
                  {canEditLines ? (
                    <div className="w-40 min-w-[10rem]">
                      <UomSelect
                        value={form.uomId}
                        onChange={(value, option) => {
                          update("uomId", value);
                          setOutputUomOption(option || null);
                        }}
                        productId={selectedOrder?.productId}
                        usage="issue"
                      />
                    </div>
                  ) : (
                    <span className="text-slate-700 dark:text-slate-200">{formatUomLabel(selectedOrder?.product || selectedOrder || existingRecord) || form.uomId || "-"}</span>
                  )}
                </td>
                <td className="px-2 py-2 align-top">
                  {canEditLines ? (
                    <input
                      value={form.batchNo}
                      onChange={(event) => {
                        batchNoTouchedRef.current = true;
                        update("batchNo", event.target.value);
                      }}
                      className="w-full min-w-[140px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    />
                  ) : (
                    <span className="text-slate-700 dark:text-slate-200">{form.batchNo || "-"}</span>
                  )}
                </td>
                <td className="px-2 py-2 align-top">
                  {canEditLines ? (
                    <input value={form.lotNo} onChange={(event) => update("lotNo", event.target.value)} className="w-full min-w-[110px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
                  ) : (
                    <span className="text-slate-700 dark:text-slate-200">{form.lotNo || "-"}</span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/40">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={form.includeLabour}
              disabled={!canPostForSelectedOrder || saving || !isDraftEditable}
              onChange={(event) => handleLabourToggle(event.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Include labour?
          </label>
          {form.includeLabour ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-sm text-slate-600 dark:text-slate-300">
                Labour
                <div className="mt-1">
                  <ScmSearchableSelect
                    id="productionOutputLabour"
                    options={labourOptions}
                    value={form.labourId ? String(form.labourId) : ""}
                    onChange={handleLabourChange}
                    placeholder={labourLoading ? "Loading labour..." : "Select labour"}
                    isDisabled={!canPostForSelectedOrder || saving || labourLoading || !isDraftEditable}
                  />
                </div>
              </label>
              <label className="text-sm text-slate-600 dark:text-slate-300">
                Cost amount
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.labourCost}
                  disabled={!canPostForSelectedOrder || saving || !isDraftEditable}
                  onChange={(event) => update("labourCost", Number(event.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                />
              </label>
            </div>
          ) : null}
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Posting note" className="mb-6">
        <textarea rows={4} value={form.remarks} disabled={!canPostForSelectedOrder || saving || !isDraftEditable} onChange={(event) => update("remarks", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" placeholder="Yield exception, operator note, or by-product explanation" />
      </ScmDetailSection>

      <div className="flex flex-wrap gap-3">
        <ScmActionButton
          icon="heroicons:document-check"
          label={saving ? "Saving..." : isEditMode ? "Save changes" : "Save draft"}
          variant="primary"
          onClick={handleSubmit}
          disabled={
            !canSubmit
            || saving
            || !isDraftEditable
            || Boolean(draftSaveBlocker)
          }
        />
        <ScmActionButton
          icon="heroicons:arrow-left"
          label="Back"
          variant="secondary"
          onClick={() => prefetchNavigate("/production-output", { source: "action-button" })}
        />
      </div>
    </div>
  );
}