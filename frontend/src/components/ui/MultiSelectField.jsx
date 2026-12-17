import React, { useEffect, useMemo, useRef, useState } from "react";

// Only this many matching options are rendered at once (the search box narrows the rest).
const MAX_RENDERED = 300;

/**
 * Searchable multi-select dropdown.
 *   options: [{ value, label }]
 *   value:   array of selected option values
 *   onChange(nextValues[])
 */
export default function MultiSelectField({
  options = [],
  value = [],
  onChange,
  placeholder = "Select",
  maxChips = 2,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef(null);
  const searchRef = useRef(null);

  const selected = Array.isArray(value) ? value : [];
  const selectedKeys = useMemo(() => new Set(selected.map(String)), [selected]);

  const labelOf = (o) => o?.label ?? o?.name ?? String(o?.value ?? "");

  const labelByKey = useMemo(() => {
    const map = new Map();
    options.forEach((o) => map.set(String(o.value), labelOf(o)));
    return map;
  }, [options]);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) searchRef.current?.focus();
    else setQuery("");
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => labelOf(o).toLowerCase().includes(q)) : options;
  }, [options, query]);

  const shown = filtered.slice(0, MAX_RENDERED);

  const toggle = (opt) => {
    const key = String(opt.value);
    onChange?.(
      selectedKeys.has(key)
        ? selected.filter((v) => String(v) !== key)
        : [...selected, opt.value],
    );
  };

  const selectAllFiltered = () => {
    const merged = [...selected];
    filtered.forEach((o) => {
      if (!selectedKeys.has(String(o.value))) merged.push(o.value);
    });
    onChange?.(merged);
  };

  const removeOne = (key) => onChange?.(selected.filter((v) => String(v) !== key));

  const visibleChips = selected.slice(0, maxChips);
  const hiddenCount = selected.length - visibleChips.length;

  return (
    <div className="relative" ref={rootRef}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen((v) => !v);
          }
        }}
        className={`flex min-h-[36px] w-full cursor-pointer items-center gap-1 rounded-lg border bg-white px-2 py-1 text-sm dark:bg-slate-800 ${
          open
            ? "border-teal-500 ring-1 ring-teal-500"
            : "border-slate-300 dark:border-slate-600"
        }`}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
          {selected.length === 0 ? (
            <span className="px-1 text-slate-400">{placeholder}</span>
          ) : (
            <>
              {visibleChips.map((v) => {
                const key = String(v);
                return (
                  <span
                    key={key}
                    className="inline-flex max-w-[170px] items-center gap-1 rounded bg-teal-500/15 px-1.5 py-0.5 text-xs text-teal-700 dark:text-teal-300"
                  >
                    <span className="truncate">{labelByKey.get(key) ?? key}</span>
                    <button
                      type="button"
                      aria-label="Remove"
                      className="leading-none hover:text-rose-500"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeOne(key);
                      }}
                    >
                      ×
                    </button>
                  </span>
                );
              })}
              {hiddenCount > 0 ? (
                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-xs text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                  +{hiddenCount} more
                </span>
              ) : null}
            </>
          )}
        </div>
        {selected.length > 0 ? (
          <button
            type="button"
            aria-label="Clear all"
            className="px-1 text-slate-400 hover:text-rose-500"
            onClick={(e) => {
              e.stopPropagation();
              onChange?.([]);
            }}
          >
            ×
          </button>
        ) : null}
        <svg
          className={`h-4 w-4 flex-none text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </div>

      {open ? (
        <div className="absolute z-40 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-2 dark:border-slate-700">
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search..."
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 outline-none focus:border-teal-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            />
            <div className="mt-1.5 flex items-center justify-between text-[11px]">
              <button
                type="button"
                className="text-teal-600 hover:underline disabled:opacity-40"
                onClick={selectAllFiltered}
                disabled={filtered.length === 0}
              >
                Select all{query ? " matches" : ""} ({filtered.length})
              </button>
              <button
                type="button"
                className="text-slate-500 hover:text-rose-500 disabled:opacity-40"
                onClick={() => onChange?.([])}
                disabled={selected.length === 0}
              >
                Clear ({selected.length})
              </button>
            </div>
          </div>

          <ul className="max-h-64 overflow-y-auto py-1">
            {shown.length === 0 ? (
              <li className="px-3 py-2 text-xs text-slate-400">No options found</li>
            ) : (
              shown.map((o) => {
                const checked = selectedKeys.has(String(o.value));
                return (
                  <li key={String(o.value)}>
                    <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-xs text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800">
                      <input type="checkbox" checked={checked} onChange={() => toggle(o)} />
                      <span className="truncate">{labelOf(o)}</span>
                    </label>
                  </li>
                );
              })
            )}
            {filtered.length > MAX_RENDERED ? (
              <li className="px-3 py-1.5 text-[11px] text-slate-400">
                Showing first {MAX_RENDERED} of {filtered.length}. Type to narrow the list.
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
