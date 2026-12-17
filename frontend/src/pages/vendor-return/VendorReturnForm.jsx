import React, { useEffect, useMemo, useState, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  UomSelect,
} from "@/components/scm";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import GrnService from "@/services/GrnService";
import ProductService from "@/services/ProductService";
import SectorService from "@/services/SectorService";
import SectorStockService from "@/services/SectorStockService";
import VendorReturnService from "@/services/VendorReturnService";
import VendorService from "@/services/VendorService";
import { createDraftItem } from "@/helpers/draftItemKeys";
import {
  normalizeUomFromApi,
  resolveDefaultUomId,
  resolveUomConversionFactor,
} from "@/utils/uomUtils";
import { resolveProductUnitCostFromCatalog } from "@/utils/scmProduct";
import { getCompanyIdFromSector } from "@/utils/scmLocation";
import { toDateOnly, todayDate } from "@/utils/dateOnly";
import {
  filterSectorOptionsByAccess,
  sectorLabel,
} from "@/utils/scmSectorAccess";
import {
  buildGrnLineFilter,
  dedupeSectorProducts,
  filterGrnRawItems,
  resolveGrnVendorId,
} from "@/utils/vendorReturnGrnUtils";
import VendorReturnStockNotice from "@/components/scm/VendorReturnStockNotice";
import {
  ALLOCATION_MODE,
  batchAvailableBase,
  expandLine,
  lineBaseQty,
  planAllocation,
} from "@/utils/vendorReturnAllocation";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";
import ScmSearchableSelect from "@/components/scm/ScmSearchableSelect";
import useSidebar from "@/hooks/useSidebar";

const grnService = new GrnService();
const productService = new ProductService();
const sectorService = new SectorService();
const sectorStockService = new SectorStockService();
const vendorReturnService = new VendorReturnService();
const vendorService = new VendorService();

const emptyItem = {
  id: null,
  productId: "",
  quantity: 1,
  uomId: "",
  uomName: "",
  // conversionFactor: how many base (stock) units make up 1 selected UOM unit.
  conversionFactor: 1,
  // unitPrice: price per the currently selected UOM (what's shown/edited on screen).
  unitPrice: 0,
  // baseUnitPrice: price per base (stock) UOM, sourced from the GRN. Kept
  // around so unitPrice can be recomputed whenever the UOM selection changes.
  baseUnitPrice: 0,
  batchNo: "",
  lotNo: "",
  defectDescription: "",
  allocationMode: "",
};

const createVendorReturnItem = (overrides = {}) =>
  createDraftItem(emptyItem, overrides, {
    prefix: "vendor-return-item",
    stableFields: ["id"],
  });

function today() {
  return todayDate();
}

// A GRN counts as invoiced when the parent (or the chunk) carries the flag.
// Invoiced GRNs: stock out + vendor ledger credit. Not invoiced: stock out only.
function isGrnInvoiced(grn = {}) {
  return Boolean(
    grn.isInvoiced ||
      grn.invoicedInvoiceId ||
      grn.raw?.isInvoiced ||
      grn.raw?.invoicedInvoiceId,
  );
}

function formatGrnOption(grn = {}) {
  const preview = grn.previewItem || grn.items?.[0] || {};

  const details = [
    isGrnInvoiced(grn) ? "🟢 INVOICED" : "🟠 NOT INVOICED",
    grn.code || grn.grnNo,
    grn.vendorName,
    preview.categoryName ? `Cat: ${preview.categoryName}` : "", // Shows Category text
    preview.productName,
    preview.batchNo ? `Batch: ${preview.batchNo}` : "No Batch", // Shows Batch text
    grn.grnDate ? toDateOnly(grn.grnDate, "DD/MM/YYYY") : "",
  ];

  return details.filter(Boolean).join(" - ");
}

export default function VendorReturnForm() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const isEditMode = Boolean(id);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Masters cached from backend
  const [sectors, setSectors] = useState([]);
  const [allVendors, setAllVendors] = useState([]);
  const [sectorProducts, setSectorProducts] = useState([]);
  // Products that were received on GRNs in this sector (even if current
  // sector stock is zero) so the product search never hides them.
  const [grnProducts, setGrnProducts] = useState([]);

  // Dynamic lists filtered downstream
  const [filteredGrns, setFilteredGrns] = useState([]);
  const [sectorBatchOptions, setSectorBatchOptions] = useState([]);
  const [sectorLotOptions, setSectorLotOptions] = useState([]);

  // Search Step State Machine
  const [searchCriteria, setSearchCriteria] = useState(""); // "", "product", "lot", "batch"
  const [criteriaValue, setCriteriaValue] = useState("");

  // Union of sector-stock products and products seen on this sector's GRNs.
  const productOptions = useMemo(() => {
    const merged = new Map();
    [...sectorProducts, ...grnProducts].forEach((p) => {
      const key = String(p.id);
      if (!merged.has(key)) {
        merged.set(key, {
          value: p.id,
          label: p.productName || p.name || `Product #${p.id}`,
        });
      }
    });
    return Array.from(merged.values()).sort((a, b) =>
      String(a.label).localeCompare(String(b.label)),
    );
  }, [sectorProducts, grnProducts]);

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canSubmit = authorizationService.canRender(
    isEditMode
      ? [permissions.vendorReturn.update]
      : [permissions.vendorReturn.create],
    user?.permissions || [],
  );


  const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  // Default the sidebar to collapsed
  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [form, setForm] = useState({
    companyId: "",
    companyName: "",
    sectorId: "",
    vendorId: "",
    grnId: "",
    returnDate: today(),
    returnReason: "quality_issue",
    expectedResolution: "replacement",
    description: "",
    remarks: "",
  });
  const [items, setItems] = useState([createVendorReturnItem()]);

  const isSuperAdmin = Boolean(
    user?.is_super_admin ||
      user?.isSuperAdmin ||
      []
        .concat(user?.roles || user?.role || [])
        .some((r) => /^super[\s_-]?admin$/i.test(String(r?.name ?? r))),
  );
  const canAutoReturn =
    isSuperAdmin ||
    authorizationService.canRender(
      [permissions.vendorReturn.autoReturn],
      user?.permissions || [],
    );
  const [stockRowsByProduct, setStockRowsByProduct] = useState({});

  const productIdsKey = [
    ...new Set(items.map((i) => i.productId).filter(Boolean)),
  ]
    .sort()
    .join(",");

  useEffect(() => {
    if (!form.sectorId || !productIdsKey) return undefined;
    let active = true;
    (async () => {
      const entries = await Promise.all(
        productIdsKey.split(",").map(async (pid) => {
          try {
            const rows = await vendorReturnService.getStockAvailability({
              sectorId: Number(form.sectorId),
              productId: Number(pid),
              vendorId: form.vendorId ? Number(form.vendorId) : undefined,
              returnReason: form.returnReason,
            });
            return [pid, rows];
          } catch (err) {
            console.error("Stock availability failed", err);
            return [pid, []];
          }
        }),
      );
      if (active) setStockRowsByProduct(Object.fromEntries(entries));
    })();
    return () => {
      active = false;
    };
  }, [form.sectorId, form.vendorId, form.returnReason, productIdsKey]);

  const getLineStock = (item) => {
    const rows = stockRowsByProduct[String(item.productId)];
    if (!rows || !item.batchNo)
      return { plan: null, availableInUom: null, factor: 1 };
    const factor = Number(item.conversionFactor || 1) || 1;
    const availBase = batchAvailableBase(rows, item.batchNo);
    return {
      factor,
      availableInUom: availBase === null ? null : availBase / factor,
      plan: planAllocation({
        requiredBase: lineBaseQty(item),
        rows,
        batchNo: item.batchNo,
      }),
    };
  };

  const applyAllocation = (index, mode) => {
    const item = items[index];
    const { plan } = getLineStock(item);
    const chosen = mode === "any" ? plan?.autoPlan : plan?.vendorPlan;
    if (!chosen?.fulfilled) return false;
    setItems((curr) =>
      curr.flatMap((it, i) =>
        i === index ? expandLine(it, chosen, createVendorReturnItem) : [it],
      ),
    );
    toast.info(`Return split across ${chosen.lines.length} batch(es).`);
    return true;
  };

  const resolveSectorCompanyName = (sectorId) => {
    const match = sectors.find(
      (sector) => String(sector.id || sector.value) === String(sectorId),
    );
    const record = match?.raw || match;

    return (
      record?.company?.nameEn ||
      record?.company?.name ||
      record?.companyName ||
      ""
    );
  };

  const loadSectorProducts = async (sectorId) => {
    if (!sectorId) {
      setSectorProducts([]);
      return;
    }

    try {
      const response = await sectorStockService.getProducts(sectorId, {
        limit: 10000,
      });
      setSectorProducts(dedupeSectorProducts(response?.items || []));
    } catch (err) {
      console.error("Failed to load sector products for vendor return:", err);
      setSectorProducts([]);
      toast.error("Failed to load products for the selected sector.");
    }
  };

  const loadSectorBatchLotOptions = async (sectorId) => {
    if (!sectorId) {
      setSectorBatchOptions([]);
      setSectorLotOptions([]);
      setGrnProducts([]);
      return;
    }

    try {
      const response = await grnService.getAll({
        sectorId,
        limit: 1000,
        withItems: true,
      });
      const grnList = response?.items || response?.data || [];

      const batchSet = new Set();
      const lotSet = new Set();
      const productMap = new Map();

      grnList.forEach((grn) => {
        const rawItems = grn.items?.length
          ? grn.items
          : grn.grnItems?.length
            ? grn.grnItems
            : grn.chunks?.length
              ? grn.chunks.flatMap((chunk) => chunk.items || [])
              : [];

        rawItems.forEach((item) => {
          if (item.batchNo) batchSet.add(item.batchNo);
          if (item.lotNo) lotSet.add(item.lotNo);

          const pid = item.productId ?? item.product?.id;
          if (pid && !productMap.has(String(pid))) {
            productMap.set(String(pid), {
              id: pid,
              productName:
                item.productName ||
                item.product?.productName ||
                item.product?.name,
              unitId: item.product?.unitId ?? item.uomId,
              uomId: item.uomId ?? item.product?.unitId,
              uomName: item.uomName,
            });
          }
        });
      });

      setGrnProducts(Array.from(productMap.values()));

      setSectorBatchOptions(
        Array.from(batchSet).map((batchNo) => ({
          value: batchNo,
          label: batchNo,
        })),
      );
      setSectorLotOptions(
        Array.from(lotSet).map((lotNo) => ({ value: lotNo, label: lotNo })),
      );
    } catch (err) {
      console.error("Failed to load batch/lot options for vendor return:", err);
      setSectorBatchOptions([]);
      setSectorLotOptions([]);
    }
  };

  // Initial Master Data Sync
  useEffect(() => {
    let active = true;
    async function initForm() {
      setLoading(true);
      try {
        const [sectorList, vendorListResponse, existingRecord] =
          await Promise.all([
            sectorService.getSectorFilterList(),
            vendorService.getSelector({
              // approval_status: "approved",
              status: "active",
              limit: 1000,
            }),
            isEditMode ? vendorReturnService.getOne(id) : Promise.resolve(null),
          ]);

        if (!active) return;

        const normalizedSectors = sectorService.normalizeList(sectorList);
        setSectors(normalizedSectors);
        setAllVendors(
          vendorService.normalizeList(
            vendorListResponse?.data || vendorListResponse,
          ),
        );

        if (existingRecord) {
          const sectorId = existingRecord.sectorId || "";
          const sectorMatch = normalizedSectors.find(
            (sector) => String(sector.id || sector.value) === String(sectorId),
          );
          const sectorRecord = sectorMatch?.raw || sectorMatch;

          setForm({
            companyId: existingRecord.companyId || "",
            companyName:
              sectorRecord?.company?.nameEn ||
              sectorRecord?.company?.name ||
              sectorRecord?.companyName ||
              "",
            sectorId,
            vendorId: existingRecord.vendorId || "",
            grnId: existingRecord.grnId || "",
            returnDate: existingRecord.returnDate || today(),
            returnReason: existingRecord.returnReason || "quality_issue",
            expectedResolution:
              existingRecord.expectedResolution || "replacement",
            description: existingRecord.description || "",
            remarks: existingRecord.remarks || "",
          });
          setItems(
            existingRecord.items?.length
              ? existingRecord.items.map((item) =>
                  createVendorReturnItem({ ...item }),
                )
              : [createVendorReturnItem()],
          );

          if (sectorId) {
            await loadSectorProducts(sectorId);
            await loadSectorBatchLotOptions(sectorId);
          }

          // Pre-populate historical editing path GRN
          if (existingRecord.grnId) {
            const currentGrn = await grnService
              .getOne(existingRecord.grnId)
              .catch(() => null);
            if (currentGrn) setFilteredGrns([currentGrn]);
          }
        }
      } catch (err) {
        setError("Failed to resolve baseline context parameters.");
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    initForm();
    return () => {
      active = false;
    };
  }, [id, isEditMode]);

  const updateForm = (key, value) =>
    setForm((curr) => ({ ...curr, [key]: value }));
  const updateItem = (index, key, value) =>
    setItems((curr) =>
      curr.map((item, idx) =>
        idx === index ? { ...item, [key]: value } : item,
      ),
    );

  const handleProductChange = async (index, productId) => {
    if (!productId) {
      setItems((curr) =>
        curr.map((item, idx) =>
          idx === index
            ? {
                ...item,
                productId: "",
                uomId: "",
                uomName: "",
                conversionFactor: 1,
                baseUnitPrice: 0,
                unitPrice: 0,
                batchNo: "",
                lotNo: "",
              }
            : item,
        ),
      );
      return;
    }

    const selectedProduct =
      sectorProducts.find((prod) => String(prod.id) === String(productId)) ||
      grnProducts.find((prod) => String(prod.id) === String(productId));
    const normalizedUom = normalizeUomFromApi(selectedProduct || {});
    const baseUnitPrice = await resolveProductUnitCostFromCatalog(
      selectedProduct,
      productId,
      productService,
    );

    setItems((curr) =>
      curr.map((item, idx) =>
        idx === index
          ? {
              ...item,
              productId,
              uomId:
                normalizedUom.uomId ||
                resolveDefaultUomId(selectedProduct || {}),
              uomName: normalizedUom.uomName,
              conversionFactor: 1,
              baseUnitPrice,
              unitPrice: baseUnitPrice,
            }
          : item,
      ),
    );
  };

  // Resolve the return UOM for a line and rescale unit price off the
  // GRN's base (stock) UOM price, mirroring how Stock Issue resolves
  // its conversion factor when the UOM changes.
  const updateLineUom = async (index, value, option) => {
    const currentItem = items[index];
    const productId = currentItem?.productId;

    let conversionFactor = 1;

    if (option?.conversionFactor) {
      conversionFactor = Number(option.conversionFactor) || 1;
    } else if (productId && value) {
      try {
        const options = await productService.getUnitOptions(productId, {
          usage: "return",
          vendorId: form.vendorId || undefined,
        });
        conversionFactor = resolveUomConversionFactor(
          value,
          options,
          currentItem,
        );
      } catch (err) {
        console.error(
          "Failed to resolve vendor return UOM conversion factor:",
          err,
        );
      }
    }

    setItems((curr) =>
      curr.map((item, idx) => {
        if (idx !== index) return item;

        const baseUnitPrice = Number(item.baseUnitPrice || 0);

        return {
          ...item,
          uomId: value,
          uomName: option?.label || item.uomName,
          conversionFactor,
          // Rescale displayed unit price: price per selected UOM = price
          // per base UOM * (base units contained in 1 selected UOM unit).
          unitPrice: baseUnitPrice
            ? Number((baseUnitPrice * conversionFactor).toFixed(4))
            : item.unitPrice,
        };
      }),
    );
  };

  // Deriving client layout metrics
  const derivedCompanyId = useMemo(
    () => getCompanyIdFromSector(sectors, form.sectorId),
    [form.sectorId, sectors],
  );

  useEffect(() => {
    if (derivedCompanyId && derivedCompanyId !== String(form.companyId || "")) {
      updateForm("companyId", derivedCompanyId);
    }
  }, [derivedCompanyId, form.companyId]);

  // Handle Sector Updates
  const handleSectorChange = async (sectorId) => {
    setForm((curr) => ({
      ...curr,
      sectorId,
      companyName: resolveSectorCompanyName(sectorId),
      vendorId: "",
      grnId: "",
    }));
    setSearchCriteria("");
    setCriteriaValue("");
    setFilteredGrns([]);
    setItems([createVendorReturnItem()]);
    await loadSectorProducts(sectorId);
    await loadSectorBatchLotOptions(sectorId);
  };

  const getActiveGrnFilterContext = (
    criteriaType = searchCriteria,
    value = criteriaValue,
  ) =>
    buildGrnLineFilter({ searchCriteria: criteriaType, criteriaValue: value });

  // Triggered whenever Sector + Choice criteria shifts inside the viewport
  const handleCriteriaSearch = async (criteriaType, value) => {
    setCriteriaValue(value);
    if (!value || !form.sectorId) return;

    setForm((curr) => ({ ...curr, grnId: "" }));
    setItems([createVendorReturnItem()]);

    try {
      const lookupParams = {
        sectorId: form.sectorId,
        limit: 1000,
        withItems: true,
      };

      if (criteriaType === "product") lookupParams.productId = value;
      if (criteriaType === "lot") lookupParams.lotNo = value;
      if (criteriaType === "batch") lookupParams.batchNo = value;

      const matchingGrnsResponse = await grnService.getAll(lookupParams);
      const grnList =
        matchingGrnsResponse?.items || matchingGrnsResponse?.data || [];

      setFilteredGrns(grnList);

      if (grnList.length > 0) {
        const associatedVendorId = resolveGrnVendorId(grnList[0]);
        const vendorExists = allVendors.some(
          (v) => String(v.id) === String(associatedVendorId),
        );
        if (associatedVendorId && vendorExists) {
          setForm((curr) => ({
            ...curr,
            vendorId: associatedVendorId,
            grnId: "",
          }));
        }
      } else {
        toast.info("No GRNs found for this sector and search criteria.");
      }
    } catch (err) {
      toast.error("Failed to look up GRNs for the selected criteria.");
      console.error(err);
    }
  };

  const handleVendorChange = async (vendorId) => {
    updateForm("vendorId", vendorId);
    updateForm("grnId", "");
    setItems([createVendorReturnItem()]);

    if (!vendorId) {
      setFilteredGrns([]);
      return;
    }

    try {
      const lookupParams = {
        sectorId: form.sectorId,
        vendorId,
        limit: 1000,
        withItems: true,
      };

      if (searchCriteria === "product" && criteriaValue) {
        lookupParams.productId = criteriaValue;
      } else if (searchCriteria === "lot" && criteriaValue) {
        lookupParams.lotNo = criteriaValue;
      } else if (searchCriteria === "batch" && criteriaValue) {
        lookupParams.batchNo = criteriaValue;
      }

      const response = await grnService.getAll(lookupParams);
      setFilteredGrns(response?.items || response?.data || []);
    } catch (err) {
      console.error("Error refreshing vendor linked GRNs", err);
      toast.error("Failed to load GRNs for the selected vendor.");
    }
  };

  const handleGrnChange = async (grnId) => {
    updateForm("grnId", grnId);
    if (!grnId) {
      setItems([createVendorReturnItem()]);
      return;
    }
    await fetchAndPopulateGrnItems(grnId, getActiveGrnFilterContext());
  };

  const fetchAndPopulateGrnItems = async (grnId, filterContext = null) => {
    try {
      const selectedGrn = await grnService.getOne(grnId);
      if (!selectedGrn) return;

      const associatedVendorId = resolveGrnVendorId(selectedGrn);
      if (associatedVendorId) {
        setForm((curr) => ({
          ...curr,
          // vendorId: String(associatedVendorId),
          vendorId: associatedVendorId,
        }));
      }

      let rawItems = [];
      if (selectedGrn.items?.length) rawItems = selectedGrn.items;
      else if (selectedGrn.grnItems?.length) rawItems = selectedGrn.grnItems;
      else if (selectedGrn.chunks?.length) {
        rawItems = selectedGrn.chunks.flatMap((chunk) => chunk.items || []);
      }

      const activeFilter = filterContext || getActiveGrnFilterContext();
      const filteredItems = filterGrnRawItems(rawItems, activeFilter);

      if (activeFilter && filteredItems.length === 0) {
        toast.warning("No GRN lines matched the selected product or code.");
        setItems([createVendorReturnItem()]);
        return;
      }

      const mapped = filteredItems.map((item) => {
        const normalizedUom = normalizeUomFromApi(item);
        const baseUnitPrice = Number(item.unitPrice || 0);
        const uomId = normalizedUom.uomId || resolveDefaultUomId(item);
        const batchFallback = searchCriteria === "batch" ? criteriaValue : "";

        return createVendorReturnItem({
          id: null,
          productId: String(item.productId || item.product?.id || ""),
          productName: item.productName || item.product?.productName || "",
          categoryName:
            item.categoryName || item.product?.categoryName || "N/A",
          quantity: item.acceptedQty || item.receivedQty || item.quantity || 1,
          uomId,
          uomName: normalizedUom.uomName,
          conversionFactor: normalizedUom.conversionFactor || 1,
          baseUnitPrice,
          unitPrice: baseUnitPrice,
          batchNo: item.batchNo || batchFallback,
          lotNo: item.lotNo || (searchCriteria === "lot" ? criteriaValue : ""),
          defectDescription: "",
        });
      });

      setItems(mapped.length ? mapped : [createVendorReturnItem()]);
    } catch (err) {
      toast.error("Failed to parse remote item array specifications.");
    }
  };

  // Stage A, client-side: the create/edit Sector dropdown only offers
  // sectors this user manages (admin/super admin bypass sees the full
  // list). `sectors` itself stays unfiltered so company-name/lookup logic
  // elsewhere (e.g. resolving an existing record's sector on edit) keeps
  // working even if that sector falls outside the user's managed set.
  const accessibleSectors = useMemo(
    () => filterSectorOptionsByAccess(sectors, user),
    [sectors, user],
  );

  const sectorOptions = accessibleSectors.map((sector) => ({
    value: sector.id,
    label: sectorLabel(sector),
    name: sector.name || sector.salesPointName,
    storeType: sector.storeType,
  }));

  async function handleSubmit() {
    if (!canSubmit) return;

    let workingItems = items;
    for (let i = 0; i < workingItems.length; i += 1) {
      const item = workingItems[i];
      if (!item.batchNo) continue;
      const { plan } = getLineStock(item);
      if (!plan || plan.isCovered) continue;
      if (plan.vendorPlan.fulfilled) {
        workingItems = workingItems.flatMap((it, idx) =>
          idx === i
            ? expandLine(it, plan.vendorPlan, createVendorReturnItem)
            : [it],
        );
      } else if (item.allocationMode !== ALLOCATION_MODE.ANY) {
        toast.error(
          `Line ${i + 1}: not enough stock. ${canAutoReturn ? "Use Auto return." : "Ask for Auto Return permission."}`,
        );
        return;
      }
    }
    const hasAutoReturn = workingItems.some(
      (it) => it.allocationMode === ALLOCATION_MODE.ANY,
    );

    const validItems = workingItems
      .map((item) => {
        const quantity = Number(item.quantity);
        const conversionFactor = Number(item.conversionFactor || 1);

        return {
          ...item,
          productId: Number(item.productId),
          quantity,
          uomId: item.uomId ? Number(item.uomId) : null,
          conversionFactor,
          // Base (stock) quantity this return line represents, so the
          // backend can post it against stock without re-deriving factors.
          baseQuantity: Number.isFinite(quantity)
            ? Number((quantity * conversionFactor).toFixed(4))
            : 0,
          unitPrice: Number(item.unitPrice || 0),
          baseUnitPrice: Number(item.baseUnitPrice || 0),
        };
      })
      .filter((item) => item.productId && item.quantity > 0);

    if (
      !form.sectorId ||
      !form.vendorId ||
      !form.returnDate ||
      !form.returnReason
    ) {
      toast.error(
        "Sector, vendor, return date, and reason are explicit criteria.",
      );
      return;
    }

    if (validItems.length === 0) {
      toast.error("Please insert a valid line item configuration.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        sectorId: Number(form.sectorId),
        vendorId: Number(form.vendorId),
        grnId: form.grnId ? Number(form.grnId) : null,
        returnDate: form.returnDate,
        returnReason: form.returnReason,
        expectedResolution: form.expectedResolution || null,
        description: form.description || null,
        remarks: form.remarks || null,
        items: validItems,
        autoReturn: hasAutoReturn,
      };

      if (isEditMode) {
        await vendorReturnService.update(id, payload);
      } else {
        await vendorReturnService.create(payload);
      }

      toast.success("Vendor return created successfully.");
      prefetchNavigate(`/vendor-returns`, { source: "workflow-action" });
    } catch (saveError) {
      toast.error("Failed to create vendor return.");
    } finally {
      setSaving(false);
    }
  }

  const handleResetForm = () => {
    setForm({
      companyId: "",
      companyName: "",
      sectorId: "",
      vendorId: "",
      grnId: "",
      returnDate: today(),
      returnReason: "quality_issue",
      expectedResolution: "replacement",
      description: "",
      remarks: "",
    });
    setItems([createVendorReturnItem()]);
    setSearchCriteria("");
    setCriteriaValue("");
    setFilteredGrns([]);
    setSectorProducts([]);
    setSectorBatchOptions([]);
    setSectorLotOptions([]);
  };

  if (loading) {
    return (
      <div className="p-10 text-center text-sm text-slate-500">
        Loading structured flow parameters...
      </div>
    );
  }

  return (
    <div>
      <ScmPageHeader
        title={
          isEditMode ? "Modify Vendor Return" : "New Vendor Return Form Layout"
        }
        backLink="/vendor-returns"
      />

      {/* STEP 1: Core Target Sector Scope */}
      <ScmDetailSection title="1. Sector Mapping Context" className="mb-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Sector Context *
            <div className="mt-1 flex items-center gap-2">
              <div className="flex-1">
                <ScmSearchableSelect
                  options={sectorOptions}
                  value={form.sectorId}
                  onChange={(value) => handleSectorChange(value)}
                  placeholder="Select sector context"
                  formatOptionLabel={(option) => (
                    <div className="flex items-center justify-between">
                      <span className="text-sm">{option.name}</span>
                      <span
                        className={`rounded px-2 py-0.5 text-xs text-white ${
                          option.storeType === "Main Store"
                            ? "bg-orange-500"
                            : "bg-green-500"
                        }`}
                      >
                        {option.storeType || "N/A"}
                      </span>
                    </div>
                  )}
                />
              </div>
              {/* <button
                type="button"
                onClick={() => handleSectorChange("")}
                disabled={!form.sectorId}
                className="mt-0 shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Reset
              </button> */}
            </div>
          </label>

          <label className="text-sm font-medium">
            Company Name
            <input
              value={form.companyName || "Auto-detected  Company Name"}
              disabled
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
        </div>
      </ScmDetailSection>

      {/* STEP 2: Conditional Search Strategy Routing */}
      {form.sectorId && (
        <ScmDetailSection
          title="2. Item Return Discovery Method"
          className="mb-6"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">
              Search By:
              <div className="mt-1">
                <ScmSearchableSelect
                  options={[
                    { value: "product", label: "By Product" },
                    { value: "lot", label: "By Lot No" },
                    { value: "batch", label: "By Batch Serial" },
                  ]}
                  value={searchCriteria}
                  onChange={(value) => {
                    setSearchCriteria(value);
                    setCriteriaValue("");
                  }}
                  placeholder="-- Select --"
                />
              </div>
            </label>

            {searchCriteria === "product" && (
              <label className="text-sm font-medium">
                Select Product:
                <div className="mt-1">
                  <ScmSearchableSelect
                    options={productOptions}
                    value={criteriaValue}
                    onChange={(value) => handleCriteriaSearch("product", value)}
                    placeholder="Select product"
                  />
                </div>
              </label>
            )}

            {searchCriteria === "lot" && (
              <label className="text-sm font-medium">
                Select Lot No:
                <div className="mt-1">
                  <ScmSearchableSelect
                    options={sectorLotOptions}
                    value={criteriaValue}
                    onChange={(value) => handleCriteriaSearch("lot", value)}
                    placeholder="Select lot no"
                    noOptionsMessage={() => "No lot numbers found"}
                  />
                </div>
              </label>
            )}

            {searchCriteria === "batch" && (
              <label className="text-sm font-medium">
                Select Batch Serial:
                <div className="mt-1">
                  <ScmSearchableSelect
                    options={sectorBatchOptions}
                    value={criteriaValue}
                    onChange={(value) => handleCriteriaSearch("batch", value)}
                    placeholder="Select batch serial"
                    noOptionsMessage={() => "No batch numbers found"}
                  />
                </div>
              </label>
            )}
          </div>
        </ScmDetailSection>
      )}

      {/* STEP 3: Vendor Selection & GRN Links Cascading Window */}
      {form.sectorId && (
        <ScmDetailSection
          title="3. Linked Supplier Processing Channels"
          className="mb-6"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">
              Vendor *
              <div className="mt-1">
                <ScmSearchableSelect
                  options={allVendors.map((v) => ({
                    value: v.id,
                    label: v.display_name || v.name,
                  }))}
                  value={form.vendorId}
                  onChange={(value) => handleVendorChange(value)}
                  placeholder="Select vendor"
                />
              </div>
            </label>

            <label className="text-sm font-medium">
              GRN Reference Link
              <div className="mt-1">
                <ScmSearchableSelect
                  options={filteredGrns.map((grn) => ({
                    value: grn.id,
                    label: formatGrnOption(grn),
                  }))}
                  value={form.grnId}
                  onChange={(value) => handleGrnChange(value)}
                  placeholder="-- Select GRN --"
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                  🟢 Invoiced – stock out + vendor ledger update
                </span>
                <span className="rounded-full bg-orange-100 px-2 py-0.5 font-semibold text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                  🟠 Not invoiced – stock out only
                </span>
              </div>
              {form.grnId &&
                (() => {
                  const selected = filteredGrns.find(
                    (g) => String(g.id) === String(form.grnId),
                  );
                  if (!selected) return null;
                  const invoiced = isGrnInvoiced(selected);
                  return (
                    <div
                      className={`mt-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                        invoiced
                          ? "border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200"
                          : "border-orange-400 bg-orange-50 text-orange-800 dark:bg-orange-900/30 dark:text-orange-200"
                      }`}
                    >
                      {invoiced
                        ? "This GRN is invoiced. Approving this return will deduct stock and credit the vendor ledger."
                        : "This GRN is not invoiced. Approving this return will only deduct stock."}
                    </div>
                  );
                })()}
            </label>
          </div>
        </ScmDetailSection>
      )}

      {/* STEP 4: Standard Workflow Context Meta Data and Input Form Tables */}
      <ScmDetailSection
        title="4. Core Return Details & Dynamic Line Items"
        className="mb-6"
      >
        <div className="mb-6 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Return Date *
            <DatePicker
              value={form.returnDate || ""}
              onChange={(dateStr) => updateForm("returnDate", dateStr)}
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Return Reason *
            <div className="mt-1">
              <ScmSearchableSelect
                options={[
                  { value: "quality_issue", label: "Quality Issue" },
                  { value: "defective", label: "Defective" },
                  { value: "damaged", label: "Damaged" },
                  { value: "wrong_item", label: "Wrong Item" },
                  { value: "excess_quantity", label: "Excess Quantity" },
                  { value: "warranty_claim", label: "Warranty Claim" },
                  { value: "other", label: "Other" },
                ]}
                value={form.returnReason}
                onChange={(value) => updateForm("returnReason", value)}
                isClearable={false}
                placeholder="Select return reason"
              />
            </div>
          </label>
        </div>

        {/* Dynamic Entry Line Item Node List Array */}
        <div className="overflow-x-auto">
          <table className="min-w-full table-fixed border-collapse border border-slate-200 text-sm dark:border-slate-700">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <th className="w-12 border border-gray-300 px-3 py-2 text-center">
                  #
                </th>

                {/* Wider Product column */}
                <th className="w-[28%] border border-gray-300 px-3 py-2 text-center">
                  Product Name
                </th>

                <th className="w-44 border border-gray-300 px-3 py-2 text-center">
                  QTY
                </th>

                <th className="w-28 border border-gray-300 px-3 py-2 text-center">
                  UOM
                </th>

                <th className="w-32 border border-gray-300 px-3 py-2 text-center">
                  Unit Cost
                </th>

                <th className="w-[18%] border border-gray-300 px-3 py-2 text-center">
                  Batch Serial
                </th>
                <th className="w-28 border border-gray-300 px-3 py-2 text-center">
                  In Stock
                </th>

                {/* Smaller Defect column */}
                <th className="w-24 border border-gray-300 px-3 py-2 text-center">
                  Defect Notes
                </th>

                <th className="w-16 border border-gray-300 px-3 py-2 text-center">
                  Remove
                </th>
              </tr>
            </thead>

            <tbody>
              {items.map((item, index) => (
                <tr
                  key={item.clientKey || index}
                  className="border-b border-slate-100 dark:border-slate-700"
                >
                  <td className="border border-gray-300 px-3 py-2 text-slate-500">
                    {index + 1}
                  </td>
                  <td className="border border-gray-300 px-3 py-2 text-center">
                    {form.grnId ? (
                      <input
                        type="text"
                        value={item.productName || ""}
                        disabled
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-100 p-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                      />
                    ) : (
                      <ScmSearchableSelect
                        options={productOptions}
                        value={item.productId}
                        onChange={(value) => handleProductChange(index, value)}
                        placeholder="Select item asset catalog"
                        isClearable={true}
                      />
                    )}
                  </td>
                  <td className="border border-gray-300 px-3 py-2 text-center">
                    <input
                      type="number"
                      value={item.quantity}
                      onChange={(e) =>
                        updateItem(index, "quantity", e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    />
                    {(() => {
                      const s = getLineStock(item);
                      return (
                        <VendorReturnStockNotice
                          uomName={item.uomName}
                          factor={s.factor}
                          availableInBatch={s.availableInUom}
                          plan={s.plan}
                          canAutoReturn={canAutoReturn}
                          autoReturnApplied={
                            item.allocationMode === ALLOCATION_MODE.ANY
                          }
                          onApplyVendor={() => applyAllocation(index, "vendor")}
                          onApplyAuto={() => applyAllocation(index, "any")}
                        />
                      );
                    })()}
                  </td>
                  <td className="border border-gray-300 px-3 py-2 text-center">
                    <UomSelect
                      value={item.uomId}
                      onChange={(value, option) =>
                        updateLineUom(index, value, option)
                      }
                      productId={item.productId}
                      usage="return"
                      vendorId={form.vendorId}
                    />
                  </td>
                  <td className="border border-gray-300 px-3 py-2 text-center">
                    <input
                      type="number"
                      value={item.unitPrice}
                      onChange={(e) =>
                        updateItem(index, "unitPrice", e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    />
                    {item.conversionFactor > 1 && item.baseUnitPrice ? (
                      <span className="mt-1 block text-[10px] text-slate-500">
                        ≈ {item.baseUnitPrice} / base unit
                      </span>
                    ) : null}
                  </td>
                  <td className="border border-gray-300 px-3 py-2 text-center">
                    <ScmSearchableSelect
                      options={
                        item.batchNo &&
                        !sectorBatchOptions.some(
                          (opt) => String(opt.value) === String(item.batchNo),
                        )
                          ? [
                              { value: item.batchNo, label: item.batchNo },
                              ...sectorBatchOptions,
                            ]
                          : sectorBatchOptions
                      }
                      value={item.batchNo || ""}
                      onChange={(value) => updateItem(index, "batchNo", value)}
                      placeholder="Select batch"
                      noOptionsMessage={() => "No batch numbers found"}
                    />
                  </td>
                  <td className="border border-gray-300 px-3 py-2 text-center">
                    {(() => {
                      const s = getLineStock(item);
                      if (s.availableInUom === null)
                        return <span className="text-slate-400">-</span>;
                      const short = Number(item.quantity) > s.availableInUom;
                      return (
                        <span
                          className={
                            short
                              ? "font-semibold text-rose-600"
                              : "font-semibold text-emerald-600"
                          }
                        >
                          {Number(s.availableInUom.toFixed(4))} {item.uomName}
                        </span>
                      );
                    })()}
                  </td>
                  <td className="border border-gray-300 px-3 py-2 text-center">
                    <input
                      type="text"
                      value={item.defectDescription || ""}
                      onChange={(e) =>
                        updateItem(index, "defectDescription", e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    />
                  </td>
                  <td className="border border-gray-300 px-3 py-2 text-center">
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setItems((curr) =>
                            curr.filter(
                              (entry) => entry.clientKey !== item.clientKey,
                            ),
                          )
                        }
                        className="font-bold text-rose-500 hover:text-rose-700"
                      >
                        X
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ScmDetailSection>

      <div className="flex gap-3">
        <ScmActionButton
          label={saving ? "Processing Commit..." : "Save Record"}
          variant="primary"
          onClick={handleSubmit}
          disabled={saving}
        />
        <ScmActionButton
          label="Reset"
          variant="danger"
          onClick={handleResetForm}
          disabled={saving}
        />
      </div>
    </div>
  );
}
