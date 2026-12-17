import React from "react";
import { ScmDataTable } from "@/components/scm";
import { toScmDataTableColumns } from "../utils/tableColumns";

export default function DashboardTableCard({
  title,
  rows = [],
  columns,
  loading,
  error,
  tableKey,
}) {
  if (loading) {
    return <p className="text-sm text-slate-400">Loading table…</p>;
  }

  if (error) {
    return <p className="text-sm text-rose-300">{error}</p>;
  }

  const resolvedColumns = toScmDataTableColumns(columns, rows);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700/60 dark:bg-slate-900/50">
  {title && (
    <h3 className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-300">
      {title}</h3>
  )}
      <ScmDataTable
        tableKey={tableKey}
        columns={resolvedColumns}
        data={rows}
        emptyMessage="No rows for this period."
      />
    </div>
  );
}
