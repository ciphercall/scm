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

export default function PrintBarChart({ className, isPrinting = false }) {
  const [isDarkMode] = useDarkMode();

  const financeData = {
    tripBill: 2242424,
    projectExpense: 1054000,
    maintenanceCost: 2020440,
    tripCost: 2545464,
    fuelCost: 1120000,
    driverBill: 1227477,
    balance: 1986760,
    tripC: 2545464,
    fuelC: 1120000,
    driverB: 1227477,
    balanc: 1986760,
    balan: 198676,
  };

  const chartData = {
    labels: [
      "Jun",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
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
    maintainAspectRatio: !isPrinting,
    animation: true,
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          color: isPrinting
            ? "#000000" // 🔥 force black in print
            : isDarkMode
              ? "#f3f4f6"
              : "#111827",
        },
      },
      title: {
        display: true,
        text: "Sales Financial Summary",
        color: isPrinting ? "#000000" : isDarkMode ? "#f3f4f6" : "#111827",
        font: { size: 18, weight: "600" },
      },
    },
    scales: {
      x: {
        ticks: {
          color: isPrinting ? "#000000" : isDarkMode ? "#f3f4f6" : "#111827",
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
