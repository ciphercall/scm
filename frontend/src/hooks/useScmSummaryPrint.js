import { useCallback } from "react";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import { SCM_PRINT_MAX_ROWS } from "@/components/printing/printLimits";
import { fetchAllPaginatedRows } from "@/utils/fetchAllPaginatedRows";

/**
 * Standard SCM index summary print hook.
 * Fetches all filtered pages for print while the grid stays paginated.
 */
export default function useScmSummaryPrint(
  documentType,
  {
    canPrint = false,
    buildListParams = () => ({}),
    fetchListPage,
    transformRows,
    applyClientFilter,
    pageSize = 500,
    maxRows = SCM_PRINT_MAX_ROWS,
    tableKey = null,
    onFetchProgress,
  } = {},
) {
  const fetchAllRowsForPrint = useCallback(async (progressCb) => {
    if (typeof fetchListPage !== "function") {
      return { rows: [], truncated: false };
    }

    const cb = typeof progressCb === "function" ? progressCb : onFetchProgress;
    const result = await fetchAllPaginatedRows({
      pageSize,
      maxRows,
      onProgress: (info) => {
        if (typeof cb === "function") cb(info);
      },
      fetchPage: (pagination) =>
        fetchListPage({
          ...buildListParams(),
          ...pagination,
        }),
    });

    let rows = result.rows;
    if (typeof applyClientFilter === "function") {
      rows = applyClientFilter(rows);
    }
    if (typeof transformRows === "function") {
      rows = transformRows(rows);
    }

    return {
      ...result,
      rows,
    };
  }, [applyClientFilter, buildListParams, fetchListPage, maxRows, onFetchProgress, pageSize, transformRows]);

  return useDocumentPrintView(documentType, {
    canPrint,
    fetchAllRowsForPrint: fetchListPage ? fetchAllRowsForPrint : null,
    tableKey,
  });
}

export function resolvePrintRows(printView, fallbackRows = []) {
  if (printView?.printRows?.length) {
    return printView.printRows;
  }

  return fallbackRows;
}

export function resolvePrintLoading(printView) {
  return Boolean(printView?.printLoading || printView?.printRowsLoading);
}
