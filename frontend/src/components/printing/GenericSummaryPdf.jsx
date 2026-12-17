import React, { useMemo } from "react";
import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import PdfVerificationSeal from "@/components/printing/PdfVerificationSeal";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { filterPdfColumns } from "@/components/printing/pdfVisibility";
import resolvePrintOrientation from "@/components/printing/resolvePrintOrientation";

// react-pdf hyphenates long words to force-fit narrow columns by default
// (e.g. "approved" -> "ap-\nproved"). With many narrow columns that reads as
// broken/overlapping text, so we turn it off and let words wrap whole.
Font.registerHyphenationCallback((word) => [word]);

const styles = StyleSheet.create({
  page: {
    paddingTop: 22,
    paddingBottom: 24,
    paddingHorizontal: 22,
    fontFamily: "NotoSansBengali",
    fontSize: 8.5,
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  letterhead: {
    marginBottom: 4,
  },
  companyName: {
    fontSize: 17,
    fontWeight: "bold",
    textAlign: "center",
  },
  companyMeta: {
    marginTop: 2,
    fontSize: 9,
    textAlign: "center",
  },
  titleRow: {
    marginTop: 14,
    marginBottom: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  titleWrap: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: "bold",
  },
  subtitle: {
    marginTop: 3,
    fontSize: 8.5,
    color: "#475569",
  },
  summaryStats: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  summaryStatCard: {
    minWidth: 120,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: "#f8fafc",
  },
  summaryStatLabel: {
    fontSize: 7,
    color: "#64748b",
    textTransform: "uppercase",
  },
  summaryStatValue: {
    marginTop: 3,
    fontSize: 9,
    fontWeight: "bold",
    color: "#0f172a",
  },
  filtersBox: {
    minWidth: 160,
    maxWidth: 260,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: "#f8fafc",
  },
  filtersBoxTitle: {
    fontSize: 7,
    fontWeight: "bold",
    color: "#64748b",
    textTransform: "uppercase",
    marginBottom: 3,
  },
  filterLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 1.5,
  },
  filterLineLabel: {
    fontSize: 7,
    fontWeight: "bold",
    color: "#334155",
  },
  filterLineValue: {
    fontSize: 7,
    color: "#0f172a",
    marginLeft: 6,
    textAlign: "right",
  },
  filtersEmptyText: {
    fontSize: 7,
    color: "#94a3b8",
  },
  table: {
    display: "table",
    width: "auto",
    marginTop: 12,
  },
  // The left border used to live on the outer `table` container. When
  // react-pdf splits the table across a page break, it lays out the
  // container's box for the full height it originally reserved on that
  // page, so the border kept drawing a stray vertical line down into the
  // blank space after the last actual row (the "mark" at every page end).
  // Putting the border on each row instead means it can only ever be as
  // tall as that row's real content.
  row: {
    flexDirection: "row",
    borderStyle: "solid",
    borderLeftWidth: 1,
    borderColor: "#0f172a",
  },
  headerRow: {
    backgroundColor: "#e2e8f0",
    borderStyle: "solid",
    borderTopWidth: 1,
    borderTopColor: "#0f172a",
  },
  cell: {
    borderStyle: "solid",
    borderColor: "#0f172a",
    borderRightWidth: 1,
    borderBottomWidth: 1,
    paddingHorizontal: 4,
    paddingVertical: 4,
    justifyContent: "center",
    // Without this, a single word too wide for its column (e.g. "approved",
    // "Measurement") has nowhere to break since hyphenation is disabled
    // below, so react-pdf lets it overflow the cell box and bleed into the
    // neighboring column instead of wrapping. Clipping here is a safety net
    // for whatever content still doesn't fit after column widths are tuned.
    overflow: "hidden",
  },
  headerCellText: {
    fontSize: 7.5,
    fontWeight: "bold",
  },
  bodyCellText: {
    fontSize: 7.5,
    lineHeight: 1.35,
  },
  // Opt-in last grid row (config.summaryRowLabel + per-column `total`).
  // Tinted like the header row so it bookends the table, with a heavier
  // top rule separating it from the data rows.
  summaryRow: {
    backgroundColor: "#e2e8f0",
    borderStyle: "solid",
    borderTopWidth: 2,
    borderTopColor: "#0f172a",
  },
  summaryRowLabelText: {
    fontSize: 8,
    fontWeight: "bold",
    color: "#0f172a",
  },
  summaryRowValueText: {
    fontSize: 8.5,
    fontWeight: "bold",
    color: "#0f172a",
  },
  flagsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    width: "100%",
  },
  flagsGridItem: {
    width: "50%",
    paddingVertical: 0.5,
  },
  flagsGridText: {
    fontSize: 7,
    lineHeight: 1.3,
  },
  cellImage: {
    width: 32,
    height: 32,
    objectFit: "cover",
    borderRadius: 3,
  },
  cellImagePlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 3,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#cbd5e1",
    backgroundColor: "#f1f5f9",
  },
  footer: {
    position: "absolute",
    left: 22,
    right: 22,
    bottom: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: 7,
    color: "#475569",
  },
  signatureRow: {
    marginTop: 28,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 20,
  },
  signatureBox: {
    width: "30%",
    alignItems: "center",
  },
  signatureLine: {
    width: "100%",
    borderTopWidth: 1,
    borderTopColor: "#475569",
    marginBottom: 5,
  },
  signatureLabel: {
    fontSize: 8,
    color: "#334155",
  },
  detailTable: {
    marginLeft: 8,
    marginBottom: 4,
    borderLeftWidth: 2,
    borderLeftColor: "#94a3b8",
    paddingLeft: 6,
  },
  detailRow: {
    flexDirection: "row",
    borderStyle: "solid",
    borderLeftWidth: 0,
    backgroundColor: "#f8fafc",
  },
  detailHeaderRow: {
    backgroundColor: "#e2e8f0",
    borderStyle: "solid",
    borderTopWidth: 1,
    borderTopColor: "#94a3b8",
  },
  detailCell: {
    borderStyle: "solid",
    borderColor: "#94a3b8",
    borderRightWidth: 1,
    borderBottomWidth: 1,
    paddingHorizontal: 3,
    paddingVertical: 3,
    justifyContent: "center",
    overflow: "hidden",
  },
  detailHeaderCellText: {
    fontSize: 7,
    fontWeight: "bold",
  },
  detailBodyCellText: {
    fontSize: 7,
    lineHeight: 1.3,
  },
});

function getValueByPath(record = {}, path = "") {
  return String(path || "")
    .split(".")
    .filter(Boolean)
    .reduce((value, key) => (value == null ? value : value[key]), record);
}

function normalizeValue(value) {
  if (value == null || value === "") {
    return "-";
  }

  if (Array.isArray(value)) {
    return value.length ? value.map((item) => normalizeValue(item)).join("\n") : "-";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "-";
  }

  if (typeof value === "object") {
    if (typeof value.label === "string") {
      return value.label;
    }

    if (typeof value.name === "string") {
      return value.name;
    }

    return JSON.stringify(value);
  }

  return String(value);
}

function resolveCellValue(column, row, rowIndex) {
  if (typeof column.value === "function") {
    return normalizeValue(column.value(row, rowIndex));
  }

  if (typeof column.value === "string") {
    return normalizeValue(getValueByPath(row, column.value));
  }

  return "-";
}

function resolveImageSrc(column, row, rowIndex) {
  const raw =
    typeof column.value === "function"
      ? column.value(row, rowIndex)
      : typeof column.value === "string"
        ? getValueByPath(row, column.value)
        : null;

  const value = Array.isArray(raw) ? raw.find(Boolean) : raw;

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();

  if (!trimmed || trimmed === "-") {
    return null;
  }

  if (/^(https?:)?\/\//i.test(trimmed) || trimmed.startsWith("data:image")) {
    return trimmed;
  }

  return null;
}

// "flags" columns take an array of { label, value } boolean pairs and lay
// them out as a compact two-column grid inside one cell, instead of eating a
// whole separate table column per boolean field.
function resolveFlagEntries(column, row, rowIndex) {
  const raw = typeof column.value === "function" ? column.value(row, rowIndex) : [];
  const list = Array.isArray(raw) ? raw : [];

  return list.map((entry) => ({
    label: entry?.label ?? "",
    value: entry?.value ? "Yes" : "No",
  }));
}

const FILTER_KEY_LABEL_OVERRIDES = {
  id: "ID",
  uom: "UOM",
  poNo: "PO No",
  grnNo: "GRN No",
  rfqNo: "RFQ No",
  qcNo: "QC No",
  startDate: "Date From",
  endDate: "Date To",
  dateRangeType: "Date Range Type",
};

function formatFilterLabel(key = "") {
  if (FILTER_KEY_LABEL_OVERRIDES[key]) {
    return FILTER_KEY_LABEL_OVERRIDES[key];
  }

  const spaced = String(key || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\bId\b/g, "ID")
    .trim();

  if (!spaced) {
    return "Filter";
  }

  return spaced
    .split(" ")
    .filter(Boolean)
    .map((word) => (word === word.toUpperCase() ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}

function isEmptyFilterValue(value) {
  if (value === null || value === undefined) {
    return true;
  }

  if (typeof value === "string") {
    return value.trim() === "";
  }

  if (Array.isArray(value)) {
    return value.length === 0;
  }

  if (typeof value === "object") {
    return Object.keys(value).length === 0;
  }

  return false;
}

function formatFilterValue(value) {
  if (Array.isArray(value)) {
    return value.map((item) => formatFilterValue(item)).join(", ");
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (typeof value === "object") {
    if (typeof value.label === "string") {
      return value.label;
    }

    if (typeof value.name === "string") {
      return value.name;
    }

    return JSON.stringify(value);
  }

  const stringValue = String(value).trim();

  if (/^\d{4}-\d{2}-\d{2}/.test(stringValue)) {
    const parsed = dayjs(stringValue);
    if (parsed.isValid()) {
      return parsed.format("DD MMM, YYYY");
    }
  }

  return stringValue;
}

function resolveAppliedFilters(searchParams = {}) {
  return Object.entries(searchParams || {})
    .filter(([, value]) => !isEmptyFilterValue(value))
    .map(([key, value]) => ({
      key,
      label: formatFilterLabel(key),
      value: formatFilterValue(value),
    }));
}

// Builds the cells for the opt-in summary ("totals") row rendered as the
// last row of the grid. Consecutive columns without a `total` merge into a
// single cell (the run before the first total column carries the right-aligned
// row label), each `total` column keeps its own cell so its value lines up
// under its header, and the trailing run stays as an empty bordered cell so
// the grid's right edge remains intact.
function buildSummaryRowCells(columns = [], label = "") {
  const cells = [];
  let runColumns = [];
  let runWidth = 0;

  const flushRun = () => {
    if (!runColumns.length) {
      return;
    }

    const isLeadingRun = !cells.some((cell) => cell.column);

    cells.push({
      flex: runWidth,
      label: isLeadingRun ? label : "",
      align: isLeadingRun ? "flex-end" : "flex-start",
    });
    runColumns = [];
    runWidth = 0;
  };

  columns.forEach((column) => {
    if (typeof column?.total === "function") {
      flushRun();
      cells.push({ column });
      return;
    }

    runColumns.push(column);
    runWidth += column?.width || 1;
  });

  flushRun();

  return cells.some((cell) => cell.column) ? cells : null;
}

// Footer total text for a column (same rules as the summary row below).
function formatTotalValue(column, rows) {
  const total = column.total(rows);
  if (typeof total === "string" && total !== "" && !Number.isFinite(Number(total))) {
    return total;
  }
  return Number.isFinite(Number(total)) ? Number(total).toLocaleString() : "-";
}

// ---------------------------------------------------------------------------
// Auto-fit column widths (opt-in via the `autoFitColumns` prop).
// Hyphenation is disabled above, so a word wider than its cell has nowhere to
// break and gets clipped (batch numbers, 7-digit amounts, user names...). This
// measures the longest unbreakable word of every column from the real data and
// gives each column at least that much room; leftover width is shared by the
// configured `width` weights. If even that does not fit the page (many columns
// in portrait), the font is scaled down a little instead of clipping.
// ---------------------------------------------------------------------------
const HELV_UPPER = [0.667, 0.667, 0.722, 0.722, 0.667, 0.611, 0.778, 0.722, 0.278, 0.5, 0.667, 0.556, 0.833, 0.722, 0.778, 0.667, 0.778, 0.722, 0.667, 0.611, 0.722, 0.667, 0.944, 0.667, 0.667, 0.611];
const HELV_LOWER = [0.556, 0.556, 0.5, 0.556, 0.556, 0.278, 0.556, 0.556, 0.222, 0.222, 0.5, 0.222, 0.833, 0.556, 0.556, 0.556, 0.556, 0.333, 0.5, 0.278, 0.556, 0.5, 0.722, 0.5, 0.5, 0.5];
const HELV_PUNCT = { " ": 0.278, ",": 0.278, ".": 0.278, ":": 0.278, ";": 0.278, "/": 0.278, "|": 0.26, "-": 0.333, "(": 0.333, ")": 0.333, "%": 0.889, "&": 0.667, "#": 0.556, "+": 0.584, "*": 0.389, "'": 0.191, '"': 0.355, _: 0.556, "@": 1.015 };

function glyphEm(ch) {
  const code = ch.charCodeAt(0);
  if (code >= 48 && code <= 57) return 0.556;
  if (code >= 65 && code <= 90) return HELV_UPPER[code - 65];
  if (code >= 97 && code <= 122) return HELV_LOWER[code - 97];
  return HELV_PUNCT[ch] ?? 0.6;
}

// Width (in em) of the longest whitespace-delimited word in a cell text.
function longestWordEm(text) {
  let best = 0;
  String(text ?? "")
    .split(/\s+/)
    .forEach((word) => {
      let em = 0;
      for (const ch of word) em += glyphEm(ch);
      if (em > best) best = em;
    });
  return best;
}

const FIT_BASE_FONT = 7.5;
const FIT_MIN_FONT = 5.5;
const FIT_CELL_PAD = 9; // 4 + 4 padding + 1 border
const FIT_BOLD = 1.1; // bold Helvetica is slightly wider
const FIT_SAFETY = 1.04;
const FIT_FIXED_MIN = { image: 40, flags: 80 };
const PAGE_WIDTHS = { portrait: 595.28, landscape: 841.89 };
const PAGE_SIDE_PADDING = 22;

function fitColumnWidths(columns, rows, orientation, formatCell, formatTotal) {
  if (!columns.length) return null;

  const avail =
    (PAGE_WIDTHS[orientation] || PAGE_WIDTHS.landscape) - PAGE_SIDE_PADDING * 2 - 1;

  // Longest-word width of each column at the base font size.
  const tokens = columns.map((column) => {
    if (FIT_FIXED_MIN[column.type]) return FIT_FIXED_MIN[column.type] - FIT_CELL_PAD;

    let em = longestWordEm(column.label) * FIT_BOLD;
    rows.forEach((row, index) => {
      em = Math.max(em, longestWordEm(formatCell(column, row, index)));
    });
    if (typeof column.total === "function") {
      em = Math.max(em, longestWordEm(formatTotal(column, rows)) * FIT_BOLD);
    }
    return em * FIT_BASE_FONT * FIT_SAFETY;
  });

  const tokenSum = tokens.reduce((a, b) => a + b, 0) || 1;
  const padSum = columns.length * FIT_CELL_PAD;
  const scale = Math.max(
    FIT_MIN_FONT / FIT_BASE_FONT,
    Math.min(1, (avail - padSum) / tokenSum),
  );

  const mins = tokens.map((t) => t * scale + FIT_CELL_PAD);
  const minSum = mins.reduce((a, b) => a + b, 0);
  const weightSum = columns.reduce((a, c) => a + (c.width || 1), 0) || 1;
  const extra = Math.max(0, avail - minSum);

  const widths = mins.map((min, i) =>
    minSum > avail
      ? (min * avail) / minSum // still too wide at the smallest font: shrink evenly
      : min + (extra * (columns[i].width || 1)) / weightSum,
  );

  return {
    fontScale: scale,
    columns: columns.map((column, i) => ({ ...column, width: widths[i] })),
  };
}

function GenericSummaryPdf({
  data = [],
  printRecord = null,
  config = null,
  visibleColumnLabels = [],
  expandedRowIds = [],
  orientation: orientationProp = null,
  filters = {},
  summaryCards = [],
  sealFirstPageOnly: sealFirstPageOnlyProp = null,
  autoFitColumns = false,
}) {
  const snapshot = printRecord?.snapshot || {};
  const rows = Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : (Array.isArray(data) ? data : []);
  const orientation = resolvePrintOrientation(orientationProp, snapshot, config);
  const columns = filterPdfColumns(Array.isArray(config?.printColumns) ? config.printColumns : [], {
    printRecord,
    visibleColumnLabels,
  });
  // Prop wins over config so callers (e.g. the tabbed report print) can force it.
  const sealFirstPageOnly = sealFirstPageOnlyProp ?? config?.sealFirstPageOnly;
  // Opt-in: size columns from the real data so text is never clipped (see fitColumnWidths).
  const fit = autoFitColumns
    ? fitColumnWidths(columns, rows, orientation, resolveCellValue, formatTotalValue)
    : null;
  const tableColumns = fit ? fit.columns : columns;
  const fontStyle = (size) => (fit && fit.fontScale < 1 ? { fontSize: size * fit.fontScale } : null);
  const signatureLabels = config?.signatureLabels || ["Prepared By", "Reviewed By", "Approved By"];
  const generatedDate = snapshot?.generatedDate || dayjs().format("YYYY-MM-DD");
  const pageTitle = snapshot?.reportTitle || config?.reportTitle || config?.documentLabel || "Summary Report";
  const companyName = config?.companyName || "Supply Chain";
  const resolvedSummaryCards = Array.isArray(snapshot?.summaryCards) && snapshot.summaryCards.length
    ? snapshot.summaryCards
    : Array.isArray(summaryCards)
      ? summaryCards
      : [];
  const summaryStats = resolvedSummaryCards.length
    ? resolvedSummaryCards
    : typeof config?.summaryStats === "function"
      ? config.summaryStats(rows)
      : config?.summaryStats || [];
  const summaryStatsPosition = snapshot?.summaryStatsPosition || config?.summaryStatsPosition || "beforeTable";
  const searchParams = snapshot?.searchParams || filters || {};
  const appliedFilters = resolveAppliedFilters(searchParams);
  const summaryRowCells = config?.summaryRowLabel
    ? buildSummaryRowCells(tableColumns, config.summaryRowLabel)
    : null;

  const expandedRowIdSet = useMemo(
    () => new Set((expandedRowIds || []).map((id) => String(id))),
    [expandedRowIds],
  );

  const detailColumns = useMemo(
    () => (Array.isArray(config?.printDetailColumns) ? config.printDetailColumns : []),
    [config?.printDetailColumns],
  );

  const summaryStatsSection = summaryStats.length > 0 && (
    <View style={styles.summaryStats}>
      {summaryStats.map((stat) => (
        <View key={stat.label} style={styles.summaryStatCard}>
          <Text style={styles.summaryStatLabel}>{stat.label}</Text>
          <Text style={styles.summaryStatValue}>{stat.value}</Text>
        </View>
      ))}
    </View>
  );

  return (
    <Document>
      <Page
        key={config?.documentNumberPrefix || "summary"}
        size="A4"
        orientation={orientation}
        style={styles.page}
      >
        {/*
          The table header row and footer below are marked `fixed`, so they
          repeat identically on every physical page react-pdf generates as
          content overflows — this replaces the old manual row-count
          chunking, which guessed a fixed number of rows per page and broke
          whenever real row height (e.g. multi-line cells) didn't match the
          guess, leaving stray blank pages / misplaced footers.

          The letterhead below is intentionally NOT fixed — it should only
          appear once, at the very top of page 1, not repeat on every page.
        */}
        <View style={styles.letterhead}>
          <Text style={styles.companyName}>{companyName}</Text>
          <Text style={styles.companyMeta}>OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.</Text>
          <Text style={styles.companyMeta}>Mobile: 01705463375, 01735-011700, 01763-542551 (Office), 02-9356947</Text>
        </View>

        <PdfVerificationSeal fixed={!sealFirstPageOnly} printRecord={printRecord} />

        {/* One-time report header (title, applied filters, summary stats) — appears once at the top, not repeated on continuation pages. */}
        <View style={styles.titleRow}>
          <View style={styles.titleWrap}>
            <Text style={styles.title}>{pageTitle}</Text>
          </View>

          <View style={styles.filtersBox}>
            <Text style={styles.filtersBoxTitle}>Applied Filters</Text>
            {appliedFilters.length > 0 ? (
              appliedFilters.map((filter) => (
                <View key={filter.key} style={styles.filterLine}>
                  <Text style={styles.filterLineLabel}>{filter.label}:</Text>
                  <Text style={styles.filterLineValue}>{filter.value}</Text>
                </View>
              ))
            ) : (
              <Text style={styles.filtersEmptyText}>No filters applied</Text>
            )}
          </View>
        </View>

        {summaryStatsPosition === "beforeTable" && summaryStatsSection}

        <View style={styles.table}>
          <View fixed style={[styles.row, styles.headerRow]}>
            {tableColumns.map((column) => (
              <View key={column.label} style={[styles.cell, { flex: column.width || 1, alignItems: column.align || "flex-start" }]}>
                <Text style={[styles.headerCellText, fontStyle(7.5)]}>{column.label}</Text>
              </View>
            ))}
          </View>

          {rows.map((row, rowIndex) => {
            const rowId = String(row?.id || `row-${rowIndex}`);
            const showDetails =
              expandedRowIdSet.has(rowId) &&
              detailColumns.length > 0 &&
              Array.isArray(row?.rows) &&
              row.rows.length > 0;

            return (
              <View key={`${row?.id || "row"}-${rowIndex}`}>
                <View style={styles.row} wrap={false}>
                  {tableColumns.map((column) => {
                    if (column.type === "image") {
                      const imageSrc = resolveImageSrc(column, row, rowIndex);

                      return (
                        <View
                          key={column.label}
                          style={[styles.cell, { flex: column.width || 1, alignItems: "center", justifyContent: "center" }]}
                        >
                          {imageSrc ? (
                            <Image src={imageSrc} style={styles.cellImage} />
                          ) : (
                            <View style={styles.cellImagePlaceholder} />
                          )}
                        </View>
                      );
                    }

                    if (column.type === "flags") {
                      const entries = resolveFlagEntries(column, row, rowIndex);

                      return (
                        <View key={column.label} style={[styles.cell, { flex: column.width || 1 }]}>
                          <View style={styles.flagsGrid}>
                            {entries.map((entry) => (
                              <View key={entry.label} style={styles.flagsGridItem}>
                                <Text style={styles.flagsGridText}>{entry.label}: {entry.value}</Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      );
                    }

                    return (
                      <View key={column.label} style={[styles.cell, { flex: column.width || 1, alignItems: column.align || "flex-start" }]}>
                        <Text style={[styles.bodyCellText, fontStyle(7.5)]}>{resolveCellValue(column, row, rowIndex)}</Text>
                      </View>
                    );
                  })}
                </View>

                {showDetails ? (
                  <View style={styles.detailTable}>
                    <View style={[styles.detailRow, styles.detailHeaderRow]}>
                      {detailColumns.map((column) => (
                        <View
                          key={column.label}
                          style={[styles.detailCell, { flex: column.width || 1, alignItems: column.align || "flex-start" }]}
                        >
                          <Text style={styles.detailHeaderCellText}>{column.label}</Text>
                        </View>
                      ))}
                    </View>

                    {row.rows.map((detailRow, detailIndex) => (
                      <View key={`detail-${detailIndex}`} style={styles.detailRow} wrap={false}>
                        {detailColumns.map((column) => {
                          const value =
                            typeof column.value === "function"
                              ? column.value(detailRow, detailIndex)
                              : resolveCellValue(column, detailRow, detailIndex);

                          return (
                            <View
                              key={column.label}
                              style={[styles.detailCell, { flex: column.width || 1, alignItems: column.align || "flex-start" }]}
                            >
                              <Text style={styles.detailBodyCellText}>{value}</Text>
                            </View>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}

          {summaryRowCells && (
            <View style={[styles.row, styles.summaryRow]} wrap={false}>
              {summaryRowCells.map((cell, cellIndex) => {
                if (cell.column) {
                  const total = cell.column.total(rows);
                  // Merged columns return a ready-made multi-line string.
                  const displayValue =
                    typeof total === "string" && total !== "" && !Number.isFinite(Number(total))
                      ? total
                      : Number.isFinite(Number(total))
                        ? Number(total).toLocaleString()
                        : "-";

                  return (
                    <View
                      key={`summary-${cellIndex}`}
                      style={[styles.cell, { flex: cell.column.width || 1, alignItems: cell.column.align || "flex-start" }]}
                    >
                      <Text style={[styles.summaryRowValueText, fontStyle(8.5)]}>{displayValue}</Text>
                    </View>
                  );
                }

                return (
                  <View
                    key={`summary-${cellIndex}`}
                    style={[styles.cell, { flex: cell.flex, alignItems: cell.align }]}
                  >
                    {cell.label ? <Text style={[styles.summaryRowLabelText, fontStyle(8)]}>{cell.label}</Text> : null}
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {summaryStatsPosition === "afterTable" && summaryStatsSection}

        {/* Appears once, right after the last row — naturally lands on whichever page that is. */}
        <View style={styles.signatureRow} wrap={false}>
          {signatureLabels.map((label) => (
            <View key={label} style={styles.signatureBox}>
              <View style={styles.signatureLine} />
              <Text style={styles.signatureLabel}>{label}</Text>
            </View>
          ))}
        </View>

        <PdfPrintAuditFooter
          fixed
          printRecord={printRecord}
          leftText={config?.footerNote || "SCM integrated document print verification"}
        />
      </Page>
    </Document>
  );
}

export default GenericSummaryPdf;