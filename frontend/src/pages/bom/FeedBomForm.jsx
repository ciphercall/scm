import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { ScmAccessScopeNotice, ScmAsyncProductSelect, ScmPageHeader } from "@/components/scm";
import ScmSearchableSelect from "@/components/scm/ScmSearchableSelect";
import useProductSelectorSearch from "@/hooks/useProductSelectorSearch";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { BOM_CATEGORY_OPTIONS, UOM_TOTAL_ACCENTS, buildUomTotals } from "@/constant/bomOptions";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import BomService from "@/services/BomService";
import CompanyService from "@/services/CompanyService";
import SectorService, { sectorLabel } from "@/services/SectorService";
import UnitService from "@/services/UnitService";
import { productOptionLabelRenderer } from "@/utils/scmProduct";
import { toast } from "react-toastify";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

const bomService = BomService.forScope("feed"); // Finished Feed category only
const companyService = new CompanyService();
const sectorService = new SectorService();
const unitService = new UnitService();
const FEED_CATEGORY = "Finished Feed";
const emptyComp = { id: null, productId: "", quantity: 1, scrapPercent: 0, unitCost: 0, uom: "", remarks: "" };

// Match the Work Order secret-name behaviour exactly:
// - non-secret product: always show productName
// - secret-coded product + toggle OFF: show secretCode (masked/code name)
// - secret-coded product + permitted toggle ON: show real productName
function secretAwareName(product, fallbackName, canViewSecretName, revealSecretNames) {
  if (!product?.isSecretCode) {
    return fallbackName || product?.productName || "Unknown Product";
  }
  if (canViewSecretName && revealSecretNames) {
    return product?.productName || fallbackName || "Unknown Product";
  }
  return product?.secretCode || "Secret-coded product";
}

// Highest quantity first ("desc") or lowest first ("asc").
function sortComponentsByQty(list, order = "desc") {
  return [...list].sort((a, b) => {
    const diff = (Number(a.quantity) || 0) - (Number(b.quantity) || 0);
    return order === "desc" ? -diff : diff;
  });
}

function todayValue() {
  return new Date().toISOString().slice(0, 10);
}

function isActiveUnit(unit) {
  const status = String(unit?.status ?? "").trim().toLowerCase();
  return !status || status === "active";
}

function normalizeActiveUnits(raw) {
  const list = Array.isArray(raw) ? raw : [];
  return [...list]
    .filter(isActiveUnit)
    .sort((a, b) => String(a?.name || "").localeCompare(String(b?.name || "")));
}

function unitNameForProduct(product, units) {
  if (!product) {
    return "";
  }

  const unitList = Array.isArray(units) ? units : [];

  const unitRefCandidates = [
    product.unitId,
    product.uomId,
    product.unit_id,
    product.defaultIssueUomId,
    product.defaultPurchaseUomId,
    product.defaultTransferUomId,
    product.defaultSaleUomId,
    product.unit?.id,
  ];
  for (const ref of unitRefCandidates) {
    if (ref === undefined || ref === null || ref === "") continue;
    const match = unitList.find(
      (entry) => String(entry.id ?? entry.unitId ?? entry.value) === String(ref),
    );
    if (match) {
      const name = match.name ?? match.unitName ?? match.label;
      if (name) return String(name).trim();
    }
  }

  const directNameCandidates = [product.unit?.name, product.uom, product.unitName, product.unit];
  for (const candidate of directNameCandidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }

  return "";
}

function unitCostFromProduct(product) {
  if (!product) {
    return 0;
  }
  const candidates = [
    product.unitCost,
    product.basePrice,
    product.lastPurchasePrice,
    product.averagePurchasePrice,
    product.unitPrice,
  ];
  const found = candidates.find((val) => val !== undefined && val !== null && Number(val) > 0);
  return Number(found ?? 0) || 0;
}

export default function FeedBomForm() {
  const prefetchNavigate = usePrefetchNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const isEditMode = Boolean(id);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender([permissions.bom.create], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.bom.update], user?.permissions || []);
  const canSubmit = isEditMode ? canUpdate : canCreate;
  // Gates the "Reveal secret names" toggle on this form — same permission
  // as the BOM index page. Requires a `viewSecretName` key under
  // `permissions.bom` in @/constant/permissions (and the matching backend
  // permission) — add it there if it doesn't exist yet.
  const canViewSecretName = authorizationService.canRender([permissions.bom.viewSecretName], user?.permissions || []);
  // Page-wide toggle: on by default for permitted users, so secret-coded products show their
  // secretCode. A permitted user can explicitly reveal the real productName.
  const [revealSecretNames, setRevealSecretNames] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [contextSyncing, setContextSyncing] = useState(false);
  const [componentsSyncing, setComponentsSyncing] = useState(false);
  const [error, setError] = useState("");
  const productSearch = useProductSelectorSearch({ minChars: 0, limit: 1000 });
  const products = productSearch.records;
  const [companies, setCompanies] = useState([]);
  const [units, setUnits] = useState([]);
  // Stock filter — UI only, never part of the saved BOM payload.
  // Company narrows the sector list; the sector decides whose stock is shown per material.
  const [filterSectorId, setFilterSectorId] = useState("");
  const [filterSectors, setFilterSectors] = useState([]);
  const [filterSectorsLoading, setFilterSectorsLoading] = useState(false);
  const [stockMap, setStockMap] = useState({});
  const [stockLoading, setStockLoading] = useState(false);
  const [stockError, setStockError] = useState(false);
  const [existingItemIds, setExistingItemIds] = useState([]);
  // bomAdvisor: prior formulation + history for whichever finished product
  // is currently selected. Only auto-applied when creating a brand new BOM
  // (isEditMode already loads its own saved record above).
  const [advisor, setAdvisor] = useState({ hasPreviousBom: false, previousBom: null, history: [], nextVersion: "1.0" });
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [showBomHistory, setShowBomHistory] = useState(false);
  const [form, setForm] = useState({
    companyId: "",
    productId: "",
    name: "",
    description: "",
    version: "1.0",
    outputQty: "",
    outputUom: "",
    expectedYield: 100,
    remarks: "",
    effectiveFrom: todayValue(),
    effectiveTo: "",
    bomCategory: "Finished Feed",
    bomAdvisor: "",
  });
  const [components, setComponents] = useState([{ ...emptyComp }]);

  const catalogUnitNames = useMemo(
    () => new Set(units.map((unit) => String(unit?.name || "").trim()).filter(Boolean)),
    [units],
  );

  const unitOptions = useMemo(
    () => units.map((unit) => ({ value: unit.name, label: unit.name })),
    [units],
  );

  const uomTotals = useMemo(() => buildUomTotals(components), [components]);

  const uomTotalsActions = uomTotals.length ? (
    <div className="flex max-w-xl flex-wrap items-center justify-end gap-x-3 gap-y-1">
      {uomTotals.map((entry, index) => (
        <span
          key={entry.uom}
          className={`text-xs font-semibold tabular-nums ${UOM_TOTAL_ACCENTS[index % UOM_TOTAL_ACCENTS.length]}`}
        >
          {Number(entry.qty).toLocaleString()} {entry.uom}
        </span>
      ))}
    </div>
  ) : null;

  const loadUnits = async () => {
    const raw = await unitService.getSelector();
    return normalizeActiveUnits(raw);
  };

  const loadBomProducts = async (productIds = []) => {
    const ids = productIds.length
      ? productIds
      : [form.productId, ...components.map((component) => component.productId)].filter(Boolean);
    await productSearch.hydrateIds(ids);
  };

  const loadBomContext = async () => {
    setError("");

    try {
      const [companyList, unitList] = await Promise.all([
        companyService.getSelector(),
        loadUnits(),
      ]);

      setCompanies(companyList || []);
      setUnits(unitList || []);
      await productSearch.ensureBrowseOptions();
    } catch (loadError) {
      const message = bomService.getErrorMessage(loadError, "Failed to refresh BOM context.");
      setError(message);
      toast.error(message);
    }
  };

  const syncBomContextSection = async () => {
    setContextSyncing(true);
    try {
      await loadBomContext();
    } finally {
      setContextSyncing(false);
    }
  };

  const syncBomComponentsSection = async () => {
    setComponentsSyncing(true);
    setError("");

    try {
      await Promise.all([
        loadBomProducts(),
        productSearch.ensureBrowseOptions(),
      ]);
    } catch (loadError) {
      const message = bomService.getErrorMessage(loadError, "Failed to refresh BOM component products.");
      setError(message);
      toast.error(message);
    } finally {
      setComponentsSyncing(false);
    }
  };

  useEffect(() => {
    let active = true;

    async function loadForm() {
      setLoading(true);
      setError("");

      try {
        const [companyList, unitList, record] = await Promise.all([
          companyService.getSelector(),
          loadUnits(),
          isEditMode ? bomService.getOne(id) : Promise.resolve(null),
        ]);

        if (!active) {
          return;
        }

        setCompanies(companyList || []);
        setUnits(unitList || []);

        if (record) {
          setForm({
            companyId: record.companyId || "",
            productId: record.productId || "",
            name: record.name || "",
            description: record.description || "",
            version: record.version || "1.0",
            outputQty: record.outputQty || 1,
            outputUom: record.outputUom || "",
            expectedYield: record.expectedYield || 100,
            remarks: record.remarks || "",
            effectiveFrom: record.effectiveFrom || todayValue(),
            effectiveTo: record.effectiveTo || "",
            bomCategory: record.bomCategory || "",
            bomAdvisor: record.bomAdvisor || "",
          });
          const nextComponents = record.items?.length ? record.items.map((item) => ({
            id: item.id || null,
            productId: item.productId || "",
            quantity: item.quantity || 1,
            scrapPercent: item.scrapPercent || 0,
            unitCost: item.unitCost || 0,
            uom: item.uom || "",
            remarks: item.remarks || "",
          })) : [{ ...emptyComp }];
          // Show highest-qty material first
          nextComponents.splice(0, nextComponents.length, ...sortComponentsByQty(nextComponents, "desc"));
          setComponents(nextComponents);
          await productSearch.hydrateIds([
            record.productId,
            ...nextComponents.map((item) => item.productId),
          ]);
          setExistingItemIds(record.items?.map((item) => item.id).filter(Boolean) || []);
          // bomAdvisor: still fetch history for the history panel when
          // editing, just without re-prefilling the already-saved form.
          if (record.productId) {
            loadAdvisor(record.productId);
          }
        } else {
          const userCompanyId = user?.companyId ? String(user.companyId) : "";
          const userCompanyResolved = Boolean(
            userCompanyId && (companyList || []).some((company) => String(company.id) === userCompanyId),
          );
          setForm((current) => ({
            ...current,
            effectiveFrom: current.effectiveFrom || todayValue(),
            companyId: current.companyId || (userCompanyResolved ? userCompanyId : ""),
          }));
        }
      } catch (loadError) {
        if (active) {
          setError(bomService.getErrorMessage(loadError, "Failed to load BOM form."));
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
  }, [id, isEditMode, user?.companyId]);

  useEffect(() => {
    if (!units.length) return;

    setForm((prev) => {
      if (!prev.productId || String(prev.outputUom || "").trim()) return prev;
      const product = productSearch.getProduct(prev.productId);
      const unitName = unitNameForProduct(product, units);
      return unitName ? { ...prev, outputUom: unitName } : prev;
    });

    setComponents((prev) => {
      let changed = false;
      const next = prev.map((c) => {
        if (!c.productId) return c;
        const product = productSearch.getProduct(c.productId);
        if (!product) return c;
        const currentUom = String(c.uom || "").trim();
        const uomNeedsResolve = !currentUom || !catalogUnitNames.has(currentUom);
        const costMissing = !Number(c.unitCost);
        if (!uomNeedsResolve && !costMissing) return c;
        const unitName = uomNeedsResolve ? unitNameForProduct(product, units) : c.uom;
        const unitCost = costMissing ? unitCostFromProduct(product) : c.unitCost;
        if (unitName === c.uom && unitCost === c.unitCost) return c;
        changed = true;
        return { ...c, uom: unitName, unitCost };
      });
      return changed ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, units]);

  // Sectors are listed for the BOM's own Company field (backend already limits non-admins to their own sectors).
  const filterCompanyId = form.companyId ? String(form.companyId) : "";
  useEffect(() => {
    let active = true;
    setFilterSectorId("");
    setStockMap({});

    if (!filterCompanyId) {
      setFilterSectors([]);
      return undefined;
    }

    setFilterSectorsLoading(true);
    sectorService
      .getAll({ companyId: filterCompanyId })
      .then((list) => {
        if (!active) return;
        const options = (Array.isArray(list) ? list : [])
          .map((sector) => ({ value: String(sector.id), label: sectorLabel(sector, sector?.name ?? `Sector #${sector.id}`) }))
          .sort((a, b) => a.label.localeCompare(b.label));
        setFilterSectors(options);
      })
      .catch((loadError) => {
        if (!active) return;
        setFilterSectors([]);
        toast.error(sectorService.getErrorMessage?.(loadError, "Failed to load sectors.") || "Failed to load sectors.");
      })
      .finally(() => active && setFilterSectorsLoading(false));

    return () => {
      active = false;
    };
  }, [filterCompanyId]);

  // Unique, sorted component product ids → stable key so stock is only refetched when the material set changes.
  const stockProductKey = useMemo(
    () => [...new Set(components.map((c) => c.productId).filter(Boolean).map(String))].sort().join(","),
    [components],
  );

  // Stock of the BOM materials in the chosen sector.
  useEffect(() => {
    if (!filterSectorId || !stockProductKey) {
      setStockMap({});
      return undefined;
    }

    let active = true;
    setStockLoading(true);
    setStockError(false);
    bomService
      .getSectorStock({ sectorId: filterSectorId, productIds: stockProductKey })
      .then((map) => active && setStockMap(map))
      .catch((loadError) => {
        if (!active) return;
        setStockMap({});
        setStockError(true);
        toast.error(bomService.getErrorMessage(loadError, "Failed to load sector stock."));
      })
      .finally(() => active && setStockLoading(false));

    return () => {
      active = false;
    };
  }, [filterSectorId, stockProductKey]);

  const stockFor = (productId) => Number(stockMap[String(productId)] ?? 0);
  const requiredQtyFor = (c) => (Number(c.quantity) || 0) * (1 + (Number(c.scrapPercent) || 0) / 100);
  const shortMaterialCount = filterSectorId
    ? components.filter((c) => c.productId && stockFor(c.productId) < requiredQtyFor(c)).length
    : 0;

  // Single-line option label for secret-coded products. The shared renderer stacks "Secret: …" and
  // "Product: …" badges plus the code/category/name, which wraps and gets clipped inside the select.
  // Name follows the same rule as secretAwareName (code when hidden, real name when revealed).
  const renderBomProductLabel = (option, meta) => {
    const raw = option?.raw || {};
    if (!raw?.isSecretCode) {
      return productOptionLabelRenderer(option, meta);
    }
    const shownName = secretAwareName(raw, raw?.productName, canViewSecretName, revealSecretNames);
    const code = raw?.productId || raw?.sku || "";
    const category = [raw?.category?.name || raw?.categoryName, raw?.subCategory?.name || raw?.subCategoryName]
      .filter(Boolean)
      .join(" - ");
    return (
      <span className="block min-w-0 truncate" title={[shownName, code, category].filter(Boolean).join(" ")}>
        <span aria-hidden>🔒 </span>
        <span>{shownName}</span>
        {code && <span className="font-semibold text-emerald-600 dark:text-emerald-400"> ({code})</span>}
        {category && <span className="text-slate-400"> -{category}</span>}
      </span>
    );
  };

  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  // bomAdvisor: fetch the finished good's prior formulation/history and, for
  // a fresh Create BOM (not editing an existing record), pre-fill the
  // version and component rows from its most recent BOM. Everything stays
  // fully editable afterward — this is a starting point, not a lock.
  const loadAdvisor = async (productId) => {
    if (!productId) {
      setAdvisor({ hasPreviousBom: false, previousBom: null, history: [], nextVersion: "1.0" });
      if (!isEditMode) {
        setForm((prev) => ({ ...prev, outputQty: "" }));
      }
      return;
    }

    setAdvisorLoading(true);
    try {
      const result = await bomService.getAdvisor({ productId });
      setAdvisor(result);

      if (!isEditMode && result.hasPreviousBom && result.previousBom) {
        const prevItems = result.previousBom.items?.length
          ? result.previousBom.items.map((item) => ({
              id: null,
              productId: item.productId || "",
              quantity: item.quantity || 1,
              scrapPercent: item.scrapPercent || 0,
              unitCost: item.unitCost || 0,
              uom: item.uom || "",
              remarks: item.remarks || "",
            }))
          : null;

        setForm((prev) => ({
          ...prev,
          version: result.nextVersion,
          name: prev.name || result.previousBom.name || "",
          bomCategory: prev.bomCategory || result.previousBom.bomCategory || "",
          // Auto-fill output qty from the previous formulation for this
          // finished good; stays fully editable afterward.
          outputQty: result.previousBom.outputQty ?? prev.outputQty,
        }));

        if (prevItems) {
          setComponents(sortComponentsByQty(prevItems, "desc"));
          await productSearch.hydrateIds(prevItems.map((item) => item.productId));
        }
      } else if (!isEditMode) {
        // No previous BOM for this finished good — leave output qty blank
        // (required, placeholder "0") instead of carrying over a value
        // from whichever product was previously selected on this form.
        setForm((prev) => ({ ...prev, outputQty: "" }));
      }
    } catch (loadError) {
      // Advisor is a convenience layer; failing to load it should never
      // block the user from creating a BOM manually.
      setAdvisor({ hasPreviousBom: false, previousBom: null, history: [], nextVersion: "1.0" });
    } finally {
      setAdvisorLoading(false);
    }
  };

  const handleFinishedProductChange = (productId, option = null) => {
    const product = option?.raw || productSearch.getProduct(productId);
    // Category guard (server re-validates). Skipped when the option carries no category info.
    const categoryName = String(product?.category?.name || product?.categoryName || option?.categoryName || "").trim();
    if (productId && categoryName && categoryName !== FEED_CATEGORY) {
      toast.error("Only Finished Feed products can be used in the Feed BOM.");
      return;
    }
    const unitName = unitNameForProduct(product, units);
    setForm((prev) => ({
      ...prev,
      productId,
      ...(unitName ? { outputUom: unitName } : {}),
    }));
    if (productId && !unitName) {
      Promise.resolve(productSearch.hydrateIds([productId])).catch(() => {});
    }
    setShowBomHistory(false);
    loadAdvisor(productId);
  };

  const isUomInCatalog = (value) => {
    const trimmed = String(value || "").trim();
    return !trimmed || catalogUnitNames.has(trimmed);
  };

  const updateComp = (i, k, v, option = null) => {
    let needsHydrate = false;
    setComponents((prev) => {
      const c = [...prev];
      c[i] = { ...c[i], [k]: v };
      if (k === "productId") {
        const p = option?.raw || productSearch.getProduct(v);
        c[i].unitCost = unitCostFromProduct(p);
        const unitName = unitNameForProduct(p, units);
        c[i].uom = unitName || "";
        if (!unitName && v) {
          needsHydrate = true;
        }
      }
      return c;
    });

    if (needsHydrate) {
      Promise.resolve(productSearch.hydrateIds([v])).catch(() => {});
    }
  };

  const totalCost = components.reduce((sum, component) => {
    const quantity = Number(component.quantity) || 0;
    const unitCost = Number(component.unitCost) || 0;
    const scrapFactor = 1 + ((Number(component.scrapPercent) || 0) / 100);
    return sum + (quantity * scrapFactor * unitCost);
  }, 0);

  // Formulation totals row: sum of recipe quantities should not exceed the
  // BOM's output batch size — if it does, flag it visibly rather than
  // silently letting the recipe overshoot the batch.
  const totalComponentQty = components.reduce((sum, component) => sum + (Number(component.quantity) || 0), 0);
  const totalComponentScrapPercent = totalComponentQty > 0
    ? components.reduce((sum, component) => sum + (Number(component.quantity) || 0) * (Number(component.scrapPercent) || 0), 0) / totalComponentQty
    : 0;
  const componentUoms = new Set(components.map((c) => (c.uom || "").trim()).filter(Boolean));
  const totalComponentUomLabel = componentUoms.size === 1 ? [...componentUoms][0] : componentUoms.size > 1 ? "Mixed" : "";

  // Running cost: what the finished good would cost using each material's
  // CURRENT live price (product.basePrice) instead of the unitCost frozen
  // into this recipe — same "running" concept used on the BOM print/index.
  const runningTotalCost = components.reduce((sum, component) => {
    const runningUnitCost = Number(productSearch.getProduct(component.productId)?.basePrice || 0);
    const scrapFactor = 1 + ((Number(component.scrapPercent) || 0) / 100);
    return sum + ((Number(component.quantity) || 0) * scrapFactor * runningUnitCost);
  }, 0);

  async function handleSubmit() {
    if (!canSubmit) {
      toast.error(`You do not have permission to ${isEditMode ? "update" : "create"} BOM records.`);
      return;
    }

    if (!form.companyId) {
      toast.error("Company is required.");
      return;
    }

    if (!form.productId) {
      toast.error("Finished product is required.");
      return;
    }

    if (!form.name.trim()) {
      toast.error("BOM name is required.");
      return;
    }

    if (!form.effectiveFrom) {
      toast.error("Start date is required.");
      return;
    }

    if (form.effectiveTo && form.effectiveTo < form.effectiveFrom) {
      toast.error("Expiry date must be on or after the start date.");
      return;
    }

    if (!form.outputQty || Number(form.outputQty) <= 0) {
      toast.error("Output qty is required.");
      return;
    }

    const submittedRows = [];
    const productRowNumbers = new Map();
    for (let i = 0; i < components.length; i += 1) {
      const component = components[i];
      const rowNumber = i + 1;

      if (!component.productId) {
        // Strict equality so a typed value (string) or a residual auto-fill keeps the row non-pristine.
        const isPristine = Object.keys(emptyComp).every((key) => component[key] === emptyComp[key]);
        if (!isPristine) {
          toast.error(`Row ${rowNumber}: select a material or remove the row.`);
          return;
        }
        continue;
      }

      if (!(Number(component.quantity) > 0)) {
        toast.error(`Row ${rowNumber}: quantity must be greater than 0.`);
        return;
      }

      const productKey = String(component.productId);
      if (productRowNumbers.has(productKey)) {
        toast.error(`Rows ${productRowNumbers.get(productKey)} and ${rowNumber} use the same material — merge them into one row.`);
        return;
      }
      productRowNumbers.set(productKey, rowNumber);
      submittedRows.push({ component, rowNumber });
    }

    const validComponents = submittedRows.map((row) => row.component);

    if (!validComponents.length) {
      toast.error("Add at least one valid BOM component.");
      return;
    }

    const outputUom = form.outputUom.trim();
    if (!outputUom || !catalogUnitNames.has(outputUom)) {
      toast.error("Select a valid output unit from the unit catalog.");
      return;
    }

    const invalidComponentUom = submittedRows.find(({ component }) => {
      const uom = String(component.uom || "").trim();
      return !uom || !catalogUnitNames.has(uom);
    });
    if (invalidComponentUom) {
      toast.error(`Row ${invalidComponentUom.rowNumber}: each component needs a valid unit from the product settings / unit catalog.`);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        companyId: Number(form.companyId),
        productId: Number(form.productId),
        name: form.name.trim(),
        description: form.description.trim() || null,
        version: form.version.trim() || "1.0",
        outputQty: Number(form.outputQty) ,
        outputUom,
        expectedYield: Number(form.expectedYield) || 0,
        remarks: form.remarks.trim() || null,
        effectiveFrom: form.effectiveFrom,
        effectiveTo: form.effectiveTo || null,
        bomCategory: form.bomCategory || null,
        bomAdvisor: form.bomAdvisor.trim() || null,
      };

      const savedRecord = isEditMode ? await bomService.update(id, payload) : await bomService.create(payload);
      const bomId = savedRecord?.id;
      if (!bomId) {
        throw new Error(`BOM ${isEditMode ? "update" : "create"} did not return a BOM id — no components were saved.`);
      }

      const activeItemIds = [];
      for (const { component, rowNumber } of submittedRows) {
        const itemPayload = {
          productId: Number(component.productId),
          quantity: Number(component.quantity) || 0,
          scrapPercent: Number(component.scrapPercent) || 0,
          unitCost: Number(component.unitCost) || 0,
          uom: String(component.uom || "").trim(),
          remarks: component.remarks?.trim() || null,
        };

        try {
          const savedItem = component.id
            ? await bomService.updateItem(bomId, component.id, itemPayload)
            : await bomService.addItem(bomId, itemPayload);

          // Track the row even when the response omits the id so the removal
          // diff below can never delete an item that was just saved.
          const savedItemId = savedItem?.id ?? component.id;
          if (savedItemId) {
            activeItemIds.push(savedItemId);
          }
        } catch (itemError) {
          const itemMessage = bomService.getErrorMessage(itemError, "Failed to save component.");
          if (isEditMode) {
            toast.error(`Row ${rowNumber} failed: ${itemMessage}`);
          } else {
            let rolledBack = false;
            try {
              await bomService.delete(bomId);
              rolledBack = true;
            } catch {
              // Rollback is best-effort; the row error stays the primary message.
            }
            toast.error(
              rolledBack
                ? `Row ${rowNumber} failed: ${itemMessage} — the BOM was rolled back.`
                : `Row ${rowNumber} failed: ${itemMessage} — the BOM could not be rolled back automatically; delete it manually.`,
            );
          }
          return;
        }
      }

      const removedIds = existingItemIds.filter((itemId) => !activeItemIds.includes(itemId));
      for (const itemId of removedIds) {
        await bomService.removeItem(bomId, itemId);
      }

      toast.success(`BOM ${isEditMode ? "updated" : "saved"} successfully.`);
      prefetchNavigate(`/feed-bom`, { source: "workflow-action" });
    } catch (submitError) {
      toast.error(bomService.getErrorMessage(submitError, `Failed to ${isEditMode ? "update" : "save"} BOM.`));
    } finally {
      setSaving(false);
    }
  }

  const outputQtyNum = Number(form.outputQty) || 0;
  const perUnitCost = outputQtyNum > 0 ? totalCost / outputQtyNum : 0;
  const runningPerUnitCost = outputQtyNum > 0 ? runningTotalCost / outputQtyNum : 0;
  const qtyExceedsOutput = outputQtyNum > 0 && totalComponentQty > outputQtyNum;

  if (loading) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading BOM form...</div>;
  }

  return (
    <div>
      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}
      {!canSubmit && <div className="mb-4"><ScmAccessScopeNotice title={`BOM ${isEditMode ? "update" : "create"} not allowed`} message={`This account does not have BOM ${isEditMode ? "update" : "create"} permission, so the BOM form is unavailable.`} /></div>}
      <ScmPageHeader title={isEditMode ? "Update Feed BOM" : "Create Feed BOM"} subtitle="Create a Finished Feed recipe and its components" backLink="/feed-bom">
        {/* Secret product name reveal — only rendered for users holding
            bom.viewSecretName. Applies to the finished product field and
            every component row below. */}
        {canViewSecretName && (
          <ScmActionButton
            icon={revealSecretNames ? "heroicons:eye-slash" : "heroicons:eye"}
            label={revealSecretNames ? "Hide Secret Names" : "Reveal Secret Names"}
            variant="warning"
            onClick={() => setRevealSecretNames((prev) => !prev)}
          />
        )}
      </ScmPageHeader>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Output qty</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{Number(form.outputQty || 0).toLocaleString()}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Expected yield</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{Number(form.expectedYield || 0)}%</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Components</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{components.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Total cost</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">৳{totalCost.toLocaleString()}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Per unit cost (finished good)</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">৳{perUnitCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Running per unit cost</p>
          <p className="mt-1 text-sm font-semibold text-emerald-600 dark:text-emerald-400">৳{runningPerUnitCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}</p>
        </div>
      </div>

      {advisor.hasPreviousBom && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm dark:border-amber-900/40 dark:bg-amber-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-amber-800 dark:text-amber-200">
              {advisorLoading
                ? "Checking previous formulation for this product…"
                : isEditMode
                  ? `This finished good has ${advisor.history.length} BOM record${advisor.history.length === 1 ? "" : "s"} on file.`
                  : `This finished good already has a BOM — formulation was pre-filled as version ${advisor.nextVersion}. Edit freely below.`}
            </p>
            <button
              type="button"
              onClick={() => setShowBomHistory((prev) => !prev)}
              className="text-sm font-medium text-amber-700 underline hover:text-amber-900 dark:text-amber-300"
            >
              {showBomHistory ? "Hide" : "Show"} previous BOM history
            </button>
          </div>
          {showBomHistory && (
            <div className="mt-3 overflow-x-auto rounded-xl border border-amber-200 bg-white dark:border-amber-900/40 dark:bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-amber-100 uppercase text-slate-500 dark:border-amber-900/30 dark:text-slate-400">
                    <th className="px-3 py-2">Version</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Created</th>
                    <th className="px-3 py-2 text-right">Components</th>
                    <th className="px-3 py-2 text-right">Total cost</th>
                    <th className="px-3 py-2 text-right">Per unit cost</th>
                  </tr>
                </thead>
                <tbody>
                  {advisor.history.map((record) => (
                    <tr key={record.id} className="border-b border-amber-50 last:border-0 dark:border-amber-900/20">
                      <td className="px-3 py-2 font-medium text-slate-700 dark:text-slate-200">
                        {record.version}
                        {record.isCurrentVersion && <span className="ml-1 rounded bg-green-100 px-1.5 py-0.5 text-[10px] font-semibold text-green-700 dark:bg-green-900/40 dark:text-green-300">current</span>}
                      </td>
                      <td className="px-3 py-2 capitalize text-slate-600 dark:text-slate-300">{record.status}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{record.createdAt}</td>
                      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">{record.componentCount}</td>
                      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">৳{Number(record.totalCost || 0).toLocaleString()}</td>
                      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">৳{Number(record.perUnitCost || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <ScmDetailSection title="BOM Information" className="mb-6" onSync={syncBomContextSection} syncing={loading || contextSyncing} syncDisabled={loading || contextSyncing || saving || !canSubmit} syncLabel="Sync BOM context">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">BOM Category</label>
            <ScmSearchableSelect
              inputId="bomCategory"
              options={BOM_CATEGORY_OPTIONS.map((category) => ({ value: category, label: category }))}
              value={form.bomCategory ? String(form.bomCategory) : ""}
              onChange={(value) => set("bomCategory", value)}
              placeholder="Select category"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Company *</label>
            <ScmSearchableSelect
              inputId="bomCompany"
              options={(companies || []).map((company) => ({ value: String(company.id), label: company.nameEn || company.nameBn || `Company #${company.id}` }))}
              value={form.companyId ? String(form.companyId) : ""}
              onChange={(value) => set("companyId", value)}
              placeholder="Select company"
            />
          </div>
          <div className="col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Finished Product *</label>
            <ScmAsyncProductSelect
              value={form.productId}
              onChange={(productId, option) => handleFinishedProductChange(productId, option)}
              searchController={productSearch}
              formatOptionLabel={renderBomProductLabel}
              placeholder="Search or select product"
            />
            {(() => {
              const product = productSearch.getProduct(form.productId);
              if (!product?.isSecretCode) return null;
              const isRevealed = canViewSecretName && revealSecretNames;
              const displayName = secretAwareName(
                product,
                product?.productName,
                canViewSecretName,
                revealSecretNames,
              );
              return isRevealed ? (
                <p className="mt-1 flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                  <span aria-hidden>🔓</span> Real name: {displayName}
                </p>
              ) : (
                <p className="mt-1 flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
                  <span aria-hidden>🔒</span> Secret code: {displayName}
                </p>
              );
            })()}
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">BOM Name *</label>
            <input value={form.name} onChange={(e) => set("name", e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" placeholder="Finished product BOM" />
            <p className="mt-1 text-xs text-slate-400">Displayed elsewhere as "{form.name || "BOM name"} - v{form.version || "1.0"} - {todayValue()}"</p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Version</label>
            <input value={form.version} onChange={(e) => set("version", e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
            {advisor.hasPreviousBom && !isEditMode && (
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-300">Auto-suggested from previous BOM ({advisor.nextVersion}) — editable.</p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Start date *</label>
            <input type="date" value={form.effectiveFrom} onChange={(e) => set("effectiveFrom", e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Expiry date</label>
            <input type="date" value={form.effectiveTo} onChange={(e) => set("effectiveTo", e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Output Qty *</label>
            <input type="number" min="0.0001" step="0.0001" required value={form.outputQty} onChange={(e) => set("outputQty", e.target.value)} placeholder="0" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
            {advisor.hasPreviousBom && !isEditMode && (
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-300">Auto-filled from previous BOM — editable.</p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Output UOM</label>
            <ScmSearchableSelect
              inputId="bomOutputUom"
              options={unitOptions}
              value={form.outputUom}
              onChange={(name) => set("outputUom", name)}
              placeholder="Select unit"
            />
            {!isUomInCatalog(form.outputUom) && (
              <p className="mt-1 text-xs text-rose-500">"{form.outputUom}" is not in the unit catalog.</p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Expected Yield %</label>
            <input type="number" min="0" max="100" step="0.01" value={form.expectedYield} onChange={(e) => set("expectedYield", e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">BOM Advisor (Formulated by)</label>
            <input value={form.bomAdvisor} onChange={(e) => set("bomAdvisor", e.target.value)} placeholder="e.g. Dr. Rahman" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </div>
          <div className="sm:col-span-2 lg:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Description</label>
            <textarea rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </div>
          <div className="sm:col-span-2 lg:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Remarks</label>
            <textarea rows={2} value={form.remarks} onChange={(e) => set("remarks", e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </div>
        </div>
      </ScmDetailSection>

      <div className="mb-6 rounded-2xl border border-slate-200 bg-white px-4 py-4 dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Stock Filter</h3>
          <span className="text-xs text-slate-400">View only — not saved with the BOM</span>
        </div>
        <div className="grid grid-cols-1 gap-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Sector</label>
            <ScmSearchableSelect
              inputId="bomStockFilterSector"
              options={filterSectors}
              value={filterSectorId}
              onChange={(value) => setFilterSectorId(value ? String(value) : "")}
              placeholder={!filterCompanyId ? "Select the BOM company first" : filterSectorsLoading ? "Loading sectors…" : "Select sector"}
            />
          </div>
        </div>
        {filterSectorId && (
          <p className={`mt-3 text-xs ${stockError || shortMaterialCount ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
            {stockLoading
              ? "Loading stock…"
              : stockError
                ? "Could not load stock for this sector."
                : shortMaterialCount
                ? `${shortMaterialCount} material${shortMaterialCount === 1 ? "" : "s"} below the quantity (incl. scrap) one batch needs in this sector.`
                : "Every listed material has enough stock in this sector for one batch."}
          </p>
        )}
      </div>

      <ScmDetailSection
        title="Components / Raw Materials"
        className="mb-6"
        actions={uomTotalsActions}
        onSync={syncBomComponentsSection}
        syncing={loading || componentsSyncing}
        syncDisabled={loading || componentsSyncing || saving || !canSubmit}
        syncLabel="Sync BOM components"
      >
        <div className="overflow-x-auto">
          <table className="w-full table-fixed text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs font-semibold uppercase text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <th className="w-10 px-3 py-2">#</th>
                <th className="w-[34%] min-w-[260px] px-3 py-2">Material</th>
                <th className="w-24 px-3 py-2 text-right">Qty</th>
                <th className="w-28 px-3 py-2 text-right">Scrap % /Process Loss</th>
                <th className="w-28 px-3 py-2">UOM</th>
                <th className="w-28 px-3 py-2 text-right">Unit Cost</th>
                <th className="w-28 px-3 py-2 text-right">Line Cost</th>
                <th className="w-32 px-3 py-2 text-right">Good Stock</th>
                <th className="w-10 px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {components.map((c, i) => (
                <tr key={c.id || i} className="border-b border-slate-100 dark:border-slate-700">
                  <td className="px-3 py-2 text-slate-500">{i + 1}</td>
                  <td className="px-3 py-2">
                    <div className="w-full min-w-0">
                      <ScmAsyncProductSelect
                        value={c.productId}
                        onChange={(productId, option) => updateComp(i, "productId", productId, option)}
                        searchController={productSearch}
                        formatOptionLabel={renderBomProductLabel}
                        placeholder="Search or select product"
                      />
                      {(() => {
                        const product = productSearch.getProduct(c.productId);
                        if (!product?.isSecretCode) return null;
                        const isRevealed = canViewSecretName && revealSecretNames;
                        const displayName = secretAwareName(
                          product,
                          product?.productName,
                          canViewSecretName,
                          revealSecretNames,
                        );
                        return isRevealed ? (
                          <p className="mt-1 truncate text-[11px] text-emerald-600 dark:text-emerald-400">
                            🔓 {displayName}
                          </p>
                        ) : (
                          <p className="mt-1 truncate text-[11px] text-amber-600 dark:text-amber-400">
                            🔒 {displayName}
                          </p>
                        );
                      })()}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right"><input type="number" min="0.0001" step="0.0001" value={c.quantity} onChange={(e) => updateComp(i, "quantity", e.target.value)} className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" /></td>
                  <td className="px-3 py-2 text-right"><input type="number" min="0" step="0.01" value={c.scrapPercent} onChange={(e) => updateComp(i, "scrapPercent", e.target.value)} className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-right text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" /></td>
                  <td className="px-3 py-2">
                    {c.productId && !catalogUnitNames.has(String(c.uom || "").trim()) ? (
                      <ScmSearchableSelect
                        inputId={`bomCompUom-${i}`}
                        options={unitOptions}
                        value={c.uom || ""}
                        onChange={(name) => updateComp(i, "uom", name)}
                        placeholder="Select unit"
                      />
                    ) : (
                      <input
                        disabled
                        readOnly
                        value={c.uom || ""}
                        placeholder="From product"
                        className="w-full cursor-not-allowed rounded border border-slate-200 bg-slate-100 px-2 py-1 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      />
                    )}
                    {c.uom && !isUomInCatalog(c.uom) && (
                      <p className="mt-1 text-xs text-rose-500">Not in unit catalog</p>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right"><input type="number" min="0" step="0.01" value={c.unitCost} onChange={(e) => updateComp(i, "unitCost", e.target.value)} className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-right text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" /></td>
                  <td className="px-3 py-2 text-right font-medium text-slate-700 dark:text-slate-200">৳{(Number(c.quantity || 0) * (1 + ((Number(c.scrapPercent || 0)) / 100)) * Number(c.unitCost || 0)).toLocaleString()}</td>
                  <td className="px-3 py-2 text-right text-sm tabular-nums">
                    {!filterSectorId || !c.productId ? (
                      <span className="text-slate-400">—</span>
                    ) : stockLoading ? (
                      <span className="text-slate-400">…</span>
                    ) : stockError ? (
                      <span className="text-slate-400" title="Stock could not be loaded">n/a</span>
                    ) : (
                      <span className={stockFor(c.productId) < requiredQtyFor(c) ? "font-semibold text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}>
                        {stockFor(c.productId).toLocaleString(undefined, { maximumFractionDigits: 4 })} {c.uom}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">{components.length > 1 && <button onClick={() => setComponents((p) => p.filter((_, j) => j !== i))} className="text-red-500 hover:text-red-700">✕</button>}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className={`border-t-2 text-xs font-semibold ${qtyExceedsOutput ? "border-red-300 bg-red-50 dark:border-red-900/50 dark:bg-red-950/20" : "border-slate-300 dark:border-slate-600"}`}>
                <td className="px-3 py-2"></td>
                <td className="px-3 py-2 text-slate-600 dark:text-slate-300">Total</td>
                <td className={`px-3 py-2 text-right tabular-nums ${qtyExceedsOutput ? "text-red-600 dark:text-red-400" : "text-slate-700 dark:text-slate-200"}`}>
                  {totalComponentQty.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-200">
                  {totalComponentScrapPercent ? `${totalComponentScrapPercent.toLocaleString(undefined, { maximumFractionDigits: 2 })}%` : "—"}
                </td>
                <td className="px-3 py-2 text-slate-700 dark:text-slate-200">{totalComponentUomLabel || "—"}</td>
                <td className="px-3 py-2 text-right text-slate-400">—</td>
                <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-200">৳{totalCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                <td className="px-3 py-2"></td>
                <td className="px-3 py-2"></td>
              </tr>
            </tfoot>
          </table>
        </div>
        {qtyExceedsOutput && (
          <div className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-300">
            Total component quantity ({totalComponentQty.toLocaleString(undefined, { maximumFractionDigits: 4 })} {totalComponentUomLabel || form.outputUom}) exceeds the output quantity ({outputQtyNum.toLocaleString()} {form.outputUom}). Adjust the formulation so it doesn't exceed the batch size.
          </div>
        )}
        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => setComponents((p) => [...p, { ...emptyComp }])} className="text-sm font-medium text-green-600 hover:text-green-700">+ Add Component</button>
            <button type="button" onClick={() => setComponents((p) => sortComponentsByQty(p, "desc"))} className="text-sm font-medium text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-white" title="Sort materials by quantity, highest first">↓ Qty: Highest first</button>
            <button type="button" onClick={() => setComponents((p) => sortComponentsByQty(p, "asc"))} className="text-sm font-medium text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-white" title="Sort materials by quantity, lowest first">↑ Qty: Lowest first</button>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Total: ৳{totalCost.toLocaleString()}</span>
            <span className="text-slate-500 dark:text-slate-400">Per unit cost: ৳{perUnitCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
            <span className="text-emerald-600 dark:text-emerald-400">Running per unit cost: ৳{runningPerUnitCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
          </div>
        </div>
      </ScmDetailSection>

      <div className="flex gap-3">
        <ScmActionButton icon="heroicons:check" label={saving ? (isEditMode ? "Updating..." : "Saving...") : (isEditMode ? "Update BOM" : "Save BOM")} variant="primary" onClick={handleSubmit} disabled={!canSubmit || saving} />
        <ScmActionButton icon="heroicons:x-mark" label="Cancel" variant="secondary" onClick={() => prefetchNavigate("/feed-bom", { source: "action-button" })} />
      </div>
    </div>
  );
}