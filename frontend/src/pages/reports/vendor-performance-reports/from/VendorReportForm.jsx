import React, { useCallback, useMemo } from "react";
import ScmTabbedPdfReportForm from "@/components/reports/ScmTabbedPdfReportForm";
import VendorPerformanceReportService from "@/services/VendorPerformanceReportService";
import {
  VENDOR_PERFORMANCE_REPORT_CONFIG,
  emptyVendorFilters,
} from "@/pages/reports/vendor-performance-reports/config";

const reportService = new VendorPerformanceReportService();

export default function VendorReportForm({ activeTab }) {
  const getReport = useCallback(
    (tab, filters) => reportService.getReport(tab, filters),
    [],
  );

  const selectorTypes = useMemo(
    () => ["companies", "vendor", "products", "categories"],
    [],
  );

  return (
    <ScmTabbedPdfReportForm
      activeTab={activeTab}
      reportConfig={VENDOR_PERFORMANCE_REPORT_CONFIG}
      emptyFiltersForTab={emptyVendorFilters}
      reportService={reportService}
      getReport={getReport}
      selectorTypes={selectorTypes}
    />
  );
}
