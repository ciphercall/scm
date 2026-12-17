import React from "react";
import { Image, Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { printTimestampEntries } from "@/components/printing/printTimestamps";
import { formatUomLabel } from "@/utils/uomUtils";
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
  requestRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  requestRowAlt: {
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
  requestCode: {
    fontSize: 10.5,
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
  },
  pillText: {
    fontSize: 6.7,
    fontWeight: "bold",
  },
  itemLine: {
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
    paddingVertical: 5,
  },
  itemLineLast: {
    borderBottomWidth: 0,
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  itemName: {
    flex: 1,
    paddingRight: 6,
    fontSize: 7.3,
    fontWeight: "bold",
    color: "#0f172a",
  },
  itemQty: {
    flexShrink: 0,
    maxWidth: 70,
    fontSize: 7,
    fontWeight: "bold",
    textAlign: "right",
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
});

// Column widths (flex ratios)
const columnWidthsLandscape = [1.45, 1.35, 1.15, 2.15, 1.0];
const columnWidthsPortrait = [1.2, 1.1, 1, 1.7, 0.85];

// --- Height-aware pagination -------------------------------------------
// The table rows are variable height: "Associated Items" grows with the
// number of items in a return, while the other columns stay ~3 lines.
// Packing a fixed number of rows per page (the old approach) meant a page
// of short rows left a lot of blank space before the next page started,
// while a page of long (many-item) rows could overflow. Instead, estimate
// each row's rendered height and greedily fill each page's available
// height budget before breaking to a new page.
const PAGE_HEIGHT_PT = { landscape: 595, portrait: 842 };
const PAGE_VERTICAL_PADDING = 20 + 30; // styles.page paddingTop + paddingBottom
const FIRST_PAGE_HEADER_HEIGHT = 175; // headerBand + reportHeader + filterPanel
const CONTINUATION_HEADER_HEIGHT = 40; // continuationHeader
const TABLE_HEADER_HEIGHT = 32;
const FOOTER_RESERVE = 24; // PdfPrintAuditFooter
const LAST_PAGE_EXTRA_RESERVE = 150; // totalsBar + signatureRow, last page only
const BASE_ROW_HEIGHT = 54; // Return Snapshot / Route / Quantities cells (~3 lines)
const ITEM_LINE_HEIGHT = 20; // one line in the Associated Items cell
const ITEMS_CELL_PADDING = 16; // styles.cell paddingVertical, top + bottom

function estimateRowHeight(row) {
  const itemCount = Math.max(getItems(row).length, getItemCount(row) > 0 ? 1 : 0);
  const itemsColumnHeight =
    itemCount > 0 ? ITEMS_CELL_PADDING + itemCount * ITEM_LINE_HEIGHT : 0;
  return Math.max(BASE_ROW_HEIGHT, itemsColumnHeight);
}

function packRowsIntoPages(rows = [], orientation = "landscape", configuredRowsPerPage = null) {
  if (!rows.length) return [[]];

  const pageHeight = PAGE_HEIGHT_PT[orientation] || PAGE_HEIGHT_PT.landscape;
  const chunks = [];
  let current = [];
  let currentHeight = 0;
  let isFirstPage = true;

  const budgetFor = () =>
    pageHeight -
    PAGE_VERTICAL_PADDING -
    (isFirstPage ? FIRST_PAGE_HEADER_HEIGHT : CONTINUATION_HEADER_HEIGHT) -
    TABLE_HEADER_HEIGHT -
    FOOTER_RESERVE;

  rows.forEach((row, index) => {
    const rowHeight = estimateRowHeight(row);
    const isLastRow = index === rows.length - 1;
    // Reserve room on whichever page turns out to be the final one so the
    // totals bar and signature block always have space to render.
    const budget = isLastRow ? budgetFor() - LAST_PAGE_EXTRA_RESERVE : budgetFor();
    const hitsRowCap =
      configuredRowsPerPage && current.length >= configuredRowsPerPage;

    if (current.length > 0 && (currentHeight + rowHeight > budget || hitsRowCap)) {
      chunks.push(current);
      current = [];
      currentHeight = 0;
      isFirstPage = false;
    }

    current.push(row);
    currentHeight += rowHeight;
  });

  if (current.length) chunks.push(current);
  return chunks;
}

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

function formatMoney(value) {
  return `${Number(value || 0).toLocaleString()}`;
}

function getItems(row = {}) {
  return Array.isArray(row?.items) ? row.items : [];
}

function getItemCount(row = {}) {
  const loadedCount = getItems(row).length;
  return Number(row?.totalItems ?? row?.items_count ?? loadedCount ?? 0);
}

function getReturnedQty(row = {}) {
  return Number(row?.returned_qty_total ?? row?.totalReturnedQty ?? 0);
}

function getAcceptedQty(row = {}) {
  return Number(row?.accepted_qty_total ?? row?.totalAcceptedQty ?? 0);
}

function getRejectedQty(row = {}) {
  return Number(row?.rejected_qty_total ?? row?.totalRejectedQty ?? 0);
}

function getTotalCost(row = {}) {
  return Number(row?.total_cost_total ?? row?.totalValue ?? 0);
}

function getSectorName(row = {}) {
  return row?.sector?.name || row?.sectorName || "No sector";
}

function getReturnedByName(row = {}) {
  return row?.returner?.name || row?.returnedByName || "Unknown";
}

function getAcceptedByName(row = {}) {
  return row?.accepted_by_user?.name || row?.acceptedByName || null;
}

function getInspectedByName(row = {}) {
  return row?.inspected_by_user?.name || row?.inspectedByName || null;
}

function getRouteLabel(row = {}) {
  const labels = [];
  // FlockInfo exposes `flockName` (there is no `name` column); keep `name`
  // as a fallback for payloads that still send it, then the raw flock id.
  const flockName = row?.flock?.flockName ?? row?.flock?.name;
  if (row?.department?.name) labels.push(`Dept: ${row.department.name}`);
  if (flockName) labels.push(`Flock: ${flockName}`);
  else if (row?.flockId) labels.push(`Flock #${row.flockId}`);
  if (row?.vehicle?.name) labels.push(`Vehicle: ${row.vehicle.name}`);
  else if (row?.vehicleId) labels.push(`Vehicle #${row.vehicleId}`);
  const projectName = row?.project?.projectName ?? row?.project?.name;
  if (projectName) labels.push(`Project: ${projectName}`);
  return labels.length ? labels.join(", ") : "N/A";
}

function getIssueRefs(row = {}) {
  const items = getItems(row);
  const refs = Array.from(
    new Set(
      items
        .map(
          (item) =>
            item?.issueItem?.issue?.issueNo ||
            item?.issue_item?.issue?.issueNo,
        )
        .filter(Boolean),
    ),
  );
  if (refs.length) return refs.join(", ");
  return (
    row?.originalIssue?.issueNo ||
    row?.original_issue?.issueNo ||
    (typeof row?.issueReference === "string" ? row.issueReference : row?.issueReference?.issueNo) ||
    "N/A"
  );
}

function getItemName(item = {}) {
  return item?.productName || item?.product?.productName || item?.name || "Product";
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "accepted":
    case "completed":
      return {
        backgroundColor: "#dcfce7",
        borderColor: "#86efac",
        color: "#166534",
      };
    case "partially_accepted":
    case "inspected":
    case "pending_inspection":
      return {
        backgroundColor: "#dbeafe",
        borderColor: "#93c5fd",
        color: "#1d4ed8",
      };
    case "rejected":
    case "cancelled":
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

function humanizeFilterValue(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function getFilterEntries(filters = {}) {
  const entries = [];

  if (filters.search) entries.push(`Search: ${filters.search}`);
  if (filters.status) entries.push(`Status: ${humanizeFilterValue(filters.status)}`);
  if (filters.sectorId) entries.push("Sector");
  if (filters.categoryId) entries.push("Category");
  if (filters.subCategoryId) entries.push("SubCategory");
  if (filters.productId) entries.push("Product");

  if (filters.startDate || filters.endDate) {
    entries.push(
      `Return Date: ${filters.startDate || "..."} → ${filters.endDate || "..."}`,
    );
  }

  return entries;
}

function MaterialReturnPrint({
  data = [],
  printRecord = null,
  config = null,
  filters = {},
  orientation: orientationProp = null,
}) {
  const snapshot = printRecord?.snapshot || {};

  const orientation =
    String(
      orientationProp || snapshot?.orientation || config?.orientation || "landscape",
    ).toLowerCase() === "portrait"
      ? "portrait"
      : "landscape";

  const isLandscape = orientation === "landscape";
  const columnWidths = isLandscape ? columnWidthsLandscape : columnWidthsPortrait;

  const rows =
    Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;
  const configuredRowsPerPage = config?.rowsPerPage ? Math.max(1, Number(config.rowsPerPage)) : null;
  const rowChunks = packRowsIntoPages(rows, orientation, configuredRowsPerPage);
  // Running total of rows placed on prior pages, so numbering stays correct
  // even though pages no longer hold a fixed number of rows.
  const pageStartIndices = rowChunks.reduce((acc, chunk, idx) => {
    acc.push(idx === 0 ? 0 : acc[idx - 1] + rowChunks[idx - 1].length);
    return acc;
  }, []);

  const totalItemsCount = rows.reduce((sum, row) => sum + getItemCount(row), 0);
  const totalReturnedQty = rows.reduce((sum, row) => sum + getReturnedQty(row), 0);
  const totalAcceptedQty = rows.reduce((sum, row) => sum + getAcceptedQty(row), 0);
  const totalRejectedQty = rows.reduce((sum, row) => sum + getRejectedQty(row), 0);
  const totalValue = rows.reduce((sum, row) => sum + getTotalCost(row), 0);

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle || config?.reportTitle || "Material Return Summary Report";

  const preparedBy = printRecord?.craetedBy?.name || getReturnedByName(rows[0] || {});
  const reviewedBy = printRecord?.submittedBy?.name || getInspectedByName(rows[0] || {}) || "N/A";
  const approvedBy = printRecord?.approvedBy?.name || getAcceptedByName(rows[0] || {}) || "N/A";
  const filterEntries = getFilterEntries(filters);

  return (
    <Document>
      {rowChunks.map((pageRows, pageIndex) => {
        const isLastPage = pageIndex === rowChunks.length - 1;

        return (
          <Page
            key={`page-${pageIndex}`}
            size="A4"
            orientation={orientation}
            style={styles.page}
          >
            {pageIndex === 0 ? (
              <>
                {/* Header Section */}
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
                      OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.
                    </Text>
                    <Text style={styles.companyMeta}>
                      Mobile: 01705463375, 01735-011700, 01763-542551 (Office), 02-9356947
                    </Text>
                  </View>
                  {printRecord?.verificationCode ? (
                    <View style={styles.barcodeCol}>
                      <FakeBarcode
                        value={printRecord?.barcodeValue || printRecord?.verificationCode || "—"}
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
                  <Text style={styles.filterPanelLabel}>FILTERS APPLIED FOR THIS PRINT</Text>
                  {filterEntries.length ? (
                    <View style={styles.filterChipsRow}>
                      {filterEntries.map((entry) => (
                        <View key={entry} style={styles.filterChip}>
                          <Text style={styles.filterChipText}>{entry}</Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.noFilterText}>No filters applied — showing all records.</Text>
                  )}
                </View>
              </>
            ) : (
              <View style={styles.continuationHeader}>
                <Text style={styles.continuationTitle}>{reportTitle}</Text>
                <Text style={styles.continuationMeta}>
                  Page {pageIndex + 1} of {rowChunks.length}
                </Text>
              </View>
            )}

            {/* Table */}
            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {[
                  "Return Snapshot",
                  "Route / Allocation",
                  "Quantities",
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

              {pageRows.length > 0 ? (
                pageRows.map((row, rowIndex) => {
                  const statusPalette = getStatusPalette(row?.status);
                  const items = getItems(row);
                  const absoluteIndex = pageStartIndices[pageIndex] + rowIndex + 1;

                  return (
                    <View
                      key={row?.id || rowIndex}
                      style={[
                        styles.requestRow,
                        rowIndex % 2 === 1 ? styles.requestRowAlt : null,
                      ]}
                      wrap={false}
                    >
                      <View style={[styles.cell, { flex: columnWidths[0] }]}>
                        <Text style={styles.requestCode}>
                          {absoluteIndex}. {row?.returnNo || "-"}
                        </Text>
                        <Text style={styles.bodyText}>
                          Issue Ref: {getIssueRefs(row)}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Return Date: {formatDate(row?.returnDate)}
                        </Text>
                        {printTimestampEntries(row).map((entry) => (
                          <Text key={entry.label} style={styles.bodySubText}>
                            {entry.label}: {entry.value}
                          </Text>
                        ))}
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[1] }]}>
                        <Text style={styles.bodyText}>{getSectorName(row)}</Text>
                        <Text style={styles.bodySubText}>{getRouteLabel(row)}</Text>
                        <Text style={styles.bodySubText}>
                          Returned By: {getReturnedByName(row)}
                        </Text>
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[2] }]}>
                        <Text style={styles.bodyText}>
                          Returned: {formatQty(getReturnedQty(row))}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Accepted: {formatQty(getAcceptedQty(row))}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Rejected: {formatQty(getRejectedQty(row))}
                        </Text>
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[3] }]}>
                        {items.length > 0 ? (
                          items.map((item, i) => (
                            <View
                              key={item?.id || i}
                              style={[
                                styles.itemLine,
                                i === items.length - 1
                                  ? styles.itemLineLast
                                  : null,
                              ]}
                              wrap={false}
                            >
                              <View style={styles.itemHeader}>
                                <Text style={styles.itemName}>
                                  {getItemName(item)}
                                </Text>
                                <Text style={styles.itemQty}>
                                  {formatQty(item?.returnedQty)} {formatUomLabel(item)}
                                </Text>
                              </View>
                            </View>
                          ))
                        ) : getItemCount(row) > 0 ? (
                          <>
                            <Text style={styles.bodyText}>
                              {getItemCount(row)} item{getItemCount(row) === 1 ? "" : "s"}
                            </Text>
                            <Text style={styles.bodySubText}>
                              Returned Qty: {formatQty(getReturnedQty(row))}
                            </Text>
                          </>
                        ) : (
                          <Text style={styles.bodySubText}>No items</Text>
                        )}
                      </View>

                      <View
                        style={[
                          styles.cell,
                          { flex: columnWidths[4] },
                          styles.cellLast,
                        ]}
                      >
                        <View style={[styles.pill, { ...statusPalette }]}>
                          <Text
                            style={[styles.pillText, { color: statusPalette.color }]}
                          >
                            {String(row?.status || "draft")
                              .replace(/_/g, " ")
                              .toUpperCase()}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No data available.</Text>
              )}
            </View>

            {/* Footer Totals & Signatures - Only on last page */}
            {isLastPage && rows.length > 0 && (
              <>
                <View style={styles.totalsBar}>
                  <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                    Grand Totals ({rows.length} Returns) — Returned {formatQty(totalReturnedQty)} /
                    Accepted {formatQty(totalAcceptedQty)} / Rejected {formatQty(totalRejectedQty)}
                  </Text>
                  <Text style={styles.totalsAmount}>{formatMoney(totalValue)}</Text>
                </View>

                <View style={styles.signatureRow}>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Returner Signature</Text>
                    <Text style={styles.signatureSubText}>{preparedBy}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Store In-Charge</Text>
                    <Text style={styles.signatureSubText}>{reviewedBy}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Authorized Manager</Text>
                    <Text style={styles.signatureSubText}>{approvedBy}</Text>
                  </View>
                </View>
              </>
            )}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM material return verification report"
            />
          </Page>
        );
      })}
    </Document>
  );
}

export default MaterialReturnPrint;