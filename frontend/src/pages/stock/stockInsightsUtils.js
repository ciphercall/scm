/**
 * Shared constants, palettes and formatters for the Stock Insights page.
 * The colour palette mirrors the other SCM dashboards (see
 * src/pages/procurement-dashboard/constants.js) so product colours stay
 * consistent with the rest of the product.
 */

export const C = {
  skyBlue: { s: "#2563EB", f: "rgba(37,99,235,0.13)" },
  emerald: { s: "#059669", f: "rgba(5,150,105,0.13)" },
  amber: { s: "#D97706", f: "rgba(217,119,6,0.13)" },
  rose: { s: "#E11D48", f: "rgba(225,29,72,0.13)" },
  violet: { s: "#7C3AED", f: "rgba(124,58,237,0.13)" },
  teal: { s: "#0D9488", f: "rgba(13,148,136,0.13)" },
  orange: { s: "#EA580C", f: "rgba(234,88,12,0.13)" },
  fuchsia: { s: "#A21CAF", f: "rgba(162,28,175,0.13)" },
  slate: { s: "#475569", f: "rgba(71,85,105,0.13)" },
  indigo: { s: "#4338CA", f: "rgba(67,56,202,0.13)" },
  lime: { s: "#4D7C0F", f: "rgba(77,124,15,0.13)" },
  pink: { s: "#BE185D", f: "rgba(190,24,93,0.13)" },
  cyan: { s: "#0E7490", f: "rgba(14,116,144,0.13)" },
  yellow: { s: "#A16207", f: "rgba(161,98,7,0.13)" },
};

export const PROD_COLOR_KEYS = [
  "skyBlue",
  "emerald",
  "amber",
  "rose",
  "violet",
  "teal",
  "orange",
  "fuchsia",
  "slate",
  "indigo",
  "lime",
  "pink",
  "cyan",
  "yellow",
];

/** Distinguishable colours for the first N traced products. */
export const PRODUCT_COLORS = PROD_COLOR_KEYS.slice(0, 8).map((key) => C[key].s);

/** Colour used when a product is not part of the highlighted set. */
export const OTHER_PRODUCT_COLOR = "#94a3b8";

export const MAX_TRACE_PRODUCTS = 8;

export function productColor(index) {
  if (!Number.isFinite(index) || index < 0) {
    return OTHER_PRODUCT_COLOR;
  }

  return PRODUCT_COLORS[index % PRODUCT_COLORS.length];
}

function buildColorLookup(products = [], pickedIds = []) {
  const lookup = new Map();

  if (Array.isArray(pickedIds) && pickedIds.length > 0) {
    pickedIds.slice(0, MAX_TRACE_PRODUCTS).forEach((id, index) => {
      lookup.set(Number(id), productColor(index));
    });

    return lookup;
  }

  (Array.isArray(products) ? products : []).slice(0, MAX_TRACE_PRODUCTS).forEach((product, index) => {
    lookup.set(Number(product?.id), productColor(index));
  });

  return lookup;
}

/**
 * Builds the productId -> colour map. Explicit picks win; otherwise the first
 * MAX_TRACE_PRODUCTS products of the payload (already ordered by volume) get
 * palette colours and everything else stays grey.
 */
export function buildProductColorMap(products = [], pickedIds = []) {
  const lookup = buildColorLookup(products, pickedIds);

  return {
    lookup,
    colorFor: (productId) => lookup.get(Number(productId)) || OTHER_PRODUCT_COLOR,
  };
}

// ------------------------------------------------------------------
// Filter vocabularies
// ------------------------------------------------------------------

export const STOCK_CONDITION_OPTIONS = [
  { value: "", label: "All conditions" },
  { value: "good", label: "Good" },
  { value: "used", label: "Used" },
];

export const MOVEMENT_GROUPS = [
  {
    key: "receiving",
    label: "Receiving & QC",
    types: ["receive", "grn_adjust_in", "qc_failed_in", "vendor_return_replacement_in", "opening"],
  },
  {
    key: "transfers",
    label: "Transfers",
    types: ["transfer_in", "transfer_out", "transfer_return_in"],
  },
  {
    key: "issues",
    label: "Issues & Custody",
    types: ["issue", "issue_used_in", "issue_reversal_in", "issue_reversal_out", "custody_in", "custody_out"],
  },
  {
    key: "quarantine",
    label: "Quarantine & Repair",
    types: ["quarantine_in", "quarantine_out", "recheck_in", "recheck_out"],
  },
  {
    key: "returns",
    label: "Returns",
    types: ["return_in", "return_out", "return_out_reversal"],
  },
  {
    key: "production",
    label: "Production & WIP",
    types: ["production_in", "production_out"],
  },
  {
    key: "wastage",
    label: "Wastage & Disposal",
    types: ["wastage", "wastage_reversal", "disposal"],
  },
  {
    key: "adjustments",
    label: "Adjustments",
    types: ["adjustment_in", "adjustment_out"],
  },
];

export const MOVEMENT_GROUP_OPTIONS = MOVEMENT_GROUPS.map((group) => ({
  value: group.key,
  label: group.label,
}));

/**
 * All Stock board columns: live holding pools first, then the open-document
 * flow states, then the windowed disposition quantities, closed by the total.
 */
export const ALL_STOCK_COLUMNS = [
  { key: "good", label: "Good", group: "holding" },
  { key: "used", label: "Used", group: "holding" },
  { key: "inCustody", label: "In Custody", group: "holding" },
  { key: "quarantine", label: "Quarantine", group: "holding" },
  { key: "repair", label: "Repair", group: "holding" },
  { key: "warranty", label: "Warranty", group: "holding" },
  { key: "qcFailed", label: "QC Failed", group: "holding" },
  { key: "wip", label: "WIP", group: "holding" },
  { key: "inTransit", label: "In Transit", group: "flow" },
  { key: "returnOpen", label: "Return", group: "flow" },
  { key: "wastage", label: "Wastage", group: "period" },
  { key: "disposed", label: "Disposed", group: "period" },
  { key: "scrapSold", label: "Scrap Sold", group: "period" },
  { key: "total", label: "Total", group: "total" },
];

/** Icons for the dynamic per-category tabs (keys match MOVEMENT_GROUPS). */
export const CATEGORY_TAB_ICONS = {
  receiving: "heroicons:inbox-arrow-down",
  transfers: "heroicons:arrows-right-left",
  issues: "heroicons:paper-airplane",
  quarantine: "heroicons:beaker",
  returns: "heroicons:arrow-uturn-left",
  production: "heroicons:cog-6-tooth",
  wastage: "heroicons:trash",
  adjustments: "heroicons:adjustments-horizontal",
};

export function expandMovementGroups(groupKeys = []) {
  const selected = new Set(Array.isArray(groupKeys) ? groupKeys : []);
  const types = [];

  MOVEMENT_GROUPS.forEach((group) => {
    if (!selected.has(group.key)) {
      return;
    }

    group.types.forEach((type) => {
      if (!types.includes(type)) {
        types.push(type);
      }
    });
  });

  return types;
}

export const POOL_META = {
  available: { label: "Available", icon: "heroicons:cube", color: C.skyBlue.s },
  in_custody: { label: "In Custody", icon: "heroicons:user-circle", color: C.violet.s },
  quarantine: { label: "Quarantine (Recheck)", icon: "heroicons:beaker", color: C.amber.s },
  in_repair: { label: "In Repair", icon: "heroicons:wrench-screwdriver", color: C.orange.s },
  warranty_hold: { label: "Warranty Hold", icon: "heroicons:shield-check", color: C.teal.s },
  qc_failed: { label: "QC Failed", icon: "heroicons:exclamation-triangle", color: C.rose.s },
  wip: { label: "Work In Progress", icon: "heroicons:cog-6-tooth", color: C.indigo.s },
};

export const CONDITION_META = {
  good: {
    label: "Good",
    className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  },
  used: {
    label: "Used",
    className: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
  },
};

export const NODE_TYPE_META = {
  sector: { icon: "heroicons-outline:office-building", color: C.skyBlue.s },
  vendor: { icon: "heroicons:truck", color: C.amber.s },
  quarantine: { icon: "heroicons:beaker", color: C.amber.s },
  qc_failed: { icon: "heroicons:exclamation-triangle", color: C.rose.s },
  wastage: { icon: "heroicons:trash", color: C.slate.s },
  disposal: { icon: "heroicons:archive-box", color: C.slate.s },
  adjustment: { icon: "heroicons:adjustments-horizontal", color: C.cyan.s },
  production: { icon: "heroicons:cog-6-tooth", color: C.indigo.s },
  wip: { icon: "heroicons:wrench", color: C.indigo.s },
  repair: { icon: "heroicons:wrench-screwdriver", color: C.orange.s },
  opening: { icon: "heroicons:arrow-up-tray", color: C.lime.s },
  issued: { icon: "heroicons:paper-airplane", color: C.pink.s },
  department: { icon: "heroicons:building-office-2", color: C.violet.s },
  project: { icon: "heroicons:clipboard-document-list", color: C.teal.s },
  vehicle: { icon: "heroicons:truck", color: C.orange.s },
  employee: { icon: "heroicons:user", color: C.violet.s },
  flock: { icon: "heroicons:fire", color: C.orange.s },
  other: { icon: "heroicons:question-mark-circle", color: C.slate.s },
};

export function nodeTypeMeta(type) {
  return NODE_TYPE_META[type] || NODE_TYPE_META.other;
}

const DEFAULT_TYPE_TONE = "bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200";

export const TRANSACTION_TYPE_TONES = {
  receive: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  grn_adjust_in: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  grn_adjust_out: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  vendor_return_replacement_in: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  opening: "bg-lime-100 text-lime-700 dark:bg-lime-900/30 dark:text-lime-300",
  qc_failed_in: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  qc_failed_out: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  transfer_in: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
  transfer_out: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
  transfer_return_in: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
  issue: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  issue_used_in: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  issue_reversal_in: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  issue_reversal_out: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  custody_in: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
  custody_out: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
  quarantine_in: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/30 dark:text-fuchsia-300",
  quarantine_out: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/30 dark:text-fuchsia-300",
  recheck_in: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/30 dark:text-fuchsia-300",
  recheck_out: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/30 dark:text-fuchsia-300",
  return_in: "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300",
  return_out: "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300",
  return_out_reversal: "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300",
  production_in: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300",
  production_out: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300",
  wastage: "bg-slate-200 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200",
  wastage_reversal: "bg-slate-200 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200",
  disposal: "bg-slate-200 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200",
  adjustment_in: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300",
  adjustment_out: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300",
};

export function transactionTone(type) {
  return TRANSACTION_TYPE_TONES[type] || DEFAULT_TYPE_TONE;
}

export const TYPE_LABELS = (() => {
  const labels = {};

  MOVEMENT_GROUPS.forEach((group) => {
    group.types.forEach((type) => {
      labels[type] = type
        .split("_")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
    });
  });

  return labels;
})();

export function typeLabel(type) {
  return TYPE_LABELS[type] || String(type || "").replace(/_/g, " ");
}

// ------------------------------------------------------------------
// Formatters
// ------------------------------------------------------------------

export function fmtNumber(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "—";
  }

  return number.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function fmtCompact(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "—";
  }

  const abs = Math.abs(number);
  if (abs >= 1e9) return `${(number / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${(number / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(number / 1e3).toFixed(1)}K`;

  return number.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

/**
 * Header cards for the trace print: one per metric of every selected movement
 * category, mirroring the dynamic tab cards. Capped so the PDF header stays
 * readable.
 */
export function buildCategorySummaryCards(categories = []) {
  const list = Array.isArray(categories) ? categories : [];
  const cards = [];
  const multi = list.length > 1;

  list.forEach((category) => {
    (Array.isArray(category?.metrics) ? category.metrics : []).forEach((metric) => {
      const qty = Number(metric?.qty) || 0;
      const parts = [fmtCompact(qty)];

      if (metric?.count !== null && metric?.count !== undefined) {
        parts.push(`${fmtNumber(metric.count)} mv`);
      }

      cards.push({
        label: multi ? `${category?.label || ""} · ${metric?.label || ""}` : metric?.label || "",
        value: parts.join(" · "),
      });
    });
  });

  const maxPrintCards = 12;

  if (cards.length > maxPrintCards) {
    return [
      ...cards.slice(0, maxPrintCards - 1),
      { label: `+${cards.length - (maxPrintCards - 1)} more metrics`, value: "—" },
    ];
  }

  return cards;
}

export function fmtCurrency(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "—";
  }

  return `৳${fmtCompact(number)}`;
}

export function fmtDate(value) {
  if (!value) {
    return "—";
  }

  return String(value).slice(0, 10);
}

export function shortDate(value) {
  return String(value || "").slice(5, 10);
}

// ------------------------------------------------------------------
// Flow map layout: circular node ordering with minimal chord crossings
// ------------------------------------------------------------------

const CROSSING_SAMPLE_EDGES = 60;
const CROSSING_OPT_PASSES = 3;

const MAX_FLOW_NODES = 200;

function buildFlowAdjacency(nodes, links) {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const keyIndex = new Map();
  safeNodes.forEach((node, index) => keyIndex.set(node.key, index));

  // Cap node count to avoid unbounded N×N matrix allocation
  // ("Invalid array length" / huge memory) on large datasets.
  const count = Math.min(safeNodes.length, MAX_FLOW_NODES);
  if (count <= 0) {
    return { keyIndex, count: 0, weight: [], traffic: [] };
  }

  const weight = Array.from({ length: count }, () => new Float64Array(count));
  const traffic = new Float64Array(count);

  (Array.isArray(links) ? links : []).forEach((link) => {
    const from = keyIndex.get(link?.from);
    const to = keyIndex.get(link?.to);
    const qty = Number(link?.qty) || 0;

    if (from === undefined || to === undefined || from === to) {
      return;
    }

    if (from >= count || to >= count) {
      return;
    }

    weight[from][to] += qty;
    weight[to][from] += qty;
    traffic[from] += qty;
    traffic[to] += qty;
  });

  return { keyIndex, count, weight, traffic };
}

function collectCrossingEdges(nodes, links, maxEdges) {
  const { count, weight } = buildFlowAdjacency(nodes, links);

  const edges = [];
  for (let i = 0; i < count; i += 1) {
    for (let j = i + 1; j < count; j += 1) {
      if (weight[i][j] > 0) {
        edges.push([i, j, weight[i][j]]);
      }
    }
  }

  edges.sort((left, right) => right[2] - left[2]);

  return (Number.isFinite(maxEdges) ? edges.slice(0, maxEdges) : edges).map(([from, to]) => [from, to]);
}

/**
 * Chords (a1,b1) and (a2,b2) on a circle cross when exactly one endpoint of
 * the second chord falls inside the arc spanned by the first chord.
 */
function countCrossingsForPositions(positions, edges) {
  let crossings = 0;

  for (let i = 0; i < edges.length; i += 1) {
    const [a1, b1] = edges[i];
    const lo = Math.min(positions[a1], positions[b1]);
    const hi = Math.max(positions[a1], positions[b1]);

    for (let j = i + 1; j < edges.length; j += 1) {
      const [a2, b2] = edges[j];

      if (a2 === a1 || a2 === b1 || b2 === a1 || b2 === b1) {
        continue;
      }

      const insideA = positions[a2] > lo && positions[a2] < hi;
      const insideB = positions[b2] > lo && positions[b2] < hi;

      if (insideA !== insideB) {
        crossings += 1;
      }
    }
  }

  return crossings;
}

/**
 * Ordered node keys for the circular flow map.
 *
 * 1. Greedy heavy-edge chain: start at the busiest location and keep walking
 *    to the heaviest still-unplaced neighbour, so connected clusters sit next
 *    to each other around the circle.
 * 2. Bounded 2-opt refinement: swap node pairs while the (sampled, heaviest)
 *    chord crossings keep dropping.
 */
export function orderNodesForFlow(nodes, links) {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const keys = safeNodes.map((node) => node.key);

  // Guard: skip the heavy O(n^2) layout for very large node sets to avoid
  // unbounded array allocation ("Invalid array length").
  if (safeNodes.length > MAX_FLOW_NODES || safeNodes.length <= 2) {
    return keys;
  }

  const { count, weight, traffic } = buildFlowAdjacency(safeNodes, links);

  const placed = new Array(count).fill(false);
  const order = [];

  while (order.length < count) {
    let current = -1;
    for (let i = 0; i < count; i += 1) {
      if (!placed[i] && (current === -1 || traffic[i] > traffic[current])) {
        current = i;
      }
    }

    if (current === -1) {
      break;
    }

    placed[current] = true;
    order.push(current);

    let next = -1;
    do {
      next = -1;
      for (let j = 0; j < count; j += 1) {
        if (placed[j] || weight[current][j] <= 0) {
          continue;
        }
        if (next === -1 || weight[current][j] > weight[current][next]) {
          next = j;
        }
      }

      if (next !== -1) {
        placed[next] = true;
        order.push(next);
        current = next;
      }
    } while (next !== -1);
  }

  const edges = collectCrossingEdges(safeNodes, links, CROSSING_SAMPLE_EDGES);

  if (edges.length > 1) {
    const positions = new Array(count);
    order.forEach((nodeIndex, position) => {
      positions[nodeIndex] = position;
    });

    let best = countCrossingsForPositions(positions, edges);

    for (let pass = 0; pass < CROSSING_OPT_PASSES && best > 0; pass += 1) {
      let improved = false;

      for (let i = 0; i < count; i += 1) {
        for (let j = i + 1; j < count; j += 1) {
          const nodeA = order[i];
          const nodeB = order[j];
          const positionA = positions[nodeA];
          const positionB = positions[nodeB];

          positions[nodeA] = positionB;
          positions[nodeB] = positionA;

          const candidate = countCrossingsForPositions(positions, edges);

          if (candidate < best) {
            best = candidate;
            order[i] = nodeB;
            order[j] = nodeA;
            improved = true;
          } else {
            positions[nodeA] = positionA;
            positions[nodeB] = positionB;
          }
        }
      }

      if (!improved) {
        break;
      }
    }
  }

  return order.map((nodeIndex) => keys[nodeIndex]);
}

/**
 * Crossing count for a given node order — used to sanity-check the layout
 * heuristic (also handy in tests/scripts).
 */
export function countFlowCrossings(nodes, links, orderedKeys, options = {}) {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const maxEdges = Number.isFinite(options.maxEdges) ? options.maxEdges : Infinity;
  const edges = collectCrossingEdges(safeNodes, links, maxEdges);

  const keyIndex = new Map(safeNodes.map((node, index) => [node.key, index]));
  const positions = new Array(safeNodes.length);

  (Array.isArray(orderedKeys) ? orderedKeys : []).forEach((key, position) => {
    const index = keyIndex.get(key);
    if (index !== undefined) {
      positions[index] = position;
    }
  });

  return countCrossingsForPositions(positions, edges);
}
