import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { filterPdfColumns } from "@/components/printing/pdfVisibility";
import { printTimestampEntries } from "@/components/printing/printTimestamps";

const OFFICE_ADDRESS = "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.";


const styles = StyleSheet.create({
  page: {
    paddingTop: 20,
    paddingBottom: 34,
    paddingHorizontal: 20,
    fontSize: 8,
    fontFamily: "NotoSansBengali",
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  logoBox: {
    width: 150,
    minHeight: 88,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    padding: 8,
    backgroundColor: "#ffffff",
  },
  logoImage: {
    width: "100%",
    height: 58,
    objectFit: "contain",
  },
  companyWrap: {
    flex: 1,
    alignItems: "center",
    paddingTop: 4,
    paddingHorizontal: 12,
  },
  companyName: {
    fontSize: 18,
    fontWeight: "bold",
    textAlign: "center",
  },
  companyMeta: {
    marginTop: 4,
    fontSize: 8.4,
    color: "#475569",
    textAlign: "center",
  },
  barcodePanel: {
    width: 185,
    minHeight: 88,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    alignItems: "center",
    backgroundColor: "#ffffff",
  },
    signerList: {
    marginTop: 8,
    width: "100%",
  },
  signerLine: {
    fontSize: 7,
    color: "#334155",
    marginBottom: 3,
  },
  panelMeta: {
    marginTop: 6,
    fontSize: 6.8,
    color: "#64748b",
    textAlign: "center",
  },
  titleWrap: {
    marginTop: 12,
    marginBottom: 10,
    alignItems: "center",
  },
  titleText: {
    fontSize: 16,
    fontWeight: "bold",
    textAlign: "center",
  },
  titleSubText: {
    marginTop: 3,
    fontSize: 8,
    color: "#64748b",
    textAlign: "center",
  },
  modeBadge: {
    alignSelf: "center",
    marginTop: 6,
    borderWidth: 1,
    borderColor: "#bae6fd",
    backgroundColor: "#f0f9ff",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  modeBadgeText: {
    fontSize: 6.6,
    fontWeight: "bold",
    color: "#0369a1",
    textTransform: "uppercase",
  },

  sectionTitle: {
    fontSize: 9,
    fontWeight: "bold",
    color: "#0f172a",
    marginBottom: 6,
    marginTop: 12,
  },

  summaryWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#f8fafc",
    marginBottom: 4,
  },
  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  summaryCell: {
    width: "20%",
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 8,
    paddingVertical: 7,
    minHeight: 46,
  },
  summaryLabel: {
    fontSize: 6.6,
    color: "#64748b",
    textTransform: "uppercase",
  },
  summaryValue: {
    marginTop: 4,
    fontSize: 8.4,
    fontWeight: "bold",
    color: "#0f172a",
  },

  tableWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#ffffff",
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#0f172a",
  },
  tableHeaderCell: {
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: "#1e293b",
    justifyContent: "center",
  },
  tableHeaderCellLast: {
    borderRightWidth: 0,
  },
  tableHeaderText: {
    fontSize: 7,
    fontWeight: "bold",
    color: "#ffffff",
  },
  itemRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  itemRowAlt: {
    backgroundColor: "#f8fafc",
  },
  itemCell: {
    paddingHorizontal: 6,
    paddingVertical: 7,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
    justifyContent: "center",
  },
  itemCellLast: {
    borderRightWidth: 0,
  },
  itemText: {
    fontSize: 7.2,
    color: "#334155",
  },
  itemTextRight: {
    fontSize: 7.2,
    color: "#334155",
    textAlign: "right",
  },
  pill: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  pillText: {
    fontSize: 6,
    fontWeight: "bold",
  },
  emptyState: {
    paddingHorizontal: 10,
    paddingVertical: 16,
    fontSize: 8,
    color: "#64748b",
    textAlign: "center",
  },

  totalsBreakdownWrap: {
    marginTop: 12,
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
    fontSize: 7.5,
    color: "#03010e",
  },
  totalsValue: {
    fontSize: 7.5,
    fontWeight: "bold",
  },
  totalsHighlight: {
    backgroundColor: "#eef2ff",
  },
});

const expandColumnWidths = [0.35, 1, 1.1, 1, 0.9, 0.9, 1, 0.9, 1];
const expandColumnLabels = [
  "SL",
  "Stock Type",
  "Sector",
  "Batch",
  "Reserved Qty",
  "Available Qty",
  "Expiry Date",
  "Unit Cost",
  "Total Amount",
];

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function formatCurrency(value) {
  return `৳${formatNumber(value)}`;
}

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function getStockTypePalette(row = {}) {
  const pool = String(row?.stockPool || "available");
  const condition = String(row?.stockCondition || "good");
  // `used` condition is always custody-backed — never issuable stock.
  const label =
    pool === "available"
      ? condition === "used"
        ? "Used (Custody)"
        : condition.replace(/\b\w/g, (c) => c.toUpperCase())
      : pool.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const paletteByPool = {
    available:
      condition === "used"
        ? { backgroundColor: "#e0e7ff", borderColor: "#c7d2fe", color: "#4338ca" }
        : { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" },
    in_custody: { backgroundColor: "#e0e7ff", borderColor: "#c7d2fe", color: "#4338ca" },
    quarantine: { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309" },
    in_repair: { backgroundColor: "#ede9fe", borderColor: "#ddd6fe", color: "#6d28d9" },
    warranty_hold: { backgroundColor: "#cffafe", borderColor: "#a5f3fc", color: "#0e7490" },
  };

  return { label, ...(paletteByPool[pool] || { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" }) };
}

function getStockRecord(printRecord = null, data = []) {
  const sourceRecord = data?.[0] || null;
  const snapshotRecord = printRecord?.snapshot?.rows?.[0] || null;
  return snapshotRecord || sourceRecord;
}

function resolveViewMode(config = null, snapshot = null) {
  const mode = String(snapshot?.viewMode || config?.viewMode || "both").toLowerCase();
  return ["product", "sector", "both"].includes(mode) ? mode : "both";
}

function modeLabel(mode) {
  if (mode === "product") return "Product-wise summary";
  if (mode === "sector") return "Sector-wise breakdown";
  return "Product-wise & sector-wise";
}

export default function StockSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation: orientationProp = null,
  visibleColumnLabels = [],
}) {
  const record = getStockRecord(printRecord, data);
  const viewMode = resolveViewMode(config, printRecord?.snapshot);
  const showProductSummary = viewMode === "product" || viewMode === "both";
  const showSectorBreakdown = viewMode === "sector" || viewMode === "both";

  // Priority: explicit prop (live viewer toggle) > snapshot (baked into a
  // generated barcode record) > static document config > portrait default.
  const pageOrientation =
    String(
      orientationProp || printRecord?.snapshot?.orientation || config?.orientation || "portrait"
    ).toLowerCase() === "landscape"
      ? "landscape"
      : "portrait";

  const companyName = config?.companyName || "Supply Chain";
  const requestLogo = logoSrc || null;
  const sku = record?.sku || printRecord?.documentNumber || printRecord?.verificationCode || "PRD-REQ-PREVIEW";

  if (!record) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No stock record was available for this preview.</Text>
        </Page>
      </Document>
    );
  }

  const rows = Array.isArray(record?.rows) ? record.rows : [];
  const sectorNames = Array.isArray(record?.sectorNames) ? record.sectorNames : [];
  const batchNos = Array.isArray(record?.batchNos) ? record.batchNos : [];

  const totalAvailableQty = Number(record?.totalAvailableQty || 0);
  const totalReservedQty = Number(record?.totalReservedQty || 0);
  const grandTotalWithReserved = Number(record?.grandTotalWithReserved || 0);
  const grandTotalAvailableOnly = Number(record?.grandTotalAvailableOnly || 0);
  const averageUnitCost = Number(record?.averageUnitCost || 0);

  const gridColumns = filterPdfColumns(
    Array.isArray(config?.printColumns) ? config.printColumns : [],
    { visibleColumnLabels },
  );

  const resolveGridCell = (column, row, index) => {
    if (typeof column.value === "function") {
      const raw = column.value(row, index);
      return raw == null || raw === "" ? "-" : String(raw);
    }
    if (typeof column.value === "string") {
      const raw = String(column.value)
        .split(".")
        .filter(Boolean)
        .reduce((value, key) => (value == null ? value : value[key]), row);
      return raw == null || raw === "" ? "-" : String(raw);
    }
    return "-";
  };

  return (
    <Document>
      <Page size="A4" orientation={pageOrientation} style={styles.page} wrap>
        <View style={styles.headerRow} fixed>
          <View style={styles.logoBox}>
            {requestLogo ? <Image src={requestLogo} style={styles.logoImage} /> : null}
          </View>

          <View style={styles.companyWrap}>
            <Text style={styles.companyName}>{companyName}</Text>
            <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
          </View>

          <View style={styles.barcodePanel}>
            <FakeBarcode
                                value={printRecord?.barcodeValue || printRecord?.verificationCode || sku  || "N/A"}

              w={150}
              h={16}
            />
            {/* <View style={styles.signerList}>
                              <Text style={styles.signerLine}>Prepared By:</Text>
                              <Text style={styles.signerLine}>Reviewed By: </Text>
                              <Text style={styles.signerLine}>Approved By: </Text>
                            </View>*/}
            
          </View> 
        </View>

        <View style={styles.titleWrap} fixed>
          <Text style={styles.titleText}>{record?.productName || "Stock Record"}</Text>
          <Text style={styles.titleSubText}>
            Product ID: {record?.sku || "-"} • Unit: {record?.unit || "pcs"}
          </Text>
          <View style={styles.modeBadge}>
            <Text style={styles.modeBadgeText}>{modeLabel(viewMode)}</Text>
          </View>
        </View>

        {/* Created At / Updated At */}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            marginBottom: 8,
          }}
        >
          {printTimestampEntries(record).map((entry) => (
            <Text
              key={entry.label}
              style={{ fontSize: 6.8, color: "#334155", marginRight: 18 }}
            >
              <Text style={{ fontWeight: "bold", color: "#0f172a" }}>
                {entry.label}:{" "}
              </Text>
              {entry.value}
            </Text>
          ))}
        </View>

        {showProductSummary && gridColumns.length > 0 ? (
          <>
            <Text style={styles.sectionTitle}>Product-wise summary</Text>
            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {gridColumns.map((column, index) => (
                  <View
                    key={column.label}
                    style={[
                      styles.tableHeaderCell,
                      { flex: column.width || 1 },
                      index === gridColumns.length - 1 ? styles.tableHeaderCellLast : null,
                    ]}
                  >
                    <Text style={styles.tableHeaderText}>{column.label}</Text>
                  </View>
                ))}
              </View>

              <View style={[styles.itemRow, styles.itemRowAlt]} wrap={false}>
                {gridColumns.map((column, index) => (
                  <View
                    key={column.label}
                    style={[
                      styles.itemCell,
                      { flex: column.width || 1, alignItems: column.align || "flex-start" },
                      index === gridColumns.length - 1 ? styles.itemCellLast : null,
                    ]}
                  >
                    <Text style={styles.itemText}>{resolveGridCell(column, record, 0)}</Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : null}

        {showSectorBreakdown ? (
          <>
            <Text style={styles.sectionTitle}>Sector-wise breakdown</Text>
            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {expandColumnLabels.map((label, index) => (
                  <View
                    key={label}
                    style={[
                      styles.tableHeaderCell,
                      { flex: expandColumnWidths[index] },
                      index === expandColumnLabels.length - 1 ? styles.tableHeaderCellLast : null,
                    ]}
                  >
                    <Text style={styles.tableHeaderText}>{label}</Text>
                  </View>
                ))}
              </View>

              {rows.length ? (
                rows.map((row, index) => {
                  const typePalette = getStockTypePalette(row);
                  return (
                    <View
                      key={row?.id || `${row?.sectorId}-${row?.batchNo || "na"}-${index}`}
                      style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                      wrap={false}
                    >
                      <View style={[styles.itemCell, { flex: expandColumnWidths[0] }]}>
                        <Text style={styles.itemText}>{index + 1}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: expandColumnWidths[1] }]}>
                        <View style={[styles.pill, { backgroundColor: typePalette.backgroundColor, borderColor: typePalette.borderColor }]}>
                          <Text style={[styles.pillText, { color: typePalette.color }]}>{typePalette.label}</Text>
                        </View>
                      </View>
                      <View style={[styles.itemCell, { flex: expandColumnWidths[2] }]}>
                        <Text style={styles.itemText}>{row?.sectorName || "-"}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: expandColumnWidths[3] }]}>
                        <Text style={styles.itemText}>{row?.batchNo || "-"}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: expandColumnWidths[4] }]}>
                        <Text style={styles.itemTextRight}>{formatNumber(row?.reservedQty)}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: expandColumnWidths[5] }]}>
                        <Text style={styles.itemTextRight}>{formatNumber(row?.availableQty)}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: expandColumnWidths[6] }]}>
                        <Text
                          style={[
                            styles.itemText,
                            row?.isExpired
                              ? { color: "#be123c", fontWeight: "bold" }
                              : row?.isExpiringSoon
                                ? { color: "#b45309", fontWeight: "bold" }
                                : null,
                          ]}
                        >
                          {formatDate(row?.expiryDate)}
                        </Text>
                      </View>
                      <View style={[styles.itemCell, { flex: expandColumnWidths[7] }]}>
                        <Text style={styles.itemTextRight}>{formatCurrency(row?.unitCost)}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: expandColumnWidths[8] }, styles.itemCellLast]}>
                        <Text style={styles.itemTextRight}>{formatCurrency(row?.totalValue)}</Text>
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No sector-level stock lines were available for this product.</Text>
              )}
            </View>
          </>
        ) : null}

        <View style={styles.totalsBreakdownWrap}>
          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>Available Qty</Text>
            <Text style={styles.totalsValue}>{formatNumber(totalAvailableQty)}</Text>
          </View>
          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>Reserved Qty</Text>
            <Text style={styles.totalsValue}>{formatNumber(totalReservedQty)}</Text>
          </View>
          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>Grand Total (Incl. Reserved)</Text>
            <Text style={styles.totalsValue}>{formatCurrency(grandTotalWithReserved)}</Text>
          </View>
          <View style={[styles.totalsRow, styles.totalsRowLast, styles.totalsHighlight]}>
            <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>Grand Total (Available Only)</Text>
            <Text style={[styles.totalsValue, { color: "#047857" }]}>{formatCurrency(grandTotalAvailableOnly)}</Text>
          </View>
        </View>

        <PdfPrintAuditFooter
          printRecord={printRecord}
          leftText="SCM single-product current stock verification report"
        />
      </Page>
    </Document>
  );
}