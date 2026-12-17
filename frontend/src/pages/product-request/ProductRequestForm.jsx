import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  ScmPageSkeleton,
  UomSelect,
} from "@/components/scm";
import { normalizeUomFromApi, resolveDefaultUomId } from "@/utils/uomUtils";
import { toDateOnly } from "@/utils/dateOnly";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import {
  InputField,
  LabelField,
  SearchableSelect,
} from "@/components/ui/FromField";
import Icon from "@/components/ui/Icon";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import ProductRequestService from "@/services/ProductRequestService";
import ProductService from "@/services/ProductService";
import useScmRowLevelAccess from "@/hooks/useScmRowLevelAccess";
import { filterSectorOptionsByAccess, resolveAccessibleSectorIdSet, sectorIdIsAllowed } from "@/utils/scmSectorAccess";
import { sectorCodeOf, sectorLabel } from "@/services/SectorService";
import { createDraftItem } from "@/helpers/draftItemKeys";
import {
  getCompanyIdFromSector,
  getSectorCompanyId,
} from "@/utils/scmLocation";
import { formatProductDisplayName } from "@/utils/scmProduct";
import { toast } from "react-toastify";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";
import ProductRequestItemImageCell from "@/pages/product-request/components/ProductRequestItemImageCell";
import ImagePreviewModal from "@/pages/product-request/components/ImagePreviewModal";
import {
  prepareProductRequestImage,
  PRODUCT_REQUEST_MAX_IMAGES,
  validateProductRequestImageFile,
} from "@/utils/prepareProductRequestImage";

const priorityOptions = [
  { label: "Low", value: "low" },
  { label: "Medium", value: "medium" },
  { label: "High", value: "high" },
  { label: "Urgent", value: "urgent" },
];

const requestTypeOptions = [
  { label: "Consumption", value: "consumption" },
  { label: "Production", value: "production" },
  { label: "Repair", value: "repair" },
  { label: "Capex", value: "capex" },
  { label: "Maintenance", value: "maintenance" },
  { label: "Project", value: "project" },
  { label: "Vehicle Maintenance", value: "vehicle_maintenance" },
  { label: "Transport", value: "transport" },
  { label: "Other", value: "other" },
];

const VEHICLE_REQUEST_TYPES = ["vehicle_maintenance", "transport"];

const emptyItem = {
  productId: "",
  departmentId: "",
  requestedQty: "",
  uomId: "",
  estimatedUnitPrice: "",
  remarks: "",
  withSample: false,
  // images: [],
  multiImage: [],
  multiImageUrls: [],
  imageFiles: [],
  imagePreviewUrls: [],
};

// function revokeItemImagePreview(item) {
//   if (item?.imagePreviewUrl?.startsWith?.("blob:")) {
//     URL.revokeObjectURL(item.imagePreviewUrl);
//   }
// }

function revokeItemImagePreview(item) {
  if (Array.isArray(item?.imagePreviewUrls)) {
    item.imagePreviewUrls.forEach((url) => {
      if (url?.startsWith?.("blob:")) {
        URL.revokeObjectURL(url);
      }
    });
  }
}

const createProductRequestItem = (overrides = {}) =>
  createDraftItem(emptyItem, overrides, {
    prefix: "product-request-item",
    stableFields: ["id"],
  });

const emptyForm = {
  requestNo: "",
  requestType: "consumption",
  companyId: "",
  sectorId: "",
  toSectorId: "",
  projectId: "",
  vehicleId: "",
  requiredDate: "",
  priority: "medium",
  reason: "",
  justification: "",
};

const EMPTY_REQUEST_BRIEF_WORKSPACE = {
  filters: {
    companies: [],
    sectors: [],
    departments: [],
    projects: [],
    units: [],
    categories: [],
    subCategories: [],
  },
};

function getScopedIds(records = [], accessType) {
  return new Set(
    records
      .filter((record) => record?.accessType === accessType)
      .map((record) => Number(record?.accessId))
      .filter((value) => Number.isFinite(value)),
  );
}

function filterOptionsByScope(options = [], allowedIds) {
  if (!allowedIds.size) {
    return options;
  }

  return options.filter((option) => allowedIds.has(Number(option.value)));
}

function toSelectOption(record = {}, labelKeys = []) {
  const id = record?.id ?? record?.value;
  const labelKey = labelKeys.find((key) => record?.[key]);
  const label = labelKey
    ? record[labelKey]
    : record?.label || record?.name || record?.id;

  return {
    ...record,
    value: id === undefined || id === null ? "" : String(id), // ✅ FIXED
    label: label === undefined || label === null ? "" : String(label),
  };
}
function renderSectorOptionLabel(option = {}) {
  return (
    <div className="flex items-center gap-2">
      <span>{option.sectorName}</span>
      <span
        className={`rounded px-2 py-[2px] text-[10px] font-semibold ${
          option.isMainStore
            ? "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300"
            : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
        }`}
      >
        {option.storeType}
      </span>
    </div>
  );
}

function getProductLabel(product) {
  return formatProductDisplayName(product);
}


// Same secret-product rule used by BOM:
// - normal product => always show the normal name
// - secret product + access OFF => show secretCode
// - secret product + permitted access ON => show the real productName
function secretAwareProductName(
  product,
  fallbackName,
  canViewSecretName,
  revealSecretNames,
) {
  if (!product?.isSecretCode) {
    return fallbackName || product?.productName || product?.name || "Unknown Product";
  }

  if (canViewSecretName && revealSecretNames) {
    return product?.productName || product?.name || fallbackName || "Unknown Product";
  }

  return product?.secretCode || "Secret-coded product";
}

function stripProductCode(name = "", code = "") {
  if (!name || !code) {
    return String(name || "").trim();
  }

  const escapedCode = String(code).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return String(name)
    .replace(new RegExp(`^${escapedCode}\\s*[-–—]?\\s*`, "i"), "")
    .trim();
}

function getProductOptionParts(
  product = {},
  canViewSecretName = false,
  revealSecretNames = false,
) {
  const category = product?.category?.name || product?.categoryName || "";
  const subCategory =
    product?.subCategory?.subCategoryName ||
    product?.subCategory?.name ||
    product?.subCategoryName ||
    "";
  const code =
    product?.productId ||
    product?.sku ||
    product?.productCode ||
    product?.code ||
    "";
  const visibleName = secretAwareProductName(
    product,
    product?.productName || product?.name || "",
    canViewSecretName,
    revealSecretNames,
  );
  const itemName = stripProductCode(visibleName, code);

  return {
    itemName: String(itemName || "").trim(),
    code: String(code || "").trim(),
    category: String(category || "").trim(),
    subCategory: String(subCategory || "").trim(),
  };
}

// Plain-text label, e.g. "AC pump(P260106)-Cooling & AC System-AC pump"
// Used for search matching and as a fallback when no custom renderer applies.
function getProductDropdownLabel(
  product = {},
  canViewSecretName = false,
  revealSecretNames = false,
) {
  const { itemName, code, category, subCategory } = getProductOptionParts(
    product,
    canViewSecretName,
    revealSecretNames,
  );
  const namePart = code ? `${itemName}(${code})` : itemName;
  const parts = [namePart, category, subCategory].filter(Boolean);

  return (
    parts.join("-") ||
    secretAwareProductName(
      product,
      getProductLabel(product),
      canViewSecretName,
      revealSecretNames,
    )
  );
}

// Rich label for the dropdown option/selected value:
// **Name(Id)** in bold/colored, followed by -category-subcategory in a
// smaller, non-bold, muted style.
function renderProductOptionLabel(
  option = {},
  canViewSecretName = false,
  revealSecretNames = false,
) {
  const product = option?.raw || option;
  const { itemName, code, category, subCategory } = getProductOptionParts(
    product,
    canViewSecretName,
    revealSecretNames,
  );
  const meta = [category, subCategory].filter(Boolean).join("-");

  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1">
      <span className="font-bold text-orange-600 dark:text-orange-400">
        {itemName}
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

// Rich, colorful label for the "available" format:
// Category → SubCategory → Item Name · ShortName, each segment bold and
// color-coded so the pieces are easy to scan at a glance.
function renderProductAvailableLabel(
  product = {},
  canViewSecretName = false,
  revealSecretNames = false,
) {
  const { itemName, category, subCategory } = getProductOptionParts(
    product,
    canViewSecretName,
    revealSecretNames,
  );
  const shortName = String(product?.shortName || "").trim();
  const baseNameNormalized = String(itemName || "").trim().toLowerCase();
  const secretNameVisible =
    !product?.isSecretCode || (canViewSecretName && revealSecretNames);
  const showShortName =
    secretNameVisible &&
    shortName &&
    shortName.toLowerCase() !== baseNameNormalized;

  const arrow = (
    <span className="text-slate-400 dark:text-slate-500">→</span>
  );

  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      {category ? (
        <span className="font-bold text-sky-600 dark:text-sky-400">
          {category}
        </span>
      ) : null}
      {category && subCategory ? arrow : null}
      {subCategory ? (
        <span className="font-bold text-purple-600 dark:text-purple-400">
          {subCategory}
        </span>
      ) : null}
      {(category || subCategory) && itemName ? arrow : null}
      {itemName ? (
        <span className="font-bold text-orange-600 dark:text-orange-400">
          {itemName}
        </span>
      ) : null}
      {showShortName ? (
        <span className="font-bold text-emerald-600 dark:text-emerald-400">
          · {shortName}
        </span>
      ) : null}
      {!category && !subCategory && !itemName ? (
        <span className="font-bold text-slate-500 dark:text-slate-400">-</span>
      ) : null}
    </span>
  );
}

function getProductCategoryId(product) {
  const rawCategoryId = product?.categoryId ?? product?.category?.id ?? null;
  const categoryId = Number(rawCategoryId);

  return Number.isFinite(categoryId) ? categoryId : null;
}

function getProductSubCategoryId(product) {
  const raw = product?.subCategoryId ?? product?.subCategory?.id ?? null;
  const subCategoryId = Number(raw);

  return Number.isFinite(subCategoryId) ? subCategoryId : null;
}

function getProductCategoryKey(product) {
  const categoryId = getProductCategoryId(product);
  return categoryId === null ? "uncategorized" : String(categoryId);
}

function getProductCategoryLabel(product) {
  const categoryId = getProductCategoryId(product);
  return (
    product?.category?.name ||
    (categoryId === null ? "Uncategorized" : `Category #${categoryId}`)
  );
}

function getSelectedProductCategorySummaries(
  items = [],
  productLookup = new Map(),
  excludeIndex = null,
) {
  const seen = new Set();

  return items.reduce((summaries, item, index) => {
    if ((excludeIndex !== null && index === excludeIndex) || !item?.productId) {
      return summaries;
    }

    const product = productLookup.get(String(item.productId));

    if (!product) {
      return summaries;
    }

    const key = getProductCategoryKey(product);

    if (seen.has(key)) {
      return summaries;
    }

    seen.add(key);
    summaries.push({
      key,
      id: getProductCategoryId(product),
      label: getProductCategoryLabel(product),
    });

    return summaries;
  }, []);
}

function getUnitName(product) {
  const unit = product?.unit;
  if (typeof unit === "object" && unit !== null) return unit.name || "";
  return product?.unitName || unit || "";
}

function getUnitPrice(product) {
  return Number(
    product?.basePrice ||
      product?.averagePurchasePrice ||
      product?.lastPurchasePrice ||
      0,
  );
}

function getCompanyLabel(company) {
  return (
    company?.nameEn || company?.nameBn || company?.name || company?.id || ""
  );
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

function formatDate(value) {
  return toDateOnly(value);
}

function formatStatus(value) {
  return String(value || "draft").replace(/_/g, " ");
}

function mergeProductCollections(currentRecords = [], incomingRecords = []) {
  const nextById = new Map(
    currentRecords
      .filter((record) => record?.id)
      .map((record) => [String(record.id), record]),
  );

  incomingRecords.forEach((record) => {
    if (!record?.id) {
      return;
    }

    nextById.set(String(record.id), {
      ...nextById.get(String(record.id)),
      ...record,
    });
  });

  return Array.from(nextById.values());
}

export default function ProductRequestForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const isEdit = Boolean(id);
  const {
    records,
    status: rowAccessStatus,
    isAdminBypass,
  } = useScmRowLevelAccess();
  const [formData, setFormData] = useState(emptyForm);
  const [items, setItems] = useState([createProductRequestItem()]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const [activeItemIndex, setActiveItemIndex] = useState(0);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // const [previewImageUrl, setPreviewImageUrl] = useState("");
  // const [previewData, setPreviewData] = useState({ url: "", index: null });
  const [previewData, setPreviewData] = useState({ urls: [], index: null });
  const [requestBriefWorkspace, setRequestBriefWorkspace] = useState(
    EMPTY_REQUEST_BRIEF_WORKSPACE,
  );
  const [requestBriefLoading, setRequestBriefLoading] = useState(true);
  const [requestBriefError, setRequestBriefError] = useState("");
  const [productStocks, setProductStocks] = useState([]);
  const [lowStockProducts, setLowStockProducts] = useState([]);
  const [requestedProductRows, setRequestedProductRows] = useState([]);
  const [productRecords, setProductRecords] = useState([]);
  const [productSelectorLoading, setProductSelectorLoading] = useState(false);
  const [productSelectorError, setProductSelectorError] = useState("");
  const [productSelectorHint, setProductSelectorHint] = useState("");
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState("");
  const [requestBriefSyncing, setRequestBriefSyncing] = useState(false);
  const [insightsSyncing, setInsightsSyncing] = useState(false);

  if (!serviceRef.current) {
    serviceRef.current = new ProductRequestService();
  }

  const productRequestService = serviceRef.current;
  const productService = useMemo(() => new ProductService(), []);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.productRequest.create],
    user?.permissions || [],
  );
  const canReadPrice = authorizationService.canRender(
    [permissions.productRequest.price],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.productRequest.update],
    user?.permissions || [],
  );
  // Add `viewSecretName` under permissions.productRequest and grant it only
  // to users who are allowed to unmask secret-coded products.
  const canViewSecretName = Boolean(permissions.productRequest?.viewSecretName) &&
    authorizationService.canRender(
      [permissions.productRequest.viewSecretName],
      user?.permissions || [],
    );
  const [revealSecretNames, setRevealSecretNames] = useState(true);
  const resolveProductName = useCallback(
    (product, fallbackName) =>
      secretAwareProductName(
        product,
        fallbackName,
        canViewSecretName,
        revealSecretNames,
      ),
    [canViewSecretName, revealSecretNames],
  );
  const canAccessForm = isEdit ? canUpdate : canCreate;

 const scope = useMemo(() => {
  const enforced = rowAccessStatus === "scoped" && !isAdminBypass;
  const companyIds = enforced ? getScopedIds(records, "company") : new Set();
  const sectorIds = resolveAccessibleSectorIdSet(user, records);
  const projectIds = enforced ? getScopedIds(records, "project") : new Set();
  return { companyIds, sectorIds, projectIds, enforced };
}, [records, rowAccessStatus, isAdminBypass, user]);

  const hasCachedBriefData = useMemo(
    () => (requestBriefWorkspace.filters?.companies || []).length > 0,
    [requestBriefWorkspace.filters],
  );
  const showBriefSkeleton = requestBriefLoading && !hasCachedBriefData;

  const companyOptions = useMemo(
    () =>
      filterOptionsByScope(
        (requestBriefWorkspace.filters?.companies || []).map((company) =>
          toSelectOption(company, ["nameEn", "nameBn", "name"]),
        ),
        scope.companyIds,
      ),
    [requestBriefWorkspace.filters, scope.companyIds],
  );

  // const sectorOptions = useMemo(() => {
  //   const scopedSectors = filterOptionsByScope(
  //     (requestBriefWorkspace.filters?.sectors || []).map((sector) => {
  //       let storeType = "Store";

  //       if (sector.storeType) {
  //         storeType = sector.storeType;
  //       } else if (sector.isFarm) {
  //         storeType = "Farm";
  //       } else if (sector.isSalesPoint) {
  //         storeType = "Sales Point";
  //       } else if (sector.isMainInventory) {
  //         storeType = "Main Store";
  //       }

  //       return {
  //         value: sector.id,
  //         label: `${sector.name}-${storeType}`,
  //         companyId: sector.companyId,
  //         raw: sector,
  //       };
  //     }),
  //     scope.sectorIds,
  //   );

  //   if (!scope.companyIds.size) {
  //     return scopedSectors;
  //   }

  //   return scopedSectors.filter((sector) => {
  //     const sectorCompanyId = Number(getSectorCompanyId(sector));

  //     return (
  //       !Number.isFinite(sectorCompanyId) ||
  //       scope.companyIds.has(sectorCompanyId)
  //     );
  //   });
  // }, [requestBriefWorkspace.filters, scope.companyIds, scope.sectorIds]);

// Base list: every approved sector, shaped for the dropdowns, with NO
// user-assignment filtering applied. This is the "all sectors" source —
// used as-is (minus company scope) for To Sector, and further narrowed
// for From Sector.
const approvedSectorOptions = useMemo(() => {
  return (requestBriefWorkspace.filters?.sectors || [])
    .filter((sector) => sector.status === "approved")
    .map((sector) => {
      let storeType = "Store";
      let isMainStore = false;

      if (sector.storeType) {
        storeType = sector.storeType;

        if (sector.storeType.toLowerCase() === "main store") {
          isMainStore = true;
        }
      } else if (sector.isFarm) {
        storeType = "Farm";
      } else if (sector.isSalesPoint) {
        storeType = "Sales Point";
      } else if (sector.isMainInventory) {
        storeType = "Main Store";
        isMainStore = true;
      }

      // `Name (SectorCode)` — the code is HRM-assigned and read-only.
      const sectorCode = sectorCodeOf(sector);
      const sectorDisplayName = sectorLabel({ ...sector, name: sector.name }, sector.name ?? "");

      return {
        value: String(sector.id),
        label: `${sectorDisplayName} - ${storeType}`,
        searchLabel: `${sector.name} ${sectorCode} ${storeType}`,
        code: sectorCode,
        companyId: sector.companyId,
        raw: sector,
        isMainStore,
        storeType,
        sectorName: sector.name,
      };
    });
}, [requestBriefWorkspace.filters]);

function applyCompanyScope(sectors) {
  if (!scope.companyIds.size) {
    return sectors;
  }

  return sectors.filter((sector) => {
    const sectorCompanyId = Number(getSectorCompanyId(sector));

    return (
      !Number.isFinite(sectorCompanyId) ||
      scope.companyIds.has(sectorCompanyId)
    );
  });
}

// From Sector: only sectors assigned to this user (UserManagesSectors),
// admin/superadmin bypass to all approved sectors — same Stage A rule the
// backend applies in SectorController::getSectorFilterList().
const sectorOptions = useMemo(() => {
  const assignedSectors = filterSectorOptionsByAccess(
    approvedSectorOptions,
    user,
    records,
  );

  return applyCompanyScope(assignedSectors);
}, [approvedSectorOptions, scope.companyIds, user, records]);


  const projectOptions = useMemo(
    () =>
      filterOptionsByScope(
        (requestBriefWorkspace.filters?.projects || []).map((project) =>
          toSelectOption(project, ["projectName", "projectCode", "name"]),
        ),
        scope.projectIds,
      ),
    [requestBriefWorkspace.filters, scope.projectIds],
  );

  const departmentOptions = useMemo(
    () =>
      (requestBriefWorkspace.filters?.departments || []).map((department) =>
        toSelectOption(department, ["name"]),
      ),
    [requestBriefWorkspace.filters],
  );

  const defaultDepartmentId = useMemo(() => {
    const generalOption = departmentOptions.find(
      (option) => String(option.label || "").trim().toLowerCase() === "general",
    );

    return generalOption?.value || "";
  }, [departmentOptions]);
  const [tempFilters, setTempFilters] = useState({
    categoryId: "",
    subCategoryId: "",
  });

  const unitOptions = useMemo(() => {
    const unitNames = new Set();

    (requestBriefWorkspace.filters?.units || []).forEach((unit) => {
      const unitName = unit?.name || unit?.label;
      if (unitName) {
        unitNames.add(String(unitName));
      }
    });

    productRecords.forEach((product) => {
      const unitName = getUnitName(product);
      if (unitName) {
        unitNames.add(String(unitName));
      }
    });

    return Array.from(unitNames)
      .sort((first, second) => first.localeCompare(second))
      .map((unitName) => ({ value: unitName, label: unitName }));
  }, [productRecords, requestBriefWorkspace.filters]);

  const mergeProductRecords = useCallback((records = []) => {
    setProductRecords((currentRecords) =>
      mergeProductCollections(currentRecords, records),
    );
  }, []);

  const categoryOptions = useMemo(
    () =>
      (requestBriefWorkspace.filters?.categories || []).map((cat) => ({
        value: String(cat.id),
        label: cat.name,
      })),
    [requestBriefWorkspace.filters],
  );

  const subCategoryOptions = useMemo(() => {
    if (!tempFilters.categoryId) {
      return [];
    }

    return (requestBriefWorkspace.filters?.subCategories || [])
      .filter(
        (sub) => String(sub.categoryId) === String(tempFilters.categoryId),
      )
      .map((sub) => ({
        value: String(sub.id),
        label: sub.subCategoryName,
      }));
  }, [requestBriefWorkspace.filters, tempFilters.categoryId]);

  const productLookup = useMemo(
    () =>
      new Map(productRecords.map((product) => [String(product.id), product])),
    [productRecords],
  );
  const filteredProductOptionsByRow = useMemo(() => {
    const categoryFilter = tempFilters.categoryId
      ? Number(tempFilters.categoryId)
      : null;
    const subCategoryFilter = tempFilters.subCategoryId
      ? Number(tempFilters.subCategoryId)
      : null;

    // 1. Gather all product IDs that are already selected across all lines
    const selectedProductIds = new Set(
      items.map((item) => String(item.productId)).filter(Boolean),
    );

    return items.map((item) => {
      const rowProductId = item.productId ? String(item.productId) : "";

      return productRecords
        .filter((product) => {
          const id = String(product.id);

          // 2. Allow the product if it's already selected on THIS specific row
          if (rowProductId && id === rowProductId) {
            return true;
          }

          // 3. Exclude the product if it is selected on another row
          if (selectedProductIds.has(id)) {
            return false;
          }

          // 4. Apply Category and Subcategory filters
          if (
            tempFilters.categoryId &&
            Number.isFinite(categoryFilter) &&
            getProductCategoryId(product) !== categoryFilter
          ) {
            return false;
          }
          if (
            tempFilters.subCategoryId &&
            Number.isFinite(subCategoryFilter) &&
            getProductSubCategoryId(product) !== subCategoryFilter
          ) {
            return false;
          }
          return true;
        })
        .map((product) => ({
          value: String(product.id),
          label: getProductDropdownLabel(
            product,
            canViewSecretName,
            revealSecretNames,
          ),
          raw: product,
        }));
    });
  }, [
    items,
    productRecords,
    tempFilters.categoryId,
    tempFilters.subCategoryId,
    canViewSecretName,
    revealSecretNames,
  ]);

  const derivedCompanyId = useMemo(() => {
    // First try to get company from 'from' sector
    const fromSectorCompanyId = getCompanyIdFromSector(
      sectorOptions,
      formData.sectorId,
    );

    // Then try to get company from 'to' sector
    const toSectorCompanyId = getCompanyIdFromSector(
      sectorOptions,
      formData.toSectorId,
    );

    // Use from sector company if available, fallback to to sector, then single option
    if (fromSectorCompanyId) {
      return fromSectorCompanyId;
    }
    if (toSectorCompanyId) {
      return toSectorCompanyId;
    }

    if (companyOptions.length === 1) {
      return String(companyOptions[0].value);
    }

    return "";
  }, [companyOptions, formData.sectorId, formData.toSectorId, sectorOptions]);

  const selectedCompany = useMemo(
    () =>
      (requestBriefWorkspace.filters?.companies || []).find(
        (company) =>
          String(company.id) ===
          String(formData.companyId || derivedCompanyId || ""),
      ),
    [derivedCompanyId, formData.companyId, requestBriefWorkspace.filters],
  );

  const selectedCompanyLabel = useMemo(
    () => getCompanyLabel(selectedCompany),
    [selectedCompany],
  );

  // To Sector: all approved sectors, no user-assignment filter — this is
  // where any sector (not just ones the user manages) needs to be pickable.
  const toSectorOptions = useMemo(() => {
    const currentSectorId = formData.sectorId
      ? String(formData.sectorId)
      : null;

    return applyCompanyScope(approvedSectorOptions).filter(
      (sector) => !currentSectorId || String(sector.value) !== currentSectorId,
    );
  }, [approvedSectorOptions, scope.companyIds, formData.sectorId]);

  // Update auto-population useEffect
  useEffect(() => {
    if (requestBriefLoading) return;

    if (sectorOptions.length === 1 && !formData.sectorId) {
      setFormData((prev) => ({
        ...prev,
        sectorId: String(sectorOptions[0].value),
      }));
    }

    if (toSectorOptions.length === 1 && !formData.toSectorId) {
      setFormData((prev) => ({
        ...prev,
        toSectorId: String(toSectorOptions[0].value),
      }));
    }

    if (
      formData.requestType === "project" &&
      projectOptions.length === 1 &&
      !formData.projectId
    ) {
      setFormData((prev) => ({
        ...prev,
        projectId: String(projectOptions[0].value),
      }));
    }
  }, [
    formData.projectId,
    formData.requestType,
    formData.sectorId,
    formData.toSectorId,
    projectOptions,
    sectorOptions,
    toSectorOptions,
  ]);

  const currentItem = items[activeItemIndex] || items[0] || emptyItem;
  const selectedInsightProductId =
    currentItem?.productId ||
    items.find((item) => item.productId)?.productId ||
    "";


    useEffect(() => {
  const missingIds = [
    ...new Set(
      items
        .filter((item) => item.productId && !item.estimatedUnitPrice)
        .map((item) => String(item.productId)),
    ),
  ];

  if (!missingIds.length) return;

  let cancelled = false;

  (async () => {
    const fetched = await Promise.all(
      missingIds.map((pid) => productService.getOne(pid).catch(() => null)),
    );
    if (!cancelled) {
      mergeProductRecords(fetched.filter(Boolean));
    }
  })();

  return () => {
    cancelled = true;
  };
}, [items, mergeProductRecords, productService]);
  const selectedDepartment = useMemo(
    () =>
      (requestBriefWorkspace.filters?.departments || []).find(
        (department) =>
          String(department.id) === String(currentItem?.departmentId || ""),
      ),
    [currentItem?.departmentId, requestBriefWorkspace.filters],
  );

  const selectedProductCategories = useMemo(
    () => getSelectedProductCategorySummaries(items, productLookup),
    [items, productLookup],
  );

  const selectedRequestCategory = useMemo(
    () =>
      selectedProductCategories.length === 1
        ? selectedProductCategories[0]
        : null,
    [selectedProductCategories],
  );

  const hasMixedSelectedCategories = selectedProductCategories.length > 1;

  const selectedInsightProduct = useMemo(
    () => productLookup.get(String(selectedInsightProductId || "")) || null,
    [productLookup, selectedInsightProductId],
  );

  const hasFocusedStockContext = Boolean(
    selectedInsightProductId && formData.sectorId,
  );

  const loadRequestBriefWorkspace = useCallback(async () => {
    if (!canAccessForm) {
      setRequestBriefWorkspace(EMPTY_REQUEST_BRIEF_WORKSPACE);
      setRequestBriefError("");
      setRequestBriefLoading(false);
      return;
    }

    setRequestBriefLoading(true);
    setRequestBriefError("");

    try {
      const workspace = await productRequestService.getRequestBriefWorkspace();
      setRequestBriefWorkspace(workspace || EMPTY_REQUEST_BRIEF_WORKSPACE);
    } catch (workspaceError) {
      setRequestBriefWorkspace(EMPTY_REQUEST_BRIEF_WORKSPACE);
      setRequestBriefError(
        productRequestService.getErrorMessage(
          workspaceError,
          "Failed to load request brief workspace",
        ),
      );
    } finally {
      setRequestBriefLoading(false);
    }
  }, [canAccessForm, productRequestService]);

  const loadProductOptions = useCallback(
    async ({
      search = "",
      lineIndex = activeItemIndex,
      preload = false,
    } = {}) => {
      const trimmedSearch = String(search || "").trim();
      const currentProduct =
        productLookup.get(String(items[lineIndex]?.productId || "")) || null;
      const fallbackSearch = preload
        ? String(
            currentProduct?.productId || currentProduct?.productName || "",
          ).trim()
        : "";
      const effectiveSearch = trimmedSearch || fallbackSearch;

      // Only block on short queries when the user is actively typing a
      // search term. Opening the dropdown (preload) with nothing typed yet
      // should still load a default list of products, not bail out.
      if (!preload && effectiveSearch.length < 2) {
        setProductSelectorError("");
        return;
      }

      setProductSelectorLoading(true);
      setProductSelectorError("");
      setProductSelectorHint("");

      try {
        const { data: incomingProducts = [] } = await productService.getSelector({
          search: effectiveSearch.length >= 2 ? effectiveSearch : undefined,
          categoryId: tempFilters.categoryId || undefined,
          subCategoryId: tempFilters.subCategoryId || undefined,
          status: "approved",
          page: 1,
          limit: effectiveSearch.length >= 2 ? 100 : 500,
        });

        mergeProductRecords(incomingProducts);

        if (
          incomingProducts.length === 0 &&
          effectiveSearch.length >= 2 &&
          (tempFilters.categoryId || tempFilters.subCategoryId)
        ) {
          setProductSelectorHint(
            "No products matched these filters. Clear category filters or try a different search term. Newly approved products appear after search.",
          );
        }
      } catch (selectorError) {
        setProductSelectorError(
          productRequestService.getErrorMessage(
            selectorError,
            "Failed to load products",
          ),
        );
      } finally {
        setProductSelectorLoading(false);
      }
    },
    [
      activeItemIndex,
      items,
      mergeProductRecords,
      productLookup,
      productRequestService,
      productService,
      tempFilters.categoryId,
      tempFilters.subCategoryId,
    ],
  );

  // Re-fetch the product list whenever the Category/Sub-Category filter
  // changes. Without this, filteredProductOptionsByRow only re-filters
  // whatever was already cached in productRecords from a previous dropdown
  // open, so switching categories can silently hide products that were
  // never fetched under the new filter.
  useEffect(() => {
    if (!tempFilters.categoryId && !tempFilters.subCategoryId) {
      return;
    }
    loadProductOptions({ lineIndex: activeItemIndex, preload: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tempFilters.categoryId, tempFilters.subCategoryId]);

  const loadItemInsights = useCallback(async () => {
    if (!canAccessForm) {
      setInsightsLoading(false);
      setInsightsError("");
      setProductStocks([]);
      setLowStockProducts([]);
      setRequestedProductRows([]);
      return;
    }

    setInsightsLoading(true);
    setInsightsError("");

    try {
      const workspace = await productRequestService.getItemWorkspace({
        companyId: formData.companyId || undefined,
        sectorId: formData.sectorId || undefined,
        productId: selectedInsightProductId || undefined,
        excludeRequestId: isEdit ? id : undefined,
        recentDemandLimit: 8,
      });

      mergeProductRecords(workspace?.products || []);
      setProductStocks(workspace?.productStocks || []);
      setLowStockProducts(workspace?.lowStockProducts || []);
      setRequestedProductRows(workspace?.recentDemand?.items || []);
    } catch (insightError) {
      setInsightsError(
        productRequestService.getErrorMessage(
          insightError,
          "Failed to load item workspace",
        ),
      );
      setProductStocks([]);
      setLowStockProducts([]);
      setRequestedProductRows([]);
    } finally {
      setInsightsLoading(false);
    }
  }, [
    canAccessForm,
    formData.companyId,
    formData.sectorId,
    id,
    isEdit,
    mergeProductRecords,
    productRequestService,
    selectedInsightProductId,
  ]);

  useEffect(() => {
    loadRequestBriefWorkspace();
  }, [loadRequestBriefWorkspace]);

  // Once department options are loaded, default any still-untouched item rows
  // (new requests only) to the "General" department.
  useEffect(() => {
    if (isEdit || !defaultDepartmentId) {
      return;
    }

    setItems((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        if (!item.departmentId && !item.productId) {
          changed = true;
          return { ...item, departmentId: defaultDepartmentId };
        }
        return item;
      });

      return changed ? next : prev;
    });
  }, [defaultDepartmentId, isEdit]);

  // useEffect(() => {
  //   if (
  //     formData.sectorId &&
  //     !sectorOptions.some(
  //       (option) => String(option.value) === String(formData.sectorId),
  //     )
  //   ) {
  //     setFormData((prev) => ({ ...prev, sectorId: "" }));
  //   }
  // }, [formData.sectorId, sectorOptions]);

  // // Remove BOTH redundant / duplicated auto-population useEffect blocks
  // // and replace with this single, properly scoped hook:

  useEffect(() => {
    // Guard clause for toSectorId validation
    if (
      formData.toSectorId &&
      toSectorOptions.length > 0 &&
      !toSectorOptions.some(
        (option) => String(option.value) === String(formData.toSectorId),
      )
    ) {
      setFormData((prev) => ({ ...prev, toSectorId: "" }));
    }
  }, [formData.toSectorId, toSectorOptions]);

  useEffect(() => {
    if (
      formData.sectorId &&
      sectorOptions.length > 0 &&
      !sectorOptions.some(
        (option) => String(option.value) === String(formData.sectorId),
      )
    ) {
      setFormData((prev) => ({ ...prev, sectorId: "" }));
    }
  }, [formData.sectorId, sectorOptions]);

  useEffect(() => {
    // Guard clause for toSectorId validation
    // ONLY reset if toSectorOptions has loaded items and the ID truly doesn't exist
    if (
      formData.toSectorId &&
      toSectorOptions.length > 0 &&
      !toSectorOptions.some(
        (option) => String(option.value) === String(formData.toSectorId),
      )
    ) {
      setFormData((prev) => ({ ...prev, toSectorId: "" }));
    }
  }, [formData.toSectorId, toSectorOptions]);

  useEffect(() => {
    // Project option defaults tracking block
    if (
      formData.requestType === "project" &&
      projectOptions.length === 1 &&
      !formData.projectId
    ) {
      setFormData((prev) => ({
        ...prev,
        projectId: String(projectOptions[0].value),
      }));
    }
  }, [projectOptions, formData.projectId, formData.requestType]);

  useEffect(() => {
    if (String(formData.companyId || "") !== String(derivedCompanyId || "")) {
      setFormData((prev) => ({ ...prev, companyId: derivedCompanyId }));
    }
  }, [derivedCompanyId, formData.companyId]);

  // useEffect(() => {
  //   if (
  //     formData.sectorId &&
  //     !sectorOptions.some(
  //       (option) => String(option.value) === String(formData.sectorId),
  //     )
  //   ) {
  //     setFormData((prev) => ({ ...prev, sectorId: "" }));
  //   }
  // }, [formData.sectorId, sectorOptions]);

  useEffect(() => {
    if (activeItemIndex >= items.length) {
      setActiveItemIndex(Math.max(items.length - 1, 0));
    }
  }, [activeItemIndex, items.length]);

  useEffect(() => {
    if (!isEdit) {
      return;
    }

    let isMounted = true;

    async function loadRequest() {
      if (!canAccessForm) {
        setLoading(false);
        setError("");
        return;
      }

      setLoading(true);
      setError("");

      try {
        const record = await productRequestService.getOne(id);

        if (!isMounted) {
          return;
        }

        setFormData({
          requestNo: record.requestNo || "",
          requestType: record.requestType || "consumption",
          companyId: record.company?.id ? String(record.company.id) : "",
          sectorId: record.sector?.id ? String(record.sector.id) : "",
          toSectorId: record.toSector?.id ? String(record.toSector.id) : "",
          projectId: record.project?.id ? String(record.project.id) : "",
          vehicleId: record.vehicleId ? String(record.vehicleId) : "",
          requiredDate: record.requiredDate || "",
          priority: record.priority || "medium",
          reason: record.reason || "",
          justification: record.justification || "",
        });

        mergeProductRecords(
          (record.items || []).map((item) => item.product).filter(Boolean),
        );

        setItems(
          record.items?.length
            ? record.items.map((item) =>
                createProductRequestItem({
                  id: item.id,
                  productId: item.productId ? String(item.productId) : "",
                  departmentId: item.departmentId
                    ? String(item.departmentId)
                    : item.department?.id
                      ? String(item.department.id)
                      : "",
                  requestedQty: item.requestedQty
                    ? String(item.requestedQty)
                    : "",
                  ...normalizeUomFromApi(item),
                  estimatedUnitPrice: item.estimatedUnitPrice
                    ? String(item.estimatedUnitPrice)
                    : "",
                  remarks: item.remarks || "",
                  withSample: Boolean(item.withSample),
                  // image: item.image || "",
                  // imageUrl: item.imageUrl || "",
                  multiImage: Array.isArray(item.multiImage)
                    ? item.multiImage
                    : [],
                  multiImageUrls: Array.isArray(item.multiImageUrls)
                    ? item.multiImageUrls
                    : [],
                  imageFiles: [],
                  imagePreviewUrls: Array.isArray(item.multiImageUrls)
                    ? item.multiImageUrls
                    : [],
                }),
              )
            : [createProductRequestItem()],
        );
      } catch (err) {
        if (isMounted) {
          setError(
            productRequestService.getErrorMessage(
              err,
              "Failed to load product request",
            ),
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadRequest();

    return () => {
      isMounted = false;
    };
  }, [canAccessForm, id, isEdit, mergeProductRecords, productRequestService]);

  const totalCost = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum +
          (Number(item.requestedQty) || 0) *
            (Number(item.estimatedUnitPrice) || 0),
        0,
      ),
    [items],
  );
  const filledLineCount = items.filter((item) => item.productId).length;
  const requestCategoryLabel =
    selectedRequestCategory?.label ||
    (hasMixedSelectedCategories
      ? `${selectedProductCategories.length} categories selected`
      : "Pending first product");

  const handleChange = (event) => {
    const { name, value } = event.target;
    setError("");
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

 const handleRequestTypeChange = (value) => {
  setFormData((prev) => ({
    ...prev,
    requestType: value,
    projectId: value === "project" ? prev.projectId : "",
    sectorId: value === "project" ? "" : prev.sectorId,
    vehicleId: VEHICLE_REQUEST_TYPES.includes(value) ? prev.vehicleId : "",
  }));
};

  const handleReset = () => {
    // Clear form
    setFormData({
      ...emptyForm,
      companyId:
        companyOptions.length === 1 ? String(companyOptions[0].value) : "",
    });

    // Clear items
    items.forEach(revokeItemImagePreview);
    setItems([createProductRequestItem({ departmentId: defaultDepartmentId })]);
    setActiveItemIndex(0);

    // Clear filters
    setTempFilters({
      categoryId: "",
      subCategoryId: "",
    });

    // Clear messages
    setError("");
    setPreviewData({ urls: [], index: null });

    //  reload product list
    mergeProductRecords([]);
  };

  const handleProjectChange = (projectId) => {
    const selectedProject = projectOptions.find((p) => p.value === projectId);

    setFormData((prev) => ({
      ...prev,
      projectId,
      sectorId: "",
      toSectorId: "",
    }));
  };

const isVehicleRequest = VEHICLE_REQUEST_TYPES.includes(formData.requestType);

const [vehicleOptions, setVehicleOptions] = useState([]);
const [vehicleOptionsLoading, setVehicleOptionsLoading] = useState(false);
const [vehicleHistory, setVehicleHistory] = useState([]);
const [vehicleHistoryLoading, setVehicleHistoryLoading] = useState(false);
const [vehicleHistoryError, setVehicleHistoryError] = useState("");

// Lazily load the active vehicle list the first time a vehicle-related
// request type is chosen.
useEffect(() => {
  if (!isVehicleRequest || vehicleOptions.length || vehicleOptionsLoading) {
    return;
  }

  let isMounted = true;
  setVehicleOptionsLoading(true);

  productRequestService
    .getVehicleList()
    .then((vehicles) => {
      if (isMounted) {
        setVehicleOptions(
          vehicles.map((vehicle) =>
            toSelectOption(vehicle, ["numberPlate", "tVehicleNo"]),
          ),
        );
      }
    })
    .catch((err) => {
      if (isMounted) {
        setError(
          productRequestService.getErrorMessage(err, "Failed to load vehicle list"),
        );
      }
    })
    .finally(() => {
      if (isMounted) {
        setVehicleOptionsLoading(false);
      }
    });

  return () => {
    isMounted = false;
  };
}, [isVehicleRequest, vehicleOptions.length, productRequestService]);

// Load the selected vehicle's recent maintenance history.
useEffect(() => {
  if (!formData.vehicleId) {
    setVehicleHistory([]);
    setVehicleHistoryError("");
    return;
  }

  let isMounted = true;
  setVehicleHistoryLoading(true);
  setVehicleHistoryError("");

  productRequestService
    .getVehicleHistory(formData.vehicleId)
    .then((history) => {
      if (isMounted) {
        setVehicleHistory(history);
      }
    })
    .catch((err) => {
      if (isMounted) {
        setVehicleHistory([]);
        setVehicleHistoryError(
          productRequestService.getErrorMessage(
            err,
            "Failed to load vehicle maintenance history",
          ),
        );
      }
    })
    .finally(() => {
      if (isMounted) {
        setVehicleHistoryLoading(false);
      }
    });

  return () => {
    isMounted = false;
  };
}, [formData.vehicleId, productRequestService]);


const handleItemChange = (index, field, value) => {
  setActiveItemIndex(index);
  setError("");

  setItems((prev) => {
    const next = [...prev];
    const current = { ...next[index], [field]: value };

    if (field === "productId") {
      const product = productLookup.get(String(value)) || null;

      current.uomId = value ? resolveDefaultUomId(product) : "";
      current.uomName = value ? getUnitName(product) : "";
      current.estimatedUnitPrice = value
        ? String(getUnitPrice(product) || "")
        : "";
    }

    next[index] = current;
    return next;
  });
};

  // const handleItemImageChange = (index, { imageFile, imagePreviewUrl }) => {
  //   setItems((prev) => {
  //     const next = [...prev];
  //     const current = { ...next[index] };

  //     revokeItemImagePreview(current);

  //     next[index] = {
  //       ...current,
  //       imageFile: imageFile || null,
  //       imagePreviewUrl: imagePreviewUrl || "",
  //       image: "",
  //       imageUrl: "",
  //     };
  //     return next;
  //   });
  // };

  // ✅ Replace handleItemImageChange to upload right after state updates
  const handleItemImageChange = (index, imageData) => {
    const validation = validateProductRequestImageFile(imageData.imageFile);
    if (!validation.ok) {
      if (imageData.imagePreviewUrl?.startsWith?.("blob:")) {
        URL.revokeObjectURL(imageData.imagePreviewUrl);
      }
      toast.error(validation.message);
      return;
    }

    let accepted = false;
    setItems((prev) => {
      const next = [...prev];
      const current = { ...next[index] };
      const existingCount = Math.max(
        current.multiImage?.length || 0,
        current.multiImageUrls?.length || 0,
        current.imagePreviewUrls?.length || 0,
      );
      if (existingCount >= PRODUCT_REQUEST_MAX_IMAGES) {
        return prev;
      }
      accepted = true;
      current.imageFiles = [...(current.imageFiles || []), imageData.imageFile];
      current.imagePreviewUrls = [
        ...(current.imagePreviewUrls || []),
        imageData.imagePreviewUrl,
      ];
      next[index] = current;
      return next;
    });

    if (!accepted) {
      if (imageData.imagePreviewUrl?.startsWith?.("blob:")) {
        URL.revokeObjectURL(imageData.imagePreviewUrl);
      }
      toast.error(`Maximum ${PRODUCT_REQUEST_MAX_IMAGES} images per line.`);
      return;
    }

    // Upload immediately using the file directly — don't rely on stale items state
    enqueueItemImageUpload(index, imageData.imageFile, imageData.imagePreviewUrl);
  };

  const itemImageUploadQueuesRef = useRef({});

  const removeFailedImagePreview = (index, file, previewUrl) => {
    setItems((prev) => {
      const next = [...prev];
      const current = { ...next[index] };
      current.imageFiles = (current.imageFiles || []).filter((f) => f !== file);
      const previewIndex = (current.imagePreviewUrls || []).findIndex(
        (url) => url === previewUrl,
      );
      if (previewIndex >= 0) {
        const url = current.imagePreviewUrls[previewIndex];
        if (url?.startsWith?.("blob:")) {
          URL.revokeObjectURL(url);
        }
        current.imagePreviewUrls = current.imagePreviewUrls.filter(
          (_, i) => i !== previewIndex,
        );
      }
      next[index] = current;
      return next;
    });
  };

  const uploadSingleImage = async (index, file, previewUrl) => {
    try {
      const prepared = await prepareProductRequestImage(file);
      const response = await productRequestService.uploadItemImage([prepared]);
      const { paths, imageUrls } = response;

      setItems((prev) => {
        const next = [...prev];
        next[index] = {
          ...next[index],
          multiImage: [...(next[index].multiImage || []), ...paths],
          multiImageUrls: [
            ...(next[index].multiImageUrls || []),
            ...imageUrls,
          ],
          imageFiles: (next[index].imageFiles || []).filter((f) => f !== file),
        };
        return next;
      });

      toast.success("Image uploaded.");
    } catch (err) {
      toast.error(
        productRequestService.getErrorMessage(err, "Failed to upload image."),
      );
      removeFailedImagePreview(index, file, previewUrl);
    }
  };

  const enqueueItemImageUpload = (index, file, previewUrl) => {
    const key = String(index);
    const previous = itemImageUploadQueuesRef.current[key] || Promise.resolve();
    itemImageUploadQueuesRef.current[key] = previous
      .catch(() => {})
      .then(() => uploadSingleImage(index, file, previewUrl));
  };
  const handleItemImageRemove = (index, imageIndex) => {
    setItems((prev) => {
      const next = [...prev];
      const current = { ...next[index] };
      const previewUrl = current.imagePreviewUrls?.[imageIndex];
      if (previewUrl?.startsWith?.("blob:")) URL.revokeObjectURL(previewUrl);

      current.imagePreviewUrls = current.imagePreviewUrls.filter(
        (_, i) => i !== imageIndex,
      );
      current.imageFiles = current.imageFiles.filter(
        (_, i) => i !== imageIndex,
      );
      current.multiImageUrls = (current.multiImageUrls || []).filter(
        (_, i) => i !== imageIndex,
      );
      current.multiImage = (current.multiImage || []).filter(
        (_, i) => i !== imageIndex,
      );
      next[index] = current;
      return next;
    });
  };

  //   const handleUploadImage = async (index) => {
  //     const item = items[index];
  //     if (!item || !item.imageFiles || item.imageFiles.length === 0) return;

  //     setError("");
  //     const formDataPayload = new FormData();

  //     // Append your image array to mirror the 'multiImage.*' Laravel validation rules
  //     item.imageFiles.forEach((file) => {
  //       formDataPayload.append("multiImage[]", file);
  //     });

  //     try {
  //       const response = await ProductRequestService.uploadImage(formData);

  //     if (response?.data) {
  //       setItems((prevItems) =>
  //         prevItems.map((item, idx) =>
  //           idx === index
  //             ? {
  //                 ...item,
  //                 multiImage: response.data.paths,
  //                 multiImageUrls: response.data.imageUrls
  //               }
  //             : item
  //         )
  //       );
  //     }
  //   } catch (error) {
  //     toast.error("Failed to upload image");
  //   }
  // };

  // const handleUploadImage = async (index) => {
  //   const item = items[index];
  //   if (!item || !item.imageFiles || item.imageFiles.length === 0) return;

  //   setError("");

  //   const formDataPayload = new FormData();

  //   // Append files as multiImage[]
  //   item.imageFiles.forEach((file) => {
  //     formDataPayload.append("multiImage[]", file);
  //   });

  //   try {
  //     const response = await productRequestService.uploadItemImage(formDataPayload);

  //     // ✅ SAFE NORMALIZATION (fixes your error)
  //     const data = response?.data?.data || response?.data || response || {};

  //     const paths = Array.isArray(data.paths) ? data.paths : [];
  //     const imageUrls = Array.isArray(data.imageUrls) ? data.imageUrls : [];

  //     if (!paths.length && !imageUrls.length) {
  //       throw new Error("Invalid upload response: missing paths/imageUrls");
  //     }

  //     setItems((prev) => {
  //       const next = [...prev];

  //       next[index] = {
  //         ...next[index],
  //         images: [...(next[index].images || []), ...paths],
  //         imageUrls: [...(next[index].imageUrls || []), ...imageUrls],
  //         imageFiles: [],
  //       };

  //       return next;
  //     });

  //     toast.success("Images uploaded successfully.");
  //   } catch (err) {
  //     toast.error(
  //       productRequestService.getErrorMessage(err, "Failed to upload images.")
  //     );
  //   }
  // };

  //  const handleUploadImage = async (index) => {
  //   const item = items[index];
  //   if (!item || !item.imageFiles || item.imageFiles.length === 0) return;

  //   setError("");
  //   const formDataPayload = new FormData();

  //   // Append your image array to mirror the 'multiImage.*' Laravel validation rules
  //   item.imageFiles.forEach((file) => {
  //     formDataPayload.append("multiImage[]", file);
  //   });

  //   try {
  //     const response = await productRequestService.uploadItemImage(formDataPayload);

  //     // Response array extracts paths and imageUrls from your endpoint
  //     const { paths, imageUrls } = response;

  //     setItems((prev) => {
  //       const next = [...prev];
  //       next[index] = {
  //   ...next[index],
  //   multiImage: [...(next[index].multiImage || []), ...paths],
  //   multiImageUrls: [...(next[index].multiImageUrls || []), ...imageUrls],
  //   imageFiles: [],
  // };
  //       return next;
  //     });

  //     toast.success("Images uploaded successfully.");
  //   } catch (err) {
  //     toast.error(productRequestService.getErrorMessage(err, "Failed to upload images."));
  //   }
  // };

  //   const handleFileChange = async (index, e) => {
  //     const files = Array.from(e.target.files);
  //     if (files.length === 0) return;

  //     const formData = new FormData();
  //     files.forEach((file) => {
  //       formData.append("multiImage[]", file);
  //     });

  //     try {
  //       const res = await uploadItemImage(formData).unwrap();

  //       // Correctly map the backend response keys to match what update/store expectations
  //       const updatedItems = [...items];

  //       // Store relative paths for database persistence
  //       updatedItems[index].multiImage = [
  //         ...(updatedItems[index].multiImage || []),
  //         ...res.data.paths,
  //       ];

  //       // Store full absolute URLs for immediate client UI preview
  //       updatedItems[index].multiImageUrls = [
  //         ...(updatedItems[index].multiImageUrls || []),
  //         ...res.data.imageUrls,
  //       ];

  //       setItems(updatedItems);
  //       toast.success("Images uploaded successfully");
  //     } catch (err) {
  //       toast.error(err?.data?.message || "Image upload failed");
  //     }
  //   };

  useEffect(() => {
    return () => {
      itemsRef.current.forEach(revokeItemImagePreview);
    };
  }, []);

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      createProductRequestItem({ departmentId: defaultDepartmentId }),
    ]);
    setActiveItemIndex(items.length);
  };

  const removeItem = (index) => {
    if (items.length === 1) {
      return;
    }

    revokeItemImagePreview(items[index]);

    setItems((prev) =>
      prev.filter((entry) => entry.clientKey !== items[index]?.clientKey),
    );
    setActiveItemIndex((prev) =>
      Math.max(0, prev > index ? prev - 1 : prev === index ? index - 1 : prev),
    );
  };

  useEffect(() => {
    loadItemInsights();
  }, [
    formData.companyId,
    formData.sectorId,
    id,
    isEdit,
    selectedInsightProductId,
    loadItemInsights,
  ]);

  const syncFoundationSections = async () => {
    if (!canAccessForm) {
      return;
    }

    setRequestBriefSyncing(true);

    try {
      await loadRequestBriefWorkspace();
    } finally {
      setRequestBriefSyncing(false);
    }
  };

  const syncInsightsSection = async () => {
    if (!canAccessForm) {
      return;
    }

    setInsightsSyncing(true);
    setInsightsError("");

    try {
      await loadItemInsights();
    } catch (insightError) {
      setInsightsError(
        productRequestService.getErrorMessage(
          insightError,
          "Failed to refresh item workspace",
        ),
      );
    } finally {
      setInsightsSyncing(false);
    }
  };

  const selectedProductAvailableQty = useMemo(
    () =>
      productStocks.reduce(
        (sum, row) => sum + Number(row.availableQty || 0),
        0,
      ),
    [productStocks],
  );

  const selectedProductReservedQty = useMemo(
    () =>
      productStocks.reduce((sum, row) => sum + Number(row.reservedQty || 0), 0),
    [productStocks],
  );

  //   const handleSubmit = async (event) => {
  //     event.preventDefault();

  //     if (!canAccessForm) {
  //       setError(
  //         isEdit
  //           ? "You do not have permission to update product requests."
  //           : "You do not have permission to create product requests.",
  //       );
  //       return;
  //     }

  //     // ✅ FIXED: Validate sectors FIRST (outside items loop)
  //     if (formData.requestType !== "project" && !formData.sectorId) {
  //       setError("From sector is required");
  //       toast.error("From sector is required");
  //       return;
  //     }

  //     if (formData.requestType !== "project" && !formData.toSectorId) {
  //       setError("To sector is required");
  //       toast.error("To sector is required");
  //       return;
  //     }

  //     // ✅ FIXED: Validate items (moved sector validation OUT of this loop)
  //  const currentItems = itemsRef.current;

  // for (let i = 0; i < currentItems.length; i++) {
  //   const item = currentItems[i];

  //       if (!item.departmentId?.trim()) {
  //         setError(`Department is required for item ${i + 1}`);
  //         toast.error(`Department is required for item ${i + 1}`);
  //         return;
  //       }

  //       if (!item.productId) {
  //         setError(`Product is required for item ${i + 1}`);
  //         toast.error(`Product is required for item ${i + 1}`);
  //         return;
  //       }

  //       if (!item.requestedQty || Number(item.requestedQty) <= 0) {
  //         setError(`Valid quantity is required for item ${i + 1}`);
  //         toast.error(`Valid quantity is required for item ${i + 1}`);
  //         return;
  //       }
  //     }

  //     setSaving(true);
  //     setError("");

  //     try {
  //       const itemsForSave = [];

  //       for (let i = 0; i < items.length; i++) {
  //         const item = items[i];
  //         // let imagePath = item.image?.trim() || null;

  //         // if (item.imageFile) {
  //         //   try {
  //         //     const result = await productRequestService.uploadItemImage(
  //         //       item.imageFile,
  //         //     );
  //         //     imagePath = result.path || null;

  //         let multiImage = Array.isArray(item.multiImage) ? [...item.multiImage] : [];

  // if (item.imageFiles?.length) {
  //   try {
  //     const result = await productRequestService.uploadItemImage(item.imageFiles);
  //     multiImage = [...multiImage, ...(result.paths || [])];
  //   } catch (uploadError) {
  //     const errorMessage = productRequestService.getErrorMessage(
  //       uploadError,
  //       `Failed to upload image for item ${i + 1}`,
  //     );
  //     setError(errorMessage);
  //     toast.error(errorMessage);
  //     setSaving(false);
  //     return;
  //   }
  // }

  // itemsForSave.push({ ...item, multiImage });
  //       }

  //       // ✅ DEBUG: Log form data before processing
  //       console.log("=== FORM SUBMISSION DEBUG ===");
  //       console.log(
  //         "formData.sectorId:",
  //         formData.sectorId,
  //         typeof formData.sectorId,
  //       );
  //       console.log(
  //         "formData.toSectorId:",
  //         formData.toSectorId,
  //         typeof formData.toSectorId,
  //       );
  //       console.log("requestType:", formData.requestType);

  //       const payload = {
  //         ...formData,
  //         departmentId: Number(itemsForSave[0]?.departmentId),
  //         // ✅ FIXED: Safe conversion with proper null handling
  //         sectorId: formData.sectorId ? Number(formData.sectorId) : null,

  //         toSectorId: formData.toSectorId ? Number(formData.toSectorId) : null,

  //         projectId: formData.projectId ? Number(formData.projectId) : null,
  //         items: itemsForSave
  //           .map((item) => ({
  //             productId: Number(item.productId),
  //             departmentId: Number(item.departmentId),
  //             requestedQty: Number(item.requestedQty),
  //             uomId: item.uomId ? Number(item.uomId) : null,
  //             estimatedUnitPrice: Number(item.estimatedUnitPrice) || 0,
  //             remarks: item.remarks?.trim() || null,
  //             // image: item.image?.trim() || null,
  //             multiImage: Array.isArray(item.multiImage)
  //               ? item.multiImage.filter(Boolean).map((img) => img.trim())
  //               : [],
  //           }))
  //           .filter((item) => item.productId && item.departmentId), // Remove empty items
  //       };

  //       // ✅ DEBUG: Log final payload
  //       console.log("Final payload:", payload);
  //       console.log("sectorId in payload:", payload.sectorId);
  //       console.log("toSectorId in payload:", payload.toSectorId);

  //       const record = isEdit
  //         ? await productRequestService.update(id, payload)
  //         : await productRequestService.create(payload);

  //       items.forEach(revokeItemImagePreview);

  //       toast.success(
  //         isEdit ? "Product request updated" : "Product request created",
  //       );
  //       prefetchNavigate(`/product-requests`, { source: "workflow-action" });
  //     } catch (err) {
  //       console.error("Submit error:", err); // ✅ DEBUG
  //       const errorMessage = productRequestService.getErrorMessage(
  //         err,
  //         "Failed to save product request",
  //       );
  //       setError(errorMessage);
  //       toast.error(errorMessage);
  //     } finally {
  //       setSaving(false);
  //     }
  //   };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!canAccessForm) {
      setError(
        isEdit
          ? "You do not have permission to update product requests."
          : "You do not have permission to create product requests.",
      );
      return;
    }

    if (formData.requestType !== "project" && !formData.sectorId) {
      setError("From sector is required");
      toast.error("From sector is required");
      return;
    }

    if (formData.requestType !== "project" && !formData.toSectorId) {
      setError("To sector is required");
      toast.error("To sector is required");
      return;
    }

    // ✅ Read from ref ONCE at the top — always current, never stale
    const currentItems = itemsRef.current;

    for (let i = 0; i < currentItems.length; i++) {
      const item = currentItems[i];

      if (!item.departmentId?.trim()) {
        setError(`Department is required for item ${i + 1}`);
        toast.error(`Department is required for item ${i + 1}`);
        return;
      }

      if (!item.productId) {
        setError(`Product is required for item ${i + 1}`);
        toast.error(`Product is required for item ${i + 1}`);
        return;
      }

      if (!item.requestedQty || Number(item.requestedQty) <= 0) {
        setError(`Valid quantity is required for item ${i + 1}`);
        toast.error(`Valid quantity is required for item ${i + 1}`);
        return;
      }
    }

    setSaving(true);
    setError("");

    try {
      const itemsForSave = [];

      // ✅ Use currentItems — not stale `items` closure
      for (let i = 0; i < currentItems.length; i++) {
        const item = currentItems[i];

        let multiImage = Array.isArray(item.multiImage)
          ? [...item.multiImage]
          : [];

        // Fallback: upload any files that weren't uploaded immediately
        if (item.imageFiles?.length) {
          try {
            const remainingSlots = Math.max(
              0,
              PRODUCT_REQUEST_MAX_IMAGES - multiImage.length,
            );
            const filesToUpload = item.imageFiles.slice(0, remainingSlots);
            for (const rawFile of filesToUpload) {
              const prepared = await prepareProductRequestImage(rawFile);
              const result = await productRequestService.uploadItemImage([
                prepared,
              ]);
              multiImage = [...multiImage, ...(result.paths || [])];
            }
          } catch (uploadError) {
            const errorMessage = productRequestService.getErrorMessage(
              uploadError,
              `Failed to upload image for item ${i + 1}`,
            );
            setError(errorMessage);
            toast.error(errorMessage);
            setSaving(false);
            return;
          }
        }

        itemsForSave.push({ ...item, multiImage });
      }

      const payload = {
        ...formData,
        departmentId: Number(itemsForSave[0]?.departmentId),
        sectorId: formData.sectorId ? Number(formData.sectorId) : null,
        toSectorId: formData.toSectorId ? Number(formData.toSectorId) : null,
        projectId: formData.projectId ? Number(formData.projectId) : null,
        items: itemsForSave
          .map((item) => ({
            productId: Number(item.productId),
            departmentId: Number(item.departmentId),
            requestedQty: Number(item.requestedQty),
            uomId: item.uomId ? Number(item.uomId) : null,
            estimatedUnitPrice: Number(item.estimatedUnitPrice) || 0,
            remarks: item.remarks?.trim() || null,
            withSample: Boolean(item.withSample),
            multiImage: Array.isArray(item.multiImage)
              ? item.multiImage.filter(Boolean).map((img) => img.trim())
              : [],
          }))
          .filter((item) => item.productId && item.departmentId),
      };

      const record = isEdit
        ? await productRequestService.update(id, payload)
        : await productRequestService.create(payload);

      // ✅ Use currentItems for cleanup too
      currentItems.forEach(revokeItemImagePreview);

      toast.success(
        isEdit ? "Product request updated" : "Product request created",
      );
      prefetchNavigate(`/product-requests`, { source: "workflow-action" });
    } catch (err) {
      const errorMessage = productRequestService.getErrorMessage(
        err,
        "Failed to save product request",
      );
      setError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 pb-8">
      {!canAccessForm && (
        <div className="mb-4">
          <ScmAccessScopeNotice
            title="Product request action not allowed"
            message={
              isEdit
                ? "This account does not have product-request update permission, so the draft form is unavailable."
                : "This account does not have product-request create permission, so the draft form is unavailable."
            }
          />
        </div>
      )}

      <ScmPageHeader
        title={
          isEdit
            ? `Edit ${formData.requestNo || "Product Request"}`
            : "New Product Request"
        }
        subtitle="Create or update a live demand entry"
        backLink="/product-requests"
      >
        {canViewSecretName && (
          <ScmActionButton
            icon={revealSecretNames ? "heroicons:eye-slash" : "heroicons:eye"}
            label={revealSecretNames ? "Hide Secret Names" : "Reveal Secret Names"}
            variant="secondary"
            onClick={() => setRevealSecretNames((prev) => !prev)}
          />
        )}
      </ScmPageHeader>

      {(error || requestBriefError) && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error || requestBriefError}
        </div>
      )}

      {showBriefSkeleton ? (
        <ScmPageSkeleton variant="form" />
      ) : (
        <>
          <section className="rounded-[28px] border border-slate-200/80 bg-slate-50/95 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/90">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="space-y-2">
                <div className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  Demand authoring
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                    {isEdit ? "Edit request" : "New demand draft"}
                  </h3>
                  <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200">
                    <span className="text-[10px] uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                      Mode
                    </span>
                    {isEdit ? "Update" : "Create"}
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200">
                    <span className="text-[10px] uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                      Lines
                    </span>
                    {filledLineCount} / {items.length}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {canReadPrice && (
                  <>
                    <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                        Estimate
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                        ৳{totalCost.toLocaleString()}
                      </p>
                    </div>
                  </>
                )}
                <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                    Category
                  </p>
                  <p
                    className="mt-1 truncate text-sm font-semibold text-slate-800 dark:text-slate-100"
                    title={requestCategoryLabel}
                  >
                    {requestCategoryLabel}
                  </p>
                </div>
                <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                    Focus
                  </p>
                  <p
                    className="mt-1 truncate text-sm font-semibold text-slate-800 dark:text-slate-100"
                    title={
                      selectedInsightProduct
                        ? `${selectedInsightProduct.productId || selectedInsightProduct.id} - ${resolveProductName(selectedInsightProduct, getProductLabel(selectedInsightProduct))}`
                        : "Select a product line"
                    }
                  >
                    {selectedInsightProduct
                      ? `${selectedInsightProduct.productId || selectedInsightProduct.id} - ${resolveProductName(selectedInsightProduct, getProductLabel(selectedInsightProduct))}`
                      : "Select a product line"}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {scope.enforced &&
            !companyOptions.length &&
            !sectorOptions.length && (
              <div className="mb-4">
                <ScmAccessScopeNotice
                  title="No scoped request data"
                  message="This user has scoped row-level access enabled, but no matching company or sector is available for product request creation."
                />
              </div>
            )}

          <div className="space-y-6">
            <form onSubmit={handleSubmit} className="space-y-6">
              <ScmDetailSection
  title="Request Brief"
  className="mb-2"
  onSync={syncFoundationSections}
  syncing={requestBriefSyncing}
  syncDisabled={!canAccessForm || saving}
  syncLabel="Refresh request selectors"
>
  <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.6fr)]">
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      <div>
        <LabelField htmlFor="requestType">
          Request Type
        </LabelField>
        <SearchableSelect
          id="requestType"
          name="requestType"
          options={requestTypeOptions}
          value={formData.requestType}
          onChange={(e) => handleRequestTypeChange(e.target.value)}
          isClearable={false}
        />
      </div>
      <div>
        <LabelField htmlFor="sectorId">
          From Sector <span className="text-red-500">*</span>
        </LabelField>
        <SearchableSelect
          name="sectorId"
          placeholder="Select From Sector"
          options={sectorOptions}
          value={formData.sectorId}
          onChange={handleChange}
          formatOptionLabel={renderSectorOptionLabel}
          // isDisabled={formData.requestType === "project"}
          className={
            !formData.sectorId &&
            formData.requestType !== "project"
              ? "border-red-500"
              : ""
          }
        />
      </div>

      {/* To Sector */}
      <div>
        <LabelField htmlFor="toSectorId">
          To Sector <span className="text-red-500">*</span>
        </LabelField>
        <SearchableSelect
          name="toSectorId"
          placeholder="Select To Sector"
          options={toSectorOptions} // Make sure toSectorOptions mapping also sets 'isMainStore'
          value={formData.toSectorId}
          onChange={handleChange}
          formatOptionLabel={renderSectorOptionLabel}
          className={"border-red-500 ring-1 ring-red-500/20"}
        />
      </div>
      <div>
        <LabelField htmlFor="projectId">Project</LabelField>
        <SearchableSelect
          name="projectId"
          placeholder="Select Project"
          options={projectOptions}
          value={formData.projectId}
          onChange={(e) => handleProjectChange(e.target.value)}
          isDisabled={formData.requestType !== "project"}
        />
      </div>
      <div>
        <LabelField htmlFor="priority">Priority</LabelField>
        <SearchableSelect
          id="priority"
          name="priority"
          options={priorityOptions}
          value={formData.priority}
          onChange={handleChange}
          isClearable={false}
        />
      </div>
      <div>
        <LabelField htmlFor="requiredDate">
          Required Date
        </LabelField>
        <DatePicker
          id="requiredDate"
          value={formData.requiredDate}
          onChange={(value) =>
            setFormData((prev) => ({
              ...prev,
              requiredDate: value,
            }))
          }
        />
      </div>
      <div className="sm:col-span-1 xl:col-span-1">
        <LabelField htmlFor="reason">Reason</LabelField>
        <textarea
          id="reason"
          name="reason"
          rows={2}
          value={formData.reason}
          onChange={handleChange}
          placeholder="Business reason for this request"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-green-500 focus:outline-none focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
        />
      </div>
      {isVehicleRequest && (
        <div>
          <LabelField htmlFor="vehicleId">
            Vehicle <span className="text-red-500">*</span>
          </LabelField>
          <SearchableSelect
            id="vehicleId"
            name="vehicleId"
            placeholder="Select Vehicle"
            options={vehicleOptions}
            value={formData.vehicleId}
            onChange={handleChange}
            isLoading={vehicleOptionsLoading}
            className={!formData.vehicleId ? "border-red-500" : ""}
          />
        </div>
      )}
    </div>

    <div className="grid grid-cols-1 gap-4 rounded-[24px] border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-700/80 dark:bg-slate-950/40 sm:grid-cols-2">
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 px-4 py-3 dark:border-slate-700/80 dark:bg-slate-900/70">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
          Derived Company
        </p>
        <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
          {selectedCompanyLabel || "Will derive from sector"}
        </p>
      </div>
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 px-4 py-3 dark:border-slate-700/80 dark:bg-slate-900/70">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
          Request Code
        </p>
        <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
          {formData.requestNo || "Assigned on save"}
        </p>
      </div>
      <div className="sm:col-span-2">
        <LabelField htmlFor="justification">
          Justification
        </LabelField>
        <textarea
          id="justification"
          name="justification"
          rows={3}
          value={formData.justification}
          onChange={handleChange}
          placeholder="Optional approval justification"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-green-500 focus:outline-none focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
        />
      </div>
    </div>
  </div>

  {isVehicleRequest && formData.vehicleId && (
    <div className="mt-4 rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-slate-700/80 dark:bg-slate-900/70">
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
        Recent Maintenance History
      </p>
      {vehicleHistoryLoading ? (
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Loading history...
        </p>
      ) : vehicleHistoryError ? (
        <p className="mt-2 text-sm text-red-600 dark:text-red-300">
          {vehicleHistoryError}
        </p>
      ) : vehicleHistory.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          No maintenance history found for this vehicle.
        </p>
      ) : (
        <div className="mt-3 space-y-2">
          {vehicleHistory.map((job) => (
            <div
              key={job.id || job.job_no}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/40"
            >
              <div>
                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  {job.job_title || job.job_no}
                </p>
                <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                  {formatDate(job.date)} · {job.workshop || "No workshop recorded"}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-slate-700 dark:text-slate-200">
                  ৳{Number(job.grand_total || 0).toLocaleString()}
                </p>
                <p className="mt-0.5 uppercase tracking-wide text-slate-400 dark:text-slate-500">
                  {formatStatus(job.status)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )}
</ScmDetailSection>

              <ScmDetailSection
                title="Demand Lines"
                className="mb-2"
                actions={
                  <button
                    type="button"
                    onClick={handleReset}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    Reset
                  </button>
                }
                onSync={syncInsightsSection}
                syncing={insightsSyncing}
                syncDisabled={!canAccessForm || saving}
                syncLabel="Refresh item selectors"
              >
                {/* Adjusted grid to 4 columns: [Flexible Product Info] [Category Filter] [Sub Filter] [Status Badges] */}
                <div className="mb-4 grid grid-cols-1 gap-4 rounded-[24px] border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-700/80 dark:bg-slate-950/40 sm:grid-cols-2 lg:items-center xl:grid-cols-[minmax(0,1fr)_180px_180px_350px]">
                  {/* 1. Focused Item Section */}
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                      Focused item
                    </p>
                    <p className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {selectedInsightProduct
                        ? `${selectedInsightProduct.productId || selectedInsightProduct.id} - ${resolveProductName(selectedInsightProduct, getProductLabel(selectedInsightProduct))}`
                        : "Select a product line"}
                    </p>
                  </div>

                  {/* 2. Category Filter */}
                  <div>
                    <LabelField className="mb-1 text-[10px]">
                      Category Filter
                    </LabelField>
                    <SearchableSelect
                      placeholder="All Categories"
                      options={categoryOptions}
                      value={tempFilters.categoryId}
                      onChange={(e) =>
                        setTempFilters((prev) => ({
                          ...prev,
                          categoryId: e.target.value,
                          subCategoryId: "",
                        }))
                      }
                      className="text-xs"
                    />
                  </div>

                  {/* 3. Sub Category Filter */}
                  <div>
                    <LabelField className="mb-1 text-[10px]">
                      Sub Category
                    </LabelField>
                    <SearchableSelect
                      placeholder="All Subs"
                      options={subCategoryOptions}
                      value={tempFilters.subCategoryId}
                      onChange={(e) =>
                        setTempFilters((prev) => ({
                          ...prev,
                          subCategoryId: e.target.value,
                        }))
                      }
                      disabled={!tempFilters.categoryId}
                      className="text-xs"
                    />
                  </div>

                  {/* 4. Combined Status Badges Section */}
                  <div className="flex gap-2">
                    <div className="flex-1 rounded-xl border border-slate-200/80 bg-white/90 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-900/70">
                      <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                        Active category
                      </p>
                      <p className="mt-1 truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {requestCategoryLabel}
                      </p>
                    </div>
                    <div className="flex-1 rounded-xl border border-slate-200/80 bg-white/90 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-900/70">
                      <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                        Loaded lines
                      </p>
                      <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-white">
                        {filledLineCount} of {items.length}
                      </p>
                    </div>
                  </div>
                </div>{" "}
                {productSelectorError ? (
                  <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200">
                    {productSelectorError}
                  </div>
                ) : null}
                {productSelectorHint ? (
                  <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50/80 px-4 py-3 text-sm text-sky-700 dark:border-sky-900/50 dark:bg-sky-950/20 dark:text-sky-200">
                    {productSelectorHint}
                  </div>
                ) : null}
                {selectedRequestCategory ? (
                  <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-200">
                    Current lines include {selectedRequestCategory.label}{" "}
                    products.
                  </div>
                ) : hasMixedSelectedCategories ? (
                  <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50/80 px-4 py-3 text-sm text-sky-700 dark:border-sky-900/50 dark:bg-sky-950/20 dark:text-sky-200">
                    Mixed product categories are allowed in the same request.
                  </div>
                ) : null}
                <div className="space-y-2">
                  {items.map((item, index) => {
                    const selectedProduct =
                      productLookup.get(String(item.productId || "")) || null;
                    const lineTotal =
                      (Number(item.requestedQty) || 0) *
                      (Number(item.estimatedUnitPrice) || 0);
                    const productTooltip =
                      "Search by category, subcategory, item name, or item code";

                    return (
                      <div
                        key={item.clientKey}
                        onClick={() => setActiveItemIndex(index)}
                        className={`rounded-lg border px-3 py-2 transition-colors ${
                          index === activeItemIndex
                            ? "border-emerald-400 bg-emerald-50/70 dark:border-emerald-500/60 dark:bg-emerald-950/20"
                            : "border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800/50"
                        }`}
                      >
                        <div className="mb-2 flex flex-wrap items-center gap-2 border-b border-emerald-500/15 pb-2 dark:border-emerald-500/10">
                          <div className="flex min-w-0 items-center gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
                              Item {index + 1}
                            </p>
                            {selectedProduct ? (
                              <>
                                {/* Category Badge */}
                                {/* <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:bg-slate-900/80 dark:text-slate-300">
          {getProductCategoryLabel(selectedProduct)}
        </span> */}

                                {/* Product & Stock Details */}
                                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:bg-slate-900/80 dark:text-slate-300">
                                  <span className="text-slate-900 dark:text-slate-200">
                                    {renderProductAvailableLabel(
                                      selectedProduct,
                                      canViewSecretName,
                                      revealSecretNames,
                                    )}
                                  </span>

                                  <div className="inline-flex items-center gap-3 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:bg-slate-900/80 dark:text-slate-300">
                                    <span className="flex items-center gap-1">
                                      <span className="gap-1 text-[9px] uppercase text-slate-400">
                                        Available Stock:
                                      </span>
                                      <b className="gap-2 text-emerald-600 dark:text-emerald-400">
                                        {formatQty(
                                          productStocks.find(
                                            (s) =>
                                              String(s.productId) ===
                                              String(item.productId),
                                          )?.availableQty,
                                        )}
                                      </b>
                                    </span>
                                    <span className="flex items-center gap-1">
                                      <span className="text-[9px] uppercase text-slate-400">
                                        Reserve Stock:
                                      </span>
                                      <b className="text-amber-600 dark:text-amber-400">
                                        {formatQty(
                                          productStocks.find(
                                            (s) =>
                                              String(s.productId) ===
                                              String(item.productId),
                                          )?.reservedQty,
                                        )}
                                      </b>
                                    </span>
                                  </div>
                                  
                                </div>
                              </>
                            ) : null}
                          </div>
                          <div className="ml-auto">
                            <button
                              type="button"
                              onClick={() => removeItem(index)}
                              disabled={items.length === 1}
                              className="flex h-[30px] w-[30px] items-center justify-center rounded border border-red-200 text-red-500 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900 dark:hover:bg-red-900/20"
                            >
                              <Icon
                                icon="heroicons:trash"
                                className="text-base"
                              />
                            </button>
                          </div>
                        </div>

                        <div className="hidden gap-2 lg:grid lg:grid-cols-[180px_minmax(220px,0.95fr)_70px_80px_100px_130px_90px_100px_60px] lg:items-center">
                          <div title="Department">
                            <SearchableSelect
                              id={`department-${index}`}
                              name="departmentId"
                              aria-label="Department"
                              placeholder={
                                requestBriefLoading ? "Loading..." : "Dept"
                              }
                              options={departmentOptions}
                              value={item.departmentId}
                              onChange={(event) =>
                                handleItemChange(
                                  index,
                                  "departmentId",
                                  event.target.value,
                                )
                              }
                              disabled={requestBriefLoading}
                              className={
                                !item.departmentId ? "border-red-500" : ""
                              }
                            />
                          </div>
                          <div title={productTooltip}>
                            <SearchableSelect
                              id={`product-${index}`}
                              name="productId"
                              aria-label="Product"
                              placeholder="Product"
                              options={filteredProductOptionsByRow[index]}
                              value={item.productId}
                              formatOptionLabel={(option) =>
                                renderProductOptionLabel(
                                  option,
                                  canViewSecretName,
                                  revealSecretNames,
                                )
                              }
                              onMenuOpen={() => {
                                setActiveItemIndex(index);
                                loadProductOptions({
                                  lineIndex: index,
                                  preload: true,
                                });
                              }}
                              onInputChange={(inputValue, meta) => {
                                if (meta?.action === "input-change") {
                                  loadProductOptions({
                                    lineIndex: index,
                                    search: inputValue,
                                  });
                                }
                              }}
                              onChange={(event) =>
                                handleItemChange(
                                  index,
                                  "productId",
                                  event.target.value,
                                )
                              }
                              isLoading={productSelectorLoading}
                              className="lg:grid-cols-2"
                            />
                          </div>
                          <ProductRequestItemImageCell
                            previewUrls={
                              item.imagePreviewUrls?.length
                                ? item.imagePreviewUrls
                                : item.multiImageUrls || []
                            }
                            onImageChange={(imageData) =>
                              handleItemImageChange(index, imageData)
                            }
                            onPreview={(urls) =>
                              setPreviewData({ urls, index })
                            }
                            disabled={saving}
                          />
                          <div
                            title="Sample required"
                            className="flex h-[30px] items-center gap-1"
                          >
                            <input
                              id={`with-sample-${index}`}
                              type="checkbox"
                              checked={!!item.withSample}
                              onChange={(event) =>
                                handleItemChange(
                                  index,
                                  "withSample",
                                  event.target.checked,
                                )
                              }
                              className="h-4 w-4 rounded border-slate-300 text-green-600 focus:ring-green-500 dark:border-gray-700"
                            />
                            <label
                              htmlFor={`with-sample-${index}`}
                              className="text-[9px] text-slate-600 dark:text-slate-300"
                            >
                              Sample
                            </label>
                          </div>
                          <div title="Quantity">
                            <InputField
                              id={`qty-${index}`}
                              name="requestedQty"
                              aria-label="Quantity"
                              type="number"
                              min="0.0001"
                              step="0.0001"
                              placeholder="Qty"
                              value={item.requestedQty}
                              onChange={(event) =>
                                handleItemChange(
                                  index,
                                  "requestedQty",
                                  event.target.value,
                                )
                              }
                            />
                          </div>
                          <div title="Unit">
                            <UomSelect
                              name={`uom-${index}`}
                              value={item.uomId}
                              onChange={(value) =>
                                handleItemChange(index, "uomId", value)
                              }
                              productId={item.productId}
                              usage="issue"
                              disabled={!item.productId}
                              placeholder="Unit"
                            />
                          </div>
                          {canReadPrice && (
                            <>
                              <div title="Estimated unit price">
                                <InputField
                                  id={`price-${index}`}
                                  name="estimatedUnitPrice"
                                  aria-label="Estimated unit price"
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  readonly 
                                  placeholder="Price"
                                  value={item.estimatedUnitPrice}
                                  onChange={(event) =>
                                    handleItemChange(
                                      index,
                                      "estimatedUnitPrice",
                                      event.target.value,
                                    )
                                  }
                                />
                              </div>
                              <div title="Line total">
                                <div className="flex h-[30px] items-center rounded border border-slate-300 bg-slate-100 px-2 text-xs font-medium text-slate-700 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200">
                                  ৳{lineTotal.toLocaleString()}
                                </div>
                              </div>
                            </>
                          )}
                          <div title="Item remarks">
                            <textarea
                              id={`remarks-${index}`}
                              rows={1}
                              aria-label="Item remarks"
                              value={item.remarks}
                              onChange={(event) =>
                                handleItemChange(
                                  index,
                                  "remarks",
                                  event.target.value,
                                )
                              }
                              placeholder="Remarks"
                              className="h-[30px] w-[80px] resize-none rounded border border-slate-300 bg-white px-2 py-1 text-xs leading-5 text-slate-700 outline-none transition-colors hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
                            />
                          </div>
                          
                          {/* <button
                            type="button"
                            onClick={() => removeItem(index)}
                            disabled={items.length === 1}
                            title="Remove item"
                            className="flex h-[30px] w-[30px] items-center justify-center rounded border border-red-200 text-red-500 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900 dark:hover:bg-red-900/20"
                          >
                            <Icon icon="heroicons:trash" className="text-sm" />
                          </button> */}
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 lg:hidden">
                          <div className="md:col-span-3">
                            <LabelField htmlFor={`department-mobile-${index}`}>
                              Department
                            </LabelField>
                            <SearchableSelect
                              id={`department-mobile-${index}`}
                              name="departmentId"
                              placeholder={
                                requestBriefLoading
                                  ? "Loading..."
                                  : "Select department"
                              }
                              options={departmentOptions}
                              value={item.departmentId}
                              onChange={(event) =>
                                handleItemChange(
                                  index,
                                  "departmentId",
                                  event.target.value,
                                )
                              }
                              disabled={requestBriefLoading}
                              className={
                                !item.departmentId ? "border-red-500" : ""
                              }
                            />
                          </div>
                          <div className="md:col-span-4">
                            <LabelField htmlFor={`product-mobile-${index}`}>
                              Product
                            </LabelField>
                            <SearchableSelect
                              id={`product-mobile-${index}`}
                              name="productId"
                              placeholder="Type at least 2 characters to search products"
                              options={filteredProductOptionsByRow[index]}
                              value={item.productId}
                              formatOptionLabel={(option) =>
                                renderProductOptionLabel(
                                  option,
                                  canViewSecretName,
                                  revealSecretNames,
                                )
                              }
                              onMenuOpen={() => {
                                setActiveItemIndex(index);
                                loadProductOptions({
                                  lineIndex: index,
                                  preload: true,
                                });
                              }}
                              onInputChange={(inputValue, meta) => {
                                if (meta?.action === "input-change") {
                                  loadProductOptions({
                                    lineIndex: index,
                                    search: inputValue,
                                  });
                                }
                              }}
                              onChange={(event) =>
                                handleItemChange(
                                  index,
                                  "productId",
                                  event.target.value,
                                )
                              }
                              isLoading={productSelectorLoading}
                            />
                          </div>
                          <div className="md:col-span-1">
                            <LabelField>Image</LabelField>
                            <ProductRequestItemImageCell
                              previewUrls={
                                item.imagePreviewUrls?.length
                                  ? item.imagePreviewUrls
                                  : item.multiImageUrls || []
                              }
                              onImageChange={(imageData) =>
                                handleItemImageChange(index, imageData)
                              }
                              onPreview={(urls) =>
                                setPreviewData({ urls, index })
                              }
                              disabled={saving}
                            />
                          </div>
                          <div className="md:col-span-2">
                            <LabelField htmlFor={`qty-mobile-${index}`}>
                              Quantity
                            </LabelField>
                            <InputField
                              id={`qty-mobile-${index}`}
                              name="requestedQty"
                              type="number"
                              min="0.0001"
                              step="0.0001"
                              value={item.requestedQty}
                              onChange={(event) =>
                                handleItemChange(
                                  index,
                                  "requestedQty",
                                  event.target.value,
                                )
                              }
                            />
                          </div>
                          {canReadPrice && (
                            <>
                              <div className="md:col-span-2">
                                <LabelField htmlFor={`unit-mobile-${index}`}>
                                  Unit
                                </LabelField>
                                <UomSelect
                                  name={`uom-mobile-${index}`}
                                  value={item.uomId}
                                  onChange={(value) =>
                                    handleItemChange(index, "uomId", value)
                                  }
                                  productId={item.productId}
                                  usage="issue"
                                  disabled={!item.productId}
                                  placeholder="Unit"
                                />
                              </div>
                              <div className="md:col-span-3">
                                <LabelField htmlFor={`price-mobile-${index}`}>
                                  Est. Unit Price
                                </LabelField>
                                <InputField
                                  id={`price-mobile-${index}`}
                                  name="estimatedUnitPrice"
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  readonly 
                                  value={item.estimatedUnitPrice}
                                  onChange={(event) =>
                                    handleItemChange(
                                      index,
                                      "estimatedUnitPrice",
                                      event.target.value,
                                    )
                                  }
                                />
                              </div>
                              <div className="md:col-span-4">
                                <LabelField>Line Total</LabelField>
                                <div className="flex h-[42px] items-center rounded-lg border border-slate-300 bg-slate-100 px-3 text-sm font-medium text-slate-700 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200">
                                  ৳{lineTotal.toLocaleString()}
                                </div>
                              </div>
                            </>
                          )}
                          <div className="md:col-span-5">
                            <LabelField htmlFor={`remarks-mobile-${index}`}>
                              Item Remarks
                            </LabelField>
                            <textarea
                              id={`remarks-mobile-${index}`}
                              rows={2}
                              value={item.remarks}
                              onChange={(event) =>
                                handleItemChange(
                                  index,
                                  "remarks",
                                  event.target.value,
                                )
                              }
                              placeholder="Optional notes, specifications, or sourcing hints"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-green-500 focus:outline-none focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                            />
                          </div>
                          <div className="flex items-center gap-2 md:col-span-3">
                            <input
                              id={`with-sample-mobile-${index}`}
                              type="checkbox"
                              checked={!!item.withSample}
                              onChange={(event) =>
                                handleItemChange(
                                  index,
                                  "withSample",
                                  event.target.checked,
                                )
                              }
                              className="h-4 w-4 rounded border-slate-300 text-green-600 focus:ring-green-500 dark:border-gray-700"
                            />
                            <LabelField htmlFor={`with-sample-mobile-${index}`}>
                              Sample required
                            </LabelField>
                          </div>
                          {/* <div className="flex justify-end md:col-span-12">
                            <button
                              type="button"
                              onClick={() => removeItem(index)}
                              disabled={items.length === 1}
                              className="flex h-[42px] w-[42px] items-center justify-center rounded-lg border border-red-200 text-red-500 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900 dark:hover:bg-red-900/20"
                            >
                              <Icon
                                icon="heroicons:trash"
                                className="text-base"
                              />
                            </button>
                          </div> */}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={addItem}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-green-500 px-4 py-2 text-sm font-medium text-green-600 transition-colors hover:bg-green-50 dark:text-green-400 dark:hover:bg-green-900/10"
                  >
                    <Icon icon="heroicons:plus" className="text-base" />
                    Add Item
                  </button>
                  {canReadPrice && (
                    <>
                      <div className="text-right">
                        <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Total Estimated Cost
                        </span>
                        <p className="text-xl font-bold text-slate-800 dark:text-slate-100">
                          ৳{totalCost.toLocaleString()}
                        </p>
                      </div>
                    </>
                  )}
                </div>
              </ScmDetailSection>

              <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
                <ScmActionButton
                  label="Cancel"
                  variant="secondary"
                  onClick={() =>
                    prefetchNavigate("/product-requests", {
                      source: "action-button",
                    })
                  }
                  disabled={
                    saving || loading || requestBriefLoading || !canAccessForm
                  }
                />
                <ScmActionButton
                  icon="heroicons:document-check"
                  label={
                    saving
                      ? "Saving..."
                      : isEdit
                        ? "Update Draft"
                        : "Save as Draft"
                  }
                  variant="primary"
                  type="submit"
                  disabled={
                    saving || loading || requestBriefLoading || !canAccessForm
                  }
                />
              </div>
            </form>

            <ScmDetailSection
              title="Product Intelligence"
              onSync={syncInsightsSection}
              syncing={insightsSyncing}
              syncDisabled={!canAccessForm || saving}
              syncLabel="Refresh product intelligence"
            >
              <div className="space-y-4">
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1.25fr)]">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/50">
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                      Watching
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                      {selectedInsightProduct
                        ? `${selectedInsightProduct.productId || selectedInsightProduct.id} - ${resolveProductName(selectedInsightProduct, getProductLabel(selectedInsightProduct))}`
                        : "No product selected yet"}
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300">
                      <div className="rounded-lg bg-white px-3 py-2 dark:bg-slate-900/80">
                        <div className="uppercase tracking-wide text-slate-400">
                          Company
                        </div>
                        <div className="mt-1 font-medium text-slate-700 dark:text-slate-100">
                          {selectedCompanyLabel || "Pending sector"}
                        </div>
                      </div>
                      <div className="rounded-lg bg-white px-3 py-2 dark:bg-slate-900/80">
                        <div className="uppercase tracking-wide text-slate-400">
                          Department
                        </div>
                        <div className="mt-1 font-medium text-slate-700 dark:text-slate-100">
                          {selectedDepartment?.name || "Select department"}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/60">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-600 dark:text-emerald-300">
                          Current Product Stocks
                        </p>
                        <h3 className="mt-1 text-base font-black text-slate-900 dark:text-white">
                          Live stock positions
                        </h3>
                      </div>
                      {insightsLoading ? (
                        <span className="text-xs text-slate-400">
                          Refreshing...
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div className="rounded-lg bg-emerald-50 px-3 py-2 dark:bg-emerald-900/20">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                          Available
                        </div>
                        <div className="mt-1 text-lg font-black text-emerald-900 dark:text-emerald-100">
                          {formatQty(selectedProductAvailableQty)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-amber-50 px-3 py-2 dark:bg-amber-900/20">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                          Reserved
                        </div>
                        <div className="mt-1 text-lg font-black text-amber-900 dark:text-amber-100">
                          {formatQty(selectedProductReservedQty)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-3">
                      {!selectedInsightProduct ? (
                        <div className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                          Select a product line to inspect current stock for
                          this request.
                        </div>
                      ) : !formData.sectorId ? (
                        <div className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                          Select a sector to inspect current stock for the
                          focused product.
                        </div>
                      ) : productStocks.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                          No current stock rows were found for this product in
                          the selected sector.
                        </div>
                      ) : (
                        productStocks.map((row) => (
                          <div
                            key={`${row.id || row.productId}-${row.sectorId || row.sectorName}`}
                            className="rounded-lg border border-emerald-300 bg-emerald-50/70 px-3 py-3 dark:border-emerald-500/40 dark:bg-emerald-950/20"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                  {row.sectorName}
                                </p>
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                  {row.sku || "SKU unavailable"}
                                </p>
                              </div>
                              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                {row.status}
                              </span>
                            </div>
                            <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-slate-600 dark:text-slate-300">
                              <div>
                                <div className="uppercase tracking-wide text-slate-400">
                                  Total
                                </div>
                                <div className="mt-1 font-semibold">
                                  {formatQty(row.qty)}
                                </div>
                              </div>
                              <div>
                                <div className="uppercase tracking-wide text-slate-400">
                                  Available
                                </div>
                                <div className="mt-1 font-semibold">
                                  {formatQty(row.availableQty)}
                                </div>
                              </div>
                              <div>
                                <div className="uppercase tracking-wide text-slate-400">
                                  Reserved
                                </div>
                                <div className="mt-1 font-semibold">
                                  {formatQty(row.reservedQty)}
                                </div>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {insightsError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-200">
                    {insightsError}
                  </div>
                ) : null}

                <div className="grid gap-4 xl:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-red-600 dark:text-red-300">
                      Low Stock Products
                    </p>
                    <h3 className="mt-1 text-base font-black text-slate-900 dark:text-white">
                      Attention queue
                    </h3>
                    <div className="mt-4 space-y-3">
                      {lowStockProducts.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                          No low-stock alerts are active for the current sector
                          context.
                        </div>
                      ) : (
                        lowStockProducts.map((alert) => (
                          <div
                            key={`${alert.id}-${alert.productId}`}
                            className="rounded-lg border border-red-200 bg-red-50/70 px-3 py-3 dark:border-red-900/40 dark:bg-red-950/20"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold text-red-900 dark:text-red-100">
                                  {resolveProductName(
                                    productLookup.get(String(alert.productId || "")) ||
                                      alert.product ||
                                      alert,
                                    alert.productName,
                                  )}
                                </p>
                                <p className="mt-1 text-xs text-red-700 dark:text-red-200">
                                  {alert.sectorName}
                                </p>
                              </div>
                              <span className="rounded-full bg-white/80 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-red-700 dark:bg-red-900/40 dark:text-red-200">
                                {alert.severity}
                              </span>
                            </div>
                            <div className="mt-3 flex flex-wrap gap-3 text-xs text-red-800 dark:text-red-100">
                              <span>
                                Current: {formatQty(alert.currentQty)}
                              </span>
                              <span>
                                Threshold: {formatQty(alert.thresholdQty)}
                              </span>
                              <span>
                                Reorder: {formatQty(alert.reorderQty)}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-blue-600 dark:text-blue-300">
                      Recent Demand Context
                    </p>
                    <h3 className="mt-1 text-base font-black text-slate-900 dark:text-white">
                      Recent requested product lines
                    </h3>
                    <div className="mt-4 space-y-3">
                      {requestedProductRows.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                          {hasFocusedStockContext
                            ? "No matching recent demand rows were found for the focused product and sector."
                            : "Select both a product and sector to load recent demand context."}
                        </div>
                      ) : (
                        requestedProductRows.map((row, rowIdx) => (
                          <div
                            key={`${row.requestId}-${row.productId}-${rowIdx}`}
                            className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-800/40"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                  {row.requestNo}
                                </p>
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                  {row.productCode
                                    ? `${row.productCode} - `
                                    : ""}
                                  {resolveProductName(
                                    productLookup.get(String(row.productId || "")) ||
                                      row.product ||
                                      row,
                                    row.productName,
                                  )}
                                </p>
                              </div>
                              <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                {formatStatus(row.requestStatus)}
                              </span>
                            </div>
                            <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-300">
                              <span>
                                Qty: {formatQty(row.requestedQty)}{" "}
                                {row.unit || ""}
                              </span>
                              <span>
                                {row.departmentName || "No department"}
                              </span>
                              <span>
                                Required: {formatDate(row.requiredDate)}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </ScmDetailSection>
          </div>
        </>
      )}

      <ImagePreviewModal
        imageUrls={
          previewData.index !== null
            ? items[previewData.index]?.imagePreviewUrls?.length
              ? items[previewData.index].imagePreviewUrls
              : items[previewData.index]?.multiImageUrls || []
            : []
        }
        onClose={() => setPreviewData({ urls: [], index: null })}
        disabled={saving}
        onImageChange={(imageData) => {
          if (previewData.index !== null) {
            handleItemImageChange(previewData.index, imageData);
            setPreviewData((prev) => ({
              ...prev,
              urls: [
                ...(items[prev.index]?.imagePreviewUrls || []),
                imageData.imagePreviewUrl,
              ],
            }));
          }
        }}
        onImageRemove={(imageIndex) => {
          if (previewData.index !== null) {
            handleItemImageRemove(previewData.index, imageIndex);
          }
        }}
      />
    </div>
  );
}