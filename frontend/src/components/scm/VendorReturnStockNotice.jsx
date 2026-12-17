import React from "react";

const fmt = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 4 });

/**
 * Shown under a return line when its quantity is more than the picked batch holds.
 * Props come from planAllocation() in vendorReturnAllocation.js; quantities are in
 * the line's UOM (divide base qty by conversionFactor before passing them in).
 */
export default function VendorReturnStockNotice({
  uomName = "",
  factor = 1, // base units per 1 line UOM unit
  availableInBatch,
  plan, // result of planAllocation, already converted to line UOM by the caller
  canAutoReturn,
  autoReturnApplied,
  onApplyVendor,
  onApplyAuto,
}) {
  if (!plan || plan.isCovered) return null;

  const { vendorPlan, autoPlan } = plan;
  const shortInUom = vendorPlan.shortfallBase / (Number(factor) || 1);
  const box = "mt-2 rounded-lg border px-3 py-2 text-left text-xs";

  if (vendorPlan.fulfilled) {
    return (
      <div className={`${box} border-amber-300 bg-amber-50 text-amber-800`}>
        Only {fmt(availableInBatch)} {uomName} in this batch. The same vendor's other
        batches cover the rest ({vendorPlan.lines.length} batches).
        <button type="button" onClick={onApplyVendor} className="ml-2 font-semibold underline">
          Split now
        </button>
        <span className="ml-1 text-amber-700">(also done automatically on save)</span>
      </div>
    );
  }

  return (
    <div className={`${box} border-rose-300 bg-rose-50 text-rose-800`}>
      Short by {fmt(shortInUom)} {uomName}, even using this vendor's other batches.
      {canAutoReturn && autoPlan.fulfilled && !autoReturnApplied && (
        <button type="button" onClick={onApplyAuto} className="ml-2 rounded bg-rose-600 px-2 py-0.5 font-semibold text-white">
          Auto return (any batch, any vendor)
        </button>
      )}
      {canAutoReturn && !autoPlan.fulfilled && (
        <span className="ml-1">Sector stock for this product is not enough either.</span>
      )}
      {!canAutoReturn && <span className="ml-1">Ask someone with Auto Return permission.</span>}
    </div>
  );
}
