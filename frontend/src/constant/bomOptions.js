export const BOM_CATEGORY_OPTIONS = [
  "Finished Feed",
  "Engineering",
  "General",
  "Wood Works",
  "Interior",
];

/** Same static list as BOM category — used for work-order Production type. */
export const PRODUCTION_TYPE_OPTIONS = BOM_CATEGORY_OPTIONS;

export const UOM_TOTAL_ACCENTS = [
  "text-emerald-600 dark:text-emerald-300",
  "text-sky-600 dark:text-sky-300",
  "text-amber-600 dark:text-amber-300",
  "text-violet-600 dark:text-violet-300",
  "text-rose-600 dark:text-rose-300",
];

export function buildUomTotals(lines = [], { qtyKey = "quantity", uomKey = "uom" } = {}) {
  const totals = new Map();
  lines.forEach((line) => {
    const uom = String(line?.[uomKey] || line?.uomName || "").trim();
    if (!uom) {
      return;
    }
    const qty = Number(line?.[qtyKey]) || 0;
    totals.set(uom, (totals.get(uom) || 0) + qty);
  });

  return [...totals.entries()]
    .filter(([, qty]) => qty > 0)
    .map(([uom, qty]) => ({ uom, qty }))
    .sort((a, b) => a.uom.localeCompare(b.uom));
}

export function formatBomSelectorLabel(bom = {}) {
  const bomNo = String(bom.bomNo || bom.code || "").trim();
  const productCode = String(bom.productCode || bom.sku || "").trim();
  const productName = String(bom.productName || "").trim();
  const bomName = String(bom.name || "").trim();
  const middle = productCode || bomName;

  const parts = [];
  if (bomNo) parts.push(bomNo);
  if (middle && middle !== bomNo) parts.push(middle);
  if (productName && productName !== middle && productName !== bomNo) parts.push(productName);
  else if (productName && parts.length < 2) parts.push(productName);

  return parts.join(" - ") || bomNo || "BOM";
}
