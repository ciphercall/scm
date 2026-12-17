import { useCallback, useEffect, useRef, useState } from "react";
import { SCM_PRINT_MAX_ROWS, SCM_PRINT_ROWS_CHUNK } from "@/components/printing/printLimits";

const STAGES = {
  PREPARING: { progress: 0, label: "Preparing data" },
  LOADING_RENDERER: { progress: 5, label: "Loading renderer" },
  PREPARING_DATA: { progress: 20, label: "Preparing data" },
  SENDING: { progress: 6, label: "Sending records" },
  LAYOUT: { progress: 30, label: "Laying out pages" },
  RENDERING: { progress: 45, label: "Generating PDF" },
  FINALIZING: { progress: 95, label: "Finalizing" },
  DONE: { progress: 100, label: "Done" },
};

const RENDER_ANIMATION_TARGET = 90;
const MAX_RENDER_ANIMATION_MS = 30000;
const PAINT_FALLBACK_MS = 250;

function estimateRenderMs(rowCount) {
  // Rough heuristic: ~12ms per row + 800ms base overhead for react-pdf layout.
  return Math.max(1500, 800 + rowCount * 12);
}

function nextPaint() {
  if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
    return new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  }

  return new Promise((resolve) => {
    let settled = false;

    const finish = () => {
      if (settled) {
        return;
      }

      settled = true;
      window.clearTimeout(timer);
      resolve();
    };

    const timer = window.setTimeout(finish, PAINT_FALLBACK_MS);

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(finish);
    });
  });
}

export default function usePdfWorker() {
  const workerRef = useRef(null);
  const animationFrameRef = useRef(null);
  const blobUrlRef = useRef("");
  const runIdRef = useRef(0);
  const totalPagesRef = useRef(0);
  const estimateMsRef = useRef(3000);

  const [state, setState] = useState({
    loading: false,
    progress: 0,
    stage: "",
    blobUrl: "",
    error: "",
    rowCount: 0,
    pagesLoaded: 0,
    totalPages: 0,
  });

  const cancelAnimation = useCallback(() => {
    if (animationFrameRef.current !== null) {
      window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  }, []);

  const revokeBlobUrl = useCallback(() => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = "";
    }
  }, []);

  const animateProgress = useCallback(
    (fromProgress, toProgress, durationMs, pagesTarget = 0) => {
      cancelAnimation();

      const from = Number.isFinite(fromProgress) ? fromProgress : 0;
      const to = Number.isFinite(toProgress) ? toProgress : from;

      if (to <= from && pagesTarget <= 0) {
        return;
      }

      const duration = Math.max(1, durationMs || 0);
      const startedAt = performance.now();
      let lastProgress = Math.round(from);
      let lastPages = 0;

      const tick = (now) => {
        const elapsed = now - startedAt;
        const t = Math.min(1, elapsed / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const nextProgress = Math.round(from + (to - from) * eased);
        const nextPages = pagesTarget > 0 ? Math.round(pagesTarget * eased) : 0;

        if (nextProgress !== lastProgress || nextPages !== lastPages) {
          lastProgress = nextProgress;
          lastPages = nextPages;
          setState((current) => ({
            ...current,
            progress: nextProgress <= current.progress ? current.progress : nextProgress,
            pagesLoaded: nextPages <= current.pagesLoaded ? current.pagesLoaded : nextPages,
          }));
        }

        if (t < 1) {
          animationFrameRef.current = window.requestAnimationFrame(tick);
        } else {
          animationFrameRef.current = null;
          if (pagesTarget > 0) {
            setState((current) => ({ ...current, pagesLoaded: pagesTarget }));
          }
        }
      };

      animationFrameRef.current = window.requestAnimationFrame(tick);
    },
    [cancelAnimation],
  );

  const generate = useCallback(
    async (payload = {}) => {
      const {
        documentType,
        mode = "summary",
        rows = [],
        printRecord = null,
        visibleColumnLabels = [],
        expandedRowIds = [],
        orientation = null,
        filters = {},
        summaryCards = [],
        extraProps = null,
        configOverrides = null,
        useSnapshotRows = false,
      } = payload || {};

      const runId = runIdRef.current + 1;
      runIdRef.current = runId;

      cancelAnimation();

      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }

      revokeBlobUrl();

      totalPagesRef.current = 0;

      if (!documentType) {
        setState({
          loading: false,
          progress: 0,
          stage: "",
          blobUrl: "",
          error: "Document type is required",
          rowCount: 0,
          pagesLoaded: 0,
          totalPages: 0,
        });
        return;
      }

      const rowList = Array.isArray(rows) ? rows : [];
      const snapshotRows = printRecord?.snapshot?.rows;
      const printRecordForWorker = printRecord?.snapshot
        ? { ...printRecord, snapshot: { ...printRecord.snapshot, rows: [] } }
        : printRecord;
      const snapshotRowCount = Array.isArray(snapshotRows) ? snapshotRows.length : 0;
      const effectiveRowCount = snapshotRowCount || rowList.length;
      const streamRows = !(useSnapshotRows && snapshotRowCount > 0);

      setState({
        loading: true,
        progress: 0,
        stage: "Preparing data",
        blobUrl: "",
        error: "",
        rowCount: effectiveRowCount,
        pagesLoaded: 0,
        totalPages: 0,
      });

      estimateMsRef.current = estimateRenderMs(effectiveRowCount);

      // Yield twice so the loading overlay paints before any render work starts.
      await nextPaint();

      if (runId !== runIdRef.current) {
        return;
      }

      const isCurrentRun = () => runId === runIdRef.current;

      const failRun = (message) => {
        if (!isCurrentRun()) {
          return;
        }

        cancelAnimation();

        setState({
          loading: false,
          progress: 0,
          stage: "",
          blobUrl: "",
          error: message,
          rowCount: effectiveRowCount,
          pagesLoaded: 0,
          totalPages: 0,
        });
      };

      try {
        const worker = new Worker(new URL("../workers/pdfRender.worker.js", import.meta.url), {
          type: "module",
        });

        workerRef.current = worker;

        worker.onmessage = (event) => {
          if (!isCurrentRun()) {
            return;
          }

          const { type, runId: messageRunId, progress, stage, blob, pagesLoaded, totalPages, rowCount: doneRowCount, message: workerMessage } = event.data || {};

          if (messageRunId !== undefined && messageRunId !== runId) {
            return;
          }

          if (type === "progress") {
            const nextProgress = Number.isFinite(progress) ? progress : 0;

            setState((current) => ({
              ...current,
              progress: Math.max(current.progress, nextProgress),
              stage: stage || current.stage,
              pagesLoaded: pagesLoaded ?? current.pagesLoaded,
              totalPages: totalPages ?? current.totalPages,
            }));

            totalPagesRef.current = totalPages ?? totalPagesRef.current;

            if (nextProgress >= 45) {
              // Major progress stage - keep bar moving
              animateProgress(
                nextProgress,
                90,
                Math.min(estimateMsRef.current * 0.7, 30000),
                totalPagesRef.current || 0,
              );
            }

            return;
          }

          if (type === "done") {
            cancelAnimation();

            if (!blob) {
              failRun("Worker returned an empty PDF result");
              return;
            }

            const blobUrl = URL.createObjectURL(blob);
            blobUrlRef.current = blobUrl;

            setState({
              loading: false,
              progress: 100,
              stage: "Done",
              blobUrl,
              error: "",
              rowCount: Number.isFinite(doneRowCount) ? doneRowCount : effectiveRowCount,
              pagesLoaded: totalPages || 0,
              totalPages: totalPages || 0,
            });

            return;
          }

          if (type === "error") {
            if (workerMessage || event.data?.stack) {
              // eslint-disable-next-line no-console
              console.error("PDF worker error:", workerMessage, event.data?.stack);
            }
            failRun(workerMessage || "Failed to generate PDF");
          }
        };

        worker.onerror = (event) => {
          failRun(event?.message || "Worker failed to render the PDF");
        };

        worker.postMessage({ type: "prepare", runId, documentType, mode, configOverrides });

        if (streamRows) {
          const total = rowList.length;

          for (let seq = 0; seq * SCM_PRINT_ROWS_CHUNK < total; seq += 1) {
            if (!isCurrentRun()) {
              return;
            }

            const start = seq * SCM_PRINT_ROWS_CHUNK;
            const chunk = rowList.slice(start, start + SCM_PRINT_ROWS_CHUNK);
            const sent = Math.min(start + chunk.length, total);

            worker.postMessage({ type: "rows-chunk", runId, seq, rows: chunk });

            setState((current) => ({
              ...current,
              progress: Math.max(current.progress, Math.min(18, 6 + Math.round((sent / total) * 12))),
              stage: "Sending records",
            }));

            if (sent < total) {
              await nextPaint();

              if (!isCurrentRun()) {
                return;
              }
            }
          }
        }

        if (!isCurrentRun()) {
          return;
        }

        worker.postMessage({
          type: "render",
          runId,
          useSnapshotRows: !streamRows,
          props: {
            printRecord: printRecordForWorker,
            snapshotRows: streamRows
              ? []
              : Array.isArray(snapshotRows)
                ? snapshotRows.slice(0, SCM_PRINT_MAX_ROWS)
                : [],
            visibleColumnLabels,
            expandedRowIds,
            orientation,
            filters,
            summaryCards,
            ...(extraProps || {}),
          },
        });
      } catch (error) {
        failRun(error?.message || "Unable to start PDF worker");
      }
    },
    [animateProgress, cancelAnimation, revokeBlobUrl],
  );

  const reset = useCallback(() => {
    runIdRef.current += 1;

    cancelAnimation();

    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }

    revokeBlobUrl();

    totalPagesRef.current = 0;

    setState({
      loading: false,
      progress: 0,
      stage: "",
      blobUrl: "",
      error: "",
      rowCount: 0,
      pagesLoaded: 0,
      totalPages: 0,
    });
  }, [cancelAnimation, revokeBlobUrl]);

  useEffect(() => () => reset(), [reset]);

  return {
    ...state,
    generate,
    reset,
  };
}
