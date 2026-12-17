import { useCallback, useState } from "react";
import { FaChevronLeft, FaChevronRight } from "react-icons/fa";
import { cur } from "./constants.js";

export function SectionCard({ title, children, className = "" }) {
  return (
    <div
      className={`rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900 ${className}`}
    >
      {title && (
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {title}
        </h3>
      )}
      {children}
    </div>
  );
}

export function TabBar({ tabs, active, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
            active === t.value
              ? "border-blue-600 bg-blue-600 text-white shadow-sm"
              : "border-gray-200 text-gray-500 hover:border-blue-300 hover:text-blue-600 dark:border-gray-700 dark:text-gray-400 dark:hover:border-blue-700"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function DuePill({ due }) {
  if (due === 0) return <span className="text-xs text-gray-400">Balanced</span>;
  if (due < 0)
    return (
      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
        Overpaid
      </span>
    );
  return (
    <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-rose-600 dark:bg-red-900/30 dark:text-rose-400">
      +{cur(due)}
    </span>
  );
}

export function ChartLegend({ items }) {
  return (
    <div className="mb-2 flex flex-wrap gap-3">
      {items.map((item) => (
        <span
          key={item.label}
          className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400"
        >
          <span
            className="h-2.5 w-2.5 flex-shrink-0 rounded-sm"
            style={{ background: item.color }}
          />
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function DoughnutLegend({ items, hiddenSet, onToggle }) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-3 gap-y-2">
      {items.map((item, i) => {
        const hidden = hiddenSet.has(i);
        return (
          <button
            key={item.label}
            onClick={() => onToggle(i)}
            title={hidden ? `Show ${item.label}` : `Hide ${item.label}`}
            className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-all"
            style={{
              borderColor: hidden ? "transparent" : item.color + "55",
              background: hidden ? "transparent" : item.color + "15",
              opacity: hidden ? 0.45 : 1,
            }}
          >
            <span
              className="h-2.5 w-2.5 flex-shrink-0 rounded-sm transition-colors"
              style={{ background: hidden ? "#9ca3af" : item.color }}
            />
            <span className="font-medium text-gray-600 dark:text-gray-400">
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function usePagination(data, pageSize = 10) {
  const [page, setPage] = useState(1);
  const total = Math.ceil(data.length / pageSize) || 1;
  const slice = data.slice((page - 1) * pageSize, page * pageSize);
  const reset = useCallback(() => setPage(1), []);
  return { slice, page, total, setPage, reset };
}

export function Pagination({ page, total, setPage }) {
  if (total <= 1) return null;
  const pages = Array.from({ length: Math.min(total, 5) }, (_, i) => {
    if (total <= 5) return i + 1;
    if (page <= 3) return i + 1;
    if (page >= total - 2) return total - 4 + i;
    return page - 2 + i;
  });
  return (
    <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3 dark:border-gray-800">
      <span className="text-xs text-gray-400 dark:text-gray-500">
        Page {page} of {total}
      </span>
      <div className="flex items-center gap-1">
        <button
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={page === 1}
          className="rounded-lg border border-gray-200 p-1.5 text-gray-500 transition-colors hover:bg-gray-50 disabled:opacity-30 dark:border-gray-700 dark:hover:bg-gray-800"
        >
          <FaChevronLeft size={10} />
        </button>
        {pages.map((p) => (
          <button
            key={p}
            onClick={() => setPage(p)}
            className={`h-7 w-7 rounded-lg border text-xs font-medium transition-all ${
              p === page
                ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                : "border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800"
            }`}
          >
            {p}
          </button>
        ))}
        <button
          onClick={() => setPage((p) => Math.min(total, p + 1))}
          disabled={page === total}
          className="rounded-lg border border-gray-200 p-1.5 text-gray-500 transition-colors hover:bg-gray-50 disabled:opacity-30 dark:border-gray-700 dark:hover:bg-gray-800"
        >
          <FaChevronRight size={10} />
        </button>
      </div>
    </div>
  );
}
