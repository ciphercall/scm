// ─────────────────────────────────────────────────────────────────────────────
// quarantine-dashboard/constants.js
// ─────────────────────────────────────────────────────────────────────────────

export const RANGE_OPTIONS = [
  { label: "Today", value: "1" },
  { label: "Last 3 Days", value: "3" },
  { label: "Last 7 Days", value: "7" },
  { label: "Last 15 Days", value: "15" },
  { label: "Last 30 Days", value: "30" },
];

export const C = {
  skyBlue: { s: "#2563EB", f: "rgba(37,99,235,0.13)" },
  emerald: { s: "#059669", f: "rgba(5,150,105,0.13)" },
  amber: { s: "#D97706", f: "rgba(217,119,6,0.13)" },
  rose: { s: "#E11D48", f: "rgba(225,29,72,0.13)" },
  violet: { s: "#7C3AED", f: "rgba(124,58,237,0.13)" },
  teal: { s: "#0D9488", f: "rgba(13,148,136,0.13)" },
  orange: { s: "#EA580C", f: "rgba(234,88,12,0.13)" },
  slate: { s: "#475569", f: "rgba(71,85,105,0.13)" },
};

export const PROD_COLOR_KEYS = ["skyBlue", "emerald", "amber", "rose", "violet", "teal", "orange", "slate"];

// Trend chart series (matches the report's quarantineDisposition bucket keys)
export const QUARANTINE_SERIES = [
  { key: "quarantineQty", label: "Quarantined", color: C.amber },
  { key: "releasedQty", label: "Released", color: C.emerald },
  { key: "rejectedQty", label: "Rejected", color: C.rose },
  { key: "scrappedQty", label: "Scrapped", color: C.slate },
  { key: "repairedQty", label: "Repaired", color: C.violet },
];

// Composition bar colours (Released / Rejected / Scrapped / Repaired)
export const DECISION_COLOR = {
  released: C.emerald,
  release: C.emerald,
  rejected: C.rose,
  reject: C.rose,
  scrapped: C.slate,
  scrap: C.slate,
  wastage: C.slate,
  repaired: C.violet,
  repair: C.violet,
};

// Tailwind gradient pairs cycled across the compact overview stat cards
export const CARD_GRADIENTS = [
  "from-amber-500 to-orange-600",
  "from-emerald-500 to-teal-600",
  "from-rose-500 to-pink-600",
  "from-slate-500 to-slate-700",
  "from-violet-500 to-purple-600",
  "from-cyan-500 to-blue-600",
  "from-lime-500 to-emerald-600",
  "from-fuchsia-500 to-pink-600",
];

// ── Formatters ────────────────────────────────────────────────────────────────
export const fmt = (n) => {
  if (n == null) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e6) return (n / 1e6).toFixed(2) + "M";
  if (abs >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return Math.round(n).toLocaleString();
};

export const cur = (n) => {
  if (n == null) return "—";
  const sign = n < 0 ? "-" : "";
  return sign + "৳" + fmt(Math.abs(n));
};

export const shortDate = (str) => str?.slice(5) ?? str;

export const titleCase = (str) =>
  (str ?? "").toString().replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());

export const baseOpts = (yFmt = (v) => fmt(v)) => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 400 },
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: "rgba(15,23,42,0.92)",
      titleColor: "#e2e8f0",
      bodyColor: "#cbd5e1",
      borderColor: "rgba(255,255,255,0.08)",
      borderWidth: 1,
      padding: 10,
      cornerRadius: 8,
    },
  },
  scales: {
    x: {
      grid: { display: false },
      ticks: { color: "#94a3b8", font: { size: 10 }, maxRotation: 45, autoSkip: true, maxTicksLimit: 16 },
    },
    y: {
      grid: { color: "rgba(148,163,184,0.10)" },
      ticks: { color: "#94a3b8", font: { size: 10 }, callback: yFmt },
    },
  },
});
