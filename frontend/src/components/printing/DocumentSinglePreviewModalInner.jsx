import { Dialog, Transition } from "@headlessui/react";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import Icon from "@/components/ui/Icon";
import {
  getDocumentPrintConfig,
  resolveRecordIdentifier,
} from "@/components/printing/documentPrintPayloads";
import {
  getScmDefaultTableKey,
  loadVisibleColumnLabels,
} from "@/components/scm/scmColumnVisibility";
import usePdfWorker from "@/hooks/usePdfWorker";
import { pdf } from "@react-pdf/renderer";
import { loadDocumentPrintComponent } from "@/components/printing/documentPrintComponentLoaders";
import PrintProgressOverlay from "@/components/printing/PrintProgressOverlay";

const logoDataUrlCache = new Map();

// Mobile browsers/WebViews cannot render PDF blobs inline inside an <iframe>,
// so the preview falls back to a real <a download> link there.
function isMobileDevice() {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () =>
      resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export default function DocumentSinglePreviewModal({
  open,
  onClose,
  documentType,
  sourceRecord = null,
  printRecord = null,
  loading = false,
  visibleColumnLabels = null,
  orientation: orientationProp = null, // initial orientation, can still be overridden below
  viewMode = "both",
}) {
  const location = useLocation();
  const [orientation, setOrientation] = useState(orientationProp || "portrait");
  // Purchase-order only: "standard" (default) or "detailed" print layout
  const [layoutMode, setLayoutMode] = useState("standard");
  const supportsLayoutToggle = documentType === "purchase_order_summary_report";
  // Purchase-order only: when true, "Online Copy" is printed at the bottom of the PDF
  const [isOnlineCopy, setIsOnlineCopy] = useState(false);

  // Keep in sync if the caller passes a new initial orientation (e.g. opening a different record)
  useEffect(() => {
    if (orientationProp) {
      setOrientation(orientationProp);
    }
  }, [orientationProp]);

  const config = getDocumentPrintConfig(documentType);
  // `sourceRecord` is whatever the identifier button was clicked with — for
  // QC's PO-grouped row that's the whole PO group object (`{ poRef, items:
  // [...QC records], ... }`), not a single printable row. `printRecord`
  // (built by buildSingleRecordPreviewPayload, via the document config's
  // optional `resolveSingleRecordRows`) is what actually expands that into
  // the real row list — QC's config unwraps `.items` there. Always wrapping
  // `sourceRecord` itself as `[sourceRecord]` ignored that expansion
  // entirely and fed the print component one row shaped like a PO group
  // (blank QC No, "Unknown Product", all-zero qty) instead of the real QC
  // records. Prefer `printRecord.snapshot.rows` whenever it's a non-empty
  // array; `[sourceRecord]` is only the placeholder used for the brief
  // window before that async payload has loaded.
  const useSnapshotRows =
    Array.isArray(printRecord?.snapshot?.rows) &&
    printRecord.snapshot.rows.length > 0;
  const sourceRows = useSnapshotRows
    ? printRecord.snapshot.rows
    : sourceRecord
      ? [sourceRecord]
      : [];
  const previewCode = resolveRecordIdentifier(
    documentType,
    sourceRecord || printRecord?.snapshot?.rows?.[0] || {},
  );
  const tableKey = getScmDefaultTableKey(location.pathname);
  const [logoSrc, setLogoSrc] = useState(null);
  const [canceled, setCanceled] = useState(false);
  const [regenTick, setRegenTick] = useState(0);
  const isMobile = useMemo(() => isMobileDevice(), []);
  // Use direct rendering for every registered single-record preview.
  const useDirectPdf = false;
  const [directPdfState, setDirectPdfState] = useState({
    loading: false,
    url: "",
    error: "",
  });
  const resolvedVisibleColumnLabels = useMemo(
    () =>
      Array.isArray(visibleColumnLabels) && visibleColumnLabels.length
        ? visibleColumnLabels
        : loadVisibleColumnLabels(tableKey),
    [visibleColumnLabels, tableKey],
  );

  const {
    loading: pdfLoading,
    progress,
    stage,
    blobUrl,
    error: workerError,
    rowCount,
    generate,
    reset,
  } = usePdfWorker();

  useEffect(() => {
    let canceled = false;
    const imageUrl =
      sourceRecord?.company?.image ||
      printRecord?.snapshot?.rows?.[0]?.company?.image ||
      null;
    const normalizedUrl = String(imageUrl || "").trim();

    if (!normalizedUrl) {
      setLogoSrc(null);
      return undefined;
    }

    const cachedLogo = logoDataUrlCache.get(normalizedUrl);
    if (cachedLogo) {
      setLogoSrc(cachedLogo);
      return undefined;
    }

    async function resolveLogo() {
      try {
        if (normalizedUrl.startsWith("data:")) {
          logoDataUrlCache.set(normalizedUrl, normalizedUrl);
          setLogoSrc(normalizedUrl);
          return;
        }

        const parsedUrl = new URL(normalizedUrl, window.location.href);
        const fetchUrl =
          parsedUrl.origin !== window.location.origin
            ? `${parsedUrl.pathname}${parsedUrl.search}`
            : normalizedUrl;

        const response = await fetch(fetchUrl);
        if (!response.ok) {
          setLogoSrc(null);
          return;
        }

        const blob = await response.blob();

        if (
          /\.webp(\?|#|$)/i.test(normalizedUrl) ||
          blob.type === "image/webp"
        ) {
          const imageBitmap =
            typeof createImageBitmap === "function"
              ? await createImageBitmap(blob)
              : null;

          let width;
          let height;
          let drawable;

          if (imageBitmap) {
            width = imageBitmap.width;
            height = imageBitmap.height;
            drawable = imageBitmap;
          } else {
            const img = await new Promise((resolve, reject) => {
              const element = new Image();
              element.onload = () => resolve(element);
              element.onerror = reject;
              element.src = URL.createObjectURL(blob);
            });
            width = img.width;
            height = img.height;
            drawable = img;
          }

          const safeWidth =
            Number.isFinite(width) && width > 0
              ? Math.min(Math.round(width), 4096)
              : 1;
          const safeHeight =
            Number.isFinite(height) && height > 0
              ? Math.min(Math.round(height), 4096)
              : 1;

          const canvas = document.createElement("canvas");
          canvas.width = safeWidth;
          canvas.height = safeHeight;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            if (!canceled) {
              setLogoSrc(null);
            }
            return;
          }

          ctx.drawImage(drawable, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/png");

          if (typeof imageBitmap?.close === "function") {
            imageBitmap.close();
          }

          if (!canceled) {
            logoDataUrlCache.set(normalizedUrl, dataUrl);
            setLogoSrc(dataUrl);
          }
          return;
        }

        const dataUrl = await blobToDataUrl(blob);

        if (!canceled) {
          logoDataUrlCache.set(normalizedUrl, dataUrl || normalizedUrl);
          setLogoSrc(dataUrl || normalizedUrl);
        }
      } catch (_error) {
        if (!canceled) {
          setLogoSrc(null);
        }
      }
    }

    resolveLogo();

    return () => {
      canceled = true;
    };
  }, [
    sourceRecord?.company?.image,
    printRecord?.snapshot?.rows?.[0]?.company?.image,
  ]);

  useEffect(() => {
    if (!open || loading || useDirectPdf) {
      return;
    }

    setCanceled(false);

    generate({
      documentType,
      mode: "single",
      rows: sourceRows,
      printRecord,
      visibleColumnLabels: resolvedVisibleColumnLabels,
      orientation,
      extraProps: {
        sourceRecord,
        logoSrc,
        viewMode,
        layoutMode: supportsLayoutToggle ? layoutMode : undefined,
        isOnlineCopy: supportsLayoutToggle ? isOnlineCopy : undefined,
      },
      useSnapshotRows,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    loading,
    documentType,
    printRecord,
    resolvedVisibleColumnLabels,
    orientation,
    logoSrc,
    viewMode,
    layoutMode,
    isOnlineCopy,
    regenTick,
  ]);

  useEffect(() => {
    if (!open || !useDirectPdf || loading) return undefined;
    let active = true;
    let generatedUrl = "";
    setCanceled(false);
    setDirectPdfState({ loading: true, url: "", error: "" });

    async function buildDirectPdf() {
      try {
        const PrintComponent = await loadDocumentPrintComponent(documentType, {
          single: true,
        });
        if (!PrintComponent)
          throw new Error("Single-record print component not found.");
        // Wait for the component import to finish before the PDF renderer starts.
        const document = (
          <PrintComponent
            data={sourceRows}
            printRecord={printRecord}
            config={config}
            visibleColumnLabels={resolvedVisibleColumnLabels}
            orientation={orientation}
            sourceRecord={sourceRecord}
            logoSrc={logoSrc}
            viewMode={viewMode}
            layoutMode={supportsLayoutToggle ? layoutMode : undefined}
            isOnlineCopy={supportsLayoutToggle ? isOnlineCopy : undefined}
          />
        );
        const blob = await pdf(document).toBlob();
        if (!active) return;
        generatedUrl = URL.createObjectURL(blob);
        setDirectPdfState({ loading: false, url: generatedUrl, error: "" });
      } catch (error) {
        if (active) {
          console.error("Single-record PDF preview error:", error);
          setDirectPdfState({
            loading: false,
            url: "",
            error: error?.message || "PDF rendering failed.",
          });
        }
      }
    }
    buildDirectPdf();
    return () => {
      active = false;
      if (generatedUrl) URL.revokeObjectURL(generatedUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    loading,
    useDirectPdf,
    documentType,
    printRecord,
    orientation,
    logoSrc,
    viewMode,
    layoutMode,
    isOnlineCopy,
    regenTick,
  ]);

  const actualBlobUrl = useDirectPdf ? directPdfState.url : blobUrl;
  const actualPdfLoading = useDirectPdf ? directPdfState.loading : pdfLoading;
  const actualWorkerError = useDirectPdf ? directPdfState.error : workerError;

  const handleCancel = () => {
    setCanceled(true);
    reset();
    if (useDirectPdf) setDirectPdfState({ loading: false, url: "", error: "" });
  };

  const handleRegenerate = () => {
    setCanceled(false);
    setRegenTick((tick) => tick + 1);
  };

  // Stop any in-flight worker job when the modal unmounts.
  useEffect(() => {
    return () => {
      reset();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!config?.printComponentKey && !config?.singlePrintComponentKey) {
    return null;
  }

  const showProgressOverlay =
    loading ||
    canceled ||
    actualPdfLoading ||
    actualWorkerError ||
    !actualBlobUrl;
  const overlayStage =
    loading && !actualPdfLoading
      ? "Loading preview"
      : useDirectPdf
        ? "Rendering PDF"
        : stage || "Preparing data";

  return (
    <Transition show={open} as={Fragment}>
      <Dialog as="div" className="relative z-[99999]" onClose={onClose}>
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-y-auto p-4 sm:p-6">
          <div className="flex min-h-full items-center justify-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="w-full max-w-6xl overflow-hidden rounded-[28px] bg-white shadow-2xl ring-1 ring-slate-200">
                <div className="flex items-start justify-between border-b border-slate-200 px-6 py-5">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-600">
                      Single Record Preview
                    </p>
                    <Dialog.Title className="mt-2 text-2xl font-semibold text-slate-900">
                      {config.documentLabel}
                    </Dialog.Title>
                    <p className="mt-2 text-sm text-slate-600">
                      This row-level preview auto-generates a barcode without
                      inserting a database print record.
                    </p>
                    <p className="mt-2 font-mono text-sm tracking-[0.18em] text-slate-700">
                      {printRecord?.verificationCode || previewCode}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="inline-flex items-center overflow-hidden rounded-full border border-slate-200 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setOrientation("landscape")}
                        className={`px-3 py-1.5 transition ${
                          orientation === "landscape"
                            ? "bg-teal-600 text-white"
                            : "bg-transparent text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        Landscape
                      </button>
                      <button
                        type="button"
                        onClick={() => setOrientation("portrait")}
                        className={`px-3 py-1.5 transition ${
                          orientation === "portrait"
                            ? "bg-teal-600 text-white"
                            : "bg-transparent text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        Portrait
                      </button>
                    </div>

                    {supportsLayoutToggle ? (
                      <div className="inline-flex items-center overflow-hidden rounded-full border border-slate-200 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setLayoutMode("standard")}
                          className={`px-3 py-1.5 transition ${
                            layoutMode === "standard"
                              ? "bg-teal-600 text-white"
                              : "bg-transparent text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          Standard
                        </button>
                        <button
                          type="button"
                          onClick={() => setLayoutMode("detailed")}
                          className={`px-3 py-1.5 transition ${
                            layoutMode === "detailed"
                              ? "bg-teal-600 text-white"
                              : "bg-transparent text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          Detailed
                        </button>
                      </div>
                    ) : null}

                    {supportsLayoutToggle ? (
                      <div className="inline-flex items-center overflow-hidden rounded-full border border-slate-200 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setIsOnlineCopy(false)}
                          className={`px-3 py-1.5 transition ${
                            !isOnlineCopy
                              ? "bg-teal-600 text-white"
                              : "bg-transparent text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          Original
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsOnlineCopy(true)}
                          className={`px-3 py-1.5 transition ${
                            isOnlineCopy
                              ? "bg-teal-600 text-white"
                              : "bg-transparent text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          Online Copy
                        </button>
                      </div>
                    ) : null}

                    <button
                      type="button"
                      onClick={onClose}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                    >
                      <Icon icon="heroicons-outline:x" className="text-lg" />
                    </button>
                  </div>
                </div>

                <div className="px-6 py-4">
                  {showProgressOverlay ? (
                    <PrintProgressOverlay
                      progress={
                        useDirectPdf ? (actualPdfLoading ? 55 : 100) : progress
                      }
                      stage={overlayStage}
                      rowCount={rowCount || sourceRows.length}
                      error={actualWorkerError}
                      onCancel={
                        canceled
                          ? handleRegenerate
                          : actualWorkerError
                            ? onClose
                            : handleCancel
                      }
                      cancelLabel={
                        canceled
                          ? "Regenerate"
                          : actualWorkerError
                            ? "Close"
                            : "Cancel"
                      }
                      canceled={canceled}
                    />
                  ) : isMobile ? (
                    <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-8 text-center">
                      <p className="text-sm text-slate-600">
                        Inline PDF preview isn&apos;t supported on mobile
                        browsers. Download the PDF to view it.
                      </p>

                      <a
                        href={actualBlobUrl}
                        download={`${printRecord?.documentNumber || printRecord?.verificationCode || previewCode || "document"}.pdf`}
                        className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
                      >
                        Download PDF
                      </a>
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-lg border border-gray-700 shadow-2xl">
                      <iframe
                        title={config?.documentLabel || "PDF preview"}
                        src={actualBlobUrl}
                        style={{
                          width: "100%",
                          height: "760px",
                          backgroundColor: "#2e2e2e",
                          border: "none",
                        }}
                      />
                    </div>
                  )}
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition>
  );
}
