import React from "react";

const toneMap = {
  sky: {
    badge:
      "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
    hero:
      "bg-[radial-gradient(circle_at_top_left,_rgba(14,165,233,0.18),_transparent_28%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.95))] dark:bg-[radial-gradient(circle_at_top_left,_rgba(14,165,233,0.14),_transparent_24%),linear-gradient(135deg,_rgba(15,23,42,0.97),_rgba(30,41,59,0.94))]",
  },
  emerald: {
    badge:
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
    hero:
      "bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.18),_transparent_28%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.95))] dark:bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.14),_transparent_24%),linear-gradient(135deg,_rgba(15,23,42,0.97),_rgba(30,41,59,0.94))]",
  },
  amber: {
    badge:
      "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
    hero:
      "bg-[radial-gradient(circle_at_top_left,_rgba(245,158,11,0.18),_transparent_28%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.95))] dark:bg-[radial-gradient(circle_at_top_left,_rgba(245,158,11,0.14),_transparent_24%),linear-gradient(135deg,_rgba(15,23,42,0.97),_rgba(30,41,59,0.94))]",
  },
  violet: {
    badge:
      "bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300",
    hero:
      "bg-[radial-gradient(circle_at_top_left,_rgba(139,92,246,0.18),_transparent_28%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.95))] dark:bg-[radial-gradient(circle_at_top_left,_rgba(139,92,246,0.14),_transparent_24%),linear-gradient(135deg,_rgba(15,23,42,0.97),_rgba(30,41,59,0.94))]",
  },
};

export default function ManagementWorkspace({
  tone = "sky",
  eyebrow,
  title,
  description,
  metrics = [],
  actionSlot,
  children,
}) {
  const palette = toneMap[tone] || toneMap.sky;

  return (
    <div className="space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6">
      <section
        className={`rounded-[24px] border border-slate-200/80 p-4 shadow-[0_24px_70px_-46px_rgba(15,23,42,0.5)] sm:rounded-[30px] sm:p-6 dark:border-slate-700/80 ${palette.hero}`}
      >
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="max-w-3xl">
            {eyebrow ? (
              <div
                className={`inline-flex rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] shadow-sm ring-1 ring-slate-200/70 dark:ring-slate-700/70 ${palette.badge}`}
              >
                {eyebrow}
              </div>
            ) : null}
            <h1 className="mt-4 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {title}
            </h1>
            {description ? (
              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600 sm:leading-7 dark:text-slate-300">
                {description}
              </p>
            ) : null}
          </div>
          {actionSlot ? (
            <div className="flex w-full flex-wrap items-stretch gap-3 xl:w-auto xl:justify-end">
              {actionSlot}
            </div>
          ) : null}
        </div>

        {metrics.length ? (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {metrics.map((metric) => (
              <div
                key={metric.label}
                className="rounded-2xl border border-white/80 bg-white/85 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/80"
              >
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  {metric.label}
                </div>
                <div className="mt-2 text-xl font-black text-slate-900 sm:text-2xl dark:text-white">
                  {metric.value}
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {children}
    </div>
  );
}