import React from "react";

const TONE_STYLES = {
  cyan:
    "border-cyan-200 bg-gradient-to-br from-cyan-50 via-cyan-100 to-white dark:border-cyan-400/20 dark:from-cyan-500/35 dark:via-cyan-900/50 dark:to-slate-900",
  emerald:
    "border-emerald-200 bg-gradient-to-br from-emerald-50 via-emerald-100 to-white dark:border-emerald-400/20 dark:from-emerald-500/35 dark:via-emerald-900/50 dark:to-slate-900",
  green:
    "border-emerald-200 bg-gradient-to-br from-emerald-50 via-emerald-100 to-white dark:border-emerald-400/20 dark:from-emerald-500/35 dark:via-emerald-900/50 dark:to-slate-900",
  purple:
    "border-violet-200 bg-gradient-to-br from-violet-50 via-violet-100 to-white dark:border-violet-400/20 dark:from-violet-500/35 dark:via-violet-900/50 dark:to-slate-900",
  amber:
    "border-amber-200 bg-gradient-to-br from-amber-50 via-amber-100 to-white dark:border-amber-400/20 dark:from-amber-500/35 dark:via-amber-900/50 dark:to-slate-900",
  teal:
    "border-teal-200 bg-gradient-to-br from-teal-50 via-teal-100 to-white dark:border-teal-400/20 dark:from-teal-500/35 dark:via-teal-900/50 dark:to-slate-900",
  rose:
    "border-rose-200 bg-gradient-to-br from-rose-50 via-rose-100 to-white dark:border-rose-400/20 dark:from-rose-500/35 dark:via-rose-900/50 dark:to-slate-900",
  orange:
    "border-orange-200 bg-gradient-to-br from-orange-50 via-orange-100 to-white dark:border-orange-400/20 dark:from-orange-500/35 dark:via-orange-900/50 dark:to-slate-900",
  indigo:
    "border-indigo-200 bg-gradient-to-br from-indigo-50 via-indigo-100 to-white dark:border-indigo-400/20 dark:from-indigo-500/35 dark:via-indigo-900/50 dark:to-slate-900",
  blue:
    "border-blue-200 bg-gradient-to-br from-blue-50 via-blue-100 to-white dark:border-blue-400/20 dark:from-blue-500/35 dark:via-blue-900/50 dark:to-slate-900",
};

function formatValue(card) {
  const value = card?.value ?? 0;
  if (card?.format === "currency") {
    return `৳${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  }
  if (card?.format === "percent") {
    return `${Number(value).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
  }
  return Number(value).toLocaleString();
}

export function DashboardGradientCardGrid({ cards = [] }) {
  if (!cards.length) {
    return <p className="text-sm text-slate-400">No summary data for this period.</p>;
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-6">
      {cards.map((card) => (
        <DashboardGradientCard key={card.key || card.label} card={card} />
      ))}
    </div>
  );
}

export default function DashboardGradientCard({ card }) {
  const tone = TONE_STYLES[card.tone] || TONE_STYLES.blue;

  return (
    <div
  className={`relative overflow-hidden rounded-2xl border p-4 shadow-lg ${tone}`}
>
  <div className="absolute -right-6 -top-6 h-20 w-20 rounded-full bg-slate-900/5 blur-2xl dark:bg-white/5" />

  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-600 dark:text-slate-300">
    {card.label}
  </p>

  <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
    {formatValue(card)}
  </p>
</div>
  );
}
