import React from "react";
import { Pie } from "react-chartjs-2";
import { Chart as ChartJS, ArcElement, Tooltip, Legend, Title } from "chart.js";
import clsx from "clsx";

ChartJS.register(ArcElement, Tooltip, Legend, Title);

export default function PrintPieChart({ title = false, className, item, key }) {
  // Step 1: Flatten month data
  const formatted = item?.month.map((item) => {
    const merged = {};
    item.value.forEach((v) => {
      merged[v.label] = v.qty;
    });
    return merged;
  });

  // Step 2: Calculate totals
  const totals =
    formatted?.reduce((acc, curr) => {
      Object.keys(curr).forEach((key) => {
        acc[key] = (acc[key] || 0) + curr[key];
      });
      return acc;
    }, {}) || {};

  // Step 3: Convert totals to {name, value, color} array
  let data = Object.entries(totals).map(([key, value]) => {
    let color = "#3b82f6"; // default color
    switch (key.toLowerCase()) {
      case "production_qty":
        color = "#f59e0b";
        break;
      case "net_qty":
        color = "#3b82f6";
        break;
      case "sale_qty":
        color = "#a855f7";
        break;
      case "return_qty":
        color = "#ef4444";
        break;
      default:
        color = "#10b981";
    }
    return {
      name: key.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase()),
      value,
      color,
    };
  });

  // Step 4: Limit to 4 items
  if (data.length > 4) data = data.slice(0, 4);

  const chartData = {
    labels: data.map((x) => x.name),
    datasets: [
      {
        label: "Qty",
        data: data.map((x) => x.value),
        backgroundColor: data.map((x) => x.color),
        borderColor: "#1f2937",
        borderWidth: 2,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: {
        position: "bottom",
        labels: { color: "#111827" },
        display: title,
      },
      title: {
        display: title,
        text: title ? title + " Summary" : "",
        color: "#111827",
        font: { size: 18, weight: "600" },
      },
      tooltip: {
        titleColor: "#111827",
        bodyColor: "#111827",
        backgroundColor: "#ffffff",
      },
    },
  };

  return (
    <div className={clsx("rounded bg-transparent", className)}>
      <Pie data={chartData} options={chartOptions} />
    </div>
  );
}
