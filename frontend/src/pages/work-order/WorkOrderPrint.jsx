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
  boldValue: {
    fontWeight: "bold",
    color: "#0f172a",
  },
  pill: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 4,
  },
  pillText: {
    fontSize: 6.7,
    fontWeight: "bold",
  },
  qtyGrid: {
    marginTop: 2,
  },
  qtyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 1,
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
});

const columnWidthsLandscape = [1.3, 1.5, 1.3, 1.4, 0.9];
const columnWidthsPortrait = [1.1, 1.3, 1.1, 1.2, 0.8];

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatMoney(value) {
  return `Tk ${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getWorkOrderCode(row = {}) {
  return row?.workOrderNo || row?.code || "-";
}

function getProductName(row = {}) {
  return row?.productName || row?.product?.productName || "-";
}

function getProductCode(row = {}) {
  return row?.product?.productId || row?.productId || "";
}

function getSectorName(row = {}) {
  return row?.sectorName || row?.sector?.name || "-";
}

function getDestinationSectorName(row = {}) {
  return (
    row?.destinationSectorName ||
    row?.destinationSector?.name ||
    "Same as production sector"
  );
}

function isCrossSector(row = {}) {
  const productionName = getSectorName(row);
  const destinationName = getDestinationSectorName(row);
  return Boolean(
    productionName &&
      destinationName &&
      destinationName !== "Same as production sector" &&
      productionName !== destinationName,
  );
}

function getPlannedQty(row = {}) {
  return Number(row?.plannedQty || 0);
}

function getCompletedQty(row = {}) {
  return Number(row?.completedQty || 0);
}

function getProgressPct(row = {}) {
  if (row?.progress != null && row?.progress !== "") {
    return Math.round(Number(row.progress));
  }
  const planned = getPlannedQty(row);
  const completed = getCompletedQty(row);
  return planned ? Math.round((completed / planned) * 100) : 0;
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "completed":
    case "closed":
      return { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" };
    case "in_progress":
    case "released":
    case "materials_allocated":
      return { backgroundColor: "#dbeafe", borderColor: "#93c5fd", color: "#1d4ed8" };
    case "on_hold":
      return { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309" };
    case "cancelled":
      return { backgroundColor: "#fee2e2", borderColor: "#fca5a5", color: "#b91c1c" };
    default:
      return { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" };
  }
}

function formatFilters(filters = {}) {
  const entries = [];
  if (filters.workOrderNo) entries.push(`WO No: ${filters.workOrderNo}`);
  if (filters.status) entries.push(`Status: ${humanize(filters.status)}`);
  if (filters.sectorId) entries.push(`Sector`);
  if (filters.productionType) entries.push(`Type: ${filters.productionType}`);
  if (filters.productId) entries.push(`Product`);
  if (filters.startDate || filters.endDate) {
    entries.push(`Planned: ${filters.startDate || "..."} → ${filters.endDate || "..."}`);
  }
  return entries.join(" | ");
}

export default function WorkOrderPrint({
  data = [],
  printRecord = null,
  config = null,
  filters = {},
  orientation: orientationProp = null,
}) {
  const snapshot = printRecord?.snapshot || {};

  const orientation =
    String(
      orientationProp || snapshot?.orientation || config?.orientation || "portrait",
    ).toLowerCase() === "landscape"
      ? "landscape"
      : "portrait";

  const isLandscape = orientation === "landscape";
  const columnWidths = isLandscape ? columnWidthsLandscape : columnWidthsPortrait;

  // Every selected/filtered work order, not just the first one.
  const rows =
    Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;

  const totalPlannedQty = rows.reduce((sum, row) => sum + getPlannedQty(row), 0);
  const totalCompletedQty = rows.reduce((sum, row) => sum + getCompletedQty(row), 0);
  const totalRejectedQty = rows.reduce((sum, row) => sum + Number(row?.rejectedQty || 0), 0);
  const overallProgressPct = totalPlannedQty
    ? Math.round((totalCompletedQty / totalPlannedQty) * 100)
    : 0;
  const totalActualCost = rows.reduce((sum, row) => sum + Number(row?.totalActualCost || 0), 0);

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle = snapshot?.reportTitle || config?.reportTitle || "Work Order Summary Report";

  const preparedBy = printRecord?.createdBy?.name || rows[0]?.createdByName || "N/A";
  const supervisorBy = printRecord?.submittedBy?.name || rows[0]?.supervisorName || "N/A";
  const approvedBy = printRecord?.approvedBy?.name || rows[0]?.approvedByName || "N/A";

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
            "Work Order",
            "Product / BOM",
            "Sector Flow",
            "Quantities & Progress",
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
              const statusPalette = getStatusPalette(row?.status);
              const progressPct = getProgressPct(row);
              const crossSector = isCrossSector(row);
              const absoluteIndex = rowIndex + 1;

              return (
                <View
                  key={row?.id ?? rowIndex}
                  style={[styles.entryRow, rowIndex % 2 === 1 ? styles.entryRowAlt : null]}
                  wrap={false}
                >
                  {/* Work Order */}
                  <View style={[styles.cell, { flex: columnWidths[0] }]}>
                    <Text style={styles.entryCode}>
                      {absoluteIndex}. {getWorkOrderCode(row)}
                    </Text>
                    <Text style={styles.bodyText}>{formatDate(row?.plannedStartDate)} → {formatDate(row?.plannedEndDate)}</Text>
                    <Text style={styles.bodySubText}>Priority: {humanize(row?.priority)}</Text>
                  </View>

                  {/* Product / BOM */}
                  <View style={[styles.cell, { flex: columnWidths[1] }]}>
                    <Text style={[styles.boldValue, { fontSize: 8.5 }]}>
                      {getProductName(row)}
                    </Text>
                    <Text style={styles.bodySubText}>{getProductCode(row) || "N/A"}</Text>
                    <Text style={styles.bodySubText}>
                      BOM: {row?.bomCode || row?.bom?.bomNo || "-"}
                    </Text>
                  <Text style={[styles.boldValue, { fontSize: 7.5 }]}>
                    Unit Cost: {row?.unitCost != null ? Number(row.unitCost).toFixed(2) : "-"}
                  </Text>
                  </View>

                  {/* Sector Flow */}
                  <View style={[styles.cell, { flex: columnWidths[2] }]}>
                    <Text style={styles.bodyText}>From: {getSectorName(row)}</Text>
                    <Text style={styles.bodyText}>To: {getDestinationSectorName(row)}</Text>
                    {crossSector ? (
                      <View style={[styles.pill, { backgroundColor: "#e0f2fe", borderColor: "#bae6fd" }]}>
                        <Text style={[styles.pillText, { color: "#0369a1" }]}>CROSS-SECTOR</Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Quantities & Progress */}
                  <View style={[styles.cell, { flex: columnWidths[3] }]}>
                    <View style={styles.qtyGrid}>
                      <View style={styles.qtyRow}>
                        <Text style={styles.bodySubText}>Planned:</Text>
                        <Text style={styles.bodyText}>
                          {getPlannedQty(row).toLocaleString()} {row?.uom || ""}
                        </Text>
                      </View>
                      <View style={styles.qtyRow}>
                        <Text style={[styles.bodySubText, { color: "#166534" }]}>Completed:</Text>
                        <Text style={[styles.bodyText, styles.boldValue, { color: "#166534" }]}>
                          {getCompletedQty(row).toLocaleString()} {row?.uom || ""}
                        </Text>
                      </View>
                      <View style={styles.qtyRow}>
                        <Text style={[styles.bodySubText, { color: "#b91c1c" }]}>Rejected:</Text>
                        <Text style={[styles.bodyText, styles.boldValue, { color: "#b91c1c" }]}>
                          {Number(row?.rejectedQty || 0).toLocaleString()} {row?.uom || ""}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Status */}
                  <View style={[styles.cell, { flex: columnWidths[4] }, styles.cellLast]}>
                    <View style={[styles.pill, { ...statusPalette, marginTop: 0 }]}>
                      <Text style={[styles.pillText, { color: statusPalette.color }]}>
                        {String(row?.status || "draft").toUpperCase()}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.totalValue,
                        { fontSize: 8, color: progressPct >= 100 ? "#166534" : "#0f172a" },
                      ]}
                    >
                      Progress: {progressPct}%
                    </Text>
                    {printTimestampEntries(row).map((entry) => (
                      <Text key={entry.label} style={styles.bodySubText}>
                        {entry.label}: {entry.value}
                      </Text>
                    ))}
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={styles.emptyState}>No work order records available.</Text>
          )}
        </View>

        {/* Footer Totals & Signatures */}
        {rows.length > 0 && (
          <>
            <View style={styles.totalsBar}>
              <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                Grand Totals ({rows.length} Work Orders, {totalCompletedQty.toLocaleString()} Completed /{" "}
                {totalRejectedQty.toLocaleString()} Rejected)
              </Text>
              <Text style={styles.totalsAmount}>Total Actual Cost: {formatMoney(totalActualCost)}</Text>
              <Text style={styles.totalsAmount}>Overall Progress: {overallProgressPct}%</Text>
            </View>

            <View style={styles.signatureRow}>
              <View style={styles.signatureBox}>
                <View style={styles.signatureLine} />
                <Text style={styles.signatureText}>Prepared By</Text>
                <Text style={styles.signatureSubText}>{preparedBy}</Text>
              </View>
              <View style={styles.signatureBox}>
                <View style={styles.signatureLine} />
                <Text style={styles.signatureText}>Supervisor</Text>
                <Text style={styles.signatureSubText}>{supervisorBy}</Text>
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
          leftText="SCM work order summary verification report across all listed work orders"
        />
      </Page>
    </Document>
  );
}