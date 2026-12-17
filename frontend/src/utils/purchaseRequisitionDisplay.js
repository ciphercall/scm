export function getItemCategoryName(item) {
  return (
    item?.product?.category?.name
    || item?.category?.name
    || item?.categoryName
    || "Uncategorized"
  );
}

export function getItemProductKey(item) {
  return String(
    item?.productId
    ?? item?.product?.id
    ?? item?.product?.productName
    ?? item?.productName
    ?? "unknown",
  );
}

export function groupRequestedItemsByCategory(items = []) {
  const byCategory = new Map();

  for (const item of items) {
    const categoryName = getItemCategoryName(item);
    if (!byCategory.has(categoryName)) {
      byCategory.set(categoryName, new Map());
    }

    const products = byCategory.get(categoryName);
    const key = getItemProductKey(item);
    const qty = Number(item.requestedQty ?? item.quantity ?? 0);
    const unit = item.uomName || (typeof item.unit === "string" ? item.unit : item.unit?.name) || item.uom || "";
    const name = item.product?.productName || item.productName || "Product";

    if (products.has(key)) {
      const existing = products.get(key);
      existing.qty += qty;
    } else {
      products.set(key, { name, qty, unit });
    }
  }

  return Array.from(byCategory.entries()).map(([categoryName, productMap]) => ({
    categoryName,
    products: Array.from(productMap.values()),
  }));
}

export function isExcessToMainInventoryItem(item) {
  return (
    !item?.requestItemId
    && String(item?.remarks || "").includes("Excess stock to main inventory")
  );
}

export function groupExpandedItemsByProduct(items = []) {
  const map = new Map();

  for (const item of items) {
    const productId = item.productId ?? item.product?.id ?? "unknown";
    if (!map.has(productId)) {
      map.set(productId, {
        productId,
        standardItems: [],
        excessItems: [],
      });
    }

    const group = map.get(productId);
    if (isExcessToMainInventoryItem(item)) {
      group.excessItems.push(item);
    } else {
      group.standardItems.push(item);
    }
  }

  return Array.from(map.values());
}

export function aggregateSectorRefsForProduct(refs = [], productId) {
  const pid = productId != null ? Number(productId) : null;
  if (pid == null || Number.isNaN(pid)) {
    return [];
  }

  const sectorMap = new Map();

  for (const ref of refs) {
    const refPid = ref?.productId != null ? Number(ref.productId) : null;
    if (refPid == null || refPid !== pid) {
      continue;
    }

    const sectorId = ref?.sectorId ?? ref?.sector_id ?? "unknown";
    const sectorName =
      ref?.sectorName
      || (ref?.sectorId != null ? `Sector #${ref.sectorId}` : "Unknown sector");
    const qty = Number(ref?.qty ?? 0);
    const requestNo = ref?.requestNo || (ref?.requestId != null ? `Request #${ref.requestId}` : "");

    if (!sectorMap.has(sectorId)) {
      sectorMap.set(sectorId, {
        sectorId,
        sectorName,
        qty: 0,
        requestNos: new Set(),
      });
    }

    const entry = sectorMap.get(sectorId);
    entry.qty += qty;
    if (requestNo) {
      entry.requestNos.add(requestNo);
    }
  }

  return Array.from(sectorMap.values()).map((entry) => ({
    ...entry,
    requestNos: Array.from(entry.requestNos),
  }));
}

export function renderSourceRequestLine(ref) {
  const requestId = ref?.requestId ?? ref?.request_id;
  const isPlanner = requestId != null && requestId !== "";

  const title = isPlanner
    ? [
        ref?.requestNo || (requestId != null ? `Request #${requestId}` : "—"),
        ref?.sectorName || (ref?.sectorId != null ? `Sector #${ref.sectorId}` : "—"),
      ].join(" · ")
    : [
        "Legacy",
        ref?.sectorName || (ref?.sectorId != null ? `Sector #${ref.sectorId}` : "—"),
        ref?.productName || (ref?.productId != null ? `Product #${ref.productId}` : "—"),
        ref?.qty != null && ref?.qty !== ""
          ? `qty ${Number(ref.qty).toLocaleString()}`
          : "",
      ].filter(Boolean).join(" · ");

  const line = isPlanner
    ? `${ref?.requestNo || `Request #${requestId}`} · ${ref?.sectorName || (ref?.sectorId != null ? `Sector #${ref.sectorId}` : "—")}`
    : `${ref?.sectorName || (ref?.sectorId != null ? `Sector #${ref.sectorId}` : "—")} · ${ref?.productName || (ref?.productId != null ? `Product #${ref.productId}` : "—")}${ref?.qty != null && ref?.qty !== "" ? ` · qty ${Number(ref.qty).toLocaleString()}` : ""}`;

  return { title, line, requestId, isPlanner };
}
