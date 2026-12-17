   import "./workerRefreshShim";

// Upgrade insecure http:// requests to https:// so image fetches don't get
// blocked as mixed content when the app is served over HTTPS.
// const originalFetch = self.fetch.bind(self);
// self.fetch = (input, init) => {
//   try {
//     let url = typeof input === "string" ? input : (input && input.url) || input;
//     if (typeof url === "string" && url.startsWith("http://")) {
//       const secureUrl = "https://" + url.slice("http://".length);
//       if (typeof input === "string") {
//         input = secureUrl;
//       } else if (input && typeof input === "object") {
//         input = new Request(secureUrl, input);
//       }
//     }
//   } catch (e) {
//     // fall through to original fetch
//   }
//   return originalFetch(input, init);
// };

const originalFetch = self.fetch.bind(self);

self.fetch = (input, init) => {
  try {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input?.url;

    if (rawUrl) {
      const url = new URL(rawUrl, self.location.href);

      const isLocalHost = ["localhost", "127.0.0.1", "[::1]"].includes(
        url.hostname,
      );

      const isHttpsEnvironment = self.location.protocol === "https:";

      if (
        isHttpsEnvironment &&
        url.protocol === "http:" &&
        !isLocalHost &&
        url.port === ""
      ) {
        url.protocol = "https:";

        input =
          input instanceof Request ? new Request(url.href, input) : url.href;
      }
    }
  } catch (error) {
    // Preserve original request if normalization fails.
  }

  return originalFetch(input, init);
};

import React from "react";
import { pdf, Font } from "@react-pdf/renderer";
import { getDocumentPrintConfig } from "@/components/printing/documentPrintPayloads";
import { loadDocumentPrintComponent } from "@/components/printing/documentPrintComponentLoaders";
import {
  SCM_PRINT_MAX_ROWS,
  SCM_PRINT_RETRY_ROW_LADDER,
  clampPrintText,
} from "@/components/printing/printLimits";

import notoSansBengaliRegular from "@/assets/fonts/NotoSansBengali-Regular.ttf";
import notoSansBengaliBold from "@/assets/fonts/NotoSansBengali-Bold.ttf";

Font.register({
  family: "NotoSansBengali",
  fonts: [
    { src: notoSansBengaliRegular, fontWeight: "normal" },
    { src: notoSansBengaliBold, fontWeight: "bold" },
  ],
});

let activeRunId = null;
let activeConfig = null;
let activeComponent = null;
let rowsBuffer = [];

function postProgress(runId, progress, stage, extra = {}) {
  self.postMessage({ type: "progress", runId, progress, stage, ...extra });
}

function sanitizeRows(rows) {
  const list = Array.isArray(rows) ? rows : [];

  return list.slice(0, SCM_PRINT_MAX_ROWS).map((row) => {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      const cleanRow = { ...row };
      Object.keys(cleanRow).forEach((key) => {
        const value = cleanRow[key];
        if (Array.isArray(value)) {
          cleanRow[key] = value.slice(0, 100);
        } else if (typeof value === "string") {
          cleanRow[key] = clampPrintText(value, 2000);
        }
      });
      return cleanRow;
    }
    return row;
  });
}

async function handlePrepare({ runId, documentType, mode, configOverrides }) {
  activeRunId = runId;
  activeConfig = null;
  activeComponent = null;
  rowsBuffer = [];

  postProgress(runId, 5, "Loading renderer");

  const config = getDocumentPrintConfig(documentType);
  if (!config?.printComponentKey && !config?.singlePrintComponentKey) {
    throw new Error("No PDF viewer is registered for this document type.");
  }

  // Component selection must follow the requested mode, not the config keys.
  // Previously `single` was derived as `singlePrintComponentKey && !printComponentKey`,
  // which is false for every module that defines both keys, so single-row prints
  // rendered the all-rows (summary) template and lost their card/summary section.
  const single = mode === "single";
  const component = await loadDocumentPrintComponent(documentType, { single });

  if (runId !== activeRunId) return;

  if (!component) {
    throw new Error("PDF print component not found for this document type.");
  }

  activeConfig = config;
  activeComponent = component;

  postProgress(runId, 20, "Preparing data");
}

async function handleRender({ runId, useSnapshotRows = false, props = {} }) {
  if (activeRunId === null) {
    throw new Error("Render requested before the document was prepared");
  }

  if (runId !== activeRunId) {
    return;
  }

  if (!activeComponent || !activeConfig) {
    throw new Error("Render requested before the document finished preparing");
  }

  const safeProps = props && typeof props === "object" ? props : {};

  const streamedRows = sanitizeRows(rowsBuffer);
  const snapshotRows = useSnapshotRows ? sanitizeRows(props?.snapshotRows) : [];
  const effectiveRows = snapshotRows.length > 0 ? snapshotRows : streamedRows;

  const buildPrintRecord = (renderRows) => {
    if (!safeProps.printRecord?.snapshot) {
      return safeProps.printRecord;
    }

    const snapshot = safeProps.printRecord.snapshot;
    const reportedRowCount = Number(snapshot.rowCount);

    return {
      ...safeProps.printRecord,
      snapshot: {
        ...snapshot,
        rows: renderRows,
        rowCount: Number.isFinite(reportedRowCount)
          ? reportedRowCount
          : renderRows.length,
      },
    };
  };

  const printRecord = buildPrintRecord(effectiveRows);

  const safeRowCount = Number.isFinite(effectiveRows?.length) ? effectiveRows.length : 0;
  let totalPages = Math.max(1, Math.ceil(safeRowCount / 20));
  let renderedRowCount = safeRowCount;

  postProgress(runId, 30, "Laying out pages", { totalPages });

  const element = React.createElement(activeComponent, {
    ...safeProps,
    config: activeConfig,
    data: effectiveRows,
    printRecord,
  });

  postProgress(runId, 45, "Generating PDF");

  let blob = null;
  try {
    blob = await pdf(element).toBlob();
  } catch (renderError) {
    const msg = String(renderError?.message || "");
    // Mitigate "Invalid array length" (V8 RangeError) by retrying with
    // progressively smaller row sets, which avoids oversized internal
    // allocations in react-pdf/yoga. Re-throw the original error when every
    // candidate still fails, or when the error is unrelated.
    if (!/invalid array length/i.test(msg) || effectiveRows.length <= 100) {
      throw renderError;
    }

    for (const candidateSize of SCM_PRINT_RETRY_ROW_LADDER) {
      if (candidateSize >= effectiveRows.length) {
        continue;
      }

      const retryRows = effectiveRows.slice(0, candidateSize);
      postProgress(runId, 88, `Reducing to ${retryRows.length} rows to avoid preview failure`);
      const retryElement = React.createElement(activeComponent, {
        ...safeProps,
        config: activeConfig,
        data: retryRows,
        printRecord: buildPrintRecord(retryRows),
      });

      try {
        const retryBlob = await pdf(retryElement).toBlob();
        if (retryBlob) {
          blob = retryBlob;
          renderedRowCount = retryRows.length;
          totalPages = Math.max(1, Math.ceil(renderedRowCount / 20));
          postProgress(
            runId,
            90,
            `Rendered ${retryRows.length} of ${effectiveRows.length} rows (capped to avoid preview failure)`,
            { totalPages },
          );
          break;
        }
      } catch (retryError) {
        // Try the next, smaller candidate.
      }
    }

    if (!blob) {
      throw renderError;
    }
  }

  if (!blob) {
    throw new Error("Worker returned an empty PDF result");
  }

  self.postMessage({
    type: "done",
    runId,
    blob,
    totalPages,
    rowCount: renderedRowCount,
    truncated: renderedRowCount < safeRowCount,
  });
  rowsBuffer = [];
}

async function handleMessage(message) {
  const { type } = message || {};

  if (type === "prepare") {
    await handlePrepare(message);
    return;
  }

  if (type === "rows-chunk") {
    if (message.runId !== activeRunId) {
      return;
    }
    const incomingRows = Array.isArray(message.rows) ? message.rows : [];
    if (!incomingRows.length) {
      return;
    }
    // Cap accumulation so a large (or malformed) dataset cannot grow
    // rowsBuffer past V8's max array length ("Invalid array length").
    if (rowsBuffer.length < SCM_PRINT_MAX_ROWS) {
      const remaining = SCM_PRINT_MAX_ROWS - rowsBuffer.length;
      rowsBuffer = rowsBuffer.concat(incomingRows.slice(0, remaining));
    }
    return;
  }

  if (type === "render") {
    await handleRender(message);
  }
}

let messageQueue = Promise.resolve();

self.onmessage = (event) => {
  const message = event.data || {};
  const runId = message.runId;
  messageQueue = messageQueue
    .then(() => handleMessage(message))
    .catch((error) => {
      self.postMessage({
        type: "error",
        runId,
        message: error?.message || "Failed to render PDF in worker",
        stack: error?.stack || "",
      });
    });
};
