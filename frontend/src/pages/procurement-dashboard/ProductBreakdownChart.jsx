import { useCallback, useRef, useState } from "react";
import { Doughnut } from "react-chartjs-2";
import { SectionCard, DoughnutLegend } from "./ui.jsx";
import { C, PROD_COLOR_KEYS, cur, fmt, shortLabel } from "./constants.js";

/**
 * ProductBreakdownChart
 *
 * @param {object[]} items
 * @param {string} nameKey    field holding the display name
 * @param {string} valueKey   field driving segment size
 * @param {string} [qtyKey]   optional field shown in the tooltip afterLabel
 * @param {string} [title]
 * @param {(v:number)=>string} [valueFormatter] defaults to currency
 */
export default function ProductBreakdownChart({
  items = [],
  nameKey,
  valueKey,
  qtyKey,
  title = "Product breakdown",
  valueFormatter = cur,
}) {
  const doughnutRef = useRef(null);
  const [hiddenSegments, setHiddenSegments] = useState(new Set());

  const top = [...items]
    .filter((p) => (p[valueKey] ?? 0) > 0)
    .sort((a, b) => b[valueKey] - a[valueKey]);

  const solidColors = top.map((_, i) => C[PROD_COLOR_KEYS[i % PROD_COLOR_KEYS.length]].s);
  const fillColors = top.map((_, i) => C[PROD_COLOR_KEYS[i % PROD_COLOR_KEYS.length]].f);

  const data = {
    labels: top.map((p) => shortLabel(p[nameKey])),
    datasets: [
      {
        data: top.map((p) => p[valueKey]),
        backgroundColor: solidColors,
        hoverBackgroundColor: solidColors.map((c) => c + "dd"),
        borderColor: "#ffffff",
        hoverBorderColor: fillColors,
        borderWidth: 2,
        hoverBorderWidth: 3,
        hoverOffset: 6,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "62%",
    animation: { animateRotate: true, animateScale: true, duration: 500 },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "rgba(15,23,42,0.92)",
        titleColor: "#e2e8f0",
        bodyColor: "#cbd5e1",
        borderColor: "rgba(255,255,255,0.08)",
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          label: (c) => ` ${c.label}: ${valueFormatter(c.raw)}`,
          afterLabel: (c) => {
            if (!qtyKey) return "";
            const p = top[c.dataIndex];
            return p ? ` ${fmt(p[qtyKey])} units` : "";
          },
        },
      },
    },
  };

  const handleToggle = useCallback((index) => {
    const chart = doughnutRef.current;
    if (!chart) return;
    const meta = chart.getDatasetMeta(0);
    meta.data[index].hidden = !meta.data[index].hidden;
    chart.update();
    setHiddenSegments((prev) => {
      const next = new Set(prev);
      next.has(index) ? next.delete(index) : next.add(index);
      return next;
    });
  }, []);

  const legendItems = top.map((p, i) => ({
    label: shortLabel(p[nameKey]),
    color: solidColors[i],
  }));

  return (
    <SectionCard title={title}>
      <div className="h-56">
        <Doughnut ref={doughnutRef} data={data} options={options} />
      </div>
      <DoughnutLegend items={legendItems} hiddenSet={hiddenSegments} onToggle={handleToggle} />
    </SectionCard>
  );
}
