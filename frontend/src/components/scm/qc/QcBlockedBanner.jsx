import React from "react";
import WarningBadge from "./WarningBadge";

export default function QcBlockedBanner({ count = 0, onResolve }) {
  if (!count) {
    return null;
  }

  return (
    <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <WarningBadge label="QC blocked" />
            <span className="font-semibold">{count} parameter warning{count > 1 ? "s" : ""} require resolution</span>
          </div>
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Warnings are not automatic failures, but inspection completion should stay explicit until the operator accepts with note, escalates, overrides, or rejects the issue into failure handling.
          </p>
        </div>
        {onResolve && (
          <button
            type="button"
            onClick={onResolve}
            className="inline-flex items-center justify-center rounded-lg bg-amber-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-amber-700"
          >
            Resolve warnings
          </button>
        )}
      </div>
    </div>
  );
}
