import React, { useEffect, useState, useRef, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { getDocumentPrintConfig } from "@/components/printing/documentPrintPayloads";
import { getScmDefaultTableKey, loadVisibleColumnLabels } from "@/components/scm/scmColumnVisibility";
import usePdfWorker from "@/hooks/usePdfWorker";
import PdfPreviewErrorBoundary from "@/components/printing/PdfPreviewErrorBoundary";
import PrintProgressOverlay from "@/components/printing/PrintProgressOverlay";

const INLINE_PREVIEW_ROW_LIMIT = 2000;

function isMobileDevice() {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export default function DocumentPdfViewerPanel({
  documentType,
  rows = [],
  printRecord = null,
  loading = false,
  onGenerateBarcode,
  visibleColumnLabels = null,
  expandedRowIds = [],
  orientation = null,
  filters = {},
  summaryCards = [],
  fetchProgress = null,
}) {
  const location = useLocation();
  const config = getDocumentPrintConfig(documentType);
  const hasBarcode = Boolean(printRecord?.verificationCode);
  const tableKey = getScmDefaultTableKey(location.pathname);
  const resolvedVisibleColumnLabels = useMemo(
    () =>
      Array.isArray(visibleColumnLabels) && visibleColumnLabels.length
        ? visibleColumnLabels
        : loadVisibleColumnLabels(tableKey),
    [visibleColumnLabels, tableKey],
  );
  const isMobile = useMemo(() => isMobileDevice(), []);
  const [directState, setDirectState] = useState({
    loading: false,
    url: "",
    error: "",
  });

  const {
    loading: pdfLoading,
    progress,
    stage,
    blobUrl,
    error: workerError,
    rowCount,
    generate,
    reset,
    pagesLoaded,
    totalPages,
  } = usePdfWorker();

  const [canceled, setCanceled] = useState(false);
  const [regenTick, setRegenTick] = useState(0);

  const fileName = `${printRecord?.documentNumber || printRecord?.verificationCode || config?.documentLabel || "document"}.pdf`;

  const summaryCardsKey = useMemo(
    () =>
      (Array.isArray(summaryCards) ? summaryCards : [])
        .map((card) => `${card?.label || ""}:${card?.value || ""}`)
        .join("|"),
    [summaryCards],
  );

  const structureKey = useMemo(
    () =>
      [
        printRecord?.verificationCode ||
        printRecord?.documentNumber ||
        printRecord?.id ||
        "preview",
        printRecord?.snapshot?.orientation || orientation || "orientation",
        printRecord?.snapshot?.generatedDate || "current-stock-pdf",
        Array.isArray(rows) ? rows.length : 0,
        (Array.isArray(resolvedVisibleColumnLabels) ? resolvedVisibleColumnLabels : []).join(","),
        (Array.isArray(expandedRowIds) ? expandedRowIds : []).join(","),
        summaryCardsKey,
        JSON.stringify(filters || {}),
      ].join("|"),
    [
      printRecord?.verificationCode,
      printRecord?.documentNumber,
      printRecord?.id,
      printRecord?.snapshot?.orientation,
      printRecord?.snapshot?.generatedDate,
      orientation,
      rows.length,
      resolvedVisibleColumnLabels,
      expandedRowIds,
      summaryCardsKey,
      filters,
    ],
  );

  const [renderStructureKey, setRenderStructureKey] = useState(structureKey);

  useEffect(() => {
    const delay = (Array.isArray(rows) ? rows.length : 0) > 200 ? 250 : 0;
    const timer = window.setTimeout(() => {
      setRenderStructureKey(structureKey);
    }, delay);

    return () => window.clearTimeout(timer);
  }, [structureKey, rows.length]);

  useEffect(() => {
    if (!config?.printComponentKey && !config?.singlePrintComponentKey) {
      return;
    }

    if (canceled) {
      setCanceled(false);
    }

    generate({
      documentType,
      rows,
      printRecord,
      visibleColumnLabels: resolvedVisibleColumnLabels,
      expandedRowIds,
      orientation,
      filters,
      summaryCards,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderStructureKey, loading, regenTick]);

  useEffect(() => {
    return () => {
      reset();
    };
  }, []);

  const cancelHandler = () => {
    setCanceled(true);
    if (!pdfLoading) reset();
  };

  const regenerateHandler = () => {
    setCanceled(false);
    setRegenTick((tick) => tick + 1);
  };

  const activeUrl = pdfLoading ? directState.url || blobUrl : blobUrl;
  const activeError = pdfLoading ? directState.error : workerError;
  const activeLoading = pdfLoading ? directState.loading : pdfLoading;
  const activeRowCount = pdfLoading ? rows.length : rowCount;
  const isBusy = loading || activeLoading;
  const isFetching = Boolean(loading && fetchProgress);
  const showFullOverlay = !isFetching && (loading || canceled || activeLoading || Boolean(activeError) || !activeUrl);
  const overlayStage = loading && !activeLoading && !canceled
    ? (fetchProgress
        ? `Fetching records (page ${fetchProgress.page || 1}/${fetchProgress.lastPage || 1}) — ${fetchProgress.loaded || 0} rows`
        : (rows.length > 0
            ? `All ${rows.length.toLocaleString()} records fetched — generating PDF…`
            : "Loading records"))
    : pdfLoading ? "Preparing PDF" : stage;

  if (!config?.printComponentKey && !config?.singlePrintComponentKey) {
    return (
      <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
        No PDF viewer is registered for this document type.
      </div>
    );
  }

  return (
    <PdfPreviewErrorBoundary>
      <div className="mt-4 space-y-3">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">PDF Viewer</p>
            <p className="mt-1 text-sm text-slate-700">
              {hasBarcode
                ? `Barcode generated for ${printRecord?.documentNumber || config.documentLabel}.`
                : "The PDF is generated in the background. Generate the barcode when you are ready to seal this report."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {activeUrl && !isMobile && (
              <div className="flex items-center gap-2 text-xs font-semibold">
                <a
                  href={activeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-700 transition hover:text-emerald-800 hover:underline"
                >
                  Open in new tab
                </a>
                <span className="text-slate-300">|</span>
                <a
                  href={activeUrl}
                  download={fileName}
                  className="text-slate-600 transition hover:text-slate-800 hover:underline"
                >
                  Download
                </a>
              </div>
            )}

            {!hasBarcode && (
              <button
                type="button"
                className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                onClick={() => onGenerateBarcode?.(rows)}
                disabled={isBusy || !rows.length}
              >
                {isBusy ? "Generating..." : "Generate Barcode"}
              </button>
            )}

            {hasBarcode && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700">
                {printRecord?.verificationCode}
              </div>
            )}
          </div>
        </div>

        {showFullOverlay ? (
          <PrintProgressOverlay
            progress={loading && fetchProgress
              ? Math.min(20, Math.round(((fetchProgress.page || 1) / (fetchProgress.lastPage || 1)) * 20))
              : progress}
            stage={overlayStage}
            rowCount={activeRowCount || rows.length}
            error={activeError}
            onCancel={canceled ? regenerateHandler : cancelHandler}
            cancelLabel={canceled ? "Regenerate" : "Cancel"}
            canceled={canceled}
            pagesLoaded={pagesLoaded}
            totalPages={totalPages > 0 ? totalPages : undefined}
          />
        ) : isMobile ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-8 text-center">
            <p className="text-sm text-slate-600">
              Inline PDF preview isn't supported on mobile browsers. Download the PDF to view it.
            </p>

            {activeUrl && (
              <a
                href={activeUrl}
                download={fileName}
                className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                Download PDF
              </a>
            )}
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-lg border border-gray-700 shadow-2xl" style={{ height: "800px" }}>
            {activeUrl ? (
              <iframe
                src={activeUrl}
                title="PDF preview"
                style={{ width: "100%", height: "100%", border: "none", backgroundColor: "#2e2e2e" }}
              />
            ) : (
              <div className="h-full bg-slate-800 flex items-center justify-center text-slate-400">
                No PDF loaded
              </div>
            )}
          </div>
        )}
      </div>
    </PdfPreviewErrorBoundary>
  );
}
