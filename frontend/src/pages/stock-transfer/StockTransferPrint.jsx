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
import { printTimestampEntries } from "@/components/printing/printTimestamps";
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
  routeArrowRow: {
    marginTop: 3,
    flexDirection: "row",
    alignItems: "center",
  },
  routeArrow: {
    fontSize: 7,
    color: "#64748b",
    marginHorizontal: 3,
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
    alignItems: "flex-start",
  },
  itemName: {
    flex: 1,
    flexShrink: 1,
    flexGrow: 1,
    paddingRight: 4,
    fontSize: 7.3,
    fontWeight: "bold",
    color: "#0f172a",
  },
  itemQty: {
    flexShrink: 0,
    flexGrow: 0,
    minWidth: 42,
    fontSize: 7,
    fontWeight: "bold",
    textAlign: "right",
  },
  itemMeta: {
    marginTop: 1,
    fontSize: 6.3,
    color: "#64748b",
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

const columnWidthsLandscape = [1.45, 1.35, 1.15, 2.2, 1.05];
const columnWidthsPortrait = [1.2, 1.1, 0.95, 1.7, 0.85];

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatQty(value) {
  return Number(value || 0).toLocaleString();
}

function formatMoney(value) {
  return `${Number(value || 0).toLocaleString()}`;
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
  return Number(row?.totalItems ?? getItems(row).length ?? 0);
}

function getSourceLabel(row = {}) {
  if (row?.quarantineId || row?.quarantineItemId) return "Recheck Source";
  if (row?.requestId || row?.product_request_id) return "From Request";
  return "Direct Transfer";
}

function getSourcePalette(row = {}) {
  if (row?.quarantineId || row?.quarantineItemId) {
    return { backgroundColor: "#f3e8ff", borderColor: "#e9d5ff", color: "#7e22ce" };
  }
  if (row?.requestId || row?.product_request_id) {
    return { backgroundColor: "#e0f2fe", borderColor: "#bae6fd", color: "#0369a1" };
  }
  return { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" };
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "completed":
    case "received":
    case "closed":
      return { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" };
    case "approved":
    case "in_transit":
    case "dispatched":
      return { backgroundColor: "#dbeafe", borderColor: "#93c5fd", color: "#1d4ed8" };
    case "pending":
    case "draft":
    case "pending_approval":
      return { backgroundColor: "#fef9c3", borderColor: "#fde68a", color: "#a16207" };
    case "cancelled":
    case "rejected":
      return { backgroundColor: "#fee2e2", borderColor: "#fca5a5", color: "#b91c1c" };
    default:
      return { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" };
  }
}

function formatFilters(filters = {}) {
  const entries = [];

  if (filters.search) entries.push(`Search: ${filters.search}`);
  if (filters.status) entries.push(`Status: ${filters.status}`);
  if (filters.fromSectorId) entries.push(`From Sector`);
  if (filters.toSectorId) entries.push(`To Sector`);

  if (filters.startDate || filters.endDate) {
    entries.push(`Transfer Date: ${filters.startDate || "..."} → ${filters.endDate || "..."}`);
  }

  return entries.join(" | ");
}

function StockTransferPrint({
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

  // Priority: snapshot (baked into a generated barcode record, so the
  // filters used at generation time stay correct even if the live filter
  // bar changes afterward) > the live filters prop from the index page.
  const resolvedFilters = snapshot?.filters || snapshot?.searchParams || filters;
  const filtersLabel = formatFilters(resolvedFilters);

  const totalItemsCount = rows.reduce((sum, row) => sum + getItemCount(row), 0);
  const requestedQtySum = rows.reduce(
    (sum, row) => sum + Number(row?.requestedQtyTotal ?? row?.totalQty ?? 0),
    0,
  );
  const receivedQtySum = rows.reduce(
    (sum, row) => sum + Number(row?.receivedQtyTotal ?? 0),
    0,
  );
  const labourBillSum = rows.reduce(
    (sum, row) => sum + Number(row?.labourBill ?? 0),
    0,
  );
  const inTransitCount = rows.reduce(
    (sum, row) =>
      sum +
      (["approved", "in_transit", "dispatched"].includes(String(row?.status || "").toLowerCase())
        ? 1
        : 0),
    0,
  );

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle || config?.reportTitle || "Stock Transfer Summary Report";

  const preparedBy = printRecord?.craetedBy?.name || rows[0]?.requestedByName || "N/A";
  const approvedBy = printRecord?.submittedBy?.name || rows[0]?.approvedByName || "N/A";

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
                "Transfer Snapshot",
                "Route",
                "Transport & Cost",
                "Item Lines",
                "Status / Requester",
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
                  const sourcePalette = getSourcePalette(row);
                  const statusPalette = getStatusPalette(row?.status);
                  const items = getItems(row);
                  const previewItems = items;
                  const absoluteIndex = rowIndex + 1;

                  return (
                    <View
                      key={row?.id || rowIndex}
                      style={[
                        styles.entryRow,
                        rowIndex % 2 === 1 ? styles.entryRowAlt : null,
                      ]}
                    >
                      {/* Transfer Snapshot */}
                      <View style={[styles.cell, { flex: columnWidths[0] }]}>
                        <Text style={styles.entryCode}>
                          {absoluteIndex}. {row?.code || "-"}
                        </Text>
                        <View style={[styles.pill, { marginTop: 4, ...sourcePalette }]}>
                          <Text style={[styles.pillText, { color: sourcePalette.color }]}>
                            {getSourceLabel(row).toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.bodySubText}>
                          {formatDate(row?.transferDate)}
                        </Text>
                        {printTimestampEntries(row).map((entry) => (
                          <Text key={entry.label} style={styles.bodySubText}>
                            {entry.label}: {entry.value}
                          </Text>
                        ))}
                      </View>

                      {/* Route */}
                      <View style={[styles.cell, { flex: columnWidths[1] }]}>
                        <Text style={styles.bodyText}>{row?.fromSectorName || "Source pending"}</Text>
                        <View style={styles.routeArrowRow}>
                          <Text style={styles.routeArrow}>→</Text>
                          <Text style={styles.bodyText}>{row?.toSectorName || "Destination pending"}</Text>
                        </View>
                        <Text style={styles.bodySubText}>
                          {row?.companyName || "Unknown company"} ·{" "}
                          {row?.transferType === "branch_transfer" ? "Branch transfer" : "Sector transfer"}
                        </Text>
                      </View>

                      {/* Transport & Cost */}
                      <View style={[styles.cell, { flex: columnWidths[2] }]}>
                        <Text style={styles.bodyText}>{row?.transportType || "-"}</Text>
                        {row?.labourBill ? (
                          <Text style={styles.bodySubText}>Labour: {formatMoney(row.labourBill)}</Text>
                        ) : null}
                        <Text style={styles.bodySubText}>{row?.accountHeadName || "-"}</Text>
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
                                  {item?.product?.productName || item?.productName || "Product"}
                                </Text>
                                <Text style={styles.itemQty}>
                                  {formatQty(item?.receivedQty ?? item?.dispatchedQty ?? item?.requestedQty)}{" "}
                                  {item?.uomName || ""}
                                </Text>
                              </View>
                              <Text style={styles.itemMeta}>
                                Req {formatQty(item?.requestedQty)} → Recv {formatQty(item?.receivedQty)}
                                {Number(item?.varianceQty || 0) !== 0
                                  ? ` (Var ${formatQty(item.varianceQty)})`
                                  : ""}
                              </Text>
                            </View>
                          ))
                        ) : (
                          <Text style={styles.bodySubText}>No item lines captured.</Text>
                        )}
                        
                      </View>

                      {/* Status / Requester */}
                      <View
                        style={[styles.cell, { flex: columnWidths[4] }, styles.cellLast]}
                      >
                        <View style={[styles.pill, statusPalette]}>
                          <Text style={[styles.pillText, { color: statusPalette.color }]}>
                            {humanize(row?.status).toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.bodySubText}>{row?.requestedByName || "Unknown"}</Text>
                        <Text style={styles.bodySubText}>
                          {row?.approvedByName && row.approvedByName !== "-"
                            ? `Appr. ${row.approvedByName}`
                            : "Awaiting approval"}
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
                    Grand Totals ({rows.length} Transfers, {totalItemsCount} Item Lines)
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    {labourBillSum > 0 ? (
                      <View style={{ marginRight: 12, flexDirection: "row", alignItems: "center" }}>
                        <Text style={{ fontSize: 8, color: "#64748b" }}>
                          Labour Bill:
                        </Text>
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "bold",
                            color: "#b45309",
                            marginLeft: 3,
                          }}
                        >
                          {formatMoney(labourBillSum)}
                        </Text>
                      </View>
                    ) : null}
               
                    <Text style={styles.totalsAmount}>
                      <Text style={{ color: "#2563eb" }}>{formatQty(requestedQtySum)} Req</Text>
                      <Text style={{ color: "#0f172a" }}> / </Text>
                      <Text style={{ color: "#16a34a" }}>{formatQty(receivedQtySum)} Recv</Text>
                    </Text>
                  </View>
                </View>

                <View style={styles.signatureRow}>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Store Officer</Text>
                    <Text style={styles.signatureSubText}>Issued By: {preparedBy}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>SCM Manager</Text>
                    <Text style={styles.signatureSubText}>Authorized By: {approvedBy}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Receiver Signature</Text>
                    <Text style={styles.signatureSubText}>Received For Sector</Text>
                  </View>
                </View>
              </>
            )}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM stock transfer verification report"
            />
      </Page>
    </Document>
  );
}

export default StockTransferPrint;