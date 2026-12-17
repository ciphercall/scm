import React, { useMemo } from "react";
import { ScmDataTable, ScmEmptyState, SCM_PAGE_SIZE_OPTIONS } from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import Icon from "@/components/ui/Icon";
import { ALL_STOCK_COLUMNS, fmtNumber } from "./stockInsightsUtils";

export const PRINT_DOCUMENT_TYPE = "stock_insights_all_stock_report";

function StateValue({ value }) {
  const numeric = Number(value) || 0;

  if (!numeric) {
    return <span className="text-slate-300 dark:text-slate-600">—</span>;
  }

  return <span className="tabular-nums">{fmtNumber(numeric)}</span>;
}

export default function StockInsightsAllStock({
  data,
  loading,
  page,
  perPage,
  onPageChange,
  onRowsPerPageChange,
  onSync,
  canPrint,
  buildListParams,
  fetchListPage,
}) {
  const printView = useScmSummaryPrint(PRINT_DOCUMENT_TYPE, {
    canPrint,
    buildListParams: () => buildListParams(),
    fetchListPage,
  });

  const rows = Array.isArray(data?.rows) ? data.rows : [];
  const totals = data?.totals || null;
  const window = data?.window || null;
  const meta = data?.meta || null;

  const columns = useMemo(() => {
    const stateColumns = ALL_STOCK_COLUMNS.filter((column) => column.key !== "total").map((column) => ({
      name: column.label,
      width: "112px",
      right: true,
      cell: (row) => <StateValue value={row?.[column.key]} />,
      style: { whiteSpace: "nowrap" },
    }));

    return [
      {
        name: "Sl. No.",
        width: "76px",
        cell: (_row, index) => (
          <span className="text-xs tabular-nums text-slate-400">
            {(page - 1) * perPage + index + 1}
          </span>
        ),
      },
      {
        name: "Products",
        grow: 2.2,
        minWidth: "220px",
        cell: (row) => (
          <div className="py-1">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{row?.name || "—"}</p>
            {row?.sku ? (
              <p className="text-[11px] uppercase tracking-wide text-slate-400">{row.sku}</p>
            ) : null}
          </div>
        ),
      },
      ...stateColumns,
      {
        name: "Total",
        width: "120px",
        right: true,
        cell: (row) => (
          <span className="font-semibold tabular-nums">{fmtNumber(Number(row?.total) || 0)}</span>
        ),
      },
    ];
  }, [page, perPage]);

  const totalsTiles = useMemo(
    () =>
      ALL_STOCK_COLUMNS.map((column) => ({
        ...column,
        value: Number(totals?.[column.key]) || 0,
      })),
    [totals],
  );

  const pageSizeOptions = useMemo(
    () => (Array.isArray(SCM_PAGE_SIZE_OPTIONS) ? SCM_PAGE_SIZE_OPTIONS : []).filter((option) => Number(option) <= 100),
    [],
  );

  // The print header cards mirror the board's totals tiles.
  const summaryCards = useMemo(
    () =>
      totals
        ? ALL_STOCK_COLUMNS.map((column) => ({
            label: column.label,
            value: Number(totals[column.key]) || 0,
          }))
        : [],
    [totals],
  );

  if (!data && !loading) {
    return (
      <ScmEmptyState
        icon="heroicons:table-cells"
        title="No stock board yet"
        description="Pick sectors, a product hierarchy or a date window and sync to load the state board."
      />
    );
  }

  if (printView.showPrintView) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            All stock print view
          </h3>
          <div className="flex items-center gap-2">
            <PrintOrientationToggle
              value={printView.printOrientation}
              onChange={printView.setPrintOrientation}
            />
            <ScmActionButton
              icon="heroicons:table-cells"
              label="Back to Table"
              variant="secondary"
              onClick={printView.toggleSummaryView}
            />
          </div>
        </div>
        <DocumentPdfViewerPanel
          documentType={PRINT_DOCUMENT_TYPE}
          rows={resolvePrintRows(printView, rows)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          visibleColumnLabels={printView.visibleColumnLabels}
          summaryCards={summaryCards}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(printView.printRows.length ? printView.printRows : rows, {
              orientation: printView.printOrientation,
              summaryCards,
            })
          }
        />
      </div>
    );
  }

  return (
    <section className="space-y-3">
      <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">All stock board</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              One row per product: holding columns are live, in transit and return reflect open
              documents, wastage / disposed / scrap sold cover {window?.startDate || "…"} →{" "}
              {window?.endDate || "…"}.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
              <Icon icon="heroicons:table-cells" className="text-xs" />
              {fmtNumber(meta?.total ?? rows.length)} products
            </span>
            {canPrint ? (
              <ScmActionButton
                icon="heroicons:printer"
                label="Print board"
                variant="secondary"
                onClick={printView.toggleSummaryView}
              />
            ) : null}
          </div>
        </div>

        {totals ? (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7">
            {totalsTiles.map((tile) => (
              <div
                key={tile.key}
                className="rounded-md border border-slate-200 px-3 py-2 dark:border-slate-700"
              >
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  {tile.label}
                </p>
                <p
                  className={`mt-0.5 text-sm font-bold tabular-nums ${
                    tile.key === "total"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {fmtNumber(tile.value)}
                </p>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <ScmDataTable
        title="All stock"
        description="Server-paged state board for the active filters."
        columns={columns}
        data={rows}
        loading={loading}
        onSync={onSync}
        paginationServer
        paginationDefaultPage={page}
        paginationTotalRows={meta?.total ?? rows.length}
        paginationPerPage={perPage}
        paginationRowsPerPageOptions={pageSizeOptions}
        fixedHeaderScrollHeight="max(300px, calc(100vh - 330px))"
        onChangePage={onPageChange}
        onChangeRowsPerPage={onRowsPerPageChange}
      />
    </section>
  );
}
