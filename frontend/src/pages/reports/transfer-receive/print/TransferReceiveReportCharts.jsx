import React, { useMemo, useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { PrinterIcon } from "@heroicons/react/24/solid";
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const COLORS = [
  "#f97316",
  "#2563eb",
  "#10b981",
  "#a855f7",
  "#eab308",
  "#ef4444",
];
const N = (x) => Number(x) || 0;
const LABEL = {
  transfers: "Transfer & Authorization",
  receives: "Receive & Inspection",
  reconciliation: "Transfer–Receive Reconciliation",
  summary: "Movement Summary",
  transfer_labour: "Transfer Labour Bill",
  receive_labour: "Receive Labour Bill",
};
const fmt = (x) => N(x).toLocaleString("en-BD", { maximumFractionDigits: 2 });
function ChartPanel({ title, children, totals }) {
  return (
    <section className="tr-chart-card rounded-lg border border-slate-200 bg-white p-4 text-slate-900">
      <h3 className="mb-3 text-[13px] font-bold">{title}</h3>
      <div className="h-[300px]">{children}</div>
      {totals && (
        <div className="mt-3 border-t pt-2 text-[11px]">
          {totals.map(([k, v]) => (
            <span key={k} className="mr-5 inline-block">
              <b>{k}:</b> {fmt(v)}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
export default function TransferReceiveReportCharts({
  rows = [],
  tab = "transfers",
  companyName = "All Companies",
  canReadPrice = false,
}) {
  const isLabourTab = tab === "transfer_labour" || tab === "receive_labour";
  const PRICE_TOTALS = ["Labour Bill", "Value"];
  const ref = useRef(null);
  const print = useReactToPrint({
    contentRef: ref,
    documentTitle: `TransferReceive-${tab}-Charts`,
  });
  const data = useMemo(() => {
    const map = new Map(),
      statuses = new Map();
    const uniqueBills = new Set();
    let labourTotal = 0;
    let transferLabour = 0,
      receiveLabour = 0;
    for (const row of rows) {
      const docType =
        tab === "receive_labour" || tab === "receives" ? "receive" : "transfer";
      const docId =
        tab === "transfer_labour" || tab === "receive_labour"
          ? row.documentId
          : tab === "receives"
            ? row.receiveId
            : row.transferId;
      const billKey = `${docType}:${docId ?? row.documentNo ?? row.transferNo ?? row.invoiceNo}`;
      if (!uniqueBills.has(billKey)) {
        uniqueBills.add(billKey);
        labourTotal += N(row.labourBill);
        if (docType === "transfer") transferLabour += N(row.labourBill);
        if (docType === "receive") receiveLabour += N(row.labourBill);
      }
      const group = String(
        tab === "summary"
          ? row.groupName
          : tab === "transfer_labour" || tab === "receive_labour"
            ? row.documentNo || `Document ${row.documentId}`
            : row.productName || "Unknown Product",
      );
      const old = map.get(group) || {
        name: group,
        requested: 0,
        dispatched: 0,
        received: 0,
        pending: 0,
        value: 0,
        labour: 0,
      };
      old.requested += N(row.requestedQty);
      old.dispatched += N(row.dispatchedQty ?? row.transferQty);
      old.received += N(row.receivedQty ?? row.receiveQty);
      old.pending += N(
        row.pendingQty ??
          Math.max(0, N(row.dispatchedQty) - N(row.receivedQty)),
      );
      old.value += N(row.totalValue ?? row.totalCost);
      if (tab === "transfer_labour" || tab === "receive_labour")
        old.labour += N(row.labourBill);
      map.set(group, old);
      const status = String(
        row.documentStatus ??
          row.transferStatus ??
          row.receiveStatus ??
          "Not specified",
      );
      statuses.set(status, (statuses.get(status) || 0) + 1);
    }
    const all = [...map.values()].sort((a, b) => b.dispatched - a.dispatched);
    const total = (key) => all.reduce((s, r) => s + r[key], 0);
    return {
      top: (tab === "transfer_labour" || tab === "receive_labour"
        ? [...all].sort((a, b) => b.labour - a.labour)
        : all
      ).slice(0, 12),
      labourTotal,
      transferLabour,
      receiveLabour,
      statuses: [...statuses].map(([name, value]) => ({ name, value })),
      totals: [
        ["Labour Bill", labourTotal],
        ["Requested", total("requested")],
        ["Dispatched", total("dispatched")],
        ["Received", total("received")],
        ["Pending", total("pending")],
        ["Value", total("value")],
      ],
      count: rows.length,
    };
  }, [rows, tab]);
  return (
    <>
      <style>{`@page{size:A4 landscape;margin:8mm}@media print{.tr-chart-card{break-inside:avoid;page-break-inside:avoid}.tr-chart-print{background:white!important;color:black!important}.tr-chart-card h3{color:black!important}}`}</style>
      <div className="mb-3 flex justify-end">
        <button
          type="button"
          onClick={print}
          className="inline-flex items-center gap-2 rounded bg-slate-700 px-3 py-2 text-xs font-semibold text-white"
        >
          <PrinterIcon className="h-4 w-4" />
          Print Charts
        </button>
      </div>
      <div
        ref={ref}
        className="tr-chart-print space-y-4 rounded-lg bg-white p-4 text-slate-900"
      >
        <header className="text-center">
          <h1 className="text-lg font-bold uppercase">{companyName}</h1>
          <h2 className="text-sm font-semibold">
            {LABEL[tab]} — Analytical Charts
          </h2>
          <p className="text-xs">{data.count} filtered rows</p>
        </header>
        {isLabourTab && canReadPrice && (
          <div className="grid grid-cols-3 gap-3 text-center text-sm font-semibold">
            <div className="rounded border p-3">
              {tab === "transfer_labour" ? "Transfer" : "Receive"} Labour Total:
              ৳ {fmt(data.labourTotal)}
            </div>
          </div>
        )}
        {rows.length === 0 ? (
          <p className="p-6 text-center">No chart data available</p>
        ) : (
          <>
            {isLabourTab ? (
              canReadPrice && (
                <ChartPanel
                  title="Labour Bill by Document (Top 12)"
                  totals={[["Total Labour Bill", data.labourTotal]]}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[...data.top].sort((a, b) => b.labour - a.labour)}
                      margin={{ bottom: 40, left: 10, right: 15 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="name"
                        angle={-35}
                        textAnchor="end"
                        height={75}
                        tick={{ fontSize: 9 }}
                      />
                      <YAxis />
                      <Tooltip formatter={fmt} />
                      <Bar
                        dataKey="labour"
                        name="Labour Bill"
                        fill={COLORS[0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartPanel>
              )
            ) : (
              <ChartPanel
                title="Product / Group Quantity Comparison (Top 12)"
                totals={data.totals.filter(
                  ([k]) => canReadPrice || !PRICE_TOTALS.includes(k),
                )}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.top}
                    margin={{ bottom: 40, left: 10, right: 15 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis
                      dataKey="name"
                      interval={0}
                      angle={-35}
                      textAnchor="end"
                      height={75}
                      tick={{ fontSize: 9 }}
                      tickFormatter={(x) => String(x).slice(0, 17)}
                    />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip formatter={fmt} />
                    <Legend />
                    <Bar
                      name="Dispatched / Transfer Qty"
                      dataKey="dispatched"
                      fill={COLORS[0]}
                    />
                    <Bar
                      name="Received Qty"
                      dataKey="received"
                      fill={COLORS[1]}
                    />
                    <Bar
                      name="Pending Qty"
                      dataKey="pending"
                      fill={COLORS[2]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </ChartPanel>
            )}
            {tab !== "summary" && (
              <ChartPanel
                title="Status Distribution"
                totals={[["Total Rows", data.count]]}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.statuses}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="46%"
                      outerRadius={85}
                      label
                    >
                      {data.statuses.map((x, i) => (
                        <Cell key={x.name} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend verticalAlign="bottom" />
                  </PieChart>
                </ResponsiveContainer>
              </ChartPanel>
            )}
            {!isLabourTab && canReadPrice && (
              <ChartPanel title="Total Value by Product / Group (Top 12)">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[...data.top].sort((a, b) => b.value - a.value)}
                    margin={{ bottom: 40, left: 15, right: 15 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis
                      dataKey="name"
                      angle={-35}
                      textAnchor="end"
                      height={75}
                      interval={0}
                      tick={{ fontSize: 9 }}
                      tickFormatter={(x) => String(x).slice(0, 17)}
                    />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip formatter={fmt} />
                    <Bar dataKey="value" name="Value" fill={COLORS[3]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartPanel>
            )}
          </>
        )}
      </div>
    </>
  );
}
