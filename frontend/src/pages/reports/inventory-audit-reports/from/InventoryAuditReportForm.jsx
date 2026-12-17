import React, { useCallback, useMemo } from "react";
import InventoryTabbedReportForm from "./InventoryTabbedReportForm";
import InventoryAuditReportService from "@/services/InventoryAuditReportService";
import { useGlobalData } from "@/context/GlobalDataContext";
import {
  INVENTORY_AUDIT_REPORT_CONFIG,
  emptyInventoryFilters,
  INVENTORY_GROUPS,
} from "../config";
import InventoryReportCharts from "../charts/InventoryReportCharts";
const service = new InventoryAuditReportService();
export default function InventoryAuditReportForm({ activeTab, group }) {
  const global = useGlobalData();
  const selectorTypes = useMemo(
    () => [
      "companies",
      "products",
      "sectors",
      "categories",
      "subCategories",
      "unit",
    ],
    [],
  );
  const getReport = useCallback(
    async (tab, filters) => {
      const report = await service.getReport(tab, { ...filters, group });
      const names = (list) =>
        new Map(
          (list || []).map((x) => [String(x.value ?? x.id), x.label ?? x.name]),
        );
      const sectors = names(global.sectorData),
        companies = names(global.companiesData),
        units = names(global.unitData),
        categories = names(global.categoryData);
      return {
        ...report,
        rows: report.rows.map((r) => ({
          ...r,
          sectorName: sectors.get(String(r.sectorId)),
          companyName: companies.get(String(r.companyId)),
          uomName:
            units.get(String(r.unitId)) || `UOM #${r.unitId ?? "unknown"}`,
        })),
        summary: {
          ...report.summary,
          charts: (report.summary?.charts || []).map((c) =>
            ["category", "sector"].includes(c.key)
              ? {
                  ...c,
                  data: c.data.map((r) => ({
                    ...r,
                    label:
                      (c.key === "category" ? categories : sectors).get(
                        String(r.label),
                      ) || `#${r.label}`,
                  })),
                }
              : c,
          ),
          totals: {
            ...report.summary?.totals,
            byUnit: (report.summary?.totals?.byUnit || []).map((r) => ({
              ...r,
              uomName:
                units.get(String(r.unitId)) || `UOM #${r.unitId ?? "unknown"}`,
            })),
          },
        },
      };
    },
    [
      group,
      global.sectorData,
      global.companiesData,
      global.unitData,
      global.categoryData,
    ],
  );
  return (
    <InventoryTabbedReportForm
      key={`${group}:${activeTab}`}
      activeTab={activeTab}
      inventoryGroupLabel={
        INVENTORY_GROUPS.find((g) => g.value === group)?.label
      }
      reportConfig={INVENTORY_AUDIT_REPORT_CONFIG}
      emptyFiltersForTab={emptyInventoryFilters}
      reportService={service}
      getReport={getReport}
      selectorTypes={selectorTypes}
      renderAnalytics={({ summary, mode, printMode }) => (
        <InventoryReportCharts
          summary={summary}
          mode={mode}
          printMode={printMode}
        />
      )}
    />
  );
}
