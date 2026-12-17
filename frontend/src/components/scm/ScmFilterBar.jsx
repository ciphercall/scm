import React, { useId } from "react";
import ScmSectionSyncButton from "./ScmSectionSyncButton";
import { SCM_FILTER_LABEL_CLASSNAME } from "./scmFilterStyles";

/**
 * Reusable filter bar for SCM list pages.
 * Wraps a SearchCard-like layout with SCM-specific styling.
 */
export default function ScmFilterBar({
  onSearch,
  onReset,
  search,
  onSearchChange,
  placeholder = "Search records...",
  searchLabel = "Search",
  searchInputId,
  title,
  description,
  children, // filter field slots
  actionSlot, // create / print buttons
  onSync,
  syncing = false,
  syncLabel,
  syncDisabled = false,
  fieldsLayout = "grid", // "grid" | "stack"
}) {
  const reactId = useId();
  const resolvedSearchInputId = searchInputId || `scm-filter-search-${reactId}`;
  const wrappedChildren = React.Children.toArray(children).map((child, index) => (
    <div key={child?.key || `filter-slot-${index}`} className="contents">
      {child}
    </div>
  ));

  const hasFilterFields = typeof search !== "undefined" || wrappedChildren.length > 0;

  return (
    <div className="relative z-20 mb-4 rounded-2xl border border-emerald-500/20 bg-[linear-gradient(135deg,rgba(15,118,110,0.10),rgba(255,255,255,0.95)),radial-gradient(circle_at_top_left,rgba(45,212,191,0.18),transparent_30%)] p-2 shadow-[0_18px_40px_-28px_rgba(15,23,42,0.45)] backdrop-blur dark:border-emerald-500/15 dark:bg-[linear-gradient(135deg,rgba(15,23,42,0.96),rgba(17,24,39,0.9)),radial-gradient(circle_at_top_left,rgba(20,184,166,0.14),transparent_28%)] sm:p-2.5">
      {(title || description || onSync) && (
        <div className="mb-1.5 flex items-start justify-between gap-3 border-b border-emerald-500/15 pb-1.5 dark:border-emerald-500/10">
          <div>
            {title && (
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                {title}
              </h3>
            )}
            {description && (
              <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
                {description}
              </p>
            )}
          </div>
          {onSync && (
            <ScmSectionSyncButton
              onClick={onSync}
              syncing={syncing}
              disabled={syncDisabled}
              label={syncLabel || (title ? `Sync ${title}` : "Sync filters")}
            />
          )}
        </div>
      )}
      <div className="space-y-1.5">
        {hasFilterFields && fieldsLayout === "stack" ? (
          <div className="space-y-2">
            {typeof search !== "undefined" && onSearchChange && (
              <div className="min-w-0">
                <label
                  htmlFor={resolvedSearchInputId}
                  className={SCM_FILTER_LABEL_CLASSNAME}
                >
                  {searchLabel}
                </label>
                <input
                  id={resolvedSearchInputId}
                  value={search}
                  onChange={(event) => onSearchChange(event.target.value)}
                  placeholder={placeholder}
                  className="h-[30px] min-w-0 w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
                />
              </div>
            )}
            {children}
          </div>
        ) : null}
        {hasFilterFields && fieldsLayout !== "stack" ? (
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          {typeof search !== "undefined" && onSearchChange && (
            <div className="min-w-0 col-span-1">
              <label
                htmlFor={resolvedSearchInputId}
                className={SCM_FILTER_LABEL_CLASSNAME}
              >
                {searchLabel}
              </label>
              <input
                id={resolvedSearchInputId}
                value={search}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder={placeholder}
                className="h-[30px] min-w-0 w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </div>
          )}
            {wrappedChildren}
          </div>
        ) : null}

        {(onReset || onSearch || actionSlot) && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-emerald-500/15 pt-1.5 dark:border-emerald-500/10">
            {onReset && (
              <button
                onClick={onReset}
                className="rounded-lg bg-gradient-to-r from-rose-500 to-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:from-rose-600 hover:to-rose-700"
              >
                Reset
              </button>
            )}
            {onSearch && (
              <button
                onClick={onSearch}
                className="rounded-lg bg-gradient-to-r from-emerald-500 to-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:from-emerald-600 hover:to-emerald-700"
              >
                Search
              </button>
            )}
            {actionSlot && <div className="flex flex-wrap items-center gap-2">{actionSlot}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
