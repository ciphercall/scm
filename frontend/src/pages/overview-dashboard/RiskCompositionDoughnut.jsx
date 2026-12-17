import { Doughnut } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
} from "chart.js";
import useDarkMode from "@/hooks/useDarkMode.js";
import clsx from "clsx";
import { C, PROD_COLOR_KEYS, fmt } from "./constants.js";
import { EmptyState } from "./ui.jsx";

ChartJS.register(ArcElement, Tooltip, Legend);

/**
 * Doughnut breakdown of the active (non-zero) risk & exceptions metrics —
 * companion to RiskTrendChart, sits beside it in the Risk & Exceptions card.
 */
export default function RiskCompositionDoughnut({ cards = [], className }) {
  const [isDarkMode] = useDarkMode();
  const tickColor = isDarkMode ? "#f3f4f6" : "#111827";

  const withValue = cards.filter((c) => Number(c.value) > 0);

  if (withValue.length === 0) {
    return <EmptyState label="No active risk items in this range" />;
  }

  const labels = withValue.map((c) => c.label);
  const values = withValue.map((c) => Number(c.value));
  const colors = withValue.map((_, i) => C[PROD_COLOR_KEYS[i % PROD_COLOR_KEYS.length]].s);

  const chartData = {
    labels,
    datasets: [
      {
        data: values,
        backgroundColor: colors,
        borderColor: isDarkMode ? "#111827" : "#ffffff",
        borderWidth: 2,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "62%",
    plugins: {
      legend: {
        position: "bottom",
        labels: { color: tickColor, boxWidth: 10, font: { size: 10 }, padding: 10 },
      },
      tooltip: {
        backgroundColor: isDarkMode ? "#1f2937" : "#ffffff",
        titleColor: tickColor,
        bodyColor: tickColor,
        callbacks: {
          label: (ctx) => `${ctx.label}: ${fmt(ctx.parsed)}`,
        },
      },
    },
  };

  return (
    <div className={clsx("w-full rounded p-2", className)}>
      <Doughnut key={isDarkMode} data={chartData} options={chartOptions} />
    </div>
  );
}
