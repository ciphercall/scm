import { useState } from "react";
import { Bar } from "react-chartjs-2";
import { SectionCard, TabBar } from "./ui.jsx";
import { C, baseOpts, fmt, cell } from "./constants.js";

const BAR_COLORS = [
  C.skyBlue.s, C.teal.s, C.amber.s, C.violet.s,
  C.emerald.s, C.orange.s, C.rose.s, C.indigo.s,
];

/**
 * PerformanceChart
 *
 * @param {string} title
 * @param {object[]} items
 * @param {string} nameKey
 * @param {{label:string,value:string,formatter?:(v:number)=>string}[]} tabs
 * @param {{label:string,key:string,formatter?:(v:number)=>string}[]} columns  extra table columns after name
 */
export default function PerformanceChart({ title, items = [], nameKey, tabs = [], columns = [] }) {
  const [tab, setTab] = useState(tabs?.[0]?.value);
  const activeTab = tabs.find((t) => t.value === tab) ?? tabs[0];
  const formatter = activeTab?.formatter ?? fmt;

  if (!activeTab) {
    return (
      <SectionCard title={title}>
        <p className="py-6 text-center text-xs text-gray-400">No data available</p>
      </SectionCard>
    );
  }

  const dataValues = items.map((it) => it[activeTab.value] ?? 0);

  const chartData = {
    labels: items.map((it) => it[nameKey]),
    datasets: [
      {
        label: activeTab.label,
        data: dataValues,
        backgroundColor: items.map((_, i) => BAR_COLORS[i % BAR_COLORS.length]),
        borderRadius: 6,
        borderSkipped: false,
        barThickness: 28,
      },
    ],
  };

  const options = {
    ...baseOpts((v) => fmt(v)),
    indexAxis: "y",
    scales: {
      x: {
        grid: { color: "rgba(148,163,184,0.10)" },
        ticks: { color: "#94a3b8", font: { size: 10 }, callback: (v) => fmt(v) },
      },
      y: {
        grid: { display: false },
        ticks: { color: "#94a3b8", font: { size: 11 } },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        ...baseOpts().plugins.tooltip,
        callbacks: {
          label: (c) => ` ${c.dataset.label}: ${formatter(c.raw)}`,
        },
      },
    },
  };

  return (
    <SectionCard title={title}>
      <div className="mb-3 flex justify-end">
        <TabBar tabs={tabs} active={tab} onChange={setTab} />
      </div>

      <div className="mb-5 h-40">
        <Bar data={chartData} options={options} />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-xs">
          <thead>
            <tr className="border-b border-gray-100 dark:border-gray-800">
              <th className="py-1.5 text-left text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">
                Name
              </th>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className="py-1.5 text-right text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500"
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr
                key={it.vendorId ?? it.productId ?? it[nameKey]}
                className="border-b border-gray-50 transition-colors hover:bg-gray-50 dark:border-gray-800/60 dark:hover:bg-gray-800/40"
              >
                <td className="flex items-center gap-2 py-1.5 text-gray-700 dark:text-gray-300">
                  <span
                    className="h-2 w-2 flex-shrink-0 rounded-full"
                    style={{ background: BAR_COLORS[i % BAR_COLORS.length] }}
                  />
                  {it[nameKey]}
                </td>
                {columns.map((col) => (
                  <td key={col.key} className="py-1.5 text-right text-gray-600 dark:text-gray-300">
                    {(col.formatter ?? cell)(it[col.key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}
