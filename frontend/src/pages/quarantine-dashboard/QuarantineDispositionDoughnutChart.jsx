import { Doughnut } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import useDarkMode from "@/hooks/useDarkMode.js";
import clsx from "clsx";
import { DECISION_COLOR, fmt, titleCase } from "./constants.js";

ChartJS.register(ArcElement, Title, Tooltip, Legend);

// Fallback palette for any decision label DECISION_COLOR doesn't define yet
// (e.g. "pending" isn't a real disposition decision, so it likely has no
// entry there). Keeps slices visually distinct instead of every undefined
// key collapsing to the same default blue.
const FALLBACK_COLOR = {
  released: "#16a34a",
  rejected: "#dc2626",
  scrapped: "#6b7280",
  repaired: "#7c3aed",
  pending: "#f59e0b",
};
const DEFAULT_PALETTE = ["#0c66b9", "#16a34a", "#dc2626", "#7c3aed", "#f59e0b", "#6b7280", "#0891b2"];

/**
 * data: [{ label: "released", value: 120 }, ...]
 * Same data shape as QuarantineCompositionChart, rendered as a doughnut
 * instead of a horizontal bar — used for the Disposition Status panel.
 */
export default function QuarantineDispositionDoughnutChart({
  data = [],
  title = "",
  className,
  isPrinting = false,
}) {
  const [isDarkMode] = useDarkMode();
  const tickColor = isDarkMode ? "#f3f4f6" : "#111827";
  const borderColor = isDarkMode ? "#111827" : "#ffffff";

  const labels = data.map((row) => titleCase(row.label));
  const values = data.map((row) => row.value ?? 0);
  const colors = data.map(
    (row, i) => DECISION_COLOR[row.label]?.s ?? FALLBACK_COLOR[row.label] ?? DEFAULT_PALETTE[i % DEFAULT_PALETTE.length],
  );

  const total = values.reduce((sum, v) => sum + v, 0);

  const chartData = {
    labels,
    datasets: [
      {
        label: "Quantity",
        data: values,
        backgroundColor: colors,
        borderColor,
        borderWidth: 2,
        hoverOffset: 6,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: !isPrinting,
    animation: !isPrinting,
    cutout: "62%",
    plugins: {
      legend: {
        display: true,
        position: "bottom",
        labels: {
          color: tickColor,
          boxWidth: 10,
          boxHeight: 10,
          padding: 12,
          font: { size: 11 },
        },
      },
      title: title
        ? { display: true, text: title, color: tickColor, font: { size: 16, weight: "600" } }
        : { display: false },
      tooltip: {
        backgroundColor: isDarkMode ? "#1f2937" : "#ffffff",
        titleColor: tickColor,
        bodyColor: tickColor,
        callbacks: {
          label: (ctx) => {
            const value = ctx.parsed ?? 0;
            const pct = total > 0 ? ((value / total) * 100).toFixed(1) : "0.0";
            return ` ${ctx.label}: ${fmt(value)} (${pct}%)`;
          },
        },
      },
    },
  };

  return (
    <div className={clsx("relative flex w-full flex-col items-center justify-center rounded p-2", className)}>
      {total > 0 && (
        <div className="pointer-events-none absolute top-[42%] -translate-y-1/2 text-center">
          <div className="text-lg font-bold" style={{ color: tickColor }}>
            {fmt(total)}
          </div>
          <div className="text-[10px] uppercase tracking-wide text-gray-400">Total</div>
        </div>
      )}
      <Doughnut
        key={`${isDarkMode}-${isPrinting}`}
        data={chartData}
        options={chartOptions}
        height={isPrinting ? 300 : undefined}
      />
    </div>
  );
}
