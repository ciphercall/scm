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
  entryRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  entryRowAlt: {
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
  entryCode: {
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
    borderBottomColor: "#373838",
    paddingVertical: 5,
  },
  itemLineLast: {
    borderBottomWidth: 0,
     borderBottomColor: "#373838",
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  itemName: {
    fontSize: 8,
    fontWeight: "bold",
    color: "#0f172a",
  },
  itemQty: {
    fontSize: 8,
    fontWeight: "bold",
    textAlign: "right",
  },
  itemMeta: {
    marginTop: 1,
    fontSize: 7,
    color: "#4f5966",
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
});

const columnWidthsLandscape = [1.45, 1.1, 1.05, 2.35, 0.95];
const columnWidthsPortrait = [1.2, 1, 1, 1.8, 0.8];

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatMoney(value) {
  return `TK${Number(value || 0).toLocaleString()}`;
}

function humanize(value) {
  return String(value || "-")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getItems(row = {}) {
  return Array.isArray(row?.items) ? row.items : [];
}

function getItemCount(row = {}) {
  const loadedCount = getItems(row).length;
  return Number(row?.totalItems ?? row?.items_count ?? loadedCount ?? 0);
}

function getSourcePalette() {
  return {
    backgroundColor: "#e0f2fe",
    borderColor: "#bae6fd",
    color: "#0369a1",
  };
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "decided":
    case "closed":
      return {
        backgroundColor: "#dcfce7",
        borderColor: "#86efac",
        color: "#166534",
      };
    case "pending_review":
    case "under_review":
      return {
        backgroundColor: "#dbeafe",
        borderColor: "#93c5fd",
        color: "#1d4ed8",
      };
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

function formatFilters(filters = {}) {
  const entries = [];

  if (filters.search) entries.push(`Search: ${filters.search}`);
  if (filters.status) entries.push(`Status: ${filters.status}`);
  if (filters.source) entries.push(`Source: ${filters.source}`);
  if (filters.sectorId) entries.push(`Origin Sector`);
  if (filters.quarantineSectorId) entries.push(`Recheck Sector`);

  if (filters.startDate || filters.endDate) {
    entries.push(
      `Entry Date: ${filters.startDate || "..."} → ${filters.endDate || "..."}`,
    );
  }

  return entries.join(" | ");
}

function QuarantinePrint({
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
    Array.isArray(snapshot?.rows) && snapshot.rows.length
      ? snapshot.rows
      : Array.isArray(data)
        ? data
        : [];

  // Priority: snapshot (baked into a generated barcode record, so the
  // filters used at generation time stay correct even if the live filter
  // bar changes afterward) > the live filters prop from the index page.
  const resolvedFilters = snapshot?.filters || snapshot?.searchParams || filters;
  const filtersLabel = formatFilters(resolvedFilters);

  const totalValueSum = rows.reduce(
    (sum, row) => sum + Number(row?.totalValue || 0),
    0,
  );
  const totalItemsCount = rows.reduce((sum, row) => sum + getItemCount(row), 0);
  const totalQtySum = rows.reduce((sum, row) => sum + Number(row?.totalQty || 0), 0);
  const pendingReviewCount = rows.reduce(
    (sum, row) =>
      sum + (["pending_review", "under_review"].includes(String(row?.status || "").toLowerCase()) ? 1 : 0),
    0,
  );

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle || config?.reportTitle || "Recheck Summary Report";

  const preparedBy = printRecord?.craetedBy?.name || rows[0]?.createdByName || "N/A";
  const reviewedBy = printRecord?.submittedBy?.name || rows[0]?.reviewedByName || "N/A";

  return (
    <Document>
      <Page size="A4" orientation={orientation} style={styles.page} wrap>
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

            {/* Table */}
            <View style={styles.tableHeader} fixed>
              {[
                "Entry Snapshot",
                "Sector / Source",
                "Workflow",
                "Item Lines",
                "Value / Status",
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
              {rows.length > 0 ? (
                rows.map((row, rowIndex) => {
                  const sourcePalette = getSourcePalette();
                  const statusPalette = getStatusPalette(row?.status);
                  const items = getItems(row);
                  const previewItems = items; // show every line in print
                  const absoluteIndex = rowIndex + 1;
                  const { createdAt, updatedAt } = resolvePrintTimestamps(row);

                  return (
                    <View
                      key={row?.id || rowIndex}
                      style={[
                        styles.entryRow,
                        rowIndex % 2 === 1 ? styles.entryRowAlt : null,
                      ]}
                      // keep short rows together; allow tall rows to break across pages
                      wrap={items.length > 6}
                    >
                      {/* Entry Snapshot */}
                      <View style={[styles.cell, { flex: columnWidths[0] }]}>
                        <Text style={styles.entryCode}>
                          {absoluteIndex}. {row?.code || "-"}
                        </Text>
                        <Text style={styles.bodyText}>
                          {formatDate(row?.entryDate)}
                        </Text>
                        <Text style={styles.bodySubText}>
                          By {row?.createdByName || "Unknown"}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Created At: {formatPrintTimestamp(createdAt)}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Updated At: {formatPrintTimestamp(updatedAt)}
                        </Text>
                      </View>

                      {/* Sector / Source */}
                      <View style={[styles.cell, { flex: columnWidths[1] }]}>
                        <Text style={styles.bodyText}>
                          Origin: {row?.sectorName || "-"}
                        </Text>
                        <Text style={styles.bodyText}>
                          Q-Sector: {row?.quarantineSectorName || "-"}
                        </Text>
                        <View style={[styles.pill, { marginTop: 4, ...sourcePalette }]}>
                          <Text style={[styles.pillText, { color: sourcePalette.color }]}>
                            {humanize(row?.source).toUpperCase()}
                          </Text>
                        </View>
                        {(row?.sourceDisplayName || row?.sourceReference) ? (
                          <Text style={styles.bodySubText}>{row.sourceDisplayName || row.sourceReference}</Text>
                        ) : null}
                      </View>

                      {/* Workflow */}
                      <View style={[styles.cell, { flex: columnWidths[2] }]}>
                        <View style={[styles.pill, statusPalette]}>
                          <Text style={[styles.pillText, { color: statusPalette.color }]}>
                            {humanize(row?.status).toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.bodySubText}>
                          Reviewer: {row?.reviewedByName || "Unassigned"}
                        </Text>
                        <Text style={styles.bodySubText}>
                          {row?.reviewedAt ? `Reviewed ${formatDate(row.reviewedAt)}` : "Not yet reviewed"}
                        </Text>
                      </View>

                      {/* Item Lines */}
                      <View style={[styles.cell, { flex: columnWidths[3] }]}>
                        {previewItems.length ? (
                          previewItems.map((item, i) => (
                            <View
                              key={item?.id || i}
                              style={[
                                styles.itemLine,
                                i === previewItems.length - 1 ? styles.itemLineLast : null,
                              ]}
                            >
                              <View style={styles.itemHeader}>
                                <Text style={styles.itemName}>
                                  {item?.productName || "Product"}
                                </Text>
                                <Text style={styles.itemQty}>
                                  {item?.quantity} {item?.unitName || ""}
                                </Text>
                              </View>
                              <Text style={styles.itemMeta}>
                                {humanize(item?.condition)} → {humanize(item?.decision)}
                                {item?.batchNo ? ` | Batch ${item.batchNo}` : ""}
                              </Text>
                            </View>
                          ))
                        ) : (
                          <Text style={styles.bodySubText}>No item lines captured.</Text>
                        )}
                      </View>

                      {/* Value / Status */}
                      <View
                        style={[styles.cell, { flex: columnWidths[4] }, styles.cellLast]}
                      >
                        <Text style={styles.totalValue}>
                          {formatMoney(row?.totalValue)}
                        </Text>
                        <Text style={styles.bodySubText}>
                          {Number(row?.totalQty || 0).toLocaleString()} units
                        </Text>
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No data available.</Text>
              )}
            </View>

            {/* Footer Totals & Signatures */}
            {rows.length > 0 && (
              <>
                <View style={styles.totalsBar}>
                  <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                    Grand Totals ({rows.length} Entries, {totalItemsCount} Item Lines, {Number(totalQtySum || 0).toLocaleString()} Units)
                  </Text>
                  <Text style={styles.totalsAmount}>{formatMoney(totalValueSum)}</Text>
                </View>

                <View style={styles.signatureRow}>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Quality Assurance Dept.</Text>
                    <Text style={styles.signatureSubText}>Reported By: {preparedBy}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Plant Manager</Text>
                    <Text style={styles.signatureSubText}>Verified By: {reviewedBy}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Disposal Authority</Text>
                    <Text style={styles.signatureSubText}>Authorized By</Text>
                  </View>
                </View>
              </>
            )}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM quarantine & disposition verification report"
            />
      </Page>
    </Document>
  );
}

export default QuarantinePrint;