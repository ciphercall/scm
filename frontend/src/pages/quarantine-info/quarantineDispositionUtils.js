// Shared by QuarantineDisposition.jsx (screen) and QuarantineDispositionPrint.jsx (print).

export const TAB_LABELS = {
  overview: "Overview",
  repair: "In Repair",
  scrap: "In Scrap Sale",
  wastage: "In Wastage",
  return_to_stock: "Returned to Stock",
};

const NOT_CREATED_LABEL = {
  repair: "Repair order not created",
  scrap: "Scrap sale not created",
  wastage: "Wastage not created",
};

const STAGE_LABEL_OVERRIDES = {
  awaiting_return: "Awaiting return",
  partially_returned: "Partially returned",
  returned: "Returned to stock",
};

// Print column order is fixed; the person only chooses which of these show.
export const PRINT_COLUMN_KEYS = ["entry", "product", "batch", "qty", "value", "sector", "decided", "status", "document", "details"];

export const printColumnLabel = (tab, key) => {
  const labels = {
    entry: "Quarantine Entry",
    product: "Product",
    batch: "Batch",
    qty: "Qty",
    value: "Value",
    sector: "Sector",
    decided: "Decided",
    status: "Current Status",
    document: tab === "return_to_stock" ? "Returned" : "Document",
    details: "Details",
  };
  return labels[key] || humanize(key);
};

export const humanize = (value = "") =>
  String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

export const stageLabel = (tab, stage) => {
  if (stage === "not_created") return NOT_CREATED_LABEL[tab] || "Not created";
  return STAGE_LABEL_OVERRIDES[stage] || humanize(stage);
};

export const fmtNum = (value, digits = 2) =>
  Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: digits });

export const fmtMoney = (value) =>
  Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtDate = (value) => {
  if (!value) return "-";
  const d = new Date(String(value).replace(" ", "T"));
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
};

// Plain-text reference shown in the "Document" column.
export const documentRef = (tab, doc) => {
  if (!doc) return "-";
  if (tab === "return_to_stock") return `Returned ${fmtDate(doc.date)}`;
  return doc.no || `#${doc.id}`;
};

// Lines shown in the "Details" column (screen renders them, print joins them).
export const documentLines = (tab, doc, quantity) => {
  if (!doc) return [tab === "return_to_stock" ? "Not returned yet" : "No document yet"];

  if (tab === "repair") {
    const lines = [`${humanize(doc.repairType || "internal")} repair`];
    if (doc.repairOutcome && doc.repairOutcome !== "pending") {
      const parts = [];
      if (doc.repairedQty) parts.push(`${fmtNum(doc.repairedQty)} repaired`);
      if (doc.scrapQty) parts.push(`${fmtNum(doc.scrapQty)} to scrap sale`);
      if (doc.wastageQty) parts.push(`${fmtNum(doc.wastageQty)} to wastage`);
      if (doc.returnedToSectorQty)
        parts.push(`${fmtNum(doc.returnedToSectorQty)} back to quarantine`);
      lines.push(
        `${parts.join(" • ") || "Nothing recorded"} of ${fmtNum(doc.quantity || quantity)}`,
      );
    }
    return lines;
  }

  if (tab === "scrap") {
    return [
      `Sale qty ${fmtNum(doc.quantity)} @ ${fmtMoney(doc.unitPrice)}`,
      `Payment: ${humanize(doc.paymentStatus || "pending")} (${fmtMoney(doc.receivedAmount)} / ${fmtMoney(doc.totalAmount)})`,
    ];
  }

  if (tab === "wastage") {
    const lines = [humanize(doc.wastageType || "other")];
    if (doc.status === "approved") lines.push(doc.disposalCreated ? "Disposal created" : "Disposal pending");
    return lines;
  }

  // return_to_stock
  const lines = [`Returned ${fmtNum(doc.returnedQty)} of ${fmtNum(doc.quantity)}`];
  const where = [doc.returnSectorName, doc.returnDestination ? humanize(doc.returnDestination) : ""].filter(Boolean).join(" • ");
  if (where) lines.push(`To: ${where}`);
  if (doc.returnedByName) lines.push(`By: ${doc.returnedByName}`);
  return lines;
};
