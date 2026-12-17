import React, { useState } from "react";
const colors = [
  "#0d9488",
  "#3b82f6",
  "#f59e0b",
  "#8b5cf6",
  "#ef4444",
  "#64748b",
  "#06b6d4",
  "#84cc16",
  "#ec4899",
  "#6366f1",
];
const n = (v) => Number(v) || 0;
const fmt = (v) => n(v).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const label = (v) => String(v ?? "Unknown").replaceAll("_", " ");
const panel =
  "min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900";
function Legend({ series }) {
  return (
    <div className="flex flex-wrap gap-3 text-xs text-slate-500 dark:text-slate-300">
      {series.map((s, i) => (
        <span key={s.dataKey} className="flex items-center gap-1">
          <i
            className="h-2.5 w-2.5 rounded-sm"
            style={{ background: colors[i % colors.length] }}
          />
          {s.label}
        </span>
      ))}
    </div>
  );
}
function ChartPanel({ chart, printMode = false }) {
  const data = chart.data || [],
    series = chart.series || [],
    x = chart.xKey;
  const [expanded, setExpanded] = useState(false);
  if (!data.length || !series.length)
    return (
      <section className={panel}>
        <h4 className="text-sm font-semibold">{chart.title}</h4>
        <p className="py-6 text-sm text-slate-500">No matching data.</p>
      </section>
    );
  const max = Math.max(
    1,
    ...data.flatMap((r) => series.map((s) => Math.abs(n(r[s.dataKey])))),
  );
  const shown = expanded || printMode ? data : data.slice(0, 12);
  const first = series[0].dataKey;
  const pie =
    chart.type === "pie" &&
    data.every((r) => n(r[first]) >= 0) &&
    data.reduce((a, r) => a + n(r[first]), 0) > 0;
  let cum = 0;
  const total = data.reduce((a, r) => a + n(r[first]), 0);
  const gradient = pie
    ? data
        .map((r, i) => {
          const begin = cum;
          cum += (100 * n(r[first])) / total;
          return `${colors[i % colors.length]} ${begin}% ${cum}%`;
        })
        .join(",")
    : "";
  const line = chart.type === "line";
  const negative = Math.min(
    0,
    ...data.flatMap((r) => series.map((s) => n(r[s.dataKey]))),
  );
  const positive = Math.max(
    0,
    ...data.flatMap((r) => series.map((s) => n(r[s.dataKey]))),
  );
  const domain = Math.max(1, positive - negative);
  const px = (i) =>
    42 + (shown.length === 1 ? 200 : (i * 400) / (shown.length - 1));
  const py = (v) => 15 + ((positive - v) * 120) / domain;
  return (
    <section className={panel}>
      <h4 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
        {chart.title}
      </h4>
      {pie ? (
        <div className="flex flex-wrap items-center gap-5">
          <div
            className="relative mx-auto h-36 w-36 shrink-0 rounded-full"
            style={{ background: `conic-gradient(${gradient})` }}
          >
            <div className="absolute inset-6 flex flex-col items-center justify-center rounded-full bg-white text-center dark:bg-slate-900">
              <span className="text-[10px] text-slate-500">Total</span>
              <strong className="text-sm">{fmt(total)}</strong>
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-1 text-xs">
            {shown.map((r, i) => (
              <div key={i} className="flex items-center gap-2">
                <span
                  className="h-2 w-2 shrink-0 rounded-sm"
                  style={{ background: colors[i % colors.length] }}
                />
                <span className="min-w-0 flex-1 break-words">
                  {label(r[x])}
                </span>
                <b>{fmt(r[first])}</b>
              </div>
            ))}
          </div>
        </div>
      ) : line ? (
        <>
          <Legend series={series} />
          <svg
            viewBox="0 0 480 166"
            className="mt-2 w-full"
            role="img"
            aria-label={chart.title}
          >
            {[0, 1, 2, 3].map((i) => {
              const v = negative + (domain * i) / 3;
              return (
                <g key={i}>
                  <line
                    x1="40"
                    x2="450"
                    y1={py(v)}
                    y2={py(v)}
                    stroke="currentColor"
                    opacity=".12"
                  />
                  <text
                    x="36"
                    y={py(v) + 3}
                    textAnchor="end"
                    fontSize="8"
                    fill="currentColor"
                  >
                    {Intl.NumberFormat("en", {
                      notation: "compact",
                      maximumFractionDigits: 1,
                    }).format(v)}
                  </text>
                </g>
              );
            })}
            {series.map((s, i) => (
              <g key={s.dataKey}>
                <polyline
                  fill="none"
                  stroke={colors[i % colors.length]}
                  strokeWidth="2.5"
                  points={shown
                    .map((r, j) => `${px(j)},${py(n(r[s.dataKey]))}`)
                    .join(" ")}
                />
                {shown.map((r, j) => (
                  <circle
                    key={j}
                    cx={px(j)}
                    cy={py(n(r[s.dataKey]))}
                    r="3"
                    fill={colors[i % colors.length]}
                  >
                    <title>
                      {label(r[x])}: {fmt(r[s.dataKey])}
                    </title>
                  </circle>
                ))}
              </g>
            ))}
            {shown.map((r, i) => (
              <text
                key={i}
                x={px(i)}
                y="152"
                textAnchor="middle"
                fill="currentColor"
                fontSize="8"
              >
                {String(r[x]).slice(2)}
              </text>
            ))}
          </svg>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr>
                  <th className="text-left">Period</th>
                  {series.map((s) => (
                    <th key={s.dataKey} className="text-right">
                      {s.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r, i) => (
                  <tr key={i}>
                    <td>{label(r[x])}</td>
                    {series.map((s) => (
                      <td key={s.dataKey} className="text-right tabular-nums">
                        {fmt(r[s.dataKey])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <Legend series={series} />
          <div
            className={
              printMode
                ? "mt-3 space-y-3"
                : "mt-3 max-h-[34rem] space-y-3 overflow-y-auto"
            }
          >
            {shown.map((r, i) => (
              <div key={i} className="space-y-1">
                <div className="break-words text-xs font-medium">
                  {label(r[x])}
                </div>
                {series.map((s, j) => (
                  <div key={s.dataKey} className="flex items-center gap-2">
                    <div className="h-2.5 flex-1 rounded bg-slate-100 dark:bg-slate-800">
                      <div
                        title={`${s.label}: ${fmt(r[s.dataKey])}`}
                        className="h-full rounded"
                        style={{
                          width: `${(100 * Math.abs(n(r[s.dataKey]))) / max}%`,
                          background:
                            n(r[s.dataKey]) < 0
                              ? "#dc2626"
                              : colors[j % colors.length],
                        }}
                      />
                    </div>
                    <span className="min-w-[75px] text-right text-xs tabular-nums">
                      {fmt(r[s.dataKey])}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
      {!printMode && data.length > 12 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 text-xs font-semibold text-teal-600 dark:text-teal-400"
        >
          {expanded ? "Show first 12" : `Show all ${data.length} categories`}
        </button>
      )}
    </section>
  );
}
function FlowPanel({ flow }) {
  const incoming = (flow.links || []).filter(
    (l) => l.target === "Recorded ledger",
  );
  const outgoing = (flow.links || []).filter(
    (l) => l.source === "Recorded ledger",
  );
  const other = (flow.links || []).filter(
    (l) => l.target !== "Recorded ledger" && l.source !== "Recorded ledger",
  );
  const max = Math.max(
    1,
    ...(flow.links || []).map((l) => Math.abs(n(l.value))),
  );
  const leg = (l, i, side) => (
    <div
      key={i}
      className="rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-700"
    >
      <div className="flex justify-between gap-2">
        <span>{label(side === "in" ? l.source : l.target)}</span>
        <b className="tabular-nums">{fmt(l.value)}</b>
      </div>
      <div className="mt-1.5 h-1.5 rounded bg-slate-100 dark:bg-slate-800">
        <div
          className="h-full rounded"
          style={{
            width: `${(100 * Math.abs(n(l.value))) / max}%`,
            background: side === "in" ? "#0d9488" : "#3b82f6",
          }}
        />
      </div>
    </div>
  );
  return (
    <section className={panel}>
      <h4 className="text-sm font-semibold">{flow.title}</h4>
      <p className="mb-3 text-xs text-slate-500">
        {flow.unit} · Values reflect the labelled posting / allocation basis,
        not physical consumption
      </p>
      {incoming.length + outgoing.length > 0 && (
        <div className="grid grid-cols-1 items-center gap-3 lg:grid-cols-[1fr_160px_1fr]">
          <div className="space-y-2">
            <h5 className="text-xs font-semibold text-teal-600">
              Inflow · {fmt(flow.totalIn)}
            </h5>
            {incoming.map((l, i) => leg(l, i, "in"))}
          </div>
          <div className="rounded-xl border border-teal-500 bg-teal-50 p-4 text-center dark:bg-teal-950/30">
            <span className="text-xl text-teal-600">→</span>
            <div className="text-xs font-semibold">Recorded ledger</div>
            <div className="mt-2 text-xs">Gross in: {fmt(flow.totalIn)}</div>
            <div className="text-xs">Gross out: {fmt(flow.totalOut)}</div>
            <div className="mt-1 text-xs">
              Net postings: {fmt(n(flow.totalIn) - n(flow.totalOut))}
            </div>
            <span className="text-xl text-teal-600">→</span>
          </div>
          <div className="space-y-2">
            <h5 className="text-xs font-semibold text-blue-600">
              Outflow · {fmt(flow.totalOut)}
            </h5>
            {outgoing.map((l, i) => leg(l, i, "out"))}
          </div>
        </div>
      )}
      {other.length > 0 && (
        <div className="space-y-2">
          {flow.totalValue !== undefined && (
            <div className="text-xs font-semibold text-teal-600">
              Total: {fmt(flow.totalValue)} {flow.unit}
            </div>
          )}
          {other.map((l, i) => (
            <div
              key={i}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-2 text-xs dark:border-slate-700"
            >
              <span>
                {label(l.source)} → {label(l.target)}
              </span>
              <b>
                {fmt(l.value)} {flow.unit}
              </b>
            </div>
          ))}
        </div>
      )}
      {!flow.links?.length && (
        <p className="text-xs text-slate-500">No movement in this period.</p>
      )}
    </section>
  );
}
function UnitTotals({ rows }) {
  if (!rows?.length) return null;
  const keys = [...new Set(rows.flatMap(Object.keys))].filter(
    (k) => !["unitId", "uomName"].includes(k),
  );
  return (
    <section className={panel}>
      <h4 className="mb-2 text-sm font-semibold">
        Full filtered quantity totals by base UOM
      </h4>
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-xs">
          <thead>
            <tr>
              <th className="p-2 text-left">UOM</th>
              {keys.map((k) => (
                <th key={k} className="p-2 text-right">
                  {k.replace(/([A-Z])/g, " $1")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr
                key={i}
                className="border-t border-slate-200 dark:border-slate-700"
              >
                <td className="p-2">{r.uomName || r.unitId}</td>
                {keys.map((k) => (
                  <td key={k} className="p-2 text-right tabular-nums">
                    {fmt(r[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
export default function InventoryReportCharts({
  summary,
  mode = "charts",
  printMode = false,
}) {
  if (!summary) return null;
  const flows = mode === "flows";
  const items = flows ? summary.flows || [] : summary.charts || [];
  return (
    <div className="inventory-analytics space-y-3">
      <div className="flex flex-wrap justify-between gap-2">
        <h3 className="text-sm font-semibold">
          {flows ? "Movement flows" : "Charts & graphs"}
        </h3>
        <span className="text-xs text-slate-500">
          Stock snapshot: {summary.snapshotDate || "—"}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-6">
        {(summary.cards || []).map((c) => (
          <div
            key={c.key}
            className="rounded-lg border border-slate-200 p-2 dark:border-slate-700"
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {c.label}
            </div>
            <div className="text-base font-bold tabular-nums text-teal-700 dark:text-teal-400">
              {c.type === "money" ? "৳ " : ""}
              {fmt(c.value)}
            </div>
          </div>
        ))}
      </div>
      {items.length === 0 ? (
        <p className="rounded-lg border border-slate-200 p-4 text-sm text-slate-500">
          No {flows ? "flow" : "chart"} data available for this report.
        </p>
      ) : flows ? (
        items.map((f) => <FlowPanel key={f.key} flow={f} />)
      ) : (
        <div
          className={
            printMode ? "space-y-3" : "grid grid-cols-1 gap-3 xl:grid-cols-2"
          }
        >
          {items.map((c) => (
            <ChartPanel key={c.key} chart={c} printMode={printMode} />
          ))}
        </div>
      )}
      <UnitTotals rows={summary.totals?.byUnit} />
      {summary.insights?.length > 0 && (
        <details
          open={printMode || undefined}
          className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700"
        >
          <summary className="cursor-pointer font-semibold">
            Calculation notes & limitations
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-600 dark:text-slate-300">
            {summary.insights.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
