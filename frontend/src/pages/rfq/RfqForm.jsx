import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Icon } from "@iconify/react";
import dayjs from "dayjs";
import { toast } from "react-toastify";
import { toDateOnly } from "@/utils/dateOnly";
import {
  ScmAccessScopeNotice,
  ScmEmptyState,
  ScmPageHeader,
  UomSelect,
} from "@/components/scm";
import { normalizeUomFromApi, resolveDefaultUomId } from "@/utils/uomUtils";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import {
  InputField,
  LabelField,
  SearchableSelect,
} from "@/components/ui/FromField";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import RfqService from "@/services/RfqService";
import PurchaseRequisitionService from "@/services/PurchaseRequisitionService";
import ProductService from "@/services/ProductService";
import useScmMasterData from "@/hooks/useScmMasterData";
import { createDraftItem } from "@/helpers/draftItemKeys";
import {
  buildProductSelectOption,
  filterProductSelectOption,
  mergeProductRecords,
} from "@/utils/scmProduct";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";
import { useGlobalData } from "@/context/GlobalDataContext";

const emptyItem = {
  productId: "",
  prItemId: "",
  quantity: "1",
  uomId: "",
  estimatedPrice: "0",
  specifications: "",
  remarks: "",
};

const createRfqItem = (overrides = {}) =>
  createDraftItem(emptyItem, overrides, {
    prefix: "rfq-item",
    stableFields: ["id", "prItemId"],
  });

// function makeRfqNo() {
//   const now = new Date();
//   const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}${String(now.getSeconds()).padStart(2, "0")}`;
//   return `RFQ-${stamp}`;
// }

function splitLines(value) {
  return String(value || "")
    .split("\n")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function getEstimatedPrice(product = {}) {
  return Number(
    product?.averagePurchasePrice ||
      product?.lastPurchasePrice ||
      product?.basePrice ||
      0,
  );
}

function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateLabel(value) {
  return value ? toDateOnly(value, "MMM D, YYYY") : "Not set";
}

function normalizeOptions(options = []) {
  return options.map((option) => ({
    ...option,
    value: String(option.value ?? option.id ?? ""),
  }));
}

const VENDOR_CATEGORY_OPTIONS = [
  { value: "all", label: "All onboarding groups" },
  { value: "local", label: "Local vendors" },
  { value: "fixed", label: "Fixed vendors" },
];

const VENDOR_TYPE_OPTIONS = [
  { value: "all", label: "All business types" },
  { value: "manufacturer", label: "Manufacturers" },
  { value: "reseller", label: "Resellers" },
];

function formatScopeLabel(value, fallback = "All") {
  if (!value || value === "all") {
    return fallback;
  }

  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function SectionCard({
  eyebrow,
  title,
  description,
  action,
  children,
  className = "",
}) {
  return (
    <section
      className={`rounded-[28px] border border-slate-200/80 bg-white shadow-sm dark:border-slate-700/70 dark:bg-slate-800 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-700 sm:px-5">
        <div>
          {eyebrow && (
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">
              {eyebrow}
            </p>
          )}
          <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
            {title}
          </h3>
          {description && (
            <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
              {description}
            </p>
          )}
        </div>
        {action}
      </div>
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}

function RefreshButton({ onClick, syncing, disabled, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-emerald-300 hover:text-emerald-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
    >
      <Icon
        icon="heroicons:arrow-path"
        width={14}
        className={syncing ? "animate-spin" : ""}
      />
      {syncing ? "Refreshing..." : label}
    </button>
  );
}

function TopStat({ label, value, hint }) {
  return (
    <div className="rounded-2xl bg-slate-900/[0.05] px-4 py-3 backdrop-blur-sm dark:bg-white/[0.08]">
      <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-500 dark:text-white/45">
        {label}
      </div>
      <div className="mt-1.5 text-base font-black text-slate-900 dark:text-white">
        {value}
      </div>
      <div className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-white/55">
        {hint}
      </div>
    </div>
  );
}

function SidebarRow({ label, value, muted = false }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span
        className={`text-right font-semibold ${muted ? "text-slate-500 dark:text-slate-400" : "text-slate-900 dark:text-slate-100"}`}
      >
        {value}
      </span>
    </div>
  );
}

export default function RfqForm() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const isEdit = Boolean(id);
  const rfqServiceRef = useRef(null);
  const requisitionServiceRef = useRef(null);
  const productServiceRef = useRef(null);
  const productSearchTimerRef = useRef(null);
  const {
    masterData,
    selectorOptions,
    loading: masterDataLoading,
    error: masterDataError,
    reload: reloadMasterData,
  } = useScmMasterData({ scope: "form" });


  const { 
    sectorData, 
    companiesData, 
    fetchData, 
  } = useGlobalData();

  // 1. Fetch sectors & companies when the component mounts
  useEffect(() => {
    fetchData("sectors");
    fetchData("companies");
  }, [fetchData]);
  // const [form, setForm] = useState({
  //   rfqNo: "",
  //   prId: "",
  //   companyId: "",
  //   sectorId: "",
  //   title: "",
  //   description: "",
  //   issueDate: dayjs().format("YYYY-MM-DD"),
  //   dueDate: "",
  //   validityDate: "",
  //   currency: "BDT",
  //   termsConditionsText: "",
  //   deliveryTermsText: "",
  //   paymentTermsText: "",
  //   instructions: "",
  //   targetVendorCategory: "all",
  //   targetVendorType: "all",
  //   vendorIds: [],
  // });

  const initialForm = {
    rfqNo: "",
    prId: "",
    companyId: "",
    sectorId: "",
    title: "",
    description: "",
    issueDate: dayjs().format("YYYY-MM-DD"),
    dueDate: "",
    validityDate: "",
    currency: "BDT",
    termsConditionsText: "",
    deliveryTermsText: "",
    paymentTermsText: "",
    instructions: "",
    targetVendorCategory: "all",
    targetVendorType: "all",
    vendorIds: [],
  };

  const [form, setForm] = useState(initialForm);

  const handleReset = () => {
    if (!window.confirm("Are you sure you want to reset the form?")) {
      return;
    }

    setForm({
      ...initialForm,
      issueDate: dayjs().format("YYYY-MM-DD"),
    });

    setItems([createRfqItem()]);
    setError("");
  };

  const [items, setItems] = useState([createRfqItem()]);
  const [approvedRequisitions, setApprovedRequisitions] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [masterDataReady, setMasterDataReady] = useState(false);
  const [setupSyncing, setSetupSyncing] = useState(false);
  const [vendorSyncing, setVendorSyncing] = useState(false);
  const [itemsSyncing, setItemsSyncing] = useState(false);
  const [productRecords, setProductRecords] = useState([]);
  const [productSelectorLoading, setProductSelectorLoading] = useState(false);

  if (!rfqServiceRef.current) {
    rfqServiceRef.current = new RfqService();
  }

  if (!requisitionServiceRef.current) {
    requisitionServiceRef.current = new PurchaseRequisitionService();
  }

  if (!productServiceRef.current) {
    productServiceRef.current = new ProductService();
  }

  const rfqService = rfqServiceRef.current;
  const purchaseRequisitionService = requisitionServiceRef.current;
  const productService = productServiceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.rfq.create],
    user?.permissions || [],
  );
  const canReadPrice = authorizationService.canRender(
    [permissions.rfq.read_price],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.rfq.update],
    user?.permissions || [],
  );
  const canSubmit = authorizationService.canRender(
    [permissions.rfq.submit],
    user?.permissions || [],
  );
  const canAccessForm = isEdit ? canUpdate : canCreate;
  const formDisabled = !canAccessForm || saving;

//   const companyOptions = useMemo(
//     () => normalizeOptions(selectorOptions.companies || []),
//     [selectorOptions.companies],
//   );
// const sectorOptions = useMemo(() => {
//   // Extract raw array source from masterData or selectorOptions fallback
//   const rawSectorsSource = Array.isArray(masterData.sectors)
//     ? masterData.sectors
//     : Array.isArray(masterData.sectors?.data)
//       ? masterData.sectors.data
//       : Array.isArray(masterData.data) // Added fallback in case payload object is directly passed
//         ? masterData.data
//         : selectorOptions.sectors || [];

//   return normalizeOptions(rawSectorsSource)
//     .filter((option) => {
//       // Safely fetch and normalize the status string
//       const status = String(
//         option.status || option.approval_status || option.approvalStatus || ""
//       ).toLowerCase();

//       // STRICT FILTER: Only allow explicitly approved sectors
//       return status === "approved";
//     })
//     .map((option) => ({
//       ...option,
//       label:
//         option.label ||
//         option.name ||
//         option.salesPointName ||
//         String(option.value),
//     }));
// }, [masterData.sectors, masterData.data, selectorOptions.sectors]);

 const sectorOptions = useMemo(() => {
    return (sectorData || []).map((sector) => ({
      value: sector.value,
      label: sector.label,
      raw: sector, // Keep the full sector object if needed for other logic
    }));
  }, [sectorData]);

  const companyOptions = useMemo(() => {
    return (companiesData || []).map((company) => ({
      value: company.value,
      label: company.label,
    }));
  }, [companiesData]);



  const vendorOptions = useMemo(
    () =>
      normalizeOptions(selectorOptions.vendors || []).map((option) => {
        const raw = option.raw || {};
        const vendorCategory = String(
          raw.vendor_category || raw.category || "local",
        ).toLowerCase();
        const vendorType = String(
          raw.vendor_type || raw.type || "reseller",
        ).toLowerCase();

        return {
          ...option,
          label: `${option.label} · ${formatScopeLabel(vendorCategory)} · ${formatScopeLabel(vendorType)}`,
          vendorCategory,
          vendorType,
          companyId: String(
            raw.companyId ?? raw.company_id ?? raw.company?.id ?? "",
          ),
        };
      }),
    [selectorOptions.vendors],
  );
  const productOptions = useMemo(
    () => productRecords.map((product) => buildProductSelectOption(product)),
    [productRecords],
  );
  const productLookup = useMemo(
    () =>
      new Map(productRecords.map((product) => [String(product.id), product])),
    [productRecords],
  );

  useEffect(() => {
    if (!masterData.products?.length) {
      return;
    }

    setProductRecords((current) =>
      mergeProductRecords(current, masterData.products || []),
    );
  }, [masterData.products]);

  const loadProductOptions = useCallback(
    async ({ search = "" } = {}) => {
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

        setProductRecords((current) =>
          mergeProductRecords(current, response?.data || []),
        );
      } catch (searchError) {
        console.error("Failed to search products:", searchError);
      } finally {
        setProductSelectorLoading(false);
      }
    },
    [productService],
  );

  const handleProductInputChange = useCallback(
    (inputValue, meta) => {
      if (meta?.action !== "input-change") {
        return;
      }

      clearTimeout(productSearchTimerRef.current);
      productSearchTimerRef.current = setTimeout(() => {
        loadProductOptions({ search: inputValue });
      }, 300);
    },
    [loadProductOptions],
  );

  useEffect(
    () => () => {
      clearTimeout(productSearchTimerRef.current);
    },
    [],
  );
  const approvedRequisitionOptions = useMemo(
    () =>
      approvedRequisitions.map((requisition) => ({
        value: String(requisition.id),
        label: `${requisition.prNo} - ${requisition.title || requisition.justification || "Approved requisition"}`,
      })),
    [approvedRequisitions],
  );

  const scopedVendorOptions = useMemo(
    () =>
      vendorOptions.filter((option) => {
        const matchesCompany =
          !form.companyId ||
          !option.companyId ||
          option.companyId === String(form.companyId);
        const matchesCategory =
          form.targetVendorCategory === "all" ||
          option.vendorCategory === form.targetVendorCategory;
        const matchesType =
          form.targetVendorType === "all" ||
          option.vendorType === form.targetVendorType;

        return matchesCompany && matchesCategory && matchesType;
      }),
    [
      form.companyId,
      form.targetVendorCategory,
      form.targetVendorType,
      vendorOptions,
    ],
  );

  const set = (key, value) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const loadApprovedRequisitions = async () => {
    const response = await purchaseRequisitionService.getAll({
      limit: 100,
      status: "approved",
    });
    return response.items || [];
  };

  const selectedRequisition = useMemo(
    () =>
      approvedRequisitions.find(
        (entry) => String(entry.id) === String(form.prId),
      ),
    [approvedRequisitions, form.prId],
  );

  const requisitionPreviewItems = useMemo(() => {
    if (!selectedRequisition?.items?.length) {
      return [];
    }

    return selectedRequisition.items.map((item) => {
      const uom = normalizeUomFromApi(item);
      return {
        ...item,
        ...uom,
        productName:
          item.product?.productName || item.product?.name || item.productId,
        quantity: item.pendingQty || item.quantity,
        estimatedPrice: item.estimatedPrice || 0,
      };
    });
  }, [selectedRequisition]);

  useEffect(() => {
    if (!masterDataLoading) {
      setMasterDataReady(true);
    }
  }, [masterDataLoading]);

  useEffect(() => {
    if (!canAccessForm) {
      return;
    }

    loadApprovedRequisitions()
      .then(setApprovedRequisitions)
      .catch((err) =>
        setError(
          purchaseRequisitionService.getErrorMessage(
            err,
            "Failed to load approved requisitions",
          ),
        ),
      );
  }, [canAccessForm, purchaseRequisitionService]);

  useEffect(() => {
    const queryPrId = searchParams.get("prId");

    if (!isEdit && queryPrId && !form.prId) {
      set("prId", queryPrId);
    }
  }, [form.prId, isEdit, searchParams]);

  useEffect(() => {
    if (isEdit || !selectedRequisition) {
      return;
    }

    setForm((previous) => ({
      ...previous,
      companyId:
        previous.companyId || String(selectedRequisition.company?.id || ""),
      sectorId:
        previous.sectorId || String(selectedRequisition.sector?.id || ""),
      title: previous.title || `RFQ for ${selectedRequisition.prNo}`,
    }));
  }, [isEdit, selectedRequisition]);

  useEffect(() => {
    if (!isEdit) {
      return;
    }

    let isMounted = true;

    async function loadRecord() {
      if (!canAccessForm) {
        setLoading(false);
        setError("");
        return;
      }

      setLoading(true);
      setError("");

      try {
        const record = await rfqService.getOne(id);

        if (!isMounted) {
          return;
        }

        setForm({
          rfqNo: record.rfqNo || record.code || "",
          prId: record.prId ? String(record.prId) : "",
          companyId: record.company?.id
            ? String(record.company.id)
            : String(record.companyId || ""),
          sectorId: record.sector?.id
            ? String(record.sector.id)
            : String(record.sectorId || ""),
          title: record.title || "",
          description: record.description || "",
          issueDate: record.date || dayjs().format("YYYY-MM-DD"),
          dueDate: record.deadline || "",
          validityDate: record.validityDate || "",
          currency: record.currency || "BDT",
          termsConditionsText: (record.termsConditions || []).join("\n"),
          deliveryTermsText: (record.deliveryTerms || []).join("\n"),
          paymentTermsText: (record.paymentTerms || []).join("\n"),
          instructions: record.instructions || "",
          targetVendorCategory: record.targetVendorCategory || "all",
          targetVendorType: record.targetVendorType || "all",
          vendorIds: (record.vendors || []).map((entry) =>
            String(entry.vendorId),
          ),
        });

        setItems(
          record.items?.length
            ? record.items.map((item) => {
                const uom = normalizeUomFromApi(item);
                return createRfqItem({
                  id: item.id ? String(item.id) : "",
                  productId: item.product?.id ? String(item.product.id) : "",
                  prItemId: item.prItemId ? String(item.prItemId) : "",
                  quantity: item.quantity ? String(item.quantity) : "",
                  uomId: uom.uomId,
                  uomName: uom.uomName,
                  estimatedPrice: item.estimatedPrice
                    ? String(item.estimatedPrice)
                    : "0",
                  specifications: item.specifications || "",
                  remarks: item.remarks || "",
                });
              })
            : [createRfqItem()],
        );
      } catch (err) {
        if (isMounted) {
          setError(rfqService.getErrorMessage(err, "Failed to load RFQ"));
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadRecord();

    return () => {
      isMounted = false;
    };
  }, [canAccessForm, id, isEdit, rfqService]);

  const updateItem = (index, key, value, meta = null) => {
    setItems((previous) => {
      const next = [...previous];
      const nextItem = { ...next[index], [key]: value };

      if (key === "productId") {
        const product = productLookup.get(String(value)) || null;
        nextItem.uomId = resolveDefaultUomId(product, "purchase");
        nextItem.uomName = "";
        if (!nextItem.estimatedPrice || Number(nextItem.estimatedPrice) === 0) {
          nextItem.estimatedPrice = String(getEstimatedPrice(product) || 0);
        }
      }

      if (key === "uomId") {
        nextItem.uomName = value ? meta?.label || nextItem.uomName || "" : "";
      }

      next[index] = nextItem;
      return next;
    });
  };

  const syncSetupSection = async () => {
    if (!canAccessForm) {
      return;
    }

    setSetupSyncing(true);

    try {
      const nextRequisitions = await loadApprovedRequisitions();
      setApprovedRequisitions(nextRequisitions);
      await reloadMasterData();
    } catch (err) {
      setError(
        purchaseRequisitionService.getErrorMessage(
          err,
          "Failed to refresh RFQ setup data",
        ),
      );
    } finally {
      setSetupSyncing(false);
    }
  };

  const syncVendorSection = async () => {
    if (!canAccessForm) {
      return;
    }

    setVendorSyncing(true);

    try {
      await reloadMasterData();
    } finally {
      setVendorSyncing(false);
    }
  };

  const syncItemsSection = async () => {
    if (!canAccessForm) {
      return;
    }

    setItemsSyncing(true);

    try {
      if (form.prId && !isEdit) {
        const nextRequisitions = await loadApprovedRequisitions();
        setApprovedRequisitions(nextRequisitions);
      } else {
        await reloadMasterData();
      }
    } catch (err) {
      setError(
        purchaseRequisitionService.getErrorMessage(
          err,
          "Failed to refresh RFQ item sources",
        ),
      );
    } finally {
      setItemsSyncing(false);
    }
  };

  const handleSubmit = async (sendAfterSave = false) => {
    if (!canAccessForm) {
      setError(
        isEdit
          ? "You do not have permission to update RFQs."
          : "You do not have permission to create RFQs.",
      );
      return;
    }

    if (sendAfterSave && !canSubmit) {
      setError("You do not have permission to send RFQs.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        ...form,
        termsConditions: splitLines(form.termsConditionsText),
        deliveryTerms: splitLines(form.deliveryTermsText),
        paymentTerms: splitLines(form.paymentTermsText),
      };
      if (!form.rfqNo) {
        delete payload.rfqNo;
      }

      const manualItems = form.prId && !isEdit ? [] : items;
      const record = isEdit
        ? await rfqService.update(id, payload, manualItems)
        : await rfqService.create(payload, manualItems);

      const finalRecord =
        sendAfterSave &&
        !["sent", "closed", "cancelled"].includes(record.status)
          ? await rfqService.send(record.id)
          : record;

      toast.success(
        isEdit
          ? "RFQ updated"
          : sendAfterSave
            ? "RFQ created and sent"
            : "RFQ created",
      );
      prefetchNavigate(`/rfqs`, { source: "workflow-action" });
    } catch (err) {
      const message = rfqService.getErrorMessage(err, "Failed to save RFQ");
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const textareaClass =
    "w-full rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-[13px] text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-70 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200";
  const isRequisitionDriven = Boolean(form.prId) && !isEdit;
  const activeItems = isRequisitionDriven ? requisitionPreviewItems : items;

  useEffect(() => {
    const allowedVendorIds = new Set(
      scopedVendorOptions.map((option) => option.value),
    );

    if (
      !form.vendorIds.some(
        (vendorId) => !allowedVendorIds.has(String(vendorId)),
      )
    ) {
      return;
    }

    setForm((previous) => ({
      ...previous,
      vendorIds: previous.vendorIds.filter((vendorId) =>
        allowedVendorIds.has(String(vendorId)),
      ),
    }));
  }, [form.vendorIds, scopedVendorOptions]);

  const selectedVendorLabels = useMemo(
    () =>
      vendorOptions
        .filter((option) => form.vendorIds.includes(option.value))
        .map((option) => option.label),
    [form.vendorIds, vendorOptions],
  );

  const estimatedTotal = useMemo(
    () =>
      activeItems.reduce(
        (sum, item) =>
          sum + Number(item.quantity || 0) * Number(item.estimatedPrice || 0),
        0,
      ),
    [activeItems],
  );

  const selectedCompanyLabel = useMemo(
    () =>
      companyOptions.find((option) => option.value === String(form.companyId))
        ?.label || "Not selected",
    [companyOptions, form.companyId],
  );

  const selectedSectorLabel = useMemo(
    () =>
      sectorOptions.find((option) => option.value === String(form.sectorId))
        ?.label || "Not selected",
    [form.sectorId, sectorOptions],
  );

  const sourceModeLabel = useMemo(() => {
    if (isEdit && form.prId) {
      return "Existing requisition RFQ";
    }

    if (isRequisitionDriven) {
      return "Requisition driven";
    }

    return "Manual build";
  }, [form.prId, isEdit, isRequisitionDriven]);

  const contentStats = useMemo(
    () => ({
      termCount: splitLines(form.termsConditionsText).length,
      deliveryCount: splitLines(form.deliveryTermsText).length,
      paymentCount: splitLines(form.paymentTermsText).length,
    }),
    [form.deliveryTermsText, form.paymentTermsText, form.termsConditionsText],
  );

  if (loading || !masterDataReady) {
    return (
      <div className="py-20 text-center text-slate-500 dark:text-slate-400">
        Loading RFQ form...
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-16">
      {!canAccessForm && (
        <ScmAccessScopeNotice
          title="RFQ action not allowed"
          message={
            isEdit
              ? "This account does not have RFQ update permission, so the draft form is unavailable."
              : "This account does not have RFQ create permission, so the draft form is unavailable."
          }
        />
      )}

      <ScmPageHeader
        title={isEdit ? `Edit ${form.rfqNo}` : "Create RFQ"}
        subtitle="Rebuilt as a compact sourcing workspace with a live top summary strip and a planning sidebar."
        backLink="/rfqs"
      />

      {(error || masterDataError) && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error || masterDataError}
        </div>
      )}

      <section className="overflow-hidden rounded-[30px] bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.16),_transparent_28%),linear-gradient(145deg,_rgba(236,253,245,1),_rgba(240,253,250,0.98),_rgba(209,250,229,0.9))] p-5 shadow-[0_25px_50px_-30px_rgba(15,23,42,0.15)] dark:bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.28),_transparent_28%),linear-gradient(145deg,_rgba(2,6,23,1),_rgba(15,23,42,0.98),_rgba(6,78,59,0.9))] dark:shadow-[0_25px_50px_-30px_rgba(15,23,42,0.75)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-emerald-700 dark:text-emerald-300">
              RFQ Workspace
            </p>
            <h2 className="mt-1 text-lg font-black tracking-tight text-slate-900 dark:text-white">
              {form.rfqNo}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/65">
              {selectedRequisition
                ? `Sourcing from ${selectedRequisition.prNo} with vendor selection and commercial notes in one compact screen.`
                : "Build a manual RFQ with searchable selectors, compact item cards, and a tighter sourcing sidebar."}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-900/[0.05] px-4 py-3 text-right backdrop-blur-sm dark:bg-white/[0.08]">
            <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-500 dark:text-white/45">
              Source Mode
            </div>
            <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
              {sourceModeLabel}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-white/55">
              {selectedRequisition
                ? selectedRequisition.prNo
                : "No requisition linked"}
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <TopStat
            label="Vendors"
            value={form.vendorIds.length}
            hint={`${scopedVendorOptions.length} eligible in the current scope`}
          />
          <TopStat
            label="Items"
            value={activeItems.length}
            hint={
              isRequisitionDriven
                ? "pulled from the requisition"
                : "manual RFQ rows"
            }
          />
          {canReadPrice && (
            <>
              <TopStat
                label="Estimate"
                value={formatCurrency(estimatedTotal)}
                hint="current visible item plan"
              />
            </>
          )}
          <TopStat
            label="Due Date"
            value={formatDateLabel(form.dueDate)}
            hint="vendor quotation deadline"
          />
          <TopStat
            label="Validity"
            value={formatDateLabel(form.validityDate)}
            hint={`${formatScopeLabel(form.targetVendorCategory)} / ${formatScopeLabel(form.targetVendorType)}`}
          />
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <SectionCard
            eyebrow="Shell"
            title="RFQ setup"
            description="Core identifiers, requisition source, dates, and operating scope."
            action={
              <RefreshButton
                onClick={syncSetupSection}
                syncing={setupSyncing}
                disabled={formDisabled}
                label="Refresh setup"
              />
            }
          >
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <div>
                <LabelField htmlFor="rfqNo">RFQ Number</LabelField>
                <InputField
                  id="rfqNo"
                  value={form.rfqNo}
                  placeholder="Auto-generated after save"
                  isDisabled={true}
                />{" "}
              </div>

              <div>
                <LabelField htmlFor="prId">
                  Source Purchase Requisition
                </LabelField>
                <SearchableSelect
                  id="prId"
                  value={form.prId}
                  onChange={(event) => set("prId", event.target.value)}
                  options={approvedRequisitionOptions}
                  placeholder="Manual RFQ"
                  isClearable
                  disabled={formDisabled}
                />
              </div>

              <div>
                <LabelField htmlFor="currency">Currency</LabelField>
                <InputField
                  id="currency"
                  value={form.currency}
                  onChange={(event) => set("currency", event.target.value)}
                  isDisabled={formDisabled}
                />
              </div>

             <div>
        <LabelField htmlFor="companyId">Company</LabelField>
        <SearchableSelect
          id="companyId"
          value={form.companyId}
          onChange={(event) => {
            set("companyId", event.target.value);
            // Clear sector when company changes
            set("sectorId", "");
          }}
          options={companyOptions}
          placeholder={loading ? "Loading companies..." : "Select company"}
          disabled={formDisabled || loading}
        />
      </div>

      {/* Sector Field */}
      <div>
        <LabelField htmlFor="sectorId">Sector</LabelField>
        <SearchableSelect
          id="sectorId"
          value={form.sectorId || ""}
          onChange={(event) => set("sectorId", event.target.value)}
          options={sectorOptions}
          placeholder={
            loading && sectorOptions.length === 0
              ? "Loading sectors..."
              : "Select sector"
          }
          disabled={formDisabled || (loading && sectorOptions.length === 0)}
          filterOption={(option, input) =>
                    (option.data.searchLabel || "")
                      .toLowerCase()
                      .includes(input.toLowerCase())
                  }
        />
      </div>
              <div>
                <LabelField htmlFor="issueDate">Issue Date</LabelField>
                <DatePicker
                  id="issueDate"
                  value={form.issueDate}
                  onChange={(value) => set("issueDate", value)}
                  disabled={formDisabled}
                />
              </div>

              <div>
                <LabelField htmlFor="dueDate">Due Date</LabelField>
                <DatePicker
                  id="dueDate"
                  value={form.dueDate}
                  onChange={(value) => set("dueDate", value)}
                  min={form.issueDate}
                  disabled={formDisabled}
                />
              </div>

              <div>
                <LabelField htmlFor="validityDate">Validity Date</LabelField>
                <DatePicker
                  id="validityDate"
                  value={form.validityDate}
                  onChange={(value) => set("validityDate", value)}
                  min={form.dueDate || form.issueDate}
                  disabled={formDisabled}
                />
              </div>

              <div className="md:col-span-2 xl:col-span-3">
                <LabelField htmlFor="title">RFQ Title</LabelField>
                <InputField
                  id="title"
                  value={form.title}
                  onChange={(event) => set("title", event.target.value)}
                  placeholder="Short sourcing title"
                  isDisabled={formDisabled}
                />
              </div>
            </div>
          </SectionCard>

          <SectionCard
            eyebrow="Narrative"
            title="Commercial and narrative notes"
            description="Keep the long-text parts compact but visible in one screen section."
          >
            <div className="grid gap-3 xl:grid-cols-2">
              <div>
                <LabelField htmlFor="description">Description</LabelField>
                <textarea
                  id="description"
                  rows={4}
                  value={form.description}
                  onChange={(event) => set("description", event.target.value)}
                  placeholder="RFQ description"
                  className={textareaClass}
                  disabled={formDisabled}
                />
              </div>
              <div>
                <LabelField htmlFor="instructions">
                  Vendor Instructions
                </LabelField>
                <textarea
                  id="instructions"
                  rows={4}
                  value={form.instructions}
                  onChange={(event) => set("instructions", event.target.value)}
                  placeholder="What vendors need to follow"
                  className={textareaClass}
                  disabled={formDisabled}
                />
              </div>
            </div>

            <div className="mt-3 grid gap-3 xl:grid-cols-3">
              <div>
                <LabelField htmlFor="termsConditionsText">
                  Terms and Conditions
                </LabelField>
                <textarea
                  id="termsConditionsText"
                  rows={5}
                  value={form.termsConditionsText}
                  onChange={(event) =>
                    set("termsConditionsText", event.target.value)
                  }
                  placeholder="One rule per line"
                  className={textareaClass}
                  disabled={formDisabled}
                />
              </div>
              <div>
                <LabelField htmlFor="deliveryTermsText">
                  Delivery Terms
                </LabelField>
                <textarea
                  id="deliveryTermsText"
                  rows={5}
                  value={form.deliveryTermsText}
                  onChange={(event) =>
                    set("deliveryTermsText", event.target.value)
                  }
                  placeholder="One condition per line"
                  className={textareaClass}
                  disabled={formDisabled}
                />
              </div>
              <div>
                <LabelField htmlFor="paymentTermsText">
                  Payment Terms
                </LabelField>
                <textarea
                  id="paymentTermsText"
                  rows={5}
                  value={form.paymentTermsText}
                  onChange={(event) =>
                    set("paymentTermsText", event.target.value)
                  }
                  placeholder="One payment line per row"
                  className={textareaClass}
                  disabled={formDisabled}
                />
              </div>
            </div>
          </SectionCard>

          <SectionCard
            eyebrow="Suppliers"
            title="Vendor targeting"
            description="Set the RFQ scope first, then invite only the vendors that match the selected onboarding and business rules."
            action={
              <RefreshButton
                onClick={syncVendorSection}
                syncing={vendorSyncing}
                disabled={formDisabled}
                label="Refresh vendors"
              />
            }
          >
            <div className="space-y-3">
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_260px]">
                <div>
                  <LabelField htmlFor="targetVendorCategory">
                    Vendor Onboarding Scope
                  </LabelField>
                  <SearchableSelect
                    id="targetVendorCategory"
                    value={form.targetVendorCategory}
                    onChange={(event) =>
                      set("targetVendorCategory", event.target.value || "all")
                    }
                    options={VENDOR_CATEGORY_OPTIONS}
                    placeholder="All onboarding groups"
                    disabled={formDisabled}
                  />
                </div>

                <div>
                  <LabelField htmlFor="targetVendorType">
                    Vendor Business Type
                  </LabelField>
                  <SearchableSelect
                    id="targetVendorType"
                    value={form.targetVendorType}
                    onChange={(event) =>
                      set("targetVendorType", event.target.value || "all")
                    }
                    options={VENDOR_TYPE_OPTIONS}
                    placeholder="All business types"
                    disabled={formDisabled}
                  />
                </div>

                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/80 px-4 py-3 text-sm dark:border-emerald-900/40 dark:bg-emerald-950/20">
                  <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-600 dark:text-emerald-300">
                    Eligible pool
                  </div>
                  <div className="mt-1 text-2xl font-black text-emerald-900 dark:text-emerald-100">
                    {scopedVendorOptions.length}
                  </div>
                  <div className="mt-1 text-xs leading-5 text-emerald-700 dark:text-emerald-200">
                    {formatScopeLabel(form.targetVendorCategory)} vendors with{" "}
                    {formatScopeLabel(form.targetVendorType).toLowerCase()}{" "}
                    capability match this RFQ.
                  </div>
                </div>
              </div>

              <div>
                <LabelField htmlFor="vendorIds">Invite Vendors</LabelField>
                <SearchableSelect
                  id="vendorIds"
                  value={form.vendorIds}
                  onChange={(event) =>
                    set(
                      "vendorIds",
                      Array.isArray(event.target.value)
                        ? event.target.value
                        : [],
                    )
                  }
                  options={scopedVendorOptions}
                  placeholder="Search and select vendors"
                  isMultiple
                  isClearable
                  disabled={formDisabled}
                />
              </div>

              {selectedVendorLabels.length ? (
                <div className="flex flex-wrap gap-2">
                  {selectedVendorLabels.map((label) => (
                    <span
                      key={label}
                      className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-5 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  No vendors selected yet. Narrow the scope if needed, then use
                  the searchable multi-select above to build the invitation
                  list.
                </div>
              )}
            </div>
          </SectionCard>

          <SectionCard
            eyebrow="Items"
            title={
              isRequisitionDriven
                ? "Requisition-driven item preview"
                : "Manual RFQ item builder"
            }
            description={
              isRequisitionDriven
                ? "The selected requisition supplies the RFQ items automatically when the document is created."
                : "Manual RFQ rows now use compact stacked cards with searchable product selection."
            }
            action={
              <RefreshButton
                onClick={syncItemsSection}
                syncing={itemsSyncing}
                disabled={formDisabled}
                label={
                  isRequisitionDriven ? "Refresh preview" : "Refresh sources"
                }
              />
            }
          >
            {isRequisitionDriven ? (
              requisitionPreviewItems.length ? (
                <div className="space-y-3">
                  <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:bg-slate-900/50 dark:text-slate-300">
                    Items and pending quantities will be copied from{" "}
                    {selectedRequisition?.prNo || "the selected requisition"}{" "}
                    when you save this RFQ.
                  </div>

                  <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
                    <table className="min-w-full text-sm">
                      <thead className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                        <tr>
                          <th className="px-3 py-2.5">Product</th>
                          <th className="px-3 py-2.5">Qty</th>
                          <th className="px-3 py-2.5">Unit</th>
                          {canReadPrice && (
                            <>
                              <th className="px-3 py-2.5 text-right">
                                Est. Price
                              </th>
                              <th className="px-3 py-2.5 text-right">
                                Est. Total
                              </th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {requisitionPreviewItems.map((item, index) => (
                          <tr
                            key={
                              item.id ||
                              item.prItemId ||
                              item.productId ||
                              `rfq-preview-item-${index}`
                            }
                            className="border-t border-slate-100 dark:border-slate-700"
                          >
                            <td className="px-3 py-2.5 text-slate-700 dark:text-slate-200">
                              {item.productName}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                              {item.quantity}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                              {item.uomName || "-"}
                            </td>
                            <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-300">
                              {formatCurrency(item.estimatedPrice)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-slate-800 dark:text-slate-100">
                              {formatCurrency(
                                Number(item.quantity || 0) *
                                  Number(item.estimatedPrice || 0),
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <ScmEmptyState
                  icon="heroicons:rectangle-stack"
                  title="No requisition items available"
                  description="The selected requisition does not currently expose any pending RFQ items."
                />
              )
            ) : (
              <div className="space-y-3">
                {items.map((item, index) => {
                  const lineTotal =
                    Number(item.quantity || 0) *
                    Number(item.estimatedPrice || 0);

                  return (
                    <div
                      key={item.clientKey}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-900/40"
                    >
                      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">
                            RFQ Item {index + 1}
                          </p>
                          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {productOptions.find(
                              (option) => option.value === item.productId,
                            )?.label || "Search and choose a product"}
                          </p>
                        </div>
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setItems((previous) =>
                                previous.filter(
                                  (entry) => entry.clientKey !== item.clientKey,
                                ),
                              )
                            }
                            disabled={formDisabled}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-rose-900/20 dark:text-rose-200"
                          >
                            <Icon icon="heroicons:trash" width={14} />
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.8fr)_120px_120px_140px_140px]">
                        <div>
                          <LabelField htmlFor={`product-${index}`}>
                            Product
                          </LabelField>
                          <SearchableSelect
                            id={`product-${index}`}
                            value={item.productId}
                            onChange={(event) =>
                              updateItem(index, "productId", event.target.value)
                            }
                            options={productOptions}
                            filterOption={filterProductSelectOption}
                            onInputChange={handleProductInputChange}
                            isLoading={productSelectorLoading}
                            placeholder="Search product name, short name, or code"
                            disabled={formDisabled}
                          />
                        </div>

                        <div>
                          <LabelField htmlFor={`uom-${index}`}>Unit</LabelField>
                          <UomSelect
                            name={`uom-${index}`}
                            value={item.uomId}
                            onChange={(value, option) =>
                              updateItem(index, "uomId", value, option)
                            }
                            productId={item.productId}
                            usage="purchase"
                            disabled={formDisabled}
                          />
                        </div>

                        <div>
                          <LabelField htmlFor={`qty-${index}`}>Qty</LabelField>
                          <InputField
                            id={`qty-${index}`}
                            type="number"
                            min="0.0001"
                            step="0.0001"
                            value={item.quantity}
                            onChange={(event) =>
                              updateItem(index, "quantity", event.target.value)
                            }
                            isDisabled={formDisabled}
                          />
                        </div>

                        <div>
                          <LabelField htmlFor={`price-${index}`}>
                            Est. Price
                          </LabelField>
                          <InputField
                            id={`price-${index}`}
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.estimatedPrice}
                            onChange={(event) =>
                              updateItem(
                                index,
                                "estimatedPrice",
                                event.target.value,
                              )
                            }
                            isDisabled={formDisabled}
                          />
                        </div>

                        <div>
                          <LabelField>Line Total</LabelField>
                          <div className="flex h-[30px] items-center rounded border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100">
                            {formatCurrency(lineTotal)}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 grid gap-3 xl:grid-cols-2">
                        <div>
                          <LabelField htmlFor={`specifications-${index}`}>
                            Specifications
                          </LabelField>
                          <InputField
                            id={`specifications-${index}`}
                            value={item.specifications}
                            onChange={(event) =>
                              updateItem(
                                index,
                                "specifications",
                                event.target.value,
                              )
                            }
                            placeholder="Optional specs"
                            isDisabled={formDisabled}
                          />
                        </div>
                        <div>
                          <LabelField htmlFor={`remarks-${index}`}>
                            Remarks
                          </LabelField>
                          <InputField
                            id={`remarks-${index}`}
                            value={item.remarks}
                            onChange={(event) =>
                              updateItem(index, "remarks", event.target.value)
                            }
                            placeholder="Optional remarks"
                            isDisabled={formDisabled}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() =>
                    setItems((previous) => [...previous, createRfqItem()])
                  }
                  disabled={formDisabled}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Icon icon="heroicons:plus" width={14} />
                  Add Item
                </button>
              </div>
            )}
          </SectionCard>

          <div className="rounded-[28px] border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-800 sm:p-5">
            <ScmActionButton
              icon="heroicons:check"
              label={
                saving ? "Saving..." : isEdit ? "Update RFQ" : "Save as Draft"
              }
              variant="primary"
              onClick={() => handleSubmit(false)}
              disabled={formDisabled}
            />

            <ScmActionButton
              icon="heroicons:paper-airplane"
              label={
                saving ? "Saving..." : isEdit ? "Update & Send" : "Save & Send"
              }
              variant="info"
              onClick={() => handleSubmit(true)}
              disabled={formDisabled || !canSubmit}
            />

            <ScmActionButton
              icon="heroicons:arrow-path"
              label="Reset"
              variant="warning"
              onClick={handleReset}
              disabled={saving}
            />

            <ScmActionButton
              icon="heroicons:x-mark"
              label="Cancel"
              variant="secondary"
              onClick={() =>
                prefetchNavigate(isEdit ? `/rfq-details/${id}` : "/rfqs", {
                  source: "action-button",
                })
              }
              disabled={saving}
            />
          </div>
        </div>

        <aside className="space-y-4">
          <SectionCard
            eyebrow="Sidebar"
            title="Planning snapshot"
            description="Compact side context while the main column stays focused on inputs."
          >
            <div className="space-y-3">
              <SidebarRow label="Mode" value={sourceModeLabel} />
              <SidebarRow
                label="Company"
                value={selectedCompanyLabel}
                muted={selectedCompanyLabel === "Not selected"}
              />
              <SidebarRow
                label="Sector"
                value={selectedSectorLabel}
                muted={selectedSectorLabel === "Not selected"}
              />
              <SidebarRow
                label="Vendor Scope"
                value={formatScopeLabel(form.targetVendorCategory)}
                muted={form.targetVendorCategory === "all"}
              />
              <SidebarRow
                label="Business Type"
                value={formatScopeLabel(form.targetVendorType)}
                muted={form.targetVendorType === "all"}
              />
              <SidebarRow
                label="Issue"
                value={formatDateLabel(form.issueDate)}
              />
              <SidebarRow
                label="Deadline"
                value={formatDateLabel(form.dueDate)}
                muted={!form.dueDate}
              />
              <SidebarRow
                label="Validity"
                value={formatDateLabel(form.validityDate)}
                muted={!form.validityDate}
              />
              <SidebarRow label="Currency" value={form.currency || "BDT"} />
              <SidebarRow
                label="Send Access"
                value={canSubmit ? "Available" : "Draft only"}
                muted={!canSubmit}
              />
            </div>
          </SectionCard>

          <SectionCard
            eyebrow="Requisition"
            title="Source reference"
            description="A quick side readout of the linked requisition, if one is selected."
          >
            {selectedRequisition ? (
              <div className="space-y-3">
                <SidebarRow
                  label="PR Number"
                  value={selectedRequisition.prNo}
                />
                <SidebarRow
                  label="Title"
                  value={
                    selectedRequisition.title ||
                    selectedRequisition.justification ||
                    "Approved requisition"
                  }
                  muted={
                    !selectedRequisition.title &&
                    !selectedRequisition.justification
                  }
                />
                <SidebarRow
                  label="Items"
                  value={selectedRequisition.items?.length || 0}
                />
                <SidebarRow
                  label="Source Company"
                  value={selectedRequisition.company?.nameEn || "-"}
                  muted={!selectedRequisition.company?.nameEn}
                />
                <SidebarRow
                  label="Source Sector"
                  value={selectedRequisition.sector?.name || "-"}
                  muted={!selectedRequisition.sector?.name}
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-5 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                This RFQ is currently being created manually. Link an approved
                requisition to auto-populate the item set.
              </div>
            )}
          </SectionCard>

          <SectionCard
            eyebrow="Suppliers"
            title="Vendor shortlist"
            description="Compact sidebar confirmation of the invitation list."
          >
            {selectedVendorLabels.length ? (
              <div className="space-y-2">
                {selectedVendorLabels.slice(0, 8).map((label) => (
                  <div
                    key={label}
                    className="rounded-2xl bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 dark:bg-slate-900/50 dark:text-slate-200"
                  >
                    {label}
                  </div>
                ))}
                {selectedVendorLabels.length > 8 && (
                  <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
                    +{selectedVendorLabels.length - 8} more selected
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-5 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                The invitation list is still empty. {scopedVendorOptions.length}{" "}
                vendors currently match the active scope.
              </div>
            )}
          </SectionCard>

          <SectionCard
            eyebrow="Content"
            title="Commercial density"
            description="A quick count of the structured note blocks on this RFQ."
          >
            <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-1">
              <div className="rounded-2xl bg-slate-50 px-3 py-3 dark:bg-slate-900/50">
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
                  Terms
                </div>
                <div className="mt-1 text-lg font-black text-slate-900 dark:text-slate-100">
                  {contentStats.termCount}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 px-3 py-3 dark:bg-slate-900/50">
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
                  Delivery
                </div>
                <div className="mt-1 text-lg font-black text-slate-900 dark:text-slate-100">
                  {contentStats.deliveryCount}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 px-3 py-3 dark:bg-slate-900/50">
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
                  Payment
                </div>
                <div className="mt-1 text-lg font-black text-slate-900 dark:text-slate-100">
                  {contentStats.paymentCount}
                </div>
              </div>
            </div>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}