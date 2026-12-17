import React, { useEffect, useMemo, useState,useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmSearchableSelect, StockReturnDestinationPicker, UomSelect } from "@/components/scm";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { normalizeUomFromApi, resolveDefaultUomId } from "@/utils/uomUtils";
import { RETURN_DESTINATION_MAIN, RETURN_DESTINATION_SOURCE } from "@/utils/stockReturnDestinationUtils";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import ProductService from "@/services/ProductService";
import SectorService from "@/services/SectorService";
import RepairOrderService from "@/services/RepairOrderService";
import QuarantineService from "@/services/QuarantineService";
import VendorService from "@/services/VendorService";
import { createDraftItem } from "@/helpers/draftItemKeys";
import { formatProductOptionLabel, getProductBaseName, resolveProductUnitCostFromCatalog } from "@/utils/scmProduct";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";
import useSidebar from "@/hooks/useSidebar";
import { quarantineEntryTouchesAccess, sectorLabel } from "@/utils/scmSectorAccess";
import RepairMaterialsEditor, { materialToRow } from "./RepairMaterialsEditor";

import { todayDate } from "@/utils/dateOnly";

const productService = new ProductService();
const sectorService = new SectorService();
const repairOrderService = new RepairOrderService();
const quarantineService = new QuarantineService();
const vendorService = new VendorService();

const FORM_CONTROL_CLASS = "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const TEXTAREA_CLASS = "min-h-[96px] w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const READ_ONLY_CLASS = "flex h-[30px] items-center rounded border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

const emptyItem = {
  id: null,
  productId: "",
  quantity: 1,
  uomId: "",
  uomName: "",
  conversionFactor: 1,
  unitCost: 0,
  estimatedRepairCost: 0,
  quarantineItemId: null,
  batchNo: "",
  serialNo: "",
  remarks: "",
};

const createRepairOrderItem = (overrides = {}) => createDraftItem(emptyItem, overrides, {
  prefix: "repair-order-item",
  stableFields: ["id", "quarantineItemId"],
});

const REPAIR_TYPE_OPTIONS = [
  { value: "internal", label: "Internal Workshop" },
  { value: "external", label: "External Vendor" },
];

function today() {
  return todayDate();
}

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

function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString()}`;
}

// Rich label for the product dropdown option/selected value:
// **Name(Id)** in bold/colored, followed by -category-subcategory in a
// smaller, non-bold, muted style. Mirrors the treatment used across the
// other SCM forms (ProductRequestForm, PurchaseOrderForm, QuarantineForm, etc.).
function renderProductOptionLabel(option = {}) {
  const product = option?.raw;

  // Synthetic/fallback entries without a raw product record just show
  // their plain label.
  if (!product) {
    return option?.label || "";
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

function unwrapVendorItems(payload) {
  if (Array.isArray(payload?.items)) {
    return payload.items;
  }

  if (Array.isArray(payload?.data?.items)) {
    return payload.data.items;
  }

  if (Array.isArray(payload?.data?.data)) {
    return payload.data.data;
  }

  if (Array.isArray(payload?.data)) {
    return payload.data;
  }

  if (Array.isArray(payload)) {
    return payload;
  }

  return [];
}

function buildVendorOption(vendor = {}) {
  const label = [
    vendor.companyName,
    vendor.nameEn,
    vendor.name,
    vendor.vendorName,
    vendor.vendor_code,
  ].filter(Boolean).join(" • ");

  return {
    value: String(vendor.id),
    label: label || `Vendor ${vendor.id}`,
  };
}

// Drops quarantine entries that are fully consumed by repair orders (or already at 3).
// `repairableIds` is null when the check failed, in which case nothing is hidden.
function keepRepairableEntries(entries, repairableIds) {
  if (!repairableIds) return entries;
  const allowed = new Set(repairableIds);
  return entries.filter((entry) => allowed.has(String(entry.id)));
}

function indexLimits(rows = []) {
  return Object.fromEntries(rows.map((row) => [String(row.quarantineItemId), Number(row.remainingBase || 0)]));
}

// Only the quantity that is not already on another (non-cancelled) repair order is pre-filled.
function buildItemsFromQuarantine(entry, repairable = []) {
  const remainingById = new Map(repairable.map((row) => [String(row.quarantineItemId), row]));
  const repairItems = (entry?.repairItems || []).filter(
    (item) => (remainingById.get(String(item.id))?.remainingQty ?? 0) > 0,
  );

  return repairItems.length
    ? repairItems.map((item) => createRepairOrderItem({
      productId: String(item.productId),
      quantity: remainingById.get(String(item.id)).remainingQty,
      ...normalizeUomFromApi(item),
      unitCost: item.unitCost || 0,
      estimatedRepairCost: 0,
      quarantineItemId: item.id,
      batchNo: item.batchNo || "",
      serialNo: item.serialNo || "",
      remarks: item.decisionRemarks || "",
    }))
    : [createRepairOrderItem()];
}

function formatRepairTypeLabel(value) {
  return value === "external" ? "External Vendor" : "Internal Workshop";
}

function buildLaneGuidance(repairType) {
  if (repairType === "external") {
    return "External repair orders should name the workshop before the draft is saved so downstream costing and recovery trace stay attached to the right vendor.";
  }

  return "Internal repair orders route the work through the in-house workshop and keep the quarantine source, estimated days, and return sector visible to the execution team.";
}

export default function RepairOrderForm() {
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
  const [vendors, setVendors] = useState([]);
  const [existingItems, setExistingItems] = useState([]);
  const [quarantineEntries, setQuarantineEntries] = useState([]);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender([permissions.repairOrder.create], user?.permissions || []);
  const canReadPrice = authorizationService.canRender([permissions.repairOrder.price], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.repairOrder.update], user?.permissions || []);
  const canSubmit = isEditMode ? canUpdate : canCreate;
  const getInitialFormState = () => ({
    quarantineEntryId: "",
    companyId: "",
    repairDate: today(),
    repairType: "internal",
    repairVendorId: "",
    returnSectorId: "",
    returnDestination: RETURN_DESTINATION_SOURCE,
    mainSectorId: null,
    estimatedDays: 7,
    description: "",
    remarks: "",
  });
  const [form, setForm] = useState(() => getInitialFormState());
  const [items, setItems] = useState([createRepairOrderItem()]);
  const [sourceConfirmOpen, setSourceConfirmOpen] = useState(false);
  const [pendingReturnDestination, setPendingReturnDestination] = useState(null);

  const [openRepairByEntry, setOpenRepairByEntry] = useState({});
  const [materialRows, setMaterialRows] = useState([]);
  const [existingMaterials, setExistingMaterials] = useState([]);
  const [lineLimits, setLineLimits] = useState({});

const buildOpenRepairMap = (result, currentOrderId) => {
  const map = {};
  (result?.items || []).forEach((order) => {
    if (!order.quarantineEntryId) return;
    if (currentOrderId && String(order.id) === String(currentOrderId)) return;
    const key = String(order.quarantineEntryId);
    map[key] = (map[key] || 0) + 1;
  });
  return map;
};

    const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  
  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

const loadRepairContext = async ({ selectedQuarantineId = form.quarantineEntryId } = {}) => {
  setError("");

  try {
    const [sectorList, quarantineResult, openRepairResult, vendorResult, repairableIds] = await Promise.all([
      sectorService.getSectorFilterList(),
      quarantineService.getAll({
        repairable: 1,
        limit: 2000,
        withItems: 1,
        excludingRepairOrderId: isEditMode ? id : undefined,
      }),
      repairOrderService.getAll({ statuses: "draft,pending_approval", limit: 500 }),
      vendorService.getSelector({ approval_status: "approved", status: "active", limit: 500 }),
      repairOrderService.getRepairableQuarantineIds({ excludeOrderId: isEditMode ? id : undefined }).catch(() => null),
    ]);

    setSectors(sectorService.normalizeList(sectorList));
    setVendors(unwrapVendorItems(vendorResult));
    setOpenRepairByEntry(buildOpenRepairMap(openRepairResult, isEditMode ? id : null));

    let nextQuarantineEntries = keepRepairableEntries(
      (quarantineResult?.items || []).filter(
        (entry) => entry.status !== "cancelled" && entry.repairItems?.length > 0 && quarantineEntryTouchesAccess(entry, user),
      ),
      repairableIds,
    );

    if (selectedQuarantineId && !nextQuarantineEntries.some((entry) => String(entry.id) === String(selectedQuarantineId))) {
      const currentSource = await quarantineService.getOne(selectedQuarantineId).catch(() => null);

      if (currentSource && quarantineEntryTouchesAccess(currentSource, user)) {
        nextQuarantineEntries = [currentSource, ...nextQuarantineEntries];
      }
    }

    setQuarantineEntries(nextQuarantineEntries);
  } catch (loadError) {
    const message = repairOrderService.getErrorMessage(loadError, "Failed to refresh repair-order context.");
    setError(message);
    toast.error(message);
  }
};
  const loadRepairProducts = async () => {
    setError("");

    try {
      const productList = await productService.getSelector({ status: "approved", limit: 10000 });
      setProducts(productService.normalizeList(productList));
    } catch (loadError) {
      const message = repairOrderService.getErrorMessage(loadError, "Failed to refresh repair-order products.");
      setError(message);
      toast.error(message);
    }
  };

  const syncRepairContextSection = async () => {
    setContextSyncing(true);
    try {
      await loadRepairContext();
    } finally {
      setContextSyncing(false);
    }
  };

  const syncRepairItemsSection = async () => {
    setItemsSyncing(true);
    try {
      await loadRepairProducts();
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
        const [
          sectorList,
          productList,
          vendorResult,
          quarantineResult,
          existingRecord,
          openRepairResult,
          repairableIds,
        ] = await Promise.all([
          sectorService.getSectorFilterList(),
          productService.getSelector({ status: "approved", limit: 10000 }),
          vendorService.getSelector({
            approval_status: "approved",
            status: "active",
            limit: 500,
          }),
          quarantineService.getAll({
            repairable: 1,
            limit: 500,
            withItems: 1,
            excludingRepairOrderId: isEditMode ? id : undefined,
          }),
          isEditMode ? repairOrderService.getOne(id) : Promise.resolve(null),
          repairOrderService.getAll({
            statuses: "draft,pending_approval",
            limit: 500,
          }),
          repairOrderService
            .getRepairableQuarantineIds({
              excludeOrderId: isEditMode ? id : undefined,
            })
            .catch(() => null),
        ]);
        
        if (!active) {
          return;
        }
        const raw = quarantineResult?.items || [];
        const hit = raw.find((e) => String(e.id) === "159");
        console.log("in list?", !!hit, "total returned:", raw.length);
        if (hit) {
          console.log("status ok:", hit.status !== "cancelled");
          console.log("repairItems:", hit.repairItems?.length);
          console.log("access:", quarantineEntryTouchesAccess(hit, user));
        }

        setSectors(sectorService.normalizeList(sectorList));
        setProducts(productService.normalizeList(productList));
        setVendors(unwrapVendorItems(vendorResult));

        let nextQuarantineEntries = keepRepairableEntries(
          (quarantineResult?.items || []).filter(
            (entry) => entry.status !== "cancelled" && entry.repairItems?.length > 0 && quarantineEntryTouchesAccess(entry, user),
          ),
          repairableIds,
        );

        if (existingRecord) {
          if (existingRecord.quarantineEntryId && !nextQuarantineEntries.some((entry) => String(entry.id) === String(existingRecord.quarantineEntryId))) {
            const currentSource = await quarantineService.getOne(existingRecord.quarantineEntryId).catch(() => null);

            if (currentSource && quarantineEntryTouchesAccess(currentSource, user)) {
              nextQuarantineEntries = [currentSource, ...nextQuarantineEntries];
            }
          }

          setForm({
            quarantineEntryId: existingRecord.quarantineEntryId ? String(existingRecord.quarantineEntryId) : "",
            companyId: existingRecord.companyId ? String(existingRecord.companyId) : "",
            repairDate: existingRecord.repairDate || today(),
            repairType: existingRecord.repairType || "internal",
            repairVendorId: existingRecord.repairVendorId ? String(existingRecord.repairVendorId) : "",
            returnSectorId: existingRecord.returnSectorId ? String(existingRecord.returnSectorId) : "",
            returnDestination: RETURN_DESTINATION_SOURCE,
            mainSectorId: null,
            estimatedDays: existingRecord.estimatedDays || 7,
            description: existingRecord.description || "",
            remarks: existingRecord.remarks || "",
          });
          setItems(existingRecord.items?.length ? existingRecord.items.map((item) => createRepairOrderItem({
            id: item.id,
            productId: item.productId ? String(item.productId) : "",
            quantity: item.quantity || 1,
            ...normalizeUomFromApi(item),
            unitCost: item.unitCost || 0,
            estimatedRepairCost: item.estimatedRepairCost || 0,
            quarantineItemId: item.quarantineItemId || null,
            batchNo: item.batchNo || "",
            serialNo: item.serialNo || "",
            remarks: item.remarks || "",
          })) : [createRepairOrderItem()]);
          setExistingItems(existingRecord.items || []);
          setExistingMaterials(existingRecord.materials || []);
          setMaterialRows((existingRecord.materials || []).map((material) => materialToRow(material)));

          if (existingRecord.quarantineEntryId) {
            repairOrderService
              .getRepairableItems(existingRecord.quarantineEntryId, { excludeOrderId: id })
              .then((result) => { if (active) setLineLimits(indexLimits(result.items)); })
              .catch(() => {});
          }
        }

        setQuarantineEntries(nextQuarantineEntries);
      } catch (loadError) {
        if (active) {
          setError(repairOrderService.getErrorMessage(loadError, "Failed to load the repair order form."));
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

  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const updateItem = (index, key, value) => setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));

  // Max quantity (in the line's UOM) still free on the linked quarantine line.
  const getItemMaxQty = (item) => {
    if (!item.quarantineItemId) return undefined;
    const remainingBase = lineLimits[String(item.quarantineItemId)];
    if (remainingBase === undefined) return undefined;
    return Number((remainingBase / (Number(item.conversionFactor) || 1)).toFixed(4));
  };

  const handleProductChange = async (index, productId) => {
    if (!productId) {
      setItems((current) =>
        current.map((item, itemIndex) =>
          itemIndex === index
            ? {
                ...item,
                productId: "",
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

    const product = products.find((entry) => String(entry.id) === String(productId));
    const normalizedUom = normalizeUomFromApi(product || {});
    const unitCost = await resolveProductUnitCostFromCatalog(
      product,
      productId,
      productService,
    );

    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? {
      ...item,
      productId,
      uomId: resolveDefaultUomId(product),
      uomName: normalizedUom.uomName,
      conversionFactor: 1,
      unitCost,
    } : item));
  };

  const updateLineUom = async (index, value, uomOption) => {
    const currentItem = items[index];
    if (!currentItem) return;

    const productId = currentItem.productId;
    let nextConversionFactor = 1;

    if (uomOption?.conversionFactor) {
      nextConversionFactor = Number(uomOption.conversionFactor) || 1;
    } else if (productId && value) {
      try {
        const options = await productService.getUnitOptions(productId, { usage: "repair" });
        const match = options.find((row) => String(row.id) === String(value));
        nextConversionFactor = Number(match?.conversionFactor ?? 1) || 1;
      } catch (error) {
        console.error("Failed to load UOM conversion factor:", error);
      }
    }

    // Re-derive unit cost from the base-cost ratio, same as quarantine intake,
    // so switching UOM keeps the underlying cost basis consistent.
    const previousFactor = Number(currentItem.conversionFactor) || 1;
    const currentUnitCost = Number(currentItem.unitCost) || 0;
    const baseCost = currentUnitCost / previousFactor;
    const standardUnitCost = Number((baseCost * nextConversionFactor).toFixed(4));

    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? {
      ...item,
      uomId: value,
      conversionFactor: nextConversionFactor,
      unitCost: standardUnitCost,
    } : item));
  };

  const handleQuarantineChange = async (entryId) => {
    const entry = quarantineEntries.find((candidate) => String(candidate.id) === String(entryId));

    if (!entry) {
      setForm((current) => ({
        ...current,
        quarantineEntryId: entryId || "",
        returnDestination: RETURN_DESTINATION_SOURCE,
        mainSectorId: null,
      }));
      setLineLimits({});
      return;
    }

    let repairable;
    try {
      repairable = await repairOrderService.getRepairableItems(entryId);
    } catch (loadError) {
      toast.error(repairOrderService.getErrorMessage(loadError, "Failed to check repairable quantities."));
      return;
    }

    if (!repairable.canCreate) {
      toast.warn(
        repairable.activeRepairCount >= repairable.maxRepairs
          ? `This quarantine entry already has ${repairable.maxRepairs} repair orders.`
          : "Every repairable line on this quarantine entry is already on a repair order.",
      );
      return;
    }

    const replacementSent = Boolean(entry.replacementTransferSent);
    const nextDestination = replacementSent ? RETURN_DESTINATION_MAIN : RETURN_DESTINATION_SOURCE;

    setSourceConfirmOpen(false);
    setPendingReturnDestination(null);
    setLineLimits(indexLimits(repairable.items));

    setForm((current) => ({
      ...current,
      quarantineEntryId: entryId,
      companyId: String(entry.companyId || current.companyId || ""),
      returnSectorId: String(entry.sectorId || ""),
      returnDestination: nextDestination,
      mainSectorId: null,
    }));
    setItems(buildItemsFromQuarantine(entry, repairable.items));
  };

  const applyReturnDestination = (nextValue = {}) => {
    setForm((current) => {
      const selectedEntry = quarantineEntries.find(
        (candidate) => String(candidate.id) === String(current.quarantineEntryId),
      );

      return {
        ...current,
        returnDestination: nextValue.returnDestination,
        mainSectorId: nextValue.mainSectorId,
        returnSectorId:
          nextValue.returnDestination === RETURN_DESTINATION_MAIN &&
          nextValue.mainSectorId
            ? String(nextValue.mainSectorId)
            : String(
                selectedEntry?.sectorId ||
                  current.returnSectorId ||
                  "",
              ),
      };
    });
  };

  const handleReturnDestinationChange = (nextValue = {}) => {
    const selectedEntry = quarantineEntries.find(
      (candidate) => String(candidate.id) === String(form.quarantineEntryId),
    );
    const switchingToSource =
      nextValue.returnDestination === RETURN_DESTINATION_SOURCE &&
      form.returnDestination === RETURN_DESTINATION_MAIN;

    if (selectedEntry?.replacementTransferSent && switchingToSource) {
      setPendingReturnDestination(nextValue);
      setSourceConfirmOpen(true);
      return;
    }

    applyReturnDestination(nextValue);
  };

  const confirmSourceDestination = () => {
    if (pendingReturnDestination) {
      applyReturnDestination(pendingReturnDestination);
    }
    setPendingReturnDestination(null);
    setSourceConfirmOpen(false);
  };

  const cancelSourceDestination = () => {
    setPendingReturnDestination(null);
    setSourceConfirmOpen(false);
  };

  async function handleSubmit() {
    if (!canSubmit) {
      toast.error(`You do not have permission to ${isEditMode ? "update" : "create"} repair orders.`);
      return;
    }

    const validItems = items
      .map((item) => ({
        ...item,
        productId: Number(item.productId),
        quantity: Number(item.quantity),
        unitCost: Number(item.unitCost || 0),
        estimatedRepairCost: Number(item.estimatedRepairCost || 0),
      }))
      .filter((item) => item.productId && item.quantity > 0);

    if (!form.quarantineEntryId || !form.companyId || !form.repairDate || !form.repairType) {
      toast.error("Source quarantine entry, date, and repair lane are required.");
      return;
    }

    if (form.repairType === "external" && !form.repairVendorId) {
      toast.error("Select the repair vendor or workshop for an external repair order.");
      return;
    }

    if (validItems.length === 0) {
      toast.error("Add at least one item with a product and quantity.");
      return;
    }

    const selectedEntry = quarantineEntries.find(
      (entry) => String(entry.id) === String(form.quarantineEntryId),
    );

    const overLimit = validItems.find((item) => {
      const max = getItemMaxQty(item);
      return max !== undefined && item.quantity > max + 0.0001;
    });

    if (overLimit) {
      toast.error(`Quantity exceeds what is left to repair on the quarantine line (max ${getItemMaxQty(overLimit)}).`);
      return;
    }

    if (materialRows.some((row) => row.productId && !(Number(row.quantity) > 0))) {
      toast.error("Each repair material needs a quantity greater than zero.");
      return;
    }

    const validMaterials = materialRows.filter((row) => row.productId && Number(row.quantity) > 0);

    if (form.returnDestination === RETURN_DESTINATION_MAIN && !form.mainSectorId) {
      toast.error("Select which main inventory sector should receive repaired stock.");
      return;
    }

    const resolvedReturnSectorId =
      form.returnDestination === RETURN_DESTINATION_MAIN
        ? Number(form.mainSectorId)
        : Number(selectedEntry?.sectorId || form.returnSectorId || 0);

    if (!resolvedReturnSectorId) {
      toast.error("A return sector could not be resolved from the selected quarantine entry.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        quarantineEntryId: form.quarantineEntryId ? Number(form.quarantineEntryId) : null,
        companyId: Number(form.companyId),
        repairDate: form.repairDate,
        repairType: form.repairType,
        repairVendorId: form.repairVendorId ? Number(form.repairVendorId) : null,
        returnSectorId: resolvedReturnSectorId,
        estimatedDays: Number(form.estimatedDays || 0),
        description: form.description || null,
        remarks: form.remarks || null,
        items: validItems.map((item) => ({
          id: item.id || null,
          productId: item.productId,
          quarantineItemId: item.quarantineItemId ? Number(item.quarantineItemId) : null,
          quantity: item.quantity,
          uomId: item.uomId ? Number(item.uomId) : null,
          // Required so returnToStock() can convert this line's quantity/cost
          // back to base units instead of silently falling back to 1.
          conversionFactor: Number(item.conversionFactor) || 1,
          unitCost: item.unitCost,
          estimatedRepairCost: item.estimatedRepairCost,
          batchNo: item.batchNo || null,
          serialNo: item.serialNo || null,
          remarks: item.remarks || null,
        })),
        materials: validMaterials.map((row) => repairOrderService.buildMaterialPayload(row)),
      };

      if (isEditMode) {
        await repairOrderService.update(id, payload);
        await repairOrderService.syncItems(id, payload.items, existingItems);
        await repairOrderService.syncMaterials(id, validMaterials, existingMaterials);
        toast.success("Repair order updated.");
        prefetchNavigate(`/repair-orders`, { source: "workflow-action" });
      } else {
        const record = await repairOrderService.create(payload);
        toast.success("Repair order created.");
        prefetchNavigate(`/repair-orders`, { source: "workflow-action" });
      }
    } catch (saveError) {
      const message = repairOrderService.getErrorMessage(saveError, `Unable to ${isEditMode ? "update" : "create"} the repair order.`);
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
    setItems([createRepairOrderItem()]);
    setExistingItems([]);
    setMaterialRows([]);
    setExistingMaterials([]);
    setLineLimits({});
    setSourceConfirmOpen(false);
    setPendingReturnDestination(null);
    setError("");
  }

  const selectedQuarantineEntry = useMemo(
    () => quarantineEntries.find((entry) => String(entry.id) === String(form.quarantineEntryId)) || null,
    [form.quarantineEntryId, quarantineEntries],
  );

  // const quarantineOptions = useMemo(() => {
  //   return quarantineEntries.map((entry) => ({
  //     value: String(entry.id),
  //     label: `${entry.code} • ${entry.sectorName} • ${entry.repairItems?.length || 0} repair line${(entry.repairItems?.length || 0) === 1 ? "" : "s"}`,
  //   }));
  // }, [quarantineEntries]);

  const quarantineOptions = useMemo(() => {
  return quarantineEntries.map((entry) => {
    const openCount = openRepairByEntry[String(entry.id)] || 0;
    const lines = entry.repairItems?.length || 0;
    return {
      value: String(entry.id),
      label: `${entry.code} • ${entry.sectorName} • ${lines} repair line${lines === 1 ? "" : "s"}${openCount ? ` • ${openCount} open repair order${openCount === 1 ? "" : "s"}` : ""}`,
    };
  });
}, [quarantineEntries, openRepairByEntry]);

  const sectorOptions = useMemo(() => {
    return sectors.map((sector) => ({
      value: String(sector.id),
      label: sectorLabel(sector, String(sector.id)),
    }));
  }, [sectors]);

  const productOptions = useMemo(() => {
    return products.map((product) => ({
      value: String(product.id),
      label: formatProductOptionLabel(product),
      raw: product,
    }));
  }, [products]);

  const vendorOptions = useMemo(() => {
    return vendors
      .filter((vendor) => vendor?.id)
      .map((vendor) => buildVendorOption(vendor));
  }, [vendors]);

  const selectedVendorLabel = useMemo(() => {
    return vendorOptions.find((option) => option.value === String(form.repairVendorId))?.label || "Vendor pending";
  }, [form.repairVendorId, vendorOptions]);

  const selectedReturnSector = useMemo(() => {
    return sectorOptions.find((option) => option.value === String(form.returnSectorId))?.label || "Return sector pending";
  }, [form.returnSectorId, sectorOptions]);

  const totalLineCount = items.length;
  const totalQty = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
const totalEstimatedRepairCost = items.reduce(
  (sum, item) => sum + Number(item.estimatedRepairCost || 0),
  0
);  const totalUnitValue = items.reduce((sum, item) => sum + (Number(item.quantity || 0) * Number(item.unitCost || 0)), 0);

  if (loading) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        Loading repair order form...
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-4 pb-6">
      {!canSubmit && (
        <div className="mb-4">
          <ScmAccessScopeNotice
            title={`Repair order ${isEditMode ? "update" : "create"} not allowed`}
            message={`This account does not have repair order ${isEditMode ? "update" : "create"} permission.`}
          />
        </div>
      )}

      <ScmPageHeader
        title={isEditMode ? "Update Repair Order" : "New Repair Order"}
        subtitle="Capture the repair lane, workshop ownership, estimated effort, and quarantine source before recovery work begins"
        backLink="/repair-orders"
      />

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Source quarantine"
          value={selectedQuarantineEntry?.code || "Select source"}
          note={selectedQuarantineEntry ? `${selectedQuarantineEntry.sectorName} • ${selectedQuarantineEntry.repairItems?.length || 0} repair line${(selectedQuarantineEntry.repairItems?.length || 0) === 1 ? "" : "s"}` : "Select a quarantine entry with items already marked for repair."}
          tone="slate"
        />
        <SummaryCard
          label="Repair lane"
          value={formatRepairTypeLabel(form.repairType)}
          note={form.repairType === "external" ? selectedVendorLabel : "Internal workshop execution"}
          tone="cyan"
        />
        <SummaryCard
          label="Queued scope"
          value={`${totalLineCount} line${totalLineCount === 1 ? "" : "s"}`}
          note={`${Number(totalQty || 0).toLocaleString()} total units are currently staged in the draft.`}
          tone="amber"
        />
        <SummaryCard
          label="Repair estimate"
          value={formatCurrency(totalEstimatedRepairCost)}
          note={`Underlying unit value in scope: ${formatCurrency(totalUnitValue)}.`}
          tone="emerald"
        />
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.9fr)_290px]">
        <div className="space-y-4">
          <ScmDetailSection
            title="Repair context"
            subtitle="Choose the repairable quarantine source, define who will execute the work, and set the expected return path before saving the draft."
            className="mb-0"
            onSync={syncRepairContextSection}
            syncing={loading || contextSyncing}
            syncDisabled={loading || contextSyncing || saving || !canSubmit}
            syncLabel="Sync repair context"
          >
            <div className="grid gap-4 xl:grid-cols-3">
              <FieldGroup label="Source quarantine entry" required>
                <ScmSearchableSelect
                  value={form.quarantineEntryId}
                  onChange={(value) => handleQuarantineChange(value)}
                  options={quarantineOptions}
                  placeholder="Select quarantine entry"
                  isDisabled={!canSubmit || saving}
                />
              </FieldGroup>

              <FieldGroup label="Repair date" required>
                <DatePicker
                  id="repair_date"
                  value={form.repairDate || ""}
                  placeholder="DD/MM/YYYY"
                  onChange={(dateStr) => updateForm("repairDate", dateStr)}
                  className={FORM_CONTROL_CLASS}
                />
              </FieldGroup>

              <FieldGroup label="Repair lane" required>
                <ScmSearchableSelect
                  value={form.repairType}
                  onChange={(value) => updateForm("repairType", value || "internal")}
                  options={REPAIR_TYPE_OPTIONS}
                  placeholder="Select repair lane"
                  isDisabled={!canSubmit || saving}
                  isClearable={false}
                />
              </FieldGroup>

              {form.repairType === "external" && (
                <FieldGroup label="Vendor / workshop" required>
                  <ScmSearchableSelect
                    value={form.repairVendorId}
                    onChange={(value) => updateForm("repairVendorId", value)}
                    options={vendorOptions}
                    placeholder="Select vendor or workshop"
                    isDisabled={!canSubmit || saving}
                  />
                </FieldGroup>
              )}

              <div className="xl:col-span-2">
                <FieldGroup label="Planned return destination">
                  <StockReturnDestinationPicker
                    sourceSectorId={
                      selectedQuarantineEntry?.sectorId
                        ? Number(selectedQuarantineEntry.sectorId)
                        : null
                    }
                    sourceSectorName={
                      selectedQuarantineEntry?.sectorName || "Source Store"
                    }
                    value={{
                      returnDestination: form.returnDestination,
                      mainSectorId: form.mainSectorId,
                    }}
                    onChange={handleReturnDestinationChange}
                    disabled={!canSubmit || saving || !selectedQuarantineEntry}
                  />
                  {selectedQuarantineEntry?.replacementTransferSent ? (
                    <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                      A replacement stock transfer was already sent for this quarantine entry, so repaired stock defaults to the main store. Confirm if you still need to return to the source store.
                    </p>
                  ) : null}
                </FieldGroup>
              </div>

              <FieldGroup label="Estimated days">
                <input
                  type="number"
                  min="1"
                  value={form.estimatedDays}
                  onChange={(event) => updateForm("estimatedDays", event.target.value)}
                  className={FORM_CONTROL_CLASS}
                />
              </FieldGroup>

              <div className="xl:col-span-3">
                <FieldGroup label="Description">
                  <textarea
                    rows={4}
                    value={form.description}
                    onChange={(event) => updateForm("description", event.target.value)}
                    className={TEXTAREA_CLASS}
                    placeholder="Summarize the repair objective, the failure pattern, and anything the workshop should inspect first."
                  />
                </FieldGroup>
              </div>
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Repair items"
            subtitle="Carry forward the repairable quarantine lines, adjust the estimated repair cost, and keep the unit-cost baseline visible for recovery decisions."
            className="mb-0"
            onSync={syncRepairItemsSection}
            syncing={loading || itemsSyncing}
            syncDisabled={loading || itemsSyncing || saving || !canSubmit}
            syncLabel="Sync repair items"
          >
            <div className="mb-4 rounded-2xl border border-cyan-200 bg-cyan-50/80 px-4 py-3 text-sm text-cyan-900 dark:border-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-100">
              The draft defaults from the selected quarantine entry, but you can refine estimated repair cost, line notes, or product mapping before the repair order is submitted for approval.
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
              <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
                <thead className="bg-slate-100 dark:bg-slate-700/50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">#</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Product</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Qty</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">UOM</th>
                    {canReadPrice && (
                  <>
            
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Unit cost</th>
                    </>
                    )}
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Est. repair cost</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Notes</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
                  {items.map((item, index) => (
                    <tr key={item.clientKey}>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{index + 1}</td>
                      <td className="min-w-[400px] px-4 py-3">
                        <ScmSearchableSelect
                          value={item.productId}
                          onChange={(value) => handleProductChange(index, value)}
                          options={productOptions}
                          formatOptionLabel={renderProductOptionLabel}
                          placeholder="Select product"
                          isClearable={true}
                          isDisabled={!canSubmit || saving}
                        />
                      </td>
                      <td className="px-4 py-3 min-w-[110px]" >
                        <input
                          type="number"
                          min="0.0001"
                          step="0.0001"
                          max={getItemMaxQty(item)}
                          value={item.quantity}
                          onChange={(event) => updateItem(index, "quantity", event.target.value)}
                          className={`${FORM_CONTROL_CLASS} text-right`}
                        />
                      </td>
                      <td className="min-w-[110px] px-4 py-3">
                        {item.productId ? (
                          <UomSelect
                            value={item.uomId}
                            onChange={(value, option) => updateLineUom(index, value, option)}
                            productId={item.productId}
                            usage="repair"
                          />
                        ) : (
                          <div className={READ_ONLY_CLASS}>-</div>
                        )}
                      </td>
                      <td className="px-4 py-3 min-w-[110px]">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unitCost}
                          onChange={(event) => updateItem(index, "unitCost", event.target.value)}
                          className={`${FORM_CONTROL_CLASS} text-right`}
                        />
                      </td>
                      <td className="px-4 py-3 min-w-[110px]">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.estimatedRepairCost}
                          onChange={(event) => updateItem(index, "estimatedRepairCost", event.target.value)}
                          className={`${FORM_CONTROL_CLASS} text-right`}
                        />
                      </td>
                      <td className="min-w-[150px] px-4 py-3">
                        <input
                          value={item.remarks}
                          onChange={(event) => updateItem(index, "remarks", event.target.value)}
                          className={FORM_CONTROL_CLASS}
                          placeholder="Optional workshop note"
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {items.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => setItems((current) => current.filter((entry) => entry.clientKey !== item.clientKey))}
                            className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:bg-rose-900/20 dark:text-rose-300 dark:hover:bg-rose-900/40"
                          >
                            Remove
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Keep one line</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setItems((current) => [...current, createRepairOrderItem()])}
                className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
              >
                + Add repair item
              </button>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Draft estimate: {Number(totalQty || 0).toLocaleString()} units • {formatCurrency(totalEstimatedRepairCost)}
              </p>
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Repair materials"
            subtitle="Parts and consumables the workshop needs for this repair. They are reserved now and issued from the quarantine sector's stock when the repair is completed."
            className="mb-0"
          >
            <RepairMaterialsEditor
              rows={materialRows}
              onChange={setMaterialRows}
              products={products}
              canEdit={canSubmit && !saving}
              canReadPrice={canReadPrice}
              stockQuarantineEntryId={form.quarantineEntryId || null}
            />
          </ScmDetailSection>

          <ScmDetailSection title="Remarks & handoff note" subtitle="Keep the approval and workshop handoff concise so the order can move cleanly from draft into execution.">
            <textarea
              rows={4}
              value={form.remarks}
              onChange={(event) => updateForm("remarks", event.target.value)}
              className={TEXTAREA_CLASS}
              placeholder="Add approval guidance, workshop instructions, or return-to-stock notes that should stay with the repair order."
            />
          </ScmDetailSection>

          <div className="flex flex-wrap gap-3">
            <ScmActionButton
              icon="heroicons:check"
              label={saving ? "Saving..." : isEditMode ? "Update Order" : "Save Order"}
              variant="primary"
              onClick={handleSubmit}
              disabled={!canSubmit || saving}
            />
            <ScmActionButton
              icon="heroicons:x-mark"
              label="Cancel"
              variant="secondary"
              onClick={() => prefetchNavigate("/repair-orders", { source: "action-button" })}
            />
            <ScmActionButton
              icon="heroicons:arrow-path"
              label="Reset"
              variant="secondary"
              onClick={handleReset}
              disabled={saving}
            />
          </div>
        </div>

        <section className="min-w-0 rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90 xl:sticky xl:top-4 xl:self-start">
          <div>
            <div className="mb-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Repair intake posture
            </div>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">Repair command rail</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Keep the selected quarantine source, workshop lane, and return path visible while the draft repair order is being assembled.
            </p>
          </div>

          <div className="mt-4 space-y-3">
            <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Repair lane guidance</p>
              <p className="mt-2 text-sm leading-6 text-cyan-900/80 dark:text-cyan-100/80">{buildLaneGuidance(form.repairType)}</p>
            </div>

            <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Live repair brief</p>
              <div className="mt-3 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Workshop</p>
                  <p className="mt-1 font-semibold text-slate-900 dark:text-white">{form.repairType === "external" ? selectedVendorLabel : "Internal workshop"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Return sector</p>
                  <p className="mt-1 font-semibold text-slate-900 dark:text-white">{selectedReturnSector}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Expected duration</p>
                  <p className="mt-1 font-semibold text-slate-900 dark:text-white">{Number(form.estimatedDays || 0)} day{Number(form.estimatedDays || 0) === 1 ? "" : "s"}</p>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Save guidance</p>
              <p className="mt-2 text-sm leading-6 text-amber-900/80 dark:text-amber-100/80">
                Save the draft once the quarantine source, workshop lane, return sector, and line estimates are complete. Approval, repair execution, and item-level outcome capture continue from the details route after the order is created.
              </p>
            </div>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={sourceConfirmOpen}
        title="Return to source store?"
        description="A replacement stock transfer was already sent for this quarantine entry. Returning repaired stock to the source store may duplicate inventory at that location. Confirm only if that is intentional."
        confirmText="Use source store"
        cancelText="Keep main store"
        tone="warning"
        onConfirm={confirmSourceDestination}
        onClose={cancelSourceDestination}
      />
    </div>
  );
}