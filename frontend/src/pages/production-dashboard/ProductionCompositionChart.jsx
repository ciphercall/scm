import React from "react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from "recharts";
import { fmt } from "./constants.js";

const COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ef4444", "#0ea5e9", "#a855f7", "#14b8a6"];

export default function ProductionCompositionChart({ data = [], valueKey = "qty" }) {
  const rows = (data || []).filter((row) => (row[valueKey] ?? 0) > 0 || (row.count ?? 0) > 0);

  if (!rows.length) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-gray-400">
        No data in this range
      </div>
    );
  }

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={rows}
            dataKey={valueKey}
            nameKey="label"
            innerRadius={45}
            outerRadius={75}
            paddingAngle={2}
          >
            {rows.map((_, i) => (
              <Cell key={i} fill={COLORS[i % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(v) => fmt(v)} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
