import { Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import useDarkMode from "@/hooks/useDarkMode.js";
import clsx from "clsx";
import { C, FUNNEL_COLOR_KEYS, fmt, cur } from "./constants.js";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

/**
 * stages: [{ key, label, count, value }] — order is preserved (this is a
 * workflow sequence, not a ranking), unlike the other composition charts.
 */
export default function SupplyChainFunnelChart({ stages = [], className, isPrinting = false }) {
  const [isDarkMode] = useDarkMode();
  const tickColor = isDarkMode ? "#f3f4f6" : "#111827";
  const gridColor = isDarkMode ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";

  const labels = stages.map((s) => s.label);
  const counts = stages.map((s) => s.count ?? 0);
  const values = stages.map((s) => s.value);
  const colors = stages.map((_, i) => C[FUNNEL_COLOR_KEYS[i % FUNNEL_COLOR_KEYS.length]].s);

  const chartData = {
    labels,
    datasets: [
      {
        label: "Count",
        data: counts,
        backgroundColor: colors,
        borderRadius: 6,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: !isPrinting,
    animation: !isPrinting,
    indexAxis: "y",
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: isDarkMode ? "#1f2937" : "#ffffff",
        titleColor: tickColor,
        bodyColor: tickColor,
        callbacks: {
          label: (ctx) => {
            const v = values[ctx.dataIndex];
            const base = `Count: ${fmt(ctx.parsed.x)}`;
            return v != null ? [base, `Value: ${cur(v)}`] : base;
          },
        },
      },
    },
    scales: {
      x: {
        ticks: { color: tickColor, callback: (v) => fmt(v) },
        grid: { color: gridColor },
      },
      y: {
        ticks: { color: tickColor, font: { size: 12 } },
        grid: { display: false },
      },
    },
  };

  return (
    <div className={clsx("w-full rounded p-2", className)}>
      <Bar
        key={`${isDarkMode}-${isPrinting}`}
        data={chartData}
        options={chartOptions}
        height={isPrinting ? 400 : undefined}
      />
    </div>
  );
}
