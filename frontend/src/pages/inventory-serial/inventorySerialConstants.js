// Shared options, badge tones and warranty helpers for the Inventory Serials module.

export const SERIAL_STATUSES = [
  { value: "in_stock", label: "In stock", tone: "green" },
  { value: "issued", label: "Issued", tone: "blue" },
  { value: "in_use", label: "In use", tone: "blue" },
  // Set by the transfer / receive flows; shown so existing serials display correctly, never user-selectable.
  { value: "in_transfer", label: "In transfer", tone: "blue", system: true },
  { value: "in_receive", label: "In receive", tone: "blue", system: true },
  { value: "under_repair", label: "Under repair", tone: "amber" },
  { value: "under_warranty", label: "Warranty claim", tone: "amber" },
  { value: "quarantine", label: "Quarantine", tone: "amber", system: true }, // set by the quarantine flow
  { value: "returned", label: "Returned", tone: "slate" },
  { value: "scrapped", label: "Scrapped", tone: "red" },
  { value: "disposed", label: "Disposed", tone: "red" },
  { value: "lost", label: "Lost", tone: "red" },
];

export const HOLDER_TYPES = [
  { value: "sector", label: "Sector" },
  { value: "department", label: "Department" },
  { value: "project", label: "Project" },
  { value: "employee", label: "Employee" },
  { value: "vehicle", label: "Vehicle" },
  { value: "flock", label: "Flock" },
  { value: "asset", label: "Asset" },
  { value: "other", label: "Other" },
];

// Legacy custody rows use 'user' / 'custody'; the serial vocabulary uses 'employee'.
export const normalizeHolderType = (value) =>
  value === "user" || value === "custody" ? "employee" : value;

export const TONE_CLASSES = {
  green:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/20",
  amber:
    "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20",
  red: "bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-400/20",
  slate:
    "bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300 dark:ring-slate-400/20",
};

export const statusMeta = (value) =>
  SERIAL_STATUSES.find((s) => s.value === value) || { value, label: value || "-", tone: "slate" };

export const holderTypeLabel = (value) =>
  HOLDER_TYPES.find((t) => t.value === normalizeHolderType(value))?.label || value || "-";

const pad = (n) => String(n).padStart(2, "0");
export const toISODate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function addMonths(dateStr, months) {
  if (!dateStr || months === "" || months == null) return "";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.getDate();
  d.setMonth(d.getMonth() + Number(months));
  if (d.getDate() !== day) d.setDate(0); // no overflow: Jan 31 + 1 month -> Feb 28/29
  return toISODate(d);
}

export function daysUntil(dateStr) {
  if (!dateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateStr}T00:00:00`);
  return Math.round((target - today) / 86400000);
}

// Describes the warranty column: what to say and which tone to use.
export function warrantyState(expiryDate) {
  const days = daysUntil(expiryDate);
  if (days === null) return { label: "No warranty date", tone: "slate", days: null };
  if (days < 0) return { label: `Expired ${Math.abs(days)}d ago`, tone: "red", days };
  if (days === 0) return { label: "Expires today", tone: "amber", days };
  if (days <= 30) return { label: `${days}d left`, tone: "amber", days };
  return { label: `${days}d left`, tone: "green", days };
}

export const formatDate = (value) => {
  if (!value) return "-";
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

// Label for the "held by" field, which depends on the holder type (holderId holds that record's id).
export const HOLDER_LABEL = {
  sector: "Sector",
  department: "Department",
  project: "Project",
  employee: "Employee",
  vehicle: "Vehicle",
  flock: "Flock",
  asset: "Asset",
  other: "Reference ID",
};

// Ledger (inventory_serials_transactions) labels, used by the history view.
export const TRANSACTION_TYPE_LABEL = {
  qc_received: "Received for QC",
  qc_passed: "Passed QC",
  qc_rejected: "Rejected at QC",
  grn_received: "Received on GRN",
  stock_in: "Stock in",
  transfer_out: "Transferred out",
  transfer_receive: "Transfer received",
  issue: "Issued",
  return: "Returned",
  custody_assign: "Assigned to holder",
  warranty_claim: "Warranty claim",
  warranty_sent: "Sent for warranty",
  warranty_received: "Back from warranty",
  repair_sent: "Sent for repair",
  repair_received: "Back from repair",
  quarantine_in: "Moved to quarantine",
  quarantine_out: "Released from quarantine",
  adjustment: "Adjustment",
  damaged: "Marked damaged",
  lost: "Marked lost",
  disposed: "Disposed",
};

export const REFERENCE_TYPE_LABEL = {
  qc: "QC",
  grn: "GRN",
  stock_transfer: "Stock transfer",
  stock_receive: "Stock receive",
  material_issue: "Material issue",
  material_return: "Material return",
  stock_custody: "Stock custody",
  stock: "Stock",
  warranty_claim: "Warranty claim",
  repair: "Repair",
  quarantine: "Quarantine",
  scrap_sale: "Scrap sale",
  disposal: "Disposal",
  manual: "Manual entry",
};

// Where an already-assigned serial on the assignment grid came from.
export const SERIAL_SOURCE_LABEL = {
  linked: "Assigned",
  matched: "Held",
  legacy: "Existing",
};

export const serialSourceLabel = (v) => SERIAL_SOURCE_LABEL[v] || "";

export const transactionTypeLabel = (v) => TRANSACTION_TYPE_LABEL[v] || v || "-";
export const referenceTypeLabel = (v) => REFERENCE_TYPE_LABEL[v] || v || "-";