// Shared formatting for every production report (form, charts, print).
// Column `type` values come from the backend: text | date | number | qty | money | percent | badge

export const TAKA = "\u09F3";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const toNum = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const group = (n, min, max) =>
  n.toLocaleString("en-US", { minimumFractionDigits: min, maximumFractionDigits: max });

// Negative values are shown in brackets: (1,234.00)
const bracket = (n, body) => (n < 0 ? `(${body})` : body);

export function fmtMoney(v, { symbol = false } = {}) {
  const n = toNum(v);
  if (n === null) return "-";
  const body = group(Math.abs(n), 2, 2);
  return bracket(n, symbol ? `${TAKA}${body}` : body);
}

export function fmtQty(v) {
  const n = toNum(v);
  if (n === null) return "-";
  return bracket(n, group(Math.abs(n), 0, 2));
}

export function fmtNumber(v) {
  const n = toNum(v);
  if (n === null) return "-";
  return bracket(n, group(Math.abs(n), 0, 2));
}

export function fmtPercent(v) {
  const n = toNum(v);
  if (n === null) return "-";
  return bracket(n, `${group(Math.abs(n), 0, 2)}%`);
}

// 2026-10-10 or 2026-10-10 02:08:58 -> 10-Oct-2026
export function fmtDate(v) {
  if (!v) return "-";
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(v);
  return `${m[3]}-${MONTHS[Number(m[2]) - 1] ?? m[2]}-${m[1]}`;
}

export function fmtValue(type, v) {
  switch (type) {
    case "money":
      return fmtMoney(v);
    case "qty":
      return fmtQty(v);
    case "number":
      return fmtNumber(v);
    case "percent":
      return fmtPercent(v);
    case "date":
      return fmtDate(v);
    default:
      return v === null || v === undefined || v === "" ? "-" : String(v);
  }
}

export const isVarianceKey = (key = "") => /variance/i.test(key);

// Negative variance = red, positive overrun = amber (colour is never the only signal:
// negatives are also bracketed).
export function varianceClass(key, v) {
  if (!isVarianceKey(key)) return "";
  const n = toNum(v);
  if (n === null || n === 0) return "";
  return n < 0 ? "text-red-600" : "text-amber-600";
}

// Light-paper badge colours. Text is always shown, colour is only a hint.
export function badgeClasses(value) {
  const s = String(value ?? "").toLowerCase();
  if (s === "feed") return "bg-emerald-50 text-emerald-700";
  if (s === "other") return "bg-sky-50 text-sky-700";
  if (/(cancel|reject)/.test(s)) return "bg-red-50 text-red-700";
  if (/(posted|completed|consumed|approved|released|not required|verified)/.test(s)) {
    return "bg-emerald-50 text-emerald-700";
  }
  if (/(revers|pending|returned|partly|late)/.test(s)) return "bg-amber-50 text-amber-700";
  return "bg-gray-100 text-gray-700";
}

// Columns that must never be summed in a totals row (rates, not amounts).
export const NO_TOTAL_KEYS = new Set([
  "unitCost",
  "costPerUnit",
  "labourPerUnit",
  "standardCostPerUnit",
  "actualCostPerUnit",
]);
