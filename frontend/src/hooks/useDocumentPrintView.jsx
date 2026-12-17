import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import DocumentPrintService from "@/services/DocumentPrintService";
import {
  buildSingleRecordPreviewPayload,
  buildSummaryPrintPayload,
  getDocumentPrintConfig,
  resolveRecordIdentifier,
} from "@/components/printing/documentPrintPayloads";
import {
  SCM_COLUMN_VISIBILITY_EVENT,
  getScmDefaultTableKey,
  loadVisibleColumnLabels,
} from "@/components/scm/scmColumnVisibility";
import { getDefaultPrintOrientation } from "@/components/printing/resolvePrintOrientation";

export default function useDocumentPrintView(
  documentType,
  { canPrint = false, fetchAllRowsForPrint = null, tableKey = null } = {},
) {
  const location = useLocation();
  const serviceRef = useRef(null);
  const fetchAllRowsRef = useRef(fetchAllRowsForPrint);
  const [showPrintView, setShowPrintView] = useState(false);
  const [printLoading, setPrintLoading] = useState(false);
  const [printRowsLoading, setPrintRowsLoading] = useState(false);
  const [printRows, setPrintRows] = useState([]);
  const [printFetchProgress, setPrintFetchProgress] = useState(null);
  const [generatedPrintRecord, setGeneratedPrintRecord] = useState(null);
  const [singlePreviewOpen, setSinglePreviewOpen] = useState(false);
  const [singlePreviewLoading, setSinglePreviewLoading] = useState(false);
  const [singlePreviewSource, setSinglePreviewSource] = useState(null);
  const [singlePreviewRecord, setSinglePreviewRecord] = useState(null);

  fetchAllRowsRef.current = fetchAllRowsForPrint;

  if (!serviceRef.current) {
    serviceRef.current = new DocumentPrintService();
  }

  const printService = serviceRef.current;
  const config = useMemo(
    () => getDocumentPrintConfig(documentType),
    [documentType],
  );
  const defaultPrintOrientation = useMemo(
    () => getDefaultPrintOrientation(config),
    [config],
  );
  const [printOrientation, setPrintOrientation] = useState(defaultPrintOrientation);
  const resolvedTableKey = useMemo(
    () => tableKey || getScmDefaultTableKey(location.pathname),
    [tableKey, location.pathname],
  );
  const [visibleColumnLabels, setVisibleColumnLabels] = useState(() =>
    loadVisibleColumnLabels(resolvedTableKey),
  );

  useEffect(() => {
    setVisibleColumnLabels(loadVisibleColumnLabels(resolvedTableKey));
  }, [resolvedTableKey]);

  useEffect(() => {
    const handleColumnVisibilityChange = (event) => {
      if (event?.detail?.tableKey !== resolvedTableKey) {
        return;
      }

      setVisibleColumnLabels(
        Array.isArray(event.detail.visibleColumnLabels)
          ? event.detail.visibleColumnLabels
          : [],
      );
    };

    window.addEventListener(
      SCM_COLUMN_VISIBILITY_EVENT,
      handleColumnVisibilityChange,
    );

    return () => {
      window.removeEventListener(
        SCM_COLUMN_VISIBILITY_EVENT,
        handleColumnVisibilityChange,
      );
    };
  }, [resolvedTableKey]);

  useEffect(() => {
    setPrintOrientation(defaultPrintOrientation);
  }, [defaultPrintOrientation, documentType]);

  const closeSummaryView = useCallback(() => {
    setShowPrintView(false);
    setGeneratedPrintRecord(null);
    setPrintRows([]);
    setPrintOrientation(defaultPrintOrientation);
  }, [defaultPrintOrientation]);

  const loadPrintRows = useCallback(async (progressCb) => {
    const fetchAll = fetchAllRowsRef.current;
    if (typeof fetchAll !== "function") {
      return [];
    }

    setPrintRowsLoading(true);
    setPrintFetchProgress({ loaded: 0, page: 1, lastPage: 1 });
    setPrintRows([]);

    try {
      const result = await fetchAll((info) => {
        setPrintFetchProgress(info);
        if (typeof progressCb === "function") progressCb(info);
      });
      const rows = Array.isArray(result)
        ? result
        : Array.isArray(result?.rows)
          ? result.rows
          : [];

      setPrintRows(rows);

      if (result?.truncated) {
        toast.warn(
          `Print preview is capped at ${rows.length.toLocaleString()} rows. Narrow filters to print a smaller set.`,
        );
      }

      if (!rows.length) {
        toast.info("No rows matched the current filters for printing.");
      }

      return rows;
    } catch (error) {
      setPrintRows([]);
      toast.error(
        printService.getErrorMessage(error, "Failed to load rows for printing"),
      );
      return [];
    } finally {
      setPrintRowsLoading(false);
      setPrintFetchProgress(null);
    }
  }, [printService]);

  const toggleSummaryView = useCallback(async () => {
    if (!canPrint) {
      return;
    }

    if (showPrintView) {
      closeSummaryView();
      return;
    }

    setGeneratedPrintRecord(null);
    setShowPrintView(true);

    if (typeof fetchAllRowsRef.current === "function") {
      await loadPrintRows();
    }
  }, [canPrint, closeSummaryView, loadPrintRows, showPrintView]);

  const generateSummaryBarcode = useCallback(
    async (records = [], options = {}) => {
      if (!canPrint) {
        return null;
      }

      if (!config) {
        toast.error("Print configuration is missing for this document type.");
        return null;
      }

      const resolvedRecords =
        Array.isArray(records) && records.length
          ? records
          : printRows;

      if (!resolvedRecords.length) {
        toast.error(
          `There are no rows to generate for ${config.documentLabel.toLowerCase()}.`,
        );
        return null;
      }

      setPrintLoading(true);

      try {
        const printRecord = await printService.createPrintRecord(
          buildSummaryPrintPayload(documentType, resolvedRecords, {
            ...options,
            visibleColumnLabels,
          }),
        );
        setGeneratedPrintRecord(printRecord);
        toast.success(
          `Generated one verification barcode for ${config.documentLabel.toLowerCase()}.`,
        );
        return printRecord;
      } catch (error) {
        setGeneratedPrintRecord(null);
        toast.error(
          printService.getErrorMessage(
            error,
            `Failed to generate the ${config.documentLabel.toLowerCase()} barcode`,
          ),
        );
        return null;
      } finally {
        setPrintLoading(false);
      }
    },
    [canPrint, config, documentType, printRows, printService, visibleColumnLabels],
  );

  const closeSinglePreview = useCallback(() => {
    setSinglePreviewOpen(false);
    setSinglePreviewLoading(false);
    setSinglePreviewSource(null);
    setSinglePreviewRecord(null);
  }, []);

  const openSinglePreview = useCallback(
    async (record, options = {}) => {
      if (!canPrint || !record) {
        return;
      }

      if (!config) {
        toast.error("Print configuration is missing for this document type.");
        return;
      }

      setSinglePreviewSource(record);
      setSinglePreviewRecord(null);
      setSinglePreviewLoading(true);
      setSinglePreviewOpen(true);

      try {
        const previewRecord = await printService.createTransientPreview(
          buildSingleRecordPreviewPayload(documentType, record, {
            visibleColumnLabels,
            ...options,
          }),
        );
        setSinglePreviewRecord(previewRecord);
      } catch (error) {
        closeSinglePreview();
        toast.error(
          printService.getErrorMessage(
            error,
            `Failed to load the ${config.documentLabel.toLowerCase()} preview`,
          ),
        );
      } finally {
        setSinglePreviewLoading(false);
      }
    },
    [
      canPrint,
      closeSinglePreview,
      config,
      documentType,
      printService,
      visibleColumnLabels,
    ],
  );

  const renderIdentifierButton = useCallback(
    (
      record,
      className = "font-semibold text-emerald-700 hover:text-emerald-900 hover:underline",
    ) => {
      const identifier = resolveRecordIdentifier(documentType, record);

      if (!canPrint) {
        return <span className={className}>{identifier}</span>;
      }

      return (
        <button
          type="button"
          className={className}
          onClick={(event) => {
            event.stopPropagation();
            openSinglePreview(record);
          }}
        >
          {identifier}
        </button>
      );
    },
    [canPrint, documentType, openSinglePreview],
  );

  return {
    config,
    showPrintView,
    printOrientation,
    setPrintOrientation,
    printLoading,
    printRowsLoading,
    printRows,
    loadPrintRows,
    generatedPrintRecord,
    singlePreviewOpen,
    singlePreviewLoading,
    singlePreviewSource,
    singlePreviewRecord,
    visibleColumnLabels,
    printFetchProgress,
    setShowPrintView,
    closeSummaryView,
    toggleSummaryView,
    generateSummaryBarcode,
    openSinglePreview,
    closeSinglePreview,
    renderIdentifierButton,
  };
}
