export function buildGrnLineFilter({ searchCriteria = "", criteriaValue = "" } = {}) {
  if (!criteriaValue) {
    return null;
  }

  if (searchCriteria === "product") {
    return { productId: String(criteriaValue) };
  }

  if (searchCriteria === "lot") {
    return { lotNo: String(criteriaValue) };
  }

  if (searchCriteria === "batch") {
    return { batchNo: String(criteriaValue) };
  }

  return null;
}

export function filterGrnRawItems(rawItems = [], filterContext = null) {
  if (!filterContext || !Array.isArray(rawItems)) {
    return rawItems;
  }

  return rawItems.filter((item) => {
    const productId = String(item.productId || item.product?.id || "");

    if (filterContext.productId && productId !== String(filterContext.productId)) {
      return false;
    }

    if (filterContext.lotNo && String(item.lotNo || "") !== String(filterContext.lotNo)) {
      return false;
    }

    if (filterContext.batchNo && String(item.batchNo || "") !== String(filterContext.batchNo)) {
      return false;
    }

    return true;
  });
}

export function resolveGrnVendorId(grn = {}) {
  return (
    grn.vendorId ||
    grn.vendor?.id ||
    grn.chunks?.find((chunk) => chunk.vendorId || chunk.vendor?.id)?.vendorId ||
    grn.chunks?.find((chunk) => chunk.vendor?.id)?.vendor?.id ||
    null
  );
}

export function dedupeSectorProducts(records = []) {
  const seen = new Set();

  return records.reduce((acc, record) => {
    const id = String(record.productId || record.id || "");
    if (!id || seen.has(id)) {
      return acc;
    }

    seen.add(id);
    acc.push({
      id,
      productName: record.productName || record.name || record.product?.productName || "-",
    });
    return acc;
  }, []);
}
