import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmSearchableSelect, UomSelect } from "@/components/scm";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import ProductService from "@/services/ProductService";
import SectorService from "@/services/SectorService";
import CompanyService from "@/services/CompanyService";
import WastageService from "@/services/WastageService";
import QuarantineService from "@/services/QuarantineService";
import { createDraftItem } from "@/helpers/draftItemKeys";
import { formatProductOptionLabel, getProductBaseName, resolveProductUnitCostFromCatalog } from "@/utils/scmProduct";
import { normalizeUomFromApi, resolveDefaultUomId, resolveUomConversionFactor } from "@/utils/uomUtils";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";
import useSidebar from "@/hooks/useSidebar";
import { quarantineEntryTouchesAccess, sectorLabel } from "@/utils/scmSectorAccess";
import { todayDate } from "@/utils/dateOnly";

const productService = new ProductService();
const sectorService = new SectorService();
const companyService = new CompanyService();
const wastageService = new WastageService();
const quarantineService = new QuarantineService();

const FORM_CONTROL_CLASS = "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const TEXTAREA_CLASS = "min-h-[96px] w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const READ_ONLY_CLASS = "flex h-[30px] items-center rounded border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

const WASTAGE_TYPE_OPTIONS = [
  { value: "damaged", label: "Damaged" },
  { value: "expired", label: "Expired" },
  { value: "spoilage", label: "Spoilage" },
  { value: "obsolete", label: "Obsolete" },
  { value: "production_waste", label: "Production Waste" },
  { value: "handling_damage", label: "Handling Damage" },
  { value: "natural_loss", label: "Natural Loss" },
  { value: "other", label: "Other" },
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
  // Additional graded types
  { value: "Plastic Bag - A", label: "Plastic Bag - A" },
  { value: "Plastic Bag - B", label: "Plastic Bag - B" },
  { value: "Plastic Bag - C", label: "Plastic Bag - C" },
  { value: "Jute Bag - A", label: "Jute Bag - A" },
  { value: "Jute Bag - B", label: "Jute Bag - B" },
  { value: "Jute Bag - C", label: "Jute Bag - C" },
];

const companyIdOfSector = (s) => s?.companyId ?? s?.company?.id ?? "";

const emptyItem = {
  id: null,
  productId: "",
  quantity: 1,
  uomId: "",
  uomName: "",
  conversionFactor: 1,
  unitCost: 0,
  baseUnitCost: 0,
  batchNo: "",
  remarks: "",
  quarantineEntryId: null,
  quarantineCode: "",
  sectorId: "",
};

const createWastageItem = (overrides = {}) => createDraftItem(emptyItem, overrides, {
  prefix: "wastage-item",
  stableFields: ["id"],
});

function today() {
  return todayDate();
}

function FieldGroup({ label, required = false, children }) {
  return (
    <div>
      <label className="pb-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
        {label}{required ? " *" : ""}
      </label>
      {children}
    </div>
  );
}

function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getWastageItems(entry = {}) {
  return (entry.items || []).filter((item) => item.decision === "wastage");
}

function getQuarantineItemProductName(item = {}, productsById = new Map()) {
  return (
    item.productName ||
    item.product?.productName ||
    item.product?.name ||
    productsById.get(String(item.productId)) ||
    "—"
  );
}

// Unique product names inside one quarantine entry's wastage lines.
function getEntryProductNames(entry = {}, productsById = new Map()) {
  const names = getWastageItems(entry).map((item) => getQuarantineItemProductName(item, productsById));
  return Array.from(new Set(names));
}

// Display-only grouping: lines of the same product + UOM collapse into one
// row. The flat `items` array stays the source of truth (one entry per
// quarantine source line), so the save payload / backend are unchanged.
function groupItemsByProduct(items = []) {
  const groups = new Map();
  items.forEach((item, index) => {
    const key = item.productId
      ? `${item.productId}|${item.uomId || item.uomName || ""}`
      : `blank-${item.clientKey || index}`;
    if (!groups.has(key)) groups.set(key, { key, entries: [] });
    groups.get(key).entries.push({ item, index });
  });
  return Array.from(groups.values()).map((group) => {
    const totalQty = group.entries.reduce((sum, { item }) => sum + (Number(item.quantity) || 0), 0);
    const totalValue = group.entries.reduce(
      (sum, { item }) => sum + (Number(item.quantity) || 0) * (Number(item.unitCost) || 0),
      0
    );
    return {
      ...group,
      totalQty,
      totalValue,
      avgUnitCost: totalQty > 0 ? totalValue / totalQty : Number(group.entries[0].item.unitCost) || 0,
    };
  });
}

function buildItemsFromQuarantines(entries = []) {
  const lines = [];
  entries.forEach((entry) => {
    const sourceItems = getWastageItems(entry);
    sourceItems.forEach((item) => {
      const normalizedUom = normalizeUomFromApi(item);
      const baseUnitCost = Number(item.unitCost || 0);

      lines.push(
        createWastageItem({
          productId: String(item.productId || ""),
          quantity: item.decisionQty || item.quantity || 1,
          uomId: normalizedUom.uomId || resolveDefaultUomId(item),
          uomName: normalizedUom.uomName,
          conversionFactor: normalizedUom.conversionFactor || 1,
          baseUnitCost,
          unitCost: baseUnitCost,
          batchNo: item.batchNo || "",
          remarks: item.decisionRemarks || "",
          quarantineEntryId: entry.id,
          quarantineCode: entry.code || entry.entryNo || `QRN-${entry.id}`,
          sectorId: entry.sectorId ? String(entry.sectorId) : "",
        })
      );
    });
  });

  return lines.length ? lines : [createWastageItem()];
}

export default function WastageForm() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { user } = useSelector((state) => state.auth);
  const isEditMode = Boolean(id);
  const requestedQuarantineId = searchParams.get("quarantineEntryId") || "";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [contextSyncing, setContextSyncing] = useState(false);
  const [itemsSyncing, setItemsSyncing] = useState(false);
  const [error, setError] = useState("");

  const [sectors, setSectors] = useState([]);
  const [companyList, setCompanyList] = useState([]);
  const [products, setProducts] = useState([]);
  const [quarantineEntries, setQuarantineEntries] = useState([]);
  const [existingItems, setExistingItems] = useState([]);
  const [recordCanEdit, setRecordCanEdit] = useState(true);
  const [filters, setFilters] = useState({ 
    fromDate:"", toDate:"", companyId:"", sectorIds:[], productId:"", categoryId:"", productType:"" });



    
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender([permissions.wastage.create], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.wastage.update], user?.permissions || []);
  const canAccessForm = isEditMode ? canUpdate : canCreate;

  const [form, setForm] = useState({
    quarantineEntryIds: [],
    sectorId: "",
    companyId:"", 
    sectorIds:[],
    wastageDate: today(),
    wastageType: "damaged",
    reason: "",
    description: "",
    remarks: "",
  });


  // Load every company (selector is approved-only; getAll covers the rest) and merge by id.
  useEffect(() => {
    let active = true;
    const toArray = (res) => (Array.isArray(res) ? res : res?.data || []);
    Promise.allSettled([companyService.getSelector(), companyService.getAll()]).then((results) => {
      if (!active) return;
      const merged = new Map();
      results.forEach((r) => {
        if (r.status !== "fulfilled") return;
        toArray(r.value).forEach((c) => {
          if (c?.id == null) return;
          merged.set(String(c.id), { ...(merged.get(String(c.id)) || {}), ...c });
        });
      });
      setCompanyList([...merged.values()]);
    });
    return () => { active = false; };
  }, []);

  // Every known company, plus any company referenced by a sector that the lists missed.
  const companies = useMemo(() => {
    const options = new Map();
    companyList.forEach((c) => {
      options.set(String(c.id), c.label || c.nameEn || c.name || `Company ${c.id}`);
    });
    sectors.forEach((sec) => {
      const id = String(companyIdOfSector(sec));
      if (id && id !== "undefined" && id !== "null" && !options.has(id)) {
        options.set(id, sec.company?.nameEn || sec.companyName || `Company ${id}`);
      }
    });
    return [...options]
      .map(([value, label]) => ({ value, label }))
      .sort((x, y) => x.label.localeCompare(y.label));
  }, [companyList, sectors]);

const sectorOptionsFor = (companyId) =>
  sectors
    .filter((s) => !companyId || String(companyIdOfSector(s)) === String(companyId))
    .map((s) => ({ value: String(s.id), label: sectorLabel(s) }));



 
  const [items, setItems] = useState([createWastageItem()]);
  const initialFormRef = useRef(null);
  const initialItemsRef = useRef(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  useEffect(() => {
    setSidebarCollapsed(true);
    return () => setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
  }, []);

  const canSaveRecord = canAccessForm && (!isEditMode || recordCanEdit);

  useEffect(() => {
    if (!canAccessForm) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadForm() {
      setLoading(true);
      setError("");

      try {
        const [sectorList, productList, qrnResult, existingRecord] = await Promise.all([
          sectorService.getSectorFilterList(),
          productService.getSelector({ status: "approved", limit: 10000 }),
          quarantineService.getAll({
            limit: 1000,
            withItems: 1,
            excludeWasted: true,
            ...(isEditMode ? { excludingWastageId: id } : {}),
          }),
          isEditMode ? wastageService.getOne(id) : Promise.resolve(null),
        ]);

        if (!active) return;

        const loadedSectors = sectorService.normalizeList(sectorList);
        setSectors(loadedSectors);
        setProducts(productService.normalizeList(productList));

        let nextQuarantineEntries = (qrnResult?.items || []).filter(
          (entry) => getWastageItems(entry).length > 0 && quarantineEntryTouchesAccess(entry, user)
        );

        if (existingRecord) {
          setRecordCanEdit(existingRecord.canEdit !== false);
          // Backend returns quarantineEntryIds as raw ints (Wastage model's
          // accessor intval()s them), but every checkbox/toggle in this form
          // compares against String(entry.id) — without normalizing here,
          // .includes(idStr) never matches and every box loads unchecked.
          const qIds = (
            existingRecord.quarantineEntryIds ||
            (existingRecord.quarantineEntryId ? [existingRecord.quarantineEntryId] : [])
          ).map(String);

          const sIds = (existingRecord.sectorIds?.length ? existingRecord.sectorIds : [existingRecord.sectorId])
            .filter(Boolean)
            .map(String);

          setForm({
            quarantineEntryIds: qIds,
            companyId: existingRecord.companyId ? String(existingRecord.companyId) : "",
            sectorIds: sIds,
            sectorId: sIds[0] || "",
            wastageDate: existingRecord.wastageDate || today(),
            wastageType: existingRecord.wastageType || "damaged",
            reason: existingRecord.reason || "",
            description: existingRecord.description || "",
            remarks: existingRecord.remarks || "",
          });

          setItems(
            existingRecord.items?.length
              ? existingRecord.items.map((item) => {
                  const normalizedUom = normalizeUomFromApi(item);
                  const baseUnitCost = Number(item.baseUnitCost ?? item.unitCost ?? 0);
                  return createWastageItem({
                    id: item.id,
                    productId: item.productId ? String(item.productId) : "",
                    quantity: item.quantity || 1,
                    uomId: normalizedUom.uomId || resolveDefaultUomId(item),
                    uomName: normalizedUom.uomName,
                    conversionFactor: normalizedUom.conversionFactor || 1,
                    baseUnitCost,
                    unitCost: item.unitCost ?? baseUnitCost,
                    batchNo: item.batchNo || "",
                    remarks: item.remarks || "",
                    // Without this, editing and re-saving an existing
                    // quarantine-sourced wastage resets every line back to
                    // no known origin entry.
                    quarantineEntryId: item.quarantineEntryId || null,
                    quarantineCode: item.quarantineCode || "",
                    sectorId: item.sectorId ? String(item.sectorId) : "",
                  });
                })
              : [createWastageItem()]
          );
          setExistingItems(existingRecord.items || []);
        } else if (requestedQuarantineId) {
          const entry = nextQuarantineEntries.find((e) => String(e.id) === String(requestedQuarantineId));
          if (entry) {
            setForm((prev) => ({
              ...prev,
              quarantineEntryIds: [String(entry.id)],
              sectorId: String(entry.sectorId || ""),
              sectorIds: entry.sectorId ? [String(entry.sectorId)] : [],
              companyId: String(
                companyIdOfSector(loadedSectors.find((x) => String(x.id) === String(entry.sectorId))) || ""
              ),
            }));
            setItems(buildItemsFromQuarantines([entry]));
          }
        }

        setQuarantineEntries(nextQuarantineEntries);
        initialFormRef.current = form;
        initialItemsRef.current = items;
      } catch (loadError) {
        if (active) setError(wastageService.getErrorMessage(loadError, "Failed to load form."));
      } finally {
        if (active) setLoading(false);
      }
    }

    loadForm();
    return () => { active = false; };
  }, [canAccessForm, id, isEditMode, requestedQuarantineId]);

  // Derived Filter Options
  const categories = useMemo(() => {
    const list = products.map((p) => p.category || p.categoryName).filter(Boolean);
    const unique = Array.from(new Set(list.map((c) => (typeof c === "object" ? JSON.stringify(c) : c))));
    return unique.map((c) => {
      const parsed = typeof c === "string" && c.startsWith("{") ? JSON.parse(c) : c;
      return typeof parsed === "object"
        ? { value: String(parsed.id), label: parsed.name }
        : { value: String(parsed), label: String(parsed) };
    });
  }, [products]);

  // Filtered Quarantines logic
const filteredQuarantineEntries = useMemo(() => {
  return quarantineEntries.filter((entry) => {
    if (filters.fromDate && entry.entryDate < filters.fromDate) return false;
    if (filters.toDate && entry.entryDate > filters.toDate) return false;
    const entrySector = String(entry.sectorId);
    if (filters.sectorIds.length && !filters.sectorIds.map(String).includes(entrySector)) return false;
    if (filters.companyId) {
      const entrySectorObj = sectors.find((x) => String(x.id) === entrySector);
      if (String(companyIdOfSector(entrySectorObj)) !== String(filters.companyId)) return false;
    }

    if (
      filters.productId ||
      filters.categoryId ||
      filters.productType
    ) {
      const matchesProduct = getWastageItems(entry).some((item) => {
        const prodMatch =
          !filters.productId ||
          String(item.productId) === String(filters.productId);

        const catMatch =
          !filters.categoryId ||
          String(
            item.product?.categoryId ||
            item.product?.category?.id
          ) === String(filters.categoryId);

        const productTypeMatch =
          !filters.productType ||
          String(item.productType || "").trim() ===
            String(filters.productType).trim();

        return prodMatch && catMatch && productTypeMatch;
      });

      if (!matchesProduct) return false;
    }

    return true;
  });
}, [quarantineEntries, filters, sectors]);
  const productsById = useMemo(
    () => new Map(products.map((p) => [String(p.id), getProductBaseName(p)])),
    [products]
  );
  const quarantineCodeById = useMemo(
    () => new Map(quarantineEntries.map((e) => [String(e.id), e.code || e.entryNo || `QRN-${e.id}`])),
    [quarantineEntries]
  );
  const groupedItems = useMemo(() => groupItemsByProduct(items), [items]);

  const updateItemAt = (index, patch) =>
    setItems((current) => current.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  const updateGroup = (group, patch) =>
    setItems((current) =>
      current.map((it, i) => (group.entries.some((e) => e.index === i) ? { ...it, ...patch } : it))
    );

  const handleQuarantineChange = (selectedIds) => {
    const ids = Array.isArray(selectedIds) ? selectedIds : selectedIds ? [selectedIds] : [];
    setForm((prev) => ({ ...prev, quarantineEntryIds: ids }));

    if (!ids.length) {
      setItems([createWastageItem()]);
      return;
    }


    const selectedEntries = quarantineEntries.filter((e) => ids.includes(String(e.id)));
    if (selectedEntries.length) {
      const sectorIds = [...new Set(selectedEntries.map((e) => String(e.sectorId)).filter(Boolean))];
      const firstSector = sectors.find((x) => String(x.id) === sectorIds[0]);
      setForm((prev) => ({
        ...prev,
        sectorIds,
        sectorId: sectorIds[0] || "",
        companyId: String(companyIdOfSector(firstSector) || prev.companyId || ""),
      }));
      setItems(buildItemsFromQuarantines(selectedEntries));
    }
  };

  const handleSelectAllQuarantines = () => {
    const allIds = filteredQuarantineEntries.map((e) => String(e.id));
    handleQuarantineChange(allIds);
  };

  const handleToggleQuarantineEntry = (entryId) => {
    const idStr = String(entryId);
    const next = form.quarantineEntryIds.includes(idStr)
      ? form.quarantineEntryIds.filter((existingId) => existingId !== idStr)
      : [...form.quarantineEntryIds, idStr];
    handleQuarantineChange(next);
  };

  const handleClearQuarantineSelection = () => {
    handleQuarantineChange([]);
  };

  const updateForm = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async () => {
    if (!canSaveRecord) return;

    const validItems = items
      .map((item) => ({
        id: item.id,
        productId: Number(item.productId),
        quantity: Number(item.quantity),
        uomId: item.uomId ? Number(item.uomId) : null,
        uomName: item.uomName || null,
        conversionFactor: Number(item.conversionFactor || 1),
        unitCost: Number(item.unitCost || 0),
        baseUnitCost: Number(item.baseUnitCost || 0),
        batchNo: item.batchNo || null,
        remarks: item.remarks || null,
        // Was silently dropped here before — buildItemsFromQuarantines()
        // stamps this on each line, but it never survived the trip to the
        // save payload, so every saved item lost its quarantine origin.
        quarantineEntryId: item.quarantineEntryId ? Number(item.quarantineEntryId) : null,
        sectorId: item.sectorId ? Number(item.sectorId) : Number(form.sectorIds[0]),
      }))
      .filter((item) => item.productId && item.quantity > 0);

    if (!form.companyId || !form.sectorIds.length || !form.wastageDate || !form.wastageType) {
      toast.error("Company, sector(s), date, and wastage type are required.");
      return;
    }

    if (!validItems.length) {
      toast.error("Add at least one wastage line.");
      return;
    }

    // One wastage per company. Its sectors are the form selection plus every
    // line's sector (primary = first form sector); each line keeps its own sector.
    const finalSectorIds = [
      ...new Set([...form.sectorIds, ...validItems.map((i) => i.sectorId)].filter(Boolean).map(Number)),
    ];

    setSaving(true);
    let createdRecord = null;

    try {
      const payload = {
        companyId: Number(form.companyId),
        sectorId: finalSectorIds[0],
        sectorIds: finalSectorIds,
        referenceType: form.quarantineEntryIds.length ? "App\\Models\\QuarantineEntry" : null,
        referenceId: form.quarantineEntryIds.length ? Number(form.quarantineEntryIds[0]) : null,
        quarantineEntryIds: form.quarantineEntryIds.map(Number),
        wastageDate: form.wastageDate,
        wastageType: form.wastageType,
        reason: form.reason.trim() || null,
        description: form.description.trim() || null,
        remarks: form.remarks.trim() || null,
      };

      const record = isEditMode ? await wastageService.update(id, payload) : await wastageService.create(payload);
      if (!isEditMode) createdRecord = record;

      await wastageService.syncItems(record.id, validItems, isEditMode ? existingItems : []);
      toast.success(`Wastage ${isEditMode ? "updated" : "created"}.`);
      prefetchNavigate(`/wastage`);
    } catch (saveError) {
      // Don't leave an empty draft holding quarantine stock after a failed save.
      if (createdRecord?.id) {
        try {
          await wastageService.delete(createdRecord.id);
        } catch (rollbackError) {
          console.error("Wastage rollback failed:", rollbackError);
        }
      }
      const baseMessage = wastageService.getErrorMessage(saveError, "Failed to save wastage.");
      const line = saveError?.wastageLine;
      const lineLabel = line
        ? `Line ${line.index}${line.productName ? ` (${line.productName})` : ""}${line.quarantineCode ? ` [${line.quarantineCode}]` : ""}: `
        : "";
      toast.error(`${lineLabel}${baseMessage}`, { autoClose: 15000 });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-10 text-center">Loading wastage form...</div>;

  return (
    <div className="space-y-6 pb-6 w-full">
      <ScmPageHeader
        title={isEditMode ? "Update Wastage Entry" : "New Wastage Entry"}
        subtitle="Capture inventory loss with searchable sources, sectors, and multi-quarantine filtering."
        backLink="/wastage"
      />

      {/* Filter & Select Quarantine Entries */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
        <p className="pb-3 text-xs text-slate-500 dark:text-slate-400">
          Filter and select quarantine entries to build wastage lines from.
        </p>

        <div className="flex items-center justify-between pb-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Filter Quarantine Entries
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleSelectAllQuarantines}
              className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Select All Filtered ({filteredQuarantineEntries.length})
            </button>
            <button
              type="button"
              onClick={handleClearQuarantineSelection}
              className="rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-600 hover:border-rose-400 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
            >
              Clear Selection
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-6">
          <FieldGroup label="From Date">
            <DatePicker
              value={filters.fromDate}
              onChange={(e) => {
                const val = e?.target ? e.target.value : e;
                setFilters((f) => ({ ...f, fromDate: val || "" }));
              }}
              className={FORM_CONTROL_CLASS}
            />
          </FieldGroup>
          <FieldGroup label="To Date">
            <DatePicker
              value={filters.toDate}
              onChange={(e) => {
                const val = e?.target ? e.target.value : e;
                setFilters((f) => ({ ...f, toDate: val || "" }));
              }}
              className={FORM_CONTROL_CLASS}
            />
          </FieldGroup>
          <FieldGroup label="Company">
            <ScmSearchableSelect
              options={companies}
              value={filters.companyId}
              onChange={(v) => setFilters((f) => ({ ...f, companyId: v || "", sectorIds: [] }))}
              placeholder="All Companies"
            />
          </FieldGroup>
          <FieldGroup label="Sector">
            <ScmSearchableSelect
              isMulti
              options={sectorOptionsFor(filters.companyId)}
              value={filters.sectorIds}
              onChange={(v) => setFilters((f) => ({ ...f, sectorIds: v || [] }))}
              placeholder="Filter Sector"
            />
          </FieldGroup>
          <FieldGroup label="Category Filter">
            <ScmSearchableSelect
              options={categories}
              value={filters.categoryId}
              onChange={(v) => setFilters((f) => ({ ...f, categoryId: v }))}
              placeholder="All Categories"
            />
          </FieldGroup>
          <FieldGroup label="Product Filter">
            <ScmSearchableSelect
              options={products.map((p) => ({ value: String(p.id), label: formatProductOptionLabel(p) }))}
              value={filters.productId}
              onChange={(v) => setFilters((f) => ({ ...f, productId: v }))}
              placeholder="All Products"
            />
          </FieldGroup>
          <FieldGroup label="Product Type">
            <ScmSearchableSelect
              options={PRODUCT_TYPE_OPTIONS}
              value={filters.productType}
              onChange={(v) =>
                setFilters((f) => ({
                  ...f,
                  productType: v,
                }))
              }
              placeholder="All Product Types"
            />
          </FieldGroup>
        </div>

        <div className="mt-4 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
          {filteredQuarantineEntries.length ? (
            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
              {filteredQuarantineEntries.map((entry) => {
                const idStr = String(entry.id);
                const checked = form.quarantineEntryIds.includes(idStr);
                const code = entry.code || entry.entryNo || `QRN-${entry.id}`;
                const sectorName = entry.sectorName || entry.sector?.name || "Sector pending";
                const lineCount = getWastageItems(entry).length || 0;
                const productNames = getEntryProductNames(entry, productsById);

                return (
                  <label
                    key={entry.id}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-xs transition-colors ${
                      checked
                        ? "border-emerald-400 bg-emerald-50 dark:border-emerald-600 dark:bg-emerald-900/20"
                        : "border-slate-200 bg-white hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-800"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleQuarantineEntry(entry.id)}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>
                      <span className="block font-semibold text-slate-700 dark:text-slate-100">{code}</span>
                      <span className="block text-slate-500 dark:text-slate-400">
                        {sectorName} ·{" "}
                        <span className="font-medium text-amber-600 dark:text-amber-400">
                          {lineCount} wastage line{lineCount === 1 ? "" : "s"}
                        </span>
                      </span>
                      {productNames.length ? (
                        <span
                          className="block text-slate-600 dark:text-slate-300"
                          title={productNames.join(", ")}
                        >
                          {productNames.slice(0, 2).join(", ")}
                          {productNames.length > 2 ? ` +${productNames.length - 2} more` : ""}
                        </span>
                      ) : null}
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-400">
              No quarantine entries match the current filters.
            </p>
          )}
        </div>

        <p className="pt-2 text-xs text-slate-500 dark:text-slate-400">
          {form.quarantineEntryIds.length} quarantine entr{form.quarantineEntryIds.length === 1 ? "y" : "ies"} selected
        </p>
      </div>

      {/* Source & Classification - Full Width */}
      <ScmDetailSection title="Source and classification">
        <div className="grid gap-4 md:grid-cols-4">
          <FieldGroup label="Company" required>
            <ScmSearchableSelect
              inputId="wastageCompany"
              options={companies}
              value={form.companyId}
              onChange={(v) => setForm((p) => ({ ...p, companyId: v || "", sectorIds: [], sectorId: "" }))}
              placeholder="Select company"
              isClearable={false}
            />
          </FieldGroup>

          <FieldGroup label="Sectors" required>
            <ScmSearchableSelect
              isMulti
              inputId="wastageSector"
              options={sectorOptionsFor(form.companyId)}
              value={form.sectorIds}
              onChange={(v) => setForm((p) => ({ ...p, sectorIds: v || [], sectorId: (v || [])[0] || "" }))}
              placeholder="Select sectors"
            />
          </FieldGroup>

          <FieldGroup label="Wastage Date" required>
            <DatePicker
              inputId="wastageDate"
              value={form.wastageDate}
              onChange={(e) => {
                const val = e?.target ? e.target.value : e;
                updateForm("wastageDate", val || "");
              }}
              className={FORM_CONTROL_CLASS}
            />
            </FieldGroup>

          <FieldGroup label="Wastage Type" required>
            <ScmSearchableSelect
              inputId="wastageType"
              options={WASTAGE_TYPE_OPTIONS}
              value={form.wastageType}
              onChange={(value) => updateForm("wastageType", value)}
              placeholder="Select wastage type"
              isClearable={false}
            />
          </FieldGroup>

          <FieldGroup label="Reason">
            <input
              value={form.reason}
              onChange={(e) => updateForm("reason", e.target.value)}
              className={FORM_CONTROL_CLASS}
              placeholder="Summarize the loss driver"
            />
          </FieldGroup>

          <div className="col-span-full grid gap-4 md:grid-cols-2">
            <FieldGroup label="Description">
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => updateForm("description", e.target.value)}
                className={TEXTAREA_CLASS}
                placeholder="Describe operational impact or handling context."
              />
            </FieldGroup>

            <FieldGroup label="Remarks">
              <textarea
                rows={3}
                value={form.remarks}
                onChange={(e) => updateForm("remarks", e.target.value)}
                className={TEXTAREA_CLASS}
                placeholder="Capture internal follow-up or notes."
              />
            </FieldGroup>
          </div>
        </div>
      </ScmDetailSection>

      {/* Loss Lines - Full Width */}
      <ScmDetailSection title="Loss lines">
        <div className="space-y-4">
          {groupedItems.map((group) => {
            const first = group.entries[0].item;
            const merged = group.entries.length > 1;
            const singleIndex = group.entries[0].index;

            return (
              <div key={group.key} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
                  <div className="md:col-span-2">
                    <FieldGroup label="Product" required>
                      <ScmSearchableSelect
                        options={products.map((p) => ({ value: String(p.id), label: formatProductOptionLabel(p) }))}
                        value={first.productId}
                        onChange={(val) => updateGroup(group, { productId: val })}
                        placeholder="Select product"
                      />
                    </FieldGroup>
                  </div>
                  <FieldGroup label="Quantity" required>
                    {merged ? (
                      <div className={READ_ONLY_CLASS}>{group.totalQty}</div>
                    ) : (
                      <input
                        type="number"
                        value={first.quantity}
                        onChange={(e) => updateItemAt(singleIndex, { quantity: e.target.value })}
                        className={FORM_CONTROL_CLASS}
                      />
                    )}
                  </FieldGroup>
                  <FieldGroup label="UOM">
                    <UomSelect
                      value={first.uomId}
                      onChange={(val, option) => {
                        const uomName = option?.label || option?.name || option?.shortName || first.uomName;
                        updateGroup(group, { uomId: val, uomName });
                      }}
                      productId={first.productId}
                      disabled={!first.productId}
                    />
                  </FieldGroup>
                  <FieldGroup label={merged ? "Avg Unit Cost" : "Unit Cost"}>
                    {merged ? (
                      <div className={READ_ONLY_CLASS}>{formatCurrency(group.avgUnitCost)}</div>
                    ) : (
                      <input
                        type="number"
                        value={first.unitCost}
                        onChange={(e) => updateItemAt(singleIndex, { unitCost: e.target.value })}
                        className={FORM_CONTROL_CLASS}
                      />
                    )}
                  </FieldGroup>
                  <FieldGroup label="Line Value">
                    <div className={READ_ONLY_CLASS}>{formatCurrency(group.totalValue)}</div>
                  </FieldGroup>
                </div>

                {/* Reference quarantine entries for this product */}
                {group.entries.some(({ item }) => item.quarantineEntryId) ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                      Quarantine Ref
                    </span>
                    {group.entries.map(({ item, index }) => {
                      const code =
                        item.quarantineCode ||
                        quarantineCodeById.get(String(item.quarantineEntryId)) ||
                        (item.quarantineEntryId ? `QRN-${item.quarantineEntryId}` : "");
                      if (!code) return null;
                      return (
                        <span
                          key={item.clientKey || index}
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300"
                          title={`${getQuarantineItemProductName(item, productsById)} · ${code}`}
                        >
                          <span className="font-semibold">{code}</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            · {productsById.get(String(item.productId)) || "—"}
                          </span>
                          {merged ? (
                            <span className="inline-flex items-center gap-1">
                              ×
                              <input
                                type="number"
                                value={item.quantity}
                                onChange={(e) => updateItemAt(index, { quantity: e.target.value })}
                                className="h-5 w-14 rounded border border-emerald-300 bg-white px-1 text-xs dark:border-emerald-700 dark:bg-gray-800 dark:text-gray-50"
                              />
                              @ {formatCurrency(item.unitCost)}
                            </span>
                          ) : null}
                        </span>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </ScmDetailSection>

      <div className="flex gap-3">
        <ScmActionButton label={saving ? "Saving..." : "Save Wastage"} variant="primary" onClick={handleSubmit} />
        <ScmActionButton label="Back" variant="secondary" onClick={() => navigate("/wastage")} />
      </div>
    </div>
  );
}