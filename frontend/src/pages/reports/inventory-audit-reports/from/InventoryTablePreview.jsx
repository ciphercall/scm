import React, { useEffect, useRef, useState } from "react";
import {
  hasStockValueMixedUom,
  STOCK_VALUE_MIXED_UOM_NOTE,
} from "../inventoryPrintColumns";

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

// Inventory-only presentation; print column values remain plain text.
const tones = {
  green:
    "bg-emerald-100 text-emerald-800 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800",
  blue: "bg-sky-100 text-sky-800 ring-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:ring-sky-800",
  amber:
    "bg-amber-100 text-amber-900 ring-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-800",
  red: "bg-rose-100 text-rose-800 ring-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:ring-rose-800",
  gray: "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600",
  purple:
    "bg-violet-100 text-violet-800 ring-violet-200 dark:bg-violet-950 dark:text-violet-300 dark:ring-violet-800",
  indigo:
    "bg-indigo-100 text-indigo-800 ring-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:ring-indigo-800",
  orange:
    "bg-orange-100 text-orange-900 ring-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:ring-orange-800",
  teal: "bg-teal-100 text-teal-800 ring-teal-200 dark:bg-teal-950 dark:text-teal-300 dark:ring-teal-800",
  cyan: "bg-cyan-100 text-cyan-800 ring-cyan-200 dark:bg-cyan-950 dark:text-cyan-300 dark:ring-cyan-800",
  pink: "bg-pink-100 text-pink-800 ring-pink-200 dark:bg-pink-950 dark:text-pink-300 dark:ring-pink-800",
  lime: "bg-lime-100 text-lime-800 ring-lime-200 dark:bg-lime-950 dark:text-lime-300 dark:ring-lime-800",
};
const statuses = {
  reconstructed: ["Reconstructed", "teal"],
  estimated_cost: ["Estimated cost", "amber"],
  incomplete_cost: ["Incomplete cost", "red"],
  active: ["Active", "green"],
  idle_in_period: ["Idle in period", "red"],
  unused: ["Unused", "amber"],
  no_stock: ["No stock", "gray"],
  dead_candidate: ["Dead stock candidate", "red"],
  review_history: ["Review history", "amber"],
  no_warehouse_stock: ["No warehouse stock", "gray"],
  fast: ["Fast moving", "green"],
  normal: ["Normal moving", "blue"],
  slow: ["Slow moving", "amber"],
  non_moving: ["Non-moving", "red"],
  no_history: ["No history", "gray"],
  issued: ["Issued", "green"],
  no_issue_in_period: ["No issue in period", "amber"],
  never_issued: ["Never issued in scope", "gray"],
  healthy: ["Healthy", "green"],
  low_stock: ["Low stock", "amber"],
  overstock: ["Overstock", "purple"],
  out_of_stock: ["Out of stock", "red"],
  policy_incomplete: ["Policy incomplete", "gray"],
  invalid_policy: ["Invalid policy", "red"],
  expired: ["Expired", "red"],
  expiring: ["Expiring soon", "amber"],
  valid: ["Valid", "green"],
  missing_expiry: ["Missing expiry", "purple"],
  no_expiry_date: ["No expiry date", "gray"],
  available: ["Available", "green"],
  in_custody: ["In custody", "blue"],
  in_repair: ["In repair", "purple"],
  quarantine: ["Quarantine", "amber"],
  recheck: ["Recheck", "amber"],
  qc_failed: ["QC failed", "red"],
  good: ["Good", "green"],
  used: ["Used", "blue"],
  defective: ["Defective", "red"],
  issue: ["Issue", "indigo"],
  issue_reversal: ["Issue reversal", "orange"],
  material_return: ["Material return", "green"],
  custody_movement: ["Custody movement", "purple"],
  transfer_out: ["Transfer out", "blue"],
  transfer_in: ["Transfer in", "cyan"],
  transfer_return_in: ["Transfer return", "teal"],
  production_issue: ["Production issue", "orange"],
  production_issue_return: ["Production Issue Return", "green"],
  repair_return: ["Repair Return", "purple"],
  opening_balance: ["Opening Balance", "blue"],
  issue_used_in: ["Used stock", "indigo"],
  purchase_receipt: ["Purchase receipt", "lime"],
  vendor_replacement: ["Vendor replacement", "pink"],
  quarantine_movement: ["Quarantine movement", "amber"],
  repair_movement: ["Repair movement", "purple"],
  production_in: ["Production in", "green"],
  production_out_candidate: ["Production Out Candidate", "amber"],
  adjustment: ["Adjustment", "gray"],
  loss_candidate: ["Loss candidate", "red"],
  unmapped: ["Unmapped", "gray"],
};
function InventoryCell({ column, row, index }) {
  const plain = cellText(column, row, index);
  const key = column.badgeKey;
  if (!key) return plain;
  const raw = row[key];
  let item;
  if (key === "usageRank") {
    const rank = Number(raw);
    item =
      raw != null && raw !== "" && Number.isInteger(rank) && rank > 0
        ? [
            `#${rank}`,
            rank === 1
              ? "green"
              : rank === 2
                ? "blue"
                : rank === 3
                  ? "amber"
                  : "gray",
          ]
        : [Number(row.issueQty) > 0 ? "Unranked" : "No issue", "gray"];
  } else if (key === "abcClass" || key === "calculatedAbc") {
    const abc = String(raw ?? "")
      .trim()
      .toUpperCase();
    item = { A: ["A", "purple"], B: ["B", "blue"], C: ["C", "green"] }[abc] || [
      "Unclassified",
      "gray",
    ];
  } else {
    const normalized = String(raw ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_");
    item = statuses[normalized] || [
      plain,
      key === "exceptionType" && normalized ? "amber" : "gray",
    ];
  }
  return (
    <span
      title={
        key === "usageRank"
          ? "Rank by positive gross issue value (BDT), within selected scope"
          : undefined
      }
      className={`inline-flex max-w-full items-center rounded-md px-2 py-0.5 text-[11px] font-semibold leading-4 ring-1 ring-inset ${tones[item[1]]}`}
    >
      <span>
        {item[0]}
        {key === "movementClass" && raw === "production_out_candidate" && (
          <span className="block text-[10px] font-normal">
            Note: Cancel Material Return
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * Table preview for a report. `columns` is the same printColumns array the PDF
 * uses; `visibleLabels` decides which columns are shown (and later printed).
 */
export default function InventoryTablePreview({
  columns = [],
  rows = [],
  visibleLabels = [],
  onVisibleLabelsChange,
  summaryRowLabel,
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

  const showTotals =
    Boolean(summaryRowLabel) &&
    visibleColumns.some((c) => typeof c.total === "function");

  const showMixedUomNote =
    showTotals &&
    visibleColumns.some((c) => c.stockValueQuantity) &&
    hasStockValueMixedUom(rows);

  return (
    <div className="space-y-3">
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
                  style={{
                    minWidth: `${c.label === "SL" ? 40 : Math.round((c.width || 1) * 70)}px`,
                  }}
                  className={`border border-slate-300 px-2 py-2 font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-100 ${
                    c.label === "SL"
                      ? "whitespace-nowrap text-center tabular-nums"
                      : c.align === "flex-end"
                        ? "text-right"
                        : "text-left"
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
                className="odd:bg-white even:bg-slate-50/60 dark:odd:bg-slate-900/40 dark:even:bg-slate-900/70"
              >
                {visibleColumns.map((c) => (
                  <td
                    key={c.label}
                    className={`whitespace-pre-line border border-slate-200 px-2 py-1.5 align-top leading-snug text-slate-800 dark:border-slate-700 dark:text-slate-100 ${
                      c.label === "SL"
                        ? "whitespace-nowrap text-center tabular-nums"
                        : c.align === "flex-end"
                          ? "text-right"
                          : "text-left"
                    }`}
                  >
                    <InventoryCell column={c} row={row} index={rowIndex} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {showTotals ? (
            <tfoot className="bg-slate-200 font-bold dark:bg-slate-800">
              <tr>
                {visibleColumns.map((c, i) => {
                  const total = c.quantityKeys ? null : totalText(c, rows);
                  return (
                    <td
                      key={c.label}
                      className={`whitespace-pre-line border border-t-2 border-slate-300 border-t-slate-800 px-2 py-1.5 align-top text-slate-900 dark:border-slate-700 dark:text-white ${
                        c.label === "SL"
                          ? "whitespace-nowrap text-center tabular-nums"
                          : c.align === "flex-end"
                            ? "text-right"
                            : "text-left"
                      }`}
                    >
                      {total !== null
                        ? total
                        : i === 0
                          ? c.label === "SL"
                            ? ""
                            : summaryRowLabel
                          : i === 1 && visibleColumns[0]?.label === "SL"
                            ? summaryRowLabel
                            : ""}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      {showMixedUomNote && (
        <p className="text-xs text-slate-600 dark:text-slate-300">
          {STOCK_VALUE_MIXED_UOM_NOTE}
        </p>
      )}
    </div>
  );
}
