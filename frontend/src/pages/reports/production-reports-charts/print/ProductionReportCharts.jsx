import React, { useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";
import { fmtValue, toNum } from "@/pages/reports/production-reports/utils/format";

const ORANGE = "#f97316";
const SKY = "#38bdf8";
const EMERALD = "#34d399";

const compact = (v) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(v);
const clip = (s, n = 16) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));

// Sum value keys per label, biggest first (by the first key).
function topBy(rows, labelKey, valueKeys, limit = 10) {
  const map = new Map();
  rows.forEach((r) => {
    const label = r[labelKey] ?? "-";
    const cur = map.get(label) || { label };
    valueKeys.forEach((k) => {
      cur[k] = (cur[k] || 0) + (toNum(r[k]) || 0);
    });
    map.set(label, cur);
  });
  return [...map.values()].sort((a, b) => (b[valueKeys[0]] || 0) - (a[valueKeys[0]] || 0)).slice(0, limit);
}

const firstKey = (rows, keys) => keys.find((k) => rows[0] && k in rows[0]);

/**
 * Every chart reads the SAME rows the table shows, so chart and table can never disagree.
 * Spec: { id, title, kind: "bar" | "line", data, series: [{ key, name, color }], valueType }
 */
function buildCharts(tab, rows) {
  if (!rows.length) return [];

  switch (tab) {
    case "register": {
      const byDay = new Map();
      rows.forEach((r) => {
        const d = String(r.outputDate || "").slice(0, 10);
        const cur = byDay.get(d) || { label: d, cost: 0, qty: 0 };
        cur.cost += toNum(r.totalCost) || 0;
        cur.qty += toNum(r.goodQty) || 0;
        byDay.set(d, cur);
      });
      const daily = [...byDay.values()]
        .sort((a, b) => a.label.localeCompare(b.label))
        .map((d) => ({ label: d.label, costPerUnit: d.qty > 0 ? Math.round((d.cost / d.qty) * 100) / 100 : 0 }));

      return [
        {
          id: "cpu",
          title: "Cost per unit by day",
          kind: "line",
          data: daily,
          series: [{ key: "costPerUnit", name: "Cost per unit", color: ORANGE }],
          valueType: "money",
        },
        {
          id: "cost-by-product",
          title: "Production cost by product (top 10)",
          kind: "bar",
          data: topBy(rows, "productName", ["totalCost"]),
          series: [{ key: "totalCost", name: "Total cost", color: ORANGE }],
          valueType: "money",
        },
      ];
    }

    case "work_orders":
      return [
        {
          id: "planned-vs-produced",
          title: "Planned vs produced (latest 15 work orders)",
          kind: "bar",
          data: rows
            .slice(0, 15)
            .reverse()
            .map((r) => ({ label: r.workOrderNo, plannedQty: toNum(r.plannedQty) || 0, completedQty: toNum(r.completedQty) || 0 })),
          series: [
            { key: "plannedQty", name: "Planned", color: SKY },
            { key: "completedQty", name: "Produced", color: ORANGE },
          ],
          valueType: "qty",
        },
      ];

    case "material_consumption": {
      const labelKey = firstKey(rows, ["materialName", "workOrderNo", "productName", "sectorName", "month"]);
      return [
        {
          id: "material-cost",
          title: "Material cost consumed (top 10)",
          kind: "bar",
          data: topBy(rows, labelKey, ["consumedCost"]),
          series: [{ key: "consumedCost", name: "Cost consumed", color: ORANGE }],
          valueType: "money",
        },
      ];
    }

    case "material_batches":
      return [
        {
          id: "batch-cost",
          title: "Material cost by batch lines (top 10 materials)",
          kind: "bar",
          data: topBy(rows, "materialName", ["cost"]),
          series: [{ key: "cost", name: "Cost", color: ORANGE }],
          valueType: "money",
        },
      ];

    case "extra_material": {
      const labelKey = firstKey(rows, ["workOrderNo", "materialName", "extraItemAddedByName"]);
      return [
        {
          id: "extra-cost",
          title: "Extra material cost (top 10)",
          kind: "bar",
          data: topBy(rows, labelKey, ["issuedCost"]),
          series: [{ key: "issuedCost", name: "Extra material cost", color: ORANGE }],
          valueType: "money",
        },
      ];
    }

    case "labour_cost": {
      const labelKey = firstKey(rows, ["labourName", "productName", "month"]);
      return [
        {
          id: "labour-amount",
          title: "Labour amount (top 10)",
          kind: "bar",
          data: topBy(rows, labelKey, ["labourAmount"]),
          series: [{ key: "labourAmount", name: "Labour amount", color: ORANGE }],
          valueType: "money",
        },
      ];
    }

    case "cost_analysis": {
      const labelKey = firstKey(rows, ["workOrderNo", "productName", "sectorName", "month"]);
      return [
        {
          id: "std-vs-actual",
          title: "Standard vs actual cost (top 10)",
          kind: "bar",
          data: topBy(rows, labelKey, ["totalActualCost", "standardTotalCost"]),
          series: [
            { key: "standardTotalCost", name: "Standard", color: SKY },
            { key: "totalActualCost", name: "Actual", color: ORANGE },
          ],
          valueType: "money",
        },
      ];
    }

    case "yield_loss":
      return [
        {
          id: "yield",
          title: "Yield % by work order (latest 20)",
          kind: "bar",
          data: rows
            .slice(0, 20)
            .reverse()
            .map((r) => ({ label: r.workOrderNo, yieldPercent: toNum(r.yieldPercent) || 0 })),
          series: [{ key: "yieldPercent", name: "Yield %", color: EMERALD }],
          valueType: "percent",
        },
      ];

    case "exceptions": {
      const byType = new Map();
      rows.forEach((r) => {
        const cur = byType.get(r.exceptionType) || { label: r.exceptionType, count: 0, costImpact: 0 };
        cur.count += 1;
        cur.costImpact += toNum(r.costImpact) || 0;
        byType.set(r.exceptionType, cur);
      });
      const data = [...byType.values()];
      return [
        {
          id: "exc-count",
          title: "Documents by type",
          kind: "bar",
          data,
          series: [{ key: "count", name: "Documents", color: SKY }],
          valueType: "number",
        },
        {
          id: "exc-cost",
          title: "Cost impact by type",
          kind: "bar",
          data,
          series: [{ key: "costImpact", name: "Cost impact", color: ORANGE }],
          valueType: "money",
        },
      ];
    }

    default:
      return [];
  }
}

function ChartCard({ spec }) {
  const tooltipFormatter = (value) => fmtValue(spec.valueType, value);
  const axisProps = {
    tick: { fill: "#94a3b8", fontSize: 11 },
    stroke: "#475569",
  };

  const Chart = spec.kind === "line" ? LineChart : BarChart;

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-800 p-4">
      <h3 className="mb-3 text-sm font-semibold text-gray-200">{spec.title}</h3>
      <div style={{ width: "100%", height: 300 }}>
        <ResponsiveContainer>
          <Chart data={spec.data} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis dataKey="label" tickFormatter={clip} interval={0} angle={-25} textAnchor="end" height={60} {...axisProps} />
            <YAxis tickFormatter={compact} {...axisProps} />
            <Tooltip
              formatter={tooltipFormatter}
              contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 6, color: "#e2e8f0" }}
              labelStyle={{ color: "#e2e8f0" }}
            />
            {spec.series.length > 1 && <Legend wrapperStyle={{ color: "#cbd5e1", fontSize: 12 }} />}
            {spec.series.map((s) =>
              spec.kind === "line" ? (
                <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} dot={false} />
              ) : (
                <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[3, 3, 0, 0]} />
              ),
            )}
          </Chart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// Cost analysis only: five biggest materials with their share of the total.
function CostDrivers({ drivers }) {
  const data = drivers.map((d) => ({ label: d.materialName, sharePercent: d.sharePercent }));
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-800 p-4">
      <h3 className="mb-3 text-sm font-semibold text-gray-200">Top cost drivers (share of material cost)</h3>
      <div style={{ width: "100%", height: Math.max(180, data.length * 44) }}>
        <ResponsiveContainer>
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 16, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis type="number" tickFormatter={(v) => `${v}%`} tick={{ fill: "#94a3b8", fontSize: 11 }} stroke="#475569" />
            <YAxis type="category" dataKey="label" width={150} tickFormatter={(s) => clip(s, 22)} tick={{ fill: "#94a3b8", fontSize: 11 }} stroke="#475569" />
            <Tooltip
              formatter={(v) => fmtValue("percent", v)}
              contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 6, color: "#e2e8f0" }}
            />
            <Bar dataKey="sharePercent" name="Share" fill={ORANGE} radius={[0, 3, 3, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function ProductionReportCharts({ tab, rows = [], topCostDrivers = [] }) {
  const charts = useMemo(() => buildCharts(tab, Array.isArray(rows) ? rows : []), [tab, rows]);

  if (!charts.length && !topCostDrivers.length) {
    return <div className="py-10 text-center text-gray-400">No data to chart for this selection.</div>;
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {charts.map((spec) => (
          <ChartCard key={spec.id} spec={spec} />
        ))}
      </div>
      {tab === "cost_analysis" && topCostDrivers.length > 0 && <CostDrivers drivers={topCostDrivers} />}
    </div>
  );
}
