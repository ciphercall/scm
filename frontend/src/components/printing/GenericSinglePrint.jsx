import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { computeTotalsBreakdown, formatTotalsMoney } from "@/components/printing/printTotals";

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
  headerRow: { flexDirection: "row", alignItems: "flex-start" },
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
  logoImage: { width: "100%", height: 58, objectFit: "contain" },
  companyWrap: { flex: 1, alignItems: "center", paddingTop: 4, paddingHorizontal: 12 },
  companyName: { fontSize: 18, fontWeight: "bold", textAlign: "center" },
  companyMeta: { marginTop: 4, fontSize: 8.4, color: "#475569", textAlign: "center" },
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
  panelMeta: { marginTop: 6, fontSize: 6.8, color: "#64748b", textAlign: "center" },
  titleWrap: { marginTop: 12, marginBottom: 10, alignItems: "center" },
  titleText: { fontSize: 16, fontWeight: "bold", textAlign: "center" },
  summaryWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#f8fafc",
    marginBottom: 12,
  },
  summaryGrid: { flexDirection: "row", flexWrap: "wrap" },
  summaryCell: {
    width: "20%",
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 8,
    paddingVertical: 7,
    minHeight: 46,
  },
  summaryLabel: { fontSize: 6.6, color: "#64748b", textTransform: "uppercase" },
  summaryValue: { marginTop: 4, fontSize: 8.4, fontWeight: "bold", color: "#0f172a" },
  noteRow: { flexDirection: "row", borderTopWidth: 1, borderTopColor: "#cbd5e1", backgroundColor: "#ffffff" },
  noteCell: { flex: 1, paddingHorizontal: 10, paddingVertical: 8, borderRightWidth: 1, borderRightColor: "#e2e8f0" },
  noteCellLast: { borderRightWidth: 0 },
  noteLabel: { fontSize: 6.6, color: "#64748b", textTransform: "uppercase" },
  noteValue: { marginTop: 4, fontSize: 7.6, color: "#334155", lineHeight: 1.35 },
  tableWrap: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, overflow: "hidden", backgroundColor: "#ffffff" },
  tableHeader: { flexDirection: "row", backgroundColor: "#0f172a" },
  tableHeaderCell: {
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: "#1e293b",
    justifyContent: "center",
  },
  tableHeaderCellLast: { borderRightWidth: 0 },
  tableHeaderText: { fontSize: 7, fontWeight: "bold", color: "#ffffff" },
  itemRow: { flexDirection: "row", borderTopWidth: 1, borderTopColor: "#e2e8f0", backgroundColor: "#ffffff" },
  itemRowAlt: { backgroundColor: "#f8fafc" },
  itemCell: { paddingHorizontal: 6, paddingVertical: 7, borderRightWidth: 1, borderRightColor: "#e2e8f0", justifyContent: "center" },
  itemCellLast: { borderRightWidth: 0 },
  itemText: { fontSize: 7.2, color: "#334155" },
  itemTextRight: { fontSize: 7.2, color: "#334155", textAlign: "right" },
  itemTextCenter: { fontSize: 7.2, color: "#334155", textAlign: "center" },
  emptyState: { paddingHorizontal: 10, paddingVertical: 16, fontSize: 8, color: "#64748b", textAlign: "center" },
  totalsWrap: { marginTop: 10, alignSelf: "flex-end", width: 220, borderWidth: 1, borderColor: "#cbd5e1" },
  totalsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  totalsRowLast: { borderBottomWidth: 0 },
  totalsRowEmphasize: { backgroundColor: "#eef2ff" },
  totalsLabel: { fontSize: 8, color: "#0f172a" },
  totalsLabelEmphasize: { fontWeight: "bold" },
  totalsValue: { fontSize: 8, fontWeight: "bold", color: "#0f172a" },
  signatureRow: { marginTop: 24, flexDirection: "row", justifyContent: "space-between" },
  signatureBox: { width: 175, alignItems: "center" },
  signatureLine: { width: "100%", borderTopWidth: 1, borderTopColor: "#03010e", marginBottom: 5 },
  signatureText: { fontSize: 8, fontWeight: "bold" },
});

function getValueByPath(record = {}, path = "") {
  return String(path || "")
    .split(".")
    .filter(Boolean)
    .reduce((value, key) => (value == null ? value : value[key]), record);
}

function normalizeValue(value) {
  if (value == null || value === "") return "-";
  if (Array.isArray(value)) return value.length ? value.map(normalizeValue).join(", ") : "-";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "-";
  if (typeof value === "object") {
    if (typeof value.label === "string") return value.label;
    if (typeof value.name === "string") return value.name;
    return "-";
  }
  return String(value);
}

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function getRequest(printRecord, data) {
  const snapshotRows = printRecord?.snapshot?.rows;
  if (Array.isArray(snapshotRows) && snapshotRows.length) return snapshotRows[0];
  if (Array.isArray(data) && data.length) return data[0];
  if (data && typeof data === "object") return data;
  return null;
}

// If the config doesn't provide summaryFields, derive a reasonable set from
// the record's own shallow scalar fields so this still renders something
// useful for a module that hasn't been configured yet.
function autoSummaryFields(record) {
  return Object.entries(record || {})
    .filter(([, value]) => value == null || ["string", "number", "boolean"].includes(typeof value))
    .slice(0, 10)
    .map(([key, value]) => ({
      label: key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()),
      value: () => normalizeValue(value),
    }));
}

// If the config doesn't provide itemColumns, derive them from the first
// item's shallow scalar keys.
function autoItemColumns(items) {
  const sample = items.find((item) => item && typeof item === "object") || {};
  return Object.keys(sample)
    .filter((key) => ["string", "number", "boolean"].includes(typeof sample[key]) || sample[key] == null)
    .slice(0, 8)
    .map((key) => ({
      label: key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()),
      value: (item) => normalizeValue(item?.[key]),
    }));
}

function paginateItems(items = [], firstPageSize = 12, nextPageSize = 18) {
  if (!items.length) return [[]];
  const pages = [items.slice(0, firstPageSize)];
  let index = firstPageSize;
  while (index < items.length) {
    pages.push(items.slice(index, index + nextPageSize));
    index += nextPageSize;
  }
  return pages;
}

/**
 * Generic, config-driven single-record print PDF. Wire up a document type
 * with a `singlePrint` block in documentPrintPayloads.js:
 *
 *   singlePrint: {
 *     documentTitle: (record) => `Purchase Order (${record?.orderNo})`,
 *     itemsPath: "items",
 *     summaryFields: [{ label: "Vendor", value: (r) => r?.vendor?.name || "-" }, ...],
 *     noteFields: [{ label: "Remarks", value: (r) => r?.remarks }],
 *     itemColumns: [{ label: "Product", width: 2, value: (item) => item?.product?.name }, ...],
 *     signatureLabels: ["Prepared By", "Approved By"],
 *     orientation: "portrait",
 *   }
 *
 * Add a `totals` block (see printTotals.js) to the same config entry to get
 * the subtotal/discount/tax/VAT/total box automatically.
 */
export default function GenericSinglePrint({ data = [], printRecord = null, config = null, logoSrc = null }) {
  const record = getRequest(printRecord, data);
  const singlePrint = config?.singlePrint || {};

  if (!record) {
    return (
      <Document>
        <Page size="A4" orientation={singlePrint.orientation || config?.orientation || "portrait"} style={styles.page}>
          <Text style={styles.emptyState}>No record was available for this preview.</Text>
        </Page>
      </Document>
    );
  }

  const items = Array.isArray(getValueByPath(record, singlePrint.itemsPath || "items"))
    ? getValueByPath(record, singlePrint.itemsPath || "items")
    : [];

  const itemColumns = singlePrint.itemColumns?.length ? singlePrint.itemColumns : autoItemColumns(items);
  const summaryFields = singlePrint.summaryFields?.length ? singlePrint.summaryFields : autoSummaryFields(record);
  const noteFields = (singlePrint.noteFields || []).filter((field) => field.value(record));
  const signatureLabels = singlePrint.signatureLabels || ["Prepared By", "Reviewed By", "Approved By"];
  const orientation = singlePrint.orientation || config?.orientation || "portrait";

  const documentTitle =
    typeof singlePrint.documentTitle === "function"
      ? singlePrint.documentTitle(record)
      : config?.reportTitle || config?.documentLabel || "Document";

  const companyName = config?.companyName || "Supply Chain";
  const totalsBreakdown = computeTotalsBreakdown([record], config?.totals);
  const itemPages = paginateItems(items, singlePrint.firstPageItemCount || 12, singlePrint.nextPageItemCount || 18);

  return (
    <Document>
      {itemPages.map((pageItems, pageIndex) => {
        const isFirstPage = pageIndex === 0;
        const isLastPage = pageIndex === itemPages.length - 1;

        return (
          <Page key={`generic-single-${pageIndex}`} size="A4" orientation={orientation} style={styles.page}>
            <View style={styles.headerRow}>
              <View style={styles.logoBox}>
                {logoSrc ? <Image src={logoSrc} style={styles.logoImage} /> : null}
              </View>

              <View style={styles.companyWrap}>
                <Text style={styles.companyName}>{companyName}</Text>
                <Text style={styles.companyMeta}>{config?.officeAddress || OFFICE_ADDRESS}</Text>
              </View>

              <View style={styles.barcodePanel}>
                <FakeBarcode value={printRecord?.barcodeValue || printRecord?.verificationCode || "PREVIEW"} w={150} h={16} />
                <Text style={styles.panelMeta}>
                  Generated: {formatDate(printRecord?.printedAt || printRecord?.createdAt || dayjs(), "YYYY-MM-DD")}
                </Text>
                <Text style={styles.panelMeta}>Page: {pageIndex + 1} / {itemPages.length}</Text>
              </View>
            </View>

            <View style={styles.titleWrap}>
              <Text style={styles.titleText}>{documentTitle}</Text>
            </View>

            {isFirstPage && summaryFields.length > 0 && (
              <View style={styles.summaryWrap}>
                <View style={styles.summaryGrid}>
                  {summaryFields.map((field) => (
                    <View key={field.label} style={styles.summaryCell}>
                      <Text style={styles.summaryLabel}>{field.label}</Text>
                      <Text style={styles.summaryValue}>{normalizeValue(field.value(record))}</Text>
                    </View>
                  ))}
                </View>

                {noteFields.length > 0 && (
                  <View style={styles.noteRow}>
                    {noteFields.map((field, index) => (
                      <View
                        key={field.label}
                        style={[styles.noteCell, index === noteFields.length - 1 ? styles.noteCellLast : null]}
                      >
                        <Text style={styles.noteLabel}>{field.label}</Text>
                        <Text style={styles.noteValue}>{normalizeValue(field.value(record))}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}

            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {itemColumns.map((column, index) => (
                  <View
                    key={column.label}
                    style={[
                      styles.tableHeaderCell,
                      { flex: column.width || 1 },
                      index === itemColumns.length - 1 ? styles.tableHeaderCellLast : null,
                    ]}
                  >
                    <Text style={styles.tableHeaderText}>{column.label}</Text>
                  </View>
                ))}
              </View>

              {pageItems.length ? (
                pageItems.map((item, index) => (
                  <View
                    key={item?.id || `item-${pageIndex}-${index}`}
                    style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                    wrap={false}
                  >
                    {itemColumns.map((column, ci) => (
                      <View
                        key={column.label}
                        style={[styles.itemCell, { flex: column.width || 1 }, ci === itemColumns.length - 1 ? styles.itemCellLast : null]}
                      >
                        <Text
                          style={
                            column.align === "flex-end"
                              ? styles.itemTextRight
                              : column.align === "center"
                                ? styles.itemTextCenter
                                : styles.itemText
                          }
                        >
                          {normalizeValue(column.value(item, index, record))}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))
              ) : (
                <Text style={styles.emptyState}>{singlePrint.emptyItemsMessage || "No line items were available for this record."}</Text>
              )}
            </View>

            {isLastPage && totalsBreakdown.hasBreakdown && (
              <View style={styles.totalsWrap}>
                {totalsBreakdown.lines.map((line, index) => (
                  <View
                    key={line.key}
                    style={[
                      styles.totalsRow,
                      index === totalsBreakdown.lines.length - 1 ? styles.totalsRowLast : null,
                      line.emphasize ? styles.totalsRowEmphasize : null,
                    ]}
                  >
                    <Text style={[styles.totalsLabel, line.emphasize ? styles.totalsLabelEmphasize : null]}>{line.label}</Text>
                    <Text style={styles.totalsValue}>
                      {line.isDeduction ? "- " : ""}
                      {formatTotalsMoney(line.value, totalsBreakdown.currencySymbol)}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {isLastPage && (
              <View style={styles.signatureRow}>
                {signatureLabels.map((label) => (
                  <View key={label} style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>{label}</Text>
                  </View>
                ))}
              </View>
            )}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText={config?.footerNote || "Document print verification"}
            />
          </Page>
        );
      })}
    </Document>
  );
}
