import React, { useMemo } from "react";
import Chart from "react-apexcharts";
import useDarkMode from "@/hooks/useDarkMode";

function normalizeHubChartPayload(payload) {
  if (!payload) {
    return { chartType: "bar", series: [] };
  }

  if (payload.chartType || (payload.series?.[0]?.name && payload.series?.[0]?.value !== undefined)) {
    return { chartType: payload.chartType || "bar", series: payload.series || [] };
  }

  if (payload.labels && Array.isArray(payload.series) && typeof payload.series[0] === "number") {
    return {
      chartType: payload.type === "donut" ? "donut" : "polarArea",
      series: payload.labels.map((label, index) => ({ name: label, value: payload.series[index] ?? 0 })),
    };
  }

  if (payload.categories && Array.isArray(payload.series?.[0]?.data)) {
    const categories = payload.categories;
    const values = payload.series[0]?.data || [];
    if (payload.type === "line" || payload.type === "area") {
      return {
        chartType: payload.type === "area" ? "area" : "line",
        series: [{
          name: payload.series[0]?.name || "Series",
          data: categories.map((category, index) => ({ x: category, y: values[index] ?? 0 })),
        }],
      };
    }

    return {
      chartType: "bar",
      series: categories.map((category, index) => ({ name: category, value: values[index] ?? 0 })),
    };
  }

  return { chartType: payload.type || "bar", series: [] };
}

export default function DashboardChartCard({ title, payload, height = 320, loading, error }) {
  const [isDark] = useDarkMode();
  const normalized = useMemo(() => normalizeHubChartPayload(payload), [payload]);
  const chartType = normalized.chartType || "bar";
  const series = normalized.series || [];

  const { options, chartSeries } = useMemo(() => {
    if (loading || error) {
      return { options: null, chartSeries: null };
    }

    if (chartType === "line" || chartType === "area") {
      const lineSeries = series[0]?.data ? series : [{ name: "Series", data: series }];
      return {
        chartSeries: lineSeries.map((entry) => ({
          name: entry.name,
          data: (entry.data || []).map((point) => point.y ?? point.value ?? 0),
        })),
        options: {
          chart: { toolbar: { show: false }, background: "transparent" },
          stroke: { curve: "smooth", width: 3 },
          fill: chartType === "area" ? { type: "gradient", gradient: { opacityFrom: 0.45, opacityTo: 0.05 } } : undefined,
          xaxis: {
            categories: (lineSeries[0]?.data || []).map((point) => point.x ?? point.label ?? ""),
            labels: { style: { colors: isDark ? "#94a3b8" : "#64748b" } },
          },
          yaxis: { labels: { style: { colors: isDark ? "#94a3b8" : "#64748b" } } },
          theme: { mode: isDark ? "dark" : "light" },
          colors: ["#38bdf8", "#34d399", "#fbbf24"],
        },
      };
    }

    if (chartType === "donut" || chartType === "polarArea") {
      return {
        chartSeries: series.map((entry) => Number(entry.value || 0)),
        options: {
          chart: { toolbar: { show: false }, background: "transparent" },
          labels: series.map((entry) => entry.name),
          legend: { position: "bottom", labels: { colors: isDark ? "#cbd5e1" : "#475569" } },
          theme: { mode: isDark ? "dark" : "light" },
          colors: ["#38bdf8", "#a78bfa", "#34d399", "#fbbf24", "#fb7185", "#22d3ee"],
        },
      };
    }

    return {
      chartSeries: [{ name: title || "Value", data: series.map((entry) => Number(entry.value || 0)) }],
      options: {
        chart: { toolbar: { show: false }, background: "transparent" },
        plotOptions: { bar: { borderRadius: 8, columnWidth: "48%" } },
        xaxis: {
          categories: series.map((entry) => entry.name),
          labels: { style: { colors: isDark ? "#94a3b8" : "#64748b" } },
        },
        yaxis: { labels: { style: { colors: isDark ? "#94a3b8" : "#64748b" } } },
        dataLabels: { enabled: false },
        theme: { mode: isDark ? "dark" : "light" },
        colors: ["#38bdf8", "#a78bfa", "#34d399", "#fbbf24", "#fb7185"],
      },
    };
  }, [chartType, series, isDark, title, loading, error]);

  if (loading) {
    return (
      <div className="flex h-[280px] items-center justify-center rounded-2xl border border-slate-700/60 bg-slate-900/40 text-sm text-slate-400">
        Loading chart…
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-[280px] items-center justify-center rounded-2xl border border-rose-500/30 bg-slate-900/40 text-sm text-rose-300">
        {error}
      </div>
    );
  }

  if (!series.length) {
    return (
      <div className="flex h-[280px] items-center justify-center rounded-2xl border border-slate-700/60 bg-slate-900/40 text-sm text-slate-400">
        No chart data for this period.
      </div>
    );
  }

  const apexType =
    chartType === "polarArea"
      ? "polarArea"
      : chartType === "donut"
        ? "donut"
        : chartType === "line" || chartType === "area"
          ? chartType
          : "bar";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700/60 dark:bg-slate-900/50">
      {title && <h3 className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-300">{title}</h3>}
      <Chart options={options} series={chartSeries} type={apexType} height={height} />
    </div>
  );
}
