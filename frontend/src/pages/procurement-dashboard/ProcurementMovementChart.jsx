import { Line } from "react-chartjs-2";
import { SectionCard, ChartLegend } from "./ui.jsx";
import { C, baseOpts, fmt, shortDate } from "./constants.js";

const LEGEND_ITEMS = [
  { label: "Product requests", color: C.skyBlue.s },
  { label: "RFQs", color: C.rose.s },
  { label: "Purchase orders", color: C.emerald.s },
];

const GRADIENTS = [
  "bg-gradient-to-br from-sky-500 to-blue-600",
  "bg-gradient-to-br from-violet-500 to-purple-600",
  "bg-gradient-to-br from-orange-400 to-amber-500",
  "bg-gradient-to-br from-rose-500 to-pink-600",
  "bg-gradient-to-br from-indigo-500 to-blue-700",
  "bg-gradient-to-br from-fuchsia-500 to-purple-700",
];

export default function ProcurementMovementChart({ cards = [], dailyChart = [] }) {
  const labels = dailyChart.map((d) => shortDate(d.date));

  const data = {
    labels,
    datasets: [
      {
        label: "Product requests",
        data: dailyChart.map((d) => d.productRequests.count),
        borderColor: C.skyBlue.s,
        backgroundColor: C.skyBlue.f,
        tension: 0.4,
        fill: true,
        pointRadius: 0,
        pointHoverRadius: 4,
        borderWidth: 2,
        borderDash: [6, 3],
      },
      {
        label: "RFQs",
        data: dailyChart.map((d) => d.rfqs.count),
        borderColor: C.rose.s,
        backgroundColor: C.rose.f,
        tension: 0.4,
        fill: true,
        pointRadius: 0,
        pointHoverRadius: 4,
        borderWidth: 2,
      },
      {
        label: "Purchase orders",
        data: dailyChart.map((d) => d.purchaseOrders.count),
        borderColor: C.emerald.s,
        backgroundColor: C.emerald.f,
        tension: 0.4,
        fill: true,
        pointRadius: 0,
        pointHoverRadius: 4,
        borderWidth: 2.5,
      },
    ],
  };

  const options = {
    ...baseOpts((v) => fmt(v)),
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        ...baseOpts().plugins.tooltip,
        callbacks: { label: (c) => ` ${c.dataset.label}: ${fmt(c.raw)}` },
      },
    },
  };

  return (
    <SectionCard>
      <div className="mb-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {cards.map((c, i) => (
          <div
            key={c.key}
            className={`rounded-lg px-1 py-2 text-center text-white shadow-sm ${GRADIENTS[i % GRADIENTS.length]}`}
          >
            <p className="mb-0.5 truncate text-[10px] text-white/80">{c.label}</p>
            <p className="text-sm font-bold">{fmt(c.value)}</p>
          </div>
        ))}
      </div>

      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        Procurement movement
      </h3>
      <ChartLegend items={LEGEND_ITEMS} />
      <div className="h-56">
        <Line data={data} options={options} />
      </div>
    </SectionCard>
  );
}
