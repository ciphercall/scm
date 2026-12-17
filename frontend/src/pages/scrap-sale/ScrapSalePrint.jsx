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
  saleRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  saleRowAlt: {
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
  saleCode: {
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
    marginTop: 5,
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

const TABLE_HEADER_LABELS = ["Sale Snapshot", "Buyer / Payment", "Amounts", "Associated Items", "Status"];

function TableHeaderRow({ labels, columnWidths }) {
  return (
    <View style={styles.tableHeader}>
      {labels.map((label, index) => (
        <View
          key={label}
          style={[
            styles.headerCell,
            { flex: columnWidths[index] },
            index === labels.length - 1 ? styles.headerCellLast : null,
          ]}
        >
          <Text style={styles.headerCellText}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

function chunkRows(rows = [], size = 4) {
  if (!rows.length) {
    return [[]];
  }

  const chunks = [];
  for (let i = 0; i < rows.length; i += size) {
    chunks.push(rows.slice(i, i + size));
  }
  return chunks;
}

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) {
    return "-";
  }

  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatQty(value) {
  return Number(value || 0).toLocaleString();
}

function formatMoney(value) {
  return `Tk ${Number(value || 0).toLocaleString()}`;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "-";
  }

  return text.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function getItems(row = {}) {
  return Array.isArray(row?.items) ? row.items : [];
}

function getItemCount(row = {}) {
  const loadedCount = getItems(row).length;
  return Number(row?.itemsCount ?? row?.totalItems ?? loadedCount ?? 0);
}

function getItemName(item = {}) {
  return item?.productName || item?.product?.productName || item?.name || "Product";
}

function getItemUom(item = {}) {
  return item?.uom || item?.unit?.name || item?.unit || item?.product?.unit?.name || "";
}

function getItemQtyLabel(item = {}) {
  const quantity = formatQty(item?.quantity);
  const uom = getItemUom(item);
  return `${quantity} ${uom}`.trim();
}

function getItemSubtotal(item = {}) {
  return Number(item?.totalPrice ?? item?.totalAmount ?? 0);
}

function getRowQty(row = {}) {
  if (row?.totalQty != null && row.totalQty !== "") {
    return Number(row.totalQty || 0);
  }

  return getItems(row).reduce((sum, item) => sum + Number(item?.quantity || 0), 0);
}

function getRowAmount(row = {}) {
  return Number(row?.totalAmount ?? row?.totalValue ?? 0);
}

function getBuyerName(row = {}) {
  return row?.buyerName || row?.buyer?.name || row?.buyer?.buyerName || "-";
}

function getBuyerContact(row = {}) {
  return (
    row?.buyerContact ||
    row?.buyerPhone ||
    row?.buyer?.phone ||
    row?.buyer?.contactPerson ||
    "-"
  );
}

function getRowItemsAmount(row = {}) {
  return Number(row?.totalAmount ?? row?.totalValue ?? 0);
}

function getRowSaleAmount(row = {}) {
  return Number(row?.saleTotalAmount ?? getRowItemsAmount(row));
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "delivered":
    case "paid":
    case "confirmed":
    case "completed":
    case "approved":
      return {
        backgroundColor: "#dcfce7",
        borderColor: "#86efac",
        color: "#166534",
      };
    case "partial":
    case "partially_paid":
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

function getPaymentPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "paid":
      return {
        backgroundColor: "#dcfce7",
        borderColor: "#86efac",
        color: "#166534",
      };
    case "partial":
    case "partially_paid":
      return {
        backgroundColor: "#dbeafe",
        borderColor: "#93c5fd",
        color: "#1d4ed8",
      };
    case "overdue":
    case "cancelled":
      return {
        backgroundColor: "#fee2e2",
        borderColor: "#fca5a5",
        color: "#b91c1c",
      };
    default:
      return {
        backgroundColor: "#fef3c7",
        borderColor: "#fcd34d",
        color: "#92400e",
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
  if (filters.paymentStatus) {
    entries.push(`Payment: ${humanize(filters.paymentStatus)}`);
  }
  if (filters.buyerId) {
    entries.push("Buyer");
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
    entries.push(`Date: ${filters.startDate || "..."} → ${filters.endDate || "..."}`);
  }

  return entries;
}

function ScrapSalePrint({
  data = [],
  printRecord = null,
  config = null,
  filters = {},
  orientation: orientationProp = null,
}) {
  const snapshot = printRecord?.snapshot || {};
  const orientation = resolvePrintOrientation(orientationProp, snapshot, config, "landscape");
  const isLandscape = orientation === "landscape";
  const columnWidths = isLandscape
    ? [1.35, 1.25, 1.05, 2.4, 0.85]
    : [1.2, 1.1, 0.95, 1.85, 0.75];

  const rows =
    Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;
  const rowsPerPage = Math.max(1, Number(config?.rowsPerPage) || 4);
  const rowChunks = [rows]; // single flowing page: react-pdf paginates by height

  const totalItemsCount = rows.reduce((sum, row) => sum + getItemCount(row), 0);
  const totalQty = rows.reduce((sum, row) => sum + getRowQty(row), 0);
  const totalAmount = rows.reduce((sum, row) => sum + getRowAmount(row), 0);
  const totalItemsAmount = rows.reduce((sum, row) => sum + getRowItemsAmount(row), 0);
  const totalSaleAmount  = rows.reduce((sum, row) => sum + getRowSaleAmount(row), 0);
  const companyName = config?.companyName || "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle || config?.reportTitle || "Scrap Disposal & Sale Summary";
  const preparedBy =
    printRecord?.createdBy?.name ||
    rows[0]?.createdByName ||
    rows[0]?.creator?.name ||
    "N/A";
  const filterEntries = getFilterEntries(filters);

  return (
    <Document>
      {rowChunks.map((pageRows, pageIndex) => {
        const isLastPage = pageIndex === rowChunks.length - 1;

        return (
          <Page
            key={`scrap-sale-summary-${pageIndex}`}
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
            ) : null}

            {/* Repeats on every page after the first (title + column headers). */}
            <View
              fixed
              render={({ pageNumber, totalPages }) =>
                pageNumber > 1 ? (
                  <View>
                    <View style={styles.continuationHeader}>
                      <Text style={styles.continuationTitle}>{reportTitle}</Text>
                      <Text style={styles.continuationMeta}>
                        Page {pageNumber} of {totalPages}
                      </Text>
                    </View>
                    <TableHeaderRow labels={TABLE_HEADER_LABELS} columnWidths={columnWidths} />
                  </View>
                ) : null
              }
            />

            <View style={styles.tableWrap}>
              <TableHeaderRow labels={TABLE_HEADER_LABELS} columnWidths={columnWidths} />

              {pageRows.length > 0 ? (
                pageRows.map((row, rowIndex) => {
                  const items = getItems(row);
                  const statusPalette = getStatusPalette(row?.status);
                  const paymentPalette = getPaymentPalette(row?.paymentStatus);
                  const absoluteIndex = pageIndex * rowsPerPage + rowIndex + 1;
                  const primaryProduct =
                    items[0]?.productName || items[0]?.product?.productName || "-";
                  const { createdAt, updatedAt } = resolvePrintTimestamps(row);

                  return (
                    <View
                      key={row?.id || row?.saleNo || row?.code || `scrap-sale-${absoluteIndex}`}
                      style={[
                        styles.saleRow,
                        rowIndex % 2 === 1 ? styles.saleRowAlt : null,
                      ]}
                    >
                      <View style={[styles.cell, { flex: columnWidths[0] }]}>
                        <Text style={styles.saleCode}>
                          {absoluteIndex}. {row?.saleNo || row?.code || "-"}
                        </Text>
                        <Text style={styles.bodySubText}>Date: {formatDate(row?.saleDate)}</Text>
                        <Text style={styles.bodySubText}>
                          Recheck: {row?.quarantineCode || "-"}
                        </Text>
                        <Text style={styles.bodySubText}>Primary: {primaryProduct}</Text>
                        <Text style={styles.bodySubText}>{getItemCount(row)} item line(s)</Text>
                        <Text style={styles.bodySubText}>
                          Created At: {formatPrintTimestamp(createdAt)}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Updated At: {formatPrintTimestamp(updatedAt)}
                        </Text>
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[1] }]}>
                        <Text style={styles.bodyText}>{getBuyerName(row)}</Text>
                        <Text style={styles.bodySubText}>Contact: {getBuyerContact(row)}</Text>
                        <View style={[styles.pill, { ...paymentPalette }]}>
                          <Text style={[styles.pillText, { color: paymentPalette.color }]}>
                            {humanize(row?.paymentStatus || "pending").toUpperCase()}
                          </Text>
                        </View>
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[2] }]}>
                        <Text style={styles.bodyText}>Sale Total</Text>
                        <Text style={styles.totalValue}>{formatMoney(getRowSaleAmount(row))}</Text>
                        <Text style={styles.bodySubText}>
                          Items Total: {formatMoney(getRowItemsAmount(row))}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Received: {formatMoney(row?.receivedAmount)}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Pending: {formatMoney(row?.pendingAmount)}
                        </Text>
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[3] }]}>
                        {items.length ? (
                          items.map((item, itemIndex) => {
                            const note = item?.remarks || item?.note || "";
                            return (
                              <View
                                key={item?.id || `${getItemName(item)}-${itemIndex}`}
                                style={[
                                  styles.itemLine,
                                  itemIndex === items.length - 1 ? styles.itemLineLast : null,
                                ]}
                                wrap={false}
                              >
                                <View style={styles.itemHeader}>
                                  <Text style={styles.itemName}>{getItemName(item)}</Text>
                                  <Text style={styles.itemQty}>{getItemQtyLabel(item)}</Text>
                                </View>
                                <Text style={styles.itemMeta}>
                                  Unit {formatMoney(item?.unitPrice)}
                                  {"  "}Sub {formatMoney(getItemSubtotal(item))}
                                  {note ? `  ${note}` : ""}
                                </Text>
                              </View>
                            );
                          })
                        ) : (
                          <Text style={styles.bodySubText}>No item lines loaded</Text>
                        )}
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[4] }, styles.cellLast]}>
                        <View style={[styles.pill, { marginTop: 0, ...statusPalette }]}>
                          <Text style={[styles.pillText, { color: statusPalette.color }]}>
                            {humanize(row?.status || "draft").toUpperCase()}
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

            {isLastPage ? (
              <View style={styles.totalsBreakdownWrap}>
                <View style={styles.totalsRow}>
                  <Text style={styles.totalsLabel}>Items Total</Text>
                  <Text style={styles.totalsValue}>{formatMoney(totalItemsAmount)}</Text>
                </View>
                <View style={[styles.totalsRow, styles.totalsRowLast, styles.totalsHighlight]}>
                  <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>Sale Total</Text>
                  <Text style={styles.totalsValue}>{formatMoney(totalSaleAmount)}</Text>
                </View>
              </View>
            ) : null}

            {isLastPage && rows.length > 0 ? (
              <>
                <View style={styles.totalsBar}>
                  <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                    Grand Totals ({rows.length} Sales / {totalItemsCount} Item Lines)
                  </Text>
                  <Text style={styles.totalsAmount}>{formatMoney(totalSaleAmount)}</Text>
                </View>

                <View style={styles.signatureRow}>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Prepared By</Text>
                    <Text style={styles.signatureSubText}>{preparedBy}</Text>
                  </View>
                </View>
              </>
            ) : null}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM scrap sale verification report with item-line detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}

export default ScrapSalePrint;