import { todayDate, addMonthsToDateOnly } from "../../utils/dateOnly.js";

export const prTypeOptions = [
  { label: "Standard", value: "standard" },
  { label: "Urgent", value: "urgent" },
  { label: "Blanket", value: "blanket" },
  { label: "Contract", value: "contract" },
];

export const priorityOptions = [
  { label: "Low", value: "low" },
  { label: "Medium", value: "medium" },
  { label: "High", value: "high" },
  { label: "Urgent", value: "urgent" },
];

export const dateTypeOptions = [
  { label: "Required date", value: "required" },
  { label: "Created date", value: "created" },
];

export const actionOptions = [
  { label: "Purchase", value: "purchase" },
  { label: "Transfer", value: "transfer" },
  { label: "Partial purchase", value: "partial_purchase" },
  { label: "Partial transfer", value: "partial_transfer" },
  { label: "Decline / cancel", value: "decline" },
];

export const GRID_ONLY_ACTIONS = new Set([
  "transfer",
  "partial_purchase",
  "partial_transfer",
]);

export function isGridOnlyPlannerAction(action) {
  return GRID_ONLY_ACTIONS.has(String(action || "").toLowerCase());
}

let bucketOrderCounter = 0;

export function nextBucketOrder() {
  bucketOrderCounter += 1;
  return bucketOrderCounter;
}

export function getPlannerDraftStorageKey({
  mode = "create",
  userId,
  requisitionId,
} = {}) {
  const uid = userId != null ? String(userId) : "anon";
  if (mode === "edit" && requisitionId != null && requisitionId !== "") {
    return `scm:pr-planner:edit:${uid}:${requisitionId}`;
  }
  return `scm:pr-planner:create:${uid}`;
}

export function serializeGridOnlyPlans(requestPlans = {}) {
  return Object.entries(requestPlans).reduce((out, [id, plan]) => {
    if (!plan?.selected) return out;
    const action = String(plan?.action || "").toLowerCase();
    if (!GRID_ONLY_ACTIONS.has(action)) return out;
    out[id] = {
      selected: Boolean(plan?.selected),
      action,
      purchaseQty: plan?.purchaseQty,
      remainingHandling: plan?.remainingHandling ?? "final",
    };
    return out;
  }, {});
}

export function deserializeGridOnlyPlans(raw) {
  if (raw == null || raw === "") return {};
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== "object") return {};
    return Object.entries(parsed).reduce((out, [id, plan]) => {
      const action = String(plan?.action || "").toLowerCase();
      if (!GRID_ONLY_ACTIONS.has(action)) return out;
      out[id] = {
        selected: Boolean(plan?.selected),
        action,
        purchaseQty: plan?.purchaseQty,
        remainingHandling: plan?.remainingHandling ?? "final",
      };
      return out;
    }, {});
  } catch {
    return {};
  }
}

export function loadPersistedGridPlans(storageKey) {
  if (typeof sessionStorage === "undefined" || !storageKey) return {};
  return deserializeGridOnlyPlans(sessionStorage.getItem(storageKey));
}

export function savePersistedGridPlans(storageKey, requestPlans = {}) {
  if (typeof sessionStorage === "undefined" || !storageKey) return;
  const serialized = serializeGridOnlyPlans(requestPlans);
  if (!Object.keys(serialized).length) {
    sessionStorage.removeItem(storageKey);
    return;
  }
  sessionStorage.setItem(storageKey, JSON.stringify(serialized));
}

export function clearPlannerDraftStorage(storageKey) {
  if (typeof sessionStorage === "undefined" || !storageKey) return;
  sessionStorage.removeItem(storageKey);
}

export function clearAllPlannerDraftKeys() {
  if (typeof sessionStorage === "undefined") return;
  const keys = [];
  for (let i = 0; i < sessionStorage.length; i += 1) {
    const key = sessionStorage.key(i);
    if (key?.startsWith("scm:pr-planner:")) keys.push(key);
  }
  keys.forEach((key) => sessionStorage.removeItem(key));
}

export function mergePersistedGridPlans(defaultPlans, persistedPlans = {}, lineIds = []) {
  const normalizedLineIds = Array.isArray(lineIds)
    ? lineIds.map((entry) =>
        entry != null && typeof entry === "object" && "id" in entry
          ? String(entry.id)
          : String(entry),
      )
    : Object.keys(defaultPlans);
  const allowedIds = new Set(normalizedLineIds.map(String));
  const next = { ...defaultPlans };

  for (const [id, persisted] of Object.entries(persistedPlans)) {
    if (!allowedIds.has(String(id)) || !next[id]) continue;
    const action = String(persisted?.action || "").toLowerCase();
    if (!GRID_ONLY_ACTIONS.has(action)) continue;
    next[id] = {
      ...next[id],
      selected: Boolean(persisted?.selected),
      action,
      purchaseQty:
        persisted?.purchaseQty != null
          ? String(persisted.purchaseQty)
          : next[id].purchaseQty,
      remainingHandling: persisted?.remainingHandling ?? next[id].remainingHandling,
    };
  }

  return next;
}

// Request header statuses the planner API still accepts for processing.
// Mirrors the backend guard in PurchaseRequisitionService::processPlanning.
export const PLANNABLE_REQUEST_STATUSES = new Set([
  "approved",
  "partially_fulfilled",
  "acknowledged",
  "transfer",
]);

export function isPlannableRequestStatus(status) {
  return PLANNABLE_REQUEST_STATUSES.has(String(status || "").toLowerCase());
}

// Derives a staged plan from a line's item status. The action is preserved so the
// grid renders the correct action, but the line is never auto-selected: a line the
// planner never touched must not be submitted to the processing endpoint.
export function planFromLineItemStatus(line) {
  const status = String(line?.status || line?.itemStatus || "").toLowerCase();
  if (status === "partial_purchase") {
    return {
      selected: false,
      action: "partial_purchase",
      purchaseQty: "0",
      remainingHandling: "final",
    };
  }
  if (status === "partial_transfer") {
    return {
      selected: false,
      action: "partial_transfer",
      purchaseQty: "0",
      remainingHandling: "final",
    };
  }
  if (status === "transfer") {
    return {
      selected: false,
      action: "transfer",
      purchaseQty: "0",
      remainingHandling: "final",
    };
  }
  if (isTransferCompletedPlannerLine(line)) {
    return {
      selected: false,
      action: "transfer",
      purchaseQty: "0",
      remainingHandling: "final",
    };
  }
  return null;
}

export function buildInitialRequestPlans(
  lines = [],
  { persistedPlans, persisted } = {},
) {
  const persistedSource = persistedPlans ?? persisted ?? {};
  const defaults = buildDefaultRequestPlans(lines);
  const merged = mergePersistedGridPlans(
    defaults,
    persistedSource,
    lines.map((line) => line.id),
  );

  for (const line of lines) {
    const statusPlan = planFromLineItemStatus(line);
    if (!statusPlan) continue;
    if (persistedSource?.[line.id]) continue;
    merged[line.id] = { ...merged[line.id], ...statusPlan };
  }

  return merged;
}

export const tabConfigs = [
  {
    key: "category",
    label: "Category",
    group: (line) => categoryLabel(line),
    subgroup: (line) => productLabel(line),
  },
  {
    key: "product",
    label: "Product",
    group: (line) => productLabel(line),
    subgroup: (line) => sectorLabel(line),
  },
  {
    key: "request",
    label: "Request ID",
    group: (line) => requestLabel(line),
    subgroup: (line) => productLabel(line),
  },
  {
    key: "priority",
    label: "Priority",
    group: (line) => line?.requestPriority || "normal",
    subgroup: (line) => productLabel(line),
  },
  {
    key: "sector",
    label: "Sector",
    group: (line) => sectorLabel(line),
    subgroup: (line) => productLabel(line),
  },
];

export const overviewAccents = {
  emerald: {
    ring: "ring-emerald-100 dark:ring-emerald-500/10",
    iconBg:
      "bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-emerald-500/30",
    chip: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
    bar: "from-emerald-400 to-emerald-600",
  },
  sky: {
    ring: "ring-sky-100 dark:ring-sky-500/10",
    iconBg:
      "bg-gradient-to-br from-sky-500 to-sky-600 text-white shadow-sky-500/30",
    chip: "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300",
    bar: "from-sky-400 to-sky-600",
  },
  violet: {
    ring: "ring-violet-100 dark:ring-violet-500/10",
    iconBg:
      "bg-gradient-to-br from-violet-500 to-violet-600 text-white shadow-violet-500/30",
    chip: "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300",
    bar: "from-violet-400 to-violet-600",
  },
  amber: {
    ring: "ring-amber-100 dark:ring-amber-500/10",
    iconBg:
      "bg-gradient-to-br from-amber-500 to-amber-600 text-white shadow-amber-500/30",
    chip: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
    bar: "from-amber-400 to-amber-600",
  },
};

export const menuPortal =
  typeof document !== "undefined" ? document.body : undefined;

export function today() {
  return todayDate();
}

export function shiftDateMonths(dateValue, monthDelta) {
  return addMonthsToDateOnly(dateValue, monthDelta);
}

export function getDefaultDateRange() {
  const endDate = today();
  return {
    startDate: shiftDateMonths(endDate, -1),
    endDate,
  };
}

export function toDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

export function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

export function bucketActionLabel(action) {
  const normalized = String(action || "purchase").toLowerCase();
  if (normalized === "transfer") return "Transfer";
  if (normalized === "partial_purchase") return "Partial purchase";
  if (normalized === "partial_transfer") return "Partial transfer";
  if (normalized === "decline") return "Decline";
  return "Purchase";
}

export function bucketActionBadgeClass(action) {
  const normalized = String(action || "purchase").toLowerCase();
  if (normalized === "transfer") {
    return "bg-sky-100 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300";
  }
  if (normalized === "partial_purchase") {
    return "bg-cyan-100 text-cyan-800 dark:bg-cyan-500/10 dark:text-cyan-300";
  }
  if (normalized === "partial_transfer") {
    return "bg-violet-100 text-violet-800 dark:bg-violet-500/10 dark:text-violet-300";
  }
  if (normalized === "decline") {
    return "bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300";
  }
  return "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300";
}

export function normalizePlannerError(message) {
  if (!message) return message;
  if (message.includes("requires a configured main inventory sector")) {
    return message.replace(
      /requires a configured main inventory sector for the company\.?$/,
      "needs a sector marked as main inventory and approved for the company. Reduce the purchase qty or set up a main inventory sector.",
    );
  }
  // "is not available for planning" messages already arrive from the API naming the
  // request, the product, and the offending status, with refresh guidance attached —
  // surface them as-is rather than rewriting.
  if (message.includes("is not available for planning")) {
    return message;
  }
  return message;
}

export function distributeQtyAcrossLines(group, newTotal, updatePlanFn) {
  const field = "purchaseQty";
  const lines = group.combinedLines || [];
  if (!lines.length) return;

  const safeNew = Math.max(0, toNumber(newTotal, 0));

  if (lines.length === 1) {
    updatePlanFn(lines[0].id, { [field]: String(safeNew) });
    return;
  }

  const outstandingByLine = lines.map((line) =>
    Math.max(0, toNumber(line.outstandingQty, 0)),
  );
  const totalOutstanding = outstandingByLine.reduce((sum, qty) => sum + qty, 0);

  if (totalOutstanding <= 0.0001) {
    updatePlanFn(lines[0].id, { [field]: String(safeNew) });
    return;
  }

  if (safeNew >= totalOutstanding - 0.0001) {
    const remainder = Math.max(
      0,
      Math.round((safeNew - totalOutstanding) * 10000) / 10000,
    );
    const depositIdx = outstandingByLine.findIndex((qty) => qty > 0.0001);

    lines.forEach((line, idx) => {
      const base = outstandingByLine[idx];
      const v =
        idx === depositIdx
          ? Math.round((base + remainder) * 10000) / 10000
          : base;
      updatePlanFn(line.id, { [field]: String(v) });
    });
    return;
  }

  let runningSum = 0;
  lines.forEach((line, idx) => {
    const isLast = idx === lines.length - 1;
    const weight = outstandingByLine[idx] / totalOutstanding;
    const raw = safeNew * weight;
    const v = isLast
      ? Math.max(0, Math.round((safeNew - runningSum) * 10000) / 10000)
      : Math.max(0, Math.round(raw * 10000) / 10000);
    runningSum += v;
    updatePlanFn(line.id, { [field]: String(v) });
  });
}

export function categoryLabel(line) {
  return line?.categoryName || "Uncategorized";
}

export function productLabel(line) {
  return line?.productName || "Unknown product";
}

export function requestLabel(line) {
  return line?.requestNo || "Unknown request";
}

export function isExpiredRequestLine(line) {
  const requiredDate = toDate(line?.requestRequiredDate);
  if (!requiredDate) return false;
  return requiredDate < today() || Boolean(line?.isExpired);
}

export function isCompletedPlannerLine(line) {
  // If this line is part of the draft PR we are currently editing, 
  // it should never be flagged as "completed" or hidden.
  if (line?.synthetic) return false; 

  if (line?.isCompleted) return true;

  const outstandingQty = toNumber(line?.outstandingQty, 0);
  if (outstandingQty <= 0) return true;

  const itemStatus = String(line?.status || line?.itemStatus || "").toLowerCase();
  if (["issued", "cancelled"].includes(itemStatus)) return true;

  const requestStatus = String(
    line?.requestStatus || "",
  ).toLowerCase();
  return ["fulfilled", "cancelled"].includes(requestStatus);
}

export function isInactivePlannerLine(line) {
  // Synthetically generated update lines should always be visible in the active pool
  if (line?.synthetic) return false;

  // Expired lines are still actionable, so only completed lines are inactive.
  return isCompletedPlannerLine(line);
}

// A line whose parent request already went through the transfer action
// (item/line status === 'transfer', request status === 'transfer', or
// the item was fulfilled from stock). These are typically also "completed"
// (outstandingQty <= 0), but should still surface in the planner grid —
// and display as Transfer, not a generic inactive/purchase row.
export function isTransferCompletedPlannerLine(line) {
  if (line?.synthetic) return false;

  const itemStatus = String(line?.status || line?.itemStatus || "").toLowerCase();
  const requestStatus = String(line?.requestStatus || "").toLowerCase();
  const fulfillmentSource = String(line?.fulfillmentSource || "").toLowerCase();

  return (
    itemStatus === "transfer" ||
    requestStatus === "transfer" ||
    fulfillmentSource === "stock"
  );
}

// export function isInactivePlannerLine(line) {
//   return isExpiredRequestLine(line) || isCompletedPlannerLine(line);
// }

export function sectorLabel(line) {
  return line?.sectorName || "Unknown sector";
}

export function buildPlannerTitleFromBucketLines(lines = []) {
  if (!lines.length) return "";

  const seen = new Set();
  const titles = [];

  for (const line of lines) {
    const cat = categoryLabel(line);
    const prNo = requestLabel(line);

    const key = `${line.categoryId ?? ""}:${cat}|${line.requestId ?? ""}:${prNo}`;
    if (seen.has(key)) continue;

    seen.add(key);
    titles.push(`${cat} — ${prNo}`);
  }

  return titles.join("\n");
}

export function getScopedIds(records = [], accessType) {
  return new Set(
    records
      .filter((record) => record?.accessType === accessType)
      .map((record) => Number(record?.accessId))
      .filter((value) => Number.isFinite(value)),
  );
}

export function filterLinesByScope(lines = [], scope) {
  return lines.filter((line) => {
    const companyAllowed =
      !scope.enforced ||
      !scope.companyIds?.size ||
      scope.companyIds.has(Number(line.companyId));

    // Stage A: null allowedIds = admin bypass; empty Set = no sectors.
    const sectorAllowed =
      scope.sectorIds == null ||
      (scope.sectorIds.size > 0 &&
        scope.sectorIds.has(Number(line.sectorId)));

    return companyAllowed && sectorAllowed;
  });
}

export function buildDefaultRequestPlans(lines = []) {
  return lines.reduce((plans, line) => {
    plans[line.id] = {
      selected: false,
      action: "purchase",
      purchaseQty: String(line.requestedQty ?? line.defaultPurchaseQty ?? 0),
      remainingHandling: "final",
    };
    return plans;
  }, {});
}

export const DIRECT_LINE_PREFIX = "direct-";

export function directProductKey(product = {}) {
  const id = product.id ?? product.productId;
  return id == null || id === "" ? "" : String(id);
}

export function directLineId(productId) {
  return `${DIRECT_LINE_PREFIX}${productId}`;
}

export function isDirectPlannerLine(line) {
  return Boolean(line?.isDirect) || String(line?.id || "").startsWith(DIRECT_LINE_PREFIX);
}

export function buildDirectPlannerLine(product = {}, sectorMeta = {}) {
  const productId = product.id ?? product.productId;
  const productCode = product.productCode || product.sku || "";
  const sectorId =
    product.sourceSectorId ??
    product.sectorId ??
    sectorMeta?.sectorId ??
    sectorMeta?.id ??
    null;
  const sectorName =
    product.sourceSectorName ||
    product.sectorName ||
    sectorMeta?.sectorName ||
    sectorMeta?.name ||
    "Unknown sector";

  return {
    id: directLineId(productId),
    isDirect: true,
    productId,
    productCode: productCode || (productId != null ? String(productId) : ""),
    productName: product.productName || product.name || "Unknown product",
    categoryId: product.categoryId,
    categoryName: product.category || product.categoryName || "Uncategorized",
    subCategoryName: product.subCategory || product.subCategoryName || "",
    unit: product.unit || "pcs",
    sectorId,
    sectorName,
    sectorStockQty: toNumber(
      product.sectorStockQty ?? product.availableQty,
      0,
    ),
    isLowStock: Boolean(product.isLowStock),
    isOutOfStock: Boolean(product.isOutOfStock),
    requestedQty: 0,
    outstandingQty: 0,
    defaultPurchaseQty: 1,
    estimatedUnitPrice: toNumber(product.estimatedUnitPrice, 0),
    requestNo: "Direct",
    requestId: null,
  };
}

export function getDirectBucketLines(
  directPlans = {},
  directProducts = [],
  sectorMeta = null,
) {
  const productsById = new Map(
    directProducts
      .map((product) => {
        const key = directProductKey(product);
        return key ? [key, product] : null;
      })
      .filter(Boolean),
  );

  return Object.entries(directPlans)
    .filter(([, plan]) => plan?.selected && plan?.action === "purchase")
    .map(([productId, plan]) => {
      const product = productsById.get(String(productId));
      if (!product) {
        return null;
      }
      const line = buildDirectPlannerLine(product, sectorMeta);
      return {
        ...line,
        plan: computeLinePlan(line, plan),
      };
    })
    .filter(Boolean)
    .sort(
      (left, right) =>
        (left.plan?.bucketOrder || 0) - (right.plan?.bucketOrder || 0),
    );
}

export function getMergedBucketLines(
  requestLines = [],
  requestPlans = {},
  directPlans = {},
  directProducts = [],
  sectorMeta = null,
) {
  return [
    ...getBucketLines(requestLines, requestPlans),
    ...getDirectBucketLines(directPlans, directProducts, sectorMeta),
  ].sort(
    (left, right) =>
      (left.plan?.bucketOrder || 0) - (right.plan?.bucketOrder || 0),
  );
}

export function productKeyOfLine(line) {
  return `${line.productId || line.productName}:${line.productName}`;
}

export function formatSectorStockCell(line, referenceSector) {
  const unit = line?.unit ? ` ${line.unit}` : "";
  const requestingRow = {
    label: line?.sectorName || "Requesting",
    text: `${line?.sectorName || "Requesting"}: ${formatQty(line?.requestingSectorStockQty ?? 0)}${unit}`,
  };

  if (!referenceSector) {
    return {
      rows: [requestingRow, { label: "—", text: "—" }],
    };
  }

  const refName = referenceSector.sectorName || "Reference";
  const refQty =
    line?.referenceMainSectorStockQty == null
      ? "—"
      : formatQty(line.referenceMainSectorStockQty);

  return {
    rows: [
      requestingRow,
      {
        label: refName,
        text: `${refName}: ${refQty}${unit}`,
        isReferenceMain: true,
      },
    ],
  };
}

// export function groupBucketByProduct(bucketLines, bucketDraft = {}) {
//   const productMap = new Map();

//   bucketLines.forEach((line) => {
//     const productKey = productKeyOfLine(line);
//     if (!productMap.has(productKey)) {
//       productMap.set(productKey, {
//         ...line,
//         combinedLines: [],
//         totalPurchaseQty: 0,
//         requests: new Set(),
//         sectors: new Set(),
//         lineNote: bucketDraft[productKey]?.lineNote || "",
//       });
//     }

//     const productGroup = productMap.get(productKey);
//     productGroup.combinedLines.push(line);
//     const lineQty = isDirectPlannerLine(line)
//       ? toNumber(line.plan?.purchaseQty, line.defaultPurchaseQty ?? 1)
//       : toNumber(line.requestedQty, 0);
//     productGroup.totalPurchaseQty += lineQty;
//     productGroup.requests.add(
//       isDirectPlannerLine(line) ? "Direct" : `${line.requestNo}`,
//     );
//     productGroup.sectors.add(`${line.sectorName}`);
//   });

//   return Array.from(productMap.values())
//     .map((group) => {
//       const key = productKeyOfLine(group);
//       const draftQty = bucketDraft[key]?.purchaseQty;
//       const totalQty =
//         draftQty != null && draftQty !== ""
//           ? toNumber(draftQty, 0)
//           : group.totalPurchaseQty;
//       const hasDirectLines = group.combinedLines.some(isDirectPlannerLine);
//       const isDirectOnly = group.combinedLines.every(isDirectPlannerLine);
//       const requestLabels = Array.from(group.requests).filter(
//         (label) => label !== "Direct",
//       );
//       let displayRequests = requestLabels.join(", ");
//       if (hasDirectLines) {
//         displayRequests = displayRequests
//           ? `${displayRequests}, Direct`
//           : "Direct";
//       }
//       const directLine = group.combinedLines.find(isDirectPlannerLine);

//       return {
//       ...group,
//       unit: group.combinedLines[0]?.unit || group.unit,
//       plan: {
//         ...group.plan,
//         purchaseQty: String(totalQty),
//       },
//       isDirectOnly,
//       hasDirectLines,
//       directSectorName: directLine?.sectorName || "",
//       displayRequests,
//       displaySectors:
//         Array.from(group.sectors).slice(0, 2).join(", ") +
//         (group.sectors.size > 2 ? "..." : ""),
//     };
//     })
//     .sort(
//       (a, b) =>
//         categoryLabel(a).localeCompare(categoryLabel(b)) ||
//         a.productName.localeCompare(b.productName),
//     );
// }

export function groupBucketByProduct(bucketLines, bucketDraft = {}) {
  const productMap = new Map();

  bucketLines.forEach((line) => {
    const productKey = productKeyOfLine(line);
    if (!productMap.has(productKey)) {
      productMap.set(productKey, {
        ...line,
        combinedLines: [],
        totalPurchaseQty: 0,
        requests: new Set(),
        sectors: new Set(),
        lineNote:
          bucketDraft[productKey]?.lineNote ||
          line.remarks ||
          "",
      });
    }

    const productGroup = productMap.get(productKey);
    productGroup.combinedLines.push(line);

    // FIX HERE: Instead of strictly reading line.requestedQty, fallback to the current plan's custom purchaseQty state
    const lineQty = toNumber(
      line.plan?.purchaseQty ?? line.requestedQty ?? line.defaultPurchaseQty ?? 0,
      0
    );
    
    productGroup.totalPurchaseQty += lineQty;
    productGroup.requests.add(
      isDirectPlannerLine(line) ? "Direct" : `${line.requestNo}`,
    );
    productGroup.sectors.add(`${line.sectorName}`);
  });

  return Array.from(productMap.values())
    .map((group) => {
      const key = productKeyOfLine(group);
      const draftQty = bucketDraft[key]?.purchaseQty;
      const totalQty =
        draftQty != null && draftQty !== ""
          ? toNumber(draftQty, 0)
          : group.totalPurchaseQty;
      const hasDirectLines = group.combinedLines.some(isDirectPlannerLine);
      const isDirectOnly = group.combinedLines.every(isDirectPlannerLine);
      const requestLabels = Array.from(group.requests).filter(
        (label) => label !== "Direct",
      );
      let displayRequests = requestLabels.join(", ");
      if (hasDirectLines) {
        displayRequests = displayRequests
          ? `${displayRequests}, Direct`
          : "Direct";
      }
      const directLine = group.combinedLines.find(isDirectPlannerLine);

      return {
        ...group,
        unit: group.combinedLines[0]?.unit || group.unit,
        lineNote:
          bucketDraft[key]?.lineNote ||
          group.combinedLines.find((line) => line.remarks)?.remarks ||
          group.lineNote ||
          "",
        plan: {
          ...group.plan,
          purchaseQty: String(totalQty),
        },
        isDirectOnly,
        hasDirectLines,
        directSectorName: directLine?.sectorName || "",
        displayRequests,
        displaySectors:
          Array.from(group.sectors).slice(0, 2).join(", ") +
          (group.sectors.size > 2 ? "..." : ""),
      };
    });
}

export function computeLinePlan(line, plan) {
  const requestedAction = String(plan?.action || "purchase").toLowerCase();
  const action = [
    "decline",
    "transfer",
    "partial_purchase",
    "partial_transfer",
  ].includes(requestedAction)
    ? requestedAction
    : "purchase";
  const selected = Boolean(plan?.selected);
  const bucketOrder = Number(plan?.bucketOrder) || 0;

  if (action === "decline") {
    return {
      selected,
      action,
      purchaseQty: 0,
      remainingQty: 0,
      remainingHandling: "final",
      bucketOrder,
    };
  }

  if (
    action === "transfer" ||
    action === "partial_purchase" ||
    action === "partial_transfer"
  ) {
    return {
      selected,
      action,
      purchaseQty: 0,
      remainingQty: 0,
      remainingHandling: "final",
      bucketOrder,
    };
  }

  const defaultQty = toNumber(
    plan?.purchaseQty,
    line.requestedQty ?? line.defaultPurchaseQty ?? 0,
  );
  const purchaseQty = Math.max(defaultQty, 0);

  return {
    selected,
    action,
    purchaseQty,
    remainingQty: 0,
    remainingHandling: "final",
    bucketOrder,
  };
}

export function groupByKey(lines, getKey, preserveOrder = false) {
  const groups = new Map();

  lines.forEach((line) => {
    const key = getKey(line) || "Other";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(line);
  });

  const entries = Array.from(groups.entries());

  if (preserveOrder) {
    return entries;
  }

  return entries.sort(([left], [right]) =>
    String(left).localeCompare(String(right)),
  );
}

export function buildTabbedGroups(lines, tabConfig, requestPlans) {
  return groupByKey(lines, tabConfig.group).map(([groupName, groupLines]) => ({
    groupName,
    lineCount: groupLines.length,
    subgroups: groupByKey(groupLines, tabConfig.subgroup).map(
      ([subgroupName, subgroupLines]) => ({
        subgroupName,
        lines: subgroupLines.map((line) => ({
          ...line,
          plan: computeLinePlan(line, requestPlans[line.id]),
        })),
      }),
    ),
  }));
}

export function summarizeOverview(lines = []) {
  const sectors = new Map();
  const categories = new Map();
  const products = new Map();
  const requests = new Map();

  lines.forEach((line) => {
    sectors.set(sectorLabel(line), (sectors.get(sectorLabel(line)) || 0) + 1);
    categories.set(
      categoryLabel(line),
      (categories.get(categoryLabel(line)) || 0) + 1,
    );
    products.set(
      productLabel(line),
      (products.get(productLabel(line)) || 0) + toNumber(line.requestedQty, 0),
    );

    if (!requests.has(requestLabel(line))) {
      requests.set(requestLabel(line), {
        requestNo: requestLabel(line),
        lineCount: 0,
      });
    }
    requests.get(requestLabel(line)).lineCount += 1;
  });

  const mapToList = (map) =>
    Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((left, right) =>
        String(left.name).localeCompare(String(right.name)),
      );

  return {
    sectors: mapToList(sectors),
    categories: mapToList(categories),
    products: mapToList(products),
    requests: Array.from(requests.values()).sort((left, right) =>
      String(left.requestNo).localeCompare(String(right.requestNo)),
    ),
  };
}

export function getSelectedPlannerLines(lines, requestPlans) {
  return lines
    .map((line) => ({
      ...line,
      plan: computeLinePlan(line, requestPlans[line.id]),
    }))
    .filter((line) => line.plan.selected)
    .sort(
      (left, right) =>
        (left.plan?.bucketOrder || 0) - (right.plan?.bucketOrder || 0),
    );
}

export function hasGridOnlyStatusPlans(lines, requestPlans) {
  return getSelectedPlannerLines(lines, requestPlans).some((line) =>
    isGridOnlyPlannerAction(line?.plan?.action),
  );
}

export function hasPurchaseCreatingBucketLines(
  lines,
  requestPlans,
  directPlans = {},
  directProducts = [],
  directSectorMeta = null,
  bucketDraft = {},
) {
  const bucketLines = getMergedBucketLines(
    lines,
    requestPlans,
    directPlans,
    directProducts,
    directSectorMeta,
  );
  const grouped = groupBucketByProduct(bucketLines, bucketDraft);

  return grouped.some((group) => {
    const action = String(group?.plan?.action || "purchase").toLowerCase();
    if (action === "decline") return false;
    const productKey = productKeyOfLine(group);
    const purchaseQty = toNumber(
      bucketDraft[productKey]?.purchaseQty ?? group.plan?.purchaseQty,
      0,
    );
    return purchaseQty > 0;
  });
}

export function isStatusOnlyPlannerSubmit(
  lines,
  requestPlans,
  directPlans = {},
  directProducts = [],
  directSectorMeta = null,
  bucketDraft = {},
) {
  if (!hasGridOnlyStatusPlans(lines, requestPlans)) return false;
  return !hasPurchaseCreatingBucketLines(
    lines,
    requestPlans,
    directPlans,
    directProducts,
    directSectorMeta,
    bucketDraft,
  );
}

export function getBucketLines(lines, requestPlans) {
  return getSelectedPlannerLines(lines, requestPlans).filter(
    (line) => !GRID_ONLY_ACTIONS.has(line.plan.action),
  );
}

export function prItemLineKey(item = {}) {
  if (item.requestItemId) {
    return String(item.requestItemId);
  }
  return `pr-item-${item.id}`;
}

export function buildSyntheticPlannerLine(prItem, record = {}) {
  const product = prItem.product || {};
  const lineId = prItemLineKey(prItem);
  const qty = toNumber(prItem.quantity ?? prItem.requestedQty, 0);
  const linkedRequest = (record.productRequests || []).find((entry) =>
    (entry.items || []).some(
      (row) => String(row.id) === String(prItem.requestItemId),
    ),
  );

  return {
    id: lineId,
    prItemId: prItem.id,
    requestId: linkedRequest?.id ?? null,
    requestNo: linkedRequest?.requestNo || record.prNo || "PR line",
    requestType: linkedRequest?.requestType || record.prType || "standard",
    requestStatus: linkedRequest?.status || record.status || "draft",
    requestPriority: linkedRequest?.priority || record.priority || "medium",
    requestRequiredDate:
      linkedRequest?.requiredDate || record.requiredDate || "",
    requestCreatedAt:
      linkedRequest?.createdAt ||
      linkedRequest?.created_at ||
      record.createdAt ||
      "",
    companyId: record.company?.id ?? record.companyId,
    companyName:
      record.company?.nameEn ||
      record.company?.name ||
      "Unknown Company",
    sectorId: record.sector?.id ?? record.sectorId,
    sectorName: record.sector?.name || "Unknown Sector",
    productId: prItem.productId,
    productCode: product.productId || product.sku || String(prItem.productId),
    productName:
      product.productName || product.name || String(prItem.productId),
    categoryId: product.categoryId,
    categoryName:
      product.category?.name ||
      (product.categoryId != null
        ? `Category #${product.categoryId}`
        : "Uncategorized"),
    unit: prItem.uom || product.unit?.name || product.unitName || "pcs",
    requestedQty: qty,
    approvedQty: qty,
    processedQty: 0,
    outstandingQty: qty,
    shortageQty: qty,
    defaultPurchaseQty: qty,
    estimatedUnitPrice: toNumber(
      prItem.estimatedPrice ?? prItem.estimatedUnitPrice,
      0,
    ),
    remarks: prItem.remarks || "",
    specifications: prItem.specifications || "",
    orderedQty: prItem.orderedQty,
    preferredVendorId: prItem.preferredVendorId,
    synthetic: true,
  };
}

export function mergeEditSnapshotLines(record, snapshotLines = []) {
  const merged = [...snapshotLines];
  const lineIds = new Set(merged.map((line) => String(line.id)));

  for (const item of record.items || []) {
    const key = prItemLineKey(item);
    if (lineIds.has(key)) continue;
    merged.push(buildSyntheticPlannerLine(item, record));
    lineIds.add(key);
  }

  return merged;
}

export function enrichLinesWithPrMetadata(record, lines = []) {
  const itemByLineId = new Map();
  for (const item of record.items || []) {
    itemByLineId.set(prItemLineKey(item), item);
  }

  return lines.map((line) => {
    const item = itemByLineId.get(String(line.id));
    if (!item) return line;
    return {
      ...line,
      prItemId: item.id,
      orderedQty: item.orderedQty,
      preferredVendorId: item.preferredVendorId,
    };
  });
}

export function buildEditRequestPlans(
  record,
  lines = [],
  { persistedPlans, persisted } = {},
) {
  const normalizeStatus = (value) => String(value || "").toLowerCase();
  const recordStatus = normalizeStatus(record?.status);
  const defaultAction = recordStatus === "transfer" ? "transfer" : "purchase";
  const resolveEditAction = (item, line) => {
    const itemStatus = normalizeStatus(item?.status);
    if (itemStatus === "transfer" || itemStatus === "partial_transfer") {
      return "transfer";
    }
    if (itemStatus === "purchase" || itemStatus === "partial_purchase") {
      return "purchase";
    }

    const lineStatus = normalizeStatus(line?.status || line?.itemStatus);
    if (lineStatus === "transfer" || lineStatus === "partial_transfer") {
      return "transfer";
    }
    if (lineStatus === "purchase" || lineStatus === "partial_purchase") {
      return "purchase";
    }

    return defaultAction;
  };

  const plans = buildInitialRequestPlans(lines, { persistedPlans, persisted });
  const itemByLineId = new Map();
  for (const item of record.items || []) {
    itemByLineId.set(prItemLineKey(item), item);
  }

  for (const line of lines) {
    const item = itemByLineId.get(String(line.id));
    if (!item) continue;
    const existingAction = String(plans[line.id]?.action || "").toLowerCase();
    if (GRID_ONLY_ACTIONS.has(existingAction)) continue;
    plans[line.id] = {
      selected: true,
      action: resolveEditAction(item, line),
      purchaseQty: String(item.quantity ?? item.requestedQty ?? 0),
      remainingHandling: "later",
    };
  }

  return plans;
}

export function buildRecordContext(record = {}) {
  const itemsMap = {};
  for (const item of record.items || []) {
    itemsMap[prItemLineKey(item)] = {
      prItemId: item.id,
      orderedQty: item.orderedQty ?? "0",
      preferredVendorId: item.preferredVendorId,
      uom: item.uom,
      estimatedPrice: item.estimatedPrice ?? item.estimatedUnitPrice,
      taxRate: item.taxRate,
      remarks: item.remarks,
      specifications: item.specifications,
    };
  }

  return {
    companyId: record.company?.id ?? record.companyId,
    sectorId: record.sector?.id ?? record.sectorId,
    departmentId: record.department?.id ?? record.departmentId,
    projectId: record.project?.id ?? record.projectId,
    title: record.title || "",
    itemsMap,
    canEdit: record.canEdit !== false,
    prNo: record.prNo || "",
  };
}

export function formDataFromRecord(record = {}) {
  return {
    prType: record.prType || "standard",
    priority: record.priority || "medium",
    prDate: record.prDate || today(),
    requiredDate: record.requiredDate || today(),
    validUntil: record.validUntil || "",
    justification: record.justification || "",
    note: record.note || "",
    termsConditions: record.termsConditions || "",
  };
}

export function buildBucketDraftFromRecord(record = {}) {
  const draft = {};

  for (const item of record.items || []) {
    const productName =
      item.product?.productName ||
      item.product?.name ||
      item.productName ||
      String(item.productId);
    const productKey = `${item.productId}:${productName}`;

    if (!draft[productKey]?.lineNote && item.remarks) {
      draft[productKey] = {
        ...(draft[productKey] || {}),
        lineNote: item.remarks,
      };
    }
  }

  return draft;
}

export function buildExistingItemsFromRecord(record = {}) {
  return (record.items || []).map((item) => ({
    productId: item.productId,
    quantity: toNumber(item.quantity, 0),
    requestItemId: item.requestItemId ?? null,
    orderedQty: item.orderedQty ?? "0",
    uom: item.uomName || item.uom || item.unit || null,
    estimatedPrice: item.estimatedPrice ?? item.estimatedUnitPrice ?? 0,
    taxRate: item.taxRate ?? 0,
    remarks: item.remarks ?? null,
    specifications: item.specifications ?? null,
    preferredVendorId: item.preferredVendorId ?? null,
  }));
}

export function hasPlannerFormDataChanges(current = {}, initial = {}) {
  return (
    current.justification !== initial.justification ||
    current.note !== initial.note ||
    current.termsConditions !== initial.termsConditions ||
    current.prType !== initial.prType ||
    current.priority !== initial.priority ||
    current.prDate !== initial.prDate ||
    current.requiredDate !== initial.requiredDate ||
    current.validUntil !== initial.validUntil
  );
}

export function computeEditDateRange(record = {}, defaultRange) {
  const candidates = [defaultRange.startDate, defaultRange.endDate];

  for (const req of record.productRequests || []) {
    if (req.requiredDate) candidates.push(toDate(req.requiredDate));
    const created = req.createdAt || req.created_at;
    if (created) candidates.push(toDate(created));
  }

  for (const line of record.items || []) {
    if (line.requiredDate) candidates.push(toDate(line.requiredDate));
  }

  const valid = candidates.filter(Boolean);
  if (!valid.length) return defaultRange;

  const startDate = valid.reduce(
    (min, date) => (!min || date < min ? date : min),
    defaultRange.startDate,
  );
  const endDate = valid.reduce(
    (max, date) => (!max || date > max ? date : max),
    defaultRange.endDate,
  );

  return { startDate, endDate };
}

export function buildUpdatePayloadFromPlanner({
  recordContext,
  bucketLines,
  bucketDraft = {},
  formData,
  referenceMainSectorId,
}) {
  const sectorId =
    toNumber(referenceMainSectorId, 0) || recordContext.sectorId || null;

  const resolvePurchaseQty = (line) => {
    const productKey = productKeyOfLine(line);
    const draftQty = bucketDraft[productKey]?.purchaseQty;
    if (draftQty != null && draftQty !== "") {
      return toNumber(draftQty, 0);
    }
    return toNumber(line?.plan?.purchaseQty, 0);
  };

  const items = bucketLines
    .filter((line) => {
      const action = String(line?.plan?.action || "").toLowerCase();
      const purchaseQty =
        action === "decline" ? 0 : resolvePurchaseQty(line);
      return action === "purchase" && purchaseQty > 0;
    })
    .map((line) => {
      const meta = recordContext.itemsMap[String(line.id)] || {};
      const productKey = productKeyOfLine(line);
      const draftNote = String(bucketDraft[productKey]?.lineNote ?? "").trim();
      const purchaseQty = resolvePurchaseQty(line);
      const requestItemId = String(line.id).startsWith("pr-item-")
        ? null
        : toNumber(line.id, null);

      return {
        id: meta.prItemId,
        productId: line.productId,
        quantity: purchaseQty,
        requestItemId,
        orderedQty: meta.orderedQty ?? "0",
        uom: line.unit || meta.uom,
        estimatedPrice: line.estimatedUnitPrice ?? meta.estimatedPrice,
        taxRate: meta.taxRate,
        remarks: draftNote || (line.remarks ?? meta.remarks),
        specifications: line.specifications ?? meta.specifications,
        preferredVendorId: line.preferredVendorId ?? meta.preferredVendorId,
      };
    });

  return {
    companyId: recordContext.companyId,
    sectorId,
    departmentId: recordContext.departmentId,
    projectId: recordContext.projectId,
    title: recordContext.title,
    ...formData,
    items,
  };
}

export function validateSelectedPlannerLines(
  lines,
  requestPlans,
  directPlans = {},
  directProducts = [],
  directSectorMeta = null,
) {
  const bucketLines = getMergedBucketLines(
    lines,
    requestPlans,
    directPlans,
    directProducts,
    directSectorMeta,
  );
  if (!bucketLines.length) {
    if (hasGridOnlyStatusPlans(lines, requestPlans)) {
      return "";
    }
    return "Select at least one request line or direct product to process.";
  }
  return validateBucketLines(bucketLines);
}

export function buildProcessPlanningPayload({
  formData,
  referenceMainSectorId,
  lines,
  requestPlans,
  bucketDraft = {},
  directPlans = {},
  directProducts = [],
  directSectorMeta = null,
}) {
  const selectedLines = getSelectedPlannerLines(lines, requestPlans);
  const mergedBucketLines = getMergedBucketLines(
    lines,
    requestPlans,
    directPlans,
    directProducts,
    directSectorMeta,
  );
  const groupedProducts = groupBucketByProduct(mergedBucketLines, bucketDraft);
  const requestPlansPayload = [];
  const directProductPlansPayload = [];

  for (const line of selectedLines) {
    const action = String(line?.plan?.action || "").toLowerCase();
    if (!GRID_ONLY_ACTIONS.has(action)) continue;

    requestPlansPayload.push({
      action,
      purchaseQty: 0,
      requestItemId: line.id,
      selected: true,
    });
  }

  for (const group of groupedProducts) {
    const action = String(group?.plan?.action || "purchase").toLowerCase();
    const productKey = productKeyOfLine(group);
    const draftNote = String(bucketDraft[productKey]?.lineNote ?? "").trim();
    const remarks = (
      draftNote ||
      String(group.lineNote ?? "").trim() ||
      String(group.combinedLines?.find((line) => line.remarks)?.remarks ?? "").trim()
    );
    const requestLines = group.combinedLines.filter(
      (line) => !isDirectPlannerLine(line),
    );
    const directLines = group.combinedLines.filter(isDirectPlannerLine);
    const requestItemIds = requestLines.map((line) => line.id);
    const draftQty = toNumber(bucketDraft[productKey]?.purchaseQty, null);
    const groupQty =
      draftQty != null && draftQty !== ""
        ? draftQty
        : toNumber(group.plan?.purchaseQty, 0);

    // A group can mix request-backed and direct lines for the same product. The two
    // are independent submissions on the server, so their quantities are split
    // instead of being folded into a single request plan. Any total typed into the
    // bucket is apportioned by each side's natural line quantity.
    const sumLineQty = (lines) =>
      lines.reduce((sum, line) => sum + toNumber(line?.plan?.purchaseQty, 0), 0);
    const requestNatural = sumLineQty(requestLines);
    const directNatural = sumLineQty(directLines);
    const naturalTotal = requestNatural + directNatural;
    const apportion = (natural) => {
      if (naturalTotal <= 0) return groupQty;
      if (draftQty == null || draftQty === "") return natural;
      return (groupQty * natural) / naturalTotal;
    };
    const requestQty = requestLines.length ? apportion(requestNatural) : 0;
    const directQty = directLines.length ? apportion(directNatural) : 0;

    if (action === "decline") {
      for (const line of requestLines) {
        requestPlansPayload.push({
          action: "decline",
          purchaseQty: 0,
          requestItemId: line.id,
          selected: true,
        });
      }
    } else if (requestLines.length && requestQty > 0) {
      requestPlansPayload.push({
        action: "purchase",
        purchaseQty: requestQty,
        requestItemId: requestItemIds[0],
        requestItemIds,
        groupPurchaseQty: requestQty,
        selected: true,
        ...(remarks ? { remarks } : {}),
      });
    }

    if (directLines.length && directQty > 0) {
      directProductPlansPayload.push({
        productId: group.productId,
        selected: true,
        action: "purchase",
        purchaseQty: directQty,
        groupPurchaseQty: directQty,
        sourceSectorId: toNumber(
          directLines[0]?.sectorId ?? directSectorMeta?.sectorId,
          null,
        ),
        ...(remarks ? { remarks } : {}),
      });
    }
  }

  return {
    ...formData,
    referenceMainSectorId: toNumber(referenceMainSectorId, 0) || null,
    requestPlans: requestPlansPayload,
    directProductPlans: directProductPlansPayload,
  };
}

export function buildGridOnlyProcessPlanningPayload({
  formData,
  referenceMainSectorId,
  lines,
  requestPlans,
}) {
  const full = buildProcessPlanningPayload({
    formData,
    referenceMainSectorId,
    lines,
    requestPlans,
    bucketDraft: {},
  });

  return {
    ...full,
    requestPlans: (full.requestPlans || []).filter((entry) =>
      GRID_ONLY_ACTIONS.has(String(entry.action || "").toLowerCase()),
    ),
  };
}

export function mergeSnapshotLinesPreservingPlans(prevSnapshot, nextSnapshot) {
  const nextLines = nextSnapshot?.lines || [];
  const prevById = new Map(
    (prevSnapshot?.lines || []).map((line) => [String(line.id), line]),
  );

  const mergedLines = nextLines.map((line) => {
    const prev = prevById.get(String(line.id));
    return prev ? { ...prev, ...line } : line;
  });

  return {
    ...prevSnapshot,
    ...nextSnapshot,
    lines: mergedLines,
  };
}

export function reconcileRequestPlans(prevPlans, lines = []) {
  const nextPlans = { ...prevPlans };
  const lineIds = new Set(lines.map((line) => String(line.id)));

  for (const line of lines) {
    if (!nextPlans[line.id]) {
      Object.assign(nextPlans, buildDefaultRequestPlans([line]));
    }
  }

  for (const id of Object.keys(nextPlans)) {
    if (!lineIds.has(String(id))) {
      delete nextPlans[id];
    }
  }

  return nextPlans;
}

export function applyStockFieldsToLines(lines = [], stockLines = []) {
  const stockById = new Map(
    stockLines.map((line) => [String(line.id), line]),
  );

  return lines.map((line) => {
    const fresh = stockById.get(String(line.id));
    if (!fresh) return line;
    return {
      ...line,
      requestingSectorStockQty: fresh.requestingSectorStockQty,
      referenceMainSectorStockQty: fresh.referenceMainSectorStockQty,
    };
  });
}

// export function validateBucketLines(bucketLines) {
//   for (const line of bucketLines) {
//     const action = String(line?.plan?.action || "").toLowerCase();
//     const rawPurchaseQty = toNumber(line?.plan?.purchaseQty, 0);
//     const purchaseQty = action === "decline" ? 0 : rawPurchaseQty;
//     const outstandingQty = toNumber(line.outstandingQty, 0);
//     const lineLabel = `${line?.requestNo || "Request"} • ${line?.productName || "Product"}`;

//     if (isExpiredRequestLine(line) && rawPurchaseQty > 0) {
//       return `Expired request lines cannot be processed: ${lineLabel}.`;
//     }

//     if (action === "decline") {
//       continue;
//     }

//     if (action === "purchase" && purchaseQty <= 0) {
//       return `Purchase quantity must be greater than 0 for ${lineLabel}.`;
//     }

//     if (action === "transfer" && purchaseQty <= 0) {
//       return `Transfer quantity must be greater than 0 for ${lineLabel}.`;
//     }

//   }

//   return "";
// }


export function validateBucketLines(bucketLines) {
  for (const line of bucketLines) {
    const action = String(line?.plan?.action || "").toLowerCase();
    const rawPurchaseQty = toNumber(line?.plan?.purchaseQty, 0);
    const purchaseQty = action === "decline" ? 0 : rawPurchaseQty;
    const outstandingQty = toNumber(line.outstandingQty, 0);
    const lineLabel = `${line?.requestNo || "Request"} • ${line?.productName || "Product"}`;

    // Expired request lines are allowed to be processed into requisitions.
    // ───────────────────────────────────────────────────────────────────

    if (action === "decline") {
      continue;
    }

    if (action === "purchase" && purchaseQty <= 0) {
      return `Purchase quantity must be greater than 0 for ${lineLabel}.`;
    }
  }

  return "";
}

export function validateEditBucketLines(bucketLines) {
  return validateBucketLines(bucketLines);
}

export function validateEditPlannerLines(lines, requestPlans) {
  const selectedLines = getSelectedPlannerLines(lines, requestPlans);
  if (!selectedLines.length) {
    return "Select at least one request line to process.";
  }

  const bucketLines = getBucketLines(lines, requestPlans);
  const bucketError = validateBucketLines(bucketLines);
  if (bucketError) return bucketError;

  return "";
}

/** Aliases used by PurchaseRequisitionPlanner.jsx */
export const buildFormDataFromRecord = formDataFromRecord;
export const widenDateRangeForRecord = computeEditDateRange;
export const validateBucketLinesForEdit = validateEditBucketLines;
export const isGridOnlyAction = isGridOnlyPlannerAction;
export const loadPersistedGridPlansFromSession = loadPersistedGridPlans;
export const savePersistedGridPlansToSession = savePersistedGridPlans;
export const clearPersistedGridPlansSession = clearPlannerDraftStorage;
export const clearAllPlannerDraftSessions = clearAllPlannerDraftKeys;

export function mergeSnapshotLinesForEdit(snapshotLines = [], record = {}) {
  return enrichLinesWithPrMetadata(
    record,
    mergeEditSnapshotLines(record, snapshotLines),
  );
}