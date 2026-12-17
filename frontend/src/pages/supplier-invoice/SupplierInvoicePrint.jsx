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
  summaryRow: {
    flexDirection: "row",
    marginTop: 4,
    marginBottom: 12,
    justifyContent: "flex-end",
  },
  summaryCard: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: "#ffffff",
    minWidth: 180,
  },
  summaryLabel: {
    fontSize: 6.8,
    color: "#64748b",
  },
  summaryValue: {
    marginTop: 3,
    fontSize: 10,
    fontWeight: "bold",
    color: "#0f172a",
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
  cellTextRight: {
    textAlign: "right",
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
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 4,
  },
  pillRowItem: {
    marginRight: 4,
    marginBottom: 4,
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

function chunkRows(rows = [], size = 4) {
  if (!rows.length) return [[]];
  const chunks = [];
  for (let i = 0; i < rows.length; i += size) {
    chunks.push(rows.slice(i, i + size));
  }
  return chunks;
}

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatMoney(value, currency = "BDT") {
  const prefix = currency === "BDT" || !currency ? "Tk" : currency;
  return `${prefix} ${Number(value || 0).toLocaleString()}`;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "paid":
    case "posted":
    case "approved":
      return {
        backgroundColor: "#dcfce7",
        borderColor: "#86efac",
        color: "#166534",
      };
    case "verified":
    case "partial":
    case "partially_paid":
      return {
        backgroundColor: "#dbeafe",
        borderColor: "#93c5fd",
        color: "#1d4ed8",
      };
    case "overdue":
    case "rejected":
    case "cancelled":
      return {
        backgroundColor: "#fee2e2",
        borderColor: "#fca5a5",
        color: "#b91c1c",
      };
    case "draft":
    default:
      return {
        backgroundColor: "#f1f5f9",
        borderColor: "#cbd5e1",
        color: "#475569",
      };
  }
}

function getMatchPalette(isMatched) {
  return isMatched
    ? { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" }
    : { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309" };
}

function getMatchEntries(row = {}) {
  return [
    { label: "PO", matched: !!row?.isPoMatched },
    { label: "GRN", matched: !!row?.isGrnMatched },
    { label: "QTY", matched: !!row?.isQtyMatched },
    { label: "PRICE", matched: !!row?.isPriceMatched },
  ];
}

function formatFilters(filters = {}) {
  const entries = [];
  if (filters.search) entries.push(`Search: ${filters.search}`);
  if (filters.status) entries.push(`Status: ${filters.status}`);
  if (filters.vendorId) entries.push(`Vendor`);
  if (filters.companyId) entries.push(`Company`);
  if (filters.poId) entries.push(`Purchase Order`);
  if (filters.grnId) entries.push(`GRN`);

  if (filters.startDate || filters.endDate) {
    entries.push(
      `${filters.dateRangeType === "due" ? "Due Date" : "Invoice Date"}: ${
        filters.startDate || "..."
      } → ${filters.endDate || "..."}`
    );
  }

  return entries.join(" | ");
}

function SupplierInvoicePrint({
  data = [],
  printRecord = null,
  config = null,
  filters = {},
  orientation: orientationProp = null,
  expandedRowIds = [],
  expandAllRows = false,
}) {
  const snapshot = printRecord?.snapshot || {};

  const orientation = resolvePrintOrientation(orientationProp, snapshot, config, "landscape");
  const isLandscape = orientation === "landscape";

  const columnWidths = isLandscape
    ? [1.2, 1.3, 1.4, 1.0, 1.1, 1.1, 0.8]
    : [1.0, 1.1, 1.2, 0.9, 1.0, 1.0, 0.7];

  const rows =
    Array.isArray(snapshot?.rows) && snapshot.rows.length
      ? snapshot.rows
      : data;
  const rowsPerPage = Math.max(1, Number(config?.rowsPerPage) || 6);
  const rowChunks = chunkRows(rows, rowsPerPage);

  const subtotalSum = rows.reduce((sum, row) => sum + Number(row?.subtotal || 0), 0);
  const taxSum = rows.reduce(
    (sum, row) =>
      sum + Number(row?.taxAmount || 0) + Number(row?.vatAmount || 0) + Number(row?.aitAmount || 0),
    0
  );
  const discountSum = rows.reduce((sum, row) => sum + Number(row?.discountAmount || 0), 0);
  const roundSum = rows.reduce((sum, row) => sum + Number(row?.roundAmount || 0), 0);
  const otherSum = rows.reduce(
    (sum, row) => sum + Number(row?.freightCharges || 0) + Number(row?.otherCharges || 0),
    0
  );
  const grandTotalSum = rows.reduce((sum, row) => sum + Number(row?.grandTotal || row?.totalAmount || 0), 0);
  const paidSum = rows.reduce((sum, row) => sum + Number(row?.paidAmount || 0), 0);
  const balanceSum = rows.reduce((sum, row) => sum + Number(row?.balanceAmount || 0), 0);

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle || config?.reportTitle || "Supplier Invoice Summary Report";

  const preparedBy = printRecord?.craetedBy?.name || config?.preparedBy || "N/A";
  const reviewedBy = printRecord?.submittedBy?.name || config?.reviewedBy || "N/A";
  const approvedBy = printRecord?.approvedBy?.name || config?.approvedBy || "N/A";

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
            {/* Header Section */}
            {pageIndex === 0 && (
              <>
                <View style={styles.headerBand}>
                  <View style={styles.logoContainer}>
                    {logo ? (
                      <Image src={logo} style={styles.logo} />
                    ) : (
                      <Text style={{ fontSize: 8 }}>SCM LOGO</Text>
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
                    {formatFilters(filters) ? (
                      <Text
                        style={{
                          fontSize: 8,
                          marginTop: 4,
                          textAlign: "center",
                          color: "#475569",
                        }}
                      >
                        Filters: {formatFilters(filters)}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </>
            )}

            {/* Table */}
            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {[
                  "Invoice Snapshot",
                  "Vendor / Company",
                  "Product / Items",
                  "PO / GRN Ref",
                  "Dates",
                  "Amounts",
                  "Status",
                ].map((label, index) => (
                  <View key={label} style={[styles.headerCell, { flex: columnWidths[index] }]}>
                    <Text style={styles.headerCellText}>{label}</Text>
                  </View>
                ))}
              </View>
              {pageRows.length > 0 ? (
                pageRows.map((row, rowIndex) => {
                  const statusPalette = getStatusPalette(row?.status);
                  const matchEntries = getMatchEntries(row);
                  const absoluteIndex = pageIndex * rowsPerPage + rowIndex + 1;
                  const currency = row?.currency || "BDT";

                  return (
                    <View key={row?.id ?? rowIndex} wrap={false}>
                      <View
                        style={[
                          styles.requestRow,
                          rowIndex % 2 === 1 ? styles.requestRowAlt : null,
                        ]}
                      >
                        {/* 1. Invoice Snapshot */}
                        <View style={[styles.cell, { flex: columnWidths[0] }]}>
                          <Text style={styles.requestCode}>
                            {absoluteIndex}. {row?.invoiceNo || row?.code || "-"}
                          </Text>
                          <Text style={styles.bodySubText}>
                            Vendor Inv: {row?.vendorInvoiceNo || "-"}
                          </Text>
                          <View style={styles.pillRow}>
                            {matchEntries.map((entry) => {
                              const palette = getMatchPalette(entry.matched);
                              return (
                                <View
                                  key={entry.label}
                                  style={[styles.pill, styles.pillRowItem, palette]}
                                >
                                  <Text style={[styles.pillText, { color: palette.color }]}>
                                    {entry.label}
                                  </Text>
                                </View>
                              );
                            })}
                          </View>
                        </View>

                        {/* 2. Vendor / Company */}
                        <View style={[styles.cell, { flex: columnWidths[1] }]}>
                          <Text style={styles.bodyText}>
                            {row?.vendor?.display_name || row?.vendorName || "N/A"}
                          </Text>
                          <Text style={styles.bodySubText}>
                            Code: {row?.vendor?.vendor_code || "-"}
                          </Text>
                          <Text style={styles.bodySubText}>
                            {row?.company?.nameEn || row?.companyName || "N/A"}
                          </Text>
                        </View>

                        {/* 3. Product / Items */}
                        <View style={[styles.cell, { flex: columnWidths[2] }]}>
                          {Array.isArray(row?.items) && row.items.length > 0 ? (
                            <>
                              <Text style={styles.bodyText}>
                                {row.items[0]?.productName || row.items[0]?.product?.name || "N/A"}
                              </Text>
                              <Text style={styles.bodySubText}>
                                Qty: {row.items[0]?.quantity ?? "—"} {row.items[0]?.uom || ""}
                              </Text>
                              {row.items.length > 1 && (
                                <Text style={styles.bodySubText}>
                                  +{row.items.length - 1} more item(s)
                                </Text>
                              )}
                            </>
                          ) : (
                            <Text style={styles.bodySubText}>—</Text>
                          )}
                        </View>

                        {/* 4. PO / GRN Ref */}
                        <View style={[styles.cell, { flex: columnWidths[3] }]}>
                          <Text style={styles.bodyText}>PO: {row?.poRef || "-"}</Text>
                          <Text style={styles.bodySubText}>
                            {humanize(row?.purchaseOrder?.status)}
                          </Text>
                          <Text style={[styles.bodyText, { marginTop: 4 }]}>
                            GRN: {row?.grnRef || "-"}
                          </Text>
                          <Text style={styles.bodySubText}>{humanize(row?.grn?.status)}</Text>
                        </View>

                        {/* 5. Dates */}
                        <View style={[styles.cell, { flex: columnWidths[4] }]}>
                          <Text style={styles.bodyText}>
                            Invoice: {formatDate(row?.invoiceDate)}
                          </Text>
                          <Text style={styles.bodySubText}>
                            Due: {formatDate(row?.dueDate)}
                          </Text>
                          <Text style={styles.bodySubText}>
                            Received: {formatDate(row?.receivedDate)}
                          </Text>
                          {printTimestampEntries(row).map((entry) => (
                            <Text key={entry.label} style={styles.bodySubText}>
                              {entry.label}: {entry.value}
                            </Text>
                          ))}
                        </View>

                        {/* 6. Amounts */}
                        <View style={[styles.cell, { flex: columnWidths[5] }]}>
                          <Text style={styles.totalValue}>
                            {formatMoney(row?.grandTotal || row?.totalAmount, currency)}
                          </Text>
                          <Text style={styles.bodySubText}>
                            Paid: {formatMoney(row?.paidAmount, currency)}
                          </Text>
                          <Text style={styles.bodySubText}>
                            Balance: {formatMoney(row?.balanceAmount, currency)}
                          </Text>
                        </View>

                        {/* 7. Status */}
                        <View
                          style={[styles.cell, { flex: columnWidths[6] }, styles.cellLast]}
                        >
                          <View style={[styles.pill, { ...statusPalette }]}>
                            <Text style={[styles.pillText, { color: statusPalette.color }]}>
                              {humanize(row?.status || "draft")}
                            </Text>
                          </View>
                          <Text style={styles.bodySubText}>
                            {row?.isPosted ? "Posted" : "Not Posted"}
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

            {/* Totals Breakdown & Signatures */}
            {isLastPage && rows.length > 0 && (
              <>
                <View style={styles.totalsBreakdownWrap}>
                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Subtotal</Text>
                    <Text style={styles.totalsValue}>{formatMoney(subtotalSum)}</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Tax / VAT / AIT</Text>
                    <Text style={styles.totalsValue}>{formatMoney(taxSum)}</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Discount</Text>
                    <Text style={styles.totalsValue}>{formatMoney(discountSum)}</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Freight / Other</Text>
                    <Text style={styles.totalsValue}>{formatMoney(otherSum)}</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Round</Text>
                    <Text style={styles.totalsValue}>{formatMoney(roundSum)}</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Paid</Text>
                    <Text style={styles.totalsValue}>{formatMoney(paidSum)}</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Balance</Text>
                    <Text style={styles.totalsValue}>{formatMoney(balanceSum)}</Text>
                  </View>

                  <View
                    style={[styles.totalsRow, styles.totalsRowLast, styles.totalsHighlight]}
                  >
                    <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>Grand Total</Text>
                    <Text style={styles.totalsValue}>{formatMoney(grandTotalSum)}</Text>
                  </View>
                </View>

                <View style={styles.totalsBar}>
                  <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                    Grand Totals ({rows.length} Invoices)
                  </Text>
                  <Text style={styles.totalsAmount}>{formatMoney(grandTotalSum)}</Text>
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

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM supplier invoice verification report"
            />
          </Page>
        );
      })}
    </Document>
  );
}

export default SupplierInvoicePrint;