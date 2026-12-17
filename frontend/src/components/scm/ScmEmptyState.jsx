import React from "react";
import Icon from "@/components/ui/Icon";

/**
 * Empty state component for SCM pages when there's no data.
 * More visually rich than the default DataNotFound.
 */
export default function ScmEmptyState({
  icon = "heroicons:inbox",
  title = "No records found",
  description = "There are no items to display at this time.",
  actionLabel,
  onAction,
}) {
  return (
    <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-[28px] border border-dashed border-slate-300/90 bg-[radial-gradient(circle_at_top,_rgba(6,182,212,0.10),_transparent_35%),linear-gradient(180deg,_rgba(248,250,252,0.98),_rgba(241,245,249,0.96))] px-6 py-16 dark:border-slate-600/80 dark:bg-[radial-gradient(circle_at_top,_rgba(6,182,212,0.16),_transparent_28%),linear-gradient(180deg,_rgba(15,23,42,0.92),_rgba(30,41,59,0.88))]">
      <div className="absolute -top-8 h-20 w-20 rounded-full bg-amber-300/20 blur-2xl dark:bg-amber-400/10" />
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/80 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
        <Icon icon={icon} className="text-3xl text-slate-400 dark:text-slate-500" />
      </div>
      <h3 className="mt-4 text-lg font-bold tracking-tight text-slate-800 dark:text-slate-100">
        {title}
      </h3>
      <p className="mt-2 max-w-md text-center text-sm leading-6 text-slate-500 dark:text-slate-400">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-5 rounded-2xl bg-gradient-to-r from-cyan-600 via-emerald-500 to-amber-400 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 transition-all hover:-translate-y-0.5"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
