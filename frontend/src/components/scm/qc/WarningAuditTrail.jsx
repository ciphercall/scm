import React from "react";
import WarningBadge from "./WarningBadge";

export default function WarningAuditTrail({ entries = [] }) {
  if (!entries.length) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 px-4 py-5 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
        No warning audit entries recorded.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {entries.map((entry, index) => (
        <div
          key={`${entry.parameter}-${entry.action}-${index}`}
          className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-900/40"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="mb-1 flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{entry.parameter}</span>
                <WarningBadge label={entry.actionLabel || entry.action} tone={entry.tone || "info"} />
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{entry.note}</p>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 sm:text-right">
              <div>{entry.by}</div>
              <div>{entry.date}</div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
