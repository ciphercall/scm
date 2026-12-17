/**
 * Resolve the total row count for server-paginated SCM grids.
 * Never fall back to items.length when meta indicates multiple pages.
 */
export function resolveServerPaginationTotal({
  meta = {},
  summary = {},
  items = [],
} = {}) {
  const toNumber = (value) => {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const summaryMatching = toNumber(summary.totalMatchingRows);
  if (summaryMatching !== null) {
    return summaryMatching;
  }

  const metaTotal = toNumber(meta.total ?? meta.totalRows);
  if (metaTotal !== null) {
    return metaTotal;
  }

  const summaryTotal = toNumber(
    summary.totalMatchingRows ?? summary.skuCount ?? summary.rowCount,
  );
  if (summaryTotal !== null) {
    return summaryTotal;
  }

  const lastPage = toNumber(meta.last_page ?? meta.lastPage);
  const perPage = toNumber(meta.per_page ?? meta.perPage);
  const currentPage = toNumber(meta.current_page ?? meta.currentPage) ?? 1;
  const itemsOnPage = Array.isArray(items) ? items.length : 0;

  if (lastPage !== null && lastPage > 1 && perPage !== null) {
    if (currentPage === lastPage) {
      return (lastPage - 1) * perPage + itemsOnPage;
    }

    return lastPage * perPage;
  }

  return itemsOnPage;
}

/**
 * Coerce pagination total for react-data-table-component server mode.
 * RDT uses `paginationTotalRows || data.length`, so falsy totals break paging.
 */
export function coerceServerPaginationTotalRows(paginationTotalRows, dataLength = 0) {
  const explicit = Number(paginationTotalRows);
  if (Number.isFinite(explicit) && explicit >= 0) {
    return explicit;
  }

  return Math.max(0, Number(dataLength) || 0);
}
