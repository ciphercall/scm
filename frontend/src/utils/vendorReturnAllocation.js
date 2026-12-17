// Pure helpers for the Vendor Return "stock check + auto allocation" flow.
// No React / network code here so the rules are easy to test.
//
// `rows` come from POST /api/v2/vendor-returns/stock-availability and look like:
//   { stockId, batchNo, lotNo, expiryDate, availableQty, stockPool, isVendorBatch }
// All quantities are in BASE (stock) units. A line's quantity is in the selected
// UOM, so convert with conversionFactor (base units per 1 selected unit).

export const ALLOCATION_MODE = {
  SELECTED: "selected_batch", // stock found in the batch the user picked
  VENDOR: "vendor_batches", // topped up from the same vendor's other GRN batches
  ANY: "any_vendor", // auto return: any batch, any vendor (needs permission)
};

const round4 = (n) => Math.round((Number(n) + Number.EPSILON) * 10000) / 10000;
const sameBatch = (a, b) => String(a ?? "") === String(b ?? "");

export const lineBaseQty = (item) =>
  round4(Number(item?.quantity || 0) * Number(item?.conversionFactor || 1));

// Stock currently available in the batch picked on the line (base units).
export function batchAvailableBase(rows = [], batchNo) {
  if (!batchNo) return null;
  return round4(
    rows
      .filter((r) => sameBatch(r.batchNo, batchNo))
      .reduce((sum, r) => sum + Number(r.availableQty || 0), 0),
  );
}

const byExpiryThenId = (a, b) => {
  const ea = a.expiryDate ? new Date(a.expiryDate).getTime() : Infinity;
  const eb = b.expiryDate ? new Date(b.expiryDate).getTime() : Infinity;
  return ea - eb || Number(a.stockId) - Number(b.stockId);
};

function take(pool, need, tier, out) {
  let remaining = need;
  for (const row of pool) {
    if (remaining <= 0) break;
    const avail = round4(row.availableQty);
    if (avail <= 0) continue;
    const qty = round4(Math.min(avail, remaining));
    out.push({
      stockId: row.stockId,
      batchNo: row.batchNo || "",
      lotNo: row.lotNo || "",
      baseQty: qty,
      tier,
    });
    remaining = round4(remaining - qty);
  }
  return remaining;
}

/**
 * Decide where `requiredBase` units can come from.
 *   1. the batch the user selected
 *   2. other batches from GRNs of the SAME vendor      -> "vendorPlan"
 *   3. any batch of any vendor (only for "auto return") -> "autoPlan"
 * A plan is `fulfilled` only when it covers the whole quantity.
 */
export function planAllocation({ requiredBase, rows = [], batchNo }) {
  const need = round4(requiredBase);
  const usable = rows.filter((r) => Number(r.availableQty) > 0);

  const selected = usable
    .filter((r) => batchNo && sameBatch(r.batchNo, batchNo))
    .sort(byExpiryThenId);
  const vendorOthers = usable
    .filter((r) => r.isVendorBatch && !(batchNo && sameBatch(r.batchNo, batchNo)))
    .sort(byExpiryThenId);
  const anyOthers = usable
    .filter((r) => !r.isVendorBatch && !(batchNo && sameBatch(r.batchNo, batchNo)))
    .sort(byExpiryThenId);

  const build = (...stages) => {
    const lines = [];
    let remaining = need;
    stages.forEach(([pool, tier]) => {
      remaining = take(pool, remaining, tier, lines);
    });
    return {
      lines,
      shortfallBase: remaining,
      fulfilled: remaining <= 0,
      allocatedBase: round4(need - remaining),
    };
  };

  const selectedOnly = build([selected, ALLOCATION_MODE.SELECTED]);
  const vendorPlan = build(
    [selected, ALLOCATION_MODE.SELECTED],
    [vendorOthers, ALLOCATION_MODE.VENDOR],
  );
  const autoPlan = build(
    [selected, ALLOCATION_MODE.SELECTED],
    [vendorOthers, ALLOCATION_MODE.VENDOR],
    [anyOthers, ALLOCATION_MODE.ANY],
  );

  return {
    requiredBase: need,
    selectedOnly,
    vendorPlan,
    autoPlan,
    // "ok" = the chosen batch alone covers it, nothing to do
    isCovered: selectedOnly.fulfilled,
  };
}

/** Turn a plan into return lines that copy everything but qty/batch from `item`. */
export function expandLine(item, plan, makeItem) {
  const factor = Number(item.conversionFactor || 1) || 1;
  return plan.lines.map((line, i) =>
    makeItem({
      ...item,
      id: i === 0 ? item.id : null,
      clientKey: undefined, // let createDraftItem mint a fresh key per split line
      quantity: round4(line.baseQty / factor),
      batchNo: line.batchNo,
      lotNo: line.lotNo,
      allocationMode: line.tier,
    }),
  );
}
