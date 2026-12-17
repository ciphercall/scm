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
import { C, PROD_COLOR_KEYS, fmt, titleCase } from "./constants.js";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

/**
 * Generic single-series bar chart for breakdown rows: [{ label, qty, value }]
 * `metric` chooses which field drives the bar height ("qty" | "value").
 */
export default function StockCompositionChart({
  data = [],
  metric = "value",
  title = "Breakdown",
  className,
  isPrinting = false,
}) {
  const [isDarkMode] = useDarkMode();
  const tickColor = isDarkMode ? "#f3f4f6" : "#111827";
  const gridColor = isDarkMode ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";

  const labels = data.map((row) => titleCase(row.label));
  const values = data.map((row) => row[metric] ?? 0);
  const colors = data.map((_, i) => C[PROD_COLOR_KEYS[i % PROD_COLOR_KEYS.length]].s);

  const chartData = {
    labels,
    datasets: [
      {
        label: metric === "qty" ? "Quantity" : "Value (৳)",
        data: values,
        backgroundColor: colors,
        borderRadius: 6,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: !isPrinting,
    animation: !isPrinting,
    plugins: {
      legend: { display: false },
      title: {
        display: true,
        text: title,
        color: tickColor,
        font: { size: 16, weight: "600" },
      },
      tooltip: {
        backgroundColor: isDarkMode ? "#1f2937" : "#ffffff",
        titleColor: tickColor,
        bodyColor: tickColor,
        callbacks: { label: (ctx) => fmt(ctx.parsed.y ?? ctx.parsed) },
      },
    },
    scales: {
      x: {
        ticks: { color: tickColor, maxRotation: 45, autoSkip: true },
        grid: { display: false },
      },
      y: {
        ticks: { color: tickColor, callback: (v) => fmt(v) },
        grid: { color: gridColor },
      },
    },
  };

  return (
    <div className={clsx("w-full rounded p-2", className)}>
      <Bar
        key={`${isDarkMode}-${isPrinting}-${metric}`}
        data={chartData}
        options={chartOptions}
        height={isPrinting ? 300 : undefined}
      />
    </div>
  );
}
