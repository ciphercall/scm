import React, { useMemo } from "react";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import { ScmEmptyState, ScmStatCard, ScmSectionSyncButton } from "@/components/scm";
import Icon from "@/components/ui/Icon";
import useDarkMode from "@/hooks/useDarkMode";
import {
  C,
  MOVEMENT_GROUPS,
  POOL_META,
  PROD_COLOR_KEYS,
  fmtCompact,
  fmtCurrency,
  fmtNumber,
  shortDate,
} from "./stockInsightsUtils";

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
);

function PoolPill({ active, label, qty, color, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition ${
        active
          ? "border-emerald-500 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-400 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-300"
          : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
      }`}
    >
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      {label}
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-700 dark:text-slate-200">
        {fmtCompact(qty)}
      </span>
    </button>
  );
}

function MiniTile({ label, qty, value, icon, tone }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800/60">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        <Icon icon={icon} className={`text-sm ${tone}`} />
        {label}
      </div>
      <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{fmtCompact(qty)}</p>
      <p className="text-xs text-slate-500 dark:text-slate-400">{fmtCurrency(value)}</p>
    </div>
  );
}

export default function StockInsightsOverview({ data, loading, pool, onPoolChange, onRefresh }) {
  const [isDark] = useDarkMode();

  const chartTheme = useMemo(
    () => ({
      axis: isDark ? "#94a3b8" : "#64748b",
      grid: isDark ? "rgba(148,163,184,0.14)" : "rgba(148,163,184,0.22)",
      tooltip: {
        backgroundColor: "rgba(15,23,42,0.92)",
        titleColor: "#e2e8f0",
        bodyColor: "#cbd5e1",
        borderColor: "rgba(255,255,255,0.08)",
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
      },
    }),
    [isDark],
  );

  const kpis = data?.kpis || {};
  const pools = data?.poolBreakdown || [];
  const conditions = data?.conditionBreakdown || [];
  const sectors = data?.sectorBreakdown || [];
  const trend = data?.trend || [];
  const topMovers = data?.topMovers || [];
  const movementByType = data?.movementByType || [];

  const poolDoughnut = useMemo(() => {
    const rows = pools.filter((entry) => Number(entry.qty) > 0);

    return {
      labels: rows.map((entry) => POOL_META[entry.key]?.label || entry.label),
      datasets: [
        {
          data: rows.map((entry) => Number(entry.qty)),
          backgroundColor: rows.map((entry, index) => POOL_META[entry.key]?.color || C[PROD_COLOR_KEYS[index % PROD_COLOR_KEYS.length]].s),
          borderWidth: 0,
        },
      ],
    };
  }, [pools]);

  const trendChart = useMemo(
    () => ({
      labels: trend.map((entry) => shortDate(entry.date)),
      datasets: [
        {
          label: "In",
          data: trend.map((entry) => Number(entry.inQty)),
          borderColor: C.skyBlue.s,
          backgroundColor: C.skyBlue.f,
          fill: true,
          tension: 0.35,
          pointRadius: 0,
        },
        {
          label: "Out",
          data: trend.map((entry) => Number(entry.outQty)),
          borderColor: C.rose.s,
          backgroundColor: C.rose.f,
          fill: true,
          tension: 0.35,
          pointRadius: 0,
        },
      ],
    }),
    [trend],
  );

  const sectorChart = useMemo(() => {
    const rows = sectors.slice(0, 8);

    return {
      labels: rows.map((entry) => (entry.name?.length > 26 ? `${entry.name.slice(0, 25)}…` : entry.name)),
      datasets: [
        {
          label: "Value",
          data: rows.map((entry) => Number(entry.value)),
          backgroundColor: rows.map((_, index) => C[PROD_COLOR_KEYS[index % PROD_COLOR_KEYS.length]].s),
          borderRadius: 6,
          maxBarThickness: 22,
        },
      ],
    };
  }, [sectors]);

  const groupTotals = useMemo(() => {
    const byType = new Map(movementByType.map((entry) => [entry.type, entry]));

    return MOVEMENT_GROUPS.map((group) => {
      let inQty = 0;
      let outQty = 0;
      let count = 0;

      group.types.forEach((type) => {
        const entry = byType.get(type);
        if (!entry) {
          return;
        }

        inQty += Number(entry.inQty || 0);
        outQty += Number(entry.outQty || 0);
        count += Number(entry.count || 0);
      });

      return { ...group, inQty, outQty, count };
    }).filter((group) => group.count > 0);
  }, [movementByType]);

  if (!data) {
    return (
      <ScmEmptyState
        icon="heroicons:chart-pie"
        title="No insight data yet"
        description={loading ? "Loading stock insight aggregates…" : "Adjust the filters and run the search again."}
      />
    );
  }

  const windowLabel = data?.window?.startDate ? `${data.window.startDate} → ${data.window.endDate}` : "";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <PoolPill
            active={pool === ""}
            label="All pools"
            qty={kpis.totalQty}
            color={C.emerald.s}
            onClick={() => onPoolChange("")}
          />
          {pools.map((entry) => (
            <PoolPill
              key={entry.key}
              active={pool === entry.key}
              label={POOL_META[entry.key]?.label || entry.label}
              qty={entry.qty}
              color={POOL_META[entry.key]?.color || C.slate.s}
              onClick={() => onPoolChange(pool === entry.key ? "" : entry.key)}
            />
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>{windowLabel} movement window</span>
          <ScmSectionSyncButton
            onClick={onRefresh}
            syncing={loading}
            disabled={loading}
            label="Sync stock overview"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <ScmStatCard
          title="Stock value"
          value={fmtCurrency(kpis.totalValue)}
          icon="heroicons:banknotes"
          trendLabel="Current holdings across matching pools"
        />
        <ScmStatCard
          title="Stock quantity"
          value={fmtNumber(kpis.totalQty)}
          icon="heroicons:cube-transparent"
          iconBg="bg-sky-500/10"
          iconColor="text-sky-500"
          trendLabel={`${fmtNumber(pools.length)} pools in view`}
        />
        <ScmStatCard
          title="Products"
          value={fmtNumber(kpis.products)}
          icon="heroicons:tag"
          iconBg="bg-violet-500/10"
          iconColor="text-violet-500"
          trendLabel="Distinct products with stock"
        />
        <ScmStatCard
          title="Locations"
          value={fmtNumber(kpis.sectors)}
          icon="heroicons-outline:office-building"
          iconBg="bg-amber-500/10"
          iconColor="text-amber-500"
          trendLabel="Sectors holding stock"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {conditions.map((entry) => (
          <MiniTile
            key={entry.key}
            label={entry.label}
            qty={entry.qty}
            value={entry.value}
            icon={entry.key === "used" ? "heroicons:arrow-path" : "heroicons:check-badge"}
            tone={entry.key === "used" ? "text-violet-500" : "text-emerald-500"}
          />
        ))}
        {pools
          .filter((entry) => entry.key !== "available")
          .map((entry) => (
            <MiniTile
              key={entry.key}
              label={POOL_META[entry.key]?.label || entry.label}
              qty={entry.qty}
              value={entry.value}
              icon={POOL_META[entry.key]?.icon || "heroicons:cube"}
              tone="text-slate-500"
            />
          ))}
      </div>

      {groupTotals.length ? (
        <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800/60">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Movement in window
            </span>
            {groupTotals.map((group) => (
              <span
                key={group.key}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 dark:bg-slate-700/60"
              >
                <span className="font-semibold">{group.label}</span>
                <span className="text-emerald-600 dark:text-emerald-400">+{fmtCompact(group.inQty)}</span>
                <span className="text-rose-600 dark:text-rose-400">-{fmtCompact(group.outQty)}</span>
                <span className="text-slate-400">{fmtNumber(group.count)} rows</span>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Stock by pool</h3>
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">Current quantity split across stock pools</p>
          <div className="h-64">
            {poolDoughnut.labels.length ? (
              <Doughnut
                key={isDark ? "dark" : "light"}
                data={poolDoughnut}
                options={{
                  maintainAspectRatio: false,
                  plugins: {
                    legend: {
                      position: "bottom",
                      labels: { color: chartTheme.axis, boxWidth: 12, font: { size: 11 } },
                    },
                    tooltip: chartTheme.tooltip,
                  },
                }}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">No stock rows</div>
            )}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Daily movement trend</h3>
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">Inbound vs outbound quantity inside the window</p>
          <div className="h-64">
            {trend.length ? (
              <Line
                key={isDark ? "dark" : "light"}
                data={trendChart}
                options={{
                  maintainAspectRatio: false,
                  plugins: {
                    legend: {
                      position: "bottom",
                      labels: { color: chartTheme.axis, boxWidth: 12, font: { size: 11 } },
                    },
                    tooltip: chartTheme.tooltip,
                  },
                  scales: {
                    x: { grid: { display: false }, ticks: { color: chartTheme.axis, font: { size: 10 } } },
                    y: {
                      grid: { color: chartTheme.grid },
                      ticks: { color: chartTheme.axis, font: { size: 10 }, callback: (value) => fmtCompact(value) },
                    },
                  },
                }}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No movement in this window
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Top sectors by value</h3>
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">Where the matched stock currently sits</p>
          <div className="h-64">
            {sectorChart.labels.length ? (
              <Bar
                key={isDark ? "dark" : "light"}
                data={sectorChart}
                options={{
                  indexAxis: "y",
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false }, tooltip: chartTheme.tooltip },
                  scales: {
                    x: {
                      grid: { color: chartTheme.grid },
                      ticks: { color: chartTheme.axis, font: { size: 10 }, callback: (value) => fmtCompact(value) },
                    },
                    y: { grid: { display: false }, ticks: { color: chartTheme.axis, font: { size: 10 } } },
                  },
                }}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">No sector stock</div>
            )}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Top movers</h3>
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">Products with the highest movement in the window</p>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-1.5 pr-2">Product</th>
                  <th className="py-1.5 pr-2 text-right">In</th>
                  <th className="py-1.5 pr-2 text-right">Out</th>
                  <th className="py-1.5 pr-2 text-right">Value</th>
                  <th className="py-1.5 text-right">Rows</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {topMovers.length ? (
                  topMovers.map((entry) => (
                    <tr key={entry.productId} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                      <td className="max-w-[220px] truncate py-1.5 pr-2 text-slate-800 dark:text-slate-100">
                        {entry.name}
                        {entry.sku ? (
                          <span className="ml-1 text-[11px] uppercase text-slate-400">{entry.sku}</span>
                        ) : null}
                      </td>
                      <td className="py-1.5 pr-2 text-right text-emerald-600 dark:text-emerald-400">
                        {fmtCompact(entry.inQty)}
                      </td>
                      <td className="py-1.5 pr-2 text-right text-rose-600 dark:text-rose-400">
                        {fmtCompact(entry.outQty)}
                      </td>
                      <td className="py-1.5 pr-2 text-right text-slate-700 dark:text-slate-200">
                        {fmtCurrency(entry.value)}
                      </td>
                      <td className="py-1.5 text-right text-slate-500 dark:text-slate-400">
                        {fmtNumber(entry.movements)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-sm text-slate-400">
                      No movements in this window
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
