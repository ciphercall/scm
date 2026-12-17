import React from "react";
import { ScmEmptyState, ScmPageSkeleton } from "@/components/scm";
import Icon from "@/components/ui/Icon";
import { fmtCompact, fmtCurrency, fmtNumber } from "./stockInsightsUtils";

const DIRECTION_META = {
  in: {
    icon: "heroicons:arrow-down-left",
    label: "in",
    tone: "text-emerald-600 dark:text-emerald-400",
    chip: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  },
  out: {
    icon: "heroicons:arrow-up-right",
    label: "out",
    tone: "text-rose-600 dark:text-rose-400",
    chip: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  },
  net: {
    icon: "heroicons:arrows-right-left",
    label: "net",
    tone: "text-sky-600 dark:text-sky-400",
    chip: "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
  },
};

function MetricCard({ metric }) {
  const meta = DIRECTION_META[metric?.direction] || DIRECTION_META.net;
  const isNet = metric?.direction === "net";
  const qty = Number(metric?.qty) || 0;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {metric?.label}
        </p>
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${meta.chip}`}>
          <Icon icon={meta.icon} className="text-xs" />
          {meta.label}
        </span>
      </div>

      <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
        {isNet && qty > 0 ? "+" : ""}
        {fmtCompact(qty)}
      </p>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">quantity</p>

      <div className="mt-3 flex items-center justify-between border-t border-dashed border-slate-200 pt-2 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
        <span>
          {metric?.count === null || metric?.count === undefined
            ? "— movements"
            : `${fmtNumber(metric.count)} movements`}
        </span>
        <span className="font-medium">{fmtCurrency(metric?.value)}</span>
      </div>
    </div>
  );
}

function ProductScopeSection({ scope }) {
  if (!scope) {
    return null;
  }

  const mode = scope.mode || "all";
  const products = Array.isArray(scope.products) ? scope.products : [];
  const heading =
    mode === "all"
      ? "All products"
      : mode === "picks"
        ? "Selected products (flow trace)"
        : "Selected product";

  return (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-emerald-600 dark:text-emerald-400">
            <Icon icon="heroicons:tag" className="text-base" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              {heading}
            </p>
            <p className="text-xs text-emerald-800/80 dark:text-emerald-200/80">
              Every count below is scoped to this product selection.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {products.map((product) => (
            <span
              key={`${product?.id}-${product?.label}`}
              className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 dark:border-emerald-900/60 dark:bg-slate-900 dark:text-slate-200"
            >
              {product?.color ? (
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: product.color }}
                />
              ) : (
                <Icon icon="heroicons:cube" className="text-xs text-emerald-600 dark:text-emerald-400" />
              )}
              <span className="max-w-[260px] truncate">{product?.label || "—"}</span>
            </span>
          ))}

          {mode === "hierarchy" && scope.summary ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 dark:border-emerald-900/60 dark:bg-slate-900 dark:text-slate-200">
              <Icon icon="heroicons:folder" className="text-xs text-emerald-600 dark:text-emerald-400" />
              <span className="max-w-[320px] truncate">{scope.summary}</span>
            </span>
          ) : null}

          {mode === "all" ? (
            <span className="rounded-full border border-dashed border-emerald-300 bg-white/70 px-3 py-1 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-slate-900/60 dark:text-emerald-200">
              No product filter applied
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function StockInsightsCategoryTab({ summary, loading, productScope = null }) {
  if (!summary) {
    if (loading) {
      return <ScmPageSkeleton variant="table" />;
    }

    return (
      <ScmEmptyState
        icon="heroicons:chart-bar"
        title="No category counts yet"
        description="Pick movement categories in the filters to see their rollups here."
      />
    );
  }

  const metrics = Array.isArray(summary.metrics) ? summary.metrics : [];
  const totals = summary.totals || {};

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
        <div>
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {summary.label} totals
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Counts follow the active filters — sectors, movement categories, dates, product
            hierarchy, condition, batch and search.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {fmtNumber(totals.count)} movements
          </span>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {fmtCompact(totals.qty)} qty
          </span>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {fmtCurrency(totals.value)}
          </span>
        </div>
      </div>

      <ProductScopeSection scope={productScope} />

      {metrics.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {metrics.map((metric) => (
            <MetricCard key={metric.key} metric={metric} />
          ))}
        </div>
      ) : (
        <ScmEmptyState
          icon="heroicons:chart-bar"
          title="No metrics for this category"
          description="This category has no matching movements in the current window."
        />
      )}
    </section>
  );
}
