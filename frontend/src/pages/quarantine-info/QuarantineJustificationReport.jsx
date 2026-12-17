import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useReactToPrint } from "react-to-print";
// Adjust these paths to wherever you place the files.
import QuarantineJustificationReportService from "@/services/QuarantineJustificationReportService";
import { sectorLabel } from "@/services/SectorService";
import QuarantineDecisionPrint from "./QuarantineDecisionPrint";
import TransferJustificationPrint from "./TransferJustificationPrint";
import { fmtDate, fmtNum, humanize } from "./quarantineDispositionUtils";

const service = new QuarantineJustificationReportService();

/* ---------------------------------------------------------------- */
/* Config — adjust to your project                                   */
/* ---------------------------------------------------------------- */

// Same entry/transfer date param names the other list pages send to applyDateRangeFilter().
const DATE_PARAMS = { from: "startDate", to: "endDate" };

const ROUTES = {
  quarantine: (id) => `/quarantine-details/${id}`,
  transfer: (id) => `/stock-transfer-details/${id}`, // change to your real StockTransferDetails route
};

const PER_PAGE = 25;
const PRINT_LIMIT = 200; // rows per request while collecting everything for print (backend max)

const TABS = [
  { key: "transfers", label: "Transfer Justification", accent: "border-indigo-500 text-indigo-700 dark:text-indigo-400" },
  { key: "decisions", label: "Quarantine Decisions", accent: "border-amber-500 text-amber-700 dark:text-amber-400" },
];

const SOURCE_TYPE_OPTIONS = [
  { value: "request", label: "Product request" },
  { value: "quarantine", label: "Recheck / Quarantine" },
  { value: "manual", label: "Manual (no reference)" },
];

const DECISION_OPTIONS = [
  { value: "pending", label: "Pending decision" },
  { value: "repair", label: "Repair" },
  { value: "scrap", label: "Scrap" },
  { value: "wastage", label: "Wastage" },
  { value: "return_to_stock", label: "Return to stock" },
];

const DECISION_STATE_OPTIONS = [
  { value: "pending", label: "Has pending decision" },
  { value: "decided", label: "All decided" },
];

const ENTRY_SOURCE_OPTIONS = [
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

const BADGE = {
  slate: "bg-slate-100 text-slate-700 ring-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600",
  indigo: "bg-indigo-100 text-indigo-800 ring-indigo-300 dark:bg-indigo-900/40 dark:text-indigo-300 dark:ring-indigo-700",
  teal: "bg-teal-100 text-teal-800 ring-teal-300 dark:bg-teal-900/40 dark:text-teal-300 dark:ring-teal-700",
  amber: "bg-amber-100 text-amber-800 ring-amber-300 dark:bg-amber-900/40 dark:text-amber-300 dark:ring-amber-700",
  red: "bg-red-100 text-red-800 ring-red-300 dark:bg-red-900/40 dark:text-red-300 dark:ring-red-700",
  emerald: "bg-emerald-100 text-emerald-800 ring-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-300 dark:ring-emerald-700",
  rose: "bg-rose-100 text-rose-800 ring-rose-300 dark:bg-rose-900/40 dark:text-rose-300 dark:ring-rose-700",
  sky: "bg-sky-100 text-sky-800 ring-sky-300 dark:bg-sky-900/40 dark:text-sky-300 dark:ring-sky-700",
  purple: "bg-purple-100 text-purple-800 ring-purple-300 dark:bg-purple-900/40 dark:text-purple-300 dark:ring-purple-700",
};

const SOURCE_TYPE = {
  request: { label: "Product request", tone: "indigo" },
  quarantine: { label: "Recheck / Quarantine", tone: "teal" },
  manual: { label: "Manual — no reference", tone: "red" },
};

const COVERAGE = {
  none: { label: "Not transferred", tone: "slate" },
  partial: { label: "Partially transferred", tone: "amber" },
  full: { label: "Fully transferred", tone: "emerald" },
  over: { label: "Over-transferred", tone: "red" },
};

const DECISION = {
  pending: { label: "Pending decision", tone: "amber" },
  repair: { label: "Repair", tone: "sky" },
  scrap: { label: "Scrap", tone: "rose" },
  wastage: { label: "Wastage", tone: "slate" },
  return_to_stock: { label: "Return to stock", tone: "emerald" },
};

const STATUS_TONE = {
  draft: "slate",
  pending: "amber",
  pending_review: "purple",
  under_review: "amber",
  approved: "sky",
  in_transit: "indigo",
  received: "emerald",
  short_received: "amber",
  decided: "sky",
  closed: "emerald",
  cancelled: "red",
  rejected: "red",
};

const inputCls =
  "h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";

const HEAD_TH =
  "sticky top-0 z-20 whitespace-nowrap border-b border-r border-indigo-400 bg-indigo-600 px-3 py-2.5 font-bold text-white last:border-r-0 dark:border-indigo-500 dark:bg-indigo-700";
const CELL = "border-b border-r border-slate-300 px-3 py-2 align-top last:border-r-0 dark:border-slate-600";

const daysSince = (value) => {
  if (!value) return null;
  const d = new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
};

const qtyText = (v, uom) => `${fmtNum(v)}${uom ? ` ${uom}` : ""}`;

const emptyFilters = {
  search: "",
  companyId: "",
  sectorId: "",
  categoryId: "",
  subCategoryId: "",
  productId: "",
  // transfers tab
  status: "",
  sourceType: "",
  // decisions tab
  entryStatus: "",
  source: "",
  decisionState: "",
  decision: "",
  condition: "",
  // shared date range (transfer date / entry date)
  dateFrom: "",
  dateTo: "",
};

const EMPTY_OPTIONS = { sectors: [], companies: [], products: [], categories: [], subCategories: [], statuses: [] };

/* ---------------------------------------------------------------- */
/* Small components                                                  */
/* ---------------------------------------------------------------- */

const Badge = ({ tone = "slate", children, className = "" }) => (
  <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${BADGE[tone] || BADGE.slate} ${className}`}>
    {children}
  </span>
);

const StatusBadge = ({ status }) =>
  status ? <Badge tone={STATUS_TONE[status] || "slate"}>{humanize(status)}</Badge> : <span className="text-slate-400">-</span>;

const StatTile = ({ label, value, sub, tone }) => (
  <div
    className={`rounded-lg border px-4 py-3 ${
      tone === "warn"
        ? "border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/20"
        : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800"
    }`}
  >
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

const SearchableSelect = ({ value, onChange, options, placeholder }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef(null);
  const searchRef = useRef(null);

  const current = options.find((o) => String(o.value) === String(value));
  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () => (q ? options.filter((o) => String(o.label).toLowerCase().includes(q)) : [{ value: "", label: placeholder }, ...options]),
    [options, q, placeholder],
  );

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    setQuery("");
    setTimeout(() => searchRef.current?.focus(), 0);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const choose = (opt) => {
    onChange(String(opt.value));
    setOpen(false);
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`${inputCls} flex items-center justify-between gap-2 text-left ${current ? "font-medium text-indigo-700 dark:text-indigo-300" : ""}`}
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
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
                if (e.key === "Enter" && visible[0]) {
                  e.preventDefault();
                  choose(visible[0]);
                }
              }}
              placeholder="Type to search..."
              className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-sm text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <ul className="max-h-60 overflow-y-auto py-1">
            {visible.length === 0 ? (
              <li className="px-3 py-2 text-sm text-slate-500">No matches</li>
            ) : (
              visible.map((opt, i) => (
                <li
                  key={`${opt.value}-${i}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(opt);
                  }}
                  className={`cursor-pointer px-3 py-1.5 text-sm hover:bg-indigo-50 dark:hover:bg-slate-700 ${
                    String(opt.value) === String(value) ? "font-semibold text-indigo-700 dark:text-indigo-300" : "text-slate-700 dark:text-slate-200"
                  } ${opt.value === "" ? "text-slate-500 dark:text-slate-400" : ""}`}
                >
                  {opt.label}
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
};

/* ---------------------------------------------------------------- */
/* Tab 1 — Transfer justification                                    */
/* ---------------------------------------------------------------- */

const TransferTable = ({ rows, loading }) => (
  <div className="max-h-[70vh] overflow-auto rounded-lg border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800">
    <table className="min-w-full border-separate text-sm" style={{ borderSpacing: 0 }}>
      <thead className="text-left text-xs uppercase tracking-wide">
        <tr>
          <th className={HEAD_TH}>Transfer</th>
          <th className={HEAD_TH}>From → To</th>
          <th className={HEAD_TH}>Product</th>
          <th className={HEAD_TH}>Why transferred</th>
          <th className={`${HEAD_TH} text-right`}>In request / quarantine</th>
          <th className={`${HEAD_TH} text-right`}>This transfer</th>
          <th className={`${HEAD_TH} text-right`}>Transferred against it</th>
        </tr>
      </thead>
      <tbody>
        {loading && rows.length === 0 ? (
          <tr>
            <td colSpan={7} className="px-3 py-10 text-center text-slate-500">Loading...</td>
          </tr>
        ) : rows.length === 0 ? (
          <tr>
            <td colSpan={7} className="px-3 py-10 text-center text-slate-500">No transfers match the current filters.</td>
          </tr>
        ) : (
          rows.map((r) => {
            const src = r.source;
            const type = SOURCE_TYPE[r.sourceType] || SOURCE_TYPE.manual;
            const reasonLines = [
              r.transferFor ? `For: ${humanize(r.transferFor)}` : "",
              r.transferReason || "",
              r.itemRemarks || r.transferRemarks || "",
            ].filter(Boolean);
            const cov = COVERAGE[r.coverage];

            return (
              <tr key={r.id} className={`hover:bg-slate-50 dark:hover:bg-slate-700/40 ${loading ? "opacity-60" : ""}`}>
                <td className={CELL}>
                  <Link to={ROUTES.transfer(r.transferId)} className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                    {r.transferNo || `#${r.transferId}`}
                  </Link>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{fmtDate(r.transferDate)}</div>
                  <div className="mt-1"><StatusBadge status={r.transferStatus} /></div>
                </td>
                <td className={`${CELL} text-slate-700 dark:text-slate-300`}>
                  <div>{r.fromSectorName || "-"}</div>
                  <div className="text-xs text-slate-400">↓</div>
                  <div>{r.toSectorName || "-"}</div>
                </td>
                <td className={CELL}>
                  <div className="font-medium text-slate-900 dark:text-slate-100">{r.productName || `Product #${r.productId}`}</div>
                  {r.productSku ? <div className="text-xs text-slate-500 dark:text-slate-400">{r.productSku}</div> : null}
                  {r.batchNo ? (
                    <div className="mt-1 inline-block rounded bg-teal-100 px-1.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
                      Batch: {r.batchNo}
                    </div>
                  ) : null}
                  {r.stockCondition ? <div className="text-xs text-slate-500 dark:text-slate-400">{humanize(r.stockCondition)}</div> : null}
                </td>
                <td className={CELL}>
                  <Badge tone={type.tone}>{type.label}</Badge>
                  {src?.reference ? (
                    <div className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {src.type === "quarantine" && src.entryId ? (
                        <Link to={ROUTES.quarantine(src.entryId)} className="text-indigo-600 hover:underline dark:text-indigo-400">{src.reference}</Link>
                      ) : (
                        src.reference
                      )}
                    </div>
                  ) : null}
                  <div className="mt-1 space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                    {reasonLines.length ? (
                      reasonLines.map((l, i) => <div key={i}>{l}</div>)
                    ) : (
                      <div className={r.sourceType === "manual" ? "font-medium text-red-600 dark:text-red-400" : "text-slate-400"}>No reason recorded</div>
                    )}
                  </div>
                </td>
                <td className={`${CELL} text-right`}>
                  {src?.type === "request" ? (
                    <div className="space-y-0.5">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {src.requestedQty !== null ? `Requested ${qtyText(src.requestedQty, r.uom)}` : "-"}
                      </div>
                      {src.approvedQty !== null ? <div className="text-xs text-slate-500 dark:text-slate-400">Approved {qtyText(src.approvedQty, r.uom)}</div> : null}
                      {src.itemStatus ? <div className="text-xs text-slate-500 dark:text-slate-400">{humanize(src.itemStatus)}</div> : null}
                    </div>
                  ) : src?.type === "quarantine" ? (
                    <div className="space-y-1">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {src.sourceQty !== null ? `Quarantined ${qtyText(src.sourceQty, r.uom)}` : "-"}
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        {src.decision ? <Badge tone={(DECISION[src.decision] || DECISION.pending).tone}>{(DECISION[src.decision] || DECISION.pending).label}</Badge> : null}
                        {src.isTransferAble ? (
                          <Badge tone={src.isTransferAble === "Yes" ? "emerald" : "red"}>Transferable: {src.isTransferAble}</Badge>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </td>
                <td className={`${CELL} text-right`}>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{qtyText(r.plannedQty, r.uom)}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Dispatched {fmtNum(r.dispatchedQty)}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Received {fmtNum(r.receivedQty)}</div>
                  {r.varianceQty ? <div className="text-xs font-medium text-amber-600">Variance {fmtNum(r.varianceQty)}</div> : null}
                </td>
                <td className={`${CELL} text-right`}>
                  {cov ? (
                    <div className="space-y-1">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {fmtNum(src.totalTransferred)} / {fmtNum(src.sourceQty)}
                      </div>
                      <Badge tone={cov.tone}>{cov.label}</Badge>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Remaining {qtyText(r.remainingQty, r.uom)}</div>
                    </div>
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </td>
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  </div>
);

/* ---------------------------------------------------------------- */
/* Tab 2 — Quarantine decisions                                      */
/* ---------------------------------------------------------------- */

const DIVIDER = "3px solid #94a3b8";

// Flat table, same layout as the print sheet: one row per product line, the quarantine
// entry's own cells are merged (rowSpan) over its lines. Nothing to expand.
const DecisionTable = ({ rows, loading, offset = 0 }) => {
  const lineCount = rows.reduce((n, e) => n + e.items.length, 0);
  const COLS = 12;

  return (
    <div className="max-h-[75vh] overflow-auto rounded-lg border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800">
      <table className="min-w-full border-separate text-sm" style={{ borderSpacing: 0 }}>
        <thead className="text-left text-xs uppercase tracking-wide">
          <tr>
            <th className={`${HEAD_TH} w-10 text-center`}>Sl</th>
            <th className={HEAD_TH}>Quarantine entry</th>
            <th className={HEAD_TH}>Sector</th>
            <th className={HEAD_TH}>Status</th>
            <th className={HEAD_TH} style={{ borderLeft: DIVIDER }}>Product</th>
            <th className={HEAD_TH}>Batch</th>
            <th className={`${HEAD_TH} text-right`}>Qty</th>
            <th className={HEAD_TH}>Condition</th>
            <th className={HEAD_TH} style={{ borderLeft: DIVIDER }}>Decision</th>
            <th className={HEAD_TH}>Decided by</th>
            <th className={HEAD_TH}>Remarks</th>
            <th className={`${HEAD_TH} text-right`}>Transferred</th>
          </tr>
        </thead>
        <tbody>
          {loading && lineCount === 0 ? (
            <tr>
              <td colSpan={COLS} className="px-3 py-10 text-center text-slate-500">Loading...</td>
            </tr>
          ) : lineCount === 0 ? (
            <tr>
              <td colSpan={COLS} className="px-3 py-10 text-center text-slate-500">No quarantine entries match the current filters.</td>
            </tr>
          ) : (
            rows.map((e, ei) => {
              const entryAge = daysSince(e.entryDate);
              return e.items.map((it, i) => {
                const d = DECISION[it.decision] || DECISION.pending;
                const pending = it.decision === "pending";
                const age = daysSince(it.decidedAt);
                const rowBg = pending ? "bg-amber-50 dark:bg-amber-900/10" : "";
                const span = e.items.length;
                const entryCell = `${CELL} bg-white dark:bg-slate-800`;

                return (
                  <tr key={`${e.id}-${it.id}`} className={`${rowBg} ${loading ? "opacity-60" : ""}`}>
                    {i === 0 ? (
                      <>
                        <td rowSpan={span} className={`${entryCell} text-center text-slate-600 dark:text-slate-300`}>{offset + ei + 1}</td>
                        <td rowSpan={span} className={entryCell}>
                          <Link to={ROUTES.quarantine(e.id)} className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                            {e.entryNo || `#${e.id}`}
                          </Link>
                          <div className="text-xs text-slate-500 dark:text-slate-400">{fmtDate(e.entryDate)}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {humanize(e.source || "")}
                            {e.sourceDisplayName ? ` • ${e.sourceDisplayName}` : ""}
                          </div>
                        </td>
                        <td rowSpan={span} className={`${entryCell} text-slate-700 dark:text-slate-300`}>
                          <div>{e.sectorName || "-"}</div>
                          {e.quarantineSectorName && e.quarantineSectorName !== e.sectorName ? (
                            <div className="text-xs text-slate-500 dark:text-slate-400">Q: {e.quarantineSectorName}</div>
                          ) : null}
                        </td>
                        <td rowSpan={span} className={entryCell}>
                          <StatusBadge status={e.status} />
                          {e.pendingCount > 0 ? (
                            <div className="mt-1">
                              <Badge tone="amber" className="font-semibold">
                                {e.pendingCount} pending{entryAge !== null ? ` · ${entryAge}d` : ""}
                              </Badge>
                            </div>
                          ) : null}
                        </td>
                      </>
                    ) : null}

                    <td className={CELL} style={{ borderLeft: DIVIDER }}>
                      <div className="font-medium text-slate-900 dark:text-slate-100">{it.productName || `Product #${it.productId}`}</div>
                      {it.productSku ? <div className="text-xs text-slate-500 dark:text-slate-400">{it.productSku}</div> : null}
                    </td>
                    <td className={`${CELL} text-slate-700 dark:text-slate-300`}>{it.batchNo || "-"}</td>
                    <td className={`${CELL} whitespace-nowrap text-right font-semibold text-slate-900 dark:text-slate-100`}>{qtyText(it.quantity, it.uom)}</td>
                    <td className={`${CELL} text-slate-700 dark:text-slate-300`}>
                      {it.condition ? humanize(it.condition) : "-"}
                      {it.isTransferAble ? <div className="text-xs text-slate-500 dark:text-slate-400">Transferable: {it.isTransferAble}</div> : null}
                    </td>
                    <td className={CELL} style={{ borderLeft: DIVIDER }}>
                      <Badge tone={d.tone}>{d.label}</Badge>
                      {!pending && Number(it.decisionQty) && Number(it.decisionQty) !== Number(it.quantity) ? (
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Decided qty {fmtNum(it.decisionQty)}</div>
                      ) : null}
                    </td>
                    <td className={`${CELL} text-slate-700 dark:text-slate-300`}>
                      {pending ? (
                        <span className="font-medium text-amber-700 dark:text-amber-400">Waiting for decision</span>
                      ) : (
                        <>
                          <div>{it.decidedByName || "-"}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {fmtDate(it.decidedAt)}
                            {age !== null ? ` • ${age === 0 ? "today" : `${age}d ago`}` : ""}
                          </div>
                        </>
                      )}
                    </td>
                    <td className={`${CELL} max-w-[16rem] text-slate-600 dark:text-slate-300`}>{it.decisionRemarks || it.remarks || <span className="text-slate-400">-</span>}</td>
                    <td className={`${CELL} whitespace-nowrap text-right`}>
                      {Number(it.transferredQty) ? <span className="font-medium text-teal-700 dark:text-teal-400">{qtyText(it.transferredQty, it.uom)}</span> : <span className="text-slate-400">-</span>}
                    </td>
                  </tr>
                );
              });
            })
          )}
        </tbody>
      </table>
    </div>
  );
};

/* ---------------------------------------------------------------- */
/* Page                                                              */
/* ---------------------------------------------------------------- */

const QuarantineJustificationReport = () => {
  const [tab, setTab] = useState("transfers");
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(emptyFilters);
  const [draft, setDraft] = useState(emptyFilters); // typed values; only applied on Search

  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({});
  const [pagination, setPagination] = useState({ page: 1, perPage: PER_PAGE, total: 0, lastPage: 1 });
  const [optionsByTab, setOptionsByTab] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [printRows, setPrintRows] = useState(null);
  const [printing, setPrinting] = useState(false);
  const [orientation, setOrientation] = useState("landscape");
  const [printMeta, setPrintMeta] = useState({ tab: "transfers", summary: {}, filtersSummary: "", generatedAt: "", orientation: "landscape" });
  const printRef = useRef(null);

  const optionsLoaded = useRef({});
  const requestId = useRef(0);

  const options = optionsByTab[tab] || EMPTY_OPTIONS;
  const isTransfers = tab === "transfers";

  const companyOptions = useMemo(() => options.companies.map((c) => ({ value: String(c.id), label: c.name })), [options.companies]);
  const sectorOptions = useMemo(() => options.sectors.map((s) => ({ value: String(s.id), label: sectorLabel(s) })), [options.sectors]);
  const categoryOptions = useMemo(() => options.categories.map((c) => ({ value: String(c.id), label: c.name })), [options.categories]);
  const statusOptions = useMemo(() => options.statuses.map((s) => ({ value: s, label: humanize(s) })), [options.statuses]);

  // Category -> sub category -> product cascade (driven by what is picked in the form).
  const subCategoryOptions = useMemo(
    () =>
      options.subCategories
        .filter((s) => !draft.categoryId || String(s.categoryId) === String(draft.categoryId))
        .map((s) => ({ value: String(s.id), label: s.name })),
    [options.subCategories, draft.categoryId],
  );
  const productOptions = useMemo(
    () =>
      options.products
        .filter((p) => !draft.categoryId || String(p.categoryId) === String(draft.categoryId))
        .filter((p) => !draft.subCategoryId || String(p.subCategoryId) === String(draft.subCategoryId))
        .map((p) => ({ value: String(p.id), label: p.sku ? `${p.name} (${p.sku})` : p.name })),
    [options.products, draft.categoryId, draft.subCategoryId],
  );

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
    setPage(1);
  };

  const hasPendingChanges = useMemo(() => JSON.stringify(draft) !== JSON.stringify(filters), [draft, filters]);

  const buildParams = useCallback(() => {
    const common = {
      search: filters.search,
      companyId: filters.companyId,
      sectorId: filters.sectorId,
      categoryId: filters.categoryId,
      subCategoryId: filters.subCategoryId,
      productId: filters.productId,
      [DATE_PARAMS.from]: filters.dateFrom,
      [DATE_PARAMS.to]: filters.dateTo,
    };

    return tab === "transfers"
      ? { ...common, status: filters.status, sourceType: filters.sourceType }
      : {
          ...common,
          entryStatus: filters.entryStatus,
          source: filters.source,
          decisionState: filters.decisionState,
          decision: filters.decision,
          condition: filters.condition,
        };
  }, [tab, filters]);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError("");

    try {
      const params = { ...buildParams(), page, limit: PER_PAGE, withOptions: optionsLoaded.current[tab] ? "" : 1 };
      const result = tab === "transfers" ? await service.getTransferJustification(params) : await service.getDecisions(params);
      if (id !== requestId.current) return;

      setRows(result.rows);
      setSummary(result.summary);
      setPagination(result.pagination);

      if (result.filterOptions) {
        setOptionsByTab((prev) => ({ ...prev, [tab]: { ...EMPTY_OPTIONS, ...result.filterOptions } }));
        optionsLoaded.current[tab] = true;
      }
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err?.response?.data?.message || err?.message || "Failed to load the report.");
      setRows([]);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [buildParams, page, tab]);

  useEffect(() => {
    load();
  }, [load]);

  const switchTab = (key) => {
    if (key === tab) return;
    setRows([]); // the two tabs have different row shapes
    setSummary({});
    setTab(key);
    setPage(1);
  };

  const bySource = summary?.bySource || {};

  /* ---------------- print ---------------- */

  const printFn = useReactToPrint({
    contentRef: printRef,
    documentTitle: isTransfers ? "Transfer-Justification-Report" : "Quarantine-Decision-Report",
  });

  const buildFiltersSummary = () => {
    const nameOf = (list, v) => list.find((o) => String(o.value) === String(v))?.label || v;
    const allSubs = options.subCategories.map((s) => ({ value: String(s.id), label: s.name }));
    const allProducts = options.products.map((p) => ({ value: String(p.id), label: p.sku ? `${p.name} (${p.sku})` : p.name }));
    const parts = [];

    if (filters.companyId) parts.push(`Company: ${nameOf(companyOptions, filters.companyId)}`);
    if (filters.sectorId) parts.push(`Sector: ${nameOf(sectorOptions, filters.sectorId)}`);
    if (filters.categoryId) parts.push(`Category: ${nameOf(categoryOptions, filters.categoryId)}`);
    if (filters.subCategoryId) parts.push(`Sub category: ${nameOf(allSubs, filters.subCategoryId)}`);
    if (filters.productId) parts.push(`Product: ${nameOf(allProducts, filters.productId)}`);

    if (tab === "transfers") {
      if (filters.sourceType) parts.push(`Reason source: ${nameOf(SOURCE_TYPE_OPTIONS, filters.sourceType)}`);
      if (filters.status) parts.push(`Transfer status: ${humanize(filters.status)}`);
    } else {
      if (filters.decisionState) parts.push(`Decision state: ${nameOf(DECISION_STATE_OPTIONS, filters.decisionState)}`);
      if (filters.decision) parts.push(`Decision: ${nameOf(DECISION_OPTIONS, filters.decision)}`);
      if (filters.entryStatus) parts.push(`Entry status: ${humanize(filters.entryStatus)}`);
      if (filters.source) parts.push(`Source: ${nameOf(ENTRY_SOURCE_OPTIONS, filters.source)}`);
      if (filters.condition) parts.push(`Condition: ${nameOf(CONDITION_OPTIONS, filters.condition)}`);
    }

    if (filters.dateFrom || filters.dateTo) {
      parts.push(`${tab === "transfers" ? "Transfer" : "Entry"} date: ${filters.dateFrom ? fmtDate(filters.dateFrom) : "…"} to ${filters.dateTo ? fmtDate(filters.dateTo) : "…"}`);
    }
    if (filters.search) parts.push(`Search: "${filters.search}"`);

    return parts.length ? `Filters — ${parts.join("  |  ")}` : "Filters — none (all records)";
  };

  // Collect every row matching the applied filters (not just the current page), then print.
  const handlePrint = async () => {
    setPrinting(true);
    setError("");

    try {
      const all = [];
      let current = 1;
      let last = 1;
      let printSummary = {};

      do {
        const params = { ...buildParams(), page: current, limit: PRINT_LIMIT };
        // eslint-disable-next-line no-await-in-loop
        const result = tab === "transfers" ? await service.getTransferJustification(params) : await service.getDecisions(params);
        all.push(...result.rows);
        if (current === 1) printSummary = result.summary;
        last = result.pagination?.lastPage || 1;
        current += 1;
      } while (current <= last);

      setPrintMeta({ tab, summary: printSummary, filtersSummary: buildFiltersSummary(), generatedAt: new Date().toLocaleString(), orientation });
      setPrintRows(all);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Failed to prepare the print view.");
    } finally {
      setPrinting(false);
    }
  };

  // Fire the print dialog once the hidden sheet has rendered the rows.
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
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">Quarantine &amp; Transfer Justification Report</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Why products were transferred and how much went against each request or quarantine line, and what was decided for every product in a quarantine entry.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={orientation}
            onChange={(e) => setOrientation(e.target.value)}
            aria-label="Print orientation"
            className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="landscape">Landscape</option>
            <option value="portrait">Portrait</option>
          </select>
          <button
            type="button"
            onClick={handlePrint}
            disabled={loading || printing || pagination.total === 0}
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
          >
            {printing ? "Preparing..." : "Print"}
          </button>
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
          <Field label={isTransfers ? "Search (transfer no, request no, quarantine no, product, batch)" : "Search (entry no, product, SKU, batch)"}>
            <input
              className={inputCls}
              value={draft.search}
              onChange={(e) => setFilter("search", e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applySearch();
              }}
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
          <Field label="Product" className="w-full sm:w-[220px] lg:flex-[2]">
            <SearchableSelect value={draft.productId} onChange={(v) => setFilter("productId", v)} options={productOptions} placeholder="All products" />
          </Field>

          {isTransfers ? (
            <>
              <Field label="Reason source" className="w-full sm:w-[170px] lg:flex-1">
                <SearchableSelect value={draft.sourceType} onChange={(v) => setFilter("sourceType", v)} options={SOURCE_TYPE_OPTIONS} placeholder="All sources" />
              </Field>
              <Field label="Transfer status" className="w-full sm:w-[150px] lg:flex-1">
                <SearchableSelect value={draft.status} onChange={(v) => setFilter("status", v)} options={statusOptions} placeholder="Any status" />
              </Field>
            </>
          ) : (
            <>
              <Field label="Decision state" className="w-full sm:w-[170px] lg:flex-1">
                <SearchableSelect value={draft.decisionState} onChange={(v) => setFilter("decisionState", v)} options={DECISION_STATE_OPTIONS} placeholder="All entries" />
              </Field>
              <Field label="Decision" className="w-full sm:w-[150px] lg:flex-1">
                <SearchableSelect value={draft.decision} onChange={(v) => setFilter("decision", v)} options={DECISION_OPTIONS} placeholder="Any decision" />
              </Field>
              <Field label="Entry status" className="w-full sm:w-[140px] lg:flex-1">
                <SearchableSelect value={draft.entryStatus} onChange={(v) => setFilter("entryStatus", v)} options={statusOptions} placeholder="Any status" />
              </Field>
              <Field label="Source" className="w-full sm:w-[120px] lg:flex-[0.8]">
                <SearchableSelect value={draft.source} onChange={(v) => setFilter("source", v)} options={ENTRY_SOURCE_OPTIONS} placeholder="All sources" />
              </Field>
              <Field label="Condition" className="w-full sm:w-[120px] lg:flex-[0.8]">
                <SearchableSelect value={draft.condition} onChange={(v) => setFilter("condition", v)} options={CONDITION_OPTIONS} placeholder="Any condition" />
              </Field>
            </>
          )}

          <Field label={isTransfers ? "Transfer date from" : "Entry date from"} className="w-[130px] max-w-[135px] shrink-0">
            <input type="date" className={inputCls} value={draft.dateFrom} onChange={(e) => setFilter("dateFrom", e.target.value)} />
          </Field>
          <Field label={isTransfers ? "Transfer date to" : "Entry date to"} className="w-[130px] max-w-[135px] shrink-0">
            <input type="date" className={inputCls} value={draft.dateTo} onChange={(e) => setFilter("dateTo", e.target.value)} />
          </Field>
        </div>

        <div className="flex items-center gap-2 pt-3">
          <button
            type="button"
            onClick={applySearch}
            disabled={loading}
            className="h-8 rounded-md bg-indigo-600 px-3 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? "Searching..." : hasPendingChanges ? "Search •" : "Search"}
          </button>
          <button type="button" onClick={resetFilters} className="h-8 rounded-md bg-rose-600 px-3 text-sm font-medium text-white hover:bg-rose-500">
            Reset
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-700">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => switchTab(t.key)}
            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition ${
              t.key === tab ? t.accent : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {t.label}
            {t.key === tab ? (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-700 dark:text-slate-200">{pagination.total}</span>
            ) : null}
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300">{error}</div>
      ) : null}

      {/* KPI tiles */}
      {isTransfers ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <StatTile label="Transfer lines" value={fmtNum(summary.lines, 0)} sub={`${fmtNum(summary.transfers, 0)} transfers`} />
          <StatTile label="Product request" value={fmtNum(bySource.request, 0)} sub="lines" />
          <StatTile label="Recheck / Quarantine" value={fmtNum(bySource.quarantine, 0)} sub="lines" />
          <StatTile label="Manual — no reference" value={fmtNum(bySource.manual, 0)} sub="lines with no request or quarantine" tone={bySource.manual ? "warn" : undefined} />
          <StatTile label="Qty transferred" value={fmtNum(summary.plannedQty)} sub={`${fmtNum(summary.receivedQty)} received • mixed UOMs`} />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <StatTile label="Entries" value={fmtNum(summary.entries, 0)} sub={`${fmtNum(summary.entriesWithPending, 0)} with pending`} />
          {["pending", "repair", "scrap", "wastage", "return_to_stock"].map((k) => (
            <StatTile
              key={k}
              label={DECISION[k].label}
              value={fmtNum(summary[k]?.items, 0)}
              sub={`${fmtNum(summary[k]?.qty)} qty`}
              tone={k === "pending" && summary[k]?.items ? "warn" : undefined}
            />
          ))}
        </div>
      )}

      {isTransfers ? <TransferTable rows={rows} loading={loading} /> : <DecisionTable rows={rows} loading={loading} offset={(pagination.page - 1) * pagination.perPage} />}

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

      {/* Hidden print sheet: all filtered rows, flat table, nothing collapsed */}
      <div style={{ display: "none" }}>
        {printRows ? (
          printMeta.tab === "transfers" ? (
            <TransferJustificationPrint ref={printRef} rows={printRows} summary={printMeta.summary} filtersSummary={printMeta.filtersSummary} generatedAt={printMeta.generatedAt} orientation={printMeta.orientation} />
          ) : (
            <QuarantineDecisionPrint ref={printRef} rows={printRows} summary={printMeta.summary} filtersSummary={printMeta.filtersSummary} generatedAt={printMeta.generatedAt} orientation={printMeta.orientation} />
          )
        ) : null}
      </div>
    </div>
  );
};

export default QuarantineJustificationReport;