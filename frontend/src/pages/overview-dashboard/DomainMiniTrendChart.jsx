import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
} from "chart.js";
import useDarkMode from "@/hooks/useDarkMode.js";
import clsx from "clsx";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

/**
 * Small "flow" sparkline for a domain quick-link card — same visual
 * language as the Top Performers line charts (filled area under a smoothed
 * line, circular point markers). Plotted across that domain's own headline
 * stat values, normalized to 0–100 so mixed units (counts vs currency)
 * still read as a sensible shape; tooltips show the real formatted value.
 *
 * @param {string[]} labels - stat labels (x-axis)
 * @param {number[]} values - raw numeric values, same order as labels
 * @param {string[]} formatted - pre-formatted display strings for tooltips, same order
 * @param {{s:string,f:string}} color - stroke/fill colour pair from constants.js `C`
 */
export default function DomainMiniTrendChart({ labels = [], values = [], formatted = [], color, className }) {
  const [isDarkMode] = useDarkMode();
  const tickColor = isDarkMode ? "#9ca3af" : "#6b7280";

  const stroke = color?.s ?? "#2563EB";
  const fillColor = color?.f ?? "rgba(37,99,235,0.13)";

  const max = Math.max(...values, 0) || 1;
  const normalized = values.map((v) => (Number(v) / max) * 100);

  const chartData = {
    labels,
    datasets: [
      {
        data: normalized,
        borderColor: stroke,
        backgroundColor: fillColor,
        pointBackgroundColor: isDarkMode ? "#111827" : "#ffffff",
        pointBorderColor: stroke,
        pointBorderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 4,
        tension: 0.35,
        fill: true,
        borderWidth: 2,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: isDarkMode ? "#1f2937" : "#ffffff",
        titleColor: tickColor,
        bodyColor: tickColor,
        callbacks: {
          label: (ctx) => formatted[ctx.dataIndex] ?? String(values[ctx.dataIndex] ?? ""),
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: tickColor, font: { size: 8 }, maxRotation: 0, autoSkip: false },
      },
      y: { display: false, min: 0, max: 110 },
    },
  };

  return (
    <div className={clsx("w-full", className)}>
      <Line key={isDarkMode} data={chartData} options={chartOptions} />
    </div>
  );
}
