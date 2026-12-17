import React from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { shortDate } from "./constants.js";

const LINES = [
  { key: "plannedQty", name: "Planned", color: "#6366f1" },
  { key: "completedQty", name: "Completed", color: "#22c55e" },
  { key: "goodQty", name: "Good", color: "#0ea5e9" },
  { key: "rejectQty", name: "Reject", color: "#ef4444" },
  { key: "reworkQty", name: "Rework", color: "#f59e0b" },
];

export default function ProductionTrendChart({ data = [] }) {
  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-gray-400">
        No production movement in this range
      </div>
    );
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-gray-100 dark:stroke-gray-800" />
          <XAxis
            dataKey="label"
            tickFormatter={(v) => shortDate(v)}
            tick={{ fontSize: 11 }}
            minTickGap={24}
          />
          <YAxis tick={{ fontSize: 11 }} width={48} />
          <Tooltip labelFormatter={(v) => shortDate(v)} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {LINES.map((l) => (
            <Line
              key={l.key}
              type="monotone"
              dataKey={l.key}
              name={l.name}
              stroke={l.color}
              strokeWidth={2}
              dot={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
