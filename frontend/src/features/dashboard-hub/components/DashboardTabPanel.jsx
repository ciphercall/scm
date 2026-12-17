import React, { useCallback, useMemo } from "react";
import DashboardSection from "./DashboardSection";
import { DashboardGradientCardGrid } from "./DashboardGradientCard";
import DashboardChartCard from "./DashboardChartCard";
import DashboardTableCard from "./DashboardTableCard";
import useDashboardSection from "../hooks/useDashboardSection";
import { TAB_LAYOUTS } from "../config/tabLayouts";
import { buildDashboardTableColumns } from "../utils/tableColumns";

function SectionBlock({ tab, layout, sectionMeta }) {
  const permission = sectionMeta?.permission;
  const fetcher = useCallback(
    async (service, tabKey, range) => {
      if (layout.type === "summary") {
        return service.getSummaryCards(tabKey, range);
      }
      if (layout.type === "chart") {
        return service.getChart(tabKey, layout.chartKey, range);
      }
      return service.getTable(tabKey, layout.tableKey, range);
    },
    [layout],
  );

  const { data, loading, error } = useDashboardSection({
    tab,
    sectionKey: layout.sectionKey,
    fetcher,
    enabled: Boolean(permission),
  });

  const isEmpty =
    layout.type === "summary"
      ? !(data?.cards || []).length
      : layout.type === "chart"
        ? !chartPayloadHasData(data)
        : !(data?.rows || []).length;

  return (
    <DashboardSection
      permission={permission}
      loading={loading}
      error={error}
      empty={isEmpty ? "No data for this period." : ""}
      className={layout.type === "summary" ? "" : "min-h-[200px]"}
    >
      {layout.type === "summary" ? <DashboardGradientCardGrid cards={data?.cards} /> : null}
      {layout.type === "chart" ? <DashboardChartCard title={layout.title} payload={data} /> : null}
      {layout.type === "table" ? (
        <DashboardTableCard
          title={layout.title}
          rows={data?.rows}
          columns={buildDashboardTableColumns(data?.columns, data?.rows)}
          tableKey={`dashboard-hub-${tab}-${layout.sectionKey}`}
        />
      ) : null}
    </DashboardSection>
  );
}

function chartPayloadHasData(data) {
  if (!data) {
    return false;
  }

  if ((data.categories || []).length > 0) {
    return true;
  }

  const series = data.series || [];
  if (series.some((entry) => Array.isArray(entry?.data) && entry.data.length > 0)) {
    return true;
  }

  if (series.some((entry) => entry?.value !== undefined && entry?.value !== null)) {
    return true;
  }

  if (Array.isArray(data.labels) && data.labels.length > 0) {
    return true;
  }

  return series.length > 0;
}

export default function DashboardTabPanel({ tab, sections = [] }) {
  const layouts = TAB_LAYOUTS[tab] || [];
  const sectionMap = useMemo(
    () => Object.fromEntries((sections || []).map((section) => [section.key, section])),
    [sections],
  );

  const visibleLayouts = layouts.filter((layout) => sectionMap[layout.sectionKey]);

  if (!visibleLayouts.length) {
    return <p className="text-sm text-slate-500 dark:text-slate-300">No dashboard sections are available for this tab.</p>;
  }

  return (
    <div className="space-y-6">
      {visibleLayouts.map((layout) => (
        <SectionBlock
          key={`${tab}-${layout.sectionKey}`}
          tab={tab}
          layout={layout}
          sectionMeta={sectionMap[layout.sectionKey]}
        />
      ))}
    </div>
  );
}
