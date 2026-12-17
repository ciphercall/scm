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
import PdfVerificationSeal from "@/components/printing/PdfVerificationSeal";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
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
    alignItems: "center",
    marginBottom: 15,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  logoContainer: {
    width: 60,
    height: 60,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logo: {
    width: 60,
    height: 60,
    objectFit: "contain",
  },
  companyInfoWrap: {
    flex: 1, 
  },
  companyName: {
    fontSize: 17,
    fontWeight: "bold",
    textAlign: "center",
  },
  companyMeta: {
    marginTop: 2,
    fontSize: 8.5,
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

// Dynamic utilities
const DynamicPDF = ({
  data = [],
  printRecord = null,
  config = null,
  filters = {},
}) => {
  const snapshot = printRecord?.snapshot || {};
  const [orientation] = useState(config?.orientation || "portrait");
  const isLandscape = orientation === "landscape";

  // Configurable settings
  const settings = {
    rowsPerPage: Math.max(1, Number(config?.rowsPerPage) || 4),
    columnWidths: isLandscape
      ? config?.landscapeWidths || [1.45, 1.05, 1.1, 2.35, 0.95]
      : config?.portraitWidths || [1.2, 1, 1, 1.8, 0.8],
    companyName: config?.companyName || "Supply Chain",
    companyMeta: config?.companyMeta || [
      "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.",
      "Mobile: 01705463375, 01735-011700, 01763-542551 (Office), 02-9356947"
    ],
    reportTitle: snapshot?.reportTitle || config?.reportTitle || "Dynamic Report",
    taxRate: Number(config?.taxRate || 0),
    discount: Number(config?.discount || 0),
    other: Number(config?.other || 0),
    signatures: config?.signatures || [
      { role: "Prepared By", name: printRecord?.createdBy?.name || "N/A" },
      { role: "Reviewed By", name: printRecord?.submittedBy?.name || "N/A" },
      { role: "Approved By", name: printRecord?.approvedBy?.name || "N/A" },
    ],
  };

  const rows = Array.isArray(snapshot?.rows) && snapshot.rows.length
    ? snapshot.rows
    : data;
  const rowChunks = chunkRows(rows, settings.rowsPerPage);

  // Dynamic calculations
  const calculations = calculateTotals(rows, settings);
  const summaryMetrics = getSummaryMetrics(rows, settings);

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

  function calculateTotals(rows, settings) {
    const totalAmountSum = rows.reduce(
      (sum, row) => sum + Number(row?.totalAmount || 0),
      0,
    );
    const subtotal = totalAmountSum;
    const taxAmount = (subtotal * settings.taxRate) / 100;
    const grandTotal = subtotal + taxAmount + settings.other - settings.discount;

    return { subtotal, taxAmount, grandTotal, totalAmountSum };
  }

  function getSummaryMetrics(rows, settings) {
    return settings.summaryMetrics?.map(metric => {
      const value = rows.reduce((sum, row) => {
        // Dynamic metric calculation based on config
        if (metric.reducer === 'countHighPriority') {
          return sum + (["high", "urgent"].includes(String(row?.priority || "").toLowerCase()) ? 1 : 0);
        }
        if (metric.path) {
          const value = getNestedValue(row, metric.path);
          return sum + Number(value || 0);
        }
        return sum;
      }, 0);
      return { ...metric, value };
    }) || [];
  }

  function getNestedValue(obj, path) {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  function renderCellContent(cellConfig, row, rowIndex) {
    const { type, path, format, maxItems = 4, component } = cellConfig;

    switch (type) {
      case 'pill':
        return renderPill(row[path] || row[cellConfig.label.toLowerCase()], cellConfig.palette);
      
      case 'items':
        return renderItemsList(getNestedValue(row, path) || [], maxItems);
      
      case 'nested':
        const value = getNestedValue(row, path);
        return <Text style={styles.bodyText}>{value || "N/A"}</Text>;
      
      case 'calculated':
        const calcValue = cellConfig.calculate(row);
        return <Text style={styles.bodyText}>{format ? format(calcValue) : calcValue}</Text>;
      
      case 'multiLine':
        return cellConfig.lines.map((line, i) => (
          <Text key={i} style={i === 0 ? styles.bodyText : styles.bodySubText}>
            {typeof line === 'function' ? line(row) : getNestedValue(row, line)}
          </Text>
        ));
      
      default:
        const value = getNestedValue(row, path) || row[cellConfig.label?.toLowerCase()];
        return <Text style={styles.bodyText}>{value || "-"}</Text>;
    }
  }

  function renderPill(value, paletteFn) {
    const palette = paletteFn ? paletteFn(value) : getDefaultPalette(value);
    return (
      <View style={[styles.pill, palette]}>
        <Text style={[styles.pillText, { color: palette.color }]}>
          {String(value || "").toUpperCase()}
        </Text>
      </View>
    );
  }

  function renderItemsList(items, maxItems) {
    const previewItems = items.slice(0, maxItems);
    return previewItems.map((item, i) => (
      <View
        key={i}
        style={[
          styles.itemLine,
          i === previewItems.length - 1 ? styles.itemLineLast : null,
        ]}
      >
        <View style={styles.itemHeader}>
          <Text style={styles.itemName}>
            {item?.product?.productName || item?.name || "Item"}
          </Text>
          <Text style={styles.itemQty}>
            {item?.quantity || item?.qty || item?.requestedQty} {item?.unit || ""}
          </Text>
        </View>
      </View>
    ));
  }

  function getDefaultPalette(value) {
    return {
      backgroundColor: "#f1f5f9",
      borderColor: "#cbd5e1",
      color: "#475569",
    };
  }

  function formatFilters(filters = {}) {
    const entries = Object.entries(filters)
      .filter(([_, value]) => value)
      .map(([key, value]) => `${key.replace(/([A-Z])/g, ' $1').trim()}: ${value}`);
    return entries.join(" | ") || "";
  }

  return (
    <Document>
      {rowChunks.map((pageRows, pageIndex) => {
        const isLastPage = pageIndex === rowChunks.length - 1;
        const pageNumber = pageIndex + 1;
        const absoluteStartIndex = pageIndex * settings.rowsPerPage + 1;

        return (
          <Page key={`page-${pageIndex}`} size="A4" orientation={orientation} style={styles.page}>
            {/* Header - Dynamic */}
            <View style={styles.headerBand}>
              <View style={styles.logoContainer}>
                {logo ? <Image src={logo} style={styles.logo} /> : null}
              </View>
              <View style={styles.companyInfoWrap}>
                <Text style={styles.companyName}>{settings.companyName}</Text>
                {settings.companyMeta.map((meta, i) => (
                  <Text key={i} style={styles.companyMeta}>{meta}</Text>
                ))}
              </View>
            </View>

            {/* Report Header */}
            <View style={styles.reportHeader}>
              <View style={styles.reportTitleWrap}>
                <Text style={styles.reportTitle}>{settings.reportTitle}</Text>
                {formatFilters(filters) && (
                  <Text style={{
                    fontSize: 8,
                    marginTop: 4,
                    textAlign: "center",
                    color: "#475569"
                  }}>
                    Filters: {formatFilters(filters)}
                  </Text>
                )}
              </View>
            </View>

            <PdfVerificationSeal printRecord={printRecord} />

            {/* Dynamic Summary Cards - Only first page */}
            {pageIndex === 0 && settings.summaryMetrics?.length > 0 && (
              <View style={styles.summaryRow}>
                <View style={styles.summaryHalf}>
                  {summaryMetrics.slice(0, 2).map((metric, i) => (
                    <View key={i} style={styles.summaryCard}>
                      <Text style={styles.summaryLabel}>{metric.label}</Text>
                      <Text style={styles.summaryValue}>
                        {metric.format ? metric.format(metric.value) : metric.value}
                      </Text>
                    </View>
                  ))}
                </View>
                <View style={styles.summaryHalf}>
                  {summaryMetrics.slice(2).map((metric, i) => (
                    <View key={i} style={styles.summaryCard}>
                      <Text style={styles.summaryLabel}>{metric.label}</Text>
                      <Text style={styles.summaryValue}>
                        {metric.format ? metric.format(metric.value) : metric.value}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Dynamic Table */}
            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {settings.columns?.map((column, index) => (
                  <View
                    key={column.label}
                    style={[
                      styles.headerCell,
                      { flex: settings.columnWidths[index] },
                      index === settings.columns.length - 1 ? styles.headerCellLast : null,
                    ]}
                  >
                    <Text style={styles.headerCellText}>{column.label}</Text>
                  </View>
                ))}
              </View>

              {pageRows.length > 0 ? (
                pageRows.map((row, rowIndex) => {
                  const absoluteIndex = absoluteStartIndex + rowIndex;
                  return (
                    <View
                      key={`${pageIndex}-${rowIndex}`}
                      style={[
                        styles.requestRow,
                        rowIndex % 2 === 1 ? styles.requestRowAlt : null,
                      ]}
                      wrap={false}
                    >
                      {settings.columns.map((column, colIndex) => (
                        <View
                          key={colIndex}
                          style={[
                            styles.cell,
                            { flex: settings.columnWidths[colIndex] },
                            colIndex === settings.columns.length - 1 ? styles.cellLast : null,
                          ]}
                        >
                          {colIndex === 0 && (
                            <>
                              <Text style={styles.requestCode}>
                                {absoluteIndex}. {row?.id || row?.code || row?.name || "-"}
                              </Text>
                              {column.pill && renderPill(row[column.pill.path], column.pill.palette)}
                            </>
                          )}
                          {renderCellContent(column, row, rowIndex)}
                        </View>
                      ))}
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No data available.</Text>
              )}
            </View>

            {/* Dynamic Totals Breakdown */}
            {settings.totalsBreakdown && (
              <View style={styles.totalsBreakdownWrap}>
                {settings.totalsBreakdown.map((totalRow, i) => (
                  <View
                    key={i}
                    style={[
                      styles.totalsRow,
                      i === settings.totalsBreakdown.length - 1 ? styles.totalsRowLast : null,
                      totalRow.highlight && styles.totalsHighlight,
                    ]}
                  >
                    <Text style={[styles.totalsLabel, totalRow.boldLabel && { fontWeight: "bold" }]}>
                      {totalRow.label}
                    </Text>
                    <Text style={styles.totalsValue}>
                      {totalRow.value || formatMoney(calculations[totalRow.key])}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* Footer Totals & Signatures - Only last page */}
            {isLastPage && rows.length > 0 && (
              <>
                <View style={styles.totalsBar}>
                  <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                    Grand Totals ({rows.length} Records)
                  </Text>
                  <Text style={styles.totalsAmount}>
                    {formatMoney(calculations.totalAmountSum)}
                  </Text>
                </View>

                {settings.signatures?.length > 0 && (
                  <View style={styles.signatureRow}>
                    {settings.signatures.map((sig, i) => (
                      <View key={i} style={styles.signatureBox}>
                        <View style={styles.signatureLine} />
                        <Text style={styles.signatureText}>{sig.role}</Text>
                        <Text style={styles.signatureSubText}>{sig.name}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </>
            )}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText={config?.auditText || `${settings.reportTitle} - Page ${pageNumber}`}
            />
          </Page>
        );
      })}
    </Document>
  );
};

export default DynamicPDF;