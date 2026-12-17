import React, { useEffect, useRef, useState } from "react";

// Same value/total resolution rules as GenericSummaryPdf, so the on-screen
// table and the printed PDF always show the same text.
export function cellText(column, row, index) {
  const raw =
    typeof column.value === "function"
      ? column.value(row, index)
      : typeof column.value === "string"
        ? column.value.split(".").reduce((v, k) => (v == null ? v : v[k]), row)
        : null;
  if (raw === null || raw === undefined || raw === "") return "-";
  return String(raw);
}

export function totalText(column, rows) {
  if (typeof column.total !== "function") return null;
  const total = column.total(rows);
  if (
    typeof total === "string" &&
    total !== "" &&
    !Number.isFinite(Number(total))
  ) {
    return total; // merged columns return a multi-line string
  }
  return Number.isFinite(Number(total)) ? Number(total).toLocaleString() : "-";
}

function cardValue(card) {
  const n = Number(card?.value);
  return Number.isFinite(n) ? n.toLocaleString() : (card?.value ?? "-");
}

/**
 * Table preview for a report. `columns` is the same printColumns array the PDF
 * uses; `visibleLabels` decides which columns are shown (and later printed).
 */
export default function ReportTablePreview({
  columns = [],
  rows = [],
  visibleLabels = [],
  onVisibleLabelsChange,
  summaryRowLabel,
  cards = [],
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef(null);

  useEffect(() => {
    const close = (e) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target))
        setPickerOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const allLabels = columns.map((c) => c.label);
  const visibleSet = new Set(visibleLabels);
  const visibleColumns = columns.filter((c) => visibleSet.has(c.label));

  const toggle = (label) => {
    const next = allLabels.filter((l) =>
      l === label ? !visibleSet.has(l) : visibleSet.has(l),
    );
    if (next.length === 0) return; // keep at least one column
    onVisibleLabelsChange?.(next);
  };

  // Opt-in merged cells: a column with `merge: (row) => key` spans consecutive rows that share the key.
  const spans = {};
  visibleColumns.forEach((c) => {
    if (typeof c.merge !== "function") return;
    const arr = new Array(rows.length).fill(1);
    let start = 0;
    for (let i = 1; i <= rows.length; i++) {
      if (i === rows.length || c.merge(rows[i]) !== c.merge(rows[start])) {
        arr[start] = i - start;
        for (let j = start + 1; j < i; j++) arr[j] = 0;
        start = i;
      }
    }
    spans[c.label] = arr;
  });

  const showTotals =
    Boolean(summaryRowLabel) &&
    visibleColumns.some((c) => typeof c.total === "function");

  return (
    <div className="space-y-3">
      {cards.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {cards.map((card) => (
            <div
              key={card.key || card.label}
              className="min-w-[130px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/60"
            >
              <div className="text-[10px] font-medium uppercase text-slate-500 dark:text-slate-400">
                {card.label}
              </div>
              <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                {cardValue(card)}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex justify-end" ref={pickerRef}>
        <div className="relative">
          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
          >
            Columns ({visibleColumns.length}/{columns.length})
          </button>
          {pickerOpen ? (
            <div className="absolute right-0 z-30 mt-1 max-h-72 w-64 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              <div className="mb-1 flex justify-between px-1 text-[11px] text-teal-600">
                <button
                  type="button"
                  onClick={() => onVisibleLabelsChange?.(allLabels)}
                >
                  Select all
                </button>
                <span className="text-slate-400">
                  Unticked columns are not printed
                </span>
              </div>
              {columns.map((c) => (
                <label
                  key={c.label}
                  className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <input
                    type="checkbox"
                    checked={visibleSet.has(c.label)}
                    onChange={() => toggle(c.label)}
                  />
                  <span>{c.label}</span>
                </label>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-300 dark:border-slate-700">
        <table className="w-full border-collapse text-xs">
          <thead className="bg-slate-200 dark:bg-slate-800">
            <tr>
              {visibleColumns.map((c) => (
                <th
                  key={c.label}
                  style={{ minWidth: `${Math.round((c.width || 1) * 70)}px` }}
                  className={`border border-slate-300 px-2 py-2 font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-100 ${
                    c.align === "flex-end" ? "text-right" : "text-left"
                  }`}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr
                key={row.id ?? rowIndex}
                className={
                  row.isSubtotal
                    ? "bg-teal-50 font-bold text-slate-900 dark:bg-teal-900/30 dark:text-white"
                    : "odd:bg-white even:bg-slate-50/60 dark:odd:bg-slate-900/40 dark:even:bg-slate-900/70"
                }
              >
                {visibleColumns.map((c) => {
                  const span = spans[c.label]?.[rowIndex];
                  if (span === 0) return null; // covered by the merged cell above
                  const merged = span > 1;
                  return (
                    <td
                      key={c.label}
                      rowSpan={span > 1 ? span : undefined}
                      className={`whitespace-pre-line border border-slate-200 px-2 py-1.5 leading-snug text-slate-800 dark:border-slate-700 dark:text-slate-100 ${
                        spans[c.label]
                          ? "bg-white font-semibold dark:bg-slate-900"
                          : ""
                      } ${merged ? "align-middle" : "align-top"} ${
                        c.align === "flex-end" ? "text-right" : "text-left"
                      }`}
                    >
                      {cellText(c, row, rowIndex)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {showTotals ? (
            <tfoot className="bg-slate-200 font-bold dark:bg-slate-800">
              <tr>
                {visibleColumns.map((c, i) => {
                  const total = totalText(c, rows);
                  return (
                    <td
                      key={c.label}
                      className={`whitespace-pre-line border border-t-2 border-slate-300 border-t-slate-800 px-2 py-1.5 align-top text-slate-900 dark:border-slate-700 dark:text-white ${
                        c.align === "flex-end" ? "text-right" : "text-left"
                      }`}
                    >
                      {total !== null ? total : i === 0 ? summaryRowLabel : ""}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </div>
  );
}
