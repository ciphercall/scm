import React from "react";
import clsx from "clsx";

/**
 * Compact gradient stat card for a one-line overview row.
 * Local to this dashboard so we don't touch the shared SimpleCard component.
 */
export default function StatCard({ title, value, icon, gradient }) {
  return (
    <div
      className={clsx(
        "flex min-w-0 flex-col justify-between rounded-lg bg-gradient-to-br p-2.5 text-white shadow-md",
        gradient,
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <p className="truncate text-[9.5px] font-medium leading-tight text-white/85">{title}</p>
        {icon && <span className="shrink-0 opacity-80 [&>svg]:h-3.5 [&>svg]:w-3.5">{icon}</span>}
      </div>
      <p className="mt-1 truncate text-base font-bold leading-none">{value}</p>
    </div>
  );
}
