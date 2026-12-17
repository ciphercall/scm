import React, { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { pdf } from "@react-pdf/renderer";
import {
  getDocumentPrintConfig,
  resolveRecordIdentifier,
} from "@/components/printing/documentPrintPayloads";
import {
  loadDocumentPrintComponent,
  loadPdfViewer,
} from "@/components/printing/documentPrintComponentLoaders";
import { getScmDefaultTableKey, loadVisibleColumnLabels } from "@/components/scm/scmColumnVisibility";

// Mobile browsers/WebViews cannot render PDF blobs inline inside an <iframe>,
// so <PDFViewer> falls back to a bare "Open" chip with no working download.
// On mobile we generate the PDF blob ourselves and offer a real <a download> link instead.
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
}) {
  const location = useLocation();
  const config = getDocumentPrintConfig(documentType);
  const hasBarcode = Boolean(printRecord?.verificationCode);
  const tableKey = getScmDefaultTableKey(location.pathname);
  const resolvedVisibleColumnLabels = Array.isArray(visibleColumnLabels) && visibleColumnLabels.length
    ? visibleColumnLabels
    : loadVisibleColumnLabels(tableKey);
    // preview
  const [previewState, setPreviewState] = useState({
    loading: true,
    PDFViewer: null,
    PreviewComponent: null,
    error: "",
  });
  const isMobile = useMemo(() => isMobileDevice(), []);
  const [mobileBlobState, setMobileBlobState] = useState({
    loading: false,
    url: "",
    error: "",
  });

  const structureKey =
    printRecord?.verificationCode ||
    printRecord?.documentNumber ||
    printRecord?.id ||
    [
      printRecord?.snapshot?.orientation || "orientation",
      printRecord?.snapshot?.generatedDate || "current-stock-pdf",
      rows.length,                                   // row count changes
      resolvedVisibleColumnLabels.join(","),          // column set changes
      expandedRowIds.join(","),                       // expand state changes
    ].join("|");

  useEffect(() => {
    let active = true;

    async function loadPreview() {
      if (!config?.printComponentKey && !config?.singlePrintComponentKey) {
        setPreviewState({
          loading: false,
          PDFViewer: null,
          PreviewComponent: null,
          error: "",
        });
        return;
      }

      setPreviewState((current) => ({ ...current, loading: true, error: "" }));

      try {
        const [PDFViewer, PreviewComponent] = await Promise.all([
          loadPdfViewer(),
          loadDocumentPrintComponent(documentType, {
            single: Boolean(config?.singlePrintComponentKey && !config?.printComponentKey),
          }),
        ]);

        if (!active) {
          return;
        }

        setPreviewState({
          loading: false,
          PDFViewer,
          PreviewComponent,
          error: "",
        });
      } catch (error) {
        if (!active) {
          return;
        }

        setPreviewState({
          loading: false,
          PDFViewer: null,
          PreviewComponent: null,
          error: error?.message || "Unable to load the PDF viewer.",
        });
      }
    }

    loadPreview();

    return () => {
      active = false;
    };
  }, [config?.printComponentKey, config?.singlePrintComponentKey, documentType]);

  const { PDFViewer, PreviewComponent, error: previewError } = previewState;

  useEffect(() => {
    if (!isMobile || !PreviewComponent) {
      return undefined;
    }

    let active = true;
    let objectUrl = "";

    async function buildBlobUrl() {
      setMobileBlobState({ loading: true, url: "", error: "" });
      try {
        const blob = await pdf(
          <PreviewComponent
            data={rows}
            printRecord={printRecord}
            config={config}
            visibleColumnLabels={resolvedVisibleColumnLabels}
            expandedRowIds={expandedRowIds}
            orientation={orientation}
          />
        ).toBlob();

        if (!active) return;

        objectUrl = URL.createObjectURL(blob);
        setMobileBlobState({ loading: false, url: objectUrl, error: "" });
      } catch (error) {
        if (!active) return;
        setMobileBlobState({
          loading: false,
          url: "",
          error: error?.message || "Unable to generate the PDF for download.",
        });
      }
    }

    buildBlobUrl();

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMobile, PreviewComponent, structureKey]);

  if (!config?.printComponentKey && !config?.singlePrintComponentKey) {
    return (
      <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
        No PDF viewer is registered for this document type.
      </div>
    );
  }

  if (previewState.loading) {
    return (
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
        Loading PDF viewer...
      </div>
    );
  }

  if (previewError || !PreviewComponent || !PDFViewer) {
    return (
      <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
        {previewError || "No PDF viewer is registered for this document type."}
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">PDF Viewer</p>
          <p className="mt-1 text-sm text-slate-700">
            {hasBarcode
              ? `Barcode generated for ${printRecord?.documentNumber || config.documentLabel}.`
              : "The PDF viewer is open. Generate the barcode when you are ready to seal this report."}
          </p>
        </div>

        {!hasBarcode && (
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            onClick={() => onGenerateBarcode?.(rows)}
            disabled={loading || !rows.length}
          >
            {loading ? "Generating..." : "Generate Barcode"}
          </button>
        )}

        {hasBarcode && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700">
            {printRecord?.verificationCode}
          </div>
        )}
      </div>

      {isMobile ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-8 text-center">
          <p className="text-sm text-slate-600">
            Inline PDF preview isn't supported on mobile browsers. Download the PDF to view it.
          </p>

          {mobileBlobState.loading && (
            <p className="text-sm font-medium text-slate-500">Preparing PDF for download...</p>
          )}

          {mobileBlobState.error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {mobileBlobState.error}
            </p>
          )}

          {mobileBlobState.url && !mobileBlobState.loading && (
            <a
              href={mobileBlobState.url}
              download={`${printRecord?.documentNumber || printRecord?.verificationCode || config.documentLabel || "document"}.pdf`}
              className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              Download PDF
            </a>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-gray-700 shadow-2xl">
          <PDFViewer
            width="100%"
            height="800px"
            style={{ width: "100%", height: "800px", backgroundColor: "#2e2e2e" }}
          >
            <PreviewComponent
              key={structureKey}
              data={rows}
              printRecord={printRecord}
              config={config}
              visibleColumnLabels={resolvedVisibleColumnLabels}
              expandedRowIds={expandedRowIds}
              orientation={orientation}
            />
          </PDFViewer>
        </div>
      )}
    </div>
  );
}