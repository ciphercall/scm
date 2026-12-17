import React from "react";
import { ScmEmptyState } from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { InputField } from "@/components/ui/FromField";
import Icon from "@/components/ui/Icon";
import { formatQty } from "./purchaseRequisitionPlannerUtils";

/* ------------------------------------------------------------------ */
/* Left card body: recheck lines grouped Category -> Product -> rows   */
/* ------------------------------------------------------------------ */
export function RecheckLinesGrid({ recheck }) {
  const {
    loading, error, search, setSearch, showInactive, setShowInactive, reload,
    groups, plans, isSelectable, setSelection, updatePlan, summary,
  } = recheck;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-700">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          placeholder="Search recheck no, product, sector…"
          className="w-64 rounded-md border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-600 dark:bg-slate-900"
        />
        <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 shadow-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
            className="h-3 w-3 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
          />
          Show fully processed
        </label>
        <button
          type="button"
          onClick={reload}
          disabled={loading}
          className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300"
        >
          Reload
        </button>
        <span className="ml-auto text-[11px] text-slate-500">
          {summary.lineCount} recheck lines
        </span>
      </div>

      {error && (
        <div className="m-2 rounded-lg border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">Loading…</div>
      ) : !groups.length ? (
        <div className="flex min-h-[12rem] flex-1 flex-col items-center justify-center p-8">
          <ScmEmptyState
            icon="heroicons:rectangle-stack"
            title="No recheck lines"
            description="No recheck lines are waiting for a requisition."
          />
        </div>
      ) : (
        <div
          className="min-h-0 flex-1 space-y-2 overflow-y-auto overflow-x-hidden p-2"
          style={{ scrollbarWidth: "thin", WebkitOverflowScrolling: "touch" }}
        >
          {groups.map((group) => (
            <details
              key={group.groupName}
              open
              className="group/g overflow-hidden rounded-xl border border-slate-200/60 bg-white shadow-sm dark:border-slate-700/60 dark:bg-slate-900/50"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 border-l-4 border-emerald-400 bg-slate-50/70 px-3 py-2 transition hover:bg-emerald-50/50 dark:border-emerald-500 dark:bg-slate-800/60 dark:hover:bg-emerald-500/5">
                <div className="flex min-w-0 items-center gap-2">
                  <Icon
                    icon="heroicons:chevron-right"
                    className="shrink-0 text-xs text-emerald-500 transition group-open/g:rotate-90"
                  />
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                    <Icon icon="heroicons:folder-open" className="text-[12px]" />
                  </span>
                  <span className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                    {group.groupName}
                  </span>
                </div>
                <span className="shrink-0 rounded-full bg-emerald-500 px-2 py-0.5 text-[12px] font-bold text-white">
                  {group.lineCount}
                </span>
              </summary>

              <div className="space-y-1.5 px-2 pb-2 pt-1.5">
                {group.products.map((product) => {
                  const selectable = product.lines.filter(isSelectable);
                  const allSelected =
                    selectable.length > 0 &&
                    selectable.every((l) => plans[l.quarantineItemId]?.selected);
                  return (
                    <div
                      key={`${group.groupName}:${product.productId}`}
                      className="overflow-hidden rounded-lg border border-slate-200/60 shadow-sm dark:border-slate-700/60"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/60 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800/80">
                        <label className="flex min-w-0 cursor-pointer items-center gap-1.5 text-[12px] font-bold text-slate-700 dark:text-slate-200">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            disabled={!selectable.length}
                            onChange={(e) => setSelection(selectable, e.target.checked)}
                            className="h-3 w-3 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <Icon icon="heroicons:cube-transparent" className="text-[12px] text-slate-400" />
                          <span className="truncate">{product.productName}</span>
                          {product.productCode ? (
                            <span className="text-[10px] font-normal text-slate-400">{product.productCode}</span>
                          ) : null}
                        </label>
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[12px] font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                          {selectable.length}
                        </span>
                      </div>

                      <div className="overflow-x-auto" style={{ scrollbarWidth: "thin" }}>
                        <table className="w-full text-left text-[12px]" style={{ minWidth: "560px" }}>
                          <thead className="border-b border-slate-200 bg-slate-50 text-[12px] uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                            <tr>
                              <th className="w-7 px-1.5 py-1.5"></th>
                              <th className="px-2 py-1.5 font-bold">Recheck</th>
                              <th className="px-2 py-1.5 font-bold">Sector</th>
                              <th className="px-2 py-1.5 font-bold">Decision</th>
                              <th className="px-2 py-1.5 text-right font-bold">Rechk qty</th>
                              <th className="px-2 py-1.5 text-right font-bold">Done</th>
                              <th className="px-2 py-1.5 text-right font-bold">Outst.</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {product.lines.map((line) => {
                              const plan = plans[line.quarantineItemId] || {};
                              const done = !isSelectable(line);
                              return (
                                <tr
                                  key={line.quarantineItemId}
                                  className={`transition ${
                                    plan.selected
                                      ? "bg-emerald-50/70 dark:bg-emerald-500/10"
                                      : "bg-white dark:bg-slate-900"
                                  } ${done ? "opacity-50" : ""}`}
                                >
                                  <td className="px-1.5 py-1.5">
                                    <input
                                      type="checkbox"
                                      disabled={done}
                                      checked={!!plan.selected}
                                      onChange={(e) =>
                                        updatePlan(line.quarantineItemId, { selected: e.target.checked })
                                      }
                                      className="h-3 w-3 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                    />
                                  </td>
                                  <td className="px-2 py-1.5 font-semibold text-slate-800 dark:text-slate-100">
                                    {line.recheckNo}
                                  </td>
                                  <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300">
                                    {line.sectorName || "—"}
                                  </td>
                                  <td className="px-2 py-1.5 capitalize text-slate-600 dark:text-slate-300">
                                    {line.decision}
                                  </td>
                                  <td className="px-2 py-1.5 text-right">
                                    {formatQty(line.recheckQty)}{" "}
                                    <span className="text-[10px] text-slate-400">{line.unit}</span>
                                  </td>
                                  <td className="px-2 py-1.5 text-right">{formatQty(line.processedQty)}</td>
                                  <td className="px-2 py-1.5 text-right font-bold text-emerald-700 dark:text-emerald-300">
                                    {formatQty(line.outstandingQty)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Processing Bucket body (replaces the request bucket on this tab)   */
/* ------------------------------------------------------------------ */
export function RecheckBucket({ recheck }) {
  const { bucketRows, plans, updatePlan, removeFromBucket } = recheck;

  if (!bucketRows.length) {
    return (
      <div className="flex min-h-[12rem] flex-1 flex-col items-center justify-center p-6">
        <ScmEmptyState
          icon="heroicons:inbox-stack"
          title="No rows staged"
          description="Select recheck lines to stage them here."
        />
      </div>
    );
  }

  return (
    <div
      className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800"
      style={{ scrollbarWidth: "thin", WebkitOverflowScrolling: "touch" }}
    >
      {bucketRows.map(({ category, rows }) => (
        <div key={category} className="px-2 py-2">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded bg-violet-100 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
                <Icon icon="heroicons:tag" className="text-[10px]" />
              </span>
              <h3 className="text-[10px] font-bold text-slate-900 dark:text-white">{category}</h3>
            </div>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {rows.length} lines
            </span>
          </div>
          <div
            className="overflow-x-auto rounded-lg border border-slate-200/70 dark:border-slate-700/70"
            style={{ scrollbarWidth: "thin" }}
          >
            <table className="w-full table-fixed text-left text-[10px]" style={{ minWidth: "560px" }}>
              <colgroup>
                <col style={{ width: "32px" }} />
                <col style={{ width: "72px" }} />
                <col style={{ width: "30%" }} />
                <col style={{ width: "48px" }} />
                <col style={{ width: "80px" }} />
                <col style={{ width: "20%" }} />
                <col style={{ width: "28px" }} />
              </colgroup>
              <thead className="border-b border-slate-200 bg-slate-50 text-[9px] uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                <tr>
                  <th className="px-1.5 py-1 text-center font-bold">SL</th>
                  <th className="px-1.5 py-1 font-bold">Action</th>
                  <th className="px-1.5 py-1 font-bold">Product</th>
                  <th className="px-1.5 py-1 font-bold">Unit</th>
                  <th className="px-1.5 py-1 font-bold text-sky-600">Purch.</th>
                  <th className="px-1.5 py-1 font-bold">Note</th>
                  <th className="px-1.5 py-1.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map(({ line, serial }) => {
                  const plan = plans[line.quarantineItemId] || {};
                  return (
                    <tr
                      key={line.quarantineItemId}
                      className="bg-white transition hover:bg-slate-50/80 dark:bg-slate-900 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-1.5 py-1 text-center align-middle font-semibold text-slate-500 dark:text-slate-400">
                        {serial}
                      </td>
                      <td className="px-1.5 py-1 align-middle">
                        <span className="inline-flex items-center rounded-md bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:bg-teal-900/40 dark:text-teal-300">
                          Purchase
                        </span>
                      </td>
                      <td className="overflow-hidden px-1.5 py-1 align-middle">
                        <div className="truncate font-bold text-slate-900 dark:text-white">
                          {line.productName}
                        </div>
                        <div className="truncate text-[9px] text-slate-400">
                          {line.recheckNo} · {line.sectorName || "—"} · max{" "}
                          {formatQty(line.outstandingQty)}
                        </div>
                      </td>
                      <td className="px-1.5 py-1 align-middle text-slate-600 dark:text-slate-300">
                        {line.unit || "—"}
                      </td>
                      <td className="px-1.5 py-1 align-middle">
                        <InputField
                          type="number"
                          min="0"
                          max={line.outstandingQty}
                          step="0.0001"
                          value={plan.purchaseQty ?? ""}
                          onChange={(e) =>
                            updatePlan(line.quarantineItemId, { purchaseQty: e.target.value })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              e.currentTarget.blur();
                            }
                          }}
                          style={{ width: "80px" }}
                          className="text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </td>
                      <td className="px-1.5 py-1 align-middle">
                        <InputField
                          value={plan.remarks ?? ""}
                          placeholder="Line note"
                          onChange={(e) =>
                            updatePlan(line.quarantineItemId, { remarks: e.target.value })
                          }
                          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                          className="text-[10px]"
                        />
                      </td>
                      <td className="px-1.5 py-1.5 text-right align-middle">
                        <button
                          type="button"
                          onClick={() => removeFromBucket(line.quarantineItemId)}
                          title="Remove"
                          className="inline-flex items-center justify-center rounded p-1 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/10"
                        >
                          <Icon icon="heroicons:x-mark" className="text-xs" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sticky bottom bar for the Recheck tab                              */
/* ------------------------------------------------------------------ */
export function RecheckActionBar({ recheck, onSubmit, onCancel, disabled }) {
  const { summary, saving, loading } = recheck;
  return (
    <div className="sticky bottom-0 z-20 rounded-2xl border border-slate-200/80 bg-white/95 px-5 py-3.5 shadow-[0_-12px_40px_-12px_rgba(15,23,42,0.25)] backdrop-blur-md dark:border-slate-700/60 dark:bg-slate-900/95">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Icon icon="heroicons:inbox-stack" className="text-sm" />
            {summary.selectedCount} staged
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1.5 font-bold text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">
            <Icon icon="heroicons:shopping-cart" className="text-sm" />
            {formatQty(summary.selectedQty)} purchase
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1.5 font-bold text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
            <Icon icon="heroicons:tag" className="text-sm" />
            {summary.categoryCount} PR{summary.categoryCount === 1 ? "" : "s"}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <ScmActionButton
            label="Cancel"
            variant="secondary"
            type="button"
            onClick={onCancel}
            disabled={saving}
          />
          <ScmActionButton
            icon="heroicons:shopping-cart"
            label={saving ? "Processing..." : "Process Planner"}
            variant="primary"
            type="button"
            onClick={onSubmit}
            disabled={saving || loading || disabled || !summary.selectedCount}
          />
        </div>
      </div>
    </div>
  );
}
