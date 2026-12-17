import React from "react";

export default function Pagination({ meta, onPageChange, onPerPageChange }) {
  if (!meta || Number(meta.last_page) <= 1) return null;

  const current = Number(meta.current_page || 1);
  const last = Number(meta.last_page || 1);

  const pages = (() => {
    const arr = [];
    let start = Math.max(1, current - 2);
    let end = Math.min(last, current + 2);
    if (current <= 3) end = Math.min(5, last);
    if (current >= last - 2) start = Math.max(1, last - 4);
    for (let i = start; i <= end; i++) arr.push(i);
    return arr;
  })();

  const go = (p) => onPageChange?.(Math.min(Math.max(1, p), last));

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* Per page */}
      <div className="flex items-center gap-2 text-sm">
        <span className="text-slate-600 dark:text-slate-300">
          Rows per page:
        </span>
        <select
          value={meta.per_page || 100}
          onChange={(e) => onPerPageChange?.(Number(e.target.value))}
          className="h-9 rounded-lg border border-slate-300 bg-white px-2 dark:border-slate-700 dark:bg-slate-900"
        >
          <option value={50}>50</option>
          <option value={100}>100</option>
          <option value={150}>150</option>
          <option value={200}>200</option>
        </select>
        <span className="ml-3 text-slate-600 dark:text-slate-300">
          Page {current} of {last} • Total {meta.total || 0}
        </span>
      </div>

      {/* Pager */}
      <div className="flex items-center gap-1">
        <button
          onClick={() => go(1)}
          disabled={current <= 1}
          className="h-9 rounded-lg border px-3 text-sm hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          First
        </button>
        <button
          onClick={() => go(current - 1)}
          disabled={current <= 1}
          className="h-9 rounded-lg border px-3 text-sm hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          Prev
        </button>

        {pages[0] > 1 && (
          <>
            <button
              onClick={() => go(1)}
              className="h-9 rounded-lg border px-3 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              1
            </button>
            {pages[0] > 2 && <span className="px-2">…</span>}
          </>
        )}

        {pages.map((p) => (
          <button
            key={p}
            onClick={() => go(p)}
            className={`h-9 rounded-lg border px-3 text-sm dark:border-slate-700 ${
              p === current
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            {p}
          </button>
        ))}

        {pages[pages.length - 1] < last && (
          <>
            {pages[pages.length - 1] < last - 1 && (
              <span className="px-2">…</span>
            )}
            <button
              onClick={() => go(last)}
              className="h-9 rounded-lg border px-3 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {last}
            </button>
          </>
        )}

        <button
          onClick={() => go(current + 1)}
          disabled={current >= last}
          className="h-9 rounded-lg border px-3 text-sm hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          Next
        </button>
        <button
          onClick={() => go(last)}
          disabled={current >= last}
          className="h-9 rounded-lg border px-3 text-sm hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          Last
        </button>
      </div>
    </div>
  );
}
