const DEFAULT_PAGE_SIZE = 500;
const DEFAULT_MAX_ROWS = 10000;

function unwrapRows(result) {
  if (Array.isArray(result?.items)) {
    return result.items;
  }

  if (Array.isArray(result?.data)) {
    return result.data;
  }

  if (Array.isArray(result?.records)) {
    return result.records;
  }

  if (Array.isArray(result)) {
    return result;
  }

  return [];
}

function unwrapMeta(result = {}) {
  return result.meta || {};
}

/**
 * Fetch every page for a server-paginated SCM list using the same filters as the grid.
 */
export async function fetchAllPaginatedRows({
  fetchPage,
  pageSize = DEFAULT_PAGE_SIZE,
  maxRows = DEFAULT_MAX_ROWS,
  onProgress,
  signal,
} = {}) {
  if (typeof fetchPage !== "function") {
    throw new Error("fetchAllPaginatedRows requires a fetchPage callback.");
  }

  const allRows = [];
  let page = 1;
  let lastPage = 1;

  do {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const result = await fetchPage({ page, limit: pageSize });
    const rows = unwrapRows(result);
    allRows.push(...rows);

    const meta = unwrapMeta(result);
    lastPage = Math.max(
      1,
      Number(meta.last_page ?? meta.lastPage ?? page) || 1,
    );

    if (typeof onProgress === "function") {
      try {
        onProgress({
          loaded: Math.min(allRows.length, maxRows),
          total: null,
          page,
          lastPage,
          truncated: allRows.length >= maxRows,
          chunkRows: rows,
        });
      } catch {
        // Progress reporting must never break fetching.
      }
    }

    // Yield to the browser so progress updates paint and the UI stays responsive.
    await new Promise((resolve) => {
      if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, 0);
      }
    });

    page += 1;
  } while (page <= lastPage && allRows.length < maxRows);

  return {
    rows: allRows.slice(0, maxRows),
    truncated: allRows.length >= maxRows,
    loadedCount: Math.min(allRows.length, maxRows),
  };
}

export function createScmListPrintFetcher({
  buildParams = () => ({}),
  fetchPage,
  transformRows,
  pageSize = DEFAULT_PAGE_SIZE,
  maxRows = DEFAULT_MAX_ROWS,
} = {}) {
  return async () => {
    const result = await fetchAllPaginatedRows({
      pageSize,
      maxRows,
      fetchPage: (pagination) =>
        fetchPage({
          ...buildParams(),
          ...pagination,
        }),
    });

    return {
      ...result,
      rows: transformRows ? transformRows(result.rows) : result.rows,
    };
  };
}
