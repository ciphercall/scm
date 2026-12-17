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
} from "chart.js";
import useDarkMode from "@/hooks/useDarkMode.js";
import clsx from "clsx";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
);

export default function PrintLineChart({
  className,
  isPrinting = false,
  item,
}) {
  const [isDarkMode] = useDarkMode();

  console.log("item line", item);

  // Ensure item.month exists
  const months = item?.month || [];

  const chartData = {
    labels: months.map((m) => m.key), // All month names
    datasets: [
      {
        label: "Net Sale Amount",
        data: months.map(
          (m) => m.value.find((v) => v.label === "net_amount")?.qty || 0,
        ),
        borderColor: "#10b981",
        backgroundColor: "rgba(16, 185, 129, 0.2)",
        tension: 0.4,
        fill: true,
        pointRadius: 4,
        pointHoverRadius: 6,
      },
      {
        label: "Payment Amount",
        data: months.map(
          (m) => m.value.find((v) => v.label === "payment_amount")?.qty || 0,
        ),
        borderColor: "#fa9202",
        backgroundColor: "rgba(239, 68, 68, 0.2)",
        tension: 0.4,
        fill: true,
        pointRadius: 4,
        pointHoverRadius: 6,
      },
      {
        label: "Return Amount",
        data: months.map(
          (m) => m.value.find((v) => v.label === "return_amount")?.qty || 0,
        ),
        borderColor: "#B92800",
        backgroundColor: "rgba(239, 68, 68, 0.2)",
        tension: 0.4,
        fill: true,
        pointRadius: 4,
        pointHoverRadius: 6,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: true,
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          color: isPrinting ? "#000000" : isDarkMode ? "#f3f4f6" : "#111827",
        },
      },
      title: {
        display: true,
        text: "12+ Month Financial Trend",
        color: isPrinting ? "#000000" : isDarkMode ? "#f3f4f6" : "#111827",
        font: { size: 18, weight: "600" },
      },
    },
    scales: {
      x: {
        ticks: {
          color: isPrinting ? "#000000" : isDarkMode ? "#f3f4f6" : "#111827",
        },
        grid: {
          display: true,
        },
      },
      y: {
        ticks: {
          color: isPrinting ? "#000000" : isDarkMode ? "#f3f4f6" : "#111827",
        },
      },
    },
  };

  return (
    <div className={clsx("flex w-full flex-col gap-6", className)}>
      <div className="rounded bg-transparent p-4">
        <Line
          key={`${isDarkMode}-${isPrinting}`}
          data={chartData}
          options={chartOptions}
          height={isPrinting ? 500 : 550}
        />
      </div>
    </div>
  );
}
