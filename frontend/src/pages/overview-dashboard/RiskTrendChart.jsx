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
import { C, fmt, cur } from "./constants.js";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

/**
 * Filled-area "flow" chart across the risk & exceptions metrics — same
 * visual language (gradient fill under a smoothed line) as a stacked
 * category chart. Single series, since each risk metric here is a current
 * snapshot value rather than a daily time series.
 */
export default function RiskTrendChart({ cards = [], className }) {
  const [isDarkMode] = useDarkMode();
  const tickColor = isDarkMode ? "#9ca3af" : "#6b7280";

  const labels = cards.map((c) => c.label);
  const values = cards.map((c) => Number(c.value) || 0);
  const isMoney = cards.map(
    (c) => c.key.toLowerCase().includes("value") || c.key.toLowerCase().includes("payable"),
  );

  const chartData = {
    labels,
    datasets: [
      {
        data: values,
        borderColor: C.rose.s,
        backgroundColor: C.rose.f,
        pointBackgroundColor: isDarkMode ? "#111827" : "#ffffff",
        pointBorderColor: C.rose.s,
        pointBorderWidth: 2,
        pointRadius: 4,
        pointHoverRadius: 5,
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
          label: (ctx) => (isMoney[ctx.dataIndex] ? cur(ctx.parsed.y) : fmt(ctx.parsed.y)),
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: tickColor, font: { size: 9 }, maxRotation: 40, autoSkip: false },
      },
      y: {
        grid: { color: isDarkMode ? "rgba(148,163,184,0.10)" : "rgba(0,0,0,0.06)" },
        ticks: { color: tickColor, font: { size: 9 }, callback: (v) => fmt(v) },
      },
    },
  };

  return (
    <div className={clsx("w-full rounded p-2", className)}>
      <Line key={isDarkMode} data={chartData} options={chartOptions} />
    </div>
  );
}
