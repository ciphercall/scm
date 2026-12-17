import React, { useMemo, useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Sankey,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PrinterIcon } from "@heroicons/react/24/solid/index.js";
import {
  CHART_COLORS,
  buildCharts,
  buildKpis,
  buildSectorSankey,
  buildStageFlow,
  buildStuckItems,
  fmt0,
  supportsStageFlow,
} from "./auditChartData";

// A4 landscape; keep colours when printing.
const PAGE_STYLE = `
  @page { size: A4 landscape; margin: 8mm; }
  @media print {
    html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .avoid-break { break-inside: avoid; page-break-inside: avoid; }
  }
`;
// ~ A4 landscape printable width at 96dpi. Charts are re-laid out at this width
// while printing so the SVGs are never wider than the page.
const PRINT_WIDTH = 1040;

const short = (s, n = 22) => {
  const str = String(s ?? "");
  return str.length > n ? `${str.slice(0, n - 1)}…` : str;
};
const fmt = (v) => Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

const TONES = {
  bad: "text-red-600 dark:text-red-400",
  warn: "text-amber-600 dark:text-amber-400",
  default: "text-slate-900 dark:text-slate-50",
};

function KpiCard({ label, value, tone = "default" }) {
  return (
    <div className="avoid-break rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-xl font-bold ${TONES[tone] || TONES.default}`}>{value}</div>
    </div>
  );
}

function Empty({ text = "No data for the current filters." }) {
  return <div className="flex h-40 items-center justify-center text-sm text-slate-400">{text}</div>;
}

function ChartBody({ spec }) {
  const { kind, data = [], series = [{ key: "value", label: "Value" }], stacked } = spec;
  if (!data.length) return <Empty />;

  const axis = { fontSize: 10, fill: "#64748b" };
  const withColor = series.map((s, i) => ({ ...s, color: s.color || CHART_COLORS[i % CHART_COLORS.length] }));

  if (kind === "pie") {
    return (
      <ResponsiveContainer width="100%" height={280}>
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            outerRadius={90}
            isAnimationActive={false}
            label={({ name, value }) => `${short(name, 14)}: ${fmt(value)}`}
          >
            {data.map((d, i) => (
              <Cell key={d.name} fill={d.color || CHART_COLORS[i % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(v) => fmt(v)} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  if (kind === "hbar") {
    const height = Math.max(260, data.length * 30 + 50);
    return (
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" tick={axis} tickFormatter={fmt} />
          <YAxis type="category" dataKey="name" width={170} tick={axis} tickFormatter={(v) => short(v, 26)} />
          <Tooltip formatter={(v) => fmt(v)} />
          <Bar dataKey="value" name="Value" fill={CHART_COLORS[0]} radius={[0, 4, 4, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    );
  }

  if (kind === "line") {
    return (
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={data} margin={{ left: 0, right: 16, top: 8, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="name" tick={axis} />
          <YAxis tick={axis} tickFormatter={fmt} />
          <Tooltip formatter={(v) => fmt(v)} />
          <Line type="monotone" dataKey="value" name="Days" stroke={CHART_COLORS[1]} strokeWidth={2} dot isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ left: 0, right: 16, top: 8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" tick={axis} tickFormatter={(v) => short(v, 14)} />
        <YAxis tick={axis} tickFormatter={fmt} />
        <Tooltip formatter={(v) => fmt(v)} />
        {withColor.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
        {withColor.map((s) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            fill={s.color}
            stackId={stacked ? "a" : undefined}
            radius={stacked ? 0 : [4, 4, 0, 0]}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

function ChartCard({ spec }) {
  return (
    <div className="avoid-break rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <div className="text-sm font-semibold">{spec.title}</div>
      {spec.subtitle && <div className="mb-2 text-xs text-slate-500">{spec.subtitle}</div>}
      <ChartBody spec={spec} />
    </div>
  );
}

// Request > PR > RFQ > Quotation > PO > GRN > QC
function ProcessFlow({ stages, stuck, title = "Procurement process flow", note }) {
  return (
    <div className="avoid-break rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <div className="text-sm font-semibold">{title}</div>
      <div className="mb-3 text-xs text-slate-500">
        {note ||
          "How many PR items reached each stage. Dashed boxes are optional paths (direct requisitions and manual quotations skip them)."}
      </div>
      <div className="flex flex-wrap items-stretch gap-y-3">
        {stages.map((s, i) => (
          <React.Fragment key={s.name}>
            {i > 0 && <div className="flex items-center px-1.5 text-xl text-slate-300">&#10142;</div>}
            <div
              className={`min-w-[132px] flex-1 rounded-xl border p-3 ${
                s.tone === "bad"
                  ? "border-red-300 dark:border-red-800"
                  : s.optional
                    ? "border-dashed border-slate-300 dark:border-slate-600"
                    : "border-teal-300 dark:border-teal-800"
              }`}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{s.name}</div>
              <div className="mt-1 text-2xl font-bold">{fmt0(s.count)}</div>
              <div className="mt-2 h-2 rounded bg-slate-200 dark:bg-slate-700">
                <div
                  className={`h-2 rounded ${s.tone === "bad" ? "bg-red-500" : "bg-teal-500"}`}
                  style={{ width: `${Math.min(100, s.pctOfTotal)}%` }}
                />
              </div>
              <div className="mt-1 text-[11px] text-slate-500">{s.pctOfTotal}% of PR items</div>
              {s.amount !== null && <div className="text-[11px] text-slate-500">Value: {fmt0(s.amount)}</div>}
            </div>
          </React.Fragment>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {stuck.map((s) => (
          <span
            key={s.label}
            className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
          >
            {s.label}: <b>{fmt0(s.value)}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

function SankeyNode({ x, y, width, height, payload, maxDepth }) {
  const onLastColumn = payload?.depth === maxDepth;
  const label = `${short(payload?.name, 24)}${payload?.value ? ` (${fmt(payload.value)})` : ""}`;
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={payload?.color || CHART_COLORS[0]} rx={2} />
      <text
        x={onLastColumn ? x - 6 : x + width + 6}
        y={y + height / 2}
        textAnchor={onLastColumn ? "end" : "start"}
        dominantBaseline="middle"
        fontSize={11}
        fill="#334155"
      >
        {label}
      </text>
    </g>
  );
}

// Sector flow: Request from > Request to > Purchase > Delivery > GRN
function SectorFlow({ sankey }) {
  const { nodes, links, stages, skipped } = sankey;
  const perStage = nodes.reduce((acc, n) => ({ ...acc, [n.stage]: (acc[n.stage] || 0) + 1 }), {});
  const tallest = Math.max(1, ...Object.values(perStage));
  const height = Math.max(320, tallest * 38 + 40);

  return (
    <div className="avoid-break rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <div className="text-sm font-semibold">Sector flow</div>
      <div className="mb-2 text-xs text-slate-500">
        Each band is a number of PR items moving between sectors. A row that spans several sectors is split evenly.
        {skipped.length > 0 && ` Not shown (empty on every row): ${skipped.join(", ")}.`}
      </div>
      {links.length === 0 ? (
        <Empty text="Not enough sector data to draw a flow." />
      ) : (
        <>
          <div className="mb-1 flex flex-wrap gap-3 text-[11px] text-slate-500">
            {stages.map((s, i) => (
              <span key={s} className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                {s}
              </span>
            ))}
          </div>
          <ResponsiveContainer width="100%" height={height}>
            <Sankey
              data={{ nodes, links }}
              nodePadding={18}
              nodeWidth={12}
              margin={{ top: 10, right: 190, bottom: 10, left: 10 }}
              node={<SankeyNode maxDepth={stages.length - 1} />}
              link={{ stroke: "#14b8a6", strokeOpacity: 0.25 }}
            >
              <Tooltip />
            </Sankey>
          </ResponsiveContainer>
        </>
      )}
    </div>
  );
}

export default function ProcurementAuditAnalytics({ tab, tabTitle, view, data, onBackToTable }) {
  const rows = useMemo(() => data?.rows || [], [data]);
  const printRef = useRef(null);
  const [printMode, setPrintMode] = useState(false);

  const kpis = useMemo(() => buildKpis(tab, rows), [tab, rows]);
  const charts = useMemo(() => buildCharts(tab, rows), [tab, rows]);
  const stageFlow = useMemo(() => (supportsStageFlow(tab) ? buildStageFlow(rows, tab) : null), [tab, rows]);
  const stuck = useMemo(() => (supportsStageFlow(tab) ? buildStuckItems(rows, tab) : []), [tab, rows]);
  const sankey = useMemo(() => buildSectorSankey(tab, rows), [tab, rows]);

  const viewLabel = view === "charts" ? "Charts & Graphs" : "Flows";

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Procurement-Audit-${tab}-${view}`,
    pageStyle: PAGE_STYLE,
    // Re-lay the charts out at page width, give Recharts a moment to re-measure, then print.
    onBeforePrint: () =>
      new Promise((resolve) => {
        setPrintMode(true);
        setTimeout(resolve, 700);
      }),
    onAfterPrint: () => setPrintMode(false),
    onPrintError: () => setPrintMode(false),
  });

  if (!rows.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-slate-700">
        <div className="mb-3">
          No rows loaded for <b>{tabTitle}</b> yet. Set the filters and press <b>Search</b> in the report table first.
        </div>
        <button
          type="button"
          onClick={onBackToTable}
          className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          Go to report table
        </button>
      </div>
    );
  }

  const filters = data?.filters || {};

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="text-xs text-slate-500">
          Built from the {fmt0(rows.length)} rows currently loaded in the table. Press Search in the table view to refresh.
        </div>
        <button
          type="button"
          onClick={handlePrint}
          className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          <PrinterIcon className="h-4 w-4" />
          Print {viewLabel}
        </button>
      </div>

      <div
        ref={printRef}
        style={printMode ? { width: PRINT_WIDTH } : undefined}
        className="space-y-4 rounded-xl bg-white p-4 text-slate-900 dark:bg-slate-900 dark:text-slate-50"
      >
        <div className="avoid-break border-b border-slate-200 pb-3 dark:border-slate-700">
          <div className="text-lg font-bold">Procurement Audit: {tabTitle}</div>
          <div className="text-xs text-slate-500">
            {viewLabel} | Period: {filters.fromDate || "-"} to {filters.toDate || "-"} | Rows: {fmt0(rows.length)} | Generated:{" "}
            {new Date().toLocaleString()}
          </div>
        </div>

        <div
          className={`grid gap-3 ${printMode ? "" : "grid-cols-2 md:grid-cols-3 xl:grid-cols-6"}`}
          style={printMode ? { gridTemplateColumns: "repeat(6, minmax(0, 1fr))" } : undefined}
        >
          {kpis.map((k) => (
            <KpiCard key={k.label} {...k} />
          ))}
        </div>

        {view === "charts" && (
          <div
            className={`grid gap-4 ${printMode ? "" : "grid-cols-1 lg:grid-cols-2"}`}
            style={printMode ? { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" } : undefined}
          >
            {charts.map((spec) => (
              <ChartCard key={spec.id} spec={spec} />
            ))}
          </div>
        )}

        {view === "flows" && (
          <div className="space-y-4">
            {stageFlow ? (
              <ProcessFlow
                stages={stageFlow}
                stuck={stuck}
                title={tab === "requests" ? "Request fulfilment flow" : undefined}
                note={
                  tab === "requests"
                    ? "How many request items took each route. A request is fulfilled either from stock (stock transfer) or by purchase (PR, PO, GRN). Dashed boxes are alternative routes."
                    : undefined
                }
              />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500 dark:border-slate-700">
                The stage-by-stage process flow is shown on the Request Fulfilment, Trace, Price and Cycle Time tabs. This tab shows the
                sector flow only.
              </div>
            )}
            <SectorFlow sankey={sankey} />
          </div>
        )}
      </div>
    </div>
  );
}
