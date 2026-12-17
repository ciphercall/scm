import React, { useEffect, useMemo, useState,useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmSearchableSelect, UomSelect } from "@/components/scm";
import { normalizeUomFromApi, resolveDefaultUomId } from "@/utils/uomUtils";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import ProductService from "@/services/ProductService";
import ScrapSaleService from "@/services/ScrapSaleService";
import TransportService from "@/services/TransportService";
import QuarantineService from "@/services/QuarantineService";
import { createDraftItem } from "@/helpers/draftItemKeys";
import { formatProductOptionLabel, getProductBaseName, resolveProductUnitCostFromCatalog } from "@/utils/scmProduct";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";
import useSidebar from "@/hooks/useSidebar";
import { quarantineEntryTouchesAccess } from "@/utils/scmSectorAccess";
import { todayDate } from "@/utils/dateOnly";

const productService = new ProductService();
const scrapSaleService = new ScrapSaleService();
const quarantineService = new QuarantineService();
const transportService = new TransportService();

const FORM_CONTROL_CLASS = "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const TEXTAREA_CLASS = "min-h-[96px] w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const READ_ONLY_CLASS = "flex h-[30px] items-center rounded border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

const emptyItem = {
  id: null,
  productId: "",
  productType: "",
  quantity: 1,
  uomId: "",
  uomName: "",
  conversionFactor: 1,
  unitPrice: 0,
  batchNo: "",
  quarantineCondition: "",
  remarks: "",
  quarantineEntryId: null,
  quarantineCode: "",
};

const createScrapSaleItem = (overrides = {}) => createDraftItem(emptyItem, overrides, {
  prefix: "scrap-sale-item",
  stableFields: ["id"],
});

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
  return `৳${Number(value || 0).toLocaleString("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function unwrapBuyerItems(payload) {
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload)) return payload;
  return [];
}

// Registered buyers are wastage dealers sourced from the transport system.
function buildBuyerOption(dealer = {}) {
  const detail = dealer.phone || dealer.contactPerson || "No contact detail";
  const code = dealer.dealerCode ? ` (${dealer.dealerCode})` : "";
  return {
    value: String(dealer.id),
    label: `${dealer.tradeName || `Dealer ${dealer.id}`}${code} • ${detail}`,
  };
}

function extractScrapItemsFromQuarantine(entry) {
  return (entry?.items || []).filter((item) => item.decision === "scrap");
}

function extractQrnFromRemarks(remarks) {
  const match = typeof remarks === "string" ? remarks.match(/QRN-\d+/i) : null;
  return match ? match[0].toUpperCase() : "";
}

function getEntryProductNames(entry, productsById = new Map()) {
  const names = extractScrapItemsFromQuarantine(entry).map(
    (item) =>
      item.productName ||
      item.product?.productName ||
      item.product?.name ||
      productsById.get(String(item.productId)) ||
      "—"
  );
  return Array.from(new Set(names));
}

// Workflow states that must never be offered for a new scrap sale.
const BLOCKED_QUARANTINE_STATUSES = ["cancelled", "canceled", "rejected"];

function isQuarantineEntrySellable(entry) {
  const status = String(
    entry?.status ?? entry?.workflowStatus ?? entry?.workflowState ?? ""
  ).toLowerCase();
  return !BLOCKED_QUARANTINE_STATUSES.includes(status);
}

// Display-only grouping: lines of the same product + UOM collapse into one row.
// The flat `items` array stays the source of truth (one entry per quarantine
// source line), so the save payload / backend are unchanged.
function groupScrapItems(items = []) {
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
      (sum, { item }) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
      0
    );
    return {
      ...group,
      totalQty,
      totalValue,
      avgUnitPrice: totalQty > 0 ? totalValue / totalQty : Number(group.entries[0].item.unitPrice) || 0,
    };
  });
}

export default function ScrapSaleForm() {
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

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [existingItems, setExistingItems] = useState([]);
  const [quarantineEntries, setQuarantineEntries] = useState([]);

  // Top Filter States for Quarantine Search
  const [filterFromDate, setFilterFromDate] = useState("");
  const [filterProductType, setFilterProductType] = useState("");
  const [filterToDate, setFilterToDate] = useState("");
  const [filterProductId, setFilterProductId] = useState("");
  const [filterCategoryId, setFilterCategoryId] = useState("");
  const [filterSectorId, setFilterSectorId] = useState("");
  // Company filter: "" = all companies (default). A sale belongs to exactly one company.
  const [filterCompanyId, setFilterCompanyId] = useState("");

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender([permissions.scrapSale.create], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.scrapSale.update], user?.permissions || []);
  const canSubmit = isEditMode ? canUpdate : canCreate;

  const getInitialFormState = () => ({
    quarantineEntryIds: [], // Multi quarantine selection array
    companyId: "",
    saleDate: todayDate(),
    scrapBuyerId: "",
    buyerName: "",
    buyerContact: "",
    saleTotalAmount: "",
    description: "",
    remarks: "",
  });

  const [form, setForm] = useState(() => getInitialFormState());
  const [items, setItems] = useState([createScrapSaleItem()]);


  const PRODUCT_TYPE_OPTIONS = [
  { value: "Iron", label: "Iron" },
  { value: "Hard Pipe", label: "Hard Pipe" },
  { value: "Plastic Botol", label: "Plastic Botol" },
  { value: "Tin + sheet", label: "Tin + sheet" },
  { value: "Plastic Drum (30 Ltr)", label: "Plastic Drum (30 Ltr)" },
  { value: "Cartoon", label: "Cartoon" },
  { value: "Reject Mobil", label: "Reject Mobil" },
  { value: "Vehicle Tyre", label: "Vehicle Tyre" },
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
  // Graded types
  { value: "Plastic Bag - A", label: "Plastic Bag - A" },
  { value: "Plastic Bag - B", label: "Plastic Bag - B" },
  { value: "Plastic Bag - C", label: "Plastic Bag - C" },
  { value: "Jute Bag - A", label: "Jute Bag - A" },
  { value: "Jute Bag - B", label: "Jute Bag - B" },
  { value: "Jute Bag - C", label: "Jute Bag - C" },
];


  const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  useEffect(() => {
    setSidebarCollapsed(true);
    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
  }, []);

  const loadSaleContext = async () => {
    setError("");
    try {
      const [buyerResult, quarantineResult] = await Promise.all([
        transportService.getWastageDealerList().catch(() => []),
        quarantineService.getAll({
          limit: 2000,
          withItems: 1,
          excludeScrapSaled: 1,
          ...(isEditMode ? { excludingSaleId: id } : {}),
        }),
      ]);

      setBuyers(unwrapBuyerItems(buyerResult));

      let nextQuarantineEntries = (quarantineResult?.items || []).filter(
        (entry) =>
          isQuarantineEntrySellable(entry) &&
          extractScrapItemsFromQuarantine(entry).length > 0 &&
          quarantineEntryTouchesAccess(entry, user)
      );

      setQuarantineEntries(nextQuarantineEntries);
    } catch (loadError) {
      const message = scrapSaleService.getErrorMessage(loadError, "Failed to refresh scrap-sale context.");
      setError(message);
      toast.error(message);
    }
  };

  const loadSaleProducts = async () => {
    setError("");
    try {
      const productList = await productService.getSelector({ status: "approved", limit: 10000 });
      const normProducts = productService.normalizeList(productList);
      setProducts(normProducts);

      // Extract unique categories for filter
      const catMap = new Map();
      normProducts.forEach((p) => {
        if (p.category?.id && p.category?.name) {
          catMap.set(String(p.category.id), p.category.name);
        }
      });
      setCategories(Array.from(catMap.entries()).map(([id, name]) => ({ id, name })));
    } catch (loadError) {
      const message = scrapSaleService.getErrorMessage(loadError, "Failed to refresh products.");
      setError(message);
      toast.error(message);
    }
  };

  useEffect(() => {
    if (!canSubmit) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadForm() {
      setLoading(true);
      setError("");

      try {
        await Promise.all([loadSaleProducts(), loadSaleContext()]);

        if (isEditMode && active) {
          const existingRecord = await scrapSaleService.getOne(id);
          if (existingRecord) {
            const qIds = existingRecord.quarantineEntryIds || (existingRecord.quarantineEntryId ? [String(existingRecord.quarantineEntryId)] : []);
            setForm({
              quarantineEntryIds: qIds,
              companyId: existingRecord.companyId ? String(existingRecord.companyId) : "",
              saleDate: existingRecord.saleDate || todayDate(),
              scrapBuyerId: existingRecord.wastageDealerId ? String(existingRecord.wastageDealerId) : "",
              buyerName: existingRecord.buyerName || "",
              buyerContact: existingRecord.buyerContact || "",
              saleTotalAmount: existingRecord.saleTotalAmount != null ? String(existingRecord.saleTotalAmount) : "",
              description: existingRecord.description || "",
              remarks: existingRecord.remarks || "",
            });

            setItems(
              existingRecord.items?.length
                ? existingRecord.items.map((item) =>
                    createScrapSaleItem({
                      id: item.id,
                      productId: item.productId ? String(item.productId) : "",
                      quantity: item.quantity || 1,
                      ...normalizeUomFromApi(item),
                      unitPrice: item.unitPrice || 0,
                      batchNo: item.batchNo || "",
                      remarks: item.remarks || "",
                      quarantineCode: extractQrnFromRemarks(item.remarks),
                    })
                  )
                : [createScrapSaleItem()]
            );
            setExistingItems(existingRecord.items || []);
          }
        }
      } catch (loadError) {
        if (active) {
          setError(scrapSaleService.getErrorMessage(loadError, "Failed to load scrap sale form."));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadForm();
    return () => { active = false; };
  }, [canSubmit, id, isEditMode]);

  // Filter Quarantine Entries by Date, Product, and Category
 const filteredQuarantineEntries = useMemo(() => {
  return quarantineEntries.filter((entry) => {
    const scrapItems = extractScrapItemsFromQuarantine(entry);

    if (!scrapItems.length) return false;

    // Sector
    if (filterSectorId && String(entry.sectorId) !== String(filterSectorId)) return false;

    // Company (default "" = all companies)
    if (filterCompanyId && String(entry.companyId) !== String(filterCompanyId)) return false;

    // Date range
    if (
      filterFromDate &&
      entry.created_at &&
      new Date(entry.created_at) < new Date(filterFromDate)
    ) {
      return false;
    }

    if (
      filterToDate &&
      entry.created_at &&
      new Date(entry.created_at) >
        new Date(filterToDate + "T23:59:59")
    ) {
      return false;
    }

    // Product / Category / Product Type
    if (filterProductId || filterCategoryId || filterProductType) {
      const matchesFilters = scrapItems.some((qi) => {
        const productMatch =
          !filterProductId ||
          String(qi.productId) === String(filterProductId);

        const categoryMatch =
          !filterCategoryId ||
          String(qi.product?.categoryId || qi.categoryId) ===
            String(filterCategoryId);

        const productTypeMatch =
          !filterProductType ||
          String(qi.productType || "").trim() ===
            String(filterProductType).trim();

        return productMatch && categoryMatch && productTypeMatch;
      });

      if (!matchesFilters) return false;
    }

    return true;
  });
}, [
  quarantineEntries,
  filterFromDate,
  filterToDate,
  filterProductId,
  filterCategoryId,
  filterProductType,
  filterSectorId,
  filterCompanyId,
]);

  // Sector options come from the quarantine entries already loaded (and
  // already access-scoped), so no extra API call is needed.
  const sectorFilterOptions = useMemo(() => {
    const map = new Map();
    quarantineEntries.forEach((entry) => {
      if (entry.sectorId == null || map.has(String(entry.sectorId))) return;
      map.set(String(entry.sectorId), entry.sectorName || entry.sector?.name || `Sector ${entry.sectorId}`);
    });
    return Array.from(map, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [quarantineEntries]);

  // Company options also come from the loaded (access-scoped) quarantine entries.
  const companyFilterOptions = useMemo(() => {
    const map = new Map();
    quarantineEntries.forEach((entry) => {
      if (entry.companyId == null || map.has(String(entry.companyId))) return;
      map.set(
        String(entry.companyId),
        entry.company?.nameEn || entry.company?.name || entry.companyName || `Company ${entry.companyId}`
      );
    });
    return Array.from(map, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [quarantineEntries]);

  const companyLabelById = useMemo(
    () => new Map(companyFilterOptions.map((option) => [option.value, option.label])),
    [companyFilterOptions]
  );
  // Handle Multi Quarantine Selection
  const buildItemsFromMultipleQuarantines = (selectedIds) => {
  const selectedEntries = quarantineEntries.filter((e) => selectedIds.includes(String(e.id)));
  let mergedScrapItems = [];

  selectedEntries.forEach((entry) => {
    const entryScrap = extractScrapItemsFromQuarantine(entry);
    entryScrap.forEach((item) => {
      mergedScrapItems.push(
        createScrapSaleItem({
          productId: String(item.productId),
           productType: item.productType || "",
          quantity: item.decisionQty || item.quantity || 1,
          ...normalizeUomFromApi(item),
          unitPrice: Number(item.unitCost || 0),
          batchNo: item.batchNo || "",
          quarantineCondition: item.condition || item.quarantineCondition || "Damaged", // Captured from quarantine line
          remarks: item.decisionRemarks || `From ${entry.code || entry.entryNo}`,
          quarantineEntryId: entry.id,
          quarantineCode: entry.code || entry.entryNo || `QRN-${entry.id}`,
        })
      );
    });
  });

  return mergedScrapItems.length ? mergedScrapItems : [createScrapSaleItem()];
};
  const getEntryCompanyId = (entry) => (entry?.companyId != null ? String(entry.companyId) : "");

  const handleCompanyFilterChange = (value) => {
    const next = value ? String(value) : "";

    // A sale has one company: drop a selection that was made under a different company.
    if (next && form.companyId && next !== String(form.companyId) && form.quarantineEntryIds.length) {
      setForm((prev) => ({ ...prev, quarantineEntryIds: [], companyId: "" }));
      setItems([createScrapSaleItem()]);
      toast.info("Selection cleared because the company changed.");
    }

    setFilterCompanyId(next);
  };

  const handleQuarantineSelectionToggle = (entryId) => {
    const strId = String(entryId);
    const entry = quarantineEntries.find((e) => String(e.id) === strId);
    const entryCompanyId = getEntryCompanyId(entry);
    const isRemoving = form.quarantineEntryIds.includes(strId);

    // Once a company is fixed by the first pick, other companies' entries cannot be added.
    if (!isRemoving && form.companyId && entryCompanyId && entryCompanyId !== String(form.companyId)) {
      toast.error("A scrap sale can only include quarantine entries from one company.");
      return;
    }

    const nextIds = isRemoving
      ? form.quarantineEntryIds.filter((qid) => qid !== strId)
      : [...form.quarantineEntryIds, strId];

    // Sale company = company of the selected entries (all share one company).
    const selectedEntries = quarantineEntries.filter((e) => nextIds.includes(String(e.id)));
    const companyId = selectedEntries.length ? getEntryCompanyId(selectedEntries[0]) : "";

    setForm((prev) => ({ ...prev, quarantineEntryIds: nextIds, companyId }));
    setItems(buildItemsFromMultipleQuarantines(nextIds));
  };

  const handleSelectAllFilteredQuarantine = () => {
    // "All companies" is the default view, but a bulk select needs one company.
    if (!filterCompanyId) {
      toast.error("Select a company first to use Select All Filtered.");
      return;
    }

    const allFilteredIds = filteredQuarantineEntries.map((e) => String(e.id));

    setForm((prev) => ({
      ...prev,
      quarantineEntryIds: allFilteredIds,
      companyId: allFilteredIds.length ? String(filterCompanyId) : "",
    }));
    setItems(buildItemsFromMultipleQuarantines(allFilteredIds));
  };

  const handleClearQuarantineSelection = () => {
    setForm((prev) => ({ ...prev, quarantineEntryIds: [], companyId: "" }));
    setItems([createScrapSaleItem()]);
  };

  const updateForm = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const updateItem = (index, key, value) => {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
  };

  const handleProductChange = async (index, productId) => {
    if (!productId) {
      setItems((current) => current.map((item, i) => i === index ? { ...item, productId: "", uomId: "", uomName: "", conversionFactor: 1, unitPrice: 0 } : item));
      return;
    }

    const selectedProduct = products.find((p) => String(p.id) === String(productId));
    const unitPrice = await resolveProductUnitCostFromCatalog(selectedProduct, productId, productService);

    setItems((current) =>
      current.map((item, i) =>
        i === index
          ? {
              ...item,
              productId,
              uomId: resolveDefaultUomId(selectedProduct),
              uomName: normalizeUomFromApi(selectedProduct).uomName,
              conversionFactor: 1,
              unitPrice,
            }
          : item
      )
    );
  };

  const updateLineUom = async (index, value, uomOption) => {
    const currentItem = items[index];
    if (!currentItem) return;

    let nextConversionFactor = Number(uomOption?.conversionFactor) || 1;
    const previousFactor = Number(currentItem.conversionFactor) || 1;
    const currentUnitPrice = Number(currentItem.unitPrice) || 0;
    const basePrice = currentUnitPrice / previousFactor;
    const standardUnitPrice = Number((basePrice * nextConversionFactor).toFixed(4));

    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, uomId: value, conversionFactor: nextConversionFactor, unitPrice: standardUnitPrice }
          : item
      )
    );
  };

  const buyerOptions = useMemo(() => buyers.map((buyer) => buildBuyerOption(buyer)), [buyers]);
  const productOptions = useMemo(
    () => products.map((product) => ({ value: String(product.id), label: formatProductOptionLabel(product), raw: product })),
    [products]
  );

  const productsById = useMemo(
    () => new Map(products.map((p) => [String(p.id), getProductBaseName(p)])),
    [products]
  );
  const groupedItems = useMemo(() => groupScrapItems(items), [items]);

  const totalQty = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const totalValue = items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), 0);

  const handleSubmit = async () => {
    if (!canSubmit) {
      toast.error(`You do not have permission to ${isEditMode ? "update" : "create"} scrap sales.`);
      return;
    }

    const validItems = items
      .map((item) => ({
        id: item.id,
        productId: Number(item.productId),
        quantity: Number(item.quantity),
        uomId: item.uomId ? Number(item.uomId) : null,
        conversionFactor: Number(item.conversionFactor) || 1,
        unitPrice: Number(item.unitPrice || 0),
        batchNo: item.batchNo || null,
        remarks: item.remarks || null,
      }))
      .filter((item) => item.productId && item.quantity > 0);

    if (!form.quarantineEntryIds.length || !form.saleDate) {
      toast.error("Please select at least one quarantine entry and a sale date.");
      return;
    }

    if (!form.companyId) {
      toast.error("Company is required. Select a quarantine entry (or filter by company) first.");
      return;
    }

    const selectedCompanyIds = new Set(
      quarantineEntries
        .filter((e) => form.quarantineEntryIds.includes(String(e.id)))
        .map((e) => getEntryCompanyId(e))
        .filter(Boolean)
    );
    if (selectedCompanyIds.size > 1) {
      toast.error("Selected quarantine entries belong to different companies. Keep one company per sale.");
      return;
    }

    if (!form.scrapBuyerId && !form.buyerName.trim()) {
      toast.error("Select a registered buyer or enter a manual buyer name.");
      return;
    }
    
    if (form.saleTotalAmount === "" || Number(form.saleTotalAmount) < 0) {
      toast.error("Enter the sale total amount.");
      return;
    }

    if (!validItems.length) {
      toast.error("Add at least one item with a product and quantity.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const selectedDealer = form.scrapBuyerId
        ? buyers.find((dealer) => String(dealer.id) === String(form.scrapBuyerId))
        : null;

      const payload = {
        quarantineEntryIds: form.quarantineEntryIds.map(Number),
        quarantineEntryId: Number(form.quarantineEntryIds[0]), // Primary entry
        companyId: Number(form.companyId),
        saleDate: form.saleDate,
        // Registered buyer = wastage dealer (external id, stored with a name/contact snapshot).
        buyerId: null,
        wastageDealerId: form.scrapBuyerId ? Number(form.scrapBuyerId) : null,
        wastageDealerCode: selectedDealer?.dealerCode || null,
        buyerName: selectedDealer ? selectedDealer.tradeName : form.buyerName.trim() || null,
        buyerContact: selectedDealer ? selectedDealer.phone || null : form.buyerContact.trim() || null,
        saleTotalAmount: Number(form.saleTotalAmount),
        description: form.description.trim() || null,
        remarks: form.remarks.trim() || null,
        items: validItems.map(item => ({
          ...item,
          quarantineCondition: item.quarantineCondition || null,
        })),
      };

      if (isEditMode) {
        await scrapSaleService.update(id, payload);
        await scrapSaleService.syncItems(id, validItems, existingItems);
        toast.success("Scrap sale updated.");
      } else {
        await scrapSaleService.create(payload);
        toast.success("Scrap sale created.");
      }
      prefetchNavigate(`/scrap-sales`, { source: "workflow-action" });
    } catch (saveError) {
      const message = scrapSaleService.getErrorMessage(saveError, `Unable to ${isEditMode ? "update" : "create"} scrap sale.`);
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (isEditMode) {
      navigate(0);
      return;
    }
    setForm(getInitialFormState());
    setItems([createScrapSaleItem()]);
    setExistingItems([]);
    setError("");
  };

  if (!canSubmit) {
    return (
      <ScmAccessScopeNotice
        title={`Scrap sale ${isEditMode ? "update" : "create"} permission required`}
        message={`This account does not have permission to ${isEditMode ? "update" : "create"} scrap sales.`}
      />
    );
  }

  if (loading) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading scrap sale form...</div>;
  }

  return (
    <div className="space-y-6 pb-24 w-full">
      <ScmPageHeader
        title={isEditMode ? "Update Scrap Sale" : "New Scrap Sale"}
        subtitle="Filter and select quarantine entries, set buyer context, and refine scrap sale lines."
        backLink="/scrap-sales"
      />

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* TOP QUARANTINE FILTER BAR */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">Filter Quarantine Entries</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSelectAllFilteredQuarantine}
              disabled={!filterCompanyId || filteredQuarantineEntries.length === 0}
              title={filterCompanyId ? "Select every entry in the filtered list" : "Select a company first"}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Select All Filtered ({filteredQuarantineEntries.length})
            </button>
            <button
              type="button"
              onClick={handleClearQuarantineSelection}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Clear Selection
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
          <div>
            <label className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              Company <span className="text-rose-500">*</span>
            </label>
            <ScmSearchableSelect
              value={filterCompanyId}
              onChange={handleCompanyFilterChange}
              options={companyFilterOptions}
              placeholder="All Companies"
              isClearable={true}
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">From Date</label>
            <DatePicker
              value={filterFromDate}
              onChange={(d) => setFilterFromDate(d)}
              className={FORM_CONTROL_CLASS}
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">To Date</label>
            <DatePicker
              value={filterToDate}
              onChange={(d) => setFilterToDate(d)}
              className={FORM_CONTROL_CLASS}
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Sector</label>
            <ScmSearchableSelect
              value={filterSectorId}
              onChange={(val) => setFilterSectorId(val || "")}
              options={sectorFilterOptions}
              placeholder="All Sectors"
              isClearable={true}
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Category Filter</label>
            <select
              value={filterCategoryId}
              onChange={(e) => setFilterCategoryId(e.target.value)}
              className={FORM_CONTROL_CLASS}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Product Filter</label>
            <ScmSearchableSelect
              value={filterProductId}
              onChange={(val) => setFilterProductId(val)}
              options={productOptions}
              placeholder="All Products"
              isClearable={true}
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              Product Type
            </label>

            <ScmSearchableSelect
              value={filterProductType}
              onChange={(val) => setFilterProductType(val || "")}
              options={PRODUCT_TYPE_OPTIONS}
              placeholder="All Product Types"
              isClearable={true}
            />
          </div>
        </div>

        {form.companyId ? (
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Sale company:{" "}
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              {companyLabelById.get(String(form.companyId)) || `Company ${form.companyId}`}
            </span>
            <span className="text-slate-400"> (entries from other companies are locked)</span>
          </p>
        ) : null}

        {/* QUARANTINE MULTI SELECTION LIST */}
        <div className="mt-3 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950">
          {filteredQuarantineEntries.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">No matching quarantine entries found.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {filteredQuarantineEntries.map((entry) => {
                const strId = String(entry.id);
                const isSelected = form.quarantineEntryIds.includes(strId);
                const scrapCount = extractScrapItemsFromQuarantine(entry).length;
                const productNames = getEntryProductNames(entry, productsById);
                const entryCompanyId = getEntryCompanyId(entry);
                const isOtherCompany = Boolean(
                  form.companyId && entryCompanyId && entryCompanyId !== String(form.companyId)
                );
                return (
                  <label
                    key={entry.id}
                    title={isOtherCompany ? "Different company from the current selection" : undefined}
                    className={`flex items-start gap-2.5 rounded-lg border p-2.5 transition ${
                      isOtherCompany ? "cursor-not-allowed opacity-50" : "cursor-pointer"
                    } ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-50/60 dark:border-emerald-500/50 dark:bg-emerald-950/30"
                        : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={isOtherCompany}
                      onChange={() => handleQuarantineSelectionToggle(entry.id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <div className="min-w-0 text-xs">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{entry.code || entry.entryNo || `QRN-${entry.id}`}</p>
                      <p className="text-slate-500 dark:text-slate-400">{companyLabelById.get(entryCompanyId) || `Company ${entryCompanyId || "?"}`} • {entry.sectorName || entry.sector?.name || "Sector pending"} • <span className="font-semibold text-amber-600">{scrapCount} scrap lines</span></p>
                      {productNames.length ? (
                        <p className="text-slate-600 dark:text-slate-300" title={productNames.join(", ")}>
                          {productNames.slice(0, 2).join(", ")}
                          {productNames.length > 2 ? ` +${productNames.length - 2} more` : ""}
                        </p>
                      ) : null}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* MAIN FULL WIDTH FORM CONTENT */}
      <div className="w-full space-y-6">
        <ScmDetailSection
          title="Sale context"
          subtitle="Choose buyer identity and set sale details."
          className="mb-0"
        >
          <div className="grid gap-4 xl:grid-cols-3">
            <FieldGroup label="Sale date" required>
              <DatePicker
                id="sale_date"
                value={form.saleDate || ""}
                onChange={(dateStr) => updateForm("saleDate", dateStr)}
                className={FORM_CONTROL_CLASS}
              />
            </FieldGroup>

            <FieldGroup label="Registered buyer (Wastage dealer)">
              <ScmSearchableSelect
                value={form.scrapBuyerId}
                onChange={(value) => {
                  updateForm("scrapBuyerId", value || "");
                  if (value) {
                    updateForm("buyerName", "");
                    updateForm("buyerContact", "");
                  }
                }}
                options={buyerOptions}
                placeholder="Select wastage dealer or leave blank for manual entry"
                isDisabled={!canSubmit || saving}
              />
            </FieldGroup>

            {!form.scrapBuyerId && (
              <>
                <FieldGroup label="Buyer name" required>
                  <input
                    value={form.buyerName}
                    onChange={(e) => updateForm("buyerName", e.target.value)}
                    className={FORM_CONTROL_CLASS}
                    placeholder="Enter walk-in or buyer name"
                  />
                </FieldGroup>

                <FieldGroup label="Buyer contact">
                  <input
                    value={form.buyerContact}
                    onChange={(e) => updateForm("buyerContact", e.target.value)}
                    className={FORM_CONTROL_CLASS}
                    placeholder="Phone, email, or desk reference"
                  />
                </FieldGroup>
              </>
            )}

            <FieldGroup label="Sale total amount" required>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.saleTotalAmount}
                onChange={(e) => updateForm("saleTotalAmount", e.target.value)}
                className={FORM_CONTROL_CLASS}
                placeholder={`Items total: ${formatCurrency(totalValue)}`}
                disabled={!canSubmit || saving}
              />
            </FieldGroup>

            <div className="grid gap-4 sm:grid-cols-2 xl:col-span-3">
              <FieldGroup label="Description">
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => updateForm("description", e.target.value)}
                  className={TEXTAREA_CLASS}
                  placeholder="Summarize sale details and conditions..."
                />
              </FieldGroup>

              <FieldGroup label="Internal remarks">
                <textarea
                  rows={3}
                  value={form.remarks}
                  onChange={(e) => updateForm("remarks", e.target.value)}
                  className={TEXTAREA_CLASS}
                  placeholder="Delivery or internal notes..."
                />
              </FieldGroup>
            </div>
          </div>
        </ScmDetailSection>

        <ScmDetailSection
          title="Scrap sale lines"
          subtitle="Item lines merged from selected quarantine entries."
          className="mb-0 w-full"
        >
          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700 w-full">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
              <thead className="bg-slate-100 dark:bg-slate-700/50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">#</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Product</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Qty</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">UOM</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Unit price</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Batch</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Condition</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Line note</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Subtotal</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Action</th>
                </tr>
              </thead>
              <>
                {groupedItems.map((group, groupIndex) => {
                  const first = group.entries[0].item;
                  const firstIndex = group.entries[0].index;
                  const merged = group.entries.length > 1;
                  const indices = group.entries.map((e) => e.index);

                  const refEntries = group.entries.filter(({ item }) => item.quarantineCode);

                  return (
                    <tbody
                      key={group.key}
                      className="border-t border-slate-100 bg-white first:border-t-0 dark:border-slate-700/50 dark:bg-slate-800"
                    >
                    <tr>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{groupIndex + 1}</td>
                      <td className="min-w-[300px] px-4 py-3">
                        <ScmSearchableSelect
                          value={first.productId}
                          onChange={(value) => indices.forEach((i) => handleProductChange(i, value))}
                          options={productOptions}
                          placeholder="Select product"
                          isClearable={true}
                          isDisabled={!canSubmit || saving}
                        />
                      </td>
                      <td className="px-4 py-3 min-w-[100px]">
                        {merged ? (
                          <div className={`${READ_ONLY_CLASS} justify-end`}>{group.totalQty}</div>
                        ) : (
                          <input
                            type="number"
                            min="0.0001"
                            step="0.0001"
                            value={first.quantity}
                            onChange={(e) => updateItem(firstIndex, "quantity", e.target.value)}
                            className={`${FORM_CONTROL_CLASS} text-right`}
                          />
                        )}
                      </td>
                      <td className="min-w-[110px] px-4 py-3">
                        {first.productId ? (
                          <UomSelect
                            value={first.uomId}
                            onChange={(value, option) => indices.forEach((i) => updateLineUom(i, value, option))}
                            productId={first.productId}
                            usage="scrap"
                          />
                        ) : (
                          <div className={READ_ONLY_CLASS}>-</div>
                        )}
                      </td>
                      <td className="px-4 py-3 min-w-[100px]">
                        {merged ? (
                          <div className={`${READ_ONLY_CLASS} justify-end`} title="Weighted average of merged lines">
                            {formatCurrency(group.avgUnitPrice)}
                          </div>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={first.unitPrice}
                            onChange={(e) => updateItem(firstIndex, "unitPrice", e.target.value)}
                            className={`${FORM_CONTROL_CLASS} text-right`}
                          />
                        )}
                      </td>
                      <td className="min-w-[140px] px-4 py-3">
                        {merged ? (
                          <div className={READ_ONLY_CLASS}>{group.entries.length} lines</div>
                        ) : (
                          <input
                            value={first.batchNo}
                            onChange={(e) => updateItem(firstIndex, "batchNo", e.target.value)}
                            className={FORM_CONTROL_CLASS}
                            placeholder="Optional batch"
                          />
                        )}
                      </td>
                      <td className="min-w-[130px] px-4 py-3">
                        {merged ? (
                          <div className={READ_ONLY_CLASS}>
                            {Array.from(new Set(group.entries.map(({ item }) => item.quarantineCondition).filter(Boolean))).join(", ") || "—"}
                          </div>
                        ) : (
                          <input
                            value={first.quarantineCondition || ""}
                            onChange={(e) => updateItem(firstIndex, "quarantineCondition", e.target.value)}
                            className={FORM_CONTROL_CLASS}
                            placeholder="e.g. Broken, Expired"
                          />
                        )}
                      </td>
                      <td className="min-w-[180px] px-4 py-3">
                        {merged ? (
                          <div className={READ_ONLY_CLASS}>Per-source notes kept</div>
                        ) : (
                          <input
                            value={first.remarks}
                            onChange={(e) => updateItem(firstIndex, "remarks", e.target.value)}
                            className={FORM_CONTROL_CLASS}
                            placeholder="Sale note"
                          />
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-amber-700 dark:text-amber-400">
                        {formatCurrency(group.totalValue)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {groupedItems.length > 1 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setItems((current) =>
                                current.filter((entry) => !group.entries.some(({ item }) => item.clientKey === entry.clientKey))
                              )
                            }
                            className="rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:bg-rose-900/20 dark:text-rose-300 dark:hover:bg-rose-900/40"
                          >
                            Remove
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Keep 1 row</span>
                        )}
                      </td>
                    </tr>
                    {refEntries.length ? (
                      <tr>
                        <td />
                        <td colSpan={9} className="px-4 pb-3 pt-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Quarantine Ref
                            </span>
                            {refEntries.map(({ item, index }) => (
                              <span
                                key={item.clientKey || index}
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300"
                                title={`${productsById.get(String(item.productId)) || "—"} · ${item.quarantineCode}`}
                              >
                                <span className="font-semibold">{item.quarantineCode}</span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  · {productsById.get(String(item.productId)) || "—"}
                                </span>
                                {merged ? (
                                  <span className="inline-flex items-center gap-1">
                                    ×
                                    <input
                                      type="number"
                                      min="0.0001"
                                      step="0.0001"
                                      value={item.quantity}
                                      onChange={(e) => updateItem(index, "quantity", e.target.value)}
                                      className="h-5 w-14 rounded border border-emerald-300 bg-white px-1 text-xs dark:border-emerald-700 dark:bg-gray-800 dark:text-gray-50"
                                    />
                                    @ {formatCurrency(item.unitPrice)}
                                  </span>
                                ) : null}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ) : null}
                    </tbody>
                  );
                })}
              </>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setItems((current) => [...current, createScrapSaleItem()])}
              className="rounded-full border border-emerald-200 px-4 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/20"
            >
              + Add manual line
            </button>
            <div className="text-right text-sm text-slate-600 dark:text-slate-300">
             <p className="font-semibold text-base">
                  Items total {formatCurrency(totalValue)}
                  {form.saleTotalAmount !== "" && <> • Sale total {formatCurrency(Number(form.saleTotalAmount))}</>}
                </p>
              {/* <p className="text-xs text-slate-500 dark:text-slate-400">{Number(totalQty || 0).toLocaleString("en-BD")} total quantity across {items.length} lines</p> */}
            </div>
          </div>
        </ScmDetailSection>
      </div>

      {/* BOTTOM FIXED ACTION BAR */}
      <div className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-between border-t border-slate-200 bg-white/95 px-6 py-3 shadow-lg backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Selected Quarantines: <span className="font-semibold text-slate-900 dark:text-white">{form.quarantineEntryIds.length}</span> | Lines: <span className="font-semibold text-slate-900 dark:text-white">{items.length}</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleReset}
            disabled={saving}
            className="rounded-xl border border-rose-300 px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/20"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => prefetchNavigate("/scrap-sales", { source: "action-button" })}
            disabled={saving}
            className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving || !canSubmit}
            className="rounded-xl bg-emerald-600 px-6 py-2 text-xs font-semibold text-white shadow transition hover:bg-emerald-700 focus:ring-2 focus:ring-emerald-500/50 disabled:opacity-50"
          >
            {saving ? "Saving..." : isEditMode ? "Update Sale" : "Save Sale"}
          </button>
        </div>
      </div>
    </div>
  );
}