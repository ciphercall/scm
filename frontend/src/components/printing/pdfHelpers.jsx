export const toNum = (v) => {
  const n = parseFloat(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};

export const fmtDec = (n) => {
  if (n == null || isNaN(n)) return "0";
  return Number.isInteger(n)
    ? String(n)
    : Number(n).toFixed(2).replace(/\.00$/, "");
};

export const safe = (v, fb = "—") =>
  v == null || String(v).trim() === "" ? fb : v;

export const qtyWithBoxes = (qtyRaw, sizeOrWeight) => {
  const q = toNum(qtyRaw) ?? 0;
  const w = toNum(sizeOrWeight);
  if (w && w > 0) {
    const boxes = q / w;
    return `${fmtDec(q)} Pcs / ${fmtDec(boxes)} Box`;
  }
  return `${fmtDec(q)} Pcs`;
};

export const joinDealerLine = (dealer) =>
  [dealer?.tradeName, dealer?.dealerCode, dealer?.contactPerson, dealer?.phone]
    .filter((v) => v != null && String(v).trim() !== "")
    .join(" - ") || "—";
