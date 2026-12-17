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
  poRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  poRowAlt: {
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
  poCode: {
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
    alignItems: "flex-start",
  },
  itemName: {
    fontSize: 7.3,
    fontWeight: "bold",
    color: "#0f172a",
  },
  // Product name inside an item row: flex:1 + minWidth:0 lets a long name
  // wrap in its own space instead of running underneath the quantity.
  itemProductName: {
    flex: 1,
    minWidth: 0,
    paddingRight: 6,
    fontSize: 7.3,
    fontWeight: "bold",
    color: "#0f172a",
  },
  // Quantity keeps its natural width and never gets squeezed or overlapped.
  itemQty: {
    flexShrink: 0,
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

function PurchaseOrderPrint({ data = [], printRecord = null, config = null, filters = {}, orientation: orientationProp = null }) {
  const snapshot = printRecord?.snapshot || {};
  
  const orientation = resolvePrintOrientation(orientationProp, snapshot, config, "portrait");
  const isLandscape = orientation === "landscape";

  const columnWidths = isLandscape
    ? [1.45, 1.25, 1.1, 2.15, 0.95]
    : [1.2, 1.1, 1, 1.7, 0.8];

  function formatDate(value, pattern = "DD MMM YYYY") {
    if (!value) return "-";
    const parsed = dayjs(value);
    return parsed.isValid() ? parsed.format(pattern) : "-";
  }

  function formatMoney(value) {
    return `Tk ${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function getItems(row = {}) {
    return Array.isArray(row?.items) ? row.items : [];
  }

  function getStatusPalette(status = "") {
    switch (String(status || "").toLowerCase()) {
      case "fully_received":
        return { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" };
      case "partially_received":
        return { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309" };
      case "draft":
        return { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" };
      default:
        return { backgroundColor: "#dbeafe", borderColor: "#93c5fd", color: "#1d4ed8" };
    }
  }

  const rows = Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;

  // Totals calculations based on rows array
  const totalSubtotalSum = rows.reduce((sum, row) => sum + Number(row?.subtotal || 0), 0);
  const totalDiscountSum = rows.reduce((sum, row) => sum + Number(row?.discountAmount || 0), 0);
  const totalFreightSum = rows.reduce((sum, row) => sum + Number(row?.freightCharges || 0), 0);
  const totalDeliverySum = rows.reduce((sum, row) => sum + Number(row?.deliveryExpense || 0), 0);
  const totalOtherSum = rows.reduce((sum, row) => sum + Number(row?.otherCharges || 0), 0);
  const totalAdditionalSum = rows.reduce((sum, row) => sum + Number(row?.additionalExpense || 0), 0);
  // VAT isn't summarized at the top level of the payload, so it's aggregated
  // from each row's line items; Tax prefers each row's own top-level field
  // (the authoritative aggregate) and falls back to summing item tax amounts.
  const totalVatSum = rows.reduce(
    (sum, row) => sum + getItems(row).reduce((itemSum, item) => itemSum + Number(item?.vatAmount || 0), 0),
    0,
  );
  const totalTaxSum = rows.reduce((sum, row) => {
    const rowTax =
      row?.taxAmount !== undefined && row?.taxAmount !== null
        ? Number(row.taxAmount)
        : getItems(row).reduce((itemSum, item) => itemSum + Number(item?.taxAmount || 0), 0);
    return sum + rowTax;
  }, 0);
  const totalGrandSum = rows.reduce((sum, row) => sum + Number(row?.grandTotal || 0), 0);
  const totalItemsCount = rows.reduce((sum, row) => sum + (row?.itemsCount || getItems(row).length), 0);

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle = snapshot?.reportTitle || config?.reportTitle || "Purchase Order Summary Report";

  const preparedBy = printRecord?.createdBy?.name || "N/A";
  const reviewedBy = printRecord?.submittedBy?.name || "N/A";
  const approvedBy = printRecord?.approvedBy?.name || "N/A";

  function formatFilters(filters = {}) {
    const entries = [];
    if (filters.search) entries.push(`Search: ${filters.search}`);
    if (filters.status) entries.push(`Status: ${filters.status}`);
    if (filters.vendorId) entries.push(`Vendor`);
    if (filters.startDate || filters.endDate) {
      entries.push(`PO Date: ${filters.startDate || "..."} → ${filters.endDate || "..."}`);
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
      <Page size="A4" orientation={orientation} style={styles.page} wrap>
            {/* Header Section */}
            <View style={styles.headerBand}>
              <View style={styles.logoContainer}>
                {logo ? <Image src={logo} style={styles.logo} /> : <Text>SCM LOGO</Text>}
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
              {["PO Snapshot", "Vendor & Term Details", "Source / Reference", "Ordered Items", "Status"].map((label, index) => (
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
                  const statusPalette = getStatusPalette(row?.status);
                  const items = getItems(row);
                  const previewItems = items;
                  const absoluteIndex = rowIndex + 1;

                  return (
                    <View
                      key={rowIndex}
                      style={[styles.poRow, rowIndex % 2 === 1 ? styles.poRowAlt : null]}
                    >
                      {/* Column 1: PO Snapshot */}
                      <View style={[styles.cell, { flex: columnWidths[0] }]}>
                        <Text style={styles.poCode}>
                          {absoluteIndex}. {row?.poNo || "-"}
                        </Text>
                        <Text style={styles.bodyText}>
                          {row?.sector?.name || "No Sector"}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Type: {String(row?.purchaseType || "N/A").toUpperCase()}
                        </Text>
                        <Text style={styles.bodySubText}>
                          PO Date: {formatDate(row?.poDate)}
                        </Text>
                        {printTimestampEntries(row).map((entry) => (
                          <Text key={entry.label} style={styles.bodySubText}>
                            {entry.label}: {entry.value}
                          </Text>
                        ))}
                      </View>

                      {/* Column 2: Vendor & Terms */}
                      <View style={[styles.cell, { flex: columnWidths[1] }]}>
                        <Text style={[styles.itemName, { color: "#03010e" }]}>
                          {row?.vendor?.display_name || "Unknown Vendor"}
                        </Text>
                        {row?.concernPerson?.name && (
                          <Text style={styles.bodySubText}>
                            Concern: {row.concernPerson.name}
                            {row.concernPerson.empId ? ` (${row.concernPerson.empId})` : ""}
                          </Text>
                        )}
                        <Text style={styles.bodySubText}>Pay: {row?.paymentTerms || "N/A"}</Text>
                        <Text style={styles.bodySubText}>Delv: {row?.deliveryTerms || "N/A"}</Text>
                        <Text style={styles.bodySubText}>
                          Expected: {formatDate(row?.expectedDeliveryDate)}
                        </Text>
                      </View>

                      {/* Column 3: Reference Requisition */}
                      <View style={[styles.cell, { flex: columnWidths[2] }]}>
                        <Text style={styles.bodyText}>
                          Ref PR:{" "}
                          {row?.purchaseRequisition?.prNo ||
                            row?.prNo ||
                            row?.requisitionNo ||
                            "Direct PO"}
                        </Text>
                        {row?.quotation?.quotationNo && (
                          <Text style={styles.bodySubText}>
                            QTN: {row?.quotation?.quotationNo}
                          </Text>
                        )}
                        <Text style={styles.totalValue}>
                          {formatMoney(row?.grandTotal || 0)}
                        </Text>
                        {(() => {
                          const rowDiscount = Number(row?.discountAmount || 0);
                          const rowDiscountPercent = Number(row?.discountPercent || 0);
                          const rowVat = getItems(row).reduce((sum, item) => sum + Number(item?.vatAmount || 0), 0);
                          const rowTax =
                            row?.taxAmount !== undefined && row?.taxAmount !== null
                              ? Number(row.taxAmount)
                              : getItems(row).reduce((sum, item) => sum + Number(item?.taxAmount || 0), 0);
                          const parts = [];
                          if (rowDiscount > 0) {
                            parts.push(
                              `Disc: -${rowDiscount.toLocaleString()}${rowDiscountPercent > 0 ? ` (${rowDiscountPercent}%)` : ""}`,
                            );
                          }
                          if (rowVat > 0) parts.push(`VAT: ${rowVat.toLocaleString()}`);
                          if (rowTax > 0) parts.push(`Tax: ${rowTax.toLocaleString()}`);
                          return parts.length ? (
                            <Text style={styles.bodySubText}>{parts.join(" | ")}</Text>
                          ) : null;
                        })()}
                      </View>

                      {/* Column 4: Ordered Items */}
                      <View style={[styles.cell, { flex: columnWidths[3] }]}>
                        {previewItems.map((item, i) => (
                          <View
                            key={i}
                            style={[
                              styles.itemLine,
                              i === previewItems.length - 1 ? styles.itemLineLast : null,
                            ]}
                          >
                            <View style={styles.itemHeader}>
                              <Text style={styles.itemProductName}>
                                {item?.product?.productName || "Product"}
                              </Text>
                              <Text style={styles.itemQty}>
                                {Number(item?.quantity).toFixed(0)} {item?.unit?.name || "Pcs"}
                              </Text>
                            </View>
                            <Text style={styles.bodySubText}>
                              Rate: {formatMoney(item?.unitPrice)} | Recv: {Number(item?.receivedQty).toFixed(0)}
                            </Text>
                          </View>
                        ))}
                      </View>

                      {/* Column 5: Status */}
                      <View style={[styles.cell, { flex: columnWidths[4] }, styles.cellLast]}>
                        <View style={[styles.pill, { ...statusPalette }]}>
                          <Text style={[styles.pillText, { color: statusPalette.color }]}>
                            {String(row?.status || "DRAFT").replace(/_/g, " ").toUpperCase()}
                          </Text>
                        </View>
                        {row?.receivedPercentage && (
                          <Text style={[styles.bodySubText, { marginTop: 4, fontWeight: "bold" }]}>
                            Recv: {row.receivedPercentage}%
                          </Text>
                        )}
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No purchase orders available.</Text>
              )}
            </View>

            {/* Totals Breakdown Section */}
            <View style={styles.totalsBreakdownWrap}>
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Subtotal</Text>
                <Text style={styles.totalsValue}>{formatMoney(totalSubtotalSum)}</Text>
              </View>
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Discount Amount</Text>
                <Text style={styles.totalsValue}>-{formatMoney(totalDiscountSum)}</Text>
              </View>
              {totalFreightSum > 0 && (
                <View style={styles.totalsRow}>
                  <Text style={styles.totalsLabel}>Freight Charges</Text>
                  <Text style={styles.totalsValue}>{formatMoney(totalFreightSum)}</Text>
                </View>
              )}
              {totalDeliverySum > 0 && (
                <View style={styles.totalsRow}>
                  <Text style={styles.totalsLabel}>Delivery Expense</Text>
                  <Text style={styles.totalsValue}>{formatMoney(totalDeliverySum)}</Text>
                </View>
              )}
              {totalOtherSum > 0 && (
                <View style={styles.totalsRow}>
                  <Text style={styles.totalsLabel}>Other Charges</Text>
                  <Text style={styles.totalsValue}>{formatMoney(totalOtherSum)}</Text>
                </View>
              )}
              {totalAdditionalSum > 0 && (
                <View style={styles.totalsRow}>
                  <Text style={styles.totalsLabel}>Additional Expense</Text>
                  <Text style={styles.totalsValue}>{formatMoney(totalAdditionalSum)}</Text>
                </View>
              )}
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Total VAT</Text>
                <Text style={styles.totalsValue}>{formatMoney(totalVatSum)}</Text>
              </View>
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Total Tax</Text>
                <Text style={styles.totalsValue}>{formatMoney(totalTaxSum)}</Text>
              </View>
              <View style={[styles.totalsRow, styles.totalsRowLast, styles.totalsHighlight]}>
                <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>Grand Total</Text>
                <Text style={styles.totalsValue}>{formatMoney(totalGrandSum)}</Text>
              </View>
            </View>

            {/* Footer Signatures */}
            {rows.length > 0 && (
              <>
                <View style={styles.totalsBar}>
                  <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                    Grand Totals Summary ({rows.length} Orders)
                  </Text>
                  <Text style={styles.totalsAmount}>{formatMoney(totalGrandSum)}</Text>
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
              leftText="SCM purchase order verification report"
            />
      </Page>
    </Document>
  );
}

export default PurchaseOrderPrint;