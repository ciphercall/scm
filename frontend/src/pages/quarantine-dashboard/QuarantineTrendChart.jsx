import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import useDarkMode from "@/hooks/useDarkMode.js";
import clsx from "clsx";
import { QUARANTINE_SERIES, shortDate, fmt } from "./constants.js";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
);

export default function QuarantineTrendChart({ data = [], className, isPrinting = false }) {
  const [isDarkMode] = useDarkMode();
  const tickColor = isDarkMode ? "#f3f4f6" : "#111827";
  const gridColor = isDarkMode ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";

  const labels = data.map((row) => shortDate(row.label));

  const chartData = {
    labels,
    datasets: QUARANTINE_SERIES.map((s) => ({
      label: s.label,
      data: data.map((row) => row[s.key] ?? 0),
      borderColor: s.color.s,
      backgroundColor: s.color.f,
      tension: 0.35,
      pointRadius: isPrinting ? 0 : 2,
      fill: false,
    })),
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: !isPrinting,
    animation: !isPrinting,
    plugins: {
      legend: {
        position: "bottom",
        labels: { color: tickColor, boxWidth: 10, font: { size: 11 } },
      },
      title: {
        display: true,
        text: "Recheck Disposition Trend",
        color: tickColor,
        font: { size: 16, weight: "600" },
      },
      tooltip: {
        backgroundColor: isDarkMode ? "#1f2937" : "#ffffff",
        titleColor: tickColor,
        bodyColor: tickColor,
        borderWidth: 1,
        callbacks: { label: (ctx) => `${ctx.dataset.label}: ${fmt(ctx.parsed.y)}` },
      },
    },
    scales: {
      x: {
        ticks: { color: tickColor, maxRotation: 45, autoSkip: true, maxTicksLimit: 16 },
        grid: { color: gridColor },
      },
      y: {
        ticks: { color: tickColor, callback: (v) => fmt(v) },
        grid: { color: gridColor },
      },
    },
  };

  return (
    <div className={clsx("w-full rounded p-2", className)}>
      <Line
        key={`${isDarkMode}-${isPrinting}`}
        data={chartData}
        options={chartOptions}
        height={isPrinting ? 400 : undefined}
      />
    </div>
  );
}
