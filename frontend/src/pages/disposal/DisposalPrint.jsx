import React from "react";
import {
  Image,
  Document,
  Page,
  Text,
  View,
  StyleSheet,
} from "@react-pdf/renderer";
import dayjs from "dayjs";
import resolvePrintOrientation from "@/components/printing/resolvePrintOrientation";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import {
  formatPrintTimestamp,
  resolvePrintTimestamps,
} from "@/components/printing/printTimestamps";
import logo from "../../assets/images/logo/scm-logo.png";

const styles = StyleSheet.create({
  page: {
    paddingTop: 20,
    paddingBottom: 30,
    paddingHorizontal: 20,
    fontSize: 8.5,
    fontFamily: "NotoSansBengali",
    color: "#03010e",
    backgroundColor: "#ffffff",
  },
  headerBand: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  logoContainer: {
    width: 48,
    height: 48,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  logo: {
    width: 48,
    height: 48,
    objectFit: "contain",
  },
  companyInfoWrap: {
    flex: 1,
    paddingHorizontal: 8,
  },
  barcodeCol: {
    width: 128,
    alignItems: "flex-end",
    flexShrink: 0,
  },
  companyName: {
    fontSize: 14,
    fontWeight: "bold",
    textAlign: "center",
  },
  companyMeta: {
    marginTop: 2,
    fontSize: 7.5,
    color: "#03010e",
    textAlign: "center",
  },
  fallbackText: {
    fontSize: 7,
    color: "#64748b",
  },
  reportHeader: {
    marginTop: 6,
    marginBottom: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  reportTitleWrap: {
    flex: 1,
  },
  reportTitle: {
    fontSize: 15,
    fontWeight: "bold",
    textAlign: "center",
  },
  continuationHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  continuationTitle: {
    fontSize: 9.5,
    fontWeight: "bold",
    color: "#0f172a",
  },
  continuationMeta: {
    fontSize: 7.5,
    color: "#64748b",
  },
  filterPanel: {
    marginTop: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#f8fafc",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  filterPanelLabel: {
    fontSize: 6.8,
    fontWeight: "bold",
    color: "#64748b",
    letterSpacing: 0.4,
  },
  filterChipsRow: {
    marginTop: 6,
    flexDirection: "row",
    flexWrap: "wrap",
  },
  filterChip: {
    borderWidth: 1,
    borderColor: "#93c5fd",
    backgroundColor: "#dbeafe",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 6,
    marginBottom: 4,
  },
  filterChipText: {
    fontSize: 7.2,
    fontWeight: "bold",
    color: "#1d4ed8",
  },
  noFilterText: {
    marginTop: 6,
    fontSize: 7.5,
    color: "#64748b",
  },
  tableWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    overflow: "hidden",
    backgroundColor: "#ffffff",
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#0f172a",
  },
  headerCell: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: "#334155",
  },
  headerCellLast: {
    borderRightWidth: 0,
  },
  headerCellText: {
    fontSize: 7.8,
    fontWeight: "bold",
    color: "#ffffff",
  },
  disposalRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  disposalRowAlt: {
    backgroundColor: "#f8fafc",
  },
  cell: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  cellLast: {
    borderRightWidth: 0,
  },
  disposalCode: {
    fontSize: 9.5,
    fontWeight: "bold",
    color: "#03010e",
  },
  bodyText: {
    marginTop: 3,
    fontSize: 7.5,
    color: "#03010e",
  },
  bodySubText: {
    marginTop: 2,
    fontSize: 6.8,
    color: "#64748b",
  },
  pill: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 5,
  },
  pillText: {
    fontSize: 6.7,
    fontWeight: "bold",
  },
  itemLine: {
    flexDirection: "row",
    alignItems: "flex-start",
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
    paddingVertical: 2.5,
    // Fixed height so page-fit math holds: a wrapped name is clipped, never taller.
    height: 16,
    overflow: "hidden",
  },
  itemHeadLine: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#cbd5e1",
    paddingBottom: 2,
    height: 12,
    overflow: "hidden",
  },
  itemHeadText: {
    fontSize: 5.8,
    fontWeight: "bold",
    color: "#64748b",
  },
  itemCellText: {
    fontSize: 6.6,
    color: "#0f172a",
    paddingRight: 3,
  },
  itemCellRight: {
    fontSize: 6.6,
    color: "#0f172a",
    textAlign: "right",
    paddingRight: 3,
  },
  itemLineLast: {
    borderBottomWidth: 0,
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  itemName: {
    flex: 1,
    fontSize: 7.3,
    fontWeight: "bold",
    color: "#0f172a",
    paddingRight: 6,
  },
  itemQty: {
    fontSize: 7,
    fontWeight: "bold",
    textAlign: "right",
  },
  itemMeta: {
    marginTop: 2,
    fontSize: 6.5,
    color: "#64748b",
  },
  totalValue: {
    marginTop: 4,
    fontSize: 10.5,
    fontWeight: "bold",
    color: "#03010e",
  },
  totalsBar: {
    marginTop: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#f8fafc",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  totalsAmount: {
    fontSize: 11,
    fontWeight: "bold",
  },
  signatureRow: {
    marginTop: 30,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  signatureBox: {
    width: 175,
    alignItems: "center",
  },
  signatureLine: {
    width: "100%",
    borderTopWidth: 1,
    borderTopColor: "#03010e",
    marginBottom: 5,
  },
  signatureText: {
    fontSize: 8,
    fontWeight: "bold",
  },
  signatureSubText: {
    fontSize: 7,
    color: "#64748b",
  },
  emptyState: {
    paddingVertical: 30,
    textAlign: "center",
    color: "#64748b",
  },
  totalsBreakdownWrap: {
    marginTop: 10,
    alignSelf: "flex-end",
    width: 240,
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  totalsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  totalsRowLast: {
    borderBottomWidth: 0,
  },
  totalsLabel: {
    fontSize: 8,
    color: "#03010e",
  },
  totalsValue: {
    fontSize: 8,
    fontWeight: "bold",
  },
  totalsHighlight: {
    backgroundColor: "#eef2ff",
  },
});

// ---- Page layout -----------------------------------------------------------
// react-pdf cannot split a `wrap={false}` row that is taller than a page (it
// draws it over itself). A disposal can have 100+ lines, so rows are split
// into segments that each fit the space left on the page.
const ITEM_H = 16; // one compact item line
const ITEM_HEAD_H = 12; // tiny column-label line above the item lines
const CELL_PAD = 16; // vertical padding of a table cell
const TOTALS_H = 190; // totals + grand total + signatures on the last page

function getSectorNames(row = {}) {
  const names = Array.isArray(row?.sectorNames)
    ? row.sectorNames.filter(Boolean)
    : [];
  if (names.length) return names;
  const single = row?.sectorName || row?.sector?.name;
  return single ? [single] : [];
}

function clipText(value, max) {
  const text = String(value ?? "");
  return max > 1 && text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function formatNum(value) {
  return Number(value || 0).toLocaleString();
}

function getItemSector(item = {}) {
  return item?.sectorName || item?.sector?.name || "";
}

function buildPages(rows = [], isLandscape = true) {
  const firstAvail = isLandscape ? 330 : 578;
  const nextAvail = isLandscape ? 490 : 738;
  const pages = [{ segments: [], used: 0 }];
  const current = () => pages[pages.length - 1];
  const avail = () => (pages.length === 1 ? firstAvail : nextAvail);
  const newPage = () => pages.push({ segments: [], used: 0 });

  rows.forEach((row, rowIndex) => {
    const items = getItems(row);
    const leftFirstH = 125 + (Math.max(1, getSectorNames(row).length) - 1) * 11;
    let offset = 0;
    let first = true;

    do {
      const leftH = first ? leftFirstH : 28;
      let budget = avail() - current().used;
      const remaining = items.length - offset;
      const minNeeded = Math.max(
        leftH,
        remaining
          ? CELL_PAD + ITEM_HEAD_H + ITEM_H * Math.min(remaining, 2)
          : 40,
      );

      if (current().used > 0 && budget < minNeeded) {
        newPage();
        budget = avail();
      }

      const maxItems = Math.max(
        1,
        Math.floor((budget - CELL_PAD - ITEM_HEAD_H) / ITEM_H),
      );
      const take = items.slice(offset, offset + maxItems);
      const segH = Math.max(
        leftH,
        take.length ? CELL_PAD + ITEM_HEAD_H + take.length * ITEM_H : 40,
      );

      offset += take.length;
      current().segments.push({
        row,
        rowIndex,
        items: take,
        first,
        last: offset >= items.length,
      });
      current().used += segH;
      first = false;

      if (offset < items.length) newPage();
    } while (offset < items.length);
  });

  // Keep room for totals + signatures; otherwise they get their own page.
  if (rows.length && current().used > avail() - TOTALS_H) newPage();

  return pages;
}

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) {
    return "-";
  }

  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatMoney(value) {
  return `Tk ${Number(value || 0).toLocaleString()}`;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "-";
  }

  return text
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getItems(row = {}) {
  return Array.isArray(row?.items) ? row.items : [];
}

function getItemCount(row = {}) {
  const loadedCount = getItems(row).length;
  return Number(row?.itemsCount ?? row?.totalItems ?? loadedCount ?? 0);
}

function getItemName(item = {}) {
  return (
    item?.productName || item?.product?.productName || item?.name || "Product"
  );
}

function getItemQtyLabel(item = {}) {
  const quantity = Number(item?.quantity || 0).toLocaleString();
  const uom = item?.uom || item?.product?.unit?.name || "";
  return `${quantity} ${uom}`.trim();
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "completed":
    case "approved":
      return {
        backgroundColor: "#dcfce7",
        borderColor: "#86efac",
        color: "#166534",
      };
    case "pending_approval":
    case "in_progress":
      return {
        backgroundColor: "#dbeafe",
        borderColor: "#93c5fd",
        color: "#1d4ed8",
      };
    case "cancelled":
    case "rejected":
      return {
        backgroundColor: "#fee2e2",
        borderColor: "#fca5a5",
        color: "#b91c1c",
      };
    default:
      return {
        backgroundColor: "#f1f5f9",
        borderColor: "#cbd5e1",
        color: "#475569",
      };
  }
}

function getFilterEntries(filters = {}) {
  const entries = [];

  if (filters.search) {
    entries.push(`Search: ${filters.search}`);
  }
  if (filters.status) {
    entries.push(`Status: ${humanize(filters.status)}`);
  }
  if (filters.disposalMethod) {
    entries.push(`Method: ${humanize(filters.disposalMethod)}`);
  }
  if (filters.sectorId) {
    entries.push("Sector");
  }
  if (filters.categoryId) {
    entries.push("Category");
  }
  if (filters.subCategoryId) {
    entries.push("SubCategory");
  }
  if (filters.childCategoryId) {
    entries.push("Child Category");
  }
  if (filters.productId) {
    entries.push("Product");
  }
  if (filters.startDate || filters.endDate) {
    entries.push(
      `Date: ${filters.startDate || "..."} → ${filters.endDate || "..."}`,
    );
  }

  return entries;
}

function DisposalPrint({
  data = [],
  printRecord = null,
  config = null,
  filters = {},
  orientation: orientationProp = null,
}) {
  const snapshot = printRecord?.snapshot || {};
  const orientation = resolvePrintOrientation(
    orientationProp,
    snapshot,
    config,
    "landscape",
  );
  const isLandscape = orientation === "landscape";
  const columnWidths = isLandscape
    ? [1.2, 1.0, 0.95, 3.4, 0.75]
    : [1.05, 0.9, 0.85, 2.4, 0.7];

  const rows =
    Array.isArray(snapshot?.rows) && snapshot.rows.length
      ? snapshot.rows
      : data;
  const pagePlan = buildPages(rows, isLandscape);

  const totalOriginal = rows.reduce(
    (sum, row) => sum + Number(row?.originalValue || 0),
    0,
  );
  const totalRecovery = rows.reduce(
    (sum, row) => sum + Number(row?.recoveryValue || 0),
    0,
  );
  const totalLoss = totalOriginal - totalRecovery;
  const totalItemsCount = rows.reduce((sum, row) => sum + getItemCount(row), 0);

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle || config?.reportTitle || "Disposal Summary Report";
  const preparedBy =
    printRecord?.createdBy?.name ||
    rows[0]?.createdByName ||
    rows[0]?.creator?.name ||
    "N/A";
  const reviewedBy =
    printRecord?.submittedBy?.name ||
    rows[0]?.submittedByName ||
    rows[0]?.submitter?.name ||
    "N/A";
  const approvedBy =
    printRecord?.approvedBy?.name ||
    rows[0]?.approvedByName ||
    rows[0]?.completedByName ||
    "N/A";
  const filterEntries = getFilterEntries(filters);

  return (
    <Document>
      {pagePlan.map((page, pageIndex) => {
        const isLastPage = pageIndex === pagePlan.length - 1;
        const pageSegments = page.segments;

        return (
          <Page
            key={`disposal-summary-${pageIndex}`}
            size="A4"
            orientation={orientation}
            style={styles.page}
          >
            {pageIndex === 0 ? (
              <>
                <View style={styles.headerBand}>
                  <View style={styles.logoContainer}>
                    {logo ? (
                      <Image src={logo} style={styles.logo} />
                    ) : (
                      <Text style={styles.fallbackText}>SCM LOGO</Text>
                    )}
                  </View>
                  <View style={styles.companyInfoWrap}>
                    <Text style={styles.companyName}>{companyName}</Text>
                    <Text style={styles.companyMeta}>
                      OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor,
                      Maghbazar, Dhaka-1217.
                    </Text>
                    <Text style={styles.companyMeta}>
                      Mobile: 01705463375, 01735-011700, 01763-542551 (Office),
                      02-9356947
                    </Text>
                  </View>
                  {printRecord?.verificationCode ? (
                    <View style={styles.barcodeCol}>
                      <FakeBarcode
                        value={
                          printRecord?.barcodeValue ||
                          printRecord?.verificationCode ||
                          "—"
                        }
                        w={120}
                        h={14}
                        align="right"
                        codeFontSize={6}
                        codeLetterSpacing={0.25}
                        codeMaxWidth={120}
                        wrap={false}
                      />
                    </View>
                  ) : null}
                </View>

                <View style={styles.reportHeader}>
                  <View style={styles.reportTitleWrap}>
                    <Text style={styles.reportTitle}>{reportTitle}</Text>
                  </View>
                </View>

                <View style={styles.filterPanel}>
                  <Text style={styles.filterPanelLabel}>
                    FILTERS APPLIED FOR THIS PRINT
                  </Text>
                  {filterEntries.length ? (
                    <View style={styles.filterChipsRow}>
                      {filterEntries.map((entry) => (
                        <View key={entry} style={styles.filterChip}>
                          <Text style={styles.filterChipText}>{entry}</Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.noFilterText}>
                      No filters applied — showing all records.
                    </Text>
                  )}
                </View>
              </>
            ) : (
              <View style={styles.continuationHeader}>
                <Text style={styles.continuationTitle}>{reportTitle}</Text>
                <Text style={styles.continuationMeta}>
                  Page {pageIndex + 1} of {pagePlan.length}
                </Text>
              </View>
            )}

            {pageSegments.length > 0 || pageIndex === 0 ? (
              <View style={styles.tableWrap}>
                <View style={styles.tableHeader}>
                  {[
                    "Disposal Snapshot",
                    "Recipient / Method",
                    "Values",
                    "Associated Items",
                    "Status",
                  ].map((label, index) => (
                    <View
                      key={label}
                      style={[
                        styles.headerCell,
                        { flex: columnWidths[index] },
                        index === 4 ? styles.headerCellLast : null,
                      ]}
                    >
                      <Text style={styles.headerCellText}>{label}</Text>
                    </View>
                  ))}
                </View>

                {pageSegments.length > 0 ? (
                  pageSegments.map((segment, segmentIndex) => {
                    const { row, rowIndex, items: segItems, first } = segment;
                    const allItems = getItems(row);
                    const statusPalette = getStatusPalette(row?.status);
                    const originalValue = Number(row?.originalValue || 0);
                    const recoveryValue = Number(row?.recoveryValue || 0);
                    const profitLoss = recoveryValue - originalValue;
                    const sectorNames = getSectorNames(row);
                    const showItemSector =
                      new Set(
                        allItems
                          .map((item) => getItemSector(item))
                          .filter(Boolean),
                      ).size > 1;
                    const distinctProducts = new Set(
                      allItems.map(
                        (item) => item?.productId || getItemName(item),
                      ),
                    ).size;
                    const { createdAt, updatedAt } =
                      resolvePrintTimestamps(row);
                    const code = row?.code || row?.disposalNo || "-";

                    // Item-line columns (flex). Batch is dropped in portrait to keep names readable.
                    const showBatch = isLandscape;
                    const lineCols = [
                      { key: "name", label: "Product", flex: 3 },
                      ...(showItemSector
                        ? [{ key: "sector", label: "Sector", flex: 1.4 }]
                        : []),
                      { key: "qty", label: "Qty", flex: 1.1, right: true },
                      { key: "book", label: "Book Tk", flex: 1, right: true },
                      { key: "rec", label: "Rec. Tk", flex: 1, right: true },
                      ...(showBatch
                        ? [{ key: "batch", label: "Batch", flex: 1.3 }]
                        : []),
                    ];
                    // Characters that fit one line of each column (so nothing wraps).
                    const pageW = (isLandscape ? 842 : 595) - 40;
                    const flexSum = columnWidths.reduce((sum, w) => sum + w, 0);
                    const itemsW = (pageW * columnWidths[3]) / flexSum - 16;
                    const colFlexSum = lineCols.reduce(
                      (sum, col) => sum + col.flex,
                      0,
                    );
                    const maxChars = (col) =>
                      Math.max(
                        4,
                        Math.floor(
                          ((itemsW * col.flex) / colFlexSum - 4) /
                            (col.key === "name" ? 3.9 : 3.5),
                        ),
                      );
                    const lineValue = (item, col) => {
                      switch (col.key) {
                        case "name":
                          return clipText(getItemName(item), maxChars(col));
                        case "sector":
                          return clipText(
                            getItemSector(item) || "-",
                            maxChars(col),
                          );
                        case "qty":
                          return clipText(getItemQtyLabel(item), maxChars(col));
                        case "book":
                          return formatNum(item?.bookValue);
                        case "rec":
                          return formatNum(item?.recoveryValue);
                        default:
                          return clipText(item?.batchNo || "-", maxChars(col));
                      }
                    };

                    return (
                      <View
                        key={`${row?.id || row?.code || "disposal"}-${rowIndex}-${segmentIndex}`}
                        style={[
                          styles.disposalRow,
                          rowIndex % 2 === 1 ? styles.disposalRowAlt : null,
                        ]}
                      >
                        <View style={[styles.cell, { flex: columnWidths[0] }]}>
                          <Text style={styles.disposalCode}>
                            {rowIndex + 1}. {code}
                          </Text>
                          {first ? (
                            <>
                              {sectorNames.length ? (
                                sectorNames.map((name) => (
                                  <Text key={name} style={styles.bodyText}>
                                    {name}
                                  </Text>
                                ))
                              ) : (
                                <Text style={styles.bodyText}>No sector</Text>
                              )}
                              <Text style={styles.bodySubText}>
                                Date: {formatDate(row?.disposalDate)}
                              </Text>
                              <Text style={styles.bodySubText}>
                                {distinctProducts} product(s),{" "}
                                {getItemCount(row)} item line(s)
                              </Text>
                              <Text style={styles.bodySubText}>
                                Created At: {formatPrintTimestamp(createdAt)}
                              </Text>
                              <Text style={styles.bodySubText}>
                                Updated At: {formatPrintTimestamp(updatedAt)}
                              </Text>
                            </>
                          ) : (
                            <Text style={styles.bodySubText}>(continued)</Text>
                          )}
                        </View>

                        <View style={[styles.cell, { flex: columnWidths[1] }]}>
                          {first ? (
                            <>
                              <View
                                style={[
                                  styles.pill,
                                  { marginTop: 0, ...statusPalette },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.pillText,
                                    { color: statusPalette.color },
                                  ]}
                                >
                                  {humanize(
                                    row?.disposalMethod || "write_off",
                                  ).toUpperCase()}
                                </Text>
                              </View>
                              <Text style={styles.bodyText}>
                                To: {row?.disposedTo || "-"}
                              </Text>
                              {row?.disposedToContact ? (
                                <Text style={styles.bodySubText}>
                                  Contact: {row.disposedToContact}
                                </Text>
                              ) : null}
                              <Text style={styles.bodySubText}>
                                Invoice: {row?.invoiceNo || "-"}
                              </Text>
                              <Text style={styles.bodySubText}>
                                Prepared:{" "}
                                {row?.createdByName ||
                                  row?.creator?.name ||
                                  "-"}
                              </Text>
                            </>
                          ) : null}
                        </View>

                        <View style={[styles.cell, { flex: columnWidths[2] }]}>
                          {first ? (
                            <>
                              <Text style={styles.bodyText}>Original</Text>
                              <Text style={styles.totalValue}>
                                {formatMoney(originalValue)}
                              </Text>
                              <Text style={styles.bodySubText}>
                                Recovery: {formatMoney(recoveryValue)}
                              </Text>
                              <Text style={styles.bodySubText}>
                                {profitLoss >= 0 ? "Gain" : "Loss"}:{" "}
                                {formatMoney(Math.abs(profitLoss))}
                              </Text>
                            </>
                          ) : null}
                        </View>

                        <View style={[styles.cell, { flex: columnWidths[3] }]}>
                          {segItems.length ? (
                            <>
                              <View style={styles.itemHeadLine}>
                                {lineCols.map((col) => (
                                  <Text
                                    key={col.key}
                                    style={[
                                      styles.itemHeadText,
                                      {
                                        flex: col.flex,
                                        textAlign: col.right ? "right" : "left",
                                      },
                                    ]}
                                  >
                                    {col.label}
                                  </Text>
                                ))}
                              </View>
                              {segItems.map((item, itemIndex) => (
                                <View
                                  key={
                                    item?.id ||
                                    `${getItemName(item)}-${itemIndex}`
                                  }
                                  style={styles.itemLine}
                                  wrap={false}
                                >
                                  {lineCols.map((col) => (
                                    <Text
                                      key={col.key}
                                      style={[
                                        col.right
                                          ? styles.itemCellRight
                                          : styles.itemCellText,
                                        { flex: col.flex },
                                        col.key === "name"
                                          ? { fontWeight: "bold" }
                                          : null,
                                      ]}
                                    >
                                      {lineValue(item, col)}
                                    </Text>
                                  ))}
                                </View>
                              ))}
                            </>
                          ) : (
                            <Text style={styles.bodySubText}>
                              No item lines loaded
                            </Text>
                          )}
                        </View>

                        <View
                          style={[
                            styles.cell,
                            { flex: columnWidths[4] },
                            styles.cellLast,
                          ]}
                        >
                          {first ? (
                            <View
                              style={[
                                styles.pill,
                                { marginTop: 0, ...statusPalette },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.pillText,
                                  { color: statusPalette.color },
                                ]}
                              >
                                {humanize(row?.status || "draft").toUpperCase()}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                    );
                  })
                ) : (
                  <Text style={styles.emptyState}>No data available.</Text>
                )}
              </View>
            ) : null}

            {isLastPage ? (
              <View style={styles.totalsBreakdownWrap}>
                <View style={styles.totalsRow}>
                  <Text style={styles.totalsLabel}>Original Value</Text>
                  <Text style={styles.totalsValue}>
                    {formatMoney(totalOriginal)}
                  </Text>
                </View>
                <View style={styles.totalsRow}>
                  <Text style={styles.totalsLabel}>Recovery Value</Text>
                  <Text style={styles.totalsValue}>
                    {formatMoney(totalRecovery)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.totalsRow,
                    styles.totalsRowLast,
                    styles.totalsHighlight,
                  ]}
                >
                  <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>
                    Net Loss
                  </Text>
                  <Text style={styles.totalsValue}>
                    {formatMoney(totalLoss)}
                  </Text>
                </View>
              </View>
            ) : null}

            {isLastPage && rows.length > 0 ? (
              <>
                <View style={styles.totalsBar}>
                  <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                    Grand Totals ({rows.length} Disposals / {totalItemsCount}{" "}
                    Item Lines)
                  </Text>
                  <Text style={styles.totalsAmount}>
                    {formatMoney(totalRecovery)}
                  </Text>
                </View>

                <View style={styles.signatureRow}>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Prepared By</Text>
                    <Text style={styles.signatureSubText}>{preparedBy}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Reviewed By</Text>
                    <Text style={styles.signatureSubText}>{reviewedBy}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Approved By</Text>
                    <Text style={styles.signatureSubText}>{approvedBy}</Text>
                  </View>
                </View>
              </>
            ) : null}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM disposal verification report with item-line detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}

export default DisposalPrint;
