import { Bar } from "react-chartjs-2";
import { SectionCard } from "./ui.jsx";
import { C, baseOpts, fmt, cur } from "./constants.js";

const BAR_COLORS = [
  C.skyBlue.s,
  C.emerald.s,
  C.amber.s,
  C.violet.s,
  C.teal.s,
  C.orange.s,
  C.rose.s,
  C.indigo.s,
  C.fuchsia.s,
  C.lime.s,
];

function buildChartData(items, nameKey, valueKey) {
  const top = [...items]
    .sort((a, b) => (b[valueKey] ?? 0) - (a[valueKey] ?? 0))
    .slice(0, 10);

  return {
    labels: top.map((item) => item[nameKey]),
    datasets: [
      {
        label: "Order Amount",
        data: top.map((item) => item[valueKey] ?? 0),
        backgroundColor: top.map((_, i) => BAR_COLORS[i % BAR_COLORS.length]),
        borderRadius: 5,
        borderSkipped: false,
        barThickness: 14,
      },
    ],
  };
}

const chartOptions = {
  ...baseOpts((v) => fmt(v)),
  indexAxis: "y",
  scales: {
    x: {
      grid: { color: "rgba(148,163,184,0.10)" },
      ticks: { color: "#94a3b8", font: { size: 10 }, callback: (v) => fmt(v) },
    },
    y: {
      grid: { display: false },
      ticks: { color: "#94a3b8", font: { size: 10 } },
    },
  },
  plugins: {
    legend: { display: false },
    tooltip: {
      ...baseOpts().plugins.tooltip,
      callbacks: { label: (c) => ` ${cur(c.raw)}` },
    },
  },
};

function TopChart({ title, items, nameKey, valueKey }) {
  const data = buildChartData(items, nameKey, valueKey);
  const height = Math.max(180, data.labels.length * 28);

  return (
    <div>
      <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {title}
      </h4>
      {data.labels.length > 0 ? (
        <div style={{ height: `${height}px` }}>
          <Bar data={data} options={chartOptions} />
        </div>
      ) : (
        <p className="py-8 text-center text-xs text-gray-400">No data</p>
      )}
    </div>
  );
}

export default function RecentActivitiesChart({ last10Payments, last10Sales }) {
  return (
    <SectionCard title="Recent Activities" className="lg:col-span-3">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <TopChart
          title="Last Some Payments (by amount)"
          items={last10Payments}
          nameKey="bankName"
          valueKey="amount"
        />
        <TopChart
          title="Last Some Sales (by amount)"
          items={last10Sales}
          nameKey="dealerName"
          valueKey="amount"
        />
      </div>
    </SectionCard>
  );
}
