import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader } from "@/components/scm";
import { normalizeUomFromApi, resolveDefaultUomId } from "@/utils/uomUtils";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { LabelField, SearchableSelect } from "@/components/ui/FromField";
import { useSelector } from "react-redux";
import AuthorizationService from "@/services/AuthorizationService";
import QuotationService from "@/services/QuotationService";
import PurchaseRequisitionService from "@/services/PurchaseRequisitionService";
import VendorService from "@/services/VendorService";
import UnitService from "@/services/UnitService";
import permissions from "@/constant/permissions";
import ManualQuotationLinePricingTable from "@/pages/quotation/ManualQuotationLinePricingTable";
import { collectProductRequestNos } from "@/utils/collectProductRequestNos";
import DatePicker  from "@/components/scm/DatePicker";

import { todayDate } from "@/utils/dateOnly";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200";

const defaultHeader = {
  quotationDate: todayDate(),
  validUntil: "",
  currency: "BDT",
  deliveryDays: "",
  paymentTerms: "",
  paymentTermDays: "",
  deliveryTerms: "",
  remarks: "",
};

function createVendorBlock() {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    mode: "existing",
    vendorId: "",
    quotationId: null,
    newVendor: {
      display_name: "",
      legal_name: "",
      email: "",
      phone: "",
      vendor_category: "local",
      vendor_type: "reseller",
      status: "active",
    },
    lineOverrides: {},
    /** Per-line inclusion for this vendor quotation; omitted/true = included, false = excluded */
    includedLineKeys: {},
  };
}

function buildLineFromPr(pr, item) {
  const originalQty = toNumber(item.quantity ?? item.requestedQty, 0);
  const remaining =
    item.remainingQuoteQty == null || item.remainingQuoteQty === ""
      ? originalQty
      : toNumber(item.remainingQuoteQty, 0);
  const quotedQty =
    item.quotedQty == null || item.quotedQty === ""
      ? Math.max(0, originalQty - remaining)
      : toNumber(item.quotedQty, 0);
  const isQuoteComplete =
    item.isQuoteComplete === true ||
    item.isQuoteComplete === 1 ||
    remaining <= 0.0001;

  return {
    key: `${pr.id}-${item.id}`,
    prId: String(pr.id),
    prNo: pr.prNo || `PR-${pr.id}`,
    prItemId: String(item.id),
    productId: String(item.productId || ""),
    productName:
      item.product?.productName ||
      item.productName ||
      `Product ${item.productId || ""}`,
    originalQty: String(originalQty),
    quotedQty,
    remainingQuoteQty: remaining,
    defaultQty: String(isQuoteComplete ? 0 : remaining),
    isQuoteComplete,
    defaultPrice: String(item.estimatedPrice || item.estimatedUnitPrice || 0),
    uom: item.uomName || item.uom || "",
    uomId: item.uomId || null,
    productUnitName: item.product?.unit?.name || "",
    taxRate: String(item.taxRate || 0),
    remarks: item.remarks || "",
    companyId: pr.companyId,
    sectorId: pr.sectorId,
  };
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Trimmed empty string parses as null (missing). */
function parseOptionalCommercialNumber(value) {
  if (value === undefined || value === null) {
    return null;
  }
  const s = String(value).trim();
  if (s === "") {
    return null;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function newQuotationGroupId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function approvedManualQuotePrParams(extra = {}) {
  return {
    // Status eligibility (approved / rfq_created / partially_ordered) is
    // now decided server-side by forManualQuotation, so a PR isn't dropped
    // just because one of its OTHER lines already progressed to PO/GRN.
    forManualQuotation: 1,
    limit: 150,
    ...extra,
  };
}

function derivePrCategoryName(pr) {
  const fromItems = (pr?.items || [])
    .map(
      (item) =>
        item?.product?.category?.name || item?.category?.name || item?.categoryName,
    )
    .find(Boolean);
  if (fromItems) return String(fromItems).trim();

  const title = String(pr?.title || "");
  if (title.includes("—")) {
    const first = title.split("—")[0]?.trim();
    if (first) return first;
  }

  return "Uncategorized";
}

function derivePrRequestNo(pr) {
  const refs = collectProductRequestNos(pr);
  if (refs.length > 0) return refs[0];

  const title = String(pr?.title || "");
  const matched = title.match(/\bPRE-[\d-]+\b/i);
  if (matched?.[0]) return matched[0];

  return "NoRequestRef";
}

function round4(value) {
  return Math.round((Number(value) + Number.EPSILON) * 10000) / 10000;
}

function formatQty(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value ?? "");
  return n.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

/** Wrapping chips (capped height) so many selected PRs stay compact. */
const prMultiSelectStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: "30px",
    fontSize: "12px",
    borderColor: state.isFocused ? "#22c55e" : base.borderColor,
    boxShadow: state.isFocused ? "0 0 0 1px #22c55e" : base.boxShadow,
    "&:hover": { borderColor: "#22c55e" },
  }),
  valueContainer: (base) => ({
    ...base,
    padding: "2px 6px",
    maxHeight: "72px",
    overflowY: "auto",
    flexWrap: "wrap",
  }),
  multiValueLabel: (base) => ({ ...base, fontSize: "11px" }),
};

function formatPrOptionLabel(option, { context }) {
  // Selected chips: just the PR number.
  if (context === "value") return option.prNo;
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="font-semibold">{option.prNo}</p>
        <p className="text-[11px] opacity-80">
          {option.category} · {option.requestNo} · {option.openLineCount} open line
          {option.openLineCount === 1 ? "" : "s"}
        </p>
        {option.disabledReason ? (
          <p className="text-[11px] text-amber-600">{option.disabledReason}</p>
        ) : null}
      </div>
      {option.hasMatch && option.matchedQty ? (
        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
          {option.matchedProductCount > 1
            ? `${option.matchedProductCount} products`
            : `${formatQty(option.matchedQty)} ${option.matchedUom}`}
        </span>
      ) : null}
    </div>
  );
}

/** Lines of the same product + unit are quoted together; different units stay apart. */
function productGroupKey(line) {
  const unit = String(line.uomId || line.uom || line.productUnitName || "")
    .trim()
    .toLowerCase();
  return `${line.productId}|${unit}`;
}

/**
 * Combines PR lines that share a product (and unit) into one row.
 * - qty is cumulated across PRs
 * - every source PR is listed in `prBreakdown` (and joined into `prNo`)
 * - `sourceLineKeys` still points at the real PR item lines, so saving keeps
 *   creating one quotation item per PR item (see buildItemsForVendorBlock).
 */
function mergeLinesByProduct(lines) {
  const groups = new Map();
  lines.forEach((line) => {
    const gk = productGroupKey(line);
    if (!groups.has(gk)) groups.set(gk, []);
    groups.get(gk).push(line);
  });

  return Array.from(groups.entries()).map(([gk, members]) => {
    const open = members.filter((l) => !l.isQuoteComplete);
    const source = open.length ? open : members;
    const first = source[0];
    const sum = (list, field) =>
      round4(list.reduce((t, l) => t + toNumber(l[field], 0), 0));
    const defaultQty = sum(source, "defaultQty");
    const weightedPrice =
      defaultQty > 0
        ? source.reduce(
            (t, l) => t + toNumber(l.defaultPrice, 0) * toNumber(l.defaultQty, 0),
            0,
          ) / defaultQty
        : toNumber(first.defaultPrice, 0);

    const prBreakdown = [];
    source.forEach((l) => {
      const existing = prBreakdown.find((p) => p.prId === l.prId);
      if (existing) {
        existing.remaining = round4(existing.remaining + toNumber(l.defaultQty, 0));
      } else {
        prBreakdown.push({
          prId: l.prId,
          prNo: l.prNo,
          remaining: toNumber(l.defaultQty, 0),
        });
      }
    });

    return {
      ...first,
      key: `m-${gk}`,
      prNo: prBreakdown.map((p) => p.prNo).join(", "),
      prBreakdown,
      sourceLineKeys: source.map((l) => l.key),
      originalQty: String(sum(members, "originalQty")),
      quotedQty: sum(members, "quotedQty"),
      remainingQuoteQty: sum(source, "remainingQuoteQty"),
      defaultQty: String(defaultQty),
      defaultPrice: String(Math.round(weightedPrice * 100) / 100),
      isQuoteComplete: open.length === 0,
      remarks: [...new Set(source.map((l) => l.remarks).filter(Boolean))].join("; "),
    };
  });
}

/**
 * Splits built quotation items by their source PR (keeps selection order).
 * Zero-qty items are dropped, so a PR that received no qty creates nothing.
 */
function groupItemsByPr(items) {
  const groups = new Map();
  (items || []).forEach((item) => {
    if (!(Number(item.quantity) > 0)) return;
    const key = String(item.prId);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  });
  return groups;
}

function vendorOptionsForBlock(allOptions, blocks, currentBlockId) {
  const currentBlock = blocks.find((b) => b.id === currentBlockId);
  const currentVendorId = currentBlock?.vendorId
    ? String(currentBlock.vendorId)
    : "";
  const taken = new Set(
    blocks
      .filter(
        (b) =>
          b.id !== currentBlockId && b.mode === "existing" && b.vendorId,
      )
      .map((b) => String(b.vendorId)),
  );
  return allOptions.filter(
    (o) =>
      !taken.has(String(o.value)) || String(o.value) === currentVendorId,
  );
}

function getOverrideForPricingLine(block, line) {
  // Values typed on the combined row win; anything loaded per PR item (edit
  // mode) fills the gaps so nothing is lost when PRs are added/removed.
  let base = {};
  for (const sourceKey of line.sourceLineKeys || []) {
    if (block.lineOverrides[sourceKey]) {
      base = block.lineOverrides[sourceKey];
      break;
    }
  }
  const combined = block.lineOverrides[line.key];
  return combined ? { ...base, ...combined } : base;
}

function isLineIncludedForBlock(block, line) {
  if (line.sourceLineKeys?.length) {
    return line.sourceLineKeys.some(
      (key) => block.includedLineKeys?.[key] !== false,
    );
  }
  return block.includedLineKeys?.[line.key] !== false;
}

/**
 * Split a combined qty across the source PR lines, filling them in the order
 * the PRs were selected (each up to its remaining qty). Anything above the
 * total remaining lands on the last line so the per-line "cannot exceed
 * remaining" check in buildItemsForVendorBlock reports it.
 */
function allocateQuantitiesAcrossSourceLines(sourceLines, totalQty) {
  let left = round4(totalQty);
  return sourceLines.map((line, index) => {
    const cap = toNumber(line.defaultQty, 0);
    const isLast = index === sourceLines.length - 1;
    const take = isLast ? left : Math.min(left, cap);
    left = round4(left - take);
    return take;
  });
}

function commercialFieldDisplay(override, field) {
  if (Object.prototype.hasOwnProperty.call(override, field)) {
    return override[field];
  }
  return "";
}

function quantityDisplay(override, line) {
  if (!Object.prototype.hasOwnProperty.call(override, "quantity")) {
    return line.defaultQty;
  }
  return override.quantity;
}

/** PR line UOM + product unit + catalog + current selection; deduped for dropdown options */
function mergedUomDropdownOptions(line, catalogUnitNames, currentValue) {
  const seen = new Set();
  const out = [];
  const push = (raw) => {
    const v = String(raw || "").trim();
    if (!v || seen.has(v)) return;
    seen.add(v);
    out.push({ value: v, label: v });
  };
  push(line.uom);
  push(line.productUnitName);
  push(currentValue);
  (catalogUnitNames || []).forEach((n) => push(n));
  return out;
}

/** Vendor ordering UOM: explicit override, else PR line, else product unit */
function uomFieldDisplay(override, line) {
  if (Object.prototype.hasOwnProperty.call(override, "uom")) {
    return override.uom;
  }
  return line.uom || line.productUnitName || "";
}

function normalizeManualQuotationSaveError(message = "") {
  const text = String(message || "");
  if (text.includes('Undefined array key "rfqItemId"')) {
    return "Unable to save this manual quotation due to an RFQ item mapping issue. Please retry; if it persists, contact support.";
  }
  if (
    text.includes(
      "All selected PR lines must belong to the same company and sector scope",
    )
  ) {
    return "Selected PRs must belong to the same company and sector.";
  }
  return text;
}

const vendorModeOptions = [
  { value: "existing", label: "Select existing vendor" },
  { value: "new", label: "Create new vendor" },
];

const vendorCategoryOptions = [
  { value: "local", label: "Local" },
  { value: "fixed", label: "Fixed" },
];

const vendorTypeOptions = [
  { value: "manufacturer", label: "Manufacturer" },
  { value: "reseller", label: "Reseller" },
];

export default function ManualQuotationForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);

  const [header, setHeader] = useState(defaultHeader);
  const [prList, setPrList] = useState([]);
  const [selectedPrIds, setSelectedPrIds] = useState([]);
  const [productFilterIds, setProductFilterIds] = useState([]);
  const [prLoadingId, setPrLoadingId] = useState("");
  const [hydratingPrs, setHydratingPrs] = useState(false);
  const [linePoolByKey, setLinePoolByKey] = useState({});
  const [selectedLineKeys, setSelectedLineKeys] = useState([]);
  const [vendorBlocks, setVendorBlocks] = useState([createVendorBlock()]);
  const [vendorOptions, setVendorOptions] = useState([]);
  const [loadedQuotationGroupId, setLoadedQuotationGroupId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [unitCatalogNames, setUnitCatalogNames] = useState([]);

  const quotationServiceRef = useRef(null);
  const prServiceRef = useRef(null);
  const vendorServiceRef = useRef(null);
  const unitServiceRef = useRef(null);
  const hydratedPrIdsRef = useRef(new Set());
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.quotation.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.quotation.update],
    user?.permissions || [],
  );
  const canAccess = isEdit ? canUpdate : canCreate;

  if (!quotationServiceRef.current) quotationServiceRef.current = new QuotationService();
  if (!prServiceRef.current) prServiceRef.current = new PurchaseRequisitionService();
  if (!vendorServiceRef.current) vendorServiceRef.current = new VendorService();
  if (!unitServiceRef.current) unitServiceRef.current = new UnitService();
  const quotationService = quotationServiceRef.current;
  const prService = prServiceRef.current;
  const vendorService = vendorServiceRef.current;
  const unitService = unitServiceRef.current;

  const selectedLines = useMemo(
    () => selectedLineKeys.map((key) => linePoolByKey[key]).filter(Boolean),
    [selectedLineKeys, linePoolByKey],
  );

  // One pricing row per product (+unit); qty is the sum across the selected PRs.
  const pricingLines = useMemo(
    () => mergeLinesByProduct(selectedLines),
    [selectedLines],
  );


  const scope = useMemo(() => {
    if (!selectedLines.length)
      return { companyId: null, sectorId: null, prId: null };
    return {
      companyId: selectedLines[0].companyId || null,
      sectorId: selectedLines[0].sectorId || null,
      prId: selectedLines[0].prId || null,
    };
  }, [selectedLines]);

  const selectedPrRecords = useMemo(
    () =>
      selectedPrIds
        .map((prId) => prList.find((pr) => String(pr.id) === String(prId)))
        .filter(Boolean),
    [prList, selectedPrIds],
  );

  // A quotation is fulfilled by one sector, so once a PR is picked only PRs of
  // that sector stay selectable (the API rejects mixed sectors on save).
  const selectedSectorId = useMemo(
    () =>
      selectedPrRecords.length
        ? String(selectedPrRecords[0].sectorId ?? "")
        : null,
    [selectedPrRecords],
  );

  const sourceProductRows = useMemo(
    () =>
      mergeLinesByProduct(
        Object.values(linePoolByKey).filter(
          (line) =>
            !productFilterIds.length ||
            productFilterIds.includes(line.productId) ||
            selectedLineKeys.includes(line.key),
        ),
      ),
    [linePoolByKey, productFilterIds, selectedLineKeys],
  );


const handleReset = useCallback(() => {
    if (window.confirm("Are you sure you want to reset the form to its initial state?")) {
      setHeader(defaultHeader);
      setSelectedPrIds([]);
      setProductFilterIds([]);
      setLinePoolByKey({});
      setSelectedLineKeys([]);
      setVendorBlocks([createVendorBlock()]);
      setLoadedQuotationGroupId(null);
      setError("");
    }
  }, []);

  const prSelectOptions = useMemo(
    () =>
      prList.map((pr) => ({
        value: String(pr.id),
        label: [
          String(pr.prNo || `PR-${pr.id}`),
          derivePrCategoryName(pr),
          derivePrRequestNo(pr),
        ].join("-"),
      })),
    [prList],
  );

  const estimatedRefTotal = useMemo(
    () =>
      selectedLines.reduce(
        (sum, line) => sum + toNumber(line.defaultPrice, 0),
        0,
      ),
    [selectedLines],
  );

  const resetVendorOverrides = useCallback(() => {
    setVendorBlocks((prev) =>
      prev.map((b) => ({
        ...b,
        lineOverrides: {},
        includedLineKeys: {},
      })),
    );
  }, []);

  useEffect(() => {
    setVendorBlocks((prev) =>
      prev.map((b) => {
        const next = { ...b.includedLineKeys };
        selectedLineKeys.forEach((k) => {
          if (next[k] === undefined) next[k] = true;
        });
        Object.keys(next).forEach((k) => {
          if (!selectedLineKeys.includes(k)) delete next[k];
        });
        return { ...b, includedLineKeys: next };
      }),
    );
  }, [selectedLineKeys]);

  const clearMergedQtyOverrides = useCallback((productIds) => {
    const prefixes = [
      ...new Set(productIds.filter(Boolean).map((pid) => `m-${pid}|`)),
    ];
    if (!prefixes.length) return;
    // The combined qty changed, so a qty typed earlier no longer matches it.
    setVendorBlocks((prev) =>
      prev.map((b) => {
        let changed = false;
        const next = { ...b.lineOverrides };
        Object.keys(next).forEach((k) => {
          if (
            prefixes.some((p) => k.startsWith(p)) &&
            next[k] &&
            Object.prototype.hasOwnProperty.call(next[k], "quantity")
          ) {
            const { quantity: _drop, ...rest } = next[k];
            next[k] = rest;
            changed = true;
          }
        });
        return changed ? { ...b, lineOverrides: next } : b;
      }),
    );
  }, []);

  const loadPrWithItems = useCallback(
    async (prId) => {
      const key = String(prId);
      const cached = prList.find((p) => String(p.id) === key);
      if (cached && Array.isArray(cached.items) && cached.items.length > 0) {
        return cached;
      }
      return prService.getOne(key, {
        forManualQuotation: 1,
        ...(isEdit && id ? { excludeQuotationId: id } : {}),
      });
    },
    [prList, prService, isEdit, id],
  );

  const selectLinesOfProduct = useCallback((lines, productId) => {
    const keys = lines
      .filter((l) => l.productId === productId && !l.isQuoteComplete)
      .map((l) => l.key);
    if (keys.length) {
      setSelectedLineKeys((prev) => Array.from(new Set([...prev, ...keys])));
    }
  }, []);

  const handleTogglePr = useCallback(
    async (prId, checked) => {
      const key = String(prId);
      setError("");

      if (!checked) {
        const removedProductIds = Object.values(linePoolByKey)
          .filter((l) => l.prId === key)
          .map((l) => l.productId);
        setSelectedPrIds((prev) => prev.filter((x) => x !== key));
        setLinePoolByKey((prev) => {
          const next = {};
          Object.entries(prev).forEach(([k, l]) => {
            if (l.prId !== key) next[k] = l;
          });
          return next;
        });
        setSelectedLineKeys((prev) =>
          prev.filter((k) => linePoolByKey[k]?.prId !== key),
        );
        clearMergedQtyOverrides(removedProductIds);
        return;
      }

      setPrLoadingId(key);
      try {
        const pr = await loadPrWithItems(key);
        const lines = (pr.items || []).map((item) => buildLineFromPr(pr, item));
        setLinePoolByKey((prev) => {
          const next = { ...prev };
          lines.forEach((l) => {
            next[l.key] = l;
          });
          return next;
        });
        setSelectedPrIds((prev) => (prev.includes(key) ? prev : [...prev, key]));
        // With a product filter active the intent is clear: quote those products.
        productFilterIds.forEach((pid) => selectLinesOfProduct(lines, pid));
        clearMergedQtyOverrides(lines.map((l) => l.productId));
      } catch (err) {
        setError(
          quotationService.getErrorMessage(err, "Failed to load PR lines"),
        );
      } finally {
        setPrLoadingId("");
      }
    },
    [
      linePoolByKey,
      loadPrWithItems,
      clearMergedQtyOverrides,
      selectLinesOfProduct,
      productFilterIds,
      quotationService,
    ],
  );

  const handleProductFilterChange = useCallback(
    (value) => {
      const next = (Array.isArray(value) ? value : value ? [value] : []).map(String);
      const added = next.filter((x) => !productFilterIds.includes(x));
      setProductFilterIds(next);
      // Newly picked products: tick their open lines on the PRs already loaded.
      added.forEach((pid) =>
        selectLinesOfProduct(Object.values(linePoolByKey), pid),
      );
    },
    [productFilterIds, linePoolByKey, selectLinesOfProduct],
  );

  const handleClearPrs = useCallback(() => {
    setSelectedPrIds([]);
    setLinePoolByKey({});
    setSelectedLineKeys([]);
    resetVendorOverrides();
    setError("");
  }, [resetVendorOverrides]);

  /** Product dropdown: every product that still has open qty on some approved PR. */
  const productFilterOptions = useMemo(() => {
    const byProduct = new Map();
    prList.forEach((pr) => {
      (pr.items || []).forEach((item) => {
        const line = buildLineFromPr(pr, item);
        if (!line.productId || line.isQuoteComplete) return;
        const entry = byProduct.get(line.productId) || {
          name: line.productName,
          prIds: new Set(),
        };
        entry.prIds.add(line.prId);
        byProduct.set(line.productId, entry);
      });
    });
    return Array.from(byProduct.entries())
      .sort((a, b) => a[1].name.localeCompare(b[1].name))
      .map(([productId, entry]) => ({
        value: productId,
        name: entry.name,
        label: `${entry.name} · ${entry.prIds.size} PR${entry.prIds.size === 1 ? "" : "s"}`,
      }));
  }, [prList]);

  /** PR checklist rows; narrowed to PRs holding the filtered product. */
  const prRows = useMemo(() => {
    const selectedSet = new Set(selectedPrIds);
    return prList
      .map((pr) => {
        const lines = (pr.items || []).map((item) => buildLineFromPr(pr, item));
        const openLines = lines.filter((l) => !l.isQuoteComplete);
        const matched = productFilterIds.length
          ? openLines.filter((l) => productFilterIds.includes(l.productId))
          : [];
        const prId = String(pr.id);
        const checked = selectedSet.has(prId);
        const sectorId = String(pr.sectorId ?? "");
        const sectorBlocked =
          !checked && selectedSectorId !== null && sectorId !== selectedSectorId;
        return {
          id: prId,
          prNo: pr.prNo || `PR-${pr.id}`,
          category: derivePrCategoryName(pr),
          requestNo: derivePrRequestNo(pr),
          sectorId,
          openLineCount: openLines.length,
          hasMatch: matched.length > 0,
          matchedQty: round4(
            matched.reduce((t, l) => t + toNumber(l.defaultQty, 0), 0),
          ),
          matchedUom: matched[0]?.uom || matched[0]?.productUnitName || "",
          matchedProductCount: new Set(matched.map((l) => l.productId)).size,
          checked,
          disabledReason: sectorBlocked
            ? "Different sector from the selected PRs"
            : "",
        };
      })
      .filter((row) => !productFilterIds.length || row.hasMatch);
  }, [prList, selectedPrIds, productFilterIds, selectedSectorId]);

  /** Dropdown options for the Approved PRs multi-select (same rows as before). */
  const prDropdownOptions = useMemo(
    () =>
      prRows.map((row) => ({
        value: row.id,
        // Searchable text; chips and menu rows render via formatPrOptionLabel.
        label: `${row.prNo} ${row.category} ${row.requestNo}`,
        ...row,
      })),
    [prRows],
  );

  /** Multi-select change: load newly ticked PRs, drop newly unticked ones. */
  const handlePrSelectChange = useCallback(
    async (event) => {
      if (isEdit || prLoadingId) return;
      const next = (event?.target?.value || []).map(String);
      // PRs hidden by the product filter stay selected; only diff visible ones.
      const visibleIds = new Set(prRows.map((row) => row.id));
      const visibleSelected = selectedPrIds.filter((x) => visibleIds.has(x));
      const current = new Set(visibleSelected);
      const nextSet = new Set(next);
      const removed = visibleSelected.filter((x) => !nextSet.has(x));
      const added = next.filter((x) => !current.has(x));
      for (const prId of removed) {
        // eslint-disable-next-line no-await-in-loop
        await handleTogglePr(prId, false);
      }
      for (const prId of added) {
        // eslint-disable-next-line no-await-in-loop
        await handleTogglePr(prId, true);
      }
    },
    [isEdit, prLoadingId, prRows, selectedPrIds, handleTogglePr],
  );

  const handleSelectAllPrs = useCallback(async () => {
    let sector = selectedSectorId;
    const targets = [];
    let skipped = 0;
    prRows.forEach((row) => {
      if (row.checked || row.disabledReason) return;
      if (productFilterIds.length && !row.hasMatch) return;
      if (sector === null) sector = row.sectorId;
      if (row.sectorId === sector) targets.push(row.id);
      else skipped += 1;
    });
    for (const prId of targets) {
      // eslint-disable-next-line no-await-in-loop
      await handleTogglePr(prId, true);
    }
    if (skipped > 0) {
      toast.info(`${skipped} PR${skipped === 1 ? "" : "s"} from another sector skipped.`);
    }
  }, [prRows, selectedSectorId, productFilterIds, handleTogglePr]);

  useEffect(() => {
    if (!canAccess) return;
    let mounted = true;
    const boot = async () => {
      setLoading(true);
      try {
        let quotationRecord = null;
        if (isEdit && id) {
          quotationRecord = await quotationService.getOne(id);
          if (!mounted) return;
        }

        const [prsRes, vendorRes] = await Promise.all([
          prService.getAll(
            approvedManualQuotePrParams(
              quotationRecord?.prId
                ? {
                    includePrId: quotationRecord.prId,
                    excludeQuotationId: id,
                  }
                : {},
            ),
          ),
          vendorService.getSelector({ limit: 500 }),
        ]);
        if (!mounted) return;
        const loadedPrs = prsRes?.items || [];
        setPrList(loadedPrs);
        const vendors = vendorRes?.data || vendorRes?.items || [];
        setVendorOptions(
          vendors.map((v) => ({
            value: String(v.id),
            label:
              v.display_name ||
              v.legal_name ||
              v.vendor_code ||
              `Vendor ${v.id}`,
          })),
        );

        try {
          const unitsRaw = await unitService.getSelector();
          const list = Array.isArray(unitsRaw) ? unitsRaw : [];
          const names = [
            ...new Set(
              list
                .map((u) => String(u?.name || "").trim())
                .filter(Boolean),
            ),
          ].sort((a, b) => a.localeCompare(b));
          if (mounted) setUnitCatalogNames(names);
        } catch {
          if (mounted) setUnitCatalogNames([]);
        }

        if (quotationRecord) {
          const record = quotationRecord;
          setHeader({
            quotationDate: record.date || defaultHeader.quotationDate,
            validUntil: record.validUntil || "",
            currency: record.currency || "BDT",
            deliveryDays: record.deliveryDays
              ? String(record.deliveryDays)
              : "",
            paymentTerms: record.paymentTerms || "",
            paymentTermDays: record.paymentTermDays
              ? String(record.paymentTermDays)
              : "",
            deliveryTerms: record.deliveryTerms || "",
            remarks: record.notes || "",
          });

          const editByPrItemId = {};
          (record.items || []).forEach((item) => {
            editByPrItemId[String(item.prItemId || item.id)] = {
              quantity: String(item.quantity || ""),
              unitPrice: String(item.unitPrice || ""),
              uom: item.uomName || item.uom || "",
              uomId: item.uomId || null,
              taxRate: String(item.taxRate || "0"),
              discount: String(item.discount || "0"),
              discountPercent: String(item.discountPercent || "0"),
              leadTimeDays: String(item.leadTimeDays || ""),
              warrantyDays: String(item.warrantyDays || ""),
              warrantyTerms: item.warrantyTerms || "",
              remarks: item.remarks || "",
            };
          });

          const block = createVendorBlock();
          block.mode = "existing";
          block.vendorId = record.vendorId ? String(record.vendorId) : "";
          block.quotationId = record?.id ? String(record.id) : null;
          block.originalPrIds = [
            ...new Set(
              [record.prId, ...(record.items || []).map((it) => it.prItem?.prId)]
                .filter(Boolean)
                .map(String),
            ),
          ];

          setLoadedQuotationGroupId(record?.quotationGroupId || null);

          // A quotation can span several PRs; load every PR its items belong to.
          const editPrIds = [
            ...new Set(
              [record.prId, ...(record.items || []).map((it) => it.prItem?.prId)]
                .filter(Boolean)
                .map(String),
            ),
          ];
          const pool = {};
          const editPrs = [];
          for (const editPrId of editPrIds) {
            const prFromList = loadedPrs.find(
              (p) => String(p.id) === editPrId,
            );
            const pr =
              prFromList &&
              Array.isArray(prFromList.items) &&
              prFromList.items.length > 0
                ? prFromList
                : await prService.getOne(editPrId, {
                    forManualQuotation: 1,
                    excludeQuotationId: id,
                  });
            if (!mounted) return;
            editPrs.push(pr);
            (pr.items || []).forEach((item) => {
              const line = buildLineFromPr(pr, item);
              pool[line.key] = line;
            });
          }

          const editLinesBySource = {};
          Object.values(pool).forEach((line) => {
            const saved = editByPrItemId[line.prItemId];
            if (saved) editLinesBySource[line.key] = saved;
          });
          const matchedKeys = Object.keys(editLinesBySource).filter(
            (k) => !pool[k].isQuoteComplete,
          );

          // Same product on several PRs shows as one row: seed its combined qty.
          mergeLinesByProduct(matchedKeys.map((k) => pool[k])).forEach(
            (group) => {
              if (group.sourceLineKeys.length < 2) return;
              const parts = group.sourceLineKeys
                .map((k) => editLinesBySource[k])
                .filter(Boolean);
              if (!parts.length) return;
              editLinesBySource[group.key] = {
                ...parts[0],
                quantity: String(
                  round4(
                    parts.reduce((t, part) => t + toNumber(part.quantity, 0), 0),
                  ),
                ),
              };
            },
          );

          block.lineOverrides = editLinesBySource;
          setVendorBlocks([block]);

          if (editPrs.length) {
            setPrList((prev) => {
              const have = new Set(prev.map((p) => String(p.id)));
              const extra = editPrs.filter((p) => !have.has(String(p.id)));
              return extra.length ? [...prev, ...extra] : prev;
            });
            setSelectedPrIds(editPrIds);
            setLinePoolByKey(pool);
            setSelectedLineKeys(matchedKeys);
          }
        }
      } catch (err) {
        if (mounted)
          setError(
            quotationService.getErrorMessage(
              err,
              "Failed to load form dependencies",
            ),
          );
      } finally {
        if (mounted) setLoading(false);
      }
    };
    boot();
    return () => {
      mounted = false;
    };
  }, [canAccess, id, isEdit, prService, quotationService, unitService, vendorService]);

  /**
   * Product filter needs each PR's lines. If the list endpoint didn't include
   * them, fetch the missing PRs once (a few at a time) and merge them in.
   */
  useEffect(() => {
    if (!canAccess || isEdit || !prList.length) return undefined;
    const missing = prList.filter(
      (pr) =>
        (!Array.isArray(pr.items) || pr.items.length === 0) &&
        !hydratedPrIdsRef.current.has(String(pr.id)),
    );
    if (!missing.length) return undefined;

    let cancelled = false;
    (async () => {
      setHydratingPrs(true);
      const hydrated = new Map();
      for (let i = 0; i < missing.length; i += 6) {
        const chunk = missing.slice(i, i + 6);
        // eslint-disable-next-line no-await-in-loop
        const results = await Promise.allSettled(
          chunk.map((pr) => prService.getOne(pr.id, { forManualQuotation: 1 })),
        );
        results.forEach((r, idx) => {
          if (r.status === "fulfilled" && r.value) {
            hydrated.set(String(chunk[idx].id), r.value);
          }
        });
        if (cancelled) return;
      }
      missing.forEach((pr) => hydratedPrIdsRef.current.add(String(pr.id)));
      setPrList((prev) =>
        prev.map((pr) =>
          hydrated.has(String(pr.id)) ? { ...pr, ...hydrated.get(String(pr.id)) } : pr,
        ),
      );
      setHydratingPrs(false);
    })();
    return () => {
      cancelled = true;
      setHydratingPrs(false);
    };
  }, [canAccess, isEdit, prList, prService]);

  /**
   * Reloads PR list, vendor options, and unit catalog from the server without
   * discarding entered header/vendor data. If a PR is currently selected, its
   * lines are re-fetched too (e.g. to pick up updated qty/price/uom), and the
   * current line selection is preserved for any keys still present.
   */
  const handleRefresh = useCallback(async () => {
    if (!canAccess || refreshing) return;
    setRefreshing(true);
    setError("");
    try {
      const [prsRes, vendorRes] = await Promise.all([
        prService.getAll(
          approvedManualQuotePrParams(
            isEdit && id && selectedPrIds[0]
              ? { includePrId: selectedPrIds[0], excludeQuotationId: id }
              : {},
          ),
        ),
        vendorService.getSelector({ limit: 500 }),
      ]);
      const loadedPrs = prsRes?.items || [];
      hydratedPrIdsRef.current = new Set();
      setPrList(loadedPrs);
      const vendors = vendorRes?.data || vendorRes?.items || [];
      setVendorOptions(
        vendors.map((v) => ({
          value: String(v.id),
          label:
            v.display_name ||
            v.legal_name ||
            v.vendor_code ||
            `Vendor ${v.id}`,
        })),
      );

      try {
        const unitsRaw = await unitService.getSelector();
        const list = Array.isArray(unitsRaw) ? unitsRaw : [];
        const names = [
          ...new Set(
            list.map((u) => String(u?.name || "").trim()).filter(Boolean),
          ),
        ].sort((a, b) => a.localeCompare(b));
        setUnitCatalogNames(names);
      } catch {
        // Keep the previously loaded unit catalog if this sub-fetch fails.
      }

      if (selectedPrIds.length) {
        const nextPool = {};
        for (const prId of selectedPrIds) {
          const fromList = loadedPrs.find((p) => String(p.id) === String(prId));
          const refreshedPr =
            fromList && Array.isArray(fromList.items) && fromList.items.length > 0
              ? fromList
              : // eslint-disable-next-line no-await-in-loop
                await prService.getOne(prId, {
                  forManualQuotation: 1,
                  ...(isEdit && id ? { excludeQuotationId: id } : {}),
                });
          (refreshedPr.items || []).forEach((item) => {
            const line = buildLineFromPr(refreshedPr, item);
            nextPool[line.key] = line;
          });
        }
        setLinePoolByKey(nextPool);
        setSelectedLineKeys((prev) =>
          prev.filter((key) => nextPool[key] && !nextPool[key].isQuoteComplete),
        );
      }

      toast.success("Form data refreshed");
    } catch (err) {
      const message = quotationService.getErrorMessage(
        err,
        "Failed to refresh form data",
      );
      setError(message);
      toast.error(message);
    } finally {
      setRefreshing(false);
    }
  }, [
    canAccess,
    refreshing,
    prService,
    vendorService,
    unitService,
    quotationService,
    selectedPrIds,
    isEdit,
    id,
  ]);

  const updateVendorBlock = (blockId, updater) =>
    setVendorBlocks((prev) =>
      prev.map((block) => (block.id === blockId ? updater(block) : block)),
    );

  const addVendorBlock = () =>
    setVendorBlocks((prev) => [...prev, createVendorBlock()]);
  const removeVendorBlock = (blockId) =>
    setVendorBlocks((prev) =>
      prev.length <= 1 ? prev : prev.filter((block) => block.id !== blockId),
    );

  const updateLineOverride = (blockId, lineKey, field, value) => {
    updateVendorBlock(blockId, (block) => {
      const prevRow = block.lineOverrides[lineKey] || {};
      return {
        ...block,
        lineOverrides: {
          ...block.lineOverrides,
          [lineKey]: {
            ...prevRow,
            [field]: value,
          },
        },
      };
    });
  };

  const toggleLineInclusion = (blockId, lineKey, included, sourceLineKeys = null) => {
    const targetLine = pricingLines.find((entry) => entry.key === lineKey);
    const keysToUpdate =
      sourceLineKeys?.length > 0
        ? sourceLineKeys
        : targetLine?.sourceLineKeys?.length > 0
          ? targetLine.sourceLineKeys
          : [lineKey];
    updateVendorBlock(blockId, (block) => {
      const nextIncluded = { ...block.includedLineKeys };
      keysToUpdate.forEach((k) => {
        nextIncluded[k] = included;
      });
      const nextBlock = {
        ...block,
        includedLineKeys: nextIncluded,
      };

      if (!included) {
        return nextBlock;
      }

      const line =
        pricingLines.find((entry) => entry.key === lineKey) ||
        selectedLines.find((entry) => entry.key === lineKey);
      const prevRow = getOverrideForPricingLine(block, line || { key: lineKey });
      if (
        line &&
        !Object.prototype.hasOwnProperty.call(prevRow, "taxRate") &&
        Number(line.taxRate || 0) > 0
      ) {
        nextBlock.lineOverrides = {
          ...block.lineOverrides,
          [lineKey]: {
            ...prevRow,
            taxRate: String(line.taxRate),
          },
        };
      }

      return nextBlock;
    });
  };

  const resolveVendorIdForBlock = async (block) => {
    if (block.mode === "existing") {
      if (!block.vendorId) throw new Error("Select a vendor for each vendor block.");
      return block.vendorId;
    }

    if (!scope.companyId)
      throw new Error(
        "Select at least one PR line to infer company scope for new vendor creation.",
      );

    const payload = {
      company_id: scope.companyId,
      legal_name: block.newVendor.legal_name || block.newVendor.display_name,
      display_name: block.newVendor.display_name || block.newVendor.legal_name,
      email: block.newVendor.email || undefined,
      phone: block.newVendor.phone || undefined,
      vendor_category: block.newVendor.vendor_category || "local",
      vendor_type: block.newVendor.vendor_type || "reseller",
      status: block.newVendor.status || "active",
    };

    const created = await vendorService.create(payload);
    const nextVendorId = String(created?.id || created?.data?.id || "");
    if (!nextVendorId)
      throw new Error("Vendor was created but the response did not return an id.");
    setVendorOptions((prev) => {
      if (prev.some((entry) => String(entry.value) === nextVendorId))
        return prev;
      return [...prev, { value: nextVendorId, label: payload.display_name }];
    });
    return nextVendorId;
  };

  /** Maps included pricing lines to API items (expands merged rows per prItemId). */
  const buildItemsForVendorBlock = (block, lines, blockIndex = 0) => {
    const included = lines.filter((line) => isLineIncludedForBlock(block, line));
    if (!included.length) {
      const prefix =
        vendorBlocks.length > 1
          ? `Vendor block ${blockIndex + 1}: `
          : "";
      return {
        ok: false,
        message: `${prefix}Check at least one line to include in this vendor quotation.`,
        items: [],
      };
    }
    const items = [];
    for (const line of included) {
      const override = getOverrideForPricingLine(block, line);
      const sourceKeys = line.sourceLineKeys?.length
        ? line.sourceLineKeys
        : [line.key];
      const sourceLines = sourceKeys
        .map((k) => linePoolByKey[k])
        .filter(Boolean);
      if (!sourceLines.length) continue;

      const hasQtyKey = Object.prototype.hasOwnProperty.call(
        override,
        "quantity",
      );
      const mergedQty =
        !hasQtyKey || String(override.quantity ?? "").trim() === ""
          ? sourceLines.reduce(
              (sum, sl) => sum + toNumber(sl.defaultQty, 0),
              0,
            )
          : toNumber(override.quantity, 0);
      const allocatedQtys = allocateQuantitiesAcrossSourceLines(
        sourceLines,
        mergedQty,
      );

      const unitPrice = parseOptionalCommercialNumber(override.unitPrice);
      if (unitPrice === null) {
        const prefix =
          vendorBlocks.length > 1
            ? `Vendor block ${blockIndex + 1}: `
            : "";
        return {
          ok: false,
          message: `${prefix}Enter a unit price for “${line.productName}”.`,
          items: [],
        };
      }
      if (unitPrice < 0) {
        const prefix =
          vendorBlocks.length > 1
            ? `Vendor block ${blockIndex + 1}: `
            : "";
        return {
          ok: false,
          message: `${prefix}Unit price cannot be negative for “${line.productName}”.`,
          items: [],
        };
      }
      if (unitPrice === 0) {
        const prefix =
          vendorBlocks.length > 1
            ? `Vendor block ${blockIndex + 1}: `
            : "";
        return {
          ok: false,
          message: `${prefix}Enter a unit price greater than zero for “${line.productName}”.`,
          items: [],
        };
      }
      const taxParsed = parseOptionalCommercialNumber(override.taxRate);
      const discParsed = parseOptionalCommercialNumber(override.discount);
      const discPctParsed = parseOptionalCommercialNumber(
        override.discountPercent,
      );
      const leadParsed = parseOptionalCommercialNumber(override.leadTimeDays);
      const warrantyDaysParsed = parseOptionalCommercialNumber(
  override.warrantyDays,
);

const warrantyTerms = String(
  override.warrantyTerms ?? ""
).trim();
      const uomIdResolved =
        override.uomId ||
        line.uomId ||
        resolveDefaultUomId({ unitId: line.productUnitId, unit: line.productUnitName }, "purchase") ||
        null;
      const remarks = String(override.remarks ?? "").trim();

      for (let idx = 0; idx < sourceLines.length; idx += 1) {
        const sourceLine = sourceLines[idx];
        const qty = allocatedQtys[idx];
        if (qty < 0) {
          const prefix =
            vendorBlocks.length > 1
              ? `Vendor block ${blockIndex + 1}: `
              : "";
          return {
            ok: false,
            message: `${prefix}Quantity for “${sourceLine.productName}” cannot be negative.`,
            items: [],
          };
        }
        items.push({
          prId: sourceLine.prId,
          prItemId: sourceLine.prItemId,
          productId: sourceLine.productId,
          quantity: String(qty),
          unitPrice: String(unitPrice),
          uomId: uomIdResolved ? Number(uomIdResolved) : null,
          taxRate: taxParsed !== null ? String(taxParsed) : "0",
          discount: discParsed !== null ? String(discParsed) : "0",
          discountPercent: discPctParsed !== null ? String(discPctParsed) : "0",
          leadTimeDays:
            leadParsed !== null && leadParsed >= 0 ? String(leadParsed) : "",
          warrantyDays: parseOptionalCommercialNumber(override.warrantyDays) ?? null,
          warrantyTerms: override.warrantyTerms || null,
          remarks,
        });
      }
    }
    return { ok: true, items };
  };

  const save = async () => {
    if (!selectedLines.length) {
      setError("Select at least one PR line before saving.");
      toast.error("Select at least one PR line before saving.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      if (isEdit) {
        const groupIdToUse = loadedQuotationGroupId || newQuotationGroupId();
        const prepared = [];
        for (let bi = 0; bi < vendorBlocks.length; bi += 1) {
          const block = vendorBlocks[bi];
          const built = buildItemsForVendorBlock(block, pricingLines, bi);
          if (!built.ok) {
            setError(built.message);
            toast.error(built.message);
            return;
          }
          prepared.push({ block, items: built.items });
        }
        let savedCount = 0;
        for (const { block, items } of prepared) {
          const byPr = groupItemsByPr(items);
          let createGroups = Array.from(byPr.entries());

          if (block.quotationId) {
            // Items of the PR(s) this quotation already covers stay on it;
            // any newly added PR gets its own quotation.
            const own = new Set((block.originalPrIds || []).map(String));
            const ownItems = [];
            createGroups = [];
            byPr.forEach((list, prKey) => {
              if (own.has(prKey)) ownItems.push(...list);
              else createGroups.push([prKey, list]);
            });
            if (!ownItems.length) {
              const msg =
                "Keep at least one line with quantity for the PR of the quotation being edited.";
              setError(msg);
              toast.error(msg);
              return;
            }
            await quotationService.updatePhonePr(
              block.quotationId,
              {
                ...header,
                companyId: scope.companyId,
                sectorId: scope.sectorId,
                quotationGroupId: groupIdToUse,
              },
              ownItems,
            );
            savedCount += 1;
          }

          if (createGroups.length) {
            const vendorId = await resolveVendorIdForBlock(block);
            for (const [prKey, prItems] of createGroups) {
              await quotationService.createPhonePr(
                {
                  ...header,
                  prId: prKey,
                  companyId: scope.companyId,
                  sectorId: scope.sectorId,
                  vendorId,
                  quotationGroupId: groupIdToUse,
                },
                prItems,
              );
              savedCount += 1;
            }
          }
        }
        toast.success(
          `${savedCount} manual quotation${savedCount > 1 ? "s" : ""} saved`,
        );
      } else {
        const createPayloads = [];
        for (let bi = 0; bi < vendorBlocks.length; bi += 1) {
          const block = vendorBlocks[bi];
          const built = buildItemsForVendorBlock(block, pricingLines, bi);
          if (!built.ok) {
            setError(built.message);
            toast.error(built.message);
            return;
          }
          createPayloads.push({ block, items: built.items });
        }
        const quotationGroupId = newQuotationGroupId();
        let createdCount = 0;
        for (const { block, items } of createPayloads) {
          const vendorId = await resolveVendorIdForBlock(block);
          // One quotation per vendor per PR: the combined row is only a
          // display/entry convenience, each PR keeps its own quotation.
          for (const [prKey, prItems] of groupItemsByPr(items)) {
            await quotationService.createPhonePr(
              {
                ...header,
                prId: prKey,
                companyId: scope.companyId,
                sectorId: scope.sectorId,
                vendorId,
                quotationGroupId,
              },
              prItems,
            );
            createdCount += 1;
          }
        }
        toast.success(
          `${createdCount} manual quotation${createdCount > 1 ? "s" : ""} created`,
        );
      }
      navigate("/manual-quotations");
    } catch (err) {
      const rawMessage = quotationService.getErrorMessage(
        err,
        err?.message || "Failed to save manual quotation",
      );
      const message = normalizeManualQuotationSaveError(rawMessage);
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (!canAccess) {
    return (
      <ScmAccessScopeNotice
        title="Access required"
        message="You do not have permission to manage manual quotations."
      />
    );
  }

  if (isEdit && loading) {
    return (
      <div className="py-20 text-center text-slate-500 dark:text-slate-400">
        Loading manual quotation…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ScmPageHeader
        title={isEdit ? "Edit Manual Quotation" : "Create Manual Quotation"}
        subtitle="Capture vendor quotes against approved purchase requisitions and selected product lines."
        backLink="/manual-quotations"
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Source PR
          </p>
          <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
            {selectedPrRecords.length
              ? selectedPrRecords.map((pr) => pr.prNo || `PR-${pr.id}`).join(", ")
              : "—"}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {selectedPrRecords.length > 1
              ? `${selectedPrRecords.length} requisitions combined.`
              : "Pick one or more approved requisitions."}
          </p>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Selected lines
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {pricingLines.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Products included in this quotation.
          </p>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Vendor blocks
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {vendorBlocks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            One quotation record per vendor block on create.
          </p>
        </div>
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50 px-4 py-4 shadow-sm dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-emerald-700 dark:text-emerald-200">
            Estimated ref total
          </p>
          <p className="mt-2 text-2xl font-semibold text-emerald-900 dark:text-emerald-50">
            ৳{Math.round(estimatedRefTotal).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-emerald-700/80 dark:text-emerald-200/80">
            Sum of PR reference prices for selected lines.
          </p>
        </div>
      </section>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      ) : null}

      <ScmDetailSection title="Quotation header" className="mb-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <LabelField htmlFor="pq-quotationDate">Quotation date</LabelField>
            <input
              id="pq-quotationDate"
              type="date"
              value={header.quotationDate}
              onChange={(e) =>
                setHeader((p) => ({ ...p, quotationDate: e.target.value }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <LabelField htmlFor="pq-validUntil">Valid until</LabelField>
            <DatePicker
              id="pq-validUntil"
              value={header.validUntil}
              onChange={(value) =>
                setHeader((p) => ({ ...p, validUntil: value }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <LabelField htmlFor="pq-currency">Currency</LabelField>
            <input
              id="pq-currency"
              value={header.currency}
              onChange={(e) =>
                setHeader((p) => ({ ...p, currency: e.target.value }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <LabelField htmlFor="pq-deliveryDays">Delivery days</LabelField>
            <input
              id="pq-deliveryDays"
              type="number"
              min="0"
              value={header.deliveryDays}
              onChange={(e) =>
                setHeader((p) => ({ ...p, deliveryDays: e.target.value }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <LabelField htmlFor="pq-paymentTermDays">
              Payment term days
            </LabelField>
            <input
              id="pq-paymentTermDays"
              type="number"
              min="0"
              value={header.paymentTermDays}
              onChange={(e) =>
                setHeader((p) => ({ ...p, paymentTermDays: e.target.value }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <LabelField htmlFor="pq-paymentTerms">Payment terms</LabelField>
            <input
              id="pq-paymentTerms"
              value={header.paymentTerms}
              onChange={(e) =>
                setHeader((p) => ({ ...p, paymentTerms: e.target.value }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <LabelField htmlFor="pq-deliveryTerms">Delivery terms</LabelField>
            <input
              id="pq-deliveryTerms"
              value={header.deliveryTerms}
              onChange={(e) =>
                setHeader((p) => ({ ...p, deliveryTerms: e.target.value }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <LabelField htmlFor="pq-remarks">Remarks</LabelField>
            <input
              id="pq-remarks"
              type="text"
              value={header.remarks}
              onChange={(e) =>
                setHeader((p) => ({ ...p, remarks: e.target.value }))
              }
              className={inputClass}
            />
          </div>
        </div>
      </ScmDetailSection>

      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
        <ScmDetailSection title="Source PR & products">
          <div className="space-y-3">
            <div>
              <LabelField htmlFor="pq-productFilter">Filter by product</LabelField>
              <SearchableSelect
                id="pq-productFilter"
                name="productFilter"
                isMultiple
                value={productFilterIds.filter((x) =>
                  productFilterOptions.some((o) => o.value === x),
                )}
                onChange={(e) => handleProductFilterChange(e.target.value)}
                options={productFilterOptions}
                placeholder={hydratingPrs ? "Loading products…" : "All products"}
                disabled={loading || isEdit}
                closeMenuOnSelect={false}
                hideSelectedOptions={false}
                formatOptionLabel={(option, { context }) =>
                  context === "value" ? option.name : option.label
                }
                styles={prMultiSelectStyles}
              />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {productFilterIds.length
                  ? "Only PRs that still need the picked product(s) are listed."
                  : "Pick one or more products to list just the PRs that contain them."}
              </p>
            </div>

            <div className="border-t border-slate-200 pt-3 dark:border-slate-700">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <LabelField>Approved PRs</LabelField>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedPrIds.length} selected
                  </span>
                  {!isEdit ? (
                    <>
                      <button
                        type="button"
                        onClick={handleSelectAllPrs}
                        disabled={loading || Boolean(prLoadingId) || prRows.length === 0}
                        className="text-xs font-semibold text-emerald-700 hover:underline disabled:cursor-not-allowed disabled:opacity-50 dark:text-emerald-300"
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        onClick={handleClearPrs}
                        disabled={loading || Boolean(prLoadingId) || selectedPrIds.length === 0}
                        className="text-xs font-semibold text-slate-600 hover:underline disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-300"
                      >
                        Clear
                      </button>
                    </>
                  ) : null}
                </div>
              </div>

              <SearchableSelect
                id="pq-approvedPrs"
                name="approvedPrs"
                isMultiple
                value={selectedPrIds.filter((x) => prRows.some((row) => row.id === x))}
                options={prDropdownOptions}
                onChange={handlePrSelectChange}
                disabled={loading || isEdit}
                isLoading={hydratingPrs || Boolean(prLoadingId)}
                closeMenuOnSelect={false}
                hideSelectedOptions={false}
                isClearable={false}
                isOptionDisabled={(option) => Boolean(option.disabledReason)}
                formatOptionLabel={formatPrOptionLabel}
                placeholder={
                  hydratingPrs
                    ? "Loading PR products…"
                    : "Select one or more approved PRs"
                }
                noOptionsMessage={() =>
                  hydratingPrs
                    ? "Loading PR products…"
                    : productFilterIds.length
                      ? "No approved PR has open qty for these products."
                      : "No approved PRs available."
                }
                styles={prMultiSelectStyles}
              />
              {isEdit ? (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  PRs cannot be changed while editing.
                </p>
              ) : null}
            </div>

            <div className="border-t border-slate-200 pt-3 dark:border-slate-700">
              {selectedPrIds.length === 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
                  Select one or more approved PRs to load product lines.
                </div>
              ) : sourceProductRows.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
                  No lines found on the selected requisitions.
                </div>
              ) : (
                <div className="space-y-2">
                  {sourceProductRows.map((line) => {
                    const complete = Boolean(line.isQuoteComplete);
                    const checked =
                      !complete &&
                      line.sourceLineKeys.every((key) =>
                        selectedLineKeys.includes(key),
                      );
                    const unitLabels = [
                      ...new Set(
                        [line.uom, line.productUnitName].filter(Boolean),
                      ),
                    ];
                    const unitText = unitLabels.join(" · ");
                    const multiPr = line.prBreakdown.length > 1;
                    return (
                      <label
                        key={line.key}
                        className={`flex items-start gap-3 rounded-2xl border p-3 transition-colors dark:border-slate-700 ${
                          complete
                            ? "cursor-not-allowed border-slate-200 bg-slate-100/80 opacity-75 dark:border-slate-700 dark:bg-slate-900/40"
                            : checked
                              ? "cursor-pointer border-emerald-400 bg-emerald-50/80 dark:bg-emerald-950/30"
                              : "cursor-pointer border-slate-200 bg-white hover:border-slate-300 dark:bg-slate-950/60"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 disabled:cursor-not-allowed"
                          checked={checked}
                          disabled={complete || loading}
                          onChange={() => {
                            if (complete) return;
                            setSelectedLineKeys((prev) => {
                              if (checked) {
                                return prev.filter(
                                  (k) => !line.sourceLineKeys.includes(k),
                                );
                              }
                              const next = new Set(prev);
                              line.sourceLineKeys.forEach((k) => {
                                if (!linePoolByKey[k]?.isQuoteComplete) {
                                  next.add(k);
                                }
                              });
                              return Array.from(next);
                            });
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                {line.productName}
                              </p>
                              {complete ? (
                                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                                  Processed
                                </span>
                              ) : null}
                            </div>
                            {!complete ? (
                              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                                {formatQty(line.defaultQty)}
                                {unitText ? ` ${line.uom || line.productUnitName}` : ""}
                              </p>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {complete
                              ? `Quoted ${formatQty(line.quotedQty)} / ${formatQty(line.originalQty)}`
                              : `Qty ${formatQty(line.defaultQty)} remaining of ${formatQty(line.originalQty)}`}
                            {" · Ref ৳"}
                            {Number(line.defaultPrice || 0).toLocaleString()}
                            {unitText ? ` · ${unitText}` : ""}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {line.prBreakdown.map((p) => (
                              <span
                                key={p.prId}
                                className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                              >
                                {p.prNo}
                                {multiPr && !complete ? ` · ${formatQty(p.remaining)}` : ""}
                              </span>
                            ))}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </ScmDetailSection>
        </div>

        <div className="min-w-0 lg:col-span-8">
        <ScmDetailSection title="Vendor selection">
          <div className="space-y-3">
            {vendorBlocks.map((block, blockIndex) => (
              <div
                key={block.id}
                className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                      {blockIndex + 1}
                    </span>
                     <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Vendor block {block.quotationId ? "(existing)" : ""}
                      </span>
                  </div>
                  {vendorBlocks.length > 1 && !block.quotationId ? (
                    <button
                      type="button"
                      onClick={() => removeVendorBlock(block.id)}
                      className="rounded-full border border-red-200 px-2 py-0.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:hover:bg-red-950/30"
                    >
                      Remove
                    </button>
                  ) : null}
                </div>

                {!isEdit ? (
                  <div className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <div className="sm:col-span-1">
                      <LabelField htmlFor={`mode-${block.id}`}>Mode</LabelField>
                      <SearchableSelect
                        id={`mode-${block.id}`}
                        value={block.mode}
                        onChange={(e) =>
                          updateVendorBlock(block.id, (prev) => ({
                            ...prev,
                            mode: e.target.value,
                          }))
                        }
                        options={vendorModeOptions}
                        placeholder="Mode"
                      />
                    </div>
                    {block.mode === "existing" ? (
                      <div className="sm:col-span-3">
                        <LabelField htmlFor={`vendor-${block.id}`}>
                          Vendor
                        </LabelField>
                        <SearchableSelect
                          id={`vendor-${block.id}`}
                          value={block.vendorId}
                          onChange={(e) =>
                            updateVendorBlock(block.id, (prev) => ({
                              ...prev,
                              vendorId: e.target.value,
                            }))
                          }
                          options={vendorOptionsForBlock(
                            vendorOptions,
                            vendorBlocks,
                            block.id,
                          )}
                          placeholder="Select vendor"
                        />
                      </div>
                    ) : (
                      <>
                        <div className="sm:col-span-2">
                          <LabelField>Display name</LabelField>
                          <input
                            value={block.newVendor.display_name}
                            onChange={(e) =>
                              updateVendorBlock(block.id, (prev) => ({
                                ...prev,
                                newVendor: {
                                  ...prev.newVendor,
                                  display_name: e.target.value,
                                },
                              }))
                            }
                            className={inputClass}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <LabelField>Legal name</LabelField>
                          <input
                            value={block.newVendor.legal_name}
                            onChange={(e) =>
                              updateVendorBlock(block.id, (prev) => ({
                                ...prev,
                                newVendor: {
                                  ...prev.newVendor,
                                  legal_name: e.target.value,
                                },
                              }))
                            }
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <LabelField>Phone</LabelField>
                          <input
                            value={block.newVendor.phone}
                            onChange={(e) =>
                              updateVendorBlock(block.id, (prev) => ({
                                ...prev,
                                newVendor: {
                                  ...prev.newVendor,
                                  phone: e.target.value,
                                },
                              }))
                            }
                            className={inputClass}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <LabelField>Email</LabelField>
                          <input
                            type="email"
                            value={block.newVendor.email}
                            onChange={(e) =>
                              updateVendorBlock(block.id, (prev) => ({
                                ...prev,
                                newVendor: {
                                  ...prev.newVendor,
                                  email: e.target.value,
                                },
                              }))
                            }
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <LabelField>Category</LabelField>
                          <SearchableSelect
                            value={block.newVendor.vendor_category}
                            onChange={(e) =>
                              updateVendorBlock(block.id, (prev) => ({
                                ...prev,
                                newVendor: {
                                  ...prev.newVendor,
                                  vendor_category: e.target.value,
                                },
                              }))
                            }
                            options={vendorCategoryOptions}
                          />
                        </div>
                        <div>
                          <LabelField>Type</LabelField>
                          <SearchableSelect
                            value={block.newVendor.vendor_type}
                            onChange={(e) =>
                              updateVendorBlock(block.id, (prev) => ({
                                ...prev,
                                newVendor: {
                                  ...prev.newVendor,
                                  vendor_type: e.target.value,
                                },
                              }))
                            }
                            options={vendorTypeOptions}
                          />
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="mb-2">
                    <LabelField htmlFor={`edit-vendor-${block.id}`}>
                      Vendor
                    </LabelField>
                    <SearchableSelect
                      id={`edit-vendor-${block.id}`}
                      value={block.vendorId}
                      onChange={(e) =>
                        updateVendorBlock(block.id, (prev) => ({
                          ...prev,
                          vendorId: e.target.value,
                        }))
                      }
                      options={vendorOptionsForBlock(
                        vendorOptions,
                        vendorBlocks,
                        block.id,
                      )}
                      placeholder="Select vendor"
                    />
                  </div>
                )}
                <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                    Line pricing
                  </p>
                  {selectedLineKeys.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      Select product lines on the left to enter pricing per vendor.
                    </p>
                  ) : (
                    <ManualQuotationLinePricingTable
                      lines={pricingLines}
                      block={block}
                      loading={loading}
                      unitCatalogNames={unitCatalogNames}
                      isLineIncludedForBlock={isLineIncludedForBlock}
                      toggleLineInclusion={toggleLineInclusion}
                      updateLineOverride={updateLineOverride}
                      uomFieldDisplay={uomFieldDisplay}
                      quantityDisplay={quantityDisplay}
                      commercialFieldDisplay={commercialFieldDisplay}
                      mergedUomDropdownOptions={mergedUomDropdownOptions}
                      getLineOverride={getOverrideForPricingLine}
                    />
                  )}
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={addVendorBlock}
              className="rounded-full border border-emerald-200 px-4 py-2 text-sm font-semibold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-200 dark:hover:bg-emerald-500/10"
            >
              Add vendor block
            </button>
          </div>
        </ScmDetailSection>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <ScmActionButton
          icon="heroicons:check"
          label={saving ? "Saving…" : "Save"}
          variant="primary"
          onClick={save}
          disabled={
            saving ||
            loading ||
            !selectedLineKeys.length ||
            !canAccess
          }
        />
        <ScmActionButton
          icon="heroicons:arrow-path-rounded-square"
          label={refreshing ? "Refreshing…" : "Refresh"}
          variant="secondary"
          onClick={handleRefresh}
          disabled={false}
        />
        <ScmActionButton
          icon="heroicons:arrow-path"
          label="Reset"
          variant="secondary"
          onClick={handleReset}
          disabled={false}
        />
        <ScmActionButton
          icon="heroicons:x-mark"
          label="Cancel"
          variant="secondary"
          onClick={() => navigate("/manual-quotations")}
          disabled={saving}
        />
      </div>
    </div>
  );
}