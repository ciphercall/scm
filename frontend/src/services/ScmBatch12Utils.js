export function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function normalizeDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

export function normalizeDateTime(value) {
  if (!value) {
    return "";
  }

  return String(value).replace("T", " ").slice(0, 19);
}

export function normalizeName(value, fallback = "-") {
  if (!value) {
    return fallback;
  }

  if (typeof value === "string") {
    return value;
  }

  const firstName = value?.first_name || value?.firstName || "";
  const lastName = value?.last_name || value?.lastName || "";
  const fullName = `${firstName} ${lastName}`.trim();

  return value?.display_name || value?.displayName || value?.legal_name || value?.name || value?.full_name || fullName || value?.email || value?.tradeName || fallback;
}

export function normalizeSector(value) {
  if (!value) {
    return { id: null, name: "-", code: "" };
  }

  if (typeof value === "string" || typeof value === "number") {
    return { id: null, name: String(value), code: "" };
  }

  return {
    id: value?.id || value?.sectorId || null,
    name: value?.name || value?.salesPointName || value?.sectorName || "-",
    // Read-only cross-project sector code (assigned by HRM/sync). Kept on the
    // normalized shape so Sector Stock, Work Orders, etc. can show `Name (code)`.
    code: value?.code ?? value?.sectorCode ?? value?.sector_code ?? "",
  };
}

export function normalizeProduct(value) {
  const product = value?.product || value || {};

  return {
    id: value?.productId || product?.id || null,
    name: product?.productName || product?.name || value?.productName || "-",
    sku: product?.productId || product?.sku || value?.sku || "-",
  };
}

export function normalizeVendor(value) {
  if (!value) {
    return { id: null, name: "-" };
  }

  return {
    id: value?.id || null,
    name: normalizeName(value),
  };
}

export function unwrapPaginatedItems(payload, normalizeList) {
  const items = normalizeList(payload?.data || payload);

  return {
    items,
    meta: payload?.meta || {
      total: payload?.total || items.length,
      currentPage: payload?.current_page || 1,
      lastPage: payload?.last_page || 1,
    },
  };
}