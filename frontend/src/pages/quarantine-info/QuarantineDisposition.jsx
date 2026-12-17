import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useReactToPrint } from "react-to-print";
// Adjust these paths to wherever you place the files.
import QuarantineDispositionService from "@/services/QuarantineDispositionService";
import { sectorLabel } from "@/services/SectorService";
import QuarantineDispositionPrint from "./QuarantineDispositionPrint";
import QuarantineDispositionOverviewPrint from "./QuarantineDispositionOverviewPrint";
import {
  PRINT_COLUMN_KEYS,
  TAB_LABELS,
  documentLines,
  documentRef,
  fmtDate,
  fmtMoney,
  fmtNum,
  humanize,
  printColumnLabel,
  stageLabel,
} from "./quarantineDispositionUtils";

const service = new QuarantineDispositionService();

/* ---------------------------------------------------------------- */
/* Config — adjust to your project                                   */
/* ---------------------------------------------------------------- */

// Entry-date param names: use the same ones QuarantineIndex.jsx sends to
// applyDateRangeFilter() on the backend.
const ENTRY_DATE_PARAMS = { from: "startDate", to: "endDate" };

// Detail routes — change to your real router paths.
const ROUTES = {
  entry: (id) => `/quarantine-details/${id}`,
  repair: (id) => `/repair-order-details/${id}`,
  scrap: (id) => `/scrap-sale-details/${id}`,
  wastage: (id) => `/wastage-details/${id}`,
};

const PER_PAGE = 25;
const PRINT_LIMIT = 1000; // rows per request while collecting everything for print

const TABS = [
  { key: "overview", accent: "border-indigo-500 text-indigo-700 dark:text-indigo-400" },
  { key: "repair", accent: "border-amber-500 text-amber-700 dark:text-amber-400" },
  { key: "scrap", accent: "border-rose-500 text-rose-700 dark:text-rose-400" },
  { key: "wastage", accent: "border-slate-500 text-slate-700 dark:text-slate-300" },
  { key: "return_to_stock", accent: "border-emerald-500 text-emerald-700 dark:text-emerald-400" },
];

const SOURCE_OPTIONS = [
  ["production", "Production"],
  ["receiving", "Receiving"],
  ["stock_check", "Stock check"],
  ["customer_return", "Customer return"],
  ["qc_failed", "QC failed"],
  ["stock_good", "Stock (good)"],
  ["sector", "Sector"],
  ["department", "Department"],
  ["employee", "Employee"],
  ["vehicle", "Vehicle"],
  ["project", "Project"],
  ["flock", "Flock"],
  ["other", "Other"],
].map(([value, label]) => ({ value, label }));

const CONDITION_OPTIONS = ["suspected", "damaged", "defective", "expired", "contaminated", "used", "good-intact", "good-used", "other"].map(
  (c) => ({ value: c, label: humanize(c.replace("-", " ")) }),
);

const STAGE_STYLE = {
  not_created: "bg-slate-100 text-slate-700 ring-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600",
  draft: "bg-gray-100 text-gray-700 ring-gray-300 dark:bg-gray-800 dark:text-gray-300 dark:ring-gray-600",
  pending_approval: "bg-yellow-100 text-yellow-800 ring-yellow-300 dark:bg-yellow-900/40 dark:text-yellow-300 dark:ring-yellow-700",
  approved: "bg-blue-100 text-blue-800 ring-blue-300 dark:bg-blue-900/40 dark:text-blue-300 dark:ring-blue-700",
  in_repair: "bg-amber-100 text-amber-800 ring-amber-300 dark:bg-amber-900/40 dark:text-amber-300 dark:ring-amber-700",
  completed: "bg-emerald-100 text-emerald-800 ring-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-300 dark:ring-emerald-700",
  returned_to_stock: "bg-teal-100 text-teal-800 ring-teal-300 dark:bg-teal-900/40 dark:text-teal-300 dark:ring-teal-700",
  failed: "bg-red-100 text-red-800 ring-red-300 dark:bg-red-900/40 dark:text-red-300 dark:ring-red-700",
  confirmed: "bg-blue-100 text-blue-800 ring-blue-300 dark:bg-blue-900/40 dark:text-blue-300 dark:ring-blue-700",
  delivered: "bg-indigo-100 text-indigo-800 ring-indigo-300 dark:bg-indigo-900/40 dark:text-indigo-300 dark:ring-indigo-700",
  paid: "bg-emerald-100 text-emerald-800 ring-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-300 dark:ring-emerald-700",
  cancelled: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-900/30 dark:text-red-300 dark:ring-red-800",
  awaiting_return: "bg-yellow-100 text-yellow-800 ring-yellow-300 dark:bg-yellow-900/40 dark:text-yellow-300 dark:ring-yellow-700",
  partially_returned: "bg-amber-100 text-amber-800 ring-amber-300 dark:bg-amber-900/40 dark:text-amber-300 dark:ring-amber-700",
  returned: "bg-emerald-100 text-emerald-800 ring-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-300 dark:ring-emerald-700",
  pending_review: "bg-purple-100 text-purple-800 ring-purple-300 dark:bg-purple-900/40 dark:text-purple-300 dark:ring-purple-700",
  under_review: "bg-amber-100 text-amber-800 ring-amber-300 dark:bg-amber-900/40 dark:text-amber-300 dark:ring-amber-700",
  decided: "bg-sky-100 text-sky-800 ring-sky-300 dark:bg-sky-900/40 dark:text-sky-300 dark:ring-sky-700",
  disposed: "bg-emerald-100 text-emerald-800 ring-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-300 dark:ring-emerald-700",
};

const inputCls =
  "h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";

const daysSince = (value) => {
  if (!value) return null;
  const d = new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
};

/* ---------------------------------------------------------------- */
/* Searchable select                                                 */
/* ---------------------------------------------------------------- */

// options: [{ value, label }]; value: string. The first entry is always the
// "all / any" choice (value ""), hidden while the user is typing a search.
const SearchableSelect = ({ value, onChange, options, placeholder }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef(null);
  const searchRef = useRef(null);

  const current = options.find((o) => String(o.value) === String(value));
  const q = query.trim().toLowerCase();

  const visible = useMemo(() => {
    if (q) return options.filter((o) => String(o.label).toLowerCase().includes(q));
    return [{ value: "", label: placeholder }, ...options];
  }, [options, q, placeholder]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      const idx = [{ value: "", label: placeholder }, ...options].findIndex((o) => String(o.value) === String(value));
      setActive(Math.max(0, idx));
      setTimeout(() => searchRef.current?.focus(), 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [q]);

  const choose = (opt) => {
    onChange(String(opt.value));
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(visible.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (visible[active]) choose(visible[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`${inputCls} flex items-center justify-between gap-2 text-left ${
          current ? "font-medium text-indigo-700 dark:text-indigo-300" : ""
        }`}
      >
        <span className="truncate">{current ? current.label : placeholder}</span>
        <svg className="h-4 w-4 shrink-0 text-slate-400" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </button>

      {open ? (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-md border border-slate-200 bg-white shadow-lg dark:border-slate-600 dark:bg-slate-800">
          <div className="border-b border-slate-100 p-2 dark:border-slate-700">
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Type to search..."
              className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-sm text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <ul className="max-h-60 overflow-y-auto py-1">
            {visible.length === 0 ? (
              <li className="px-3 py-2 text-sm text-slate-500">No matches</li>
            ) : (
              visible.map((opt, i) => {
                const selected = String(opt.value) === String(value);
                return (
                  <li
                    key={`${opt.value}-${i}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      choose(opt);
                    }}
                    onMouseEnter={() => setActive(i)}
                    className={`cursor-pointer px-3 py-1.5 text-sm ${
                      i === active ? "bg-indigo-50 dark:bg-slate-700" : ""
                    } ${selected ? "font-semibold text-indigo-700 dark:text-indigo-300" : "text-slate-700 dark:text-slate-200"} ${
                      opt.value === "" ? "text-slate-500 dark:text-slate-400" : ""
                    }`}
                  >
                    {opt.label}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
};

/* ---------------------------------------------------------------- */
/* Print options — orientation + which columns to include            */
/* ---------------------------------------------------------------- */

const PrintOptionsMenu = ({ showColumns = true, tab, orientation, onOrientation, columns, onToggleColumn, onAll, onNone, onPrint, printing, disabled }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <div className="flex overflow-hidden rounded-md border border-slate-300 dark:border-slate-600">
        <button
          type="button"
          onClick={onPrint}
          disabled={disabled || printing}
          className="h-9 border-r border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
        >
          {printing ? "Preparing..." : "Print"}
        </button>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          disabled={disabled}
          aria-label="Print options"
          className="flex h-9 w-8 items-center justify-center bg-white text-slate-500 hover:bg-slate-50 disabled:opacity-50 dark:bg-slate-800 dark:text-slate-300"
        >
          <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
          </svg>
        </button>
      </div>

      {open ? (
        <div className="absolute right-0 z-50 mt-1 w-64 rounded-md border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-600 dark:bg-slate-800">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Orientation</div>
            <div className="mt-1.5 flex gap-2">
              {["portrait", "landscape"].map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => onOrientation(o)}
                  className={`flex-1 rounded-md border px-2 py-1.5 text-sm capitalize ${
                    orientation === o
                      ? "border-indigo-500 bg-indigo-50 font-medium text-indigo-700 dark:border-indigo-400 dark:bg-indigo-900/30 dark:text-indigo-300"
                      : "border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  {o === orientation ? "✓ " : ""}
                  {humanize(o)}
                </button>
              ))}
            </div>
          </div>

          {showColumns ? (
          <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Columns</span>
              <span className="flex gap-2 text-xs">
                <button type="button" onClick={onAll} className="text-indigo-600 hover:underline dark:text-indigo-400">
                  All
                </button>
                <button type="button" onClick={onNone} className="text-indigo-600 hover:underline dark:text-indigo-400">
                  None
                </button>
              </span>
            </div>
            <ul className="mt-1.5 max-h-52 space-y-0.5 overflow-y-auto">
              {PRINT_COLUMN_KEYS.map((key) => (
                <li key={key}>
                  <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700">
                    <input type="checkbox" checked={columns.includes(key)} onChange={() => onToggleColumn(key)} className="h-3.5 w-3.5 rounded" />
                    {printColumnLabel(tab, key)}
                  </label>
                </li>
              ))}
            </ul>
          </div>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onPrint();
            }}
            disabled={printing}
            className="mt-3 w-full rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {printing ? "Preparing..." : "Print with these options"}
          </button>
        </div>
      ) : null}
    </div>
  );
};

/* ---------------------------------------------------------------- */
/* Small components                                                  */
/* ---------------------------------------------------------------- */

const StageBadge = ({ tab, stage }) => (
  <span
    className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
      STAGE_STYLE[stage] || STAGE_STYLE.draft
    }`}
  >
    {stageLabel(tab, stage)}
  </span>
);

const StatTile = ({ label, value, sub }) => (
  <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
    <div className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</div>
    <div className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">{value}</div>
    {sub ? <div className="text-xs text-slate-500 dark:text-slate-400">{sub}</div> : null}
  </div>
);

const Field = ({ label, children, className = "" }) => (
  <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
    {children}
  </div>
);


// Shared table look: bold coloured sticky header + bordered cells.
const HEAD_TH =
  "sticky top-0 z-20 whitespace-nowrap border-b border-r border-indigo-400 bg-indigo-600 px-3 py-2.5 font-bold text-white last:border-r-0 dark:border-indigo-500 dark:bg-indigo-700";
const CELL_LINE = "border-b border-r border-slate-300 last:border-r-0 dark:border-slate-600";

const qtyCell = (v, uom) => (Number(v || 0) ? `${fmtNum(v)}${uom ? ` ${uom}` : ""}` : <span className="text-slate-400">-</span>);

const QTY_PILL = {
  repair: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  scrap: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
  wastage: "bg-slate-200 text-slate-800 dark:bg-slate-600/50 dark:text-slate-100",
  quarantine: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300",
};

// Where the quantity in quarantine sits right now, by quarantine entry status.
// pending/under review = lines not decided yet; decided = lines decided but still open; cancelled is shown for reference (stock already went back).
const quarantineStages = (r) => {
  const st = {};
  if (Number(r.pendingReviewQty || 0)) st.pending_review = r.pendingReviewQty;
  if (Number(r.underReviewQty || 0)) st.under_review = r.underReviewQty;
  const decided = Number(r.openQty || 0) + Number(r.pendingReturnQty || 0);
  if (decided) st.decided = decided;
  if (Number(r.cancelledQty || 0)) st.cancelled = r.cancelledQty;
  return st;
};

// Highlighted qty + unit, with the status(es) of those items in small text underneath.
// stages: { [stage]: qty } — when the qty is split across statuses each line shows its own qty.
const StatusQtyCell = ({ tab, qty, uom, stages }) => {
  const entries = Object.entries(stages || {});
  if (!Number(qty || 0) && entries.length === 0) return <span className="text-slate-400">-</span>;
  return (
    <div className="ml-auto flex max-w-[10rem] flex-col items-end gap-1">
      {Number(qty || 0) ? (
        <span className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-sm font-semibold ${QTY_PILL[tab]}`}>
          {fmtNum(qty)}
          {uom ? ` ${uom}` : ""}
        </span>
      ) : null}
      {entries.map(([st, q]) => (
        <span
          key={st}
          className={`rounded-md px-1.5 py-0.5 text-center text-[10px] font-medium leading-tight ring-1 ring-inset ${STAGE_STYLE[st] || STAGE_STYLE.draft}`}
        >
          {stageLabel(tab, st)}
          {entries.length > 1 || !Number(qty || 0) ? ` · ${fmtNum(q)}` : ""}
        </span>
      ))}
    </div>
  );
};

// One table: a row per product + batch, with the quantity sitting in each state as columns.
// Scrolls inside its own box so the header (and totals row) stay pinned.
const OverviewPanel = ({ data, loading }) => {
  if (!data) return <div className="py-10 text-center text-slate-500">{loading ? "Loading..." : "No data."}</div>;

  const t = data.totals || {};
  const rows = data.rows || [];
  const line = "border-b border-r border-slate-300 last:border-r-0 dark:border-slate-600";
  const th = HEAD_TH;
  const td = `whitespace-nowrap px-3 py-2 text-slate-700 dark:text-slate-300 ${line}`;
  const tf = "sticky bottom-0 z-20 whitespace-nowrap border-t border-r border-slate-300 bg-slate-100 px-3 py-2 text-right last:border-r-0 dark:border-slate-600 dark:bg-slate-900";

  return (
    <div className={`space-y-3 ${loading ? "opacity-60" : ""}`}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Products" value={fmtNum(t.products, 0)} />
        <StatTile label="Open qty" value={fmtNum(t.openQty)} sub="repair + scrap + wastage" />
        <StatTile label="Open value" value={fmtMoney(t.openValue)} />
        <StatTile label="Returned to stock" value={fmtNum(t.returnedQty)} sub="back from quarantine" />
      </div>
      {/* <p className="text-xs text-slate-500 dark:text-slate-400">
        Open items only: repair hides completed, failed and cancelled; scrap hides paid and cancelled; wastage hides disposed and cancelled. Quarantine qty = open
        qty + returns still pending + lines still waiting in pending/under review; the badges under it show where it sits. Cancelled is shown for reference only.
      </p> */}

      <div className="max-h-[100vh] overflow-auto rounded-lg border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800">
        <table className="min-w-full border-separate text-sm" style={{ borderSpacing: 0 }}>
          <thead className="text-left text-xs uppercase tracking-wide">
            <tr>
              <th className={th}>Product</th>
              <th className={`${th} text-right`}>Quarantine qty</th>
              <th className={`${th} text-right`}>Returned to stock</th>
              <th className={`${th} text-right`}>In Repair</th>
              <th className={`${th} text-right`}>In Scrap</th>
              <th className={`${th} text-right`}>In Wastage</th>
              <th className={`${th} text-right`}>Total open</th>
              <th className={`${th} text-right`}>Open value</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-slate-500">
                  {loading ? "Loading..." : "Nothing open for the current filters."}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={`${r.productId}-${r.batchNo}`} className="align-top hover:bg-slate-50 dark:hover:bg-slate-700/40">
                  <td className={`px-3 py-2 ${line}`}>
                    <div className="font-medium text-slate-900 dark:text-slate-100">{r.productName || `Product #${r.productId}`}</div>
                    {r.productSku ? <div className="text-xs text-slate-500 dark:text-slate-400">{r.productSku}</div> : null}
                    {r.batchNo ? (
                      <div className="mt-1 inline-block rounded bg-teal-100 px-1.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
                        Batch: {r.batchNo}
                      </div>
                    ) : null}
                  </td>
                  <td className={`px-3 py-2 text-right ${line}`}><StatusQtyCell tab="quarantine" qty={r.quarantineQty} uom={r.uom} stages={quarantineStages(r)} /></td>
                  <td className={`${td} text-right text-emerald-700 dark:text-emerald-400`}>{qtyCell(r.returnedQty, r.uom)}</td>
                  <td className={`px-3 py-2 text-right ${line}`}><StatusQtyCell tab="repair" qty={r.repairQty} uom={r.uom} stages={r.repairStages} /></td>
                  <td className={`px-3 py-2 text-right ${line}`}><StatusQtyCell tab="scrap" qty={r.scrapQty} uom={r.uom} stages={r.scrapStages} /></td>
                  <td className={`px-3 py-2 text-right ${line}`}><StatusQtyCell tab="wastage" qty={r.wastageQty} uom={r.uom} stages={r.wastageStages} /></td>
                  <td className={`${td} text-right font-semibold text-slate-900 dark:text-slate-100`}>{qtyCell(r.openQty, r.uom)}</td>
                  <td className={`${td} text-right`}>{fmtMoney(r.openValue)}</td>
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 ? (
            <tfoot className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              <tr>
                <td className={`${tf} text-xs uppercase tracking-wide text-slate-500`}>Total (mixed UOMs)</td>
                <td className={tf}>{fmtNum(t.quarantineQty)}</td>
                <td className={tf}>{fmtNum(t.returnedQty)}</td>
                <td className={tf}>{fmtNum(t.repairQty)}</td>
                <td className={tf}>{fmtNum(t.scrapQty)}</td>
                <td className={tf}>{fmtNum(t.wastageQty)}</td>
                <td className={tf}>{fmtNum(t.openQty)}</td>
                <td className={tf}>{fmtMoney(t.openValue)}</td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- */
/* Page                                                              */
/* ---------------------------------------------------------------- */

const emptyFilters = {
  search: "",
  companyId: "",
  sectorId: "",
  categoryId: "",
  subCategoryId: "",
  productId: "",
  source: "",
  condition: "",
  entryFrom: "",
  entryTo: "",
  decidedFrom: "",
  decidedTo: "",
};

const QuarantineDisposition = () => {
  const [tab, setTab] = useState("overview");
  const [stage, setStage] = useState("all");
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(emptyFilters);
  const [draft, setDraft] = useState(emptyFilters); // what is typed in the form; only applied on Search

  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({});
  const [overview, setOverview] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, perPage: PER_PAGE, total: 0, lastPage: 1 });
  const [options, setOptions] = useState({ sectors: [], companies: [], products: [], categories: [], subCategories: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [printRows, setPrintRows] = useState(null);
  const [printing, setPrinting] = useState(false);
  const [printMeta, setPrintMeta] = useState({ tab: "repair", filtersSummary: "", generatedAt: "", columns: PRINT_COLUMN_KEYS, orientation: "portrait" });
  const [orientation, setOrientation] = useState("portrait"); // default, per request
  const [printColumns, setPrintColumns] = useState(PRINT_COLUMN_KEYS); // all columns selected by default

  const toggleColumn = (key) => {
    setPrintColumns((prev) => {
      if (prev.includes(key)) {
        // keep at least one column selected
        return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
      }
      return [...prev, key];
    });
  };

  const optionsLoaded = useRef(false);
  const requestId = useRef(0);
  const printRef = useRef(null);
  const overviewPrintRef = useRef(null);
  const [overviewPrintTick, setOverviewPrintTick] = useState(0);

  const companyOptions = useMemo(() => options.companies.map((c) => ({ value: String(c.id), label: c.name })), [options.companies]);
  const sectorOptions = useMemo(() => options.sectors.map((s) => ({ value: String(s.id), label: sectorLabel(s) })), [options.sectors]);
  const categoryOptions = useMemo(() => (options.categories || []).map((c) => ({ value: String(c.id), label: c.name })), [options.categories]);
  const allSubCategoryOptions = useMemo(() => (options.subCategories || []).map((s) => ({ value: String(s.id), label: s.name })), [options.subCategories]);
  const allProductOptions = useMemo(
    () => (options.products || []).map((p) => ({ value: String(p.id), label: p.sku ? `${p.name} (${p.sku})` : p.name })),
    [options.products],
  );

  // Category -> sub category -> product cascade (based on what is picked in the form).
  const subCategoryOptions = useMemo(
    () =>
      (options.subCategories || [])
        .filter((s) => !draft.categoryId || String(s.categoryId) === String(draft.categoryId))
        .map((s) => ({ value: String(s.id), label: s.name })),
    [options.subCategories, draft.categoryId],
  );
  const productOptions = useMemo(
    () =>
      (options.products || [])
        .filter((p) => !draft.categoryId || String(p.categoryId) === String(draft.categoryId))
        .filter((p) => !draft.subCategoryId || String(p.subCategoryId) === String(draft.subCategoryId))
        .map((p) => ({ value: String(p.id), label: p.sku ? `${p.name} (${p.sku})` : p.name })),
    [options.products, draft.categoryId, draft.subCategoryId],
  );

 // typing only, no request; changing a parent filter clears the dependent ones
  const setFilter = (key, value) =>
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "categoryId") {
        next.subCategoryId = "";
        next.productId = "";
      }
      if (key === "subCategoryId") next.productId = "";
      return next;
    });

const applySearch = () => {
  setFilters({ ...draft }); // new object so Search always reloads
  setPage(1);
};

const resetFilters = () => {
  setDraft(emptyFilters);
  setFilters(emptyFilters);
  setStage("all");
  setPage(1);
};

const hasPendingChanges = useMemo(() => JSON.stringify(draft) !== JSON.stringify(filters), [draft, filters]);
const isOverview = tab === "overview";

  // applying a search goes back to page 1
  useEffect(() => {
    setPage(1);
  }, [filters]);

  const buildParams = useCallback(
    () => ({
      tab,
      stage: stage === "all" ? "" : stage,
      search: filters.search,
      companyId: filters.companyId,
      sectorId: filters.sectorId,
      categoryId: filters.categoryId,
      subCategoryId: filters.subCategoryId,
      productId: filters.productId,
      source: filters.source,
      condition: filters.condition,
      decidedFrom: filters.decidedFrom,
      decidedTo: filters.decidedTo,
      [ENTRY_DATE_PARAMS.from]: filters.entryFrom,
      [ENTRY_DATE_PARAMS.to]: filters.entryTo,
    }),
    [tab, stage, filters],
  );

const load = useCallback(async () => {
  const id = ++requestId.current;
  setLoading(true);
  setError("");

  try {
    const withOptions = optionsLoaded.current ? "" : 1;
    let result;

    if (tab === "overview") {
      result = await service.getOverview({ ...buildParams(), tab: "", stage: "", withOptions });
      if (id !== requestId.current) return;
      setOverview(result.overview);
      setRows([]);
      setPagination({ page: 1, perPage: PER_PAGE, total: 0, lastPage: 1 });
    } else {
      result = await service.getReport({ ...buildParams(), page, limit: PER_PAGE, withOptions });
      if (id !== requestId.current) return;
      setRows(result.rows);
      setPagination(result.pagination);
    }

    setSummary(result.summary);

    if (result.filterOptions) {
      setOptions({ sectors: [], companies: [], products: [], categories: [], subCategories: [], ...result.filterOptions });
      optionsLoaded.current = true;
    }
  } catch (err) {
    if (id !== requestId.current) return;
    setError(err?.response?.data?.message || err?.message || "Failed to load quarantine disposition data.");
    setRows([]);
  } finally {
    if (id === requestId.current) setLoading(false);
  }
}, [buildParams, page, tab]);

  useEffect(() => {
    load();
  }, [load]);

  const active = summary?.[tab] || { items: 0, products: 0, quantity: 0, value: 0, byStage: {} };
  const stageChips = useMemo(() => Object.entries(active.byStage || {}), [active]);
  const isReturnTab = tab === "return_to_stock";

  const switchTab = (key) => {
    setTab(key);
    setStage("all");
    setPage(1);
  };

  const pickStage = (key) => {
    setStage(key);
    setPage(1);
  };

  /* ---------------- print ---------------- */

  const printFn = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Quarantine-Disposition-${TAB_LABELS[printMeta.tab] || printMeta.tab}`.replace(/\s+/g, "-"),
  });

  // Human-readable line listing the filters the printout was generated with.
  const buildFiltersSummary = () => {
    const parts = [];
    const nameOf = (list, id) => list.find((o) => String(o.value) === String(id))?.label;

    if (stage !== "all") parts.push(`Status: ${stageLabel(tab, stage)}`);
    if (filters.companyId) parts.push(`Company: ${nameOf(companyOptions, filters.companyId) || filters.companyId}`);
    if (filters.sectorId) parts.push(`Sector: ${nameOf(sectorOptions, filters.sectorId) || filters.sectorId}`);
    if (filters.categoryId) parts.push(`Category: ${nameOf(categoryOptions, filters.categoryId) || filters.categoryId}`);
    if (filters.subCategoryId) parts.push(`Sub category: ${nameOf(allSubCategoryOptions, filters.subCategoryId) || filters.subCategoryId}`);
    if (filters.productId) parts.push(`Product: ${nameOf(allProductOptions, filters.productId) || filters.productId}`);
    if (filters.source) parts.push(`Source: ${nameOf(SOURCE_OPTIONS, filters.source) || filters.source}`);
    if (filters.condition) parts.push(`Condition: ${nameOf(CONDITION_OPTIONS, filters.condition) || filters.condition}`);
    if (filters.entryFrom || filters.entryTo) {
      parts.push(`Entry date: ${filters.entryFrom ? fmtDate(filters.entryFrom) : "…"} to ${filters.entryTo ? fmtDate(filters.entryTo) : "…"}`);
    }
    if (filters.decidedFrom || filters.decidedTo) {
      parts.push(`Decided: ${filters.decidedFrom ? fmtDate(filters.decidedFrom) : "…"} to ${filters.decidedTo ? fmtDate(filters.decidedTo) : "…"}`);
    }
    if (filters.search) parts.push(`Search: "${filters.search}"`);

    return parts.length ? `Filters — ${parts.join("  |  ")}` : "Filters — none (all records)";
  };

  // Collect every row matching the current tab/stage/filters, then print.
  const handlePrint = async () => {
    if (isOverview) {
      setOverviewPrintTick(Date.now());
      return;
    }

    setPrinting(true);
    setError("");

    try {
      const all = [];
      let current = 1;
      let last = 1;

      do {
        // eslint-disable-next-line no-await-in-loop
        const result = await service.getReport({ ...buildParams(), page: current, limit: PRINT_LIMIT });
        all.push(...result.rows);
        last = result.pagination?.lastPage || 1;
        current += 1;
      } while (current <= last);

      setPrintMeta({
        tab,
        filtersSummary: buildFiltersSummary(),
        generatedAt: new Date().toLocaleString(),
        columns: printColumns,
        orientation,
      });
      setPrintRows(all);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Failed to prepare the print view.");
    } finally {
      setPrinting(false);
    }
  };

  const overviewPrintFn = useReactToPrint({
    contentRef: overviewPrintRef,
    documentTitle: "Quarantine-Disposition-Overview",
  });

  // Overview data is already on screen: bump the tick, print after the sheet re-renders with the new timestamp.
  useEffect(() => {
    if (!overviewPrintTick) return undefined;
    const t = setTimeout(() => overviewPrintFn(), 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overviewPrintTick]);

  // Fire the print dialog once the hidden print component has rendered the rows.
  useEffect(() => {
    if (!printRows) return undefined;
    const t = setTimeout(() => printFn(), 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [printRows]);

  return (
    <div className="space-y-4 p-4">
      {/* Title */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">Quarantine Disposition Tracker</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Items decided for repair, scrap, wastage or return to stock, and where each one is right now.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PrintOptionsMenu
            tab={tab}
            orientation={orientation}
            onOrientation={setOrientation}
            columns={printColumns}
            onToggleColumn={toggleColumn}
            onAll={() => setPrintColumns(PRINT_COLUMN_KEYS)}
            onNone={() => setPrintColumns([PRINT_COLUMN_KEYS[0]])}
            onPrint={handlePrint}
            showColumns={!isOverview}
            printing={printing}
            disabled={loading || (isOverview ? !overview?.rows?.length : pagination.total === 0)}
          />
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800/60">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Field label="Search (product, SKU, batch, entry no)">
          <input
            className={inputCls}
            value={draft.search}
            onChange={(e) => setFilter("search", e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") applySearch(); }}
            placeholder="Search..."
          />
        </Field>
        <Field label="Company">
          <SearchableSelect value={draft.companyId} onChange={(v) => setFilter("companyId", v)} options={companyOptions} placeholder="All companies" />
        </Field>
        <Field label="Sector">
          <SearchableSelect value={draft.sectorId} onChange={(v) => setFilter("sectorId", v)} options={sectorOptions} placeholder="All sectors" />
        </Field>
        <Field label="Category">
          <SearchableSelect value={draft.categoryId} onChange={(v) => setFilter("categoryId", v)} options={categoryOptions} placeholder="All categories" />
        </Field>
        <Field label="Sub category">
          <SearchableSelect value={draft.subCategoryId} onChange={(v) => setFilter("subCategoryId", v)} options={subCategoryOptions} placeholder="All sub categories" />
        </Field>
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-3">
        {/* Made Product wider */}
        <Field label="Product" className="w-full sm:w-[220px] lg:flex-[2]">
          <SearchableSelect value={draft.productId} onChange={(v) => setFilter("productId", v)} options={productOptions} placeholder="All products" />
        </Field>
        {/* Reduced Source and Condition widths */}
        <Field label="Source" className="w-full sm:w-[110px] lg:flex-[0.8]">
          <SearchableSelect value={draft.source} onChange={(v) => setFilter("source", v)} options={SOURCE_OPTIONS} placeholder="All sources" />
        </Field>
        <Field label="Condition" className="w-full sm:w-[110px] lg:flex-[0.8]">
          <SearchableSelect value={draft.condition} onChange={(v) => setFilter("condition", v)} options={CONDITION_OPTIONS} placeholder="Any condition" />
        </Field>
        <Field label="Entry date from" className="w-[130px] max-w-[135px] shrink-0">
          <input type="date" className={inputCls} value={draft.entryFrom} onChange={(e) => setFilter("entryFrom", e.target.value)} />
        </Field>
        <Field label="Entry date to" className="w-[130px] max-w-[135px] shrink-0">
          <input type="date" className={inputCls} value={draft.entryTo} onChange={(e) => setFilter("entryTo", e.target.value)} />
        </Field>
        <Field label="Decided from" className="w-[130px] max-w-[135px] shrink-0">
          <input type="date" className={inputCls} value={draft.decidedFrom} onChange={(e) => setFilter("decidedFrom", e.target.value)} />
        </Field>
        <Field label="Decided to" className="w-[130px] max-w-[135px] shrink-0">
          <input type="date" className={inputCls} value={draft.decidedTo} onChange={(e) => setFilter("decidedTo", e.target.value)} />
        </Field>
        
        
      </div>
      <div className="flex items-center gap-2 pt-3 right-align">
          <button
            type="button"
            onClick={applySearch}
            disabled={loading}
            className="h-8 rounded-md bg-indigo-600 px-3 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? "Searching..." : hasPendingChanges ? "Search •" : "Search"}
          </button>
          <button
            type="button"
            onClick={resetFilters}
            className="h-8 rounded-md px-3 text-sm font-medium  bg-rose-600  hover:bg-rose-300 text-white hover:text-dark-rose-700 "
          >
            Reset
          </button>
        </div>
    </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-700">
        {TABS.map((t) => {
          const isActive = t.key === tab;
          const count = summary?.[t.key]?.items ?? 0;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => switchTab(t.key)}
              className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition ${
                isActive
                  ? t.accent
                  : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {TAB_LABELS[t.key]}
              {t.key !== "overview" ? (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300">
          {error}
        </div>
      ) : null}

      {isOverview ? <OverviewPanel data={overview} loading={loading} /> : null}

      {!isOverview ? (
        <>
      {/* KPI tiles */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Line items" value={fmtNum(active.items, 0)} />
        <StatTile label="Distinct products" value={fmtNum(active.products, 0)} />
        <StatTile label="Total qty" value={fmtNum(active.quantity)} sub="mixed UOMs" />
        <StatTile label="Total value" value={fmtMoney(active.value)} />
      </div>

      {/* Stage chips */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Status</span>
        <button
          type="button"
          onClick={() => pickStage("all")}
          className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${
            stage === "all"
              ? "bg-slate-900 text-white ring-slate-900 dark:bg-white dark:text-slate-900"
              : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600"
          }`}
        >
          All ({active.items})
        </button>
        {stageChips.map(([key, count]) => (
          <button
            key={key}
            type="button"
            onClick={() => pickStage(key)}
            className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition ${
              stage === key ? "ring-2 ring-indigo-500" : ""
            } ${STAGE_STYLE[key] || STAGE_STYLE.draft} ${count === 0 && stage !== key ? "opacity-50" : ""}`}
          >
            {stageLabel(tab, key)} ({count})
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="max-h-[70vh] overflow-auto rounded-lg border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800">
        <table className="min-w-full border-separate text-sm" style={{ borderSpacing: 0 }}>
          <thead className="text-left text-xs uppercase tracking-wide">
            <tr>
              <th className={HEAD_TH}>Quarantine entry</th>
              <th className={HEAD_TH}>Product</th>
              <th className={HEAD_TH}>Batch</th>
              <th className={`${HEAD_TH} text-right`}>Qty</th>
              <th className={`${HEAD_TH} text-right`}>Value</th>
              <th className={HEAD_TH}>Sector</th>
              <th className={HEAD_TH}>Decided</th>
              <th className={HEAD_TH}>Current status</th>
              <th className={HEAD_TH}>{isReturnTab ? "Returned" : "Document"}</th>
              <th className={HEAD_TH}>Details</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-3 py-10 text-center text-slate-500">
                  Loading...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-3 py-10 text-center text-slate-500">
                  No items match the current filters.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const age = daysSince(row.decidedAt);
                return (
                  <tr key={row.id} className={`align-top hover:bg-slate-50 dark:hover:bg-slate-700/40 ${loading ? "opacity-60" : ""}`}>
                    <td className={`px-3 py-2 ${CELL_LINE}`}>
                      <Link to={ROUTES.entry(row.entryId)} className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                        {row.entryNo || `#${row.entryId}`}
                      </Link>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{fmtDate(row.entryDate)}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {humanize(row.source || "")}
                        {row.sourceDisplayName ? ` • ${row.sourceDisplayName}` : ""}
                      </div>
                    </td>
                    <td className={`px-3 py-2 ${CELL_LINE}`}>
                      <div className="font-medium text-slate-900 dark:text-slate-100">{row.productName || `Product #${row.productId}`}</div>
                      {row.productSku ? <div className="text-xs text-slate-500 dark:text-slate-400">{row.productSku}</div> : null}
                      {row.condition ? <div className="text-xs text-slate-500 dark:text-slate-400">{humanize(row.condition)}</div> : null}
                    </td>
                    <td className={`px-3 py-2 text-slate-700 dark:text-slate-300 ${CELL_LINE}`}>{row.batchNo || "-"}</td>
                    <td className={`whitespace-nowrap px-3 py-2 text-right text-slate-800 dark:text-slate-200 ${CELL_LINE}`}>
                      {fmtNum(row.quantity)} {row.uom || ""}
                    </td>
                    <td className={`whitespace-nowrap px-3 py-2 text-right text-slate-800 dark:text-slate-200 ${CELL_LINE}`}>{fmtMoney(row.totalCost)}</td>
                    <td className={`px-3 py-2 text-slate-700 dark:text-slate-300 ${CELL_LINE}`}>
                      <div>{row.sectorName || "-"}</div>
                      {row.quarantineSectorName && row.quarantineSectorName !== row.sectorName ? (
                        <div className="text-xs text-slate-500 dark:text-slate-400">Q: {row.quarantineSectorName}</div>
                      ) : null}
                    </td>
                    <td className={`px-3 py-2 text-slate-700 dark:text-slate-300 ${CELL_LINE}`}>
                      <div>{fmtDate(row.decidedAt)}</div>
                      {age !== null ? (
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {age === 0 ? "today" : `${age}d ago`}
                          {row.decidedByName ? ` • ${row.decidedByName}` : ""}
                        </div>
                      ) : null}
                    </td>
                    <td className={`px-3 py-2 ${CELL_LINE}`}>
                      <StageBadge tab={tab} stage={row.stage} />
                    </td>
                    <td className={`px-3 py-2 ${CELL_LINE}`}>
                      {row.document ? (
                        isReturnTab ? (
                          <span className="text-slate-700 dark:text-slate-300">{documentRef(tab, row.document)}</span>
                        ) : (
                          <>
                            <Link to={ROUTES[tab](row.document.id)} className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                              {documentRef(tab, row.document)}
                            </Link>
                            <div className="text-xs text-slate-500 dark:text-slate-400">{fmtDate(row.document.date)}</div>
                          </>
                        )
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className={`px-3 py-2 ${CELL_LINE}`}>
                      <div className="space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                        {documentLines(tab, row.document, row.quantity).map((line, i) => (
                          <div key={i} className={!row.document ? "text-slate-400" : ""}>
                            {line}
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600 dark:text-slate-300">
        <div>
          {pagination.total > 0
            ? `Showing ${(pagination.page - 1) * pagination.perPage + 1}-${Math.min(pagination.page * pagination.perPage, pagination.total)} of ${pagination.total}`
            : "0 results"}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="h-8 rounded-md border border-slate-300 px-3 disabled:opacity-40 dark:border-slate-600"
          >
            Previous
          </button>
          <span>
            Page {pagination.page} of {pagination.lastPage}
          </span>
          <button
            type="button"
            disabled={page >= pagination.lastPage || loading}
            onClick={() => setPage((p) => p + 1)}
            className="h-8 rounded-md border border-slate-300 px-3 disabled:opacity-40 dark:border-slate-600"
          >
            Next
          </button>
        </div>
      </div>

        </>
      ) : null}

      {/* Hidden overview print sheet */}
      <div style={{ display: "none" }}>
        {overview ? (
          <QuarantineDispositionOverviewPrint
            ref={overviewPrintRef}
            data={overview}
            filtersSummary={buildFiltersSummary()}
            generatedAt={overviewPrintTick ? new Date(overviewPrintTick).toLocaleString() : ""}
            orientation={orientation}
          />
        ) : null}
      </div>

      {/* Hidden print sheet (all filtered rows, not just the current page) */}
      <div style={{ display: "none" }}>
        <QuarantineDispositionPrint
          ref={printRef}
          rows={printRows || []}
          tab={printMeta.tab}
          filtersSummary={printMeta.filtersSummary}
          generatedAt={printMeta.generatedAt}
          columns={printMeta.columns}
          orientation={printMeta.orientation}
        />
      </div>
    </div>
  );
};

export default QuarantineDisposition;