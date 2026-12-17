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
  headerCellSubText: {
    fontSize: 6.5,
    color: "#cbd5e1",
    marginTop: 2,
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
  pillTextSmall: {
    fontSize: 5.5,
    fontWeight: "bold",
  },
  receivedItemsTitle: {
    fontSize: 9,
    fontWeight: "bold",
    color: "#0f172a",
    marginBottom: 4,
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
    gap: 6,
  },
  itemName: {
    flex: 1,
    fontSize: 7.5,
    fontWeight: "bold",
    color: "#0f172a",
  },
  itemQty: {
    fontSize: 7.5,
    fontWeight: "bold",
    textAlign: "right",
    flexShrink: 0,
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

function formatMoney(value) {
  return `${Number(value || 0).toLocaleString()}`;
}

function formatQty(value) {
  return Number(value || 0).toLocaleString();
}

function getAllItems(row = {}) {
  if (Array.isArray(row?.items) && row.items.length) {
    return row.items;
  }
  const chunks = Array.isArray(row?.chunks) ? row.chunks : [];
  return chunks.flatMap((chunk) =>
    Array.isArray(chunk?.items) ? chunk.items : [],
  );
}

function getChunkCount(row = {}) {
  return Number(
    row?.chunksCount || (Array.isArray(row?.chunks) ? row.chunks.length : 0),
  );
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "completed":
    case "stock_posted":
      return {
        backgroundColor: "#dcfce7",
        borderColor: "#86efac",
        color: "#166534",
      };
    case "pending_qc":
    case "partially_received":
    case "in_progress":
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

// ---------------------------------------------------------------------------
// Date-scoped chunks: unload bill is paid per chunk (per delivery), so when a
// date range is applied we only count the chunks whose own date is in range,
// not the whole parent GRN.
// ---------------------------------------------------------------------------
function toDay(value) {
  return value ? String(value).slice(0, 10) : "";
}

function chunkInRange(chunk, filters = {}) {
  const field =
    filters?.dateRangeType === "posted"
      ? chunk?.stockPostedAt || chunk?.grnDate
      : chunk?.grnDate;
  const day = toDay(field);
  if (!day) return true;
  const start = toDay(filters?.startDate);
  const end = toDay(filters?.endDate);
  if (start && day < start) return false;
  if (end && day > end) return false;
  return true;
}

function scopeRowToDateRange(row = {}, filters = {}) {
  const hasRange = Boolean(filters?.startDate || filters?.endDate);
  const chunks = Array.isArray(row?.chunks) ? row.chunks : [];
  if (!hasRange || chunks.length === 0) return row;

  const scopedChunks = chunks.filter((c) => chunkInRange(c, filters));
  const items = scopedChunks.flatMap((c) =>
    Array.isArray(c?.items) ? c.items : [],
  );
  const sum = (key) => items.reduce((t, i) => t + Number(i?.[key] || 0), 0);
  const unloadBill = scopedChunks.reduce(
    (t, c) => t + Number(c?.unloadBill || 0),
    0,
  );

  return {
    ...row,
    chunks: scopedChunks,
    items: [],
    unloadBill,
    totalUnloadBill: unloadBill,
    totalReceivedQty: sum("receivedQty"),
    totalAcceptedQty: sum("acceptedQty"),
    totalRejectedQty: sum("rejectedQty"),
    totals: {
      received: sum("receivedQty"),
      accepted: sum("acceptedQty"),
      rejected: sum("rejectedQty"),
    },
  };
}

function formatFilters(filters = {}) {
  const entries = [];

  if (filters.search) entries.push(`Search: ${filters.search}`);
  if (filters.status) entries.push(`Status: ${filters.status}`);
  if (filters.vendorId) entries.push(`Vendor`);
  if (filters.sectorId) entries.push(`Sector`);
  if (filters.companyId) entries.push(`Company`);
  if (filters.poId) entries.push(`Purchase Order`);

  if (filters.startDate || filters.endDate) {
    entries.push(
      `${filters.dateRangeType === "posted" ? "Stock Posted" : "GRN"}: ${
        filters.startDate || "..."
      } → ${filters.endDate || "..."}`,
    );
  }

  return entries.join(" | ");
}

function GrnPrint({
  data = [],
  printRecord = null,
  config = null,
  filters = {},
  orientation: orientationProp = null,
}) {
  const snapshot = printRecord?.snapshot || {};

  const orientation = resolvePrintOrientation(
    orientationProp,
    snapshot,
    config,
    "portrait",
  );
  const isLandscape = orientation === "landscape";

  // Adjusted 6-column layout matching the new index visible specs
  const columnWidths = isLandscape
    ? [0.5, 1.2, 1.2, 1.0, 2.3, 0.9, 0.9]
    : [0.4, 1.1, 1.0, 0.9, 2.0, 0.8, 0.8];

  const resolvedFilters =
    snapshot?.filters || snapshot?.searchParams || filters;

  const sourceRows =
    Array.isArray(snapshot?.rows) && snapshot.rows.length
      ? snapshot.rows
      : data;

  // Count only the chunks (deliveries) that fall inside the selected date range
  const hasDateRange = Boolean(
    resolvedFilters?.startDate || resolvedFilters?.endDate,
  );
  const rows = sourceRows
    .map((row) => ({ scoped: scopeRowToDateRange(row, resolvedFilters), row }))
    .filter(({ scoped, row }) => {
      const hadChunks = Array.isArray(row?.chunks) && row.chunks.length > 0;
      // parent has chunks but none fall in the range -> not part of this report
      return !(hasDateRange && hadChunks && scoped.chunks.length === 0);
    })
    .map(({ scoped }) => scoped);

  const totalUnloadBill = rows.reduce(
    (sum, row) => sum + Number(row?.unloadBill || row?.totalUnloadBill || 0),
    0,
  );

  const totalItemAmountSum = rows.reduce(
    (sum, row) =>
      sum +
      getAllItems(row).reduce(
        (itemSum, item) => itemSum + Number(item?.totalAmount || 0),
        0,
      ),
    0,
  );

  const subtotal = totalItemAmountSum + totalUnloadBill;
  const taxRate = Number(config?.taxRate || 0);
  const taxAmount = (subtotal * taxRate) / 100;
  const discount = Number(config?.discount || 0);
  const other = Number(config?.other || 0);
  const grandTotal = subtotal + taxAmount + other - discount;

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle ||
    config?.reportTitle ||
    "Goods Receipt Note (GRN) Summary Report";

  const preparedBy =
    printRecord?.createdBy?.name || rows[0]?.receivedByUser?.name || "N/A";
  const reviewedBy =
    printRecord?.submittedBy?.name || rows[0]?.verifiedByUser?.name || "N/A";
  const approvedBy = printRecord?.approvedBy?.name || "N/A";

  const filtersLabel = formatFilters(resolvedFilters);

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
                value={
                  printRecord?.barcodeValue ||
                  printRecord?.verificationCode ||
                  "—"
                }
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

        {/* Table Header */}
        <View style={styles.tableHeader} fixed>
          {[
            { label: "S/N" },
            { label: "GRN Code" },
            { label: "Vendor / PO" },
            { label: "Sector / Company" },
            {
              label: "Received Items",
              sub: "Qty (Rec / Acc / Rej)",
            },
            { label: "Unload Bill" },
            { label: "Status" },
          ].map((col, index) => (
            <View
              key={col.label}
              style={[
                styles.headerCell,
                { flex: columnWidths[index] },
                index === 6 ? styles.headerCellLast : null,
              ]}
            >
              <Text style={styles.headerCellText}>{col.label}</Text>
              {col.sub ? (
                <Text style={styles.headerCellSubText}>{col.sub}</Text>
              ) : null}
            </View>
          ))}
        </View>

        {/* Table Body */}
        <View>
          {rows.length > 0 ? (
            rows.map((row, rowIndex) => {
              const statusPalette = getStatusPalette(row?.status);
              const items = getAllItems(row);
              const previewItems = items;
              const absoluteIndex = rowIndex + 1;
              const chunkCount = getChunkCount(row);
              const totalItems = row?.totalItems ?? items.length ?? 0;

              return (
                <View
                key={row?.id ?? rowIndex}
                style={[
                  styles.requestRow,
                  rowIndex % 2 === 1 ? styles.requestRowAlt : null,
                ]}
              >
                  {/* Serial No Column */}
                  <View style={[styles.cell, { flex: columnWidths[0] }]}>
                    <Text style={styles.requestCode}>{absoluteIndex}</Text>
                  </View>

                  {/* GRN Code Column */}
                  <View style={[styles.cell, { flex: columnWidths[1] }]}>
                    <Text style={styles.requestCode}>
                      {row?.grnNo || row?.code || "-"}
                    </Text>
                    <Text style={styles.bodyText}>
                      {formatDate(row?.grnDate)}
                    </Text>
                    {row?.qcReference ? (
                      <Text style={styles.bodySubText}>
                       {row.qcReference}
                      </Text>
                    ) : null}
                    {printTimestampEntries(row).map((entry) => (
                      <Text key={entry.label} style={styles.bodySubText}>
                        {entry.label}: {entry.value}
                      </Text>
                    ))}
                    {/* <Text style={styles.bodySubText}>
                      Chunks: {chunkCount} | Items: {totalItems}
                    </Text> */}
                  </View>

                  {/* Vendor / PO Column */}
                  <View style={[styles.cell, { flex: columnWidths[2] }]}>
                    <Text style={styles.bodyText}>
                       {row?.vendorName || row?.vendor?.display_name || "N/A"}
                    </Text>
                    <Text style={styles.bodyText}>
                      {row?.poRef || row?.purchaseOrder?.poNo || "N/A"}
                    </Text>
                    <Text style={styles.bodySubText}>
                      Rec By: {row?.receivedByUser?.name || row?.receivedBy?.name || "-"}
                    </Text>
                  </View>

                  {/* Sector / Company Column */}
                  <View style={[styles.cell, { flex: columnWidths[3] }]}>
                    <Text style={styles.bodyText}>
                      {row?.sectorName || row?.sector?.name || "-"}
                    </Text>
                    <Text style={styles.bodySubText}>
                      {row?.companyName || row?.company?.name || "-"}
                    </Text>
                  </View>

                  {/* Received Items & Qty (Rec / Acc / Rej) Column */}
                  <View style={[styles.cell, { flex: columnWidths[4] }]}>
                    <Text style={styles.receivedItemsTitle}>Received Items</Text>
                    <Text
                      style={[
                        styles.bodySubText,
                        { fontWeight: "bold", marginBottom: 4 },
                      ]}
                    >
                      Qty (Rec:{" "}
                      {formatQty(row?.totalReceivedQty || row?.totals?.received)} |
                      Acc:{" "}
                      {formatQty(row?.totalAcceptedQty || row?.totals?.accepted)} |
                      Rej:{" "}
                      {formatQty(row?.totalRejectedQty || row?.totals?.rejected)})
                    </Text>

                    {previewItems.length ? (
                      previewItems.map((item, i) => (
                        <View
                          key={item?.id || i}
                          style={[
                            styles.itemLine,
                            i === previewItems.length - 1
                              ? styles.itemLineLast
                              : null,
                          ]}
                        >
                          <View style={styles.itemHeader}>
                            <Text style={styles.itemName}>
                              {item?.productName ||
                                item?.product?.productName ||
                                "Product"}
                            </Text>
                            <Text style={styles.itemQty}>
                              {formatQty(item?.receivedQty)} {item?.uomName || ""}
                            </Text>
                          </View>
                        </View>
                      ))
                    ) : (
                      <Text style={styles.bodySubText}>No items loaded</Text>
                    )}
                  </View>

                  {/* Unload Bill Column */}
                  <View style={[styles.cell, { flex: columnWidths[5] }]}>
                    <Text style={styles.bodyText}>
                      {formatMoney(
                        row?.unloadBill || row?.totalUnloadBill || 0,
                      )}
                    </Text>
                  </View>

                  {/* Status Column with REQUIRES QC badge + Small status text */}
                  <View
                    style={[
                      styles.cell,
                      { flex: columnWidths[6] },
                      styles.cellLast,
                    ]}
                  >
                    <View
                      style={[
                        styles.pill,
                        {
                          backgroundColor: "#fef3c7",
                          borderColor: "#fde68a",
                          marginBottom: 4,
                        },
                      ]}
                    >
                      <Text style={[styles.pillTextSmall, { color: "#b45309" }]}>
                        REQUIRES QC
                      </Text>
                    </View>
                    <View style={[styles.pill, { ...statusPalette }]}>
                      <Text
                        style={[
                          styles.pillTextSmall,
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

        {/* Totals Breakdown */}
        <View style={styles.totalsBreakdownWrap}>
          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>Items Total</Text>
            <Text style={styles.totalsValue}>
              {formatMoney(totalItemAmountSum)}
            </Text>
          </View>

          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>Unload Bill Total</Text>
            <Text style={styles.totalsValue}>
              {formatMoney(totalUnloadBill)}
            </Text>
          </View>

          <View style={styles.totalsRow}>
            <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>
              Subtotal
            </Text>
            <Text style={[styles.totalsValue, { fontWeight: "bold" }]}>
              {formatMoney(subtotal)}
            </Text>
          </View>

          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>Tax Rate ({taxRate}%)</Text>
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

          <View
            style={[
              styles.totalsRow,
              styles.totalsRowLast,
              styles.totalsHighlight,
            ]}
          >
            <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>
              Total
            </Text>
            <Text style={styles.totalsValue}>{formatMoney(grandTotal)}</Text>
          </View>
        </View>

        {rows.length > 0 && (
          <>
            <View style={styles.totalsBar}>
              <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                Grand Totals ({rows.length} GRNs)
              </Text>
              <Text style={styles.totalsAmount}>
                {formatMoney(subtotal)}
              </Text>
            </View>

            <View style={styles.signatureRow}>
              <View style={styles.signatureBox}>
                <View style={styles.signatureLine} />
                <Text style={styles.signatureText}>Received By</Text>
                <Text style={styles.signatureSubText}>{preparedBy}</Text>
              </View>
              <View style={styles.signatureBox}>
                <View style={styles.signatureLine} />
                <Text style={styles.signatureText}>Verified By</Text>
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
          leftText="SCM goods receipt note (GRN) verification report"
        />
      </Page>
    </Document>
  );
}

export default GrnPrint;