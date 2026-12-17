import React from "react";
import Icon from "@/components/ui/Icon";
import { ScmDateRangePicker } from "@/components/scm";
import { useDashboardFilter } from "../context/DashboardFilterContext";

const PRESETS = [
  { key: "today", label: "Today" },
  { key: "last_3_days", label: "Last 3 Days" },
  { key: "last_7_days", label: "Last 7 Days" },
  { key: "last_15_days", label: "Last 15 Days" },
  { key: "last_30_days", label: "Last 30 Days" },
];

export default function DashboardFilterBar({
  title,
  icon = "heroicons:chart-bar-square",
}) {
  const { range, setPreset, setManualRange, refresh } = useDashboardFilter();

  return (
    <section className="flex flex-col gap-4 border-b border-slate-200 pb-4 dark:border-slate-700 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-100 to-indigo-200 text-cyan-700 dark:from-cyan-500/30 dark:to-indigo-600/40 dark:text-cyan-200">
          <Icon icon={icon} className="text-2xl" />
        </span>

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Dashboard
          </p>

          <h1 className="text-2xl font-black text-slate-900 dark:text-white">
            {title}
          </h1>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => setPreset(preset.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                range.preset === preset.key
                  ? "bg-cyan-500 text-white dark:text-slate-950"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <ScmDateRangePicker
          startDate={range.startDate}
          endDate={range.endDate}
          onRangeChange={({ startDate, endDate }) => {
            if (startDate && endDate) {
              setManualRange(startDate, endDate);
            }
          }}
        />

        <button
          type="button"
          onClick={refresh}
          title="Refresh"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-lg transition hover:scale-105"
        >
          <Icon icon="heroicons:arrow-path" className="text-xl" />
        </button>
      </div>
    </section>
  );
}