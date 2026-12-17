import React, { useCallback, useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import Datepicker from "react-tailwindcss-datepicker";
import { toast } from "react-toastify";
import {
  Chart,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import { ArrowPathIcon } from "@heroicons/react/24/solid";

import { SectionCard } from "./ui.jsx";
import { cur, pct } from "./constants.js";

import CompactStatCards from "./CompactStatCards.jsx";
import FinancialSummaryChart from "./FinancialSummaryChart.jsx";
import ProcurementDailyChart from "./ProcurementDailyChart.jsx";
import QcDailyChart from "./QcDailyChart.jsx";
import ProcurementMovementChart from "./ProcurementMovementChart.jsx";
import QcMovementChart from "./QcMovementChart.jsx";
import ProductBreakdownChart from "./ProductBreakdownChart.jsx";
import PerformanceChart from "./PerformanceChart.jsx";
import TopPerformersCard from "./TopPerformersCard.jsx";
import DateWiseTable from "./DateWiseTable.jsx";
import EntityTable from "./EntityTable.jsx";
import RankedTable from "./RankedTable.jsx";
import { useGlobalData } from "@/context/GlobalDataContext.jsx"; 
import ProcurementDashboardService from "@/services/ProcurementDashboardService.js";
import QcReceivingDashboardService from "@/services/QcReceivingDashboardService.js";

Chart.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

const PRESETS = {
  today: () => ({ startDate: dayjs(), endDate: dayjs() }),
  last7: () => ({ startDate: dayjs().subtract(6, "day"), endDate: dayjs() }),
  last30: () => ({ startDate: dayjs().subtract(29, "day"), endDate: dayjs() }),
  thisMonth: () => ({ startDate: dayjs().startOf("month"), endDate: dayjs() }),
};

function extractReport(res) {
  if (!res) return null;
  if (Array.isArray(res)) return res[0] ?? null;
  if (Array.isArray(res?.data)) return res.data[0] ?? null;
  if (res?.procurementPipeline || res?.receivingQcOverview || res?.filters) return res;
  return res?.data ?? null;
}

export default function ProcurementReceivingDashboard() {
    const { sectorData, categoryData, fetchData } = useGlobalData();

  const procurementService = useMemo(() => new ProcurementDashboardService(), []);
  const receivingService = useMemo(() => new QcReceivingDashboardService(), []);

  const [mode, setMode] = useState("procurement"); // 'procurement' | 'receiving'
  const [loading, setLoading] = useState(false);
  const [procurementReport, setProcurementReport] = useState(null);
  const [receivingReport, setReceivingReport] = useState(null);

  const [dateValue, setDateValue] = useState({
    startDate: dayjs().subtract(29, "day").toDate(),
    endDate: dayjs().toDate(),
  });
  const [sectorId, setSectorId] = useState("");
  const [categoryId, setCategoryId] = useState("");

  useEffect(() => {
    fetchData("sectors");
    fetchData("categories");
  }, []);


  const filters = useMemo(
    () => ({
      startDate: dayjs(dateValue.startDate).format("YYYY-MM-DD"),
      endDate: dayjs(dateValue.endDate).format("YYYY-MM-DD"),
      ...(sectorId ? { sectorIds: sectorId } : {}),
      ...(categoryId ? { categoryIds: categoryId } : {}),
    }),
    [dateValue, sectorId, categoryId]
  );

  const fetchAll = useCallback(async () => {
    if (!filters.startDate || !filters.endDate) return;

    try {
      setLoading(true);

      const [procRes, recvRes] = await Promise.all([
        procurementService.getDashboard(filters),
        receivingService.getDashboard(filters),
      ]);

      setProcurementReport(extractReport(procRes));
      setReceivingReport(extractReport(recvRes));
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Report load failed";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [procurementService, receivingService, filters]);

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.startDate, filters.endDate, sectorId, categoryId]);

  const applyPreset = (key) => {
    if (!PRESETS[key]) return;
    const { startDate, endDate } = PRESETS[key]();
    setDateValue({ startDate: startDate.toDate(), endDate: endDate.toDate() });
  };

  return (
   <div className="space-y-4 pb-10">
 {/* Header / filters */}
<div className="flex w-full items-center gap-3">
  {/* Title */}
  <h1 className="shrink-0 whitespace-nowrap text-base font-bold text-gray-800 dark:text-gray-100">
    Procurement &amp; Receiving Dashboard
  </h1>

  {/* Filters */}
  <div className="flex min-w-0 flex-1 items-center gap-1.5">

    {/* Procurement / Receiving */}
    <div className="flex shrink-0 rounded border border-gray-200 bg-gray-100 p-0.5 dark:border-gray-700 dark:bg-gray-800">
      <button
        type="button"
        onClick={() => setMode("procurement")}
        className={`rounded px-2 py-1 text-[11px] font-semibold ${
          mode === "procurement"
            ? "bg-sky-600 text-white"
            : "text-gray-600 dark:text-gray-300"
        }`}
      >
        Procurement
      </button>

      <button
        type="button"
        onClick={() => setMode("receiving")}
        className={`rounded px-2 py-1 text-[11px] font-semibold ${
          mode === "receiving"
            ? "bg-sky-600 text-white"
            : "text-gray-600 dark:text-gray-300"
        }`}
      >
        Receiving &amp; QC
      </button>
    </div>

    {/* Date */}
    <div className="w-[190px] shrink-0">
      <Datepicker
        value={dateValue}
        onChange={(v) =>
          v?.startDate && v?.endDate && setDateValue(v)
        }
        displayFormat="DD MMM YYYY"
        separator="~"
        inputClassName="w-full rounded border border-gray-300 bg-white py-1 pl-2 pr-7 text-[11px] text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
        containerClassName="relative w-full"
        toggleClassName="absolute right-0 top-0 h-full px-1.5 text-gray-400 dark:text-gray-300"
      />
    </div>

    {/* Sector */}
    <select
      className="min-w-0 flex-1 rounded border border-gray-300 px-2 py-1 text-[11px] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
      value={sectorId}
      onChange={(e) => setSectorId(e.target.value)}
    >
      <option value="">All Sectors</option>
      {sectorData.map((s) => (
        <option key={s.value} value={s.value}>
          {s.label}
        </option>
      ))}
    </select>

    {/* Category */}
    <select
      className="min-w-0 flex-1 rounded border border-gray-300 px-2 py-1 text-[11px] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
      value={categoryId}
      onChange={(e) => setCategoryId(e.target.value)}
    >
      <option value="">All Categories</option>
      {categoryData.map((c) => (
        <option key={c.value} value={c.value}>
          {c.label}
        </option>
      ))}
    </select>

    {/* Preset */}
    <select
      className="w-[115px] shrink-0 rounded border border-gray-300 px-2 py-1 text-[11px] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
      defaultValue="last30"
      onChange={(e) => applyPreset(e.target.value)}
    >
      <option value="today">Today</option>
      <option value="last7">Last 7 Days</option>
      <option value="last30">Last 30 Days</option>
      <option value="thisMonth">This Month</option>
    </select>

    {/* Refresh */}
    <button
      type="button"
      onClick={fetchAll}
      disabled={loading}
      className="shrink-0 rounded border border-gray-300 p-1.5 text-gray-600 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
      title="Refresh"
    >
      <ArrowPathIcon
        className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
      />
    </button>
  </div>
</div>

  {mode === "procurement" ? (
    <ProcurementView
      report={procurementReport}
      loading={loading}
    />
  ) : (
    <ReceivingView
      report={receivingReport}
      loading={loading}
    />
  )}
</div>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Procurement
// ────────────────────────────────────────────────────────────────────────────

function ProcurementView({ report, loading }) {
  if (!report) {
    return (
      <SectionCard>
        <p className="py-10 text-center text-sm text-gray-400">
          {loading ? "Loading dashboard..." : "No data for the selected range."}
        </p>
      </SectionCard>
    );
  }

  const cards = report.procurementPipeline?.cards ?? [];
  const financialSummary = report.procurementPipeline?.financialSummary ?? { chart: [] };
  const dailyTable = report.dateWiseProcurement?.table ?? [];
  const movementCards = [
    ...(report.prAging?.cards ?? []),
    ...(report.outstandingPurchaseOrders?.cards ?? []).slice(0, 2),
  ].slice(0, 6);
  const productTable = report.productWiseProcurement?.table ?? [];
  const vendorTable = report.vendorPerformance?.table ?? [];
  const outstandingPOs = report.outstandingPurchaseOrders?.table ?? [];
  const summary = report.summary ?? {};

  return (
    <div className="space-y-4">
      <CompactStatCards cards={cards} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <FinancialSummaryChart financialSummary={financialSummary} />
        <ProcurementDailyChart dailyChart={dailyTable} />
      </div>

      <ProcurementMovementChart cards={movementCards} dailyChart={dailyTable} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ProductBreakdownChart
          items={productTable}
          nameKey="productName"
          valueKey="purchaseAmount"
          qtyKey="purchaseQty"
          title="Product breakdown (purchase amount)"
        />
        <PerformanceChart
          title="Vendor performance"
          items={vendorTable}
          nameKey="vendorName"
          tabs={[
            { label: "PO Amount", value: "poAmount", formatter: cur },
            { label: "Received Value", value: "receivedValue", formatter: cur },
          ]}
          columns={[
            { label: "PO Count", key: "poCount" },
            { label: "Avg Received %", key: "avgReceivedPct", formatter: pct },
          ]}
        />
      </div>

      <TopPerformersCard
        panels={[
          {
            title: "Top vendors (by PO value)",
            items: report.topPerformers?.topVendorsByPoValue ?? [],
            nameKey: "vendorName",
            valueKey: "poAmount",
            formatter: cur,
          },
          {
            title: "Top products (by purchase value)",
            items: report.topPerformers?.topProductsByPurchase ?? [],
            nameKey: "productName",
            valueKey: "purchaseAmount",
            formatter: cur,
          },
        ]}
      />

      <DateWiseTable
        title="Date-wise procurement"
        rows={dailyTable}
        columns={[
          { label: "Date", align: "left", key: (r) => r.date, render: (v) => v?.slice(5) },
          { label: "PRs", key: (r) => r.productRequests.count },
          { label: "Requisitions", key: (r) => r.requisitions.count },
          { label: "RFQs", key: (r) => r.rfqs.count },
          { label: "Quotations", key: (r) => r.quotations.count },
          { label: "POs", key: (r) => r.purchaseOrders.count },
          { label: "PO Amount", key: (r) => r.purchaseOrders.amount, render: (v) => cur(v) },
        ]}
        totals={[
          { label: "Total" },
          { label: "", value: summary.productRequestCount },
          { label: "", value: summary.requisitionCount },
          { label: "", value: summary.rfqCount },
          { label: "", value: summary.quotationCount },
          { label: "", value: summary.purchaseOrderCount },
          { label: "", value: summary.purchaseOrderAmount, render: (v) => cur(v) },
        ]}
      />

      <EntityTable
        title="Vendor performance"
        idKey="vendorId"
        items={vendorTable}
        sortTabs={[
          { label: "By PO value", value: "poAmount", sortFn: (a, b) => b.poAmount - a.poAmount },
          { label: "By PO count", value: "poCount", sortFn: (a, b) => b.poCount - a.poCount },
          {
            label: "By received %",
            value: "avgReceivedPct",
            sortFn: (a, b) => b.avgReceivedPct - a.avgReceivedPct,
          },
        ]}
        columns={[
          { label: "Vendor", key: "vendorName", align: "left" },
          { label: "PO Count", key: "poCount" },
          { label: "PO Amount", key: "poAmount", render: (v) => cur(v) },
          { label: "Received Value", key: "receivedValue", render: (v) => cur(v) },
          { label: "Avg Received %", key: "avgReceivedPct", render: (v) => pct(v) },
        ]}
      />

      <EntityTable
        title="Product summary"
        idKey="productId"
        items={productTable}
        columns={[
          { label: "Product", key: "productName", align: "left" },
          { label: "Purchase Qty", key: "purchaseQty" },
          { label: "Purchase Amount", key: "purchaseAmount", render: (v) => cur(v) },
          { label: "Received Qty", key: "receivedQty" },
        ]}
        totals={{
          purchaseQty: productTable.reduce((s, p) => s + (p.purchaseQty || 0), 0),
          purchaseAmount: productTable.reduce((s, p) => s + (p.purchaseAmount || 0), 0),
          receivedQty: productTable.reduce((s, p) => s + (p.receivedQty || 0), 0),
        }}
      />

      <RankedTable
        title="Outstanding purchase orders"
        items={outstandingPOs}
        idKey="poId"
        nameKey="poNo"
        shareKey="orderedValue"
        emptyLabel="No outstanding purchase orders for this period"
        columns={[
          { label: "Vendor", key: "vendorName" },
          { label: "Order Date", key: "orderDate" },
          { label: "Due Date", key: "deliveryDueDate" },
          { label: "Value", key: "orderedValue", render: (v) => cur(v) },
          { label: "Received %", key: "receivedPercentage", render: (v) => pct(v) },
          { label: "Overdue Days", key: "overdueDays" },
        ]}
      />
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Receiving & QC
// ────────────────────────────────────────────────────────────────────────────

function ReceivingView({ report, loading }) {
  if (!report) {
    return (
      <SectionCard>
        <p className="py-10 text-center text-sm text-gray-400">
          {loading ? "Loading dashboard..." : "No data for the selected range."}
        </p>
      </SectionCard>
    );
  }

  const cards = report.receivingQcOverview?.cards ?? [];
  const financialSummary = report.receivingQcOverview?.financialSummary ?? { chart: [] };
  const dailyTable = report.dateWiseReceivingQc?.table ?? [];
  const movementCards = [
    ...(report.qcPerformance?.cards ?? []),
    ...(report.threeWayMatch?.cards ?? []).slice(0, 2),
  ].slice(0, 6);
  const productTable = report.productQcPerformance?.table ?? [];
  const vendorTable = report.vendorQcPerformance?.table ?? [];
  const threeWayMatch = report.threeWayMatch?.table ?? [];

  return (
    <div className="space-y-4">
      <CompactStatCards cards={cards} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <FinancialSummaryChart financialSummary={financialSummary} />
        <QcDailyChart dailyChart={dailyTable} />
      </div>

      <QcMovementChart cards={movementCards} dailyChart={dailyTable} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ProductBreakdownChart
          items={productTable}
          nameKey="productName"
          valueKey="failedQty"
          title="Product breakdown (failed qty)"
          valueFormatter={(v) => `${v} pcs`}
        />
        <PerformanceChart
          title="Vendor QC performance"
          items={vendorTable}
          nameKey="vendorName"
          tabs={[
            { label: "GRN Value", value: "grnValue", formatter: cur },
            { label: "Reject Rate", value: "rejectRate", formatter: pct },
          ]}
          columns={[
            { label: "GRN Count", key: "grnCount" },
            { label: "Reject Rate", key: "rejectRate", formatter: pct },
          ]}
        />
      </div>

      <TopPerformersCard
        panels={[
          {
            title: "Top vendors (by GRN value)",
            items: report.topPerformers?.topVendorsByGrnValue ?? [],
            nameKey: "vendorName",
            valueKey: "grnValue",
            formatter: cur,
          },
          {
            title: "Worst products (by fail rate)",
            items: report.topPerformers?.worstProductsByFailRate ?? [],
            nameKey: "productName",
            valueKey: "failRate",
            formatter: pct,
          },
        ]}
      />

      <DateWiseTable
        title="Date-wise receiving"
        rows={dailyTable}
        columns={[
          { label: "Date", align: "left", key: (r) => r.date, render: (v) => v?.slice(5) },
          { label: "GRNs", key: (r) => r.grn.count },
          { label: "Received", key: (r) => r.grn.receivedQty },
          { label: "Rejected", key: (r) => r.grn.rejectedQty },
          { label: "GRN Value", key: (r) => r.grn.grnValue, render: (v) => cur(v) },
          { label: "Passed", key: (r) => r.qcInspection.passedQty },
          { label: "Failed", key: (r) => r.qcInspection.failedQty },
        ]}
      />

      <EntityTable
        title="Vendor QC performance"
        idKey="vendorId"
        items={vendorTable}
        sortTabs={[
          { label: "By GRN value", value: "grnValue", sortFn: (a, b) => b.grnValue - a.grnValue },
          {
            label: "By reject rate",
            value: "rejectRate",
            sortFn: (a, b) => b.rejectRate - a.rejectRate,
          },
        ]}
        columns={[
          { label: "Vendor", key: "vendorName", align: "left" },
          { label: "GRN Count", key: "grnCount" },
          { label: "Received Qty", key: "receivedQty" },
          { label: "Rejected Qty", key: "rejectedQty" },
          { label: "GRN Value", key: "grnValue", render: (v) => cur(v) },
          { label: "Reject Rate", key: "rejectRate", render: (v) => pct(v) },
        ]}
      />

      <EntityTable
        title="Product QC summary"
        idKey="productId"
        items={productTable}
        columns={[
          { label: "Product", key: "productName", align: "left" },
          { label: "Passed Qty", key: "passedQty" },
          { label: "Failed Qty", key: "failedQty" },
          { label: "Fail Rate", key: "failRate", render: (v) => pct(v) },
        ]}
      />

      <RankedTable
        title="3-way match exceptions"
        items={threeWayMatch.filter((m) => m.status !== "matched")}
        idKey="id"
        nameKey="invoiceNo"
        shareKey="qtyVariance"
        emptyLabel="No 3-way match exceptions for this period"
        columns={[
          { label: "Vendor", key: "vendorName" },
          { label: "Status", key: "status" },
          { label: "Qty Variance", key: "qtyVariance" },
          { label: "Price Variance", key: "priceVariance", render: (v) => cur(v) },
        ]}
      />
    </div>
  );
}
