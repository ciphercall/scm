import { useCallback, useState } from "react";
import { FaChevronLeft, FaChevronRight } from "react-icons/fa";
import { ALERT_SEVERITY_COLOR, STATUS_BADGE_COLOR, STOCK_CONDITION_COLOR, titleCase } from "./constants.js";

export function SectionCard({ title, headerSlot, children, className = "" }) {
  return (
    <div
      className={`bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl p-4 shadow-sm ${className}`}
    >
      {(title || headerSlot) && (
        <div className="flex items-center justify-between mb-3">
          {title && (
            <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
              {title}
            </h3>
          )}
          {headerSlot}
        </div>
      )}
      {children}
    </div>
  );
}

export function TabBar({ tabs, active, onChange }) {
  return (
    <div className="flex gap-1.5 flex-wrap">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={`text-xs px-3 py-1.5 rounded-lg border font-medium transition-all ${
            active === t.value
              ? "bg-blue-600 text-white border-blue-600 shadow-sm"
              : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-blue-300 dark:hover:border-blue-700 hover:text-blue-600"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

// Generic colour-keyed badge — pass a map like ALERT_SEVERITY_COLOR / STATUS_BADGE_COLOR / STOCK_CONDITION_COLOR
export function Badge({ value, colorMap, fallback = "slate" }) {
  if (!value) return <span className="text-xs text-gray-400">—</span>;
  const c = colorMap?.[value] ?? colorMap?.[fallback] ?? { s: "#475569", f: "rgba(71,85,105,0.13)" };
  return (
    <span
      className="text-xs px-2 py-0.5 rounded-full font-medium"
      style={{ color: c.s, background: c.f }}
    >
      {titleCase(value)}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  return <Badge value={severity} colorMap={ALERT_SEVERITY_COLOR} fallback="low" />;
}

export function StatusBadge({ status }) {
  return <Badge value={status} colorMap={STATUS_BADGE_COLOR} fallback="pending" />;
}

export function ConditionBadge({ condition }) {
  return <Badge value={condition} colorMap={STOCK_CONDITION_COLOR} fallback="good" />;
}

export function ChartLegend({ items }) {
  return (
    <div className="flex flex-wrap gap-3 mb-2">
      {items.map((item) => (
        <span key={item.label} className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
          <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: item.color }} />
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function DoughnutLegend({ items, hiddenSet, onToggle }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-2 mt-3">
      {items.map((item, i) => {
        const hidden = hiddenSet.has(i);
        return (
          <button
            key={item.label}
            onClick={() => onToggle(i)}
            title={hidden ? `Show ${item.label}` : `Hide ${item.label}`}
            className="flex items-center gap-1.5 text-xs rounded-md px-2 py-1 border transition-all"
            style={{
              borderColor: hidden ? "transparent" : item.color + "55",
              background: hidden ? "transparent" : item.color + "15",
              opacity: hidden ? 0.45 : 1,
            }}
          >
            <span
              className="w-2.5 h-2.5 rounded-sm flex-shrink-0 transition-colors"
              style={{ background: hidden ? "#9ca3af" : item.color }}
            />
            <span className="text-gray-600 dark:text-gray-400 font-medium">{item.label}</span>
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
    <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100 dark:border-gray-800">
      <span className="text-xs text-gray-400 dark:text-gray-500">Page {page} of {total}</span>
      <div className="flex items-center gap-1">
        <button
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={page === 1}
          className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-500 disabled:opacity-30 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        >
          <FaChevronLeft size={10} />
        </button>
        {pages.map((p) => (
          <button
            key={p}
            onClick={() => setPage(p)}
            className={`w-7 h-7 text-xs rounded-lg border font-medium transition-all ${
              p === page
                ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                : "border-gray-200 dark:border-gray-700 text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800"
            }`}
          >
            {p}
          </button>
        ))}
        <button
          onClick={() => setPage((p) => Math.min(total, p + 1))}
          disabled={page === total}
          className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-500 disabled:opacity-30 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        >
          <FaChevronRight size={10} />
        </button>
      </div>
    </div>
  );
}

export function EmptyState({ label = "No data" }) {
  return (
    <div className="py-8 text-center text-xs text-gray-400 dark:text-gray-500">
      {label}
    </div>
  );
}
