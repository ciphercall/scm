import { useState } from "react";
import { Bar } from "react-chartjs-2";
import { SectionCard, TabBar, ChartLegend } from "./ui.jsx";
import { C, baseOpts, fmt, shortDate } from "./constants.js";

const TABS = [
  { label: "Volume", value: "volume" },
  { label: "Value", value: "value" },
  { label: "RFQ/Quotation", value: "pipeline" },
];

function buildDatasets(tab, dailyChart) {
  const labels = dailyChart.map((d) => shortDate(d.date));

  if (tab === "volume")
    return {
      labels,
      datasets: [
        {
          label: "Product Requests",
          data: dailyChart.map((d) => d.productRequests.count),
          backgroundColor: C.skyBlue.s,
          borderRadius: 4,
          borderSkipped: false,
        },
        {
          label: "Requisitions",
          data: dailyChart.map((d) => d.requisitions.count),
          backgroundColor: C.emerald.f,
          borderColor: C.emerald.s,
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
        },
        {
          label: "Purchase Orders",
          data: dailyChart.map((d) => d.purchaseOrders.count),
          backgroundColor: C.violet.f,
          borderColor: C.violet.s,
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
        },
      ],
    };

  if (tab === "pipeline")
    return {
      labels,
      datasets: [
        {
          label: "RFQs",
          data: dailyChart.map((d) => d.rfqs.count),
          backgroundColor: C.rose.s,
          borderRadius: 4,
          borderSkipped: false,
        },
        {
          label: "Quotations",
          data: dailyChart.map((d) => d.quotations.count),
          backgroundColor: C.amber.f,
          borderColor: C.amber.s,
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
        },
      ],
    };

  return {
    labels,
    datasets: [
      {
        label: "Requisition Value (M৳)",
        data: dailyChart.map((d) => +(d.requisitions.amount / 1e6).toFixed(3)),
        backgroundColor: C.teal.s,
        borderRadius: 4,
        borderSkipped: false,
      },
      {
        label: "PO Value (M৳)",
        data: dailyChart.map((d) => +(d.purchaseOrders.amount / 1e6).toFixed(3)),
        backgroundColor: C.indigo.s,
        borderRadius: 4,
        borderSkipped: false,
      },
    ],
  };
}

const LEGEND = {
  volume: [
    { label: "Product requests", color: C.skyBlue.s },
    { label: "Requisitions", color: C.emerald.s },
    { label: "Purchase orders", color: C.violet.s },
  ],
  pipeline: [
    { label: "RFQs", color: C.rose.s },
    { label: "Quotations", color: C.amber.s },
  ],
  value: [
    { label: "Requisition value", color: C.teal.s },
    { label: "PO value", color: C.indigo.s },
  ],
};

export default function ProcurementDailyChart({ dailyChart = [] }) {
  const [tab, setTab] = useState("volume");
  const chartData = buildDatasets(tab, dailyChart);

  const options = {
    ...baseOpts((v) => fmt(v)),
    plugins: {
      legend: { display: false },
      tooltip: {
        ...baseOpts().plugins.tooltip,
        callbacks: {
          label: (c) => {
            if (tab === "value") return ` ${c.dataset.label}: ৳${c.raw}M`;
            return ` ${c.dataset.label}: ${fmt(c.raw)}`;
          },
        },
      },
    },
  };

  return (
    <SectionCard className="lg:col-span-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Daily procurement
        </h3>
        <TabBar tabs={TABS} active={tab} onChange={setTab} />
      </div>
      <ChartLegend items={LEGEND[tab]} />
      <div className="h-48">
        <Bar data={chartData} options={options} />
      </div>
    </SectionCard>
  );
}
