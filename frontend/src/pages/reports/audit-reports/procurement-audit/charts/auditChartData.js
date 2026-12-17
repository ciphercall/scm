// Pure data builders for the Procurement Audit charts / flows.
// No React and no Recharts in here: everything is derived client-side from the
// SAME rows the report table loaded, so the table, charts and flows always agree.

export const CHART_COLORS = [
  "#14b8a6", "#6366f1", "#f59e0b", "#ef4444", "#0ea5e9",
  "#84cc16", "#a855f7", "#f97316", "#64748b", "#ec4899",
];
const SEVERITY_COLORS = { high: "#ef4444", medium: "#f59e0b", low: "#0ea5e9" };
const TRACE_TABS = ["trace", "price", "cycle_time"];

export const supportsStageFlow = (tab) => TRACE_TABS.includes(tab) || tab === "requests";

// ---- helpers ---------------------------------------------------------------
const num = (v) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const has = (v) => v !== null && v !== undefined && v !== "";
const round = (v, d = 2) => {
  const f = 10 ** d;
  return Math.round(num(v) * f) / f;
};
const parts = (v) =>
  has(v)
    ? String(v).split(",").map((s) => s.trim()).filter(Boolean)
    : [];
const monthOf = (d) => (has(d) ? String(d).slice(0, 7) : "No date");
export const fmt0 = (v) => num(v).toLocaleString(undefined, { maximumFractionDigits: 0 });
const sum = (rows, key) => rows.reduce((a, r) => a + num(r?.[key]), 0);
const count = (rows, fn) => rows.reduce((a, r) => a + (fn(r) ? 1 : 0), 0);
const distinct = (rows, key) => new Set(rows.map((r) => r?.[key]).filter(has)).size;
const addTo = (map, key, value) => map.set(key, (map.get(key) || 0) + value);

const toList = (map, { limit = 0, sort = "desc" } = {}) => {
  const list = [...map].map(([name, value]) => ({ name, value: round(value) }));
  if (sort === "desc") list.sort((a, b) => b.value - a.value);
  if (sort === "key") list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return limit ? list.slice(0, limit) : list;
};

const avgOf = (rows, key) => {
  const vals = rows.map((r) => r?.[key]).filter(has).map(Number).filter(Number.isFinite);
  return vals.length ? round(vals.reduce((a, b) => a + b, 0) / vals.length, 1) : 0;
};

// ---- stage funnel (PR item level) -------------------------------------------
const STAGES = [
  { name: "PR items", test: () => true, amountKey: "prAmount" },
  { name: "Linked to request", test: (r) => num(r.requestItemCount) > 0, optional: true },
  { name: "RFQ raised", test: (r) => num(r.rfqCount) > 0, optional: true },
  { name: "Quotation received", test: (r) => num(r.quotationCount) > 0 },
  { name: "PO placed", test: (r) => num(r.poCount) > 0, amountKey: "poAmount" },
  { name: "Goods received (GRN)", test: (r) => num(r.grnCount) > 0, amountKey: "grnAmount" },
  { name: "QC inspected", test: (r) => num(r.qcCount) > 0 },
];

// Request fulfilment: two routes (stock transfer / purchase) out of one request.
const REQUEST_STAGES = [
  { name: "Request items", test: () => true, amountKey: "requestEstAmount" },
  { name: "Approved", test: (r) => has(r.requestApprovedAt) },
  { name: "Stock transfer raised", test: (r) => num(r.activeTransferCount) > 0, optional: true, amountKey: "transferValue" },
  { name: "Transfer received", test: (r) => num(r.transferReceivedQty) > 0, optional: true },
  { name: "Sent to purchase (PR)", test: (r) => num(r.prItemCount) > 0, optional: true },
  { name: "PO placed", test: (r) => num(r.poCount) > 0, optional: true, amountKey: "poAmount" },
  { name: "GRN received", test: (r) => num(r.grnReceivedQty) > 0, optional: true, amountKey: "grnAmount" },
  { name: "Not fulfilled", test: (r) => r.fulfilmentRoute === "Not Fulfilled", tone: "bad" },
];

export function buildStageFlow(rows, tab = "trace") {
  const total = rows.length || 1;
  const defs = tab === "requests" ? REQUEST_STAGES : STAGES;
  return defs.map((s) => {
    const matched = rows.filter(s.test);
    return {
      name: s.name,
      tone: s.tone || null,
      optional: Boolean(s.optional),
      count: matched.length,
      pctOfTotal: round((matched.length / total) * 100, 1),
      amount: s.amountKey ? sum(matched, s.amountKey) : null,
    };
  });
}

export function buildStuckItems(rows, tab = "trace") {
  if (tab === "requests") {
    return [
      { label: "Not fulfilled", value: count(rows, (r) => r.fulfilmentRoute === "Not Fulfilled") },
      { label: "Partly covered (gap remains)", value: count(rows, (r) => num(r.coveredQty) > 0 && num(r.gapQty) > 0) },
      { label: "Transfer in transit", value: count(rows, (r) => num(r.transferInTransitQty) > 0) },
      { label: "Sent to purchase, no PO yet", value: count(rows, (r) => num(r.prItemCount) > 0 && num(r.poCount) === 0) },
      { label: "PO placed, no GRN", value: count(rows, (r) => num(r.poCount) > 0 && num(r.grnReceivedQty) === 0) },
    ];
  }
  return [
    { label: "No PO placed yet", value: count(rows, (r) => num(r.poCount) === 0) },
    { label: "PO placed, no GRN", value: count(rows, (r) => num(r.poCount) > 0 && num(r.grnCount) === 0) },
    { label: "Received, no QC record", value: count(rows, (r) => num(r.grnCount) > 0 && num(r.qcCount) === 0) },
    { label: "Received, QC still pending", value: count(rows, (r) => num(r.grnPendingQcQty) > 0 || num(r.qcPendingQty) > 0) },
  ];
}

// ---- KPI cards ---------------------------------------------------------------
export function buildKpis(tab, rows) {
  if (tab === "requests") {
    return [
      { label: "Request items", value: fmt0(rows.length) },
      { label: "Requests", value: fmt0(distinct(rows, "requestId")) },
      { label: "Via stock transfer", value: fmt0(count(rows, (r) => num(r.activeTransferCount) > 0)) },
      { label: "Via purchase", value: fmt0(count(rows, (r) => num(r.prItemCount) > 0)) },
      { label: "Direct issue", value: fmt0(count(rows, (r) => r.fulfilmentRoute === "Direct Issue")) },
      { label: "Not fulfilled", value: fmt0(count(rows, (r) => r.fulfilmentRoute === "Not Fulfilled")), tone: "bad" },
      { label: "Avg days to receipt", value: String(avgOf(rows, "daysRequestToReceipt")) },
    ];
  }
  if (tab === "receiving_qc") {
    return [
      { label: "GRN lines", value: fmt0(rows.length) },
      { label: "GRNs", value: fmt0(distinct(rows, "grnId")) },
      { label: "GRN amount", value: fmt0(sum(rows, "totalAmount")) },
      { label: "Failed value", value: fmt0(sum(rows, "failedValue")), tone: "bad" },
      { label: "Lines pending QC", value: fmt0(count(rows, (r) => num(r.pendingQcQty) > 0 || num(r.qcPendingQty) > 0)), tone: "warn" },
      { label: "Lines with unaccounted qty", value: fmt0(count(rows, (r) => num(r.unaccountedQty) !== 0)), tone: "warn" },
    ];
  }
  if (tab === "exceptions") {
    return [
      { label: "Exceptions", value: fmt0(rows.length) },
      { label: "High", value: fmt0(count(rows, (r) => r.severity === "high")), tone: "bad" },
      { label: "Medium", value: fmt0(count(rows, (r) => r.severity === "medium")), tone: "warn" },
      { label: "Low", value: fmt0(count(rows, (r) => r.severity === "low")) },
      { label: "Requisitions affected", value: fmt0(distinct(rows, "prId")) },
    ];
  }
  const base = [
    { label: "PR items", value: fmt0(rows.length) },
    { label: "Requisitions", value: fmt0(distinct(rows, "prId")) },
    { label: "PO amount", value: fmt0(sum(rows, "poAmount")) },
    { label: "GRN amount", value: fmt0(sum(rows, "grnAmount")) },
    { label: "Not ordered", value: fmt0(count(rows, (r) => num(r.poCount) === 0)), tone: "warn" },
    { label: "Ordered, not received", value: fmt0(count(rows, (r) => num(r.poCount) > 0 && num(r.grnCount) === 0)), tone: "warn" },
  ];
  if (tab === "cycle_time") {
    base.push({ label: "Avg PR to GRN (days)", value: String(avgOf(rows, "daysPrToFirstGrn")) });
  }
  return base;
}

// ---- charts ------------------------------------------------------------------
function poGrnByMonth(rows) {
  const m = new Map();
  rows.forEach((r) => {
    const k = monthOf(r.prDate);
    const cur = m.get(k) || { name: k, poAmount: 0, grnAmount: 0 };
    cur.poAmount += num(r.poAmount);
    cur.grnAmount += num(r.grnAmount);
    m.set(k, cur);
  });
  return [...m.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((d) => ({ ...d, poAmount: round(d.poAmount), grnAmount: round(d.grnAmount) }));
}

function topVendors(rows) {
  const m = new Map();
  rows.forEach((r) => {
    const vendors = parts(r.poVendors);
    vendors.forEach((v) => addTo(m, v, num(r.poAmount) / vendors.length));
  });
  return toList(m, { limit: 10 });
}

function quotesPerItem(rows) {
  const ordered = rows.filter((r) => num(r.poCount) > 0);
  const buckets = new Map([["0 quotes", 0], ["1 quote", 0], ["2 quotes", 0], ["3+ quotes", 0]]);
  ordered.forEach((r) => {
    const q = num(r.quotationCount);
    addTo(buckets, q === 0 ? "0 quotes" : q === 1 ? "1 quote" : q === 2 ? "2 quotes" : "3+ quotes", 1);
  });
  return toList(buckets, { sort: "none" });
}

function priceOverruns(rows) {
  return rows
    .filter((r) => has(r.poAvgPrice) && num(r.prEstPrice) > 0 && num(r.poQty) > 0)
    .map((r) => ({
      name: `${r.productName || "Item"} (${r.prNo})`,
      value: round((num(r.poAvgPrice) - num(r.prEstPrice)) * num(r.poQty)),
    }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);
}

function daysBuckets(rows) {
  const labels = ["Up to 1 day", "2-3 days", "4-7 days", "8-14 days", "15-30 days", "Over 30 days"];
  const m = new Map(labels.map((l) => [l, 0]));
  rows.filter((r) => has(r.daysPrToFirstGrn)).forEach((r) => {
    const d = num(r.daysPrToFirstGrn);
    addTo(m, d <= 1 ? labels[0] : d <= 3 ? labels[1] : d <= 7 ? labels[2] : d <= 14 ? labels[3] : d <= 30 ? labels[4] : labels[5], 1);
  });
  return toList(m, { sort: "none" });
}

function avgDaysPerStage(rows) {
  return [
    { name: "Request to PR", value: avgOf(rows, "daysRequestApprovalToPr") },
    { name: "PR approval", value: avgOf(rows, "daysPrApproval") },
    { name: "PR approved to PO", value: avgOf(rows, "daysPrApprovedToPo") },
    { name: "PO to first GRN", value: avgOf(rows, "daysPoToFirstGrn") },
    { name: "PR to first GRN", value: avgOf(rows, "daysPrToFirstGrn") },
  ];
}

function slowestItems(rows) {
  return rows
    .filter((r) => has(r.daysPrToFirstGrn))
    .map((r) => ({ name: `${r.productName || "Item"} (${r.prNo})`, value: round(r.daysPrToFirstGrn, 1) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);
}

function avgDaysByMonth(rows) {
  const m = new Map();
  rows.filter((r) => has(r.daysPrToFirstGrn)).forEach((r) => {
    const k = monthOf(r.prDate);
    const cur = m.get(k) || { name: k, total: 0, n: 0 };
    cur.total += num(r.daysPrToFirstGrn);
    cur.n += 1;
    m.set(k, cur);
  });
  return [...m.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((d) => ({ name: d.name, value: round(d.total / d.n, 1) }));
}

const ROUTE_COLORS = {
  "Stock Transfer": "#14b8a6",
  Purchase: "#6366f1",
  "Transfer + Purchase": "#0ea5e9",
  "Direct Issue": "#84cc16",
  "Not Fulfilled": "#ef4444",
  "Cancelled / Rejected": "#94a3b8",
};

function requestCharts(rows) {
  const byRoute = new Map();
  const pairs = new Map();
  const gaps = new Map();
  const monthly = new Map();
  const days = new Map();

  rows.forEach((r) => {
    const route = r.fulfilmentRoute || "Unknown";
    addTo(byRoute, route, 1);
    addTo(pairs, `${r.fromSectorName || "?"} to ${r.toSectorName || "?"}`, 1);
    if (route !== "Cancelled / Rejected" && num(r.gapQty) > 0) {
      addTo(gaps, r.productName || "Unknown", num(r.gapQty));
    }
    const k = monthOf(r.requestDate);
    const cur = monthly.get(k) || { name: k };
    cur[route] = (cur[route] || 0) + 1;
    monthly.set(k, cur);
    if (has(r.daysRequestToReceipt)) {
      const d = days.get(route) || { total: 0, n: 0 };
      d.total += num(r.daysRequestToReceipt);
      d.n += 1;
      days.set(route, d);
    }
  });

  return [
    {
      id: "route",
      title: "How requests were fulfilled",
      subtitle: "Request items by fulfilment route",
      kind: "pie",
      data: toList(byRoute).map((d) => ({ ...d, color: ROUTE_COLORS[d.name] })),
    },
    { id: "pairs", title: "Requests by sector pair (top 10)", subtitle: "From sector to requested-from sector", kind: "hbar", data: toList(pairs, { limit: 10 }) },
    {
      id: "routeMonthly",
      title: "Fulfilment route by month",
      subtitle: "Grouped by request date month",
      kind: "bar",
      stacked: true,
      series: Object.keys(ROUTE_COLORS).map((name) => ({ key: name, label: name, color: ROUTE_COLORS[name] })),
      data: [...monthly.values()].sort((a, b) => a.name.localeCompare(b.name)),
    },
    { id: "gaps", title: "Largest unfulfilled quantities by product (top 10)", subtitle: "Requested minus received, excluding cancelled / rejected", kind: "hbar", data: toList(gaps, { limit: 10 }) },
    {
      id: "daysRoute",
      title: "Average days from request to receipt, by route",
      kind: "bar",
      data: [...days].map(([name, d]) => ({ name, value: round(d.total / d.n, 1) })),
    },
  ];
}

export function buildCharts(tab, rows) {
  if (!rows.length) return [];
  if (tab === "requests") return requestCharts(rows);

  const funnel = {
    id: "funnel",
    title: "PR items by stage reached",
    subtitle: "How many PR items made it to each stage",
    kind: "hbar",
    data: buildStageFlow(rows, "trace").map((s) => ({ name: s.name, value: s.count })),
  };
  const monthly = {
    id: "poGrnMonthly",
    title: "PO amount vs GRN amount by month",
    subtitle: "Grouped by PR date month",
    kind: "bar",
    series: [{ key: "poAmount", label: "PO amount" }, { key: "grnAmount", label: "GRN amount" }],
    data: poGrnByMonth(rows),
  };
  const vendors = {
    id: "topVendors",
    title: "Top 10 vendors by PO amount",
    kind: "hbar",
    data: topVendors(rows),
  };
  const quotes = {
    id: "quotes",
    title: "Quotations per ordered item",
    subtitle: "Items with a PO, by number of quotations received",
    kind: "bar",
    data: quotesPerItem(rows),
  };

  if (tab === "trace") {
    return [
      funnel,
      monthly,
      {
        id: "prStatus",
        title: "PR item status",
        kind: "pie",
        data: toList(rows.reduce((m, r) => (addTo(m, r.prStatus || "Unknown", 1), m), new Map())),
      },
      vendors,
      quotes,
    ];
  }

  if (tab === "price") {
    return [
      {
        id: "priceOverruns",
        title: "Top 10 price overruns vs PR estimate",
        subtitle: "(PO price - PR estimate) x PO qty",
        kind: "hbar",
        data: priceOverruns(rows),
      },
      monthly,
      quotes,
      vendors,
    ];
  }

  if (tab === "cycle_time") {
    return [
      { id: "avgDays", title: "Average days per stage", kind: "bar", data: avgDaysPerStage(rows) },
      { id: "daysBuckets", title: "PR to first GRN: distribution", subtitle: "Number of PR items by days taken", kind: "bar", data: daysBuckets(rows) },
      { id: "daysMonthly", title: "Average PR to first GRN days by month", kind: "line", data: avgDaysByMonth(rows) },
      { id: "slowest", title: "10 slowest items (PR to first GRN, days)", kind: "hbar", data: slowestItems(rows) },
    ];
  }

  if (tab === "receiving_qc") {
    const grnMonthly = new Map();
    rows.forEach((r) => addTo(grnMonthly, monthOf(r.grnDate), num(r.totalAmount)));

    const qcResults = new Map();
    rows.forEach((r) => {
      const p = parts(r.qcResults);
      (p.length ? p : ["No QC record"]).forEach((x) => addTo(qcResults, x, 1));
    });

    const failedByVendor = new Map();
    rows.forEach((r) => {
      if (num(r.failedValue) > 0) addTo(failedByVendor, r.vendorName || "Unknown", num(r.failedValue));
    });

    const bySector = new Map();
    rows.forEach((r) => addTo(bySector, r.sectorName || "Unknown", 1));

    const priceMatch = new Map();
    rows.filter((r) => has(r.priceVariance)).forEach((r) => {
      const v = num(r.priceVariance);
      addTo(priceMatch, Math.abs(v) <= 0.005 ? "Same as PO" : v > 0 ? "GRN above PO" : "GRN below PO", 1);
    });

    return [
      { id: "grnMonthly", title: "GRN amount by month", kind: "bar", data: toList(grnMonthly, { sort: "key" }) },
      { id: "qcResults", title: "QC results", subtitle: "GRN lines by inspection result", kind: "pie", data: toList(qcResults) },
      { id: "failedVendor", title: "Failed value by vendor (top 10)", kind: "hbar", data: toList(failedByVendor, { limit: 10 }) },
      { id: "grnSector", title: "GRN lines by receiving sector", kind: "hbar", data: toList(bySector, { limit: 10 }) },
      { id: "priceMatch", title: "GRN price vs PO price", kind: "pie", data: toList(priceMatch) },
    ];
  }

  // exceptions
  const bySeverity = new Map();
  const byRule = new Map();
  const byPr = new Map();
  const monthly2 = new Map();
  rows.forEach((r) => {
    addTo(bySeverity, r.severity || "unknown", 1);
    addTo(byRule, r.exceptionCode || "Unknown", 1);
    addTo(byPr, r.prNo || "Unknown", 1);
    const k = monthOf(r.prDate);
    const cur = monthly2.get(k) || { name: k, high: 0, medium: 0, low: 0 };
    if (cur[r.severity] !== undefined) cur[r.severity] += 1;
    monthly2.set(k, cur);
  });

  return [
    {
      id: "severity",
      title: "Exceptions by severity",
      kind: "pie",
      data: toList(bySeverity).map((d) => ({ ...d, color: SEVERITY_COLORS[d.name] })),
    },
    { id: "byRule", title: "Exceptions by rule", kind: "hbar", data: toList(byRule, { limit: 12 }) },
    {
      id: "severityMonthly",
      title: "Exceptions by month and severity",
      subtitle: "Grouped by PR date month",
      kind: "bar",
      stacked: true,
      series: [
        { key: "high", label: "High", color: SEVERITY_COLORS.high },
        { key: "medium", label: "Medium", color: SEVERITY_COLORS.medium },
        { key: "low", label: "Low", color: SEVERITY_COLORS.low },
      ],
      data: [...monthly2.values()].sort((a, b) => a.name.localeCompare(b.name)),
    },
    { id: "topPrs", title: "Requisitions with most exceptions (top 10)", kind: "hbar", data: toList(byPr, { limit: 10 }) },
  ];
}

// ---- sector flow (sankey) ----------------------------------------------------
const DEFAULT_SECTOR_STAGES = [
  ["Request from", "requestFromSectors"],
  ["Request to", "requestToSectors"],
  ["Purchase", "sectorName"],
  ["Delivery", "deliverySectors"],
  ["GRN", "grnSectors"],
];
const RECEIVING_SECTOR_STAGES = [
  ["Request from", "requestFromSectors"],
  ["Request to", "requestToSectors"],
  ["Purchase", "prSectorName"],
  ["Delivery", "deliverySectors"],
  ["GRN", "sectorName"],
];

const REQUEST_SECTOR_STAGES = [
  ["Request from", "fromSectorName"],
  ["Request to", "toSectorName"],
  ["Fulfilled by", "fulfilmentRoute"],
  ["Delivered to", "deliveredToSectors"],
];

export function buildSectorSankey(tab, rows) {
  const NOT_SET = "Not set";
  const defs =
    tab === "requests"
      ? REQUEST_SECTOR_STAGES
      : tab === "receiving_qc"
        ? RECEIVING_SECTOR_STAGES
        : DEFAULT_SECTOR_STAGES;
  const empty = { nodes: [], links: [], stages: [], skipped: [] };
  if (!rows.length) return empty;

  const perRow = rows.map((r) =>
    defs.map(([, key]) => {
      const p = parts(r[key]);
      return p.length ? p : [NOT_SET];
    }),
  );

  // A stage that is "Not set" on every row adds nothing: drop it and say so.
  const keep = defs.map((_, i) => perRow.some((row) => !(row[i].length === 1 && row[i][0] === NOT_SET)));
  const stageIdx = keep.map((k, i) => (k ? i : -1)).filter((i) => i >= 0);
  const skipped = defs.filter((_, i) => !keep[i]).map((d) => d[0]);
  if (stageIdx.length < 2) return { ...empty, skipped };

  const nodeIndex = new Map();
  const nodes = [];
  const nodeId = (stage, name) => {
    const k = `${stage}|${name}`;
    if (!nodeIndex.has(k)) {
      nodeIndex.set(k, nodes.length);
      nodes.push({ name, stage: stageIdx.indexOf(stage), color: CHART_COLORS[stageIdx.indexOf(stage) % CHART_COLORS.length] });
    }
    return nodeIndex.get(k);
  };

  const linkMap = new Map();
  perRow.forEach((row) => {
    for (let a = 0; a < stageIdx.length - 1; a += 1) {
      const sa = stageIdx[a];
      const sb = stageIdx[a + 1];
      const A = row[sa];
      const B = row[sb];
      const w = 1 / (A.length * B.length); // a row spanning several sectors is split evenly
      A.forEach((x) => B.forEach((y) => addTo(linkMap, `${nodeId(sa, x)}>${nodeId(sb, y)}`, w)));
    }
  });

  const links = [...linkMap].map(([k, v]) => {
    const [source, target] = k.split(">").map(Number);
    return { source, target, value: round(v) };
  }).filter((l) => l.value > 0);

  return {
    nodes,
    links,
    stages: stageIdx.map((i) => defs[i][0]),
    skipped,
  };
}
