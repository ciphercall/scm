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
import useDarkMode from "@/hooks/useDarkMode";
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

export default function LineChart({ className }) {
  const [isDarkMode] = useDarkMode();

  // 📅 Last 7 days labels
  const labels = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];

  const chartData = {
    labels,
    datasets: [
      {
        label: "Sales",
        data: [12000, 15000, 18000, 14000, 20000, 22000, 25000],
        borderColor: "#3b82f6",
        backgroundColor: "rgba(59,130,246,0.2)",
        tension: 0.4,
        pointRadius: 4,
      },
      {
        label: "Return",
        data: [2000, 3000, 2500, 1800, 4000, 3500, 3000],
        borderColor: "#ef4444",
        backgroundColor: "rgba(239,68,68,0.2)",
        tension: 0.4,
        pointRadius: 4,
      },
      {
        label: "Booking",
        data: [8000, 9000, 10000, 11000, 12000, 15000, 17000],
        borderColor: "#10b981",
        backgroundColor: "rgba(16,185,129,0.2)",
        tension: 0.4,
        pointRadius: 4,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          color: isDarkMode ? "#f3f4f6" : "#111827",
        },
      },
      title: {
        display: true,
        text: "Last 7 Days Sales Overview",
        color: isDarkMode ? "#f3f4f6" : "#111827",
        font: { size: 18, weight: "600" },
      },
      tooltip: {
        backgroundColor: isDarkMode ? "#1f2937" : "#ffffff",
        titleColor: isDarkMode ? "#f3f4f6" : "#111827",
        bodyColor: isDarkMode ? "#f3f4f6" : "#111827",
        borderWidth: 1,
      },
    },
    scales: {
      x: {
        ticks: {
          color: isDarkMode ? "#f3f4f6" : "#111827",
        },
        grid: {
          color: isDarkMode ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)",
        },
      },
      y: {
        ticks: {
          color: isDarkMode ? "#f3f4f6" : "#111827",
        },
        grid: {
          color: isDarkMode ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)",
        },
      },
    },
  };

  return (
    <div className={clsx("w-full rounded p-6", className)}>
      {/* 🔁 Force re-render on theme change */}
      <Line
        key={isDarkMode ? "dark" : "light"}
        data={chartData}
        options={chartOptions}
      />
    </div>
  );
}
