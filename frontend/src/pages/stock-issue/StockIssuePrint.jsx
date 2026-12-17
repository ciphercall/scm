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
  issueRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  issueRowAlt: {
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
  issueCode: {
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
  paddingVertical: 6,
  flexDirection: "column",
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
  paddingRight: 5,
  lineHeight: 1.4,
},

itemQty: {
  width: 55,
  fontSize: 7,
  fontWeight: "bold",
  textAlign: "right",
  lineHeight: 1.4,
},

itemMeta: {
  marginTop: 3,
  fontSize: 6.5,
  color: "#64748b",
  lineHeight: 1.5,
},

itemBatch: {
  marginTop: 2,
  fontSize: 6.3,
  color: "#64748b",
  lineHeight: 1.4,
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
  return item?.uom || item?.unit || item?.product?.unit?.name || "";
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "completed":
    case "issued":
    case "approved":
      return {
        backgroundColor: "#dcfce7",
        borderColor: "#86efac",
        color: "#166534",
      };
    case "pending_approval":
    case "partially_issued":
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

function getRouteLabel(row = {}) {
  const issueType = String(row?.issueType || "sector").toLowerCase();

  if (issueType === "department") {
    return row?.departmentName || "-";
  }
  if (issueType === "project") {
    return row?.projectName || "-";
  }
  if (issueType === "flock") {
    return row?.flockName || "-";
  }
  if (issueType === "employee") {
    return row?.employeeName || row?.requesterName || row?.employee?.name || "-";
  }
  if (issueType === "vehicle") {
    return (
      row?.vehicleNumberPlate ||
      row?.vehicleName ||
      row?.vehiclePlateNo ||
      row?.tVehicleNo ||
      row?.vehicle?.numberPlate ||
      row?.vehicle?.tVehicleNo ||
      row?.vehicle?.vehicleNo ||
      "-"
    );
  }

  return row?.sectorName || row?.sector?.name || "-";
}

function getFilterEntries(filters = {}) {
  const entries = [];

  if (filters.search) {
    entries.push(`Search: ${filters.search}`);
  }
  if (filters.status) {
    entries.push(`Status: ${humanize(filters.status)}`);
  }
  if (filters.issueType) {
    entries.push(`Type: ${humanize(filters.issueType)}`);
  }
  if (filters.sectorId) {
    entries.push("Sector");
  }
  if (filters.departmentId) {
    entries.push("Department");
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

function StockIssuePrint({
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

  const totalItemsCount = rows.reduce((sum, row) => sum + getItemCount(row), 0);
  const totalRequestedQty = rows.reduce((sum, row) => sum + Number(row?.totalRequestedQty || 0), 0);
  const totalIssuedQty = rows.reduce((sum, row) => sum + Number(row?.totalIssuedQty || 0), 0);
  const totalOutstandingQty = rows.reduce((sum, row) => sum + Number(row?.totalOutstandingQty || 0), 0);

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle || config?.reportTitle || "Stock Issue Summary Report";
  const preparedBy =
    printRecord?.createdBy?.name ||
    rows[0]?.createdByName ||
    rows[0]?.requestedByName ||
    "N/A";
  const reviewedBy = printRecord?.submittedBy?.name || rows[0]?.issuedByName || "N/A";
  const approvedBy = printRecord?.approvedBy?.name || rows[0]?.approvedByName || "N/A";
  const filterEntries = getFilterEntries(filters);

  return (
    <Document>
      <Page size="A4" orientation={orientation} style={styles.page} wrap>
        {/* Page number on every page */}
        <Text
          fixed
          style={{ position: "absolute", top: 8, right: 20, fontSize: 7.5, color: "#64748b" }}
          render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
        />

        {/* Company header (first page only, because it is not fixed) */}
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

        {/* Table */}
        <View style={styles.tableWrap}>
          {/* Header repeats on every page */}
          <View style={styles.tableHeader} fixed>
            {["Issue Snapshot", "Route / Destination", "Quantities", "Associated Items", "Status"].map(
              (label, index) => (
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
              ),
            )}
          </View>

          {rows.length > 0 ? (
            rows.map((row, rowIndex) => {
              const items = getItems(row);
              const statusPalette = getStatusPalette(row?.status);
              const absoluteIndex = rowIndex + 1;
              const primaryProduct =
                items[0]?.productName || items[0]?.product?.productName || "-";

              return (
                <View
                  key={row?.id || row?.code || `issue-${absoluteIndex}`}
                  style={[
                    styles.issueRow,
                    rowIndex % 2 === 1 ? styles.issueRowAlt : null,
                  ]}
                  wrap
                >
                  <View style={[styles.cell, { flex: columnWidths[0] }]}>
                    <Text style={styles.issueCode}>
                      {absoluteIndex}. {row?.code || row?.issueNo || "-"}
                    </Text>
                    <Text style={styles.bodyText}>{row?.sectorName || row?.sector?.name || "No sector"}</Text>
                    <Text style={styles.bodySubText}>Date: {formatDate(row?.issueDate)}</Text>
                    <Text style={styles.bodySubText}>Primary: {primaryProduct}</Text>
                    <Text style={styles.bodySubText}>{getItemCount(row)} item line(s)</Text>
                    {printTimestampEntries(row).map((entry) => (
                      <Text key={entry.label} style={styles.bodySubText}>
                        {entry.label}: {entry.value}
                      </Text>
                    ))}
                  </View>

                  <View style={[styles.cell, { flex: columnWidths[1] }]}>
                    <View style={[styles.pill, { marginTop: 0, ...statusPalette }]}>
                      <Text style={[styles.pillText, { color: statusPalette.color }]}>
                        {humanize(row?.issueType || "sector").toUpperCase()}
                      </Text>
                    </View>
                    <Text style={styles.bodyText}>{getRouteLabel(row)}</Text>
                    {row?.departmentName ? (
                      <Text style={styles.bodySubText}>Dept: {row.departmentName}</Text>
                    ) : null}
                    <Text style={styles.bodySubText}>Requested: {row?.requestedByName || "-"}</Text>
                    <Text style={styles.bodySubText}>Issued: {row?.issuedByName || "-"}</Text>
                  </View>

                  <View style={[styles.cell, { flex: columnWidths[2] }]}>
                    <Text style={styles.bodyText}>Requested</Text>
                    <Text style={styles.totalValue}>{formatQty(row?.totalRequestedQty)}</Text>
                    <Text style={styles.bodySubText}>Approved: {formatQty(row?.totalApprovedQty)}</Text>
                    <Text style={styles.bodySubText}>Issued: {formatQty(row?.totalIssuedQty)}</Text>
                    <Text style={styles.bodySubText}>Outstanding: {formatQty(row?.totalOutstandingQty)}</Text>
                  </View>

                  <View style={[styles.cell, { flex: columnWidths[3] }]}>
                    {items.length ? (
                      items.map((item, itemIndex) => {
                        const uom = getItemUom(item);

                        return (
                          <View
                              key={item?.id || `${getItemName(item)}-${itemIndex}`}
                              style={[
                                styles.itemLine,
                                itemIndex === items.length - 1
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
                                {formatQty(item?.requestedQty)} {uom}
                              </Text>
                            </View>

                            <Text style={styles.itemMeta}>
                              App {formatQty(item?.approvedQty)}
                              {"   "}
                              Iss {formatQty(item?.issuedQty)}
                              {"   "}
                              Ret {formatQty(item?.returnedQty)}
                            </Text>

                            {item?.batchNo ? (
                              <Text style={styles.itemBatch}>
                                Batch: {item.batchNo}
                              </Text>
                            ) : null}
                          </View>
                        );
                      })
                    ) : (
                      <Text style={styles.bodySubText}>
                        No item lines loaded
                      </Text>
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

        {/* Totals + signatures, kept together after the last row */}
        {rows.length > 0 ? (
          <View wrap={false}>
            <View style={styles.totalsBreakdownWrap}>
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Requested Qty</Text>
                <Text style={styles.totalsValue}>{formatQty(totalRequestedQty)}</Text>
              </View>
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Issued Qty</Text>
                <Text style={styles.totalsValue}>{formatQty(totalIssuedQty)}</Text>
              </View>
              <View style={[styles.totalsRow, styles.totalsRowLast, styles.totalsHighlight]}>
                <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>Outstanding Qty</Text>
                <Text style={styles.totalsValue}>{formatQty(totalOutstandingQty)}</Text>
              </View>
            </View>

            <View style={styles.totalsBar}>
              <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                Grand Totals ({rows.length} Issues / {totalItemsCount} Item Lines)
              </Text>
              <Text style={styles.totalsAmount}>{formatQty(totalIssuedQty)} issued</Text>
            </View>

            <View style={styles.signatureRow}>
              <View style={styles.signatureBox}>
                <View style={styles.signatureLine} />
                <Text style={styles.signatureText}>Prepared By</Text>
                <Text style={styles.signatureSubText}>{preparedBy}</Text>
              </View>
              <View style={styles.signatureBox}>
                <View style={styles.signatureLine} />
                <Text style={styles.signatureText}>Issued By</Text>
                <Text style={styles.signatureSubText}>{reviewedBy}</Text>
              </View>
              <View style={styles.signatureBox}>
                <View style={styles.signatureLine} />
                <Text style={styles.signatureText}>Approved By</Text>
                <Text style={styles.signatureSubText}>{approvedBy}</Text>
              </View>
            </View>
          </View>
        ) : null}

        <PdfPrintAuditFooter
          printRecord={printRecord}
          leftText="SCM stock issue verification report with item-line detail"
        />
      </Page>
    </Document>
  );
}

export default StockIssuePrint;