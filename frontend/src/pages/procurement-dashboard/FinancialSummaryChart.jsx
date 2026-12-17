import { Bar } from "react-chartjs-2";
import { SectionCard } from "./ui.jsx";
import { C, baseOpts, fmt } from "./constants.js";

const smartFmt = (v) => {
  if (v == null) return "—";
  const abs = Math.abs(v);
  if (abs >= 1e6) return `৳${(v / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `৳${(v / 1e3).toFixed(1)}K`;
  return `৳${Math.round(v).toLocaleString()}`;
};

export default function FinancialSummaryChart({ financialSummary, title = "Financial summary", className = "lg:col-span-2" }) {
  const chartItems = financialSummary?.chart ?? [];

  const COLORS = [C.skyBlue.s, C.rose.s, C.emerald.s, C.teal.s, C.amber.s, C.violet.s];

  const data = {
    labels: chartItems.map((c) => c.label),
    datasets: [
      {
        label: "Amount",
        data: chartItems.map((c) => Math.abs(c.value)),
        backgroundColor: COLORS,
        borderColor: COLORS,
        borderWidth: 1,
        borderRadius: 6,
        borderSkipped: false,
      },
    ],
  };

  const options = {
    ...baseOpts((v) => fmt(v)),
    plugins: {
      legend: { display: false },
      tooltip: {
        ...baseOpts().plugins.tooltip,
        callbacks: {
          label: (c) => {
            const orig = chartItems[c.dataIndex]?.value ?? 0;
            return ` ${smartFmt(orig)}`;
          },
        },
      },
    },
  };

  return (
    <SectionCard title={title} className={className}>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1">
        {chartItems.map((item, i) => (
          <div key={item.label} className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 flex-shrink-0 rounded-sm"
              style={{ background: COLORS[i % COLORS.length] }}
            />
            <span className="text-[10px] text-gray-500 dark:text-gray-400">{item.label}</span>
            <span className="text-[10px] font-semibold text-gray-700 dark:text-gray-300">
              {smartFmt(item.value)}
            </span>
          </div>
        ))}
      </div>
      <div className="h-44">
        <Bar data={data} options={options} />
      </div>
    </SectionCard>
  );
}
