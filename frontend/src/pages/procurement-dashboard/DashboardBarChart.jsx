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

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

/**
 * DashboardBarChart
 *
 * Same visual language as the existing BarChart.jsx (dark-mode aware axis/
 * legend/tooltip colors, rounded bars) but fully data-driven via props
 * instead of a hardcoded finance object, so it can be reused across both
 * the Procurement and Receiving & QC panels.
 *
 * @param {string}   [title]
 * @param {string[]} labels
 * @param {number[]} data
 * @param {string[]} [colors]      one color per bar
 * @param {boolean}  [horizontal]  renders as a horizontal ranking bar (indexAxis: 'y')
 * @param {string}   [seriesLabel]
 */
export default function DashboardBarChart({
  title,
  labels = [],
  data = [],
  colors,
  horizontal = false,
  seriesLabel = "Value",
  className,
  isPrinting = false,
}) {
  const [isDarkMode] = useDarkMode();

  const palette = colors?.length
    ? colors
    : ["#3b82f6", "#a855f7", "#f59e0b", "#ef4444", "#10b981", "#14b8a6", "#0ea5e9", "#f43f5e"];

  const chartData = {
    labels,
    datasets: [
      {
        label: seriesLabel,
        data,
        backgroundColor: labels.map((_, i) => palette[i % palette.length]),
        borderRadius: 8,
      },
    ],
  };

  const axisColor = isDarkMode ? "#f3f4f6" : "#111827";
  const gridColor = isDarkMode ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)";

  const chartOptions = {
    indexAxis: horizontal ? "y" : "x",
    responsive: true,
    maintainAspectRatio: !isPrinting,
    animation: !isPrinting,
    plugins: {
      legend: { display: false },
      title: title
        ? { display: true, text: title, color: axisColor, font: { size: 16, weight: "600" } }
        : { display: false },
      tooltip: {
        enabled: true,
        titleColor: axisColor,
        bodyColor: axisColor,
        backgroundColor: isDarkMode ? "#1f2937" : "#ffffff",
      },
    },
    scales: {
      x: { ticks: { color: axisColor }, grid: { color: gridColor } },
      y: { ticks: { color: axisColor }, grid: { color: gridColor } },
    },
  };

  return (
    <div className={clsx("w-full", className)}>
      <Bar key={`${isDarkMode}-${horizontal}`} data={chartData} options={chartOptions} />
    </div>
  );
}
