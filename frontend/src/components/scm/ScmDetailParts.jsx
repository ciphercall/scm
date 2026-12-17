import React from "react";
import ScmSectionSyncButton from "./ScmSectionSyncButton";

/**
 * Detail row component for SCM detail pages.
 * Renders label-value pairs in a consistent, responsive grid.
 */
// export function ScmDetailItem({ label, value, className = "" }) {
//   return (
//     <div className={`flex flex-col ${className}`}>
//       <dt className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
//         {label}
//       </dt>
//       <dd className="mt-0.5 text-sm font-medium text-slate-800 dark:text-slate-100">
//         {value ?? "—"}
//       </dd>
//     </div>
//   );
// }

export function ScmDetailItem({ label, value, className = "" }) {
  return (
    <div className={`flex flex-col gap-0.5 ${className}`}>
      <dt className="text-[10px] font-bold uppercase tracking-tight text-slate-400 dark:text-slate-500">
        {label}
      </dt>
      <dd className="text-sm font-medium leading-tight text-slate-800 dark:text-slate-100">
        {value ?? <span className="opacity-30">—</span>}
      </dd>
    </div>
  );
}

/**
 * Section wrapper for detail pages — consistent card-like grouping.
 */
export function ScmDetailSection({
  title,
  subtitle,
  children,
  className = "",
  bodyClassName = "",
  actions,
  onSync,
  syncing = false,
  syncLabel,
  syncDisabled = false,
}) {
  const hasHeader = Boolean(title || subtitle || actions || onSync);

  return (
    <div
      className={`flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700/60 dark:bg-slate-800 ${className}`}
    >
      {hasHeader && (
        <div className="mb-3 flex items-start justify-between gap-3 border-b border-slate-100 pb-2 dark:border-slate-700">
          <div className="min-w-0 flex-1"> {/* Added flex-1 to allow title to take space */}
            {title && (
              <h3 className="truncate text-[11px] font-bold uppercase tracking-tight text-slate-600 dark:text-slate-300">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
          {(actions || onSync) && (
            <div className="flex shrink-0 items-center gap-1.5"> {/* Tightened gap */}
              {actions}
              {onSync && (
                <ScmSectionSyncButton
                  onClick={onSync}
                  syncing={syncing}
                  disabled={syncDisabled}
                  label={syncLabel || (title ? `Sync ${title}` : "Sync")}
                />
              )}
            </div>
          )}
        </div>
      )}
      <div className={`w-full ${bodyClassName}`.trim()}>
        {children}
      </div>
    </div>
  );
}
/**
 * Items table for line-item lists in detail / form pages.
 */
export function ScmItemsTable({ columns, data = [], headers, rows }) {
  const normalizedColumns = columns || headers?.map((header, index) => ({ header, accessor: `value_${index}` })) || [];
  const normalizedData = data.length
    ? data
    : (rows || []).map((row) =>
        row.reduce((accumulator, value, index) => ({
          ...accumulator,
          [`value_${index}`]: value,
        }), {}),
      );

  if (!normalizedData.length) return null;

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-100 dark:border-slate-700/50">
      <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700/50">
        <thead className="bg-slate-50/50 dark:bg-slate-700/30">
          <tr>
            {normalizedColumns.map((col, i) => (
              <th
                key={i}
                className="px-4 py-2 text-left text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400"
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50 bg-white dark:divide-slate-700/40 dark:bg-transparent">
          {normalizedData.map((row, ri) => (
            <tr key={ri} className="transition-colors hover:bg-slate-50/40 dark:hover:bg-slate-700/20">
              {normalizedColumns.map((col, ci) => (
                <td
                  key={ci}
                  className="whitespace-nowrap px-4 py-1.5 text-sm text-slate-700 dark:text-slate-200"
                >
                  {col.render ? col.render(row) : row[col.accessor]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}