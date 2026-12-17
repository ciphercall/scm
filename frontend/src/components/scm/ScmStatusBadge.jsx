import React from "react";

const scmStatusColors = {
  // Lifecycle
  draft: "bg-slate-100 text-slate-700 dark:bg-slate-900/50 dark:text-slate-300",
  transfer: "bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300",
  submitted: "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300",
  sent: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/50 dark:text-cyan-300",
  acknowledged: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300",
  partially_fulfilled:
    "bg-lightBlue-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",

  // Pending
  pending:
    "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300",
  pending_approval:
    "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/50 dark:text-yellow-300",
  pending_sector_approval:
    "bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300",
  pending_procurement_approval:
    "bg-lime-100 text-lime-800 dark:bg-lime-900/50 dark:text-lime-300",
  pending_finance_approval:
    "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/50 dark:text-fuchsia-300",
  pending_verification:
    "bg-pink-100 text-pink-700 dark:bg-pink-900/50 dark:text-pink-300",

  // Positive
  approved:
    "bg-lime-100 text-lime-700 dark:bg-lime-900/50 dark:text-lime-300",
  verified:
    "bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300",
  fulfilled:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300",
  completed:
    "bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-300",

  // Changed: Received is now Blue
  received:
    "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300",

  fully_received:
    "bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300",
  partially_received:
    "bg-lime-200 text-lime-800 dark:bg-lime-950 dark:text-lime-200",
  calculated:
    "bg-cyan-200 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200",
  reviewed:
    "bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300",

  // Active
  active:
    "bg-blue-200 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  in_progress:
    "bg-indigo-200 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200",
  processing:
    "bg-purple-200 text-purple-800 dark:bg-purple-950 dark:text-purple-200",
  partial:
    "bg-sky-200 text-sky-800 dark:bg-sky-950 dark:text-sky-200",

  // Negative
  rejected:
    "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300",
  cancelled:
    "bg-rose-200 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
  expired:
    "bg-orange-200 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
  failed:
    "bg-red-200 text-red-800 dark:bg-red-950 dark:text-red-200",

  // Terminal
  closed:
    "bg-gray-100 text-gray-700 dark:bg-gray-900/50 dark:text-gray-300",
  void:
    "bg-zinc-100 text-zinc-700 dark:bg-zinc-900/50 dark:text-zinc-300",
  inactive:
    "bg-neutral-100 text-neutral-700 dark:bg-neutral-900/50 dark:text-neutral-300",

  // QC
  passed:
    "bg-emerald-200 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  on_hold:
    "bg-yellow-200 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-200",


    // quarantine
    decided:
    "bg-emerald-200 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  under_review:
    "bg-yellow-200 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-200",
    pending_review:
    "bg-fuchsia-200 text-fuchsia-800 dark:bg-fuchsia-950 dark:text-fuchsia-200",
};

const scmPriorityColors = {
  low: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
  medium: "bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300",
  high: "bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300",
  urgent: "bg-red-100 text-red-700 dark:bg-red-900/60 dark:text-red-300",
};

function titleCaseWords(text) {
  return String(text || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Renders a pill badge for SCM document statuses.
 * Uses consistent color coding from the central SCM status map.
 * Optional `label` overrides visible text (e.g. workflow step name); `status` still selects colors.
 */
export default function ScmStatusBadge({ status, label: labelOverride, className = "" }) {
  if (!status) return null;

  const label = labelOverride ? titleCaseWords(labelOverride) : titleCaseWords(status);

  const colorClass = scmStatusColors[status] || "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300";

  const truncateWhenCustom =
    labelOverride ? "max-w-[240px] truncate" : "";

  return (
    <span
      className={`inline-flex items-center rounded-full border border-current/10 px-2.5 py-0.5 text-[11px] font-semibold leading-5 ${truncateWhenCustom} ${colorClass} ${className}`}
      title={labelOverride ? String(labelOverride) : undefined}
    >
      {label}
    </span>
  );
}

/**
 * Priority pill badge for SCM documents.
 */
export function ScmPriorityBadge({ priority, className = "" }) {
  if (!priority) return null;

  const label = priority.charAt(0).toUpperCase() + priority.slice(1);
  const colorClass = scmPriorityColors[priority] || "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300";

  return (
    <span
      className={`inline-flex items-center rounded-full border border-current/10 px-2.5 py-0.5 text-[11px] font-semibold leading-5 ${colorClass} ${className}`}
    >
      {label}
    </span>
  );
}
