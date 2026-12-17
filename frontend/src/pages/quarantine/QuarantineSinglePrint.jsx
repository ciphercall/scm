import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import {
  formatPrintTimestamp,
  resolvePrintTimestamps,
} from "@/components/printing/printTimestamps";

const OFFICE_ADDRESS = "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.";

const styles = StyleSheet.create({
  page: {
    paddingTop: 14,
    paddingBottom: 24,
    paddingHorizontal: 16,
    fontSize: 7,
    fontFamily: "NotoSansBengali",
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  logoBox: {
    width: 130,
    minHeight: 70,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
    padding: 6,
    backgroundColor: "#ffffff",
  },
  logoImage: {
    width: "100%",
    height: 44,
    objectFit: "contain",
  },
  companyWrap: {
    flex: 1,
    alignItems: "center",
    paddingTop: 2,
    paddingHorizontal: 8,
  },
  companyName: {
    fontSize: 14,
    fontWeight: "bold",
    textAlign: "center",
  },
  companyMeta: {
    marginTop: 2,
    fontSize: 7,
    color: "#475569",
    textAlign: "center",
  },
  barcodePanel: {
    width: 165,
    minHeight: 70,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 4,
    alignItems: "center",
    backgroundColor: "#ffffff",
  },
  signerList: {
    marginTop: 4,
    width: "100%",
  },
  signerLine: {
    fontSize: 6,
    color: "#334155",
    marginBottom: 2,
  },
  titleWrap: {
    marginTop: 6,
    marginBottom: 6,
    alignItems: "center",
  },
  titleText: {
    fontSize: 11,
    fontWeight: "bold",
    textAlign: "center",
  },
  summaryWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#f8fafc",
    marginBottom: 8,
  },
  summaryRow: {
    flexDirection: "row",
    width: "100%",
  },
  summaryCell: {
    flex: 1,
    borderRightWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 4,
    paddingVertical: 4,
    justifyContent: "center",
  },
  summaryCellLast: {
    borderRightWidth: 0,
  },
  summaryItemBlock: {
    marginBottom: 3,
  },
  summaryItemBlockLast: {
    marginBottom: 0,
  },
  summaryLabel: {
    fontSize: 5.2,
    color: "#64748b",
    textTransform: "uppercase",
    fontWeight: "bold",
  },
  summaryValue: {
    marginTop: 1,
    fontSize: 6.5,
    fontWeight: "bold",
    color: "#0f172a",
  },
  noteRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#cbd5e1",
    backgroundColor: "#ffffff",
  },
  noteCell: {
    flex: 1,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  noteCellLast: {
    borderRightWidth: 0,
  },
  noteLabel: {
    fontSize: 5.2,
    color: "#64748b",
    textTransform: "uppercase",
    fontWeight: "bold",
  },
  noteValue: {
    marginTop: 1,
    fontSize: 6.5,
    color: "#334155",
    lineHeight: 1.2,
  },
  tableWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#ffffff",
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#0f172a",
  },
  tableHeaderCell: {
    paddingHorizontal: 4,
    paddingVertical: 5,
    borderRightWidth: 1,
    borderRightColor: "#1e293b",
    justifyContent: "center",
  },
  tableHeaderCellLast: {
    borderRightWidth: 0,
  },
  tableHeaderText: {
    fontSize: 6,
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
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
    justifyContent: "center",
  },
  itemCellLast: {
    borderRightWidth: 0,
  },
  itemText: {
    fontSize: 6.2,
    color: "#334155",
  },
  itemIdentityText: {
    fontSize: 6.5,
    fontWeight: "bold",
    color: "#0f172a",
    lineHeight: 1.2,
  },
  itemSubText: {
    marginTop: 1,
    fontSize: 5.5,
    color: "#64748b",
  },
  itemTextRight: {
    fontSize: 6.2,
    color: "#334155",
    textAlign: "right",
  },
  itemStatus: {
    fontSize: 6,
    color: "#0f172a",
    textTransform: "uppercase",
    fontWeight: "bold",
  },
  emptyState: {
    paddingHorizontal: 10,
    paddingVertical: 12,
    fontSize: 7,
    color: "#64748b",
    textAlign: "center",
  },
  totalsBar: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 8,
    paddingVertical: 5,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  totalsText: {
    fontSize: 6.5,
    color: "#334155",
    marginLeft: 12,
  },
  totalsValue: {
    fontSize: 7.5,
    fontWeight: "bold",
    color: "#0f172a",
  },
  signatureSection: {
    marginTop: 22,
    marginBottom: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  signatureBox: {
    width: 140,
    alignItems: "center",
  },
  signatureLine: {
    width: "100%",
    borderTopWidth: 1,
    borderTopColor: "#94a3b8",
    marginBottom: 4,
  },
  signatureText: {
    fontSize: 6.5,
    fontWeight: "bold",
    color: "#334155",
    textAlign: "center",
  },
  signatureSubText: {
    fontSize: 5.5,
    color: "#64748b",
    textAlign: "center",
    marginTop: 1,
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

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text
    .replace(/-/g, " ")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getRecord(printRecord = null, data = []) {
  const sourceRecord = data?.[0] || null;
  const snapshotRecord = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotRecord) return sourceRecord;
  if (!sourceRecord) return snapshotRecord;

  return {
    ...sourceRecord,
    ...snapshotRecord,
    company: {
      ...(sourceRecord?.company || {}),
      ...(snapshotRecord?.company || {}),
      image: snapshotRecord?.company?.image || sourceRecord?.company?.image || null,
    },
  };
}

function getItems(record = null) {
  return Array.isArray(record?.items) ? record.items : [];
}

function buildProductIdentity(item = {}) {
  const productName = item?.productName || item?.product?.productName || "-";
  const productCode = item?.sku || item?.productId || item?.product?.productId || "-";

  return `${productName} (${productCode})`;
}

function buildItemMeta(item = {}) {
  const parts = [];

  if (item?.batchNo) parts.push(`Batch: ${item.batchNo}`);
  if (item?.lotNo) parts.push(`Lot: ${item.lotNo}`);
  if (item?.serialNo) parts.push(`Serial: ${item.serialNo}`);
  if (item?.decisionRemarks) parts.push(`Remarks: ${item.decisionRemarks}`);

  return parts.join(" | ") || "No extra item notes.";
}

function paginateItems(items = [], firstPageSize = 9, nextPageSize = 16) {
  if (!items.length) return [[]];
  const pages = [items.slice(0, firstPageSize)];
  let index = firstPageSize;

  while (index < items.length) {
    pages.push(items.slice(index, index + nextPageSize));
    index += nextPageSize;
  }

  return pages;
}

function getPreparedByName(record = null) {
  return record?.createdByName || "-";
}

function getReviewedByName(record = null) {
  return record?.reviewedByName || "-";
}

function getDecidedByName(record = null) {
  const decidedItem = getItems(record).find((item) => item?.decidedByName);
  return decidedItem?.decidedByName || "-";
}

export default function QuarantineSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
  showPrice = true, // Added price permission prop
}) {
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const record = getRecord(printRecord, data);
  const { createdAt, updatedAt } = resolvePrintTimestamps(record);
  const recordLogo = logoSrc || record?.company?.image || null;
  const entryCode =
    record?.code || printRecord?.documentNumber || printRecord?.verificationCode || "QRN-PREVIEW";
  const companyName =
    record?.company?.nameEn ||
    record?.company?.nameBn ||
    config?.companyName ||
    "Supply Chain";
  const items = getItems(record);
  const itemPages = paginateItems(items);
  const totalValue = Number(
    record?.totalValue || items.reduce((sum, item) => sum + Number(item?.totalCost || 0), 0)
  );
  const totalQty = Number(
    record?.totalQty || items.reduce((sum, item) => sum + Number(item?.quantity || 0), 0)
  );
  const totalItemCount = Number(record?.totalItems ?? items.length ?? 0);

  const preparedBy = getPreparedByName(record);
  const reviewedBy = getReviewedByName(record);
  const decidedBy = getDecidedByName(record);

  // 1-line row cards with 2 stacked info entries per card
  const cardPairs = [
    {
      top: { label: "Origin Sector", value: record?.sectorName || "-" },
      bottom: { label: "Recheck Sector", value: record?.quarantineSectorName || "-" },
    },
    {
      top: { label: "Source", value: humanize(record?.source) },
      bottom: { label: "Source Reference", value: record?.sourceDisplayName || record?.sourceReference || "-" },
    },
    {
      top: { label: "Entry Date", value: formatDate(record?.entryDate) },
      bottom: { label: "Status", value: humanize(record?.status) },
    },
    {
      top: { label: "Total Items", value: String(totalItemCount) },
      bottom: { label: "Total Qty", value: Number(totalQty || 0).toLocaleString() },
    },
    {
      top: { label: "Reviewed By", value: reviewedBy },
      bottom: {
        label: "Reviewed At",
        value: record?.reviewedAt ? formatDate(record.reviewedAt, "DD MMM YYYY, hh:mm A") : "-",
      },
    },
  ];

  // Dynamic table layout & flex sizes supporting SL & Price Permissions
  const dynamicColumnWidths = showPrice
    ? [0.5, 2.2, 1.1, 0.75, 0.9, 0.9, 0.9, 0.85, 0.9, 1.0]
    : [0.5, 2.8, 1.3, 0.85, 1.0, 1.0, 1.0, 1.15];

  const dynamicTableHeaders = showPrice
    ? [
        "SL",
        "Product",
        "Condition",
        "Qty",
        "Unit Cost",
        "Total Cost",
        "Decision",
        "Decision Qty",
        "Decided By",
        "Decided At",
      ]
    : [
        "SL",
        "Product",
        "Condition",
        "Qty",
        "Decision",
        "Decision Qty",
        "Decided By",
        "Decided At",
      ];

  if (!record) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No quarantine record was available for this preview.</Text>
        </Page>
      </Document>
    );
  }

  return (
    <Document>
      {itemPages.map((pageItems, pageIndex) => {
        const isFirstPage = pageIndex === 0;
        const isLastPage = pageIndex === itemPages.length - 1;

        return (
          <Page
            key={`quarantine-single-${pageIndex}`}
            size="A4"
            orientation={pageOrientation}
            style={styles.page}
          >
            <View style={styles.headerRow}>
              <View style={styles.logoBox}>
                {recordLogo ? <Image src={recordLogo} style={styles.logoImage} /> : null}
              </View>

              <View style={styles.companyWrap}>
                <Text style={styles.companyName}>{companyName}</Text>
                <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
              </View>

              <View style={styles.barcodePanel}>
                <FakeBarcode
                  value={printRecord?.barcodeValue || printRecord?.verificationCode || entryCode}
                  w={135}
                  h={14}
                />
                <View style={styles.signerList}>
                  <Text style={styles.signerLine}>Prepared By: {preparedBy}</Text>
                  <Text style={styles.signerLine}>Reviewed By: {reviewedBy}</Text>
                  <Text style={styles.signerLine}>Decided By: {decidedBy}</Text>
                </View>
              </View>
            </View>

            <View style={styles.titleWrap}>
              <Text style={styles.titleText}>Recheck Entry ({entryCode})</Text>
            </View>

            {isFirstPage ? (
              <View style={styles.summaryWrap}>
                <View style={styles.summaryRow}>
                  {cardPairs.map((card, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.summaryCell,
                        idx === cardPairs.length - 1 ? styles.summaryCellLast : null,
                      ]}
                    >
                      <View style={styles.summaryItemBlock}>
                        <Text style={styles.summaryLabel}>{card.top.label}</Text>
                        <Text style={styles.summaryValue}>{card.top.value || "-"}</Text>
                      </View>
                      <View style={[styles.summaryItemBlock, styles.summaryItemBlockLast]}>
                        <Text style={styles.summaryLabel}>{card.bottom.label}</Text>
                        <Text style={styles.summaryValue}>{card.bottom.value || "-"}</Text>
                      </View>
                    </View>
                  ))}
                </View>

                {(record?.description || record?.remarks) ? (
                  <View style={styles.noteRow}>
                    <View style={styles.noteCell}>
                      <Text style={styles.noteLabel}>Description</Text>
                      <Text style={styles.noteValue}>{record?.description || "-"}</Text>
                    </View>
                    <View style={[styles.noteCell, styles.noteCellLast]}>
                      <Text style={styles.noteLabel}>Remarks</Text>
                      <Text style={styles.noteValue}>{record?.remarks || "-"}</Text>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {isFirstPage ? (
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  marginBottom: 6,
                  fontSize: 6,
                  color: "#475569",
                }}
              >
                <Text style={{ marginRight: 18 }}>
                  <Text style={{ fontWeight: "bold", color: "#0f172a" }}>Created At: </Text>
                  {formatPrintTimestamp(createdAt)}
                </Text>
                <Text>
                  <Text style={{ fontWeight: "bold", color: "#0f172a" }}>Updated At: </Text>
                  {formatPrintTimestamp(updatedAt)}
                </Text>
              </View>
            ) : null}

            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {dynamicTableHeaders.map((label, index) => (
                  <View
                    key={label}
                    style={[
                      styles.tableHeaderCell,
                      { flex: dynamicColumnWidths[index] },
                      index === dynamicColumnWidths.length - 1 ? styles.tableHeaderCellLast : null,
                    ]}
                  >
                    <Text style={styles.tableHeaderText}>{label}</Text>
                  </View>
                ))}
              </View>

              {pageItems.length ? (
                pageItems.map((item, index) => {
                  const serialNo = pageIndex === 0 ? index + 1 : 9 + (pageIndex - 1) * 16 + index + 1;

                  return (
                    <View
                      key={item?.id || `${item?.productId || "item"}-${pageIndex}-${index}`}
                      style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                      wrap={false}
                    >
                      {/* SL Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[0] }]}>
                        <Text style={styles.itemText}>{serialNo}</Text>
                      </View>

                      {/* Product Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[1] }]}>
                        <Text style={styles.itemIdentityText}>{buildProductIdentity(item)}</Text>
                        <Text style={styles.itemSubText}>{buildItemMeta(item)}</Text>
                      </View>

                      {/* Condition Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[2] }]}>
                        <Text style={styles.itemText}>{humanize(item?.condition)}</Text>
                      </View>

                      {/* Qty Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[3] }]}>
                        <Text style={styles.itemTextRight}>
                          {`${Number(item?.quantity || 0).toLocaleString()} ${item?.unitName || ""}`.trim()}
                        </Text>
                      </View>

                      {/* Optional Price Columns */}
                      {showPrice ? (
                        <>
                          <View style={[styles.itemCell, { flex: dynamicColumnWidths[4] }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(item?.unitCost || 0)}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: dynamicColumnWidths[5] }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(item?.totalCost || 0)}</Text>
                          </View>
                        </>
                      ) : null}

                      {/* Decision Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[showPrice ? 6 : 4] }]}>
                        <Text style={styles.itemStatus}>{humanize(item?.decision)}</Text>
                      </View>

                      {/* Decision Qty Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[showPrice ? 7 : 5] }]}>
                        <Text style={styles.itemTextRight}>
                          {`${Number(item?.decisionQty || 0).toLocaleString()} ${item?.unitName || ""}`.trim()}
                        </Text>
                      </View>

                      {/* Decided By Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[showPrice ? 8 : 6] }]}>
                        <Text style={styles.itemText}>{item?.decidedByName || "-"}</Text>
                      </View>

                      {/* Decided At Cell */}
                      <View
                        style={[
                          styles.itemCell,
                          { flex: dynamicColumnWidths[showPrice ? 9 : 7] },
                          styles.itemCellLast,
                        ]}
                      >
                        <Text style={styles.itemText}>
                          {item?.decidedAt ? formatDate(item.decidedAt) : "-"}
                        </Text>
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No quarantine item lines were available for this entry.</Text>
              )}
            </View>

            {isLastPage ? (
              <>
                <View style={styles.totalsBar}>
                  <Text style={styles.totalsText}>
                    Total Item: <Text style={styles.totalsValue}>{totalItemCount}</Text>
                  </Text>
                  <Text style={styles.totalsText}>
                    Total Qty: <Text style={styles.totalsValue}>{Number(totalQty || 0).toLocaleString()}</Text>
                  </Text>
                  {showPrice ? (
                    <Text style={styles.totalsText}>
                      Total Value: <Text style={styles.totalsValue}>{formatMoney(totalValue)}</Text>
                    </Text>
                  ) : null}
                </View>

                {/* 3 Signature Lines */}
                <View style={styles.signatureSection}>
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
                    <Text style={styles.signatureText}>Decided By</Text>
                    <Text style={styles.signatureSubText}>{decidedBy}</Text>
                  </View>
                </View>
              </>
            ) : null}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM quarantine single-record verification report with entry-level summary and line-item detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}