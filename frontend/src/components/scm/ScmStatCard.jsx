import React from "react";
import Icon from "@/components/ui/Icon";
import ScmSectionSyncButton from "./ScmSectionSyncButton";

/**
 * Small stat card for SCM dashboards — consistent with the existing
 * Card component styling but optimised for numerical KPIs.
 */
export default function ScmStatCard({
  title,
  label,
  value,
  icon,
  iconBg = "bg-green-500/10",
  iconColor = "text-green-500",
  trend,
  trendLabel,
  className = "",
  onSync,
  syncing = false,
  syncLabel,
  syncDisabled = false,
}) {
  const heading = title ?? label;

  return (
    <div
      className={`group relative overflow-hidden rounded-[28px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_20px_45px_-28px_rgba(15,23,42,0.45)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_28px_60px_-26px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-[linear-gradient(145deg,_rgba(15,23,42,0.95),_rgba(30,41,59,0.92))] dark:shadow-[0_24px_60px_-32px_rgba(2,6,23,0.85)] ${className}`}
    >
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-500 via-emerald-500 to-amber-500 opacity-80" />
      <div className="absolute -right-10 top-8 h-24 w-24 rounded-full bg-slate-100/70 blur-2xl transition-transform duration-300 group-hover:scale-125 dark:bg-cyan-400/10" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="mb-2 truncate text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
            {heading ?? "Metric"}
          </p>
          <h3 className="text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            {value ?? "—"}
          </h3>
          {trendLabel && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              {trend === "up" && (
                <Icon
                  icon="heroicons:arrow-trending-up"
                  className="text-emerald-500"
                />
              )}
              {trend === "down" && (
                <Icon
                  icon="heroicons:arrow-trending-down"
                  className="text-red-500"
                />
              )}
              {trendLabel}
            </p>
          )}
        </div>
        {(icon || onSync) && (
          <div className="relative z-10 flex flex-shrink-0 items-start gap-2">
            {onSync && (
              <ScmSectionSyncButton
                onClick={onSync}
                syncing={syncing}
                disabled={syncDisabled}
                label={syncLabel || (heading ? `Sync ${heading}` : "Sync metric")}
                className="h-8 w-8"
              />
            )}
            {icon && (
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-2xl ring-1 ring-inset ring-white/40 dark:ring-slate-200/10 ${iconBg}`}
              >
                <Icon icon={icon} className={`text-xl ${iconColor}`} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
