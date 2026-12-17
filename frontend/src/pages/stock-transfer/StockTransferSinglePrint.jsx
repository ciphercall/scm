import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { printTimestampEntries } from "@/components/printing/printTimestamps";

const OFFICE_ADDRESS = "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.";

const styles = StyleSheet.create({
  page: {
    paddingTop: 20,
    paddingBottom: 34,
    paddingHorizontal: 20,
    fontSize: 9,
    fontFamily: "NotoSansBengali",
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  logoBox: {
    width: 100,
    minHeight: 50,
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
    height: 50,
    objectFit: "contain",
  },
  companyWrap: {
    flex: 1,
    alignItems: "center",
    paddingTop: 4,
    paddingHorizontal: 12,
  },
  companyName: {
    fontSize: 14,
    fontWeight: "bold",
    textAlign: "center",
  },
  companyMeta: {
    marginTop: 4,
    fontSize: 9.2,
    color: "#475569",
    textAlign: "center",
  },
  barcodePanel: {
    width: 185,
    minHeight:50,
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
    fontSize: 7.8,
    color: "#334155",
    marginBottom: 3,
  },
  panelMeta: {
    marginTop: 6,
    fontSize: 7.4,
    color: "#64748b",
    textAlign: "center",
  },
  titleWrap: {
    marginTop: 12,
    marginBottom: 10,
    alignItems: "center",
  },
  titleText: {
    fontSize: 14,
    fontWeight: "bold",
    textAlign: "center",
  },
  routeBanner: {
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  routeSectorText: {
    fontSize: 13.5,
    fontWeight: "bold",
    color: "#0f172a",
  },
  routeArrow: {
    fontSize: 13.5,
    color: "#64748b",
    marginHorizontal: 14,
  },
  summaryWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#f8fafc",
    marginBottom: 12,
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
    fontSize: 7.4,
    color: "#64748b",
    textTransform: "uppercase",
  },
  summaryValue: {
    marginTop: 4,
    fontSize: 9.6,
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
    fontSize: 8.2,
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
    fontSize: 8.4,
    color: "#334155",
  },
  itemIdentityText: {
    fontSize: 8.5,
    fontWeight: "bold",
    color: "#0f172a",
    lineHeight: 1.3,
  },
  itemSubText: {
    marginTop: 3,
    fontSize: 7.4,
    color: "#64748b",
  },
  itemTextRight: {
    fontSize: 8.4,
    color: "#334155",
    textAlign: "right",
  },
  itemTextCenter: {
    fontSize: 8.4,
    color: "#334155",
    textAlign: "center",
  },
  itemStatus: {
    fontSize: 7.8,
    color: "#0f172a",
    textTransform: "uppercase",
  },
  emptyState: {
    paddingHorizontal: 10,
    paddingVertical: 16,
    fontSize: 8,
    color: "#64748b",
    textAlign: "center",
  },
  totalsBar: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  totalsText: {
    fontSize: 9,
    color: "#334155",
    marginLeft: 18,
  },
  totalsValue: {
    fontSize: 11,
    fontWeight: "bold",
    color: "#0f172a",
  },
  signatureWrap: {
    marginTop: 30,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  signatureBox: {
    width: "30%",
    alignItems: "center",
  },
  signatureLine: {
    borderTopWidth: 1,
    borderTopColor: "#334155",
    width: "100%",
    marginBottom: 5,
  },
  signatureLabel: {
    fontSize: 8.5,
    fontWeight: "bold",
    color: "#334155",
  },
});

const columnWidths = [0.5, 2.6, 1.3, 1.2, 1.2, 1.2, 1.1];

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

function formatQtyWithUom(value, uomName) {
  const qty = formatQty(value);
  return uomName ? `${qty} ${uomName}` : qty;
}

function formatMoney(value) {
  return `${Number(value || 0).toLocaleString()}`;
}

function humanize(value) {
  const text = String(value || "").trim();

  if (!text) {
    return "-";
  }

  return text
    .replace(/-/g, " ")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getSourceLabel(record = {}) {
  if (record?.quarantineId || record?.quarantineItemId) return "Recheck Source";
  if (record?.requestId || record?.product_request_id) return "From Request";
  return "Direct Transfer";
}

function getRecord(printRecord = null, data = []) {
  const sourceRecord = data?.[0] || null;
  const snapshotRecord = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotRecord) {
    return sourceRecord;
  }

  if (!sourceRecord) {
    return snapshotRecord;
  }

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
  const productName = item?.product?.productName || item?.productName || "-";
  const productCode = item?.sku || item?.productId || item?.product?.productId || "-";

  return `${productName} (${productCode})`;
}

function buildItemMeta(item = {}) {
  const parts = [];

  if (item?.batchNo) parts.push(`Batch: ${item.batchNo}`);
  if (item?.condition || item?.stockCondition) parts.push(`Condition: ${humanize(item?.condition || item?.stockCondition)}`);
  if (Number(item?.varianceQty || 0) !== 0) parts.push(`Variance: ${formatQty(item.varianceQty)}`);

  return parts.join(" | ") || "No extra item notes.";
}

function paginateItems(items = [], firstPageSize = 9, nextPageSize = 16) {
  if (!items.length) {
    return [[]];
  }

  const pages = [items.slice(0, firstPageSize)];
  let index = firstPageSize;

  while (index < items.length) {
    pages.push(items.slice(index, index + nextPageSize));
    index += nextPageSize;
  }

  return pages;
}

export default function StockTransferSinglePrint({ data = [], printRecord = null, config = null, logoSrc = null , orientation = "landscape"}) {
   const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const record = getRecord(printRecord, data);
  const recordLogo = logoSrc || record?.company?.image || null;
  const transferCode = record?.code || printRecord?.documentNumber || printRecord?.verificationCode || "TRF-PREVIEW";
  const companyName = record?.companyName || record?.company?.nameEn || config?.companyName || "Supply Chain";
  const items = getItems(record);
  const itemPages = paginateItems(items);
  const requestedQty = Number(
    record?.requestedQtyTotal
      ?? record?.totalQty
      ?? items.reduce((sum, item) => sum + Number(item?.requestedQty || 0), 0),
  );
  const receivedQty = Number(
    record?.receivedQtyTotal
      ?? items.reduce((sum, item) => sum + Number(item?.receivedQty || 0), 0),
  );
  const totalItemCount = Number(record?.totalItems ?? items.length ?? 0);
  const summaryEntries = [
    { label: "Company", value: record?.companyName || record?.company?.nameEn || "-" },
    { label: "Transfer Type", value: record?.transferType === "branch_transfer" ? "Branch Transfer" : "Sector Transfer" },
    { label: "Source", value: getSourceLabel(record) },
    { label: "Transport Type", value: record?.transportType || "-" },
    { label: "Transfer Date", value: formatDate(record?.transferDate) },
    { label: "Status", value: humanize(record?.status) },
    { label: "Load By", value: record?.loaderName && record.loaderName !== "-" ? record.loaderName : (record?.loadBy ? String(record.loadBy) : "-") },
    { label: "Labour Group", value: record?.labourGroupName || "-" },
    { label: "Labour Bill", value: record?.labourBill ? formatMoney(record.labourBill) : "-" },
    { label: "Total Items", value: String(totalItemCount) },
    { label: "Requested / Received Qty", value: `${formatQty(requestedQty)} / ${formatQty(receivedQty)}` },
    { label: "Requested By", value: record?.requestedByName || "-" },
    { label: "Approved By", value: record?.approvedByName && record.approvedByName !== "-" ? record.approvedByName : "Awaiting approval" },
  ];

  if (!record) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No stock transfer record was available for this preview.</Text>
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
            key={`stock-transfer-single-${pageIndex}`}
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
                  value={printRecord?.barcodeValue || printRecord?.verificationCode || transferCode}
                  w={150}
                  h={16}
                />
                {/* <View style={styles.signerList}>
                  <Text style={styles.signerLine}>Requested By: {record?.requestedByName || "-"}</Text>
                  <Text style={styles.signerLine}>Approved By: {record?.approvedByName || "-"}</Text>
                  <Text style={styles.signerLine}>Received By: {record?.receivedByName || "-"}</Text>
                </View> */}
                {/* <Text style={styles.panelMeta}>Generated: {formatDate(printRecord?.printedAt || printRecord?.createdAt || dayjs(), "YYYY-MM-DD")}</Text>
                <Text style={styles.panelMeta}>Page: {pageIndex + 1} / {itemPages.length}</Text> */}
              </View>
            </View>

            <View style={styles.titleWrap}>
              <Text style={styles.titleText}>Stock Transfer ({transferCode})</Text>
            </View>

            {isFirstPage ? (
              <>
                <View style={styles.routeBanner}>
                  <Text style={styles.routeSectorText}>From:{record?.fromSectorName || "Source pending"}</Text>
                  <Text style={styles.routeArrow}>→</Text>
                  <Text style={styles.routeSectorText}>To:{record?.toSectorName || "Destination pending"}</Text>
                </View>

                <View style={styles.summaryWrap}>
                  <View style={styles.summaryGrid}>
                    {summaryEntries.map((entry) => (
                      <View key={entry.label} style={styles.summaryCell}>
                        <Text style={styles.summaryLabel}>{entry.label}</Text>
                        <Text style={styles.summaryValue}>{entry.value || "-"}</Text>
                      </View>
                    ))}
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
              </>
            ) : null}

            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {[
                  "SL",
                  "Product",
                  "Status",
                  "Requested",
                  "Dispatched",
                  "Received",
                  "Variance",
                ].map((label, index) => (
                  <View
                    key={label}
                    style={[
                      styles.tableHeaderCell,
                      { flex: columnWidths[index] },
                      index === columnWidths.length - 1 ? styles.tableHeaderCellLast : null,
                    ]}
                  >
                    <Text style={styles.tableHeaderText}>{label}</Text>
                  </View>
                ))}
              </View>

              {pageItems.length ? (
                pageItems.map((item, index) => (
                  <View
                    key={item?.id || `${item?.product?.id || item?.productId || "item"}-${pageIndex}-${index}`}
                    style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                    wrap={false}
                  >
                    <View style={[styles.itemCell, { flex: columnWidths[0] }]}>
                      <Text style={styles.itemTextCenter}>{items.indexOf(item) + 1}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: columnWidths[1] }]}>
                      <Text style={styles.itemIdentityText}>{buildProductIdentity(item)}</Text>
                      <Text style={styles.itemSubText}>{buildItemMeta(item)}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: columnWidths[2] }]}>
                      <Text style={styles.itemStatus}>{humanize(item?.status)}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: columnWidths[3] }]}>
                      <Text style={styles.itemTextRight}>{formatQtyWithUom(item?.requestedQty, item?.uomName)}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: columnWidths[4] }]}>
                      <Text style={styles.itemTextRight}>{formatQtyWithUom(item?.dispatchedQty, item?.uomName)}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: columnWidths[5] }]}>
                      <Text style={styles.itemTextRight}>{formatQtyWithUom(item?.receivedQty, item?.uomName)}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: columnWidths[6] }, styles.itemCellLast]}>
                      <Text style={styles.itemTextRight}>{formatQtyWithUom(item?.varianceQty, item?.uomName)}</Text>
                    </View>
                  </View>
                ))
              ) : (
                <Text style={styles.emptyState}>No transfer item lines were available for this record.</Text>
              )}
            </View>

            {isLastPage ? (
              <View style={styles.totalsBar}>
                <Text style={styles.totalsText}>Total Item: <Text style={styles.totalsValue}>{totalItemCount}</Text></Text>
                <Text style={styles.totalsText}>Requested Qty: <Text style={styles.totalsValue}>{formatQty(requestedQty)}</Text></Text>
                <Text style={styles.totalsText}>Received Qty: <Text style={styles.totalsValue}>{formatQty(receivedQty)}</Text></Text>
              </View>
            ) : null}

            {isLastPage ? (
              <View style={styles.signatureWrap}>
                {["Prepared By", "Approved By", "Received By"].map((label) => (
                  <View key={label} style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureLabel}>{label}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM stock transfer single-record verification report with route summary and line-item detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}