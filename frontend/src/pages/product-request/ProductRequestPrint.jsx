import React, { useState } from "react";
import {
  Image,
  Document,
  Page,
  Text,
  View,
  StyleSheet,
} from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { clampPrintText } from "@/components/printing/printLimits";
import { printTimestampEntries } from "@/components/printing/printTimestamps";
import { sectorLabel } from "@/services/SectorService";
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
  fallbackText: {
    fontSize: 8,
    fontWeight: "bold",
    color: "#64748b",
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
  // companyName: {
  //   fontSize: 17,
  //   fontWeight: "bold",
  //   textAlign: "left", // Align text to the left
  //   color: "#0f172a",
  // },
  // companyMeta: {
  //   marginTop: 2,
  //   fontSize: 8.5,
  //   color: "#475569",
  //   textAlign: "left", // Align text to the left
  // },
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
    width: 220,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#f8fafc",
  },
  summaryLabel: {
    fontSize: 6.8,
    color: "#64748b",
  },
  filterValue: {
    marginTop: 3,
    fontSize: 9,
    fontWeight: "bold",
    color: "#0f172a",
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
  categoryGroup: {
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    paddingBottom: 4,
    marginBottom: 5,
  },
  categoryLabel: {
    fontSize: 6.3,
    fontWeight: "bold",
    color: "#64748b",
  },
  categoryPillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 4,
  },
  categoryPill: {
    borderWidth: 1,
    borderColor: "#bae6fd",
    backgroundColor: "#f0f9ff",
    paddingHorizontal: 5,
    paddingVertical: 2,
    marginRight: 4,
    marginBottom: 4,
  },
  categoryPillText: {
    fontSize: 6.2,
    fontWeight: "bold",
    color: "#0369a1",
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
    fontSize: 7.3,
    fontWeight: "bold",
    color: "#0f172a",
  },
  itemQty: {
    fontSize: 7,
    fontWeight: "bold",
    textAlign: "right",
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
  snapshotNote: {
    marginTop: 8,
    fontSize: 7.2,
    color: "#64748b",
    textAlign: "right",
  },

  totalsBreakdownWrap: {
  marginTop: 10,
  alignSelf: "flex-end",
  width: 220,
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
// Secret-coded products print their secretCode. Users holding the secret-name
// view permission (passed in as canViewSecretName) additionally get the real
// product name, e.g. "Real Name [SecretCode]".
function buildProductDisplayName(product, fallbackName, canViewSecretName) {
  if (!product?.isSecretCode) {
    return fallbackName || product?.productName || "-";
  }
  const code = product?.secretCode || "Secret-coded product";
  const realName = product?.productName || fallbackName;
  return canViewSecretName && realName ? `${realName} [${code}]` : code;
}

// --- Height-aware pagination -------------------------------------------
// Rows are variable height: "Associated Items" grows with the number of items
// in a request while the other columns stay ~4 lines. Rendering every row
// inside one unbreakable <Page> is what crashed react-pdf with
// "RangeError: Invalid array length" on large (up to 5000 row) prints, so rows
// are packed into explicit pages here, mirroring MaterialReturnPrint.
const PAGE_HEIGHT_PT = { portrait: 842, landscape: 595 };
const PAGE_VERTICAL_PADDING = 50; // styles.page paddingTop 20 + paddingBottom 30
const FIRST_PAGE_HEADER_HEIGHT = 145; // headerBand + reportHeader + filterPanel
const CONTINUATION_HEADER_HEIGHT = 34; // continuationHeader
const TABLE_HEADER_HEIGHT = 30;
const FOOTER_RESERVE = 24; // PdfPrintAuditFooter
const LAST_PAGE_EXTRA_RESERVE = 230; // totalsBreakdownWrap + totalsBar + signatureRow
const BASE_ROW_HEIGHT = 96; // Request Snapshot / Department / Workflow / Status cells
const ITEM_LINE_HEIGHT = 24; // up to two lines in the Associated Items cell
const ITEMS_CELL_PADDING = 16; // styles.cell paddingVertical, top + bottom
const DEFAULT_ROWS_PER_PAGE = 7; // hard row cap when config.rowsPerPage is absent

function getItems(row = {}) {
  return Array.isArray(row?.items) ? row.items : [];
}

function estimateRowHeight(row) {
  return Math.max(
    BASE_ROW_HEIGHT,
    ITEMS_CELL_PADDING + Math.min(getItems(row).length, 4) * ITEM_LINE_HEIGHT,
  );
}

function packRowsIntoPages(rows = [], orientation = "landscape", configuredRowsPerPage = null) {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return [[]];

  const pageHeight = PAGE_HEIGHT_PT[orientation] || PAGE_HEIGHT_PT.landscape;
  const parsedRowCap = Number(configuredRowsPerPage);
  const rowCap =
    Number.isFinite(parsedRowCap) && parsedRowCap > 0
      ? Math.max(1, Math.floor(parsedRowCap))
      : DEFAULT_ROWS_PER_PAGE;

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

  list.forEach((row, index) => {
    const rowHeight = estimateRowHeight(row);
    const isLastRow = index === list.length - 1;
    // Reserve room on whichever page turns out to be the final one so the
    // totals breakdown, totals bar and signature block always have space.
    const budget = isLastRow ? budgetFor() - LAST_PAGE_EXTRA_RESERVE : budgetFor();
    const hitsRowCap = current.length >= rowCap;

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

function ProductRequestPrint({ data = [], printRecord = null, config = null, filters = {},orientation: orientationProp = null, canViewSecretName: canViewSecretNameProp = null, }) {  const snapshot = printRecord?.snapshot || {};
  // Passed via the print config (same pattern as config?.canViewPrice) or as a prop.
  const canViewSecretName = Boolean(canViewSecretNameProp ?? config?.canViewSecretName);

 const orientation =
    String(orientationProp || snapshot?.orientation || config?.orientation || "landscape").toLowerCase() === "portrait"
      ? "portrait"
      : "landscape";

  // const orientation = config?.orientation === "landscape"
  // ? "landscape"
  // : "portrait";

  // if many columns / large data 

  // const orientation =
  // config?.orientation ||
  // (rows.length > 5 ? "landscape" : "portrait");

const isLandscape = orientation === "landscape";

const columnWidths = isLandscape
  ? [1.45, 1.05, 1.1, 2.35, 0.95] 
  : [1.2, 1, 1, 1.8, 0.8]; 

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatMoney(value) {
  return `Tk ${Number(value || 0).toLocaleString()}`;
}

function getItemCategoryName(item = {}) {
  return String(
    item?.product?.category?.name ||
      item?.category?.name ||
      item?.categoryName ||
      item?.product?.categoryName ||
      "",
  ).trim();
}

function getItemCount(row = {}) {
  const loadedCount = getItems(row).length;
  return Number(row?.itemsCount ?? row?.totalItems ?? loadedCount ?? 0);
}

function getPriorityPalette(priority = "") {
  switch (String(priority || "").toLowerCase()) {
    case "urgent":
      return {
        backgroundColor: "#fee2e2",
        borderColor: "#fecaca",
        color: "#b91c1c",
      };
    case "high":
      return {
        backgroundColor: "#ffedd5",
        borderColor: "#fdba74",
        color: "#c2410c",
      };
    case "medium":
      return {
        backgroundColor: "#fef3c7",
        borderColor: "#fde68a",
        color: "#b45309",
      };
    default:
      return {
        backgroundColor: "#e0f2fe",
        borderColor: "#bae6fd",
        color: "#0369a1",
      };
  }
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "approved":
    case "fulfilled":
      return {
        backgroundColor: "#dcfce7",
        borderColor: "#86efac",
        color: "#166534",
      };
    case "submitted":
    case "pending_approval":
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


  const rows =
    Array.isArray(snapshot?.rows) && snapshot.rows.length
      ? snapshot.rows
      : Array.isArray(data)
        ? data
        : [];

  const configuredRowsPerPage = config?.rowsPerPage
    ? Math.max(1, Number(config.rowsPerPage))
    : null;
  const rowChunks = packRowsIntoPages(rows, orientation, configuredRowsPerPage);
  // Running total of rows placed on prior pages, so absolute row numbering keeps
  // counting across pages even though pages no longer hold a fixed row count.
  const pageStartIndices = rowChunks.reduce((acc, chunk, idx) => {
    acc.push(idx === 0 ? 0 : acc[idx - 1] + rowChunks[idx - 1].length);
    return acc;
  }, []);
  // Snapshot-first precedence is unchanged; when the generated record knows about
  // more rows than we received, say so once on the last page.
  const truncatedRowsNote =
    typeof snapshot?.rowCount === "number" && snapshot.rowCount > rows.length
      ? `Showing ${rows.length} of ${snapshot.rowCount} requests.`
      : null;

  const totalAmountSum = rows.reduce(
    (sum, row) => sum + Number(row?.totalAmount || 0),
    0,
  );

  const subtotal = totalAmountSum;
const taxRate = Number(config?.taxRate || 0);
const taxAmount = (subtotal * taxRate) / 100;
const discount = Number(config?.discount || 0);
const other = Number(config?.other || 0);
const grandTotal = subtotal + taxAmount + other - discount;

  const totalItemsCount = rows.reduce((sum, row) => sum + getItemCount(row), 0);
  const urgentCount = rows.reduce(
    (sum, row) =>
      sum +
      (["high", "urgent"].includes(String(row?.priority || "").toLowerCase())
        ? 1
        : 0),
    0,
  );



  const companyName = config?.companyName || "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle ||
    config?.reportTitle ||
    "Product Request Summary Report";

  const preparedBy =
    printRecord?.craetedBy?.name || rows[0]?.creator?.name || "N/A";
  const reviewedBy =
    printRecord?.submittedBy?.name || rows[0]?.submitter?.name || "N/A";
  const approvedBy =
    printRecord?.approvedBy?.name || rows[0]?.approver?.name || "N/A";

    function formatFilters(filters = {}) {
  const entries = [];

  if (filters.search) entries.push(`Search: ${filters.search}`);
  if (filters.status) entries.push(`Status: ${filters.status}`);
  if (filters.priority) entries.push(`Priority: ${filters.priority}`);
  if (filters.sectorId) entries.push(`Sector`);
  if (filters.categoryId) entries.push(`Category`);
  if (filters.subCategoryId) entries.push(`SubCategory`);
  if (filters.productId) entries.push(`Product`);

  if (filters.startDate || filters.endDate) {
    entries.push(
      `${filters.dateRangeType === "created" ? "Created" : "Required"}: 
      ${filters.startDate || "..."} → ${filters.endDate || "..."}`
    );
  }

  return entries.join(" | ");
}

  // Priority: snapshot (baked into a generated barcode record, so the
  // filters used at generation time stay correct even if the live filter
  // bar changes afterward) > the live filters prop from the index page.
  const resolvedFilters = snapshot?.filters || snapshot?.searchParams || filters;
  const filtersLabel = formatFilters(resolvedFilters);

  return (
    <Document>
      {rowChunks.map((pageRows, pageIndex) => {
        const isFirstPage = pageIndex === 0;
        const isLastPage = pageIndex === rowChunks.length - 1;

        return (
          <Page
            key={`product-request-page-${pageIndex}`}
            size="A4"
            orientation={orientation}
            style={styles.page}
            wrap
          >
            {isFirstPage ? (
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

                  <View style={styles.filterPanel}>
                    <Text style={styles.summaryLabel}>FILTER APPLIED</Text>
                    <Text style={styles.filterValue}>{filtersLabel || "None"}</Text>
                  </View>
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
            <View style={styles.tableHeader} fixed>
              {[
                "Request Snapshot",
                "Department / Project",
                "Workflow",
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

            <View>
              {pageRows.length > 0 ? (
                pageRows.map((row, rowIndex) => {
                  const priorityPalette = getPriorityPalette(row?.priority);
                  const statusPalette = getStatusPalette(row?.status);
                  const items = getItems(row);
                  const previewItems = Array.isArray(items) ? items.slice(0, 4) : [];
                  // Absolute numbering continues across pages.
                  const absoluteIndex = pageStartIndices[pageIndex] + rowIndex + 1;

                  return (
                    <View
                      key={row?.id ?? `row-${pageIndex}-${rowIndex}`}
                      style={[
                        styles.requestRow,
                        rowIndex % 2 === 1 ? styles.requestRowAlt : null,
                      ]}
                      wrap
                    >
                      <View style={[styles.cell, { flex: columnWidths[0] }]}>
                        <Text style={styles.requestCode}>
                          {absoluteIndex}. {clampPrintText(row?.requestNo, 60) || "-"}
                        </Text>
                        <View
                          style={[
                            styles.pill,
                            { marginTop: 5, ...priorityPalette },
                          ]}
                        >
                          <Text
                            style={[
                              styles.pillText,
                              { color: priorityPalette.color },
                            ]}
                          >
                            {String(
                              row?.requestType || "request",
                            ).toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.bodyText}>
                          {/* `Name (SectorCode)` — the code is HRM-assigned and read-only. */}
                          {clampPrintText(
                            sectorLabel(row?.sector, "No sector"),
                            120,
                          ) || "No sector"}
                        </Text>
                        {(row?.vehicleName || row?.vehicleId) ? (
                          <Text style={styles.bodySubText}>
                            Vehicle: {row?.vehicleName || `#${row?.vehicleId}`}
                          </Text>
                        ) : null}
                        <Text style={styles.bodySubText} maxLines={2}>
                          Reason: {clampPrintText(row?.reason, 220) || "Not provided"}
                        </Text>
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[1] }]}>
                        <Text style={styles.bodyText} maxLines={2}>
                          Dept: {clampPrintText(row?.department?.name, 120) || "N/A"}
                        </Text>
                        <Text style={styles.bodyText} maxLines={2}>
                          Project: {clampPrintText(row?.project?.projectName, 120) || "N/A"}
                        </Text>
                        <Text style={styles.totalValue}>
                          {formatMoney(row?.totalAmount || 0)}
                        </Text>
                        {printTimestampEntries(row).map((entry) => (
                          <Text key={entry.label} style={styles.bodySubText}>
                            {entry.label}: {entry.value}
                          </Text>
                        ))}
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[2] }]}>
                        <View style={[styles.pill, priorityPalette]}>
                          <Text
                            style={[
                              styles.pillText,
                              { color: priorityPalette.color },
                            ]}
                          >
                            {String(row?.priority || "normal").toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.bodyText}>
                          {row?.currentApprovalStep || "Draft"}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Requester: {row?.creator?.name || "Unknown"}
                        </Text>
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[3] }]}>
                        {previewItems.map((item, i) => (
                          <View
                            key={i}
                            style={[
                              styles.itemLine,
                              i === previewItems.length - 1
                                ? styles.itemLineLast
                                : null,
                            ]}
                          >
                            <View style={styles.itemHeader}>
                              <Text style={styles.itemName} maxLines={2}>
                                {clampPrintText(
                                  buildProductDisplayName(
                                    item?.product,
                                    item?.product?.productName || "Product",
                                    canViewSecretName,
                                  ),
                                  140,
                                ) || "Product"}
                              </Text>
                              <Text style={styles.itemQty}>
                                {item?.requestedQty} {item?.unit}
                              </Text>
                            </View>
                          </View>
                        ))}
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
                            style={[
                              styles.pillText,
                              { color: statusPalette.color },
                            ]}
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

            {/* Totals & Signatures - only once, on the last page */}
            {isLastPage && (
              <>
                <View style={styles.totalsBreakdownWrap}>
                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Subtotal</Text>
                    <Text style={styles.totalsValue}>{formatMoney(subtotal)}</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Tax Rate</Text>
                    <Text style={styles.totalsValue}>{taxRate}%</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Tax</Text>
                    <Text style={styles.totalsValue}>{formatMoney(taxAmount)}</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Discount</Text>
                    <Text style={styles.totalsValue}>{formatMoney(discount)}</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Other</Text>
                    <Text style={styles.totalsValue}>{formatMoney(other)}</Text>
                  </View>

                  <View style={[styles.totalsRow, styles.totalsRowLast, styles.totalsHighlight]}>
                    <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>Total</Text>
                    <Text style={[styles.totalsValue]}>
                      {formatMoney(grandTotal)}
                    </Text>
                  </View>
                </View>

                {/* Footer Totals & Signatures */}
                {rows.length > 0 && (
                  <>
                    <View style={styles.totalsBar}>
                      <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                        Grand Totals ({rows.length} Requests)
                      </Text>
                      <Text style={styles.totalsAmount}>
                        {formatMoney(totalAmountSum)}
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
                )}

                {truncatedRowsNote ? (
                  <Text style={styles.snapshotNote}>{truncatedRowsNote}</Text>
                ) : null}
              </>
            )}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM product request verification report"
            />
          </Page>
        );
      })}
    </Document>
  );
}

export default ProductRequestPrint;