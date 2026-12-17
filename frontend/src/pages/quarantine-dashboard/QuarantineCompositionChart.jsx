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
import { DECISION_COLOR, fmt, titleCase } from "./constants.js";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

/**
 * data: [{ label: "released", value: 120 }, ...]
 */
export default function QuarantineCompositionChart({ data = [], title = "", className, isPrinting = false }) {
  const [isDarkMode] = useDarkMode();
  const tickColor = isDarkMode ? "#f3f4f6" : "#111827";
  const gridColor = isDarkMode ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";

  const labels = data.map((row) => titleCase(row.label));
  const values = data.map((row) => row.value ?? 0);
  const vColors = data.map((row) => (DECISION_COLOR[row.label]?.s) ?? "#0c66b9");
  const colors = data.map((row) => (DECISION_COLOR[row.label]?.s) ?? "#1b4279");

  const chartData = {
    labels,
    datasets: [{ label: "Quantity", data: values, backgroundColor: vColors, borderColor: colors , borderRadius: 8 }],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: !isPrinting,
    animation: !isPrinting,
    indexAxis: "y",
    plugins: {
      legend: { display: false },
      title: title
        ? { display: true, text: title, color: tickColor, font: { size: 16, weight: "600" } }
        : { display: false },
      tooltip: {
        backgroundColor: isDarkMode ? "#1f2937" : "#ffffff",
        titleColor: tickColor,
        bodyColor: tickColor,
        callbacks: { label: (ctx) => fmt(ctx.parsed.x ?? ctx.parsed) },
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
        height={isPrinting ? 300 : undefined}
      />
    </div>
  );
}
