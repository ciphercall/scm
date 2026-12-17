import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import useDarkMode from "@/hooks/useDarkMode.js";
import clsx from "clsx";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Title,
  Tooltip,
  Legend
);

const DEFAULT_COLORS = ["#3b82f6", "#ef4444", "#10b981", "#f59e0b", "#a855f7"];

/**
 * DashboardLineChart
 *
 * Same visual language as the existing LineChart.jsx, but data-driven:
 * pass any number of named series and it renders one line per series
 * (with area fill when `area` is true — used for the "Stock Movement"
 * style trend panels).
 *
 * @param {string}   [title]
 * @param {string[]} labels
 * @param {{label: string, data: number[], color?: string}[]} series
 * @param {boolean}  [area]
 */
export default function DashboardLineChart({
  title,
  labels = [],
  series = [],
  area = false,
  className,
}) {
  const [isDarkMode] = useDarkMode();

  const chartData = {
    labels,
    datasets: series.map((s, i) => {
      const color = s.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
      return {
        label: s.label,
        data: s.data,
        borderColor: color,
        backgroundColor: area ? `${color}33` : color,
        fill: area,
        tension: 0.4,
        pointRadius: area ? 0 : 3,
      };
    }),
  };

  const axisColor = isDarkMode ? "#f3f4f6" : "#111827";
  const gridColor = isDarkMode ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)";

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "bottom", labels: { color: axisColor } },
      title: title
        ? { display: true, text: title, color: axisColor, font: { size: 16, weight: "600" } }
        : { display: false },
      tooltip: {
        backgroundColor: isDarkMode ? "#1f2937" : "#ffffff",
        titleColor: axisColor,
        bodyColor: axisColor,
        borderWidth: 1,
      },
    },
    scales: {
      x: { ticks: { color: axisColor }, grid: { color: gridColor } },
      y: { ticks: { color: axisColor }, grid: { color: gridColor } },
    },
  };

  return (
    <div className={clsx("h-full w-full", className)}>
      <Line key={isDarkMode ? "dark" : "light"} data={chartData} options={chartOptions} />
    </div>
  );
}
