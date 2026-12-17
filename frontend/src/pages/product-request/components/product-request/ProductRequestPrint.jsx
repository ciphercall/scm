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
  summaryRow: {
    flexDirection: "row",
    marginTop: 10,
    marginBottom: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#f8fafc",
  },
  summaryHalf: {
    width: "50%",
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  summaryCard: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    marginBottom: 6,
    paddingHorizontal: 8,
    paddingVertical: 7,
    backgroundColor: "#ffffff",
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
function ProductRequestPrint({ data = [], printRecord = null, config = null, filters = {} }) {  const snapshot = printRecord?.snapshot || {};

const [orientation, setOrientation] = useState(
  config?.orientation || "portrait"
);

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

function formatMoney(value) {
  return `Tk ${Number(value || 0).toLocaleString()}`;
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
      : data;
  const rowsPerPage = Math.max(1, Number(config?.rowsPerPage) || 4);
  const rowChunks = chunkRows(rows, rowsPerPage);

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



  const companyName = config?.companyName || "Demo Company";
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


  return (
    <Document>
      {rowChunks.map((pageRows, pageIndex) => {
        const isLastPage = pageIndex === rowChunks.length - 1;

        

        return (
          <Page
            key={`page-${pageIndex}`}
            size="A4"
            orientation="orientation"
            style={styles.page}
          >
            {/* Header Section */}
            <View style={styles.headerBand}>
              <View style={styles.logoContainer}>
                {logo ? (
                  <Image src={logo} style={styles.logo} />
                ) : (
                  <Text style={styles.fallbackText}>LOGO</Text>
                )}
              </View>
              <View style={styles.companyInfoWrap}>
                <Text style={styles.companyName}>{companyName}</Text>
                <Text style={styles.companyMeta}>
                  OFFICE: 123 Business Avenue, Suite 100, Demo City.
                </Text>
                <Text style={styles.companyMeta}>
                  Phone: +1 555 0100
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
                  <Text style={{
                    fontSize: 8,
                    marginTop: 4,
                    textAlign: "center",
                    color: "#475569"
                  }}>
                    Filters: {formatFilters(filters)}
                  </Text>
                ) : null}
              </View>
            </View>

            {/* Summary Row - Only on first page */}
            {pageIndex === 0 && (
              <View style={styles.summaryRow}>
                <View style={styles.summaryHalf}>
                  <View style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>VISIBLE REQUESTS</Text>
                    <Text style={styles.summaryValue}>{rows.length}</Text>
                  </View>
                  <View style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>
                      ITEM LINES IN REPORT
                    </Text>
                    <Text style={styles.summaryValue}>{totalItemsCount}</Text>
                  </View>
                </View>
                <View style={styles.summaryHalf}>
                  <View style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>
                      HIGH / URGENT REQUESTS
                    </Text>
                    <Text style={styles.summaryValue}>{urgentCount}</Text>
                  </View>
                  <View style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>ESTIMATED AMOUNT</Text>
                    <Text style={styles.summaryValue}>
                      {formatMoney(totalAmountSum)}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* Table */}
            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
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

              {pageRows.length > 0 ? (
                pageRows.map((row, rowIndex) => {
                  const priorityPalette = getPriorityPalette(row?.priority);
                  const statusPalette = getStatusPalette(row?.status);
                  const items = getItems(row);
                  const requestCategories = getRequestCategories(row);
                  const previewItems = items.slice(0, 4);
                  const absoluteIndex = pageIndex * rowsPerPage + rowIndex + 1;

                  return (
                    <View
                      key={rowIndex}
                      style={[
                        styles.requestRow,
                        rowIndex % 2 === 1 ? styles.requestRowAlt : null,
                      ]}
                      wrap={false}
                    >
                      <View style={[styles.cell, { flex: columnWidths[0] }]}>
                        <Text style={styles.requestCode}>
                          {absoluteIndex}. {row?.requestNo || "-"}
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
                          {sectorLabel(row?.sector, "No sector")}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Reason: {row?.reason || "Not provided"}
                        </Text>
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[1] }]}>
                        <Text style={styles.bodyText}>
                          Dept: {row?.department?.name || "N/A"}
                        </Text>
                        <Text style={styles.bodyText}>
                          Project: {row?.project?.projectName || "N/A"}
                        </Text>
                        <Text style={styles.totalValue}>
                          {formatMoney(row?.totalAmount || 0)}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Created: {formatDate(row?.createdAt)}
                        </Text>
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
                              <Text style={styles.itemName}>
                                {item?.product?.productName || "Product"}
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

            {/* Footer Totals & Signatures - Only on last page */}
            {isLastPage && rows.length > 0 && (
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

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="Demo product request verification report"
            />
          </Page>
        );
      })}
    </Document>
  );
}

export default ProductRequestPrint;
