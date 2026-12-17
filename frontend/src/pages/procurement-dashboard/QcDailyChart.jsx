import { useState } from "react";
import { Bar } from "react-chartjs-2";
import { SectionCard, TabBar, ChartLegend } from "./ui.jsx";
import { C, baseOpts, fmt, shortDate } from "./constants.js";

const TABS = [
  { label: "Received Qty", value: "qty" },
  { label: "QC Result", value: "qc" },
  { label: "Value", value: "value" },
];

function buildDatasets(tab, dailyChart) {
  const labels = dailyChart.map((d) => shortDate(d.date));

  if (tab === "qc")
    return {
      labels,
      datasets: [
        {
          label: "Passed",
          data: dailyChart.map((d) => d.qcInspection.passedQty),
          backgroundColor: C.emerald.s,
          borderRadius: 4,
          borderSkipped: false,
        },
        {
          label: "Failed",
          data: dailyChart.map((d) => d.qcInspection.failedQty),
          backgroundColor: C.rose.f,
          borderColor: C.rose.s,
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
        },
      ],
    };

  if (tab === "value")
    return {
      labels,
      datasets: [
        {
          label: "GRN Value (M৳)",
          data: dailyChart.map((d) => +(d.grn.grnValue / 1e6).toFixed(3)),
          backgroundColor: C.violet.s,
          borderRadius: 4,
          borderSkipped: false,
        },
        {
          label: "Invoice Value (M৳)",
          data: dailyChart.map((d) => +(d.supplierInvoice.amount / 1e6).toFixed(3)),
          backgroundColor: C.amber.s,
          borderRadius: 4,
          borderSkipped: false,
        },
      ],
    };

  return {
    labels,
    datasets: [
      {
        label: "Received Qty",
        data: dailyChart.map((d) => d.grn.receivedQty),
        backgroundColor: C.skyBlue.s,
        borderRadius: 4,
        borderSkipped: false,
      },
      {
        label: "Rejected Qty",
        data: dailyChart.map((d) => d.grn.rejectedQty),
        backgroundColor: C.rose.f,
        borderColor: C.rose.s,
        borderWidth: 1,
        borderRadius: 4,
        borderSkipped: false,
      },
    ],
  };
}

const LEGEND = {
  qty: [
    { label: "Received qty", color: C.skyBlue.s },
    { label: "Rejected qty", color: C.rose.s },
  ],
  qc: [
    { label: "Passed", color: C.emerald.s },
    { label: "Failed", color: C.rose.s },
  ],
  value: [
    { label: "GRN value", color: C.violet.s },
    { label: "Invoice value", color: C.amber.s },
  ],
};

export default function QcDailyChart({ dailyChart = [] }) {
  const [tab, setTab] = useState("qty");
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
          Daily receiving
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
