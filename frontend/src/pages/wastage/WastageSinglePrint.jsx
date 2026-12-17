import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import {
  formatPrintTimestamp,
  resolvePrintTimestamps,
} from "@/components/printing/printTimestamps";
import logo from "../../assets/images/logo/scm-logo.png";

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

  /* Bottom 3 Signature Lines Styling */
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

function formatQty(value) {
  return Number(value || 0).toLocaleString();
}

function formatMoney(value) {
  return `Tk ${Number(value || 0).toLocaleString()}`;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function getWastage(printRecord = null, data = []) {
  const sourceRecord = data?.[0] || null;
  const snapshotRecord = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotRecord) return sourceRecord;
  if (!sourceRecord) return snapshotRecord;

  return {
    ...sourceRecord,
    ...snapshotRecord,
    items: Array.isArray(snapshotRecord?.items) && snapshotRecord.items.length
      ? snapshotRecord.items
      : sourceRecord?.items,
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

function getItemName(item = {}) {
  return item?.productName || item?.product?.productName || item?.name || "-";
}

function getItemUom(item = {}) {
  return item?.uom || item?.unit || item?.product?.unit?.name || "-";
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

export default function WastageSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
  showPrice = true, // Price permission toggle
}) {
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const record = getWastage(printRecord, data);
  const { createdAt, updatedAt } = resolvePrintTimestamps(record);
  const recordLogo = logoSrc || record?.company?.image || logo || null;
  const wastageCode =
    record?.code ||
    record?.wastageNo ||
    printRecord?.documentNumber ||
    printRecord?.verificationCode ||
    "WST-PREVIEW";
  const companyName =
    record?.company?.nameEn ||
    record?.companyName ||
    config?.companyName ||
    "Supply Chain";
  const items = getItems(record);
  const itemPages = paginateItems(items);
  const totalItemCount = Number(record?.totalItems ?? items.length ?? 0);
  const totalQty = Number(
    record?.totalQty ?? items.reduce((sum, item) => sum + Number(item?.quantity || 0), 0)
  );
  const totalValue = Number(
    record?.totalValue ?? items.reduce((sum, item) => sum + Number(item?.totalCost || 0), 0)
  );
  const reportedBy = record?.reportedByName || record?.createdByName || "-";
  const approvedBy = record?.approvedByName || "-";
  const notesDescription = record?.description || record?.remarks || "";

  // 1-line cards with 2 infos vertically per card
  const cardPairs = [
    {
      top: { label: "Sector", value: record?.sectorName || record?.sector?.name || "-" },
      bottom: { label: "Disposal", value: record?.disposalCode || "-" },
    },
    {
      top: { label: "Type", value: humanize(record?.wastageType) },
      bottom: { label: "Recheck", value: record?.quarantineCode || "-" },
    },
    {
      top: { label: "Date", value: formatDate(record?.wastageDate) },
      bottom: { label: "Reported By", value: reportedBy },
    },
    {
      top: { label: "Status", value: humanize(record?.status) },
      bottom: { label: "Approved By", value: approvedBy },
    },
    {
      top: { label: "Total Qty", value: formatQty(totalQty) },
      bottom: {
        label: showPrice ? "Total Value" : "Total Items",
        value: showPrice ? formatMoney(totalValue) : totalItemCount,
      },
    },
  ];

  // Dynamic headers and column flex ratios based on showPrice
  const dynamicColumnWidths = showPrice
    ? [0.5, 2.5, 0.8, 0.7, 1.1, 1.1, 1.1]
    : [0.5, 3.8, 1.0, 0.9, 1.8];

  const dynamicTableHeaders = showPrice
    ? ["SL", "Product", "Qty", "UOM", "Unit Cost", "Line Value", "Batch"]
    : ["SL", "Product", "Qty", "UOM", "Batch"];

  if (!record) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No wastage record was available for this preview.</Text>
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
            key={`wastage-single-${pageIndex}`}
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
                  value={printRecord?.barcodeValue || printRecord?.verificationCode || wastageCode}
                  w={135}
                  h={14}
                />
                <View style={styles.signerList}>
                  <Text style={styles.signerLine}>Prepared By: {reportedBy}</Text>
                  <Text style={styles.signerLine}>Approved By: {approvedBy}</Text>
                </View>
              </View>
            </View>

            <View style={styles.titleWrap}>
              <Text style={styles.titleText}>Wastage ({wastageCode})</Text>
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

                {(record?.reason || notesDescription) ? (
                  <View style={styles.noteRow}>
                    <View style={styles.noteCell}>
                      <Text style={styles.noteLabel}>Reason</Text>
                      <Text style={styles.noteValue}>{record?.reason || "-"}</Text>
                    </View>
                    <View style={[styles.noteCell, styles.noteCellLast]}>
                      <Text style={styles.noteLabel}>Description / Remarks</Text>
                      <Text style={styles.noteValue}>{notesDescription || "-"}</Text>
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
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[0] }]}>
                        <Text style={styles.itemText}>{serialNo}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[1] }]}>
                        <Text style={styles.itemIdentityText}>{getItemName(item)}</Text>
                        {item?.sku && item.sku !== "-" ? (
                          <Text style={styles.itemSubText}>{item.sku}</Text>
                        ) : null}
                        {item?.remarks ? <Text style={styles.itemSubText}>{item.remarks}</Text> : null}
                      </View>

                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[2] }]}>
                        <Text style={styles.itemTextRight}>{formatQty(item?.quantity)}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[3] }]}>
                        <Text style={styles.itemText}>{getItemUom(item)}</Text>
                      </View>

                      {showPrice ? (
                        <>
                          <View style={[styles.itemCell, { flex: dynamicColumnWidths[4] }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(item?.unitCost)}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: dynamicColumnWidths[5] }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(item?.totalCost)}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: dynamicColumnWidths[6] }, styles.itemCellLast]}>
                            <Text style={styles.itemText}>{item?.batchNo || "-"}</Text>
                          </View>
                        </>
                      ) : (
                        <View style={[styles.itemCell, { flex: dynamicColumnWidths[4] }, styles.itemCellLast]}>
                          <Text style={styles.itemText}>{item?.batchNo || "-"}</Text>
                        </View>
                      )}
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No wastage item lines were available for this record.</Text>
              )}
            </View>

            {isLastPage ? (
              <>
                <View style={styles.totalsBar}>
                  <Text style={styles.totalsText}>
                    Total Items: <Text style={styles.totalsValue}>{totalItemCount}</Text>
                  </Text>
                  <Text style={styles.totalsText}>
                    Qty: <Text style={styles.totalsValue}>{formatQty(totalQty)}</Text>
                  </Text>
                  {showPrice ? (
                    <Text style={styles.totalsText}>
                      Value: <Text style={styles.totalsValue}>{formatMoney(totalValue)}</Text>
                    </Text>
                  ) : null}
                </View>

                {/* 3 Signature Lines */}
                <View style={styles.signatureSection}>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Prepared By</Text>
                    <Text style={styles.signatureSubText}>{reportedBy}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Checked By</Text>
                    <Text style={styles.signatureSubText}>Store / Dept Head</Text>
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
              leftText="SCM wastage single-record verification report with header summary and line-item detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}