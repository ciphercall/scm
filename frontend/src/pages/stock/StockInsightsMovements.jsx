import React, { useMemo } from "react";
import {
  SCM_PAGE_SIZE_OPTIONS,
  ScmDataTable,
  ScmEmptyState,
  ScmSectionSyncButton,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import Icon from "@/components/ui/Icon";
import {
  CONDITION_META,
  buildCategorySummaryCards,
  fmtCurrency,
  fmtNumber,
  nodeTypeMeta,
  transactionTone,
} from "./stockInsightsUtils";

export const PRINT_DOCUMENT_TYPE = "stock_insights_summary_report";

function NodeCell({ node }) {
  if (!node) {
    return <span className="text-slate-400">—</span>;
  }

  const meta = nodeTypeMeta(node.type);

  return (
    <span className="inline-flex max-w-[220px] items-center gap-1.5">
      <span style={{ color: meta.color }}>
        <Icon icon={meta.icon} className="text-sm" />
      </span>
      <span className="truncate text-slate-700 dark:text-slate-200">{node.label}</span>
    </span>
  );
}

function ConditionBadge({ condition }) {
  if (!condition) {
    return <span className="text-slate-400">—</span>;
  }

  const meta = CONDITION_META[condition];

  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
        meta?.className || "bg-slate-100 text-slate-600 dark:bg-slate-700/60 dark:text-slate-200"
      }`}
    >
      {meta?.label || condition}
    </span>
  );
}

export default function StockInsightsMovements({
  items,
  meta,
  loading,
  page,
  perPage,
  canPrint,
  categorySummary = [],
  onPageChange,
  onRowsPerPageChange,
  onSync,
  buildListParams,
  fetchListPage,
}) {
  const printView = useScmSummaryPrint(PRINT_DOCUMENT_TYPE, {
    canPrint,
    buildListParams: () => buildListParams(),
    fetchListPage,
  });

  // When movement categories are selected, the print header cards mirror the
  // dynamic tab cards instead of the generic row stats.
  const summaryCards = useMemo(
    () => buildCategorySummaryCards(categorySummary),
    [categorySummary],
  );

  const columns = useMemo(
    () => [
      {
        name: "Date",
        selector: (row) => row.date,
        sortable: false,
        width: "110px",
      },
      {
        name: "Movement",
        width: "150px",
        cell: (row) => (
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${transactionTone(
              row.type,
            )}`}
          >
            {row.typeLabel}
          </span>
        ),
      },
      {
        name: "Reference",
        grow: 1.1,
        cell: (row) => (
          <div className="min-w-0">
            <p className="truncate text-slate-800 dark:text-slate-100">{row.referenceNo || "—"}</p>
            {row.document?.label && row.document.label !== row.referenceNo ? (
              <p className="truncate text-[11px] text-slate-400">{row.document.label}</p>
            ) : null}
          </div>
        ),
      },
      {
        name: "Product",
        grow: 1.8,
        cell: (row) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-800 dark:text-slate-100">{row.product?.name || "—"}</p>
            {row.product?.sku ? (
              <p className="truncate text-[11px] uppercase tracking-wide text-slate-400">{row.product.sku}</p>
            ) : null}
          </div>
        ),
      },
      {
        name: "Batch",
        width: "110px",
        cell: (row) => <span className="text-slate-600 dark:text-slate-300">{row.batchNo || "—"}</span>,
      },
      {
        name: "Condition",
        width: "110px",
        cell: (row) => <ConditionBadge condition={row.condition} />,
      },
      {
        name: "From",
        grow: 1.4,
        cell: (row) => <NodeCell node={row.from} />,
      },
      {
        name: "To",
        grow: 1.4,
        cell: (row) => <NodeCell node={row.to} />,
      },
      {
        name: "In",
        width: "90px",
        right: true,
        cell: (row) => (
          <span className={row.inQty ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"}>
            {row.inQty ? fmtNumber(row.inQty) : "—"}
          </span>
        ),
      },
      {
        name: "Out",
        width: "90px",
        right: true,
        cell: (row) => (
          <span className={row.outQty ? "text-rose-600 dark:text-rose-400" : "text-slate-400"}>
            {row.outQty ? fmtNumber(row.outQty) : "—"}
          </span>
        ),
      },
      {
        name: "Balance",
        width: "105px",
        right: true,
        cell: (row) => <span className="text-slate-700 dark:text-slate-200">{fmtNumber(row.balanceQty)}</span>,
      },
      {
        name: "Value",
        width: "110px",
        right: true,
        cell: (row) => <span className="text-slate-700 dark:text-slate-200">{fmtCurrency(row.totalCost)}</span>,
      },
    ],
    [],
  );

  if (printView.showPrintView) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Movement trace print view</h3>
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
          rows={resolvePrintRows(printView, items)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          visibleColumnLabels={printView.visibleColumnLabels}
          summaryCards={summaryCards}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(printView.printRows.length ? printView.printRows : items, {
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Movement trace</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Every stock ledger row in the window with its resolved counterparty, batch and condition.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onSync ? (
            <ScmSectionSyncButton
              onClick={onSync}
              syncing={loading}
              disabled={loading}
              label="Sync movement trace"
            />
          ) : null}
          {canPrint ? (
            <ScmActionButton
              icon="heroicons:printer"
              label="Print trace"
              variant="secondary"
              onClick={printView.toggleSummaryView}
            />
          ) : null}
        </div>
      </div>

      {!loading && !items.length ? (
        <ScmEmptyState
          icon="heroicons:list-bullet"
          title="No movement rows"
          description="No ledger rows match the current filters. Widen the date window or clear a filter."
        />
      ) : (
        <ScmDataTable
          title="Trace table"
          description="Server-paged movement rows enriched with from/to locations."
          columns={columns}
          data={items}
          loading={loading}
          paginationServer
          paginationDefaultPage={page}
          paginationTotalRows={meta?.total || 0}
          paginationPerPage={perPage}
          paginationRowsPerPageOptions={SCM_PAGE_SIZE_OPTIONS}
          onChangePage={onPageChange}
          onChangeRowsPerPage={(nextPerPage, nextPage) => {
            onRowsPerPageChange(nextPerPage);
            onPageChange(nextPage || 1);
          }}
        />
      )}
    </section>
  );
}
