import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { ScmAccessScopeNotice, ScmPageHeader, UomSelect } from "@/components/scm";
import { normalizeUomFromApi, resolveDefaultUomId } from "@/utils/uomUtils";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import {
  InputField,
  LabelField,
  SearchableSelect,
  SelectField,
} from "@/components/ui/FromField";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import PurchaseRequisitionService from "@/services/PurchaseRequisitionService";
import ProductService from "@/services/ProductService";
import useScmMasterData from "@/hooks/useScmMasterData";
import useScmRowLevelAccess from "@/hooks/useScmRowLevelAccess";
import {
  allSectorsForForms,
  getCompanyIdFromSector,
} from "@/utils/scmLocation";
import {
  filterSectorOptionsByAccess,
  resolveAccessibleSectorIdSet,
} from "@/utils/scmSectorAccess";
import { sectorLabel } from "@/services/SectorService";
import {
  buildProductSelectOption,
  filterProductSelectOption,
  mergeProductRecords,
} from "@/utils/scmProduct";
import { toast } from "react-toastify";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

import { todayDate } from "@/utils/dateOnly";

const emptyItem = {
  productId: "",
  preferredVendorId: "",
  quantity: "",
  orderedQty: "0",
  uomId: "",
  estimatedPrice: "",
  taxRate: "0",
  specifications: "",
  remarks: "",
};
let purchaseRequisitionItemKeyCounter = 0;

function createPurchaseRequisitionItem(overrides = {}) {
  purchaseRequisitionItemKeyCounter += 1;

  return {
    ...emptyItem,
    ...overrides,
    clientKey:
      overrides.clientKey ||
      overrides.id ||
      overrides.requestItemId ||
      `pr-item-${purchaseRequisitionItemKeyCounter}`,
  };
}

const emptyForm = {
  companyId: "",
  sectorId: "",
  departmentId: "",
  projectId: "",
  prType: "standard",
  priority: "medium",
  prDate: todayDate(),
  requiredDate: "",
  validUntil: "",
  title: "",
  justification: "",
  termsConditions: "",
  note: "",
  requestIds: [],
};

const prTypeOptions = [
  { label: "Standard", value: "standard" },
  { label: "Urgent", value: "urgent" },
  { label: "Blanket", value: "blanket" },
  { label: "Contract", value: "contract" },
];

const priorityOptions = [
  { label: "Low", value: "low" },
  { label: "Medium", value: "medium" },
  { label: "High", value: "high" },
  { label: "Urgent", value: "urgent" },
];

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

function getUnitName(product) {
  return product?.unit?.name || product?.unitName || product?.unit || "";
}

function getPrice(product) {
  return Number(
    product?.basePrice ||
      product?.averagePurchasePrice ||
      product?.lastPurchasePrice ||
      0,
  );
}

export default function PurchaseRequisitionForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const productServiceRef = useRef(null);
  const productSearchTimerRef = useRef(null);
  const isEdit = Boolean(id);
  const {
    masterData,
    selectorOptions,
    loading: masterDataLoading,
    error: masterDataError,
    reload: reloadMasterData,
  } = useScmMasterData({ scope: "form" });
  const {
    records,
    status: rowAccessStatus,
    isAdminBypass,
  } = useScmRowLevelAccess();
  const [formData, setFormData] = useState(emptyForm);
  const [items, setItems] = useState([createPurchaseRequisitionItem()]);
  const [convertibleRequests, setConvertibleRequests] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [foundationSyncing, setFoundationSyncing] = useState(false);
  const [sourceRequestsSyncing, setSourceRequestsSyncing] = useState(false);
  const [itemsSyncing, setItemsSyncing] = useState(false);
  const [productRecords, setProductRecords] = useState([]);
  const [productSelectorLoading, setProductSelectorLoading] = useState(false);

  if (!serviceRef.current) {
    serviceRef.current = new PurchaseRequisitionService();
  }

  if (!productServiceRef.current) {
    productServiceRef.current = new ProductService();
  }

  const purchaseRequisitionService = serviceRef.current;
  const productService = productServiceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.purchaseRequisition.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.purchaseRequisition.update],
    user?.permissions || [],
  );
  const canAccessForm = isEdit ? canUpdate : canCreate;

  const scope = useMemo(() => {
    const companyIds = getScopedIds(records, "company");
    const sectorIds = resolveAccessibleSectorIdSet(user, records);
    const projectIds = getScopedIds(records, "project");

    return {
      companyIds,
      sectorIds,
      projectIds,
      enforced: rowAccessStatus === "scoped" && !isAdminBypass,
    };
  }, [records, rowAccessStatus, isAdminBypass, user]);

  const companyOptions = useMemo(
    () =>
      filterOptionsByScope(selectorOptions.companies || [], scope.companyIds),
    [scope.companyIds, selectorOptions.companies],
  );

  const scopedSectorOptions = useMemo(
    () =>
      filterSectorOptionsByAccess(
        selectorOptions.sectors || [],
        user,
        records,
      ),
    [user, records, selectorOptions.sectors],
  );

  const sectorOptions = useMemo(
    () => allSectorsForForms(scopedSectorOptions),
    [scopedSectorOptions],
  );

  const projectOptions = useMemo(
    () =>
      filterOptionsByScope(selectorOptions.projects || [], scope.projectIds),
    [scope.projectIds, selectorOptions.projects],
  );

  const productOptions = useMemo(
    () => productRecords.map((product) => buildProductSelectOption(product)),
    [productRecords],
  );
  const productLookup = useMemo(
    () => new Map(productRecords.map((product) => [String(product.id), product])),
    [productRecords],
  );

  useEffect(() => {
    if (!masterData.products?.length) {
      return;
    }

    setProductRecords((current) => mergeProductRecords(current, masterData.products || []));
  }, [masterData.products]);

  const loadProductOptions = useCallback(async ({ search = "" } = {}) => {
    const trimmedSearch = String(search || "").trim();

    if (trimmedSearch.length < 2) {
      return;
    }

    setProductSelectorLoading(true);

    try {
      const response = await productService.getSelector(
        { status: "approved", search: trimmedSearch, limit: 50 },
        { prefetchCacheBypass: true },
      );

      setProductRecords((current) => mergeProductRecords(current, response?.data || []));
    } catch (searchError) {
      console.error("Failed to search products:", searchError);
    } finally {
      setProductSelectorLoading(false);
    }
  }, [productService]);

  const handleProductInputChange = useCallback((inputValue, meta) => {
    if (meta?.action !== "input-change") {
      return;
    }

    clearTimeout(productSearchTimerRef.current);
    productSearchTimerRef.current = setTimeout(() => {
      loadProductOptions({ search: inputValue });
    }, 300);
  }, [loadProductOptions]);

  useEffect(() => () => {
    clearTimeout(productSearchTimerRef.current);
  }, []);

  const vendorOptions = selectorOptions.vendors || [];

  const loadConvertibleRequests = async () => {
    if (!canAccessForm || isEdit) {
      return [];
    }

    return purchaseRequisitionService.getConvertibleRequests();
  };

  useEffect(() => {
    if (!isEdit) {
      if (!canAccessForm) {
        return;
      }

      loadConvertibleRequests()
        .then(setConvertibleRequests)
        .catch((err) =>
          setError(
            purchaseRequisitionService.getErrorMessage(
              err,
              "Failed to load approved product requests",
            ),
          ),
        );
    }
  }, [canAccessForm, isEdit, purchaseRequisitionService]);

  useEffect(() => {
    if (companyOptions.length === 1 && !formData.companyId) {
      setFormData((prev) => ({
        ...prev,
        companyId: String(companyOptions[0].value),
      }));
    }

    if (sectorOptions.length === 1 && !formData.sectorId) {
      setFormData((prev) => ({
        ...prev,
        sectorId: String(sectorOptions[0].value),
      }));
    }

    if (projectOptions.length === 1 && !formData.projectId) {
      setFormData((prev) => ({
        ...prev,
        projectId: String(projectOptions[0].value),
      }));
    }
  }, [
    companyOptions,
    formData.companyId,
    formData.projectId,
    formData.sectorId,
    projectOptions,
    sectorOptions,
  ]);

  useEffect(() => {
    const derivedCompanyId = getCompanyIdFromSector(
      scopedSectorOptions,
      formData.sectorId,
    );

    if (
      derivedCompanyId &&
      derivedCompanyId !== String(formData.companyId || "")
    ) {
      setFormData((prev) => ({ ...prev, companyId: derivedCompanyId }));
    }
  }, [formData.companyId, formData.sectorId, scopedSectorOptions]);

  useEffect(() => {
    if (!isEdit) {
      return;
    }

    let isMounted = true;

    async function loadRequisition() {
      if (!canAccessForm) {
        setLoading(false);
        setError("");
        return;
      }

      setLoading(true);
      setError("");

      try {
        const record = await purchaseRequisitionService.getOne(id);

        if (!isMounted) {
          return;
        }

        setFormData({
          companyId: record.company?.id ? String(record.company.id) : "",
          sectorId: record.sector?.id ? String(record.sector.id) : "",
          departmentId: record.department?.id
            ? String(record.department.id)
            : "",
          projectId: record.project?.id ? String(record.project.id) : "",
          prType: record.prType || "standard",
          priority: record.priority || "medium",
          prDate: record.prDate || todayDate(),
          requiredDate: record.requiredDate || "",
          validUntil: record.validUntil || "",
          title: record.title || "",
          justification: record.justification || "",
          termsConditions: record.termsConditions || "",
          note: record.note || "",
          requestIds:
            record.productRequests?.map((entry) => String(entry.id)) || [],
        });

        setItems(
          record.items?.length
            ? record.items.map((item) =>
                createPurchaseRequisitionItem({
                  id: item.id,
                  productId: item.productId ? String(item.productId) : "",
                  preferredVendorId: item.preferredVendorId
                    ? String(item.preferredVendorId)
                    : "",
                  quantity: item.quantity ? String(item.quantity) : "",
                  orderedQty: item.orderedQty ? String(item.orderedQty) : "0",
                  ...normalizeUomFromApi(item),
                  estimatedPrice: item.estimatedPrice
                    ? String(item.estimatedPrice)
                    : "",
                  taxRate: item.taxRate ? String(item.taxRate) : "0",
                  specifications: item.specifications || "",
                  remarks: item.remarks || "",
                  requestItemId: item.requestItemId
                    ? String(item.requestItemId)
                    : "",
                }),
              )
            : [createPurchaseRequisitionItem()],
        );
      } catch (err) {
        if (isMounted) {
          setError(
            purchaseRequisitionService.getErrorMessage(
              err,
              "Failed to load purchase requisition",
            ),
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadRequisition();

    return () => {
      isMounted = false;
    };
  }, [canAccessForm, id, isEdit, purchaseRequisitionService]);

  const selectedSourceRequests = useMemo(
    () =>
      convertibleRequests.filter((request) =>
        formData.requestIds.includes(String(request.id)),
      ),
    [convertibleRequests, formData.requestIds],
  );
  const convertibleRequestOptions = useMemo(
    () =>
      convertibleRequests.map((request) => ({
        value: String(request.id),
        // `Name (SectorCode)` — the code is HRM-assigned and read-only.
        label: `${request.requestNo} - ${request.company?.nameEn || "Unknown Company"} - ${sectorLabel(
          request?.sector,
          request?.sector?.name || "Unknown Sector",
        )}`,
      })),
    [convertibleRequests],
  );

  const isConversionMode = !isEdit && formData.requestIds.length > 0;

  const previewItems = useMemo(
    () => selectedSourceRequests.flatMap((request) => request.items || []),
    [selectedSourceRequests],
  );

  const totalEstimate = useMemo(() => {
    const source = isConversionMode ? previewItems : items;

    return source.reduce((sum, item) => {
      const quantity = Number(item.quantity ?? item.requestedQty) || 0;
      const price = Number(item.estimatedPrice ?? item.estimatedUnitPrice) || 0;
      return sum + quantity * price;
    }, 0);
  }, [isConversionMode, items, previewItems]);
  const filledLineCount = items.filter((item) => item.productId).length;

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleRequestSelection = (event) => {
    const values = Array.isArray(event.target.value) ? event.target.value : [];
    setFormData((prev) => ({ ...prev, requestIds: values }));
  };

  const handleItemChange = (index, field, value, meta = null) => {
    setItems((prev) => {
      const next = [...prev];
      const current = { ...next[index], [field]: value };

      if (field === "productId") {
        const product = productLookup.get(String(value)) || null;
        current.uomId = resolveDefaultUomId(product, "purchase");
        current.uomName = getUnitName(product);

        if (!current.estimatedPrice) {
          current.estimatedPrice = String(getPrice(product) || "");
        }
      }

      if (field === "uomId") {
        current.uomName = value ? meta?.label || current.uomName || "" : "";
      }

      next[index] = current;
      return next;
    });
  };

  const addItem = () =>
    setItems((prev) => [...prev, createPurchaseRequisitionItem()]);

  const removeItem = (index) => {
    if (items.length === 1) {
      return;
    }

    setItems((prev) =>
      prev.filter((entry) => entry.clientKey !== items[index]?.clientKey),
    );
  };

  const syncFoundationSection = async () => {
    if (!canAccessForm) {
      return;
    }

    setFoundationSyncing(true);

    try {
      await reloadMasterData();
    } finally {
      setFoundationSyncing(false);
    }
  };

  const syncSourceRequestsSection = async () => {
    if (!canAccessForm || isEdit) {
      return;
    }

    setSourceRequestsSyncing(true);

    try {
      const requests = await loadConvertibleRequests();
      setConvertibleRequests(requests);
    } catch (err) {
      setError(
        purchaseRequisitionService.getErrorMessage(
          err,
          "Failed to refresh approved product requests",
        ),
      );
    } finally {
      setSourceRequestsSyncing(false);
    }
  };

  const syncItemsSection = async () => {
    if (!canAccessForm) {
      return;
    }

    setItemsSyncing(true);

    try {
      if (isConversionMode && !isEdit) {
        const requests = await loadConvertibleRequests();
        setConvertibleRequests(requests);
      } else {
        await reloadMasterData();
      }
    } catch (err) {
      setError(
        purchaseRequisitionService.getErrorMessage(
          err,
          "Failed to refresh requisition item sources",
        ),
      );
    } finally {
      setItemsSyncing(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!canAccessForm) {
      setError(
        isEdit
          ? "You do not have permission to update purchase requisitions."
          : "You do not have permission to create purchase requisitions.",
      );
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        ...formData,
        items,
      };

      const record = isEdit
        ? await purchaseRequisitionService.update(id, payload)
        : await purchaseRequisitionService.create(payload);

      toast.success(
        isEdit
          ? "Purchase requisition updated"
          : "Purchase requisition created",
      );
      prefetchNavigate(`/purchase-requisitions`, { source: "workflow-action" });
    } catch (err) {
      const message = purchaseRequisitionService.getErrorMessage(
        err,
        "Failed to save purchase requisition",
      );
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 pb-8">
      {!canAccessForm && (
        <div className="mb-4">
          <ScmAccessScopeNotice
            title="Purchase requisition action not allowed"
            message={
              isEdit
                ? "This account does not have purchase-requisition update permission, so the draft form is unavailable."
                : "This account does not have purchase-requisition create permission, so the draft form is unavailable."
            }
          />
        </div>
      )}

      <ScmPageHeader
        title={
          isEdit
            ? `Edit ${formData.title || "Purchase Requisition"}`
            : "Create Purchase Requisition"
        }
        subtitle="Create a live requisition manually or convert approved product requests"
        backLink="/purchase-requisitions"
      />

      {(error || masterDataError) && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error || masterDataError}
        </div>
      )}

      <section className="rounded-[28px] border border-slate-200/80 bg-slate-50/95 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="space-y-2">
            <div className="inline-flex rounded-full bg-indigo-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
              Requisition authoring
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                {isEdit
                  ? "Edit requisition"
                  : isConversionMode
                    ? "Conversion draft"
                    : "Manual draft"}
              </h3>
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200">
                <span className="text-[10px] uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Mode
                </span>
                {isEdit ? "Update" : isConversionMode ? "Convert" : "Create"}
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200">
                <span className="text-[10px] uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Sources
                </span>
                {selectedSourceRequests.length}
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200">
                <span className="text-[10px] uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Lines
                </span>
                {isConversionMode ? previewItems.length : filledLineCount}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Priority
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                {formData.priority}
              </p>
            </div>
            <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Type
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                {formData.prType}
              </p>
            </div>
            <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Estimate
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                ৳{totalEstimate.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      </section>

      {scope.enforced && !companyOptions.length && !sectorOptions.length && (
        <div className="mb-4">
          <ScmAccessScopeNotice
            title="No scoped requisition foundation data"
            message="This user has scoped row-level access enabled, but no matching company or sector is available for requisition creation."
          />
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {!isEdit && (
          <ScmDetailSection
            title="Source Product Requests"
            className="mb-6"
            onSync={syncSourceRequestsSection}
            syncing={sourceRequestsSyncing}
            syncDisabled={!canAccessForm || saving}
            syncLabel="Refresh approved product requests"
          >
            <div>
              <LabelField htmlFor="requestIds">
                Approved Product Requests
              </LabelField>
              <SearchableSelect
                id="requestIds"
                name="requestIds"
                isMultiple
                isSearchable
                closeMenuOnSelect={false}
                placeholder="Search approved product requests"
                options={convertibleRequestOptions}
                value={formData.requestIds}
                onChange={handleRequestSelection}
              />
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Select one or more approved product requests to convert them
                directly into a purchase requisition. Leave blank for a manual
                requisition.
              </p>
            </div>
          </ScmDetailSection>
        )}

        <ScmDetailSection
          title="Basic Information"
          className="mb-6"
          onSync={syncFoundationSection}
          syncing={foundationSyncing}
          syncDisabled={!canAccessForm || saving}
          syncLabel="Refresh requisition selectors"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <LabelField htmlFor="title">Title</LabelField>
              <InputField
                id="title"
                name="title"
                value={formData.title}
                onChange={handleChange}
                placeholder="Requisition title"
              />
            </div>
            <div>
              <LabelField htmlFor="companyId">Company</LabelField>
              <SearchableSelect
                id="companyId"
                name="companyId"
                value={formData.companyId}
                onChange={handleChange}
                options={companyOptions}
                placeholder="Select company"
              />
            </div>
            <div>
              <LabelField htmlFor="sectorId">Sector</LabelField>
              <SearchableSelect
                id="sectorId"
                name="sectorId"
                value={formData.sectorId}
                onChange={handleChange}
                options={sectorOptions}
                placeholder="Select sector"
              />
            </div>
            <div>
              <LabelField htmlFor="departmentId">Department</LabelField>
              <SearchableSelect
                id="departmentId"
                name="departmentId"
                value={formData.departmentId}
                onChange={handleChange}
                options={selectorOptions.departments || []}
                placeholder="Optional department"
              />
            </div>
            <div>
              <LabelField htmlFor="projectId">Project</LabelField>
              <SearchableSelect
                id="projectId"
                name="projectId"
                value={formData.projectId}
                onChange={handleChange}
                options={projectOptions}
                placeholder="Optional project"
              />
            </div>
            <div>
              <LabelField htmlFor="prType">PR Type</LabelField>
              <SearchableSelect
                id="prType"
                name="prType"
                value={formData.prType}
                onChange={handleChange}
                options={prTypeOptions}
                isClearable={false}
              />
            </div>
            <div>
              <LabelField htmlFor="priority">Priority</LabelField>
              <SearchableSelect
                id="priority"
                name="priority"
                value={formData.priority}
                onChange={handleChange}
                options={priorityOptions}
                isClearable={false}
              />
            </div>
            <div>
              <LabelField htmlFor="prDate">PR Date</LabelField>
              <InputField
                id="prDate"
                name="prDate"
                type="date"
                value={formData.prDate}
                onChange={handleChange}
                required
              />
            </div>
            <div>
              <LabelField htmlFor="requiredDate">Required Date</LabelField>
              <InputField
                id="requiredDate"
                name="requiredDate"
                type="date"
                value={formData.requiredDate}
                onChange={handleChange}
                min={formData.prDate || todayDate()}
                required
              />
            </div>
            <div>
              <LabelField htmlFor="validUntil">Valid Until</LabelField>
              <InputField
                id="validUntil"
                name="validUntil"
                type="date"
                value={formData.validUntil}
                onChange={handleChange}
                min={formData.requiredDate || formData.prDate}
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <LabelField htmlFor="justification">Justification</LabelField>
              <textarea
                id="justification"
                name="justification"
                rows={4}
                value={formData.justification}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:outline-none focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                placeholder="Business justification"
              />
            </div>
            <div>
              <LabelField htmlFor="note">Notes</LabelField>
              <textarea
                id="note"
                name="note"
                rows={4}
                value={formData.note}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:outline-none focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                placeholder="Internal notes"
              />
            </div>
          </div>

          <div className="mt-4">
            <LabelField htmlFor="termsConditions">
              Terms and Conditions
            </LabelField>
            <textarea
              id="termsConditions"
              name="termsConditions"
              rows={3}
              value={formData.termsConditions}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:outline-none focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              placeholder="Optional requisition terms"
            />
          </div>
        </ScmDetailSection>

        <ScmDetailSection
          title={isConversionMode ? "Converted Request Items" : "Line Items"}
          className="mb-6"
          onSync={syncItemsSection}
          syncing={itemsSyncing}
          syncDisabled={!canAccessForm || saving}
          syncLabel={
            isConversionMode
              ? "Refresh converted request items"
              : "Refresh line-item selectors"
          }
        >
          {isConversionMode ? (
            <div>
              <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-200">
                This requisition will be created from the selected approved
                product requests. The backend will generate the requisition
                items automatically from those requests.
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs font-semibold uppercase text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      <th className="px-3 py-2">Request</th>
                      <th className="px-3 py-2">Product</th>
                      <th className="px-3 py-2">Qty</th>
                      <th className="px-3 py-2">Unit</th>
                      <th className="px-3 py-2 text-right">Est. Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewItems.map((item, index) => (
                      <tr
                        key={`${item.id || item.productId}-${index}`}
                        className="border-b border-slate-100 dark:border-slate-700"
                      >
                        <td className="px-3 py-2">
                          {selectedSourceRequests.find((request) =>
                            request.items?.some(
                              (entry) => entry.id === item.id,
                            ),
                          )?.requestNo || "Linked"}
                        </td>
                        <td className="px-3 py-2">
                          {item.product?.productName ||
                            item.product?.name ||
                            item.productId}
                        </td>
                        <td className="px-3 py-2">
                          {item.requestedQty || item.quantity}
                        </td>
                        <td className="px-3 py-2">
                          {item.uomName || item.product?.unit?.name || "-"}
                        </td>
                        <td className="px-3 py-2 text-right">
                          ৳
                          {Number(
                            item.estimatedUnitPrice || item.estimatedPrice || 0,
                          ).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs font-semibold uppercase text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Product</th>
                      <th className="px-3 py-2">Preferred Vendor</th>
                      <th className="px-3 py-2">Unit</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Est. Price</th>
                      <th className="px-3 py-2 text-right">Tax %</th>
                      <th className="px-3 py-2">Remarks</th>
                      <th className="px-3 py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, index) => (
                      <tr
                        key={item.clientKey}
                        className="border-b border-slate-100 align-top dark:border-slate-700"
                      >
                        <td className="px-3 py-2 text-slate-500">
                          {index + 1}
                        </td>
                        <td className="min-w-56 px-3 py-2">
                          <SearchableSelect
                            name="productId"
                            value={item.productId}
                            options={productOptions}
                            filterOption={filterProductSelectOption}
                            onInputChange={handleProductInputChange}
                            isLoading={productSelectorLoading}
                            placeholder="Search product name, short name, or code"
                            onChange={(event) =>
                              handleItemChange(
                                index,
                                "productId",
                                event.target.value,
                              )
                            }
                          />
                        </td>
                        <td className="min-w-48 px-3 py-2">
                          <SearchableSelect
                            name="preferredVendorId"
                            value={item.preferredVendorId}
                            options={vendorOptions}
                            placeholder="Optional vendor"
                            onChange={(event) =>
                              handleItemChange(
                                index,
                                "preferredVendorId",
                                event.target.value,
                              )
                            }
                          />
                        </td>
                        <td className="min-w-28 px-3 py-2">
                          <UomSelect
                            value={item.uomId}
                            onChange={(value, option) =>
                              handleItemChange(index, "uomId", value, option)
                            }
                            productId={item.productId}
                            usage="purchase"
                            vendorId={item.preferredVendorId}
                            placeholder="Unit"
                          />
                        </td>
                        <td className="min-w-24 px-3 py-2">
                          <InputField
                            type="number"
                            min="0.0001"
                            step="0.0001"
                            value={item.quantity}
                            onChange={(event) =>
                              handleItemChange(
                                index,
                                "quantity",
                                event.target.value,
                              )
                            }
                          />
                        </td>
                        <td className="min-w-28 px-3 py-2">
                          <InputField
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.estimatedPrice}
                            onChange={(event) =>
                              handleItemChange(
                                index,
                                "estimatedPrice",
                                event.target.value,
                              )
                            }
                          />
                        </td>
                        <td className="min-w-20 px-3 py-2">
                          <InputField
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.taxRate}
                            onChange={(event) =>
                              handleItemChange(
                                index,
                                "taxRate",
                                event.target.value,
                              )
                            }
                          />
                        </td>
                        <td className="min-w-48 px-3 py-2">
                          <textarea
                            value={item.remarks}
                            onChange={(event) =>
                              handleItemChange(
                                index,
                                "remarks",
                                event.target.value,
                              )
                            }
                            rows={2}
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                            placeholder="Remarks"
                          />
                        </td>
                        <td className="px-3 py-2">
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeItem(index)}
                              className="text-red-500 hover:text-red-700"
                            >
                              ✕
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={addItem}
                  className="text-sm font-medium text-green-600 hover:text-green-700"
                >
                  + Add Item
                </button>
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Total Estimate: ৳{totalEstimate.toLocaleString()}
                </span>
              </div>
            </div>
          )}
        </ScmDetailSection>

        <div className="flex gap-3">
          <ScmActionButton
            icon="heroicons:check"
            label={
              saving
                ? "Saving..."
                : isEdit
                  ? "Update Requisition"
                  : isConversionMode
                    ? "Create From Requests"
                    : "Save as Draft"
            }
            variant="primary"
            onClick={handleSubmit}
            disabled={saving || loading || masterDataLoading || !canAccessForm}
          />
          <ScmActionButton
            icon="heroicons:x-mark"
            label="Cancel"
            variant="secondary"
            onClick={() =>
              prefetchNavigate("/purchase-requisitions", {
                source: "action-button",
              })
            }
            disabled={saving}
          />
        </div>
      </form>
    </div>
  );
}
