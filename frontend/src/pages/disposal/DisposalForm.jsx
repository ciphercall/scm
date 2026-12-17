import React, { useEffect, useMemo, useState, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  ScmSearchableSelect,
  UomSelect,
} from "@/components/scm";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DisposalService from "@/services/DisposalService";
import ProductService from "@/services/ProductService";
import SectorService from "@/services/SectorService";
import WastageService from "@/services/WastageService";
import { filterSectorOptionsByAccess } from "@/utils/scmSectorAccess";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import {
  normalizeUomFromApi,
  resolveDefaultUomId,
  resolveUomConversionFactor,
} from "@/utils/uomUtils";
import {
  formatProductOptionLabel,
  getProductBaseName,
  resolveProductUnitCostFromCatalog,
} from "@/utils/scmProduct";
import useSidebar from "@/hooks/useSidebar";

import { todayDate } from "@/utils/dateOnly";

const disposalService = new DisposalService();
const productService = new ProductService();
const sectorService = new SectorService();
const wastageService = new WastageService();

function renderProductOptionLabel(option = {}) {
  const product = option?.raw;

  // Synthetic/fallback entries without a raw product record just show
  // their plain label.
  if (!product) {
    return option?.label || "";
  }

  const category = product?.category?.name || product?.categoryName || "";
  const subCategory =
    product?.subCategory?.subCategoryName || product?.subCategoryName || "";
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

const emptyItem = {
  id: null,
  productId: "",
  sectorId: "",
  quantity: 1,
  uomId: "",
  uomName: "",
  // conversionFactor: how many base (stock) units make up 1 selected UOM
  // unit. bookValue/recoveryValue are totals carried from the wastage
  // record, not per-unit rates, so unlike Issue/Vendor Return/Wastage this
  // factor isn't used to rescale a price — it's kept so the backend can
  // reconcile stock in base units via baseQuantity.
  conversionFactor: 1,
  bookValue: 0,
  recoveryValue: 0,
  batchNo: "",
  remarks: "",
};
let disposalItemKeyCounter = 0;

function createDisposalItem(overrides = {}) {
  disposalItemKeyCounter += 1;

  return {
    ...emptyItem,
    ...overrides,
    clientKey:
      overrides.clientKey ||
      overrides.id ||
      overrides.wastageItemId ||
      `disposal-item-${disposalItemKeyCounter}`,
  };
}

function today() {
  return todayDate();
}

export default function DisposalForm() {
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
  const [existingItems, setExistingItems] = useState([]);
  const [wastageRecords, setWastageRecords] = useState([]);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.disposal.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.disposal.update],
    user?.permissions || [],
  );
  const canSubmit = isEditMode ? canUpdate : canCreate;
  const [form, setForm] = useState({
    wastageId: "",
    sectorId: "",
    sectorIds: [],
    disposalDate: today(),
    disposalMethod: "write_off",
    description: "",
    disposedTo: "",
    disposedToContact: "",
    invoiceNo: "",
    remarks: "",
  });
  const [items, setItems] = useState([createDisposalItem()]);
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

  function buildItemsFromWastage(record) {
    const wastageItems = record?.items || [];

    return wastageItems.length
      ? wastageItems.map((item) => {
          const normalizedUom = normalizeUomFromApi(item);

          return createDisposalItem({
            id: null,
            productId: String(item.productId || ""),
            quantity: item.quantity || 1,
            uomId: normalizedUom.uomId || resolveDefaultUomId(item),
            uomName: normalizedUom.uomName,
            conversionFactor: normalizedUom.conversionFactor || 1,
            bookValue: item.totalCost || item.unitCost || 0,
            recoveryValue: 0,
            batchNo: item.batchNo || "",
            remarks: "",
            wastageItemId: item.id,
            sectorId: String(item.sectorId || record?.sectorId || ""),
          });
        })
      : [createDisposalItem()];
  }

  const loadDisposalContext = async () => {
    setError("");

    try {
      const [sectorList, wastageList] = await Promise.all([
        sectorService.getSectorFilterList(),
        wastageService.getAll({ limit: 1000 }),
      ]);

      setSectors(sectorService.normalizeList(sectorList));

      let nextWastageRecords = Array.isArray(
        wastageList?.items || wastageList?.data,
      )
        ? wastageList?.items || wastageList?.data
        : [];
      const selectedWastageId = form.wastageId;

      if (
        selectedWastageId &&
        !nextWastageRecords.some(
          (record) => String(record.id) === String(selectedWastageId),
        )
      ) {
        const currentSource = await wastageService
          .getOne(selectedWastageId)
          .catch(() => null);

        if (currentSource) {
          nextWastageRecords = [currentSource, ...nextWastageRecords];
        }
      }

      setWastageRecords(nextWastageRecords);
    } catch (loadError) {
      const message = disposalService.getErrorMessage(
        loadError,
        "Failed to refresh disposal context.",
      );
      setError(message);
      toast.error(message);
    }
  };

  const loadDisposalProducts = async () => {
    setError("");

    try {
      const productList = await productService.getSelector({
        status: "approved",
        limit: 10000,
      });
      setProducts(productService.normalizeList(productList));
    } catch (loadError) {
      const message = disposalService.getErrorMessage(
        loadError,
        "Failed to refresh disposal products.",
      );
      setError(message);
      toast.error(message);
    }
  };

  const syncDisposalContextSection = async () => {
    setContextSyncing(true);
    try {
      await loadDisposalContext();
    } finally {
      setContextSyncing(false);
    }
  };

  const syncDisposalItemsSection = async () => {
    setItemsSyncing(true);
    try {
      await loadDisposalProducts();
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
        const [sectorList, productList, wastageList, existingRecord] =
          await Promise.all([
            sectorService.getSectorFilterList(),
            productService.getSelector({ status: "approved", limit: 10000 }),
            wastageService.getAll({ limit: 1000 }),
            isEditMode ? disposalService.getOne(id) : Promise.resolve(null),
          ]);

        if (!active) {
          return;
        }

        setSectors(sectorService.normalizeList(sectorList));
        setProducts(productService.normalizeList(productList));
        let nextWastageRecords = Array.isArray(
          wastageList?.items || wastageList?.data,
        )
          ? wastageList?.items || wastageList?.data
          : [];

        if (existingRecord) {
          if (
            existingRecord.wastageId &&
            !nextWastageRecords.some(
              (record) =>
                String(record.id) === String(existingRecord.wastageId),
            )
          ) {
            const currentSource = await wastageService
              .getOne(existingRecord.wastageId)
              .catch(() => null);
            if (currentSource) {
              nextWastageRecords = [currentSource, ...nextWastageRecords];
            }
          }
          setForm({
            wastageId: existingRecord.wastageId || "",
            sectorId: existingRecord.sectorId || "",
            sectorIds: (existingRecord.sectorIds?.length
              ? existingRecord.sectorIds
              : [existingRecord.sectorId]
            )
              .filter(Boolean)
              .map(String),
            disposalDate: existingRecord.disposalDate || today(),
            disposalMethod: existingRecord.disposalMethod || "write_off",
            description: existingRecord.description || "",
            disposedTo: existingRecord.disposedTo || "",
            disposedToContact: existingRecord.disposedToContact || "",
            invoiceNo: existingRecord.invoiceNo || "",
            remarks: existingRecord.remarks || "",
          });
          setItems(
            existingRecord.items?.length
              ? existingRecord.items.map((item) => {
                  const normalizedUom = normalizeUomFromApi(item);

                  return createDisposalItem({
                    id: item.id,
                    productId: item.productId || "",
                    quantity: item.quantity || 1,
                    uomId: normalizedUom.uomId || resolveDefaultUomId(item),
                    uomName: normalizedUom.uomName,
                    conversionFactor: normalizedUom.conversionFactor || 1,
                    bookValue: item.bookValue || 0,
                    recoveryValue: item.recoveryValue || 0,
                    batchNo: item.batchNo || "",
                    remarks: item.remarks || "",
                    wastageItemId: item.wastageItemId || null,
                    sectorId: item.sectorId
                      ? String(item.sectorId)
                      : String(existingRecord.sectorId || ""),
                  });
                })
              : [createDisposalItem()],
          );
          setExistingItems(existingRecord.items || []);
        }

        setWastageRecords(nextWastageRecords);
      } catch (loadError) {
        if (active) {
          setError(
            disposalService.getErrorMessage(
              loadError,
              "Failed to load the disposal form.",
            ),
          );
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

  useEffect(() => {
    if (sectors.length === 1 && !form.sectorId) {
      setForm((current) => ({
        ...current,
        sectorId: String(sectors[0].id),
        sectorIds: [String(sectors[0].id)],
      }));
    }
  }, [form.sectorId, sectors]);

  // Stage A, client-side: only offer sectors this user manages (admin/
  // super admin bypass sees the full list). `sectors` itself stays
  // unfiltered so lookups for an existing/edit record keep working.
  const accessibleSectors = useMemo(
    () => filterSectorOptionsByAccess(sectors, user),
    [sectors, user],
  );

  // Source Wastage Record only lists records from the currently selected
  // sector. Left unfiltered while no sector is chosen yet, so the existing
  // "pick a wastage record first" flow (handleWastageChange auto-fills the
  // sector from the record) still works. The already-selected record is
  // always kept visible even if it falls outside the current sector match.
  const sectorScopedWastageRecords = useMemo(() => {
    if (!form.sectorId) return wastageRecords;

    const matches = wastageRecords.filter((record) => {
      // A multi-sector wastage matches any of its sectors, not just the primary one.
      const recordSectorIds = [
        record.sector?.id ?? record.sectorId,
        ...(record.sectorIds || []),
      ]
        .filter(Boolean)
        .map(String);
      return recordSectorIds.includes(String(form.sectorId));
    });

    if (
      form.wastageId &&
      !matches.some((record) => String(record.id) === String(form.wastageId))
    ) {
      const selected = wastageRecords.find(
        (record) => String(record.id) === String(form.wastageId),
      );
      if (selected) return [selected, ...matches];
    }

    return matches;
  }, [wastageRecords, form.sectorId, form.wastageId]);

  const updateForm = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  const sectorNameById = useMemo(
    () =>
      new Map(
        sectors.map((s) => [String(s.id), s.name || s.salesPointName || s.id]),
      ),
    [sectors],
  );
  const handlePrimarySectorChange = (value) =>
    setForm((current) => ({
      ...current,
      sectorId: value,
      // With a source wastage the disposal keeps every wastage sector;
      // without one it is simply the chosen sector.
      sectorIds: !value
        ? []
        : current.wastageId
          ? [...new Set([value, ...current.sectorIds.map(String)])]
          : [value],
    }));
  const updateItem = (index, key, value) =>
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [key]: value } : item,
      ),
    );
  const handleProductChange = async (index, productId) => {
    if (!productId) {
      setItems((c) =>
        c.map((item, i) =>
          i === index
            ? {
                ...item,
                productId: "",
                uomId: "",
                uomName: "",
                conversionFactor: 1,
                bookValue: 0,
                recoveryValue: 0,
                batchNo: "",
              }
            : item,
        ),
      );
      return;
    }

    const p = products.find((pr) => String(pr.id) === String(productId));
    const normalizedUom = normalizeUomFromApi(p || {});
    const unitCost = await resolveProductUnitCostFromCatalog(
      p,
      productId,
      productService,
    );
    setItems((c) =>
      c.map((item, i) => {
        if (i !== index) return item;
        const quantity = Number(item.quantity) || 1;
        return {
          ...item,
          productId,
          uomId: normalizedUom.uomId || resolveDefaultUomId(p || {}),
          uomName: normalizedUom.uomName,
          conversionFactor: 1,
          bookValue: Number((unitCost * quantity).toFixed(4)),
        };
      }),
    );
  };

  const productOptions = useMemo(
    () =>
      products.map((product) => ({
        value: String(product.id),
        label: formatProductOptionLabel(product),
        raw: product,
      })),
    [products],
  );

  // Resolve the disposal UOM for a line, mirroring Stock Issue / Vendor
  // Return / Wastage. bookValue and recoveryValue are totals carried from
  // the wastage record, so they aren't rescaled here — only the conversion
  // factor (used for baseQuantity on submit) is updated.
  const updateLineUom = async (index, value, option) => {
    const currentItem = items[index];
    const productId = currentItem?.productId;

    let conversionFactor = 1;

    if (option?.conversionFactor) {
      conversionFactor = Number(option.conversionFactor) || 1;
    } else if (productId && value) {
      try {
        const options = await productService.getUnitOptions(productId, {
          usage: "disposal",
        });
        conversionFactor = resolveUomConversionFactor(
          value,
          options,
          currentItem,
        );
      } catch (err) {
        console.error("Failed to resolve disposal UOM conversion factor:", err);
      }
    }

    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              uomId: value,
              uomName: option?.label || item.uomName,
              conversionFactor,
            }
          : item,
      ),
    );
  };

  const handleWastageChange = async (wastageId) => {
    updateForm("wastageId", wastageId);

    if (!wastageId) {
      setForm((current) => ({
        ...current,
        sectorIds: current.sectorId ? [current.sectorId] : [],
      }));
      setItems([createDisposalItem({ sectorId: form.sectorId })]);
      return;
    }

    try {
      // Always fetch full wastage details
      const record = await wastageService.getOne(wastageId);

      if (!record) {
        return;
      }

      // Auto fill sector(s): primary first, then every other sector the wastage spans
      const primarySectorId = record.sector?.id
        ? String(record.sector.id)
        : String(record.sectorId || "");
      const wastageSectorIds = [
        ...new Set(
          [primarySectorId, ...(record.sectorIds || [])]
            .filter(Boolean)
            .map(String),
        ),
      ];
      setForm((current) => ({
        ...current,
        sectorId: primarySectorId,
        sectorIds: wastageSectorIds,
      }));

      // Get wastage items
      const wastageItems = Array.isArray(record.items) ? record.items : [];

      // Auto fill products
      if (wastageItems.length > 0) {
        const mappedItems = wastageItems.map((item) => {
          const normalizedUom = normalizeUomFromApi(item);

          return createDisposalItem({
            id: null,

            productId: String(item.productId || item.product?.id || ""),

            quantity: String(Number(item.quantity || item.wastageQty || 1)),

            uomId: normalizedUom.uomId || resolveDefaultUomId(item),
            uomName: normalizedUom.uomName,
            conversionFactor: normalizedUom.conversionFactor || 1,

            bookValue: Number(
              item.totalCost || item.bookValue || item.unitCost || 0,
            ),

            recoveryValue: 0,

            batchNo: item.batchNo || "",

            remarks: "",

            wastageItemId: item.id || null,

            // Each line keeps the sector it was wasted from
            sectorId: String(item.sectorId || primarySectorId || ""),
          });
        });

        setItems(mappedItems);
      } else {
        setItems([createDisposalItem()]);
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to load wastage items");
    }
  };

  async function handleSubmit() {
    if (!canSubmit) {
      toast.error(
        `You do not have permission to ${isEditMode ? "update" : "create"} disposal records.`,
      );
      return;
    }

    const validItems = items
      .map((item) => {
        const quantity = Number(item.quantity);
        const conversionFactor = Number(item.conversionFactor || 1);

        return {
          ...item,
          productId: Number(item.productId),
          sectorId: Number(item.sectorId || form.sectorId) || null,
          quantity,
          uomId: item.uomId ? Number(item.uomId) : null,
          conversionFactor,
          // Base (stock) quantity this disposal line represents, so the
          // backend can post it against stock without re-deriving factors.
          baseQuantity: Number.isFinite(quantity)
            ? Number((quantity * conversionFactor).toFixed(4))
            : 0,
          bookValue: Number(item.bookValue || 0),
          recoveryValue: Number(item.recoveryValue || 0),
        };
      })
      .filter((item) => item.productId && item.quantity > 0);

    if (!form.sectorId || !form.disposalDate || !form.disposalMethod) {
      toast.error("Sector, disposal date, and method are required.");
      return;
    }

    if (validItems.length === 0) {
      toast.error(
        "Add at least one disposal line with a product and quantity.",
      );
      return;
    }

    setSaving(true);
    setError("");

    try {
      const sector = sectors.find(
        (s) => String(s.id) === String(form.sectorId),
      );
      // Primary sector first, then the form's other sectors, then any line sector.
      const finalSectorIds = [
        ...new Set(
          [
            form.sectorId,
            ...form.sectorIds,
            ...validItems.map((item) => item.sectorId),
          ]
            .filter(Boolean)
            .map(Number),
        ),
      ];
      const payload = {
        companyId: sector?.companyId ? Number(sector.companyId) : null,
        sectorId: Number(form.sectorId),
        sectorIds: finalSectorIds,
        wastageId: form.wastageId ? Number(form.wastageId) : null,
        disposalDate: form.disposalDate,
        disposalMethod: form.disposalMethod,
        description: form.description || null,
        disposedTo: form.disposedTo || null,
        disposedToContact: form.disposedToContact || null,
        invoiceNo: form.invoiceNo || null,
        remarks: form.remarks || null,
        items: validItems.map((item) => ({
          productId: item.productId,
          wastageItemId: item.wastageItemId ? Number(item.wastageItemId) : null,
          sectorId: item.sectorId || null,
          quantity: item.quantity,
          uomId: item.uomId,
          conversionFactor: item.conversionFactor,
          baseQuantity: item.baseQuantity,
          bookValue: item.bookValue,
          recoveryValue: item.recoveryValue,
          batchNo: item.batchNo || null,
          remarks: item.remarks || null,
        })),
      };

      const record = isEditMode
        ? await disposalService.update(id, payload)
        : await disposalService.create(payload);

      if (isEditMode) {
        await disposalService.syncItems(record.id, validItems, existingItems);
      }

      toast.success(`Disposal ${isEditMode ? "updated" : "created"}.`);
      prefetchNavigate(`/disposal`, { source: "workflow-action" });
    } catch (saveError) {
      const message = disposalService.getErrorMessage(
        saveError,
        `Unable to ${isEditMode ? "update" : "create"} the disposal record.`,
      );
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        Loading disposal form...
      </div>
    );
  }

  return (
    <div>
      {!canSubmit && (
        <div className="mb-4">
          <ScmAccessScopeNotice
            title={`Disposal ${isEditMode ? "update" : "create"} not allowed`}
            message={`This account does not have disposal ${isEditMode ? "update" : "create"} permission, so the disposal form is unavailable.`}
          />
        </div>
      )}
      <ScmPageHeader
        title={
          isEditMode ? "Update Disposal Decision" : "New Disposal Decision"
        }
        subtitle="Choose recovery or full write-off for unusable stock"
        backLink="/disposal"
      />
      {error && (
        <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}
      <ScmDetailSection
        title="Disposal context"
        className="mb-6"
        onSync={syncDisposalContextSection}
        syncing={loading || contextSyncing}
        syncDisabled={loading || contextSyncing || saving || !canSubmit}
        syncLabel="Sync disposal context"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Source Wastage Record
            <select
              value={form.wastageId}
              onChange={(event) => handleWastageChange(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">Select wastage record</option>
              {sectorScopedWastageRecords.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.wastageNo || `WST-${w.id}`} – {w.wastageType} (
                  {w.items?.length || 0} items)
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Sector *
            <select
              value={form.sectorId}
              onChange={(event) =>
                handlePrimarySectorChange(event.target.value)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">Select sector</option>
              {accessibleSectors.map((sector) => (
                <option key={sector.id} value={sector.id}>
                  {sector.name || sector.salesPointName || sector.id}
                </option>
              ))}
            </select>
            {form.sectorIds.length > 1 ? (
              <span className="mt-2 flex flex-wrap items-center gap-1 text-xs font-normal text-slate-500 dark:text-slate-400">
                All sectors:
                {form.sectorIds.map((sectorId) => (
                  <span
                    key={sectorId}
                    className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                  >
                    {sectorNameById.get(String(sectorId)) || sectorId}
                  </span>
                ))}
              </span>
            ) : null}
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Date *
            <input
              type="date"
              value={form.disposalDate}
              onChange={(event) =>
                updateForm("disposalDate", event.target.value)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Method *
            <select
              value={form.disposalMethod}
              onChange={(event) =>
                updateForm("disposalMethod", event.target.value)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="scrap_sale">Scrap Sale</option>
              <option value="destruction">Destruction</option>
              <option value="donation">Donation</option>
              <option value="recycling">Recycling</option>
              <option value="auction">Auction</option>
              <option value="write_off">Write Off</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Disposed To
            <input
              value={form.disposedTo}
              onChange={(event) => updateForm("disposedTo", event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Contact
            <input
              value={form.disposedToContact}
              onChange={(event) =>
                updateForm("disposedToContact", event.target.value)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Invoice No
            <input
              value={form.invoiceNo}
              onChange={(event) => updateForm("invoiceNo", event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
            Description
            <textarea
              rows={3}
              value={form.description}
              onChange={(event) =>
                updateForm("description", event.target.value)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
        </div>
      </ScmDetailSection>
      <ScmDetailSection
        title="Items"
        className="mb-6"
        onSync={syncDisposalItemsSection}
        syncing={loading || itemsSyncing}
        syncDisabled={loading || itemsSyncing || saving || !canSubmit}
        syncLabel="Sync disposal items"
      >
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs font-semibold uppercase text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2">Sector</th>
                <th className="px-3 py-2 text-right">Qty</th>
                <th className="px-3 py-2">UOM</th>
                <th className="px-3 py-2 text-right">Book Value</th>
                <th className="px-3 py-2 text-right">Recovery</th>
                <th className="px-3 py-2">Batch</th>
                <th className="px-3 py-2">Remarks</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr
                  key={item.clientKey}
                  className="border-b border-slate-100 dark:border-slate-700"
                >
                  <td className="px-3 py-2 text-slate-500">{index + 1}</td>
                  <td className="min-w-[400px] px-3 py-2">
                    <ScmSearchableSelect
                      value={item.productId}
                      onChange={(value) => handleProductChange(index, value)}
                      options={productOptions}
                      formatOptionLabel={renderProductOptionLabel}
                      placeholder="Select product"
                      isClearable={true}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
                    {sectorNameById.get(
                      String(item.sectorId || form.sectorId),
                    ) || "-"}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      min="0.0001"
                      step="0.0001"
                      value={item.quantity}
                      onChange={(event) =>
                        updateItem(index, "quantity", event.target.value)
                      }
                      className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    />
                  </td>
                  <td className="min-w-[100px] px-3 py-2">
                    <UomSelect
                      value={item.uomId}
                      onChange={(value, option) =>
                        updateLineUom(index, value, option)
                      }
                      productId={item.productId}
                      usage="disposal"
                      disabled={!item.productId}
                      className="w-28"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.bookValue}
                      onChange={(event) =>
                        updateItem(index, "bookValue", event.target.value)
                      }
                      className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-right text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.recoveryValue}
                      onChange={(event) =>
                        updateItem(index, "recoveryValue", event.target.value)
                      }
                      className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-right text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      value={item.batchNo}
                      onChange={(event) =>
                        updateItem(index, "batchNo", event.target.value)
                      }
                      className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      value={item.remarks}
                      onChange={(event) =>
                        updateItem(index, "remarks", event.target.value)
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    />
                  </td>
                  <td className="px-3 py-2">
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setItems((current) =>
                            current.filter(
                              (entry) => entry.clientKey !== item.clientKey,
                            ),
                          )
                        }
                        className="text-red-500 hover:text-red-700"
                      >
                        x
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button
          type="button"
          onClick={() =>
            setItems((current) => [
              ...current,
              createDisposalItem({ sectorId: form.sectorId }),
            ])
          }
          className="mt-4 text-sm font-semibold text-green-600 hover:text-green-700"
        >
          + Add disposal line
        </button>
      </ScmDetailSection>
      <ScmDetailSection title="Remarks" className="mb-6">
        <textarea
          rows={3}
          value={form.remarks}
          onChange={(event) => updateForm("remarks", event.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
        />
      </ScmDetailSection>
      <div className="flex flex-wrap gap-3">
        <ScmActionButton
          icon="heroicons:check"
          label={
            saving
              ? "Saving..."
              : isEditMode
                ? "Update Disposal"
                : "Save Disposal"
          }
          variant="primary"
          onClick={handleSubmit}
          disabled={!canSubmit || saving}
        />
        <ScmActionButton
          icon="heroicons:x-mark"
          label="Cancel"
          variant="secondary"
          onClick={() =>
            prefetchNavigate("/disposal", { source: "action-button" })
          }
        />
      </div>
    </div>
  );
}
