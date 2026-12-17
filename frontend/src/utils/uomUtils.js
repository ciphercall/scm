function readFirst(...values) {
  for (const value of values) {
    if (value !== null && value !== undefined && value !== "") {
      return value;
    }
  }
  return null;
}

/**
 * Normalize UOM fields from an API line item or product record.
 */
export function normalizeUomFromApi(item = {}) {
  const source = item ?? {};
  const uomId = readFirst(
    source.uomId,
    source.unitId,
    source.unit?.id,
    source.uom?.id,
    typeof source.unit === "number" ? source.unit : null,
    source.product?.unitId,
    source.product?.unit?.id,
  );

  const uomName =
    readFirst(
      source.uomName,
      source.unitName,
      source.unit?.name,
      source.uom?.name,
      typeof source.unit === "string" ? source.unit : null,
      typeof source.uom === "string" ? source.uom : null,
      source.product?.unit?.name,
      source.product?.unitName,
    ) || "";

  const conversionFactor = Number(source.conversionFactor ?? 1);
  const baseQuantity =
    source.baseQuantity !== null && source.baseQuantity !== undefined
      ? Number(source.baseQuantity)
      : null;

  return {
    uomId: uomId ? String(uomId) : "",
    uomName,
    conversionFactor: Number.isFinite(conversionFactor) ? conversionFactor : 1,
    baseQuantity: Number.isFinite(baseQuantity) ? baseQuantity : null,
  };
}

/**
 * Build API payload fragment for a line item UOM.
 */
export function buildUomPayload(item = {}) {
  const normalized = normalizeUomFromApi(item);
  const uomId = normalized.uomId ? Number(normalized.uomId) : null;

  const payload = { uomId };

  if (item.conversionFactor !== null && item.conversionFactor !== undefined) {
    payload.conversionFactor = Number(item.conversionFactor);
  } else if (normalized.conversionFactor && normalized.conversionFactor !== 1) {
    payload.conversionFactor = normalized.conversionFactor;
  }

  if (item.baseQuantity !== null && item.baseQuantity !== undefined) {
    payload.baseQuantity = Number(item.baseQuantity);
  } else if (normalized.baseQuantity !== null) {
    payload.baseQuantity = normalized.baseQuantity;
  }

  return payload;
}

/**
 * Convert base (stock) quantity to operational UOM using line → base factor.
 */
export function convertBaseToOperationalQty(baseQty, factor) {
  const base = Number(baseQty);
  const conversionFactor = Number(factor);

  if (!Number.isFinite(base) || base <= 0) {
    return 0;
  }

  if (!Number.isFinite(conversionFactor) || conversionFactor <= 0 || conversionFactor === 1) {
    return base;
  }

  return base / conversionFactor;
}

/**
 * Resolve conversion factor to base from unit-options list or line metadata.
 */
export function resolveUomConversionFactor(uomId, options = [], lineItem = {}) {
  if (lineItem?.conversionFactor && Number(lineItem.conversionFactor) !== 1) {
    return Number(lineItem.conversionFactor);
  }

  const match = (options || []).find(
    (row) => String(row?.id ?? row?.value ?? row?.unitId) === String(uomId),
  );

  const factor = Number(match?.conversionFactor ?? lineItem?.conversionFactor ?? 1);

  return Number.isFinite(factor) && factor > 0 ? factor : 1;
}

/**
 * Max quantity enterable in selected UOM given stock stored in base units.
 */
export function maxOperationalQtyFromBaseStock(baseAvailableQty, factor) {
  return convertBaseToOperationalQty(baseAvailableQty, factor);
}

/**
 * Human-readable hint for converted base quantity.
 */
export function formatBaseQuantityHint(qty, factor, baseUomName) {
  const quantity = Number(qty);
  const conversionFactor = Number(factor);

  if (!quantity || !conversionFactor || conversionFactor === 1) {
    return "";
  }

  const baseQty = (quantity * conversionFactor)
    .toFixed(4)
    .replace(/\.?0+$/, "");

  return `≈ ${baseQty} ${baseUomName || "base"}`;
}

/**
 * Merge normalized UOM fields onto a line item object.
 */
export function withNormalizedUom(item = {}) {
  const normalized = normalizeUomFromApi(item);

  return {
    ...item,
    ...normalized,
    unit: normalized.uomName,
    uom: normalized.uomName,
  };
}

/**
 * Display label for UOM on index/detail cells.
 */
export function formatUomLabel(item = {}, fallback = "-") {
  const normalized = normalizeUomFromApi(item);
  return normalized.uomName || fallback;
}

export function resolveDefaultUomId(product = {}) {
  const normalized = normalizeUomFromApi(product);
  const baseUnitId =
    normalized.uomId || product?.unitId || product?.unit?.id || "";

  return baseUnitId ? String(baseUnitId) : "";
}
