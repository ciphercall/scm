import React, { useEffect, useMemo, useState, useCallback } from "react";
import dayjs from "dayjs";
import { toast } from "react-toastify";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

import QcReceivingDashboardService from "@/services/QcReceivingDashboardService.js";

// Same self-contained building blocks as ProcurementDashboard.jsx — pull
// these into a shared file once you decide where reusable dashboard
// primitives should live in your components tree.

const COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#7c3aed", "#0891b2"];

const money = (v) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(v || 0));

const Panel = ({ title, action, children, className = "" }) => (
  <div
    className={`rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 ${className}`}
  >
    {title && (
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          {title}
        </h3>
        {action}
      </div>
    )}
    {children}
  </div>
);

const StatCard = ({ label, value }) => (
  <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
    <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
      {label}
    </p>
    <p className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">
      {money(value)}
    </p>
  </div>
);

const DataTable = ({ columns, rows, emptyLabel = "No data for this range" }) => (
  <div className="overflow-x-auto">
    <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
      <thead>
        <tr>
          {columns.map((c) => (
            <th
              key={c.key}
              className="whitespace-nowrap px-3 py-2 text-left font-medium text-slate-500 dark:text-slate-400"
            >
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
        {rows?.length ? (
          rows.map((row, i) => (
            <tr key={row.id ?? row.vendorId ?? row.productId ?? row.departmentId ?? row.sectorId ?? i}>
              {columns.map((c) => (
                <td key={c.key} className="whitespace-nowrap px-3 py-2 text-slate-700 dark:text-slate-200">
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan={columns.length} className="px-3 py-6 text-center text-slate-400">
              {emptyLabel}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
);

const StatusBadge = ({ status }) => (
  <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-600 dark:bg-slate-700 dark:text-slate-200">
    {String(status || "").replace(/_/g, " ")}
  </span>
);

const BoolBadge = ({ value }) => (
  <span
    className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
      value
        ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
        : "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
    }`}
  >
    {value ? "Matched" : "Mismatch"}
  </span>
);

// ----------------------------------------------------------------------

const defaultRange = () => ({
  startDate: dayjs().subtract(29, "day").format("YYYY-MM-DD"),
  endDate: dayjs().format("YYYY-MM-DD"),
});

const QcReceivingDashboard = () => {
  const service = useMemo(() => new QcReceivingDashboardService(), []);

  const [filters, setFilters] = useState(defaultRange());
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  const fetchReport = useCallback(async () => {
    if (!filters.startDate || !filters.endDate) return;

    try {
      setLoading(true);
      setError("");

      const res = await service.getDashboard(filters);

      if (!res?.success) {
        throw new Error(res?.message || "Failed to load report");
      }

      setReport(res.data?.[0] || null);
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Report load failed";
      setError(msg);
      toast.error(msg);
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [service, filters]);

  useEffect(() => {
    fetchReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.startDate, filters.endDate]);

  const overviewCards = report?.receivingQcOverview?.cards || [];
  const financialChart = report?.receivingQcOverview?.financialSummary?.chart || [];
  const dateWiseChart = report?.dateWiseReceivingQc?.chart || [];
  const qcCards = report?.qcPerformance?.cards || [];
  const qcChart = report?.qcPerformance?.chart || [];
  const threeWayCards = report?.threeWayMatch?.cards || [];
  const vendorChart = report?.vendorQcPerformance?.chart || [];
  const vendorTable = report?.vendorQcPerformance?.table || [];
  const productChart = report?.productQcPerformance?.chart || [];
  const productTable = report?.productQcPerformance?.table || [];
  const qcDeptTable = report?.qcDepartmentPerformance?.table || [];
  const sectorTable = report?.sectorWiseReceiving?.table || [];

  return (
    <div className="space-y-6">
      {/* Filter bar */}
      <Panel>
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Start date</label>
            <input
              type="date"
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900"
              value={filters.startDate}
              max={filters.endDate}
              onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">End date</label>
            <input
              type="date"
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900"
              value={filters.endDate}
              min={filters.startDate}
              onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
            />
          </div>
          <button
            type="button"
            onClick={fetchReport}
            disabled={loading}
            className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
          {error && <span className="text-sm text-red-600">{error}</span>}
        </div>
      </Panel>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {overviewCards.map((c) => (
          <StatCard key={c.key} label={c.label} value={c.value} />
        ))}
      </div>

      {/* Financial summary + date-wise trend */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Financial Summary">
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie
                data={financialChart}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                outerRadius={100}
                label={(d) => d.label}
              >
                {financialChart.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v) => money(v)} />
            </PieChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Receiving Trend (GRN Value vs Rejected Qty)">
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={dateWiseChart}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Line yAxisId="left" type="monotone" dataKey="grnValue" name="GRN Value" stroke="#2563eb" strokeWidth={2} dot={false} />
              <Line yAxisId="right" type="monotone" dataKey="rejectedQty" name="Rejected Qty" stroke="#dc2626" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </Panel>
      </div>

      {/* QC Performance */}
      <Panel title="QC Performance">
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {qcCards.map((c) => (
            <StatCard key={c.key} label={c.label} value={c.value} />
          ))}
        </div>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={qcChart}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey="passedQty" name="Passed Qty" fill="#16a34a" radius={[4, 4, 0, 0]} />
            <Bar dataKey="failedQty" name="Failed Qty" fill="#dc2626" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Panel>

      {/* 3-Way Match */}
      <Panel title="3-Way Match (Invoice / PO / GRN)">
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {threeWayCards.map((c) => (
            <StatCard key={c.key} label={c.label} value={c.value} />
          ))}
        </div>
        <DataTable
          columns={[
            { key: "invoiceNo", label: "Invoice No" },
            { key: "vendorName", label: "Vendor" },
            { key: "poId", label: "PO ID" },
            { key: "grnId", label: "GRN ID" },
            { key: "qtyMatched", label: "Qty", render: (r) => <BoolBadge value={r.qtyMatched} /> },
            { key: "priceMatched", label: "Price", render: (r) => <BoolBadge value={r.priceMatched} /> },
            { key: "totalMatched", label: "Total", render: (r) => <BoolBadge value={r.totalMatched} /> },
            { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
          rows={report?.threeWayMatch?.table}
        />
      </Panel>

      {/* Vendor / product / department / sector breakdowns */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Vendor QC Performance (Reject Rate)">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={vendorChart.slice(0, 10)}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={60} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="rejectRate" name="Reject Rate %" fill="#dc2626" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <div className="mt-4">
            <DataTable
              columns={[
                { key: "vendorName", label: "Vendor" },
                { key: "grnCount", label: "GRN Count" },
                { key: "grnValue", label: "GRN Value", render: (r) => money(r.grnValue) },
                { key: "rejectRate", label: "Reject Rate %", render: (r) => `${money(r.rejectRate)}%` },
              ]}
              rows={vendorTable}
            />
          </div>
        </Panel>

        <Panel title="Product QC Performance (Fail Rate)">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={productChart.slice(0, 10)}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={60} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="failRate" name="Fail Rate %" fill="#f59e0b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <div className="mt-4">
            <DataTable
              columns={[
                { key: "productName", label: "Product" },
                { key: "passedQty", label: "Passed Qty", render: (r) => money(r.passedQty) },
                { key: "failedQty", label: "Failed Qty", render: (r) => money(r.failedQty) },
                { key: "failRate", label: "Fail Rate %", render: (r) => `${money(r.failRate)}%` },
              ]}
              rows={productTable}
            />
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="QC Department Performance">
          <DataTable
            columns={[
              { key: "departmentName", label: "Department" },
              { key: "inspectionCount", label: "Inspections" },
              { key: "passRate", label: "Pass Rate %", render: (r) => `${money(r.passRate)}%` },
            ]}
            rows={qcDeptTable}
          />
        </Panel>

        <Panel title="Sector-wise Receiving">
          <DataTable
            columns={[
              { key: "sectorName", label: "Sector" },
              { key: "grnCount", label: "GRN Count" },
              { key: "receivedQty", label: "Received Qty", render: (r) => money(r.receivedQty) },
            ]}
            rows={sectorTable}
          />
        </Panel>
      </div>

      {/* Top performers */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Top Vendors by GRN Value">
          <DataTable
            columns={[
              { key: "vendorName", label: "Vendor" },
              { key: "grnValue", label: "GRN Value", render: (r) => money(r.grnValue) },
            ]}
            rows={report?.topPerformers?.topVendorsByGrnValue}
          />
        </Panel>

        <Panel title="Top Vendors by Reject Rate (worst)">
          <DataTable
            columns={[
              { key: "vendorName", label: "Vendor" },
              { key: "rejectRate", label: "Reject Rate %", render: (r) => `${money(r.rejectRate)}%` },
            ]}
            rows={report?.topPerformers?.topVendorsByRejectRate}
          />
        </Panel>

        <Panel title="Worst Products by Fail Rate">
          <DataTable
            columns={[
              { key: "productName", label: "Product" },
              { key: "failRate", label: "Fail Rate %", render: (r) => `${money(r.failRate)}%` },
            ]}
            rows={report?.topPerformers?.worstProductsByFailRate}
          />
        </Panel>
      </div>

      {/* Recent activities */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Recent GRNs">
          <DataTable
            columns={[
              { key: "grnNo", label: "GRN No" },
              { key: "vendorName", label: "Vendor" },
              { key: "receivedQty", label: "Received", render: (r) => money(r.receivedQty) },
              { key: "rejectedQty", label: "Rejected", render: (r) => money(r.rejectedQty) },
              { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
            ]}
            rows={report?.recentActivities?.last10Grns}
          />
        </Panel>

        <Panel title="Recent QC Inspections">
          <DataTable
            columns={[
              { key: "inspectionNo", label: "Inspection No" },
              { key: "productName", label: "Product" },
              { key: "passedQty", label: "Passed", render: (r) => money(r.passedQty) },
              { key: "failedQty", label: "Failed", render: (r) => money(r.failedQty) },
              { key: "result", label: "Result", render: (r) => <StatusBadge status={r.result} /> },
            ]}
            rows={report?.recentActivities?.last10QcInspections}
          />
        </Panel>

        <Panel title="Recent QC Failed Items">
          <DataTable
            columns={[
              { key: "productName", label: "Product" },
              { key: "vendorName", label: "Vendor" },
              { key: "failedQty", label: "Failed Qty", render: (r) => money(r.failedQty) },
              { key: "failedValue", label: "Failed Value", render: (r) => money(r.failedValue) },
              { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
            ]}
            rows={report?.recentActivities?.last10QcFailedItems}
          />
        </Panel>

        <Panel title="Recent Supplier Invoices">
          <DataTable
            columns={[
              { key: "invoiceNo", label: "Invoice No" },
              { key: "vendorName", label: "Vendor" },
              { key: "amount", label: "Amount", render: (r) => money(r.amount) },
              { key: "balanceAmount", label: "Balance", render: (r) => money(r.balanceAmount) },
              { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
            ]}
            rows={report?.recentActivities?.last10SupplierInvoices}
          />
        </Panel>
      </div>
    </div>
  );
};

export default QcReceivingDashboard;
