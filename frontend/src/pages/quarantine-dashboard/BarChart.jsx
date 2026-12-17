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

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
);

export default function BarChart({ className, isPrinting = false }) {
  const [isDarkMode] = useDarkMode();

  const financeData = {
    tripBill: 2242424,
    projectExpense: 1054000,
    maintenanceCost: 2020440,
    tripCost: 2545464,
    fuelCost: 1120000,
    driverBill: 1227477,
    balance: 1986760,
  };

  const chartData = {
    labels: [
      "Supplier Bill",
      "Customer Bill",
      "Expense Cost",
      "Oil Cost",
      "Driver Bill",
      "Balance",
    ],
    datasets: [
      {
        label: "Taka (৳)",
        data: Object.values(financeData),
        backgroundColor: [
          "#3b82f6",
          "#a855f7",
          "#f59e0b",
          "#ef4444",
          "#10b981",
          "#14b8a6",
        ],
        borderRadius: 8,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: !isPrinting, // 🔥 important
    animation: !isPrinting, // 🔥 disable animation for print
    plugins: {
      legend: {
        position: "bottom",
        labels: { color: isDarkMode ? "#f3f4f6" : "#111827" },
      },
      title: {
        display: true,
        text: "Sales Financial Summary",
        color: isDarkMode ? "#f3f4f6" : "#111827",
        font: { size: 18, weight: "600" },
      },
      tooltip: {
        enabled: true,
        titleColor: isDarkMode ? "#f3f4f6" : "#111827",
        bodyColor: isDarkMode ? "#f3f4f6" : "#111827",
        backgroundColor: isDarkMode ? "#1f2937" : "#ffffff",
      },
    },
    scales: {
      x: {
        ticks: { color: isDarkMode ? "#f3f4f6" : "#111827" },
        grid: {
          color: isDarkMode ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)",
        },
      },
      y: {
        ticks: { color: isDarkMode ? "#f3f4f6" : "#111827" },
        grid: {
          color: isDarkMode ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)",
        },
      },
    },
  };

  return (
    <div className={clsx("flex w-full flex-col gap-6 p-6", className)}>
      {/* ✅ Force re-render of chart when dark mode changes */}
      <div className="rounded bg-transparent p-4">
        <Bar
          key={`${isDarkMode}-${isPrinting}`}
          data={chartData}
          options={chartOptions}
          height={isPrinting ? 400 : undefined} // 🔥 force height
        />
      </div>
    </div>
  );
}
