import React from "react";

const styles = {
  info: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  hold: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
  escalate: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  override: "bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300",
  accepted: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  rejected: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
};

export default function WarningBadge({ label = "Warning", tone = "info" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${styles[tone] || styles.info}`}
    >
      {label}
    </span>
  );
}
