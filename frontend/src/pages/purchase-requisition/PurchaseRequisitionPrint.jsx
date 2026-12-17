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
    alignItems: "flex-start",
  },
  itemNameWrap: {
    flex: 1,
    minWidth: 0,
    paddingRight: 4,
  },
  itemName: {
    fontSize: 7.3,
    fontWeight: "bold",
    color: "#0f172a",
  },
  itemQtyWrap: {
    flexShrink: 0,
    maxWidth: 60,
  },
  itemQty: {
    fontSize: 7,
    fontWeight: "bold",
    textAlign: "right",
  },
  itemStockRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    marginTop: 2,
  },
  itemStockLabel: {
    fontSize: 6.2,
    fontWeight: "bold",
    color: "#047857",
    marginRight: 3,
  },
  itemStockText: {
    fontSize: 6.4,
    color: "#047857",
    marginRight: 6,
  },
  itemStockEmpty: {
    fontSize: 6.4,
    color: "#94a3b8",
  },
  itemRemarks: {
    marginTop: 1,
    fontSize: 6.4,
    color: "#64748b",
    // fontStyle: "italic",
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

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatMoney(value, currency = "BDT") {
  const symbol = currency === "BDT" ? "Tk" : currency || "Tk";
  return `${symbol} ${Number(value || 0).toLocaleString()}`;
}

function getItems(row = {}) {
  return Array.isArray(row?.items) ? row.items : [];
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

function getRequestCategories(row = {}) {
  return Array.from(
    new Set(
      getItems(row)
        .map((item) => getItemCategoryName(item))
        .filter(Boolean),
    ),
  );
}

function getAvailableStocks(item = {}) {
  return (Array.isArray(item?.availableSectorStocks) ? item.availableSectorStocks : [])
    .filter((stock) => Number(stock?.availableQty || 0) > 0);
}

function formatStockLine(stock = {}, fallbackUnit = "") {
  const qty = Number(stock?.availableQty || 0).toLocaleString();
  const unit = stock?.unit || fallbackUnit || "";
  return `${stock?.sectorName || "Sector"}: ${qty} ${unit}`.trim();
}

function getItemCount(row = {}) {
  const loadedCount = getItems(row).length;
  return Number(row?.itemsCount ?? loadedCount ?? 0);
}

function getSourceRequestNos(row = {}) {
  const refs = new Set();
  if (Array.isArray(row?.productRequestReferences)) {
    row.productRequestReferences.forEach((ref) => {
      if (ref?.requestNo) refs.add(ref.requestNo);
    });
  }
  getItems(row).forEach((item) => {
    if (item?.requestNo) {
      refs.add(item.requestNo);
    } else if (item?.remarks) {
      const match = String(item.remarks).match(/PRE-\d+-\d+/);
      if (match) refs.add(match[0]);
    }
  });
  return Array.from(refs);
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
    case "fully_ordered":
    case "closed":
      return {
        backgroundColor: "#dcfce7",
        borderColor: "#86efac",
        color: "#166534",
      };
    case "submitted":
    case "pending_sector_approval":
    case "pending_procurement_approval":
    case "partially_ordered":
    case "rfq_created":
    case "po_created":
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
      `${filters.dateRangeType === "created" ? "Created" : "Required"}: ${filters.startDate || "..."} → ${filters.endDate || "..."}`,
    );
  }

  return entries.join(" | ");
}

function PurchaseRequisitionPrint({ data = [], printRecord = null, config = null, filters = {}, orientation: orientationProp = null }) {
  const snapshot = printRecord?.snapshot || {};

  const orientation =
    String(orientationProp || snapshot?.orientation || config?.orientation || "landscape").toLowerCase() === "portrait"
      ? "portrait"
      : "landscape";
const isLandscape = orientation === "landscape";

  const columnWidths = isLandscape
    ? [1.5, 1.05, 1.1, 2.3, 0.95]
    : [1.2, 1, 1, 1.8, 0.8];

  const rows =
    Array.isArray(snapshot?.rows) && snapshot.rows.length
      ? snapshot.rows
      : data;

  // Priority: snapshot (baked into a generated barcode record, so the
  // filters used at generation time stay correct even if the live filter
  // bar changes afterward) > the live filters prop from the index page.
  const resolvedFilters = snapshot?.filters || snapshot?.searchParams || filters;
  const filtersLabel = formatFilters(resolvedFilters);

  const currency = rows[0]?.currency || "BDT";

  const totalAmountSum = rows.reduce(
    (sum, row) => sum + Number(row?.totalAmount || 0),
    0,
  );
  const taxAmountSum = rows.reduce(
    (sum, row) => sum + Number(row?.taxAmount || 0),
    0,
  );
  const grandTotalSum = rows.reduce(
    (sum, row) => sum + Number(row?.grandTotal ?? row?.totalAmount ?? 0),
    0,
  );

  const totalItemsCount = rows.reduce((sum, row) => sum + getItemCount(row), 0);
  const urgentCount = rows.reduce(
    (sum, row) =>
      sum +
      (["high", "urgent"].includes(String(row?.priority || "").toLowerCase())
        ? 1
        : 0),
    0,
  );

  const companyName =
    config?.companyName ||
    rows[0]?.company?.nameEn ||
    "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle ||
    config?.reportTitle ||
    "Purchase Requisition Summary Report";

  const preparedBy =
    printRecord?.createdBy?.name || rows[0]?.creator?.name || "N/A";
  const reviewedBy =
    printRecord?.submittedBy?.name || "N/A";
  const approvedBy =
    printRecord?.approvedBy?.name || rows[0]?.approver?.name || "N/A";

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
                "Requisition Snapshot",
                "Sector / Value",
                "Workflow",
                "Requested Items",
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
              {rows.length > 0 ? (
                rows.map((row, rowIndex) => {
                  const priorityPalette = getPriorityPalette(row?.priority);
                  const statusPalette = getStatusPalette(row?.status);
                  const items = getItems(row);
                  const sourceRequestNos = getSourceRequestNos(row);
                  const absoluteIndex = rowIndex + 1;
                  // One sub-row per item so page breaks fall between items (no big gaps)
                  const chunks = items.length ? items.map((it) => [it]) : [[]];

                  return (
                    <View
                      key={rowIndex}
                      style={[
                        styles.requestRow,
                        rowIndex % 2 === 1 ? styles.requestRowAlt : null,
                        { flexDirection: "column" },
                      ]}
                      wrap
                    >
                      {chunks.map((chunk, ci) => {
                        const first = ci === 0;
                        return (
                          <View key={ci} style={{ flexDirection: "row" }} wrap={false}>
                            <View style={[styles.cell, { flex: columnWidths[0] }]}>
                              {first ? (
                                <>
                                  <Text style={styles.requestCode}>
                                    {absoluteIndex}. {row?.prNo || "-"}
                                  </Text>
                                  <View style={[styles.pill, { marginTop: 5, ...priorityPalette }]}>
                                    <Text style={[styles.pillText, { color: priorityPalette.color }]}>
                                      {String(row?.prType || "standard").toUpperCase()}
                                    </Text>
                                  </View>
                                  <Text style={styles.bodySubText}>
                                    Source: {sourceRequestNos.length ? sourceRequestNos.join(", ") : "Direct Requisition"}
                                  </Text>
                                </>
                              ) : null}
                            </View>

                            <View style={[styles.cell, { flex: columnWidths[1] }]}>
                              {first ? (
                                <>
                                  {/* `Name (SectorCode)` — the code is HRM-assigned and read-only. */}
                                  <Text style={styles.bodyText}>Sector: {sectorLabel(row?.sector, "N/A")}</Text>
                                  <Text style={styles.bodyText}>Dept: {row?.department?.name || "N/A"}</Text>
                                  <Text style={styles.totalValue}>
                                    {formatMoney(row?.grandTotal ?? row?.totalAmount, row?.currency)}
                                  </Text>
                                  {printTimestampEntries(row).map((entry) => (
                                    <Text key={entry.label} style={styles.bodySubText}>
                                      {entry.label}: {entry.value}
                                    </Text>
                                  ))}
                                  {row?.note ? (
                                    <Text style={styles.bodySubText}>Note: {row.note}</Text>
                                  ) : null}
                                </>
                              ) : null}
                            </View>

                            <View style={[styles.cell, { flex: columnWidths[2] }]}>
                              {first ? (
                                <>
                                  <View style={[styles.pill, priorityPalette]}>
                                    <Text style={[styles.pillText, { color: priorityPalette.color }]}>
                                      {String(row?.priority || "medium").toUpperCase()}
                                    </Text>
                                  </View>
                                  <Text style={styles.bodyText}>Required: {formatDate(row?.requiredDate)}</Text>
                                  <Text style={styles.bodySubText}>
                                    Requester: {row?.creator?.name || "Unknown"}
                                  </Text>
                                </>
                              ) : null}
                            </View>

                            <View style={[styles.cell, { flex: columnWidths[3] }]}>
                              {chunk.length ? (
                                chunk.map((item) => (
                                  <View
                                    key={ci}
                                    style={[
                                      styles.itemLine,
                                      ci === items.length - 1 ? styles.itemLineLast : null,
                                    ]}
                                  >
                                    <View style={styles.itemHeader}>
                                      <View style={styles.itemNameWrap}>
                                        <Text style={styles.itemName}>
                                          {item?.product?.productName || "Product"}
                                        </Text>
                                      </View>
                                      <View style={styles.itemQtyWrap}>
                                        <Text style={styles.itemQty}>
                                          {item?.quantity} {item?.uomName}
                                        </Text>
                                      </View>
                                    </View>
                                    <View style={styles.itemStockRow}>
                                      <Text style={styles.itemStockLabel}>AVAILABLE:</Text>
                                      {getAvailableStocks(item).length ? (
                                        getAvailableStocks(item).map((stock, stockIndex) => (
                                          <Text key={stockIndex} style={styles.itemStockText}>
                                            {formatStockLine(stock, item?.uomName)}
                                          </Text>
                                        ))
                                      ) : (
                                        <Text style={styles.itemStockEmpty}>No available stock</Text>
                                      )}
                                    </View>
                                    {item?.remarks ? (
                                      <Text style={styles.itemRemarks}>Remarks: {item.remarks}</Text>
                                    ) : null}
                                  </View>
                                ))
                              ) : (
                                <Text style={styles.bodySubText}>No items</Text>
                              )}
                            </View>

                            <View style={[styles.cell, { flex: columnWidths[4] }, styles.cellLast]}>
                              {first ? (
                                <View style={[styles.pill, { ...statusPalette }]}>
                                  <Text style={[styles.pillText, { color: statusPalette.color }]}>
                                    {String(row?.status || "draft").replace(/_/g, " ").toUpperCase()}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No data available.</Text>
              )}
            </View>

            <View style={styles.totalsBreakdownWrap}>
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Subtotal</Text>
                <Text style={styles.totalsValue}>{formatMoney(totalAmountSum, currency)}</Text>
              </View>

              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Tax</Text>
                <Text style={styles.totalsValue}>{formatMoney(taxAmountSum, currency)}</Text>
              </View>

              <View style={[styles.totalsRow, styles.totalsRowLast, styles.totalsHighlight]}>
                <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>Grand Total</Text>
                <Text style={styles.totalsValue}>
                  {formatMoney(grandTotalSum, currency)}
                </Text>
              </View>
            </View>

            {/* Footer Totals & Signatures */}
            {rows.length > 0 && (
              <>
                <View style={styles.totalsBar}>
                  <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                    Grand Totals ({rows.length} Requisitions)
                  </Text>
                  <Text style={styles.totalsAmount}>
                    {formatMoney(grandTotalSum, currency)}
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

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM purchase requisition verification report"
            />
      </Page>
    </Document>
  );
}

export default PurchaseRequisitionPrint;