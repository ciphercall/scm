import React, { useCallback, useMemo } from "react";
import ScmTabbedPdfReportForm from "@/components/reports/ScmTabbedPdfReportForm";
import InventoryReportService from "@/services/InventoryReportService";
import {
  INVENTORY_REPORT_CONFIG,
  emptyInventoryFilters,
} from "@/pages/reports/config";

const reportService = new InventoryReportService();

export default function InventoryReportForm({ activeTab }) {
  const getReport = useCallback(
    (tab, filters) => reportService.getReport(tab, filters),
    [],
  );

  const selectorTypes = useMemo(
    () => [
      "companies",
      "vendor",
      "products",
      "sectors",
      "categories",
      "unit",
      "department",
    ],
    [],
  );

  return (
    <ScmTabbedPdfReportForm
      activeTab={activeTab}
      reportConfig={INVENTORY_REPORT_CONFIG}
      emptyFiltersForTab={emptyInventoryFilters}
      reportService={reportService}
      getReport={getReport}
      selectorTypes={selectorTypes}
    />
  );
}
