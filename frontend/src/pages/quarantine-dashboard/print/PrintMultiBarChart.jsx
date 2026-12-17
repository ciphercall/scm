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

const demo = {
  labels: [
    "Jan",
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
      label: "Trip Cost",
      data: [
        12000, 19000, 30000, 25000, 22000, 27000, 24000, 26000, 28000, 21000,
        23000, 29000,
      ],
      backgroundColor: "#f6a600",
      borderRadius: 6,
    },
    {
      label: "Fuel Cost",
      data: [
        8000, 12000, 15000, 14000, 11000, 13000, 12500, 13500, 15000, 12000,
        10000, 16000,
      ],
      backgroundColor: "#b90009",
      borderRadius: 6,
    },
    {
      label: "Driver Bill",
      data: [
        5000, 7000, 9000, 8500, 7500, 9500, 8000, 8200, 8800, 7600, 7900, 9100,
      ],
      backgroundColor: "#2df500",
      borderRadius: 6,
    },
  ],
};

export default function PrintMultiBarChart({
  className,
  isPrinting = false,
  item,
}) {
  const [isDarkMode] = useDarkMode();

  const selectedLabels = ["payment_amount", "net_amount", "return_amount"];
  const colors = {
    payment_amount: "#2df500", // green
    net_amount: "#f5a142", // orange
    return_amount: "#f54242", // red
  };

  const labels = item?.month?.map((m) => m.key) || [];

  const datasets = selectedLabels.map((lbl) => ({
    label: lbl,
    data:
      item?.month?.map((m) => {
        const found = m.value.find((v) => v.label === lbl);
        return found ? found.qty : 0;
      }) || [],
    backgroundColor: colors[lbl],
    borderRadius: 6,
  }));

  const chartData = {
    labels: labels || demo?.labels,
    datasets: datasets || demo?.datasets,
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
        grid: {
          display: false,
        },
      },
      y: {
        ticks: {
          color: isPrinting ? "#000000" : isDarkMode ? "#f3f4f6" : "#111827",
        },
        grid: {
          color: isPrinting ? "#d1d5db" : isDarkMode ? "#374151" : "#e5e7eb",
        },
      },
    },
  };

  return (
    <div className={clsx("flex w-full flex-col gap-6", className)}>
      <div className="rounded bg-transparent p-4">
        <Bar
          key={`${isDarkMode}-${isPrinting}`}
          data={chartData}
          options={chartOptions}
          height={isPrinting ? 500 : 550}
        />
      </div>
    </div>
  );
}
