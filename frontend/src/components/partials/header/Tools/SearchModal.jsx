import { Dialog, Transition } from "@headlessui/react";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import DocumentVerificationService from "@/services/DocumentVerificationService";
import {
  loadDocumentPrintComponent,
  loadGrnPrintableDocument,
  loadPdfViewer,
} from "@/components/printing/documentPrintComponentLoaders";
import useDarkmode from "@/hooks/useDarkMode";

function VerificationPreview({ result }) {
  const [previewState, setPreviewState] = useState({
    loading: true,
    PDFViewer: null,
    SummaryPrintComponent: null,
    GrnPrintableDocument: null,
    error: "",
  });

  useEffect(() => {
    let active = true;

    async function loadPreview() {
      if (!result?.verified || !result?.record) {
        setPreviewState({
          loading: false,
          PDFViewer: null,
          SummaryPrintComponent: null,
          GrnPrintableDocument: null,
          error: "",
        });
        return;
      }

      setPreviewState((current) => ({ ...current, loading: true, error: "" }));

      try {
        if (result.record.documentType === "grn") {
          const GrnPrintableDocument = await loadGrnPrintableDocument();

          if (!active) {
            return;
          }

          setPreviewState({
            loading: false,
            PDFViewer: null,
            SummaryPrintComponent: null,
            GrnPrintableDocument,
            error: "",
          });
          return;
        }

        const [PDFViewer, SummaryPrintComponent] = await Promise.all([
          loadPdfViewer(),
          loadDocumentPrintComponent(result.record.documentType),
        ]);

        if (!active) {
          return;
        }

        setPreviewState({
          loading: false,
          PDFViewer,
          SummaryPrintComponent,
          GrnPrintableDocument: null,
          error: "",
        });
      } catch (error) {
        if (!active) {
          return;
        }

        setPreviewState({
          loading: false,
          PDFViewer: null,
          SummaryPrintComponent: null,
          GrnPrintableDocument: null,
          error: error?.message || "Unable to load the document preview.",
        });
      }
    }

    loadPreview();

    return () => {
      active = false;
    };
  }, [result?.record?.documentType, result?.record?.verificationCode, result?.verified]);

  if (!result?.verified || !result?.record) {
    return (
      <div className="rounded-[28px] border border-red-200 bg-[linear-gradient(135deg,_rgba(254,242,242,1),_rgba(255,255,255,1))] p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-red-500">
          Verification Result
        </p>
        <h3 className="mt-3 text-2xl font-semibold text-red-700">Document is fake</h3>
        <p className="mt-3 text-sm leading-6 text-red-600">
          {result.message || "No print verification record matches this code."}
        </p>
        <div className="mt-5 rounded-2xl border border-red-200 bg-white px-4 py-3 font-mono text-sm tracking-[0.22em] text-slate-700">
          {result.requestedCode || "NO-CODE"}
        </div>
      </div>
    );
  }

  const {
    loading,
    PDFViewer,
    SummaryPrintComponent,
    GrnPrintableDocument,
    error,
  } = previewState;

  return (
    <div className="space-y-4">
      <div className="rounded-[28px] border border-emerald-200 bg-[linear-gradient(135deg,_rgba(236,253,245,1),_rgba(255,255,255,1))] p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-emerald-600">
          Verification Result
        </p>
        <h3 className="mt-3 text-2xl font-semibold text-emerald-700">The document is verified</h3>
        <p className="mt-3 text-sm leading-6 text-emerald-700/90">
          This code matches a stored print issuance or an active row-level preview. The viewer below shows the snapshot tied to the barcode.
        </p>
        <div className="mt-5 flex flex-wrap gap-3 text-sm text-slate-700">
          <span className="rounded-full border border-emerald-300 bg-white px-3 py-1 font-semibold">
            {result.record.documentLabel}
          </span>
          <span className="rounded-full border border-emerald-300 bg-white px-3 py-1 font-semibold">
            {result.record.documentNumber}
          </span>
          <span className="rounded-full border border-emerald-300 bg-white px-3 py-1 font-semibold font-mono tracking-[0.18em]">
            {result.record.verificationCode}
          </span>
        </div>
      </div>

      <div className="max-h-[58vh] overflow-auto rounded-[28px] border border-slate-200 bg-slate-50 p-4">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
            Loading document preview...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-700">
            {error}
          </div>
        ) : result.record.documentType === "grn" && GrnPrintableDocument ? (
          <div className="min-w-[760px]">
            <GrnPrintableDocument
              snapshot={result.record.snapshot}
              printRecord={result.record}
              verificationMessage="This GRN snapshot is linked to a valid print record."
            />
          </div>
        ) : SummaryPrintComponent && PDFViewer ? (
          <div className="min-w-[760px] overflow-hidden rounded-[28px] border border-slate-200 bg-white">
            <PDFViewer
              width="100%"
              height="720px"
              style={{ width: "100%", height: "720px", backgroundColor: "#2e2e2e" }}
            >
              <SummaryPrintComponent
                data={Array.isArray(result.record?.snapshot?.rows) ? result.record.snapshot.rows : []}
                printRecord={result.record}
              />
            </PDFViewer>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
            <p className="font-semibold text-slate-900">Preview unavailable for this document type.</p>
            <p className="mt-2">The verification record is valid, but a dedicated preview renderer has not been added yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}

const SearchModal = ({ initialOpen = false, onInitialOpenHandled }) => {
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState("");
  const [scannerStatus, setScannerStatus] = useState("");
  const serviceRef = useRef(null);
  const videoRef = useRef(null);
  const scannerStreamRef = useRef(null);
  const animationFrameRef = useRef(null);
  const detectorRef = useRef(null);
  const [isDark] = useDarkmode();

  useEffect(() => {
    if (initialOpen) {
      setIsOpen(true);
      onInitialOpenHandled?.();
    }
  }, [initialOpen, onInitialOpenHandled]);

  if (!serviceRef.current) {
    serviceRef.current = new DocumentVerificationService();
  }

  const verificationService = serviceRef.current;
  const scannerSupported =
    typeof window !== "undefined" &&
    "BarcodeDetector" in window &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  function closeModal() {
    stopScanner();
    setIsOpen(false);
    setQuery("");
    setResult(null);
    setScannerOpen(false);
    setScannerError("");
    setScannerStatus("");
  }

  function openModal() {
    setIsOpen(true);
  }

  const stopScanner = useCallback(() => {
    if (animationFrameRef.current) {
      window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    if (scannerStreamRef.current) {
      scannerStreamRef.current.getTracks().forEach((track) => track.stop());
      scannerStreamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const verifyDocument = useCallback(
    async (inputCode = query) => {
      const nextCode = String(inputCode || "").trim();

      if (!nextCode) {
        setResult({
          verified: false,
          message: "Enter a verification code to continue.",
          requestedCode: "",
          record: null,
        });
        return;
      }

      setLoading(true);
      setScannerError("");

      try {
        const verificationResult = await verificationService.verifyCode(nextCode);
        setResult(verificationResult);
        setQuery(verificationResult.requestedCode || nextCode.toUpperCase());
      } catch (error) {
        setResult({
          verified: false,
          message: verificationService.getErrorMessage(error, "Failed to verify the document."),
          requestedCode: nextCode.toUpperCase(),
          record: null,
        });
      } finally {
        setLoading(false);
      }
    },
    [query, verificationService],
  );

  useEffect(() => {
    if (!isOpen || !scannerOpen) {
      return undefined;
    }

    if (!scannerSupported) {
      setScannerError("Camera barcode scanning is not supported in this browser. Paste the code instead.");
      setScannerOpen(false);
      return undefined;
    }

    let cancelled = false;

    const bootScanner = async () => {
      try {
        setScannerError("");
        setScannerStatus("Requesting camera access...");
        detectorRef.current = new window.BarcodeDetector({ formats: ["code_128", "qr_code"] });

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
          },
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        scannerStreamRef.current = stream;

        if (!videoRef.current) {
          return;
        }

        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setScannerStatus("Point the camera at the barcode.");

        const detectCode = async () => {
          if (cancelled || !videoRef.current || !detectorRef.current) {
            return;
          }

          try {
            const detections = await detectorRef.current.detect(videoRef.current);
            const nextCode = detections?.find((entry) => entry?.rawValue?.trim())?.rawValue?.trim();

            if (nextCode) {
              setScannerStatus("Barcode captured. Verifying document...");
              stopScanner();
              setScannerOpen(false);
              await verifyDocument(nextCode);
              return;
            }
          } catch (error) {
            setScannerError(error?.message || "Unable to read the barcode from the camera.");
            stopScanner();
            setScannerOpen(false);
            return;
          }

          animationFrameRef.current = window.requestAnimationFrame(detectCode);
        };

        animationFrameRef.current = window.requestAnimationFrame(detectCode);
      } catch (error) {
        setScannerError(error?.message || "Unable to access the camera for barcode scanning.");
        setScannerOpen(false);
        stopScanner();
      }
    };

    bootScanner();

    return () => {
      cancelled = true;
      stopScanner();
    };
  }, [isOpen, scannerOpen, scannerSupported, stopScanner, verifyDocument]);

  const handleScanClick = () => {
    setResult(null);
    setScannerError("");
    setScannerStatus("");
    setScannerOpen(true);
  };

  return (
    <>
      <div>
        <button
          type="button"
          className="flex items-center xl:text-sm text-lg xl:text-slate-400 text-slate-800 dark:text-slate-300 px-1 space-x-3 rtl:space-x-reverse"
          onClick={openModal}
        >
          <Icon icon="heroicons-outline:search" />
          <span className="xl:inline-block hidden">Search / Verify... </span>
        </button>
      </div>

      <Transition show={isOpen} as={Fragment}>
        <Dialog
          as="div"
          className={`relative z-[99999] ${isDark ? "dark" : ""}`}
          onClose={closeModal}
        >
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-slate-900/60 backdrop-filter backdrop-blur-sm" />
          </Transition.Child>

          <div className="fixed inset-0 overflow-y-auto">
            <div className={`flex min-h-full items-start justify-center p-3 text-left sm:p-6 ${isDark ? "dark" : ""}`}>
              <Transition.Child as={Fragment}>
                <Dialog.Panel className="flex max-h-[calc(100vh-1.5rem)] w-full max-w-5xl flex-col overflow-hidden rounded-[30px] bg-white dark:bg-slate-800 text-left align-middle shadow-2xl ring-1 ring-slate-200 dark:ring-slate-700">
                  <div className="relative shrink-0 border-b border-slate-200 bg-white dark:bg-slate-800 px-6 py-6 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={closeModal}
                      className="absolute right-5 top-5 inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white/90 text-slate-600 shadow-sm transition hover:bg-white hover:text-slate-900 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
                    >
                      <Icon icon="heroicons-outline:x" className="text-lg" />
                    </button>

                    <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                      <div className="max-w-2xl pr-12">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-emerald-600 dark:text-emerald-400">
                          Global Verification Search
                        </p>
                        <Dialog.Title className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
                          Verify a printed document by code or barcode
                        </Dialog.Title>
                        <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                          This search checks both database-backed print records and active row-level preview codes so the same verification flow works across the printable SCM document grids.
                        </p>
                      </div>

                      <form
                        className="w-full max-w-2xl space-y-3"
                        onSubmit={(event) => {
                          event.preventDefault();
                          verifyDocument();
                        }}
                      >
                        <div className="flex flex-col gap-3 sm:flex-row">
                          <div className="flex min-w-0 flex-1 items-center rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-600 dark:bg-slate-900">
                            <Icon icon="heroicons-outline:search" className="text-lg text-slate-400" />
                            <input
                              value={query}
                              onChange={(event) => setQuery(event.target.value.toUpperCase())}
                              className="ml-3 w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
                              placeholder="Search verification code or scanned barcode value..."
                              autoFocus
                            />
                          </div>

                          <div className="flex gap-3 sm:shrink-0">
                            <button
                              type="button"
                              onClick={handleScanClick}
                              className="inline-flex items-center justify-center rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-700"
                            >
                              Mobile Scan
                            </button>
                            <button
                              type="submit"
                              disabled={loading || !query.trim()}
                              className="inline-flex items-center justify-center rounded-2xl bg-gradient-to-r from-emerald-500 to-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:from-emerald-600 hover:to-sky-600 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {loading ? "Checking..." : "Verify"}
                            </button>
                          </div>
                        </div>

                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Tip: the printed barcode encodes the same verification code shown beneath it, so typed search and scan both resolve through the same verification flow.
                        </p>
                      </form>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto bg-white px-6 py-6 dark:bg-slate-800">
                    <div className="space-y-5">
                      {scannerOpen && (
                        <div className="rounded-[28px] border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-900/50">
                          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                            <div>
                              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-sky-600 dark:text-sky-400">
                                Camera Scan
                              </p>
                              <h3 className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                                Scan the printed barcode
                              </h3>
                              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                                Hold the barcode steady inside the camera frame. The search will run automatically once the code is detected.
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                stopScanner();
                                setScannerOpen(false);
                                setScannerStatus("");
                              }}
                              className="inline-flex items-center rounded-2xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-white dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-700"
                            >
                              Stop scan
                            </button>
                          </div>

                          <div className="mt-4 overflow-hidden rounded-[24px] border border-slate-200 bg-black dark:border-slate-700">
                            <video ref={videoRef} className="h-[320px] w-full object-cover" muted playsInline />
                          </div>

                          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
                            <span className="rounded-full bg-white px-3 py-1 dark:bg-slate-800">
                              {scannerStatus || "Preparing scanner..."}
                            </span>
                            {!scannerSupported && (
                              <span className="rounded-full bg-red-50 px-3 py-1 text-red-600 dark:bg-red-950/30 dark:text-red-300">
                                Camera scanning is unavailable in this browser.
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {scannerError && (
                        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                          {scannerError}
                        </div>
                      )}

                      {result ? <VerificationPreview result={result} /> : null}

                      {!result && !scannerOpen && !scannerError && (
                        <div className="rounded-[28px] border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center dark:border-slate-600 dark:bg-slate-900/40">
                          <p className="text-lg font-semibold text-slate-900 dark:text-white">
                            No verification lookup yet
                          </p>
                          <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                            Search a verification code from a printed document, or use the camera scanner if your browser supports live barcode detection.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>
    </>
  );
};

export default SearchModal;
