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
  repairRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  repairRowAlt: {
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
  repairCode: {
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
  itemsTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
    paddingTop: 5,
    borderTopWidth: 1,
    borderTopColor: "#cbd5e1",
  },
  itemsTotalLabel: {
    fontSize: 7.3,
    fontWeight: "bold",
    color: "#0f172a",
  },
  itemsTotalValue: {
    fontSize: 9,
    fontWeight: "bold",
    color: "#03010e",
  },
  statusDays: {
    marginTop: 5,
    fontSize: 6.8,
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
  return Number(row?.itemsCount ?? row?.items_count ?? row?.totalItems ?? loadedCount ?? 0);
}

function getItemName(item = {}) {
  return item?.productName || item?.product?.productName || item?.name || "Product";
}

function getItemUom(item = {}) {
  return item?.uom || item?.unit?.name || item?.product?.unit?.name || "";
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "completed":
    case "approved":
    case "returned_to_stock":
      return {
        backgroundColor: "#dcfce7",
        borderColor: "#86efac",
        color: "#166534",
      };
    case "pending_approval":
    case "in_repair":
    case "in_progress":
      return {
        backgroundColor: "#dbeafe",
        borderColor: "#93c5fd",
        color: "#1d4ed8",
      };
    case "cancelled":
    case "rejected":
    case "failed":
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

const pickSectorName = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  return String(value?.name || value?.sectorName || value?.sector_name || "").trim();
};

function getReturnSectorName(row = {}) {
  return (
    pickSectorName(row?.returnSectorName) ||
    pickSectorName(row?.return_sector_name) ||
    pickSectorName(row?.returnSector) ||
    pickSectorName(row?.return_sector) ||
    "-"
  );
}

function getSourceSectorNames(row = {}) {
  const names = [];
  const add = (v) => {
    const n = pickSectorName(v);
    if (n && !names.includes(n)) names.push(n);
  };
  add(row?.sectorName);
  add(row?.sector_name);
  add(row?.sector);
  const qe = row?.quarantine_entry || row?.quarantineEntry || {};
  add(qe?.sector);
  add(qe?.sectorName);
  add(qe?.sector_name);
  // API only sends ids on quarantine_entry; if the source sector is the same as
  // the return sector we already have its name.
  const returnId = row?.returnSectorId ?? row?.return_sector?.id;
  if (!names.length && qe?.sectorId != null && String(qe.sectorId) === String(returnId)) {
    add(row?.return_sector || row?.returnSector);
  }
  const items = Array.isArray(row?.items) ? row.items : [];
  items.forEach((item) => {
    add(item?.sectorName);
    add(item?.sector_name);
    add(item?.sector);
    add(item?.stockSectorName);
    add(item?.stock?.sector);
    add(item?.quarantine?.sector);
  });
  return names.length ? names.join(", ") : "-";
}

// Days the order has been sitting in its current status.
// Uses the status-change timestamp if the API provides one, otherwise falls back
// to the last update, then the repair/created date.
function getDaysInStatus(row = {}) {
  const status = String(row?.status || "").toLowerCase();
  const statusDate =
    status === "in_repair" || status === "approved"
      ? row?.approvedAt
      : status === "completed" || status === "returned_to_stock"
        ? row?.completedAt
        : null;
  const since =
    row?.statusChangedAt ||
    row?.status_changed_at ||
    statusDate ||
    row?.updatedAt ||
    row?.updated_at ||
    row?.repairDate ||
    row?.createdAt ||
    row?.created_at;

  if (!since) return null;
  const parsed = dayjs(since);
  if (!parsed.isValid()) return null;

  return Math.max(0, dayjs().startOf("day").diff(parsed.startOf("day"), "day"));
}

function getRecheckSectorName(row = {}) {
  const qe = row?.quarantine_entry || row?.quarantineEntry || {};
  return (
    pickSectorName(qe?.quarantine_sector) ||
    pickSectorName(qe?.quarantineSector) ||
    pickSectorName(qe?.quarantineSectorName) ||
    pickSectorName(qe?.quarantine_sector_name) ||
    "-"
  );
}

function getFilterEntries(filters = {}) {
  const entries = [];

  if (filters.search) {
    entries.push(`Search: ${filters.search}`);
  }
  if (filters.status) {
    entries.push(`Status: ${humanize(filters.status)}`);
  }
  if (filters.repairType) {
    entries.push(`Type: ${humanize(filters.repairType)}`);
  }
  if (filters.sectorId) {
    entries.push("Sector");
  }
  if (filters.vendorId) {
    entries.push("Vendor");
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

function RepairOrderPrint({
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
  const rowChunks = chunkRows(rows, rowsPerPage);

  const totalItemsCount = rows.reduce((sum, row) => sum + getItemCount(row), 0);
  const totalQty = rows.reduce((sum, row) => sum + Number(row?.totalQty || 0), 0);
  const totalEstimatedCost = rows.reduce((sum, row) => sum + Number(row?.estimatedCost || 0), 0);

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle || config?.reportTitle || "Repair Order Summary Report";
  const preparedBy =
    printRecord?.createdBy?.name ||
    rows[0]?.createdByName ||
    "N/A";
  const reviewedBy =
    printRecord?.submittedBy?.name ||
    rows[0]?.completedByName ||
    "N/A";
  const approvedBy =
    printRecord?.approvedBy?.name ||
    rows[0]?.approvedByName ||
    "N/A";
  const filterEntries = getFilterEntries(filters);

  return (
    <Document>
      {rowChunks.map((pageRows, pageIndex) => {
        const isLastPage = pageIndex === rowChunks.length - 1;

        return (
          <Page
            key={`repair-order-summary-${pageIndex}`}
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
            ) : (
              <View style={styles.continuationHeader}>
                <Text style={styles.continuationTitle}>{reportTitle}</Text>
                <Text style={styles.continuationMeta}>
                  Page {pageIndex + 1} of {rowChunks.length}
                </Text>
              </View>
            )}

            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {["Repair Snapshot", "Workshop / Type", "Sector", "Associated Items", "Status"].map(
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

              {pageRows.length > 0 ? (
                pageRows.map((row, rowIndex) => {
                  const items = getItems(row);
                  const statusPalette = getStatusPalette(row?.status);
                  const absoluteIndex = pageIndex * rowsPerPage + rowIndex + 1;
                  const daysInStatus = getDaysInStatus(row);
                  const { createdAt, updatedAt } = resolvePrintTimestamps(row);

                  return (
                    <View
                      key={row?.id || row?.code || row?.repairNo || `repair-${absoluteIndex}`}
                      style={[
                        styles.repairRow,
                        rowIndex % 2 === 1 ? styles.repairRowAlt : null,
                      ]}
                      wrap={false}
                    >
                      <View style={[styles.cell, { flex: columnWidths[0] }]}>
                        <Text style={styles.repairCode}>
                          {absoluteIndex}. {row?.code || row?.repairNo || "-"}
                        </Text>
                        <Text style={styles.bodySubText}>Date: {formatDate(row?.repairDate)}</Text>
                        <Text style={styles.bodySubText}>
                          {row?.quarantine_entry?.entryNo || row?.quarantineCode || "-"}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Created At: {formatPrintTimestamp(createdAt)}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Updated At: {formatPrintTimestamp(updatedAt)}
                        </Text>
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[1] }]}>
                        <View style={[styles.pill, { marginTop: 0, ...statusPalette }]}>
                          <Text style={[styles.pillText, { color: statusPalette.color }]}>
                            {humanize(row?.repairType || "internal").toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.bodyText}>{row?.repairVendorName || "-"}</Text>
                        <Text style={styles.bodySubText}>
                          Return: {getReturnSectorName(row)}
                        </Text>
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[2] }]}>
                        <Text style={styles.bodySubText}> Sector</Text>
                        <Text style={styles.bodyText}>{getSourceSectorNames(row)}</Text>
                        <Text style={[styles.bodySubText, { marginTop: 5 }]}>Repair Sector</Text>
                        <Text style={styles.bodyText}>{getRecheckSectorName(row)}</Text>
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
                                  itemIndex === items.length - 1 ? styles.itemLineLast : null,
                                ]}
                                wrap={false}
                              >
                                <View style={styles.itemHeader}>
                                  <Text style={styles.itemName}>{getItemName(item)}</Text>
                                  <Text style={styles.itemQty}>
                                    {formatQty(item?.quantity)} {uom}
                                  </Text>
                                </View>
                                <Text style={styles.itemMeta}>
                                  {humanize(item?.repairOutcome)}
                                  {"  "}Repaired {formatQty(item?.repairedQty)}
                                  {"  "}Failed {formatQty(item?.failedQty)}
                                </Text>
                              </View>
                            );
                          })
                        ) : (
                          <Text style={styles.bodySubText}>No item lines loaded</Text>
                        )}
                        <View style={styles.itemsTotalRow}>
                          <Text style={styles.itemsTotalLabel}>Total Qty</Text>
                          <Text style={styles.itemsTotalValue}>{formatQty(row?.totalQty)}</Text>
                        </View>
                      </View>

                      <View style={[styles.cell, { flex: columnWidths[4] }, styles.cellLast]}>
                        <View style={[styles.pill, { marginTop: 0, ...statusPalette }]}>
                          <Text style={[styles.pillText, { color: statusPalette.color }]}>
                            {humanize(row?.status || "draft").toUpperCase()}
                          </Text>
                        </View>
                        {daysInStatus !== null ? (
                          <Text style={styles.statusDays}>
                            {daysInStatus} {daysInStatus === 1 ? "day" : "days"} in status
                          </Text>
                        ) : null}
                        <Text style={styles.bodySubText}>
                          Days: {formatQty(row?.estimatedDays)}
                        </Text>
                        <Text style={styles.bodySubText}>
                          Expected: {formatDate(row?.expectedCompletionDate)}
                        </Text>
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
                  <Text style={styles.totalsLabel}>Total Qty</Text>
                  <Text style={styles.totalsValue}>{formatQty(totalQty)}</Text>
                </View>
                <View style={[styles.totalsRow, styles.totalsRowLast, styles.totalsHighlight]}>
                  <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>Estimated Cost</Text>
                  <Text style={styles.totalsValue}>{formatMoney(totalEstimatedCost)}</Text>
                </View>
              </View>
            ) : null}

            {isLastPage && rows.length > 0 ? (
              <>
                <View style={styles.totalsBar}>
                  <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                    Grand Totals ({rows.length} Orders / {totalItemsCount} Item Lines)
                  </Text>
                  <Text style={styles.totalsAmount}>{formatMoney(totalEstimatedCost)}</Text>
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
            ) : null}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM repair order verification report with item-line detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}

export default RepairOrderPrint;