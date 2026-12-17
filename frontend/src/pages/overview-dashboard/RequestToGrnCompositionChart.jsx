import { Doughnut } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
} from "chart.js";
import useDarkMode from "@/hooks/useDarkMode.js";
import clsx from "clsx";
import { C, FUNNEL_COLOR_KEYS, fmt } from "./constants.js";
import { EmptyState } from "./ui.jsx";

ChartJS.register(ArcElement, Tooltip, Legend);

// The procurement half of the funnel: Product Request all the way through
// GRN being received. Same keys/order/colours as SupplyChainFunnelChart so
// a stage always means the same colour across both charts.
const REQUEST_TO_GRN_KEYS = ["productRequest", "requisition", "rfq", "quotation", "purchaseOrder", "grn"];

/**
 * stages: [{ key, label, count, value }] — the same array passed to
 * SupplyChainFunnelChart. This chart only plots the Request→GRN slice of it.
 */
export default function RequestToGrnCompositionChart({ stages = [], className }) {
  const [isDarkMode] = useDarkMode();
  const tickColor = isDarkMode ? "#f3f4f6" : "#111827";

  const filtered = REQUEST_TO_GRN_KEYS
    .map((key) => stages.find((s) => s.key === key))
    .filter(Boolean);

  const labels = filtered.map((s) => s.label);
  const counts = filtered.map((s) => s.count ?? 0);
  const colors = filtered.map((s) => {
    const idx = stages.findIndex((st) => st.key === s.key);
    return C[FUNNEL_COLOR_KEYS[idx % FUNNEL_COLOR_KEYS.length]].s;
  });

  const hasData = counts.some((c) => c > 0);

  if (!hasData) {
    return <EmptyState label="No request-to-GRN activity in this range" />;
  }

  const chartData = {
    labels,
    datasets: [
      {
        data: counts,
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
