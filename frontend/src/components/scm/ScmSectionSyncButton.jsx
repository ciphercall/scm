import React from "react";
import clsx from "clsx";
import { ArrowPathIcon } from "@heroicons/react/24/outline";

export default function ScmSectionSyncButton({
  onClick,
  syncing = false,
  disabled = false,
  label = "Sync section",
  className,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || syncing}
      title={label}
      aria-label={label}
      className={clsx(
        "inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-200/80 bg-white/85 text-slate-500 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:text-cyan-600 dark:border-slate-700/80 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-cyan-500 dark:hover:text-cyan-300 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
    >
      <ArrowPathIcon className={clsx("h-3.5 w-3.5", syncing && "animate-spin")} />
    </button>
  );
}