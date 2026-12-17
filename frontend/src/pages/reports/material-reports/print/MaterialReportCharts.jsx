import React, { useMemo, useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { PrinterIcon } from "@heroicons/react/24/solid";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

const COLORS = [
  "#f97316",
  "#2563eb",
  "#16a34a",
  "#dc2626",
  "#9333ea",
  "#0891b2",
  "#eab308",
  "#64748b",
];

function n(value) {
  return Number(value) || 0;
}

function monthKey(date) {
  if (!date) return "Unknown";

  const d = new Date(date);

  if (Number.isNaN(d.getTime())) {
    return String(date).slice(0, 7);
  }

  return d.toLocaleString("en-US", {
    month: "short",
    year: "2-digit",
  });
}

function groupSum(rows, keyFn, valueFn) {
  const map = new Map();

  for (const row of rows) {
    const key = keyFn(row) || "Unassigned";

    map.set(key, (map.get(key) || 0) + (Number(valueFn(row)) || 0));
  }

  return Array.from(map.entries()).map(([name, value]) => ({
    name,
    value,
  }));
}

function groupCount(rows, keyFn) {
  const map = new Map();

  for (const row of rows) {
    const key = keyFn(row) || "Unassigned";
    map.set(key, (map.get(key) || 0) + 1);
  }

  return Array.from(map.entries()).map(([name, value]) => ({
    name,
    value,
  }));
}

function ChartCard({ title, children, fullWidth = false, totals = [] }) {
  const fmt = (value) =>
    Number(value || 0).toLocaleString("en-BD", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
  return (
    <div
      className={`chart-card rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 ${
        fullWidth ? "lg:col-span-2" : ""
      }`}
    >
      <h4 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
        {title}
      </h4>

      <div className="h-[320px] w-full">{children}</div>
      {totals.length > 0 && (
        <div className="chart-totals mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-200 pt-3 text-xs text-slate-900 dark:border-slate-600 dark:text-slate-100">
          {totals.map(({ label, value, note }, index) => (
            <div
              key={`${label}-${index}`}
              className="flex flex-wrap items-baseline gap-1.5"
            >
              <span className="font-medium opacity-80">{label}:</span>
              <span className="font-bold tabular-nums">{fmt(value)}</span>
              {note && <span className="text-[10px] opacity-70">{note}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DonutChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius="52%"
          outerRadius="78%"
          paddingAngle={2}
        >
          {data.map((_, index) => (
            <Cell key={index} fill={COLORS[index % COLORS.length]} />
          ))}
        </Pie>

        <Tooltip />

        <Legend verticalAlign="bottom" height={36} />
      </PieChart>
    </ResponsiveContainer>
  );
}

function HorizontalBar({ data, valueLabel = "Value" }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        layout="vertical"
        margin={{
          top: 5,
          right: 20,
          left: 40,
          bottom: 5,
        }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />

        <XAxis type="number" stroke="#94a3b8" />

        <YAxis
          type="category"
          dataKey="name"
          width={130}
          stroke="#94a3b8"
          tick={{ fontSize: 10 }}
        />

        <Tooltip />

        <Bar
          dataKey="value"
          name={valueLabel}
          fill={COLORS[0]}
          radius={[0, 4, 4, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

function SimpleBar({ data, valueLabel = "Value" }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />

        <XAxis dataKey="name" stroke="#94a3b8" tick={{ fontSize: 10 }} />

        <YAxis stroke="#94a3b8" />

        <Tooltip />

        <Bar dataKey="value" name={valueLabel} fill={COLORS[0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function QuantityComparisonChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />

        <XAxis dataKey="name" stroke="#94a3b8" />

        <YAxis stroke="#94a3b8" />

        <Tooltip />
        <Legend />

        <Bar dataKey="requested" name="Requested" fill={COLORS[1]} />

        <Bar dataKey="approved" name="Approved" fill={COLORS[2]} />

        <Bar dataKey="issued" name="Issued" fill={COLORS[0]} />

        <Bar dataKey="returned" name="Returned" fill={COLORS[3]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function MonthlyAreaChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />

        <XAxis dataKey="name" stroke="#94a3b8" />

        <YAxis stroke="#94a3b8" />

        <Tooltip />
        <Legend />

        <Area
          type="monotone"
          dataKey="issueValue"
          name="Issue Value"
          stroke={COLORS[0]}
          fill={COLORS[0]}
          fillOpacity={0.25}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function MonthlyLineChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />

        <XAxis dataKey="name" stroke="#94a3b8" />

        <YAxis stroke="#94a3b8" />

        <Tooltip />
        <Legend />

        <Line
          type="monotone"
          dataKey="issued"
          name="Issued"
          stroke={COLORS[0]}
          strokeWidth={3}
        />

        <Line
          type="monotone"
          dataKey="returned"
          name="Returned"
          stroke={COLORS[1]}
          strokeWidth={3}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export default function MaterialReportCharts({
  activeTab,
  rows,
  groupByLabel,
  canReadPrice = false,
  reportTitle = "Material Report Charts",
}) {
  const printRef = useRef(null);

  const printCharts = useReactToPrint({
    contentRef: printRef,
    documentTitle: `${reportTitle}-Charts`,
  });

  const data = useMemo(() => {
    if (!Array.isArray(rows) || !rows.length) {
      return null;
    }

    switch (activeTab) {
      case "issue_authorization": {
        const monthlyMap = new Map();

        rows.forEach((r) => {
          const key = monthKey(r.issueDate);

          const item = monthlyMap.get(key) || {
            name: key,
            issueValue: 0,
            requested: 0,
            approved: 0,
            issued: 0,
            returned: 0,
          };

          item.issueValue += n(r.issueValue);
          item.requested += n(r.requestedQty);
          item.approved += n(r.approvedQty);
          item.issued += n(r.issuedQty);
          item.returned += n(r.returnedQty);

          monthlyMap.set(key, item);
        });

        return {
          statusDist: groupCount(rows, (r) => r.status),

          monthly: Array.from(monthlyMap.values()),

          topProducts: groupSum(
            rows,
            (r) => r.productName,
            (r) => r.issueValue,
          )
            .sort((a, b) => b.value - a.value)
            .slice(0, 10),

          issueType: groupSum(
            rows,
            (r) => r.issueType,
            (r) => r.issueValue,
          )
            .sort((a, b) => b.value - a.value)
            .slice(0, 10),

          topHolders: groupSum(
            rows,
            (r) => r.holder,
            (r) => r.issueValue,
          )
            .sort((a, b) => b.value - a.value)
            .slice(0, 10),
        };
      }

      case "custody_reconciliation":
        return {
          ageBucket: groupSum(
            rows,
            (r) => r.ageBucket,
            (r) => r.outstandingValue,
          ),

          custodyType: groupSum(
            rows,
            (r) => r.custodyType,
            (r) => r.outstandingValue,
          ),

          topHolders: groupSum(
            rows,
            (r) => r.holder,
            (r) => r.outstandingValue,
          )
            .sort((a, b) => b.value - a.value)
            .slice(0, 10),

          topProducts: groupSum(
            rows,
            (r) => r.productName,
            (r) => r.outstandingValue,
          )
            .sort((a, b) => b.value - a.value)
            .slice(0, 10),
        };

      case "return_inspection": {
        const totals = rows.reduce(
          (acc, r) => {
            acc.returned += n(r.returnedQty);
            acc.accepted += n(r.acceptedQty);
            acc.rejected += n(r.rejectedQty);
            return acc;
          },
          {
            returned: 0,
            accepted: 0,
            rejected: 0,
          },
        );

        return {
          totals: [
            {
              name: "Quantity",
              ...totals,
            },
          ],

          condition: groupCount(rows, (r) => r.condition),

          reasons: groupSum(
            rows,
            (r) => r.returnReason,
            (r) => r.returnValue,
          )
            .sort((a, b) => b.value - a.value)
            .slice(0, 10),

          rejectedProducts: groupSum(
            rows,
            (r) => r.productName,
            (r) => r.rejectedQty,
          )
            .sort((a, b) => b.value - a.value)
            .slice(0, 10),
        };
      }

      case "consumption_movement":
        return {
          byGroup: rows
            .map((r) => ({
              name: r.group,
              value: n(r.netConsumptionValue),
            }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 12),
        };

      case "overall_summary":
        return {
          byQty: rows
            .map((r) => ({ name: r.group, value: n(r.netConsumptionQty) }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 12),
          byStock: rows
            .filter(
              (r) =>
                r.availableGoodQty !== null && r.availableGoodQty !== undefined,
            )
            .map((r) => ({ name: r.group, value: n(r.availableGoodQty) }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 12),
          byGroup: rows
            .map((r) => ({ name: r.group, value: n(r.netConsumptionValue) }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 12),
        };

      case "audit_exception":
        return {
          riskDist: groupCount(rows, (r) => r.riskLevel),

          byType: groupCount(rows, (r) => r.exceptionType)
            .sort((a, b) => b.value - a.value)
            .slice(0, 12),

          byTransaction: groupCount(rows, (r) => r.transaction),
        };

      default:
        return null;
    }
  }, [activeTab, rows]);

  // Sum exactly the points included in a particular chart.
  // For Top-N charts, expose the complete filtered-record total separately.
  const chartTotal = (points, key = "value") =>
    (points || []).reduce((sum, point) => sum + n(point[key]), 0);

  const sourceTotal = (key) =>
    (Array.isArray(rows) ? rows : []).reduce(
      (sum, row) => sum + n(row[key]),
      0,
    );

  const metric = (label, value, note) => ({ label, value, note });

  const topTotals = (points, sourceKey, label) => {
    const shown = chartTotal(points);
    const overall = sourceTotal(sourceKey);
    return [
      metric(`${label} (shown)`, shown),
      metric(`${label} (all filtered rows)`, overall),
    ];
  };

  if (!data) {
    return (
      <div className="py-10 text-center text-gray-400">
        No data to chart yet — run a search first.
      </div>
    );
  }

  return (
    <div>
      {/* Chart Toolbar */}
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Analytical Chart Report
          </h3>

          <p className="text-xs text-slate-600 dark:text-slate-400">
            Charts use the same filtered records as the table report.
          </p>
        </div>

        <button
          type="button"
          onClick={printCharts}
          className="flex items-center gap-2 rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700"
        >
          <PrinterIcon className="h-4 w-4" />
          Print Charts
        </button>
      </div>

      <div
        ref={printRef}
        className="chart-print-area bg-white p-3 dark:bg-slate-950"
      >
        <div className="mb-5 hidden print:block">
          <h1 className="text-black text-center text-xl font-bold">
            {reportTitle}
          </h1>

          <p className="text-black mt-1 text-center text-sm">
            Analytical Chart Report
          </p>
        </div>

        {activeTab === "issue_authorization" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {canReadPrice && (
              <ChartCard
                title="Monthly Issue Value"
                totals={[
                  metric(
                    "Total Issue Value",
                    chartTotal(data.monthly, "issueValue"),
                  ),
                ]}
              >
                <MonthlyAreaChart data={data.monthly} />
              </ChartCard>
            )}

            <ChartCard
              title="Issue Status Distribution"
              totals={[metric("Total Issues", chartTotal(data.statusDist))]}
            >
              <DonutChart data={data.statusDist} />
            </ChartCard>

            <ChartCard
              title="Requested vs Approved vs Issued vs Returned"
              fullWidth
              totals={[
                metric("Requested", chartTotal(data.monthly, "requested")),
                metric("Approved", chartTotal(data.monthly, "approved")),
                metric("Issued", chartTotal(data.monthly, "issued")),
                metric("Returned", chartTotal(data.monthly, "returned")),
              ]}
            >
              <QuantityComparisonChart data={data.monthly} />
            </ChartCard>

            {canReadPrice && (
              <ChartCard
                title="Top Products by Issue Value"
                totals={topTotals(
                  data.topProducts,
                  "issueValue",
                  "Issue Value",
                )}
              >
                <HorizontalBar
                  data={data.topProducts}
                  valueLabel="Issue Value"
                />
              </ChartCard>
            )}

            {canReadPrice && (
              <ChartCard
                title="Issue Value by Issue Type"
                totals={topTotals(data.issueType, "issueValue", "Issue Value")}
              >
                <SimpleBar data={data.issueType} valueLabel="Issue Value" />
              </ChartCard>
            )}

            {canReadPrice && (
              <ChartCard
                title="Top Holders by Issue Value"
                fullWidth
                totals={topTotals(data.topHolders, "issueValue", "Issue Value")}
              >
                <HorizontalBar
                  data={data.topHolders}
                  valueLabel="Issue Value"
                />
              </ChartCard>
            )}
          </div>
        )}

        {activeTab === "custody_reconciliation" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {canReadPrice && (
              <ChartCard
                title="Outstanding Value by Age Bucket"
                totals={[
                  metric("Total Outstanding Value", chartTotal(data.ageBucket)),
                ]}
              >
                <SimpleBar
                  data={data.ageBucket}
                  valueLabel="Outstanding Value"
                />
              </ChartCard>
            )}

            {canReadPrice && (
              <ChartCard
                title="Outstanding by Custody Type"
                totals={[
                  metric(
                    "Total Outstanding Value",
                    chartTotal(data.custodyType),
                  ),
                ]}
              >
                <DonutChart data={data.custodyType} />
              </ChartCard>
            )}

            {canReadPrice && (
              <ChartCard
                title="Top Outstanding Holders"
                totals={topTotals(
                  data.topHolders,
                  "outstandingValue",
                  "Outstanding Value",
                )}
              >
                <HorizontalBar
                  data={data.topHolders}
                  valueLabel="Outstanding Value"
                />
              </ChartCard>
            )}

            {canReadPrice && (
              <ChartCard
                title="Top Outstanding Products"
                totals={topTotals(
                  data.topProducts,
                  "outstandingValue",
                  "Outstanding Value",
                )}
              >
                <HorizontalBar
                  data={data.topProducts}
                  valueLabel="Outstanding Value"
                />
              </ChartCard>
            )}
          </div>
        )}

        {activeTab === "return_inspection" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <ChartCard
              title="Returned vs Accepted vs Rejected"
              fullWidth
              totals={[
                metric("Returned", data.totals[0]?.returned),
                metric("Accepted", data.totals[0]?.accepted),
                metric("Rejected", data.totals[0]?.rejected),
              ]}
            >
              <QuantityComparisonChart
                data={data.totals.map((x) => ({
                  ...x,
                  requested: 0,
                  approved: x.accepted,
                  issued: x.returned,
                  returned: x.rejected,
                }))}
              />
            </ChartCard>

            <ChartCard
              title="Return Condition Distribution"
              totals={[metric("Total Returns", chartTotal(data.condition))]}
            >
              <DonutChart data={data.condition} />
            </ChartCard>

            {canReadPrice && (
              <ChartCard
                title="Return Value by Reason"
                totals={topTotals(data.reasons, "returnValue", "Return Value")}
              >
                <HorizontalBar data={data.reasons} valueLabel="Return Value" />
              </ChartCard>
            )}

            <ChartCard
              title="Top Rejected Products"
              fullWidth
              totals={topTotals(
                data.rejectedProducts,
                "rejectedQty",
                "Rejected Qty",
              )}
            >
              <HorizontalBar
                data={data.rejectedProducts}
                valueLabel="Rejected Qty"
              />
            </ChartCard>
          </div>
        )}

        {activeTab === "consumption_movement" && (
          <div className="grid grid-cols-1 gap-5">
            {canReadPrice && (
              <ChartCard
                title={`Net Consumption Value by ${groupByLabel || "Group"}`}
                fullWidth
                totals={topTotals(
                  data.byGroup,
                  "netConsumptionValue",
                  "Net Consumption Value",
                )}
              >
                <HorizontalBar
                  data={data.byGroup}
                  valueLabel="Net Consumption Value"
                />
              </ChartCard>
            )}
          </div>
        )}

        {activeTab === "overall_summary" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <ChartCard
              title={`Net Consumption Qty by ${groupByLabel || "Group"}`}
              totals={topTotals(
                data.byQty,
                "netConsumptionQty",
                "Net Consumption Qty",
              )}
            >
              <HorizontalBar
                data={data.byQty}
                valueLabel="Net Consumption Qty"
              />
            </ChartCard>

            {data.byStock.length > 0 && (
              <ChartCard
                title={`Available Good Stock by ${groupByLabel || "Group"}`}
                totals={topTotals(
                  data.byStock,
                  "availableGoodQty",
                  "Available Good Stock",
                )}
              >
                <HorizontalBar
                  data={data.byStock}
                  valueLabel="Available Good Stock"
                />
              </ChartCard>
            )}

            {canReadPrice && (
              <ChartCard
                title={`Net Consumption Value by ${groupByLabel || "Group"}`}
                fullWidth
                totals={topTotals(
                  data.byGroup,
                  "netConsumptionValue",
                  "Net Consumption Value",
                )}
              >
                <HorizontalBar
                  data={data.byGroup}
                  valueLabel="Net Consumption Value"
                />
              </ChartCard>
            )}
          </div>
        )}

        {!canReadPrice &&
          [
            "issue_authorization",
            "custody_reconciliation",
            "return_inspection",
            "consumption_movement",
          ].includes(activeTab) && (
            <p className="py-2 text-center text-xs text-slate-500">
              Value / amount charts are hidden because you do not have price
              permission.
            </p>
          )}

        {activeTab === "audit_exception" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <ChartCard
              title="Risk Distribution"
              totals={[metric("Total Exceptions", chartTotal(data.riskDist))]}
            >
              <DonutChart data={data.riskDist} />
            </ChartCard>

            <ChartCard
              title="Exceptions by Type"
              totals={[metric("Total Exceptions", chartTotal(data.byType))]}
            >
              <HorizontalBar data={data.byType} valueLabel="Count" />
            </ChartCard>

            <ChartCard
              title="Exceptions by Transaction"
              fullWidth
              totals={[
                metric("Total Exceptions", chartTotal(data.byTransaction)),
              ]}
            >
              <SimpleBar data={data.byTransaction} valueLabel="Count" />
            </ChartCard>
          </div>
        )}
      </div>

      <style>
        {`
          @media print {
            @page {
              size: A4 landscape;
              margin: 8mm;
            }

            .chart-print-area {
              background: white !important;
            }

            .chart-card {
              background: white !important;
              border-color: #cbd5e1 !important;
              break-inside: avoid;
              page-break-inside: avoid;
              margin-bottom: 12px;
            }

            .chart-card h4,
            .chart-totals {
              color: #111827 !important;
            }
            .chart-totals {
              border-top-color: #cbd5e1 !important;
            }
          }
        `}
      </style>
    </div>
  );
}
