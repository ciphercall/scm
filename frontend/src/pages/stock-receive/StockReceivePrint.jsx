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
    fontSize: 10,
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

function formatCurrency(value) {
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function humanize(value) {
  return String(value || "-")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function resolveQty(flat, nested) {
  const flatNum = Number(flat);
  if (Number.isFinite(flatNum) && flatNum !== 0) {
    return flatNum;
  }

  const nestedNum = Number(nested);
  if (Number.isFinite(nestedNum)) {
    return nestedNum;
  }

  return Number.isFinite(flatNum) ? flatNum : 0;
}

function normalizeItem(item = {}) {
  const transferredQty = resolveQty(item?.transferQty, item?.quantities?.transferred);
  const receivedQty = resolveQty(item?.receiveQty, item?.quantities?.received);
  const deviationQty = resolveQty(item?.deviationQty, item?.quantities?.deviation) || (transferredQty - receivedQty);

  return {
    id: item?.id,
    productName: item?.productName || item?.product?.productName || item?.product?.name || "Product",
    productCode: item?.productCode || item?.product?.productId || item?.product?.code || null,
    transferredQty,
    receivedQty,
    deviationQty,
    unitCost: Number(item?.unitCost ?? item?.valuation?.unitCost ?? 0),
    totalCost: Number(item?.totalCost ?? item?.valuation?.totalCost ?? 0),
    uom: item?.unit?.name || item?.uomName || item?.quantities?.unit || "",
    status: item?.status,
  };
}

function getItems(row = {}) {
  const rawItems = Array.isArray(row?.items) && row.items.length
    ? row.items
    : Array.isArray(row?.details)
      ? row.details
      : [];

  return rawItems.map(normalizeItem);
}

function getItemCount(row = {}) {
  return Number(row?.items?.length ?? row?.totalItems ?? row?.itemsCount ?? 0);
}

function getLabourBill(row = {}) {
  return Number(
    row?.labourBill ??
    row?.labour_bill ??
    row?.unloadBill ??
    row?.unload_bill ??
    0
  );
}

function getUnloadName(row = {}, getLoaderName = (id) => id) {
  const unloadBy = row?.unloadBy ?? row?.labour?.unloadBy;
  const labourId = row?.labourId ?? row?.labour_id;

  const unloadNames = {
    1: "Outside Labour",
    2: "Employee",
    3: "Inside Labour",
  };

  const unloadName = unloadNames[Number(unloadBy)] || "-";

  if (Number(unloadBy) === 1 && labourId) {
    return `${unloadName} | ${getLoaderName(labourId)}`;
  }

  return unloadName;
}

function getSourceLabel(row = {}) {
  if (row?.transferId || row?.transfer?.transferNo || row?.transferNo) return "From Transfer";
  return "Direct Receive";
}

function getSourcePalette(row = {}) {
  if (row?.transferId || row?.transfer?.transferNo || row?.transferNo) {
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
    case "partially_received":
    case "in_progress":
      return { backgroundColor: "#e0f2fe", borderColor: "#bae6fd", color: "#0369a1" };
    case "pending":
    case "draft":
    case "awaiting_verification":
      return { backgroundColor: "#fef9c3", borderColor: "#fde68a", color: "#a16207" };
    case "cancelled":
    case "rejected":
    case "mismatch":
      return { backgroundColor: "#fee2e2", borderColor: "#fca5a5", color: "#b91c1c" };
    default:
      return { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" };
  }
}

function formatFilters(filters = {}) {
  const entries = [];

  if (filters.search) entries.push(`Search: ${filters.search}`);
  if (filters.status) entries.push(`Status: ${filters.status}`);
  if (filters.sourceSectorId) entries.push(`Source Sector`);
  if (filters.destinationStoreId) entries.push(`Destination Store`);

  if (filters.startDate || filters.endDate) {
    entries.push(`Receive Date: ${filters.startDate || "..."} → ${filters.endDate || "..."}`);
  }

  return entries.join(" | ");
}

function StockReceivePrint({
  data = [],
  printRecord = null,
  config = null,
  filters = {},
  orientation: orientationProp = null,
  getLoaderName,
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

  const resolvedFilters = snapshot?.filters || snapshot?.searchParams || filters;
  const filtersLabel = formatFilters(resolvedFilters);

  const totalTransferredQty = rows.reduce((sum, row) => sum + Number(row?.transferredQtyTotal || 0), 0);
  const totalReceivedQty = rows.reduce((sum, row) => sum + Number(row?.receivedQtyTotal || 0), 0);
  const totalDeviationQty = rows.reduce((sum, row) => sum + Number(row?.deviationQtyTotal || 0), 0);
  const totalItemsCount = rows.reduce((sum, row) => sum + getItemCount(row), 0);
  const totalLabourBill = rows.reduce((sum, row) => sum + getLabourBill(row), 0);

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle || config?.reportTitle || "Stock Receive Summary";

  const receivedBy =
    printRecord?.createdBy?.name ||
    rows[0]?.creator?.name ||
    rows[0]?.audit?.createdBy ||
    "N/A";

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

            {/* Main Data Table */}
            <View style={styles.tableHeader} fixed>
              {[
                "Receipt Snapshot",
                "Route & Transfer",
                "Handling & Labour",
                "Item Lines",
                "Status & Receiver",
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
                  const absoluteIndex = rowIndex + 1;

                  const receiptCode =
                    row?.invoiceNo ||
                    row?.receiveNo ||
                    row?.code ||
                    (row?.id ? `STK-RCV-${row.id}` : "-");

                  const source =
                    row?.sourceSector?.name || row?.sourceSectorName || "-";
                  const destination =
                    row?.destinationStore?.name || row?.destinationStoreName || "-";

                  const transferNo =
                    row?.transfer?.transferNo ||
                    row?.transferNo ||
                    (row?.transferId ? `#${row.transferId}` : "-");

                  const transferred = Number(row?.transferredQtyTotal || 0);
                  const received = Number(row?.receivedQtyTotal || 0);
                  const deviation = Number(row?.deviationQtyTotal || 0);
                  const labourBill = getLabourBill(row);

                  const handledBy =
                    row?.creator?.name ||
                    row?.audit?.createdBy ||
                    "Unknown receiver";

                  return (
                    <View
                      key={row?.id || rowIndex}
                      style={[
                        styles.entryRow,
                        rowIndex % 2 === 1 ? styles.entryRowAlt : null,
                      ]}
                      wrap={false}
                    >
                      {/* Receipt Snapshot */}
                      <View style={[styles.cell, { flex: columnWidths[0] }]}>
                        <Text style={styles.entryCode}>
                          {absoluteIndex}. {receiptCode}
                        </Text>
                        <View style={[styles.pill, { marginTop: 4, ...sourcePalette }]}>
                          <Text style={[styles.pillText, { color: sourcePalette.color }]}>
                            {getSourceLabel(row).toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.bodySubText}>
                          {formatDate(row?.invoiceDate)}
                        </Text>
                        {printTimestampEntries(row).map((entry) => (
                          <Text key={entry.label} style={styles.bodySubText}>
                            {entry.label}: {entry.value}
                          </Text>
                        ))}
                      </View>

                      {/* Route & Transfer */}
                      <View style={[styles.cell, { flex: columnWidths[1] }]}>
                        <Text style={styles.bodyText}>{source}</Text>
                        <View style={styles.routeArrowRow}>
                          <Text style={styles.routeArrow}>→</Text>
                          <Text style={styles.bodyText}>{destination}</Text>
                        </View>
                        <Text style={styles.bodySubText}>
                          Transfer Ref: {transferNo}
                        </Text>
                      </View>

                      {/* Handling & Labour */}
                      <View style={[styles.cell, { flex: columnWidths[2] }]}>
                        <Text style={styles.bodyText}>
                          {getUnloadName(row, getLoaderName)}
                        </Text>
                        <Text style={styles.bodySubText}>Handled by: {handledBy}</Text>
                        {labourBill > 0 && (
                          <Text style={[styles.bodySubText, { fontWeight: "bold", color: "#0f172a" }]}>
                            Labour Bill: {formatCurrency(labourBill)}
                          </Text>
                        )}
                        {deviation > 0 ? (
                          <Text style={[styles.bodySubText, { color: "#b91c1c" }]}>
                            Deviation: {formatQty(deviation)}
                          </Text>
                        ) : null}
                      </View>

                      {/* Item Lines */}
                      <View style={[styles.cell, { flex: columnWidths[3] }]}>
                        {items.length > 0 ? (
                          items.map((item, i) => (
                            <View
                              key={item?.id || i}
                              style={[
                                styles.itemLine,
                                i === items.length - 1 ? styles.itemLineLast : null,
                              ]}
                              wrap={true}
                            >
                              <View style={styles.itemHeader}>
                                <Text style={styles.itemName}>
                                  {item?.productName || "Product"}
                                </Text>

                                <Text style={styles.itemQty}>
                                  {formatQty(item?.receivedQty)} {item?.uom || ""}
                                </Text>
                              </View>

                              <Text style={styles.itemMeta}>
                                Trans {formatQty(item?.transferredQty)} → Recv{" "}
                                {formatQty(item?.receivedQty)}
                                {Number(item?.deviationQty || 0) !== 0
                                  ? ` (Dev ${formatQty(item.deviationQty)})`
                                  : ""}
                              </Text>
                            </View>
                          ))
                        ) : (
                          <Text style={styles.bodySubText}>
                            No item lines captured.
                          </Text>
                        )}
                      </View>

                      {/* Status & Receiver */}
                      <View
                        style={[styles.cell, { flex: columnWidths[4] }, styles.cellLast]}
                      >
                        <View style={[styles.pill, statusPalette]}>
                          <Text style={[styles.pillText, { color: statusPalette.color }]}>
                            {humanize(row?.status).toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.bodySubText}>{handledBy}</Text>
                        <Text style={styles.bodySubText}>
                          T: {formatQty(transferred)} / R: {formatQty(received)}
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
                    Grand Totals ({rows.length} Receipts, {totalItemsCount} Item Lines)
                  </Text>
                  <Text style={styles.totalsAmount}>
                    {totalLabourBill > 0 ? `Labour Bill: ${formatCurrency(totalLabourBill)} | ` : ""}
                    {formatQty(totalTransferredQty)} Trans / {formatQty(totalReceivedQty)} Recv
                  </Text>
                </View>

                <View style={styles.signatureRow}>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Receiving Officer</Text>
                    <Text style={styles.signatureSubText}>Received By: {receivedBy}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Store In-Charge</Text>
                    <Text style={styles.signatureSubText}>Verified By</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>SCM / Audit Approval</Text>
                    <Text style={styles.signatureSubText}>Authorized Signature</Text>
                  </View>
                </View>
              </>
            )}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM stock receive verification report"
            />
      </Page>
    </Document>
  );
}

export default StockReceivePrint;