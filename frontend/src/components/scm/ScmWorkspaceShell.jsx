import React from "react";
import ScmPageHeader from "./ScmPageHeader";
import ScmSectionSyncButton from "./ScmSectionSyncButton";

const HERO_TONE_CLASSES = {
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  cyan: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300",
  amber: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  rose: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  violet: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
};

const STAT_TONE_CLASSES = {
  slate: "border-slate-200/80 bg-slate-50/90 text-slate-900 dark:border-slate-700/70 dark:bg-slate-950/40 dark:text-white",
  cyan: "border-cyan-200/80 bg-cyan-50/90 text-cyan-950 dark:border-cyan-900/40 dark:bg-cyan-950/20 dark:text-cyan-100",
  emerald: "border-emerald-200/80 bg-emerald-50/90 text-emerald-950 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-100",
  amber: "border-amber-200/80 bg-amber-50/90 text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-100",
  rose: "border-rose-200/80 bg-rose-50/90 text-rose-950 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-100",
  violet: "border-violet-200/80 bg-violet-50/90 text-violet-950 dark:border-violet-900/40 dark:bg-violet-950/20 dark:text-violet-100",
};

function resolveHeroTone(tone) {
  return HERO_TONE_CLASSES[tone] || HERO_TONE_CLASSES.slate;
}

function resolveStatTone(tone) {
  return STAT_TONE_CLASSES[tone] || STAT_TONE_CLASSES.slate;
}

function SummaryChip({ label, tone = "slate" }) {
  if (!label) {
    return null;
  }

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${resolveHeroTone(tone)}`}>
      {label}
    </span>
  );
}

function StatCard({ title, value, note, tone = "slate" }) {
  return (
    <div className={`rounded-[20px] border p-3.5 ${resolveStatTone(tone)}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-current/75">{title}</p>
      <div className="mt-1.5 text-2xl font-black text-current">{value}</div>
      {note ? <p className="mt-1.5 text-xs leading-5 text-current/80">{note}</p> : null}
    </div>
  );
}

export function ScmWorkspacePanel({
  eyebrow,
  title,
  description,
  children,
  onSync,
  syncing = false,
  syncDisabled = false,
  syncLabel,
  className = "",
}) {
  return (
    <section className={`min-w-0 rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90 ${className}`}>
      {(eyebrow || title || description || onSync) && (
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            {eyebrow ? (
              <div className="mb-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {eyebrow}
              </div>
            ) : null}
            {title ? <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">{title}</h3> : null}
            {description ? <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p> : null}
          </div>
          {onSync ? (
            <ScmSectionSyncButton
              onClick={onSync}
              syncing={syncing}
              disabled={syncDisabled}
              label={syncLabel || (title ? `Sync ${title}` : "Sync panel")}
            />
          ) : null}
        </div>
      )}
      {children}
    </section>
  );
}

export default function ScmWorkspaceShell({
  title,
  subtitle,
  pageActions,
  sectionLabel = "Product settings",
  heroTitle,
  heroDescription,
  chips = [],
  stats = [],
  filterBar,
  mainContent,
  sideContent,
  belowContent,
  onSync,
  syncing = false,
  syncDisabled = false,
  syncLabel,
}) {
  const safeStats = Array.isArray(stats) ? stats.filter((item) => item && item.title) : [];
  const safeChips = Array.isArray(chips) ? chips.filter(Boolean) : [];

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader title={title} subtitle={subtitle}>
        {pageActions}
      </ScmPageHeader>

      <section className="rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="inline-flex rounded-full bg-teal-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-teal-700 dark:bg-teal-900/30 dark:text-teal-300">
              {sectionLabel}
            </div>
            <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              {heroTitle || title}
            </h2>
            {heroDescription ? (
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
                {heroDescription}
              </p>
            ) : null}
          </div>

          <div className="flex items-start gap-3 lg:justify-end">
            {safeChips.length ? (
              <div className="flex flex-wrap gap-2 lg:max-w-[360px] lg:justify-end">
                {safeChips.map((chip) => (
                  <SummaryChip
                    key={chip.key || chip.label}
                    label={chip.label || chip}
                    tone={chip.tone}
                  />
                ))}
              </div>
            ) : null}
            {onSync ? (
              <ScmSectionSyncButton
                onClick={onSync}
                syncing={syncing}
                disabled={syncDisabled}
                label={syncLabel || `Sync ${title || "workspace"}`}
              />
            ) : null}
          </div>
        </div>

        {safeStats.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {safeStats.map((stat) => (
              <StatCard
                key={stat.key || stat.title}
                title={stat.title}
                value={stat.value}
                note={stat.note}
                tone={stat.tone}
              />
            ))}
          </div>
        ) : null}
      </section>

      {filterBar}

      {sideContent ? (
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.55fr)_320px]">
          <div className="min-w-0 space-y-4">
            {mainContent}
            {belowContent}
          </div>
          <div className="min-w-0 space-y-4">{sideContent}</div>
        </div>
      ) : (
        <div className="min-w-0 space-y-4">
          {mainContent}
          {belowContent}
        </div>
      )}
    </div>
  );
}