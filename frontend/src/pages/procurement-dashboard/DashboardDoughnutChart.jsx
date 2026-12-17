import { Doughnut } from "react-chartjs-2";
import { Chart as ChartJS, ArcElement, Tooltip, Legend, Title } from "chart.js";
import useDarkMode from "@/hooks/useDarkMode.js";
import clsx from "clsx";

ChartJS.register(ArcElement, Tooltip, Legend, Title);

const DEFAULT_COLORS = ["#3b82f6", "#a855f7", "#f59e0b", "#ef4444", "#10b981", "#14b8a6", "#ec4899"];

/**
 * DashboardDoughnutChart — matches BarChart.jsx/LineChart.jsx conventions.
 *
 * @param {string[]} labels
 * @param {number[]} data
 * @param {string} [title]
 * @param {string} [className]
 */
export default function DashboardDoughnutChart({ labels = [], data = [], title = "", className }) {
  const [isDarkMode] = useDarkMode();

  const chartData = {
    labels,
    datasets: [
      {
        data,
        backgroundColor: DEFAULT_COLORS,
        borderWidth: 0,
        hoverOffset: 6,
      },
    ],
  };

  const axisColor = isDarkMode ? "#f3f4f6" : "#111827";

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "65%",
    plugins: {
      legend: { position: "bottom", labels: { color: axisColor, boxWidth: 10 } },
      title: title
        ? { display: true, text: title, color: axisColor, font: { size: 16, weight: "600" } }
        : { display: false },
      tooltip: {
        backgroundColor: isDarkMode ? "#1f2937" : "#ffffff",
        titleColor: axisColor,
        bodyColor: axisColor,
      },
    },
  };

  return (
    <div className={clsx("h-64 w-full", className)}>
      <Doughnut key={isDarkMode ? "dark" : "light"} data={chartData} options={chartOptions} />
    </div>
  );
}
