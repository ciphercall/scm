import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { printTimestampEntries } from "@/components/printing/printTimestamps";
import logo from "../../assets/images/logo/scm-logo.png";

const OFFICE_ADDRESS = "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.";

const styles = StyleSheet.create({
  page: {
    paddingTop: 16,
    paddingBottom: 28,
    paddingHorizontal: 16,
    fontSize: 7.5,
    fontFamily: "NotoSansBengali",
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  logoBox: {
    width: 140,
    minHeight: 75,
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
    height: 48,
    objectFit: "contain",
  },
  companyWrap: {
    flex: 1,
    alignItems: "center",
    paddingTop: 2,
    paddingHorizontal: 8,
  },
  companyName: {
    fontSize: 16,
    fontWeight: "bold",
    textAlign: "center",
  },
  companyMeta: {
    marginTop: 3,
    fontSize: 7.5,
    color: "#475569",
    textAlign: "center",
  },
  barcodePanel: {
    width: 175,
    minHeight: 75,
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
    fontSize: 6.5,
    color: "#334155",
    marginBottom: 2,
  },
  titleWrap: {
    marginTop: 8,
    marginBottom: 6,
    alignItems: "center",
  },
  titleText: {
    fontSize: 13,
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
  summarySingleRow: {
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
  infoPair: {
    marginBottom: 3,
  },
  infoPairLast: {
    marginBottom: 0,
  },
  summaryLabel: {
    fontSize: 5.5,
    color: "#64748b",
    textTransform: "uppercase",
    fontWeight: "bold",
  },
  summaryValue: {
    marginTop: 1,
    fontSize: 6.8,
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
    fontSize: 5.5,
    color: "#64748b",
    textTransform: "uppercase",
    fontWeight: "bold",
  },
  noteValue: {
    marginTop: 2,
    fontSize: 6.8,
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
    paddingVertical: 6,
    borderRightWidth: 1,
    borderRightColor: "#1e293b",
    justifyContent: "center",
  },
  tableHeaderCellLast: {
    borderRightWidth: 0,
  },
  tableHeaderText: {
    fontSize: 6.5,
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
    paddingVertical: 5,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
    justifyContent: "center",
  },
  itemCellLast: {
    borderRightWidth: 0,
  },
  itemText: {
    fontSize: 6.5,
    color: "#334155",
  },
  itemIdentityText: {
    fontSize: 6.8,
    fontWeight: "bold",
    color: "#0f172a",
    lineHeight: 1.2,
  },
  itemSubText: {
    marginTop: 2,
    fontSize: 6,
    color: "#64748b",
  },
  itemTextRight: {
    fontSize: 6.5,
    color: "#334155",
    textAlign: "right",
  },
  itemStatus: {
    fontSize: 6.2,
    color: "#0f172a",
    textTransform: "uppercase",
  },
  emptyState: {
    paddingHorizontal: 10,
    paddingVertical: 12,
    fontSize: 7.5,
    color: "#64748b",
    textAlign: "center",
  },
  totalsBar: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 8,
    paddingVertical: 6,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  totalsText: {
    fontSize: 7,
    color: "#334155",
    marginLeft: 12,
  },
  totalsValue: {
    fontSize: 8.5,
    fontWeight: "bold",
    color: "#0f172a",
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

function formatCurrency(value) {
  return `$${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function getIssue(printRecord = null, data = []) {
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

function paginateItems(items = [], firstPageSize = 10, nextPageSize = 18) {
  if (!items.length) return [[]];

  const pages = [items.slice(0, firstPageSize)];
  let index = firstPageSize;

  while (index < items.length) {
    pages.push(items.slice(index, index + nextPageSize));
    index += nextPageSize;
  }

  return pages;
}

export default function StockIssueSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
  showPrice = false, // Price Permission Flag
}) {
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const record = getIssue(printRecord, data);
  const recordLogo = logoSrc || record?.company?.image || logo || null;
  const issueCode =
    record?.code ||
    record?.issueNo ||
    printRecord?.documentNumber ||
    printRecord?.verificationCode ||
    "STI-PREVIEW";
  const companyName =
    record?.company?.nameEn ||
    record?.companyName ||
    config?.companyName ||
    "Supply Chain";
  const items = getItems(record);
  const itemPages = paginateItems(items);
  const totalItemCount = Number(record?.totalItems ?? items.length ?? 0);
  const totalRequestedQty = Number(
    record?.totalRequestedQty ?? items.reduce((sum, item) => sum + Number(item?.requestedQty || 0), 0),
  );
  const totalApprovedQty = Number(
    record?.totalApprovedQty ?? items.reduce((sum, item) => sum + Number(item?.approvedQty || 0), 0),
  );
  const totalIssuedQty = Number(
    record?.totalIssuedQty ?? items.reduce((sum, item) => sum + Number(item?.issuedQty || 0), 0),
  );
  const totalOutstandingQty = Number(
    record?.totalOutstandingQty ?? items.reduce((sum, item) => sum + Number(item?.outstandingQty || 0), 0),
  );
  const totalPrice = Number(
    record?.totalPrice ?? items.reduce((sum, item) => sum + Number(item?.unitPrice || 0) * Number(item?.issuedQty || 0), 0),
  );

  const vehiclePlate =
    record?.vehicleNumberPlate ||
    record?.vehicleName ||
    record?.vehiclePlateNo ||
    record?.tVehicleNo ||
    record?.vehicle?.numberPlate ||
    record?.vehicle?.tVehicleNo ||
    record?.vehicle?.vehicleNo ||
    "-";

  // Single-row summary cards (5 cards total, each holding 2 values)
  const pairedSummaryCards = [
    {
      top: { label: "Sector", value: record?.sectorName || record?.sector?.name || "-" },
      bottom: { label: "Department", value: record?.departmentName || "-" },
    },
    {
      top: { label: "Issue Type", value: humanize(record?.issueType) },
      bottom: { label: "Vehicle / Date", value: `${vehiclePlate} | ${formatDate(record?.issueDate)}` },
    },
    {
      top: { label: "Status", value: humanize(record?.status) },
      bottom: { label: "Req. Qty", value: formatQty(totalRequestedQty) },
    },
    {
      top: { label: "Approved Qty", value: formatQty(totalApprovedQty) },
      bottom: { label: "Issued Qty", value: formatQty(totalIssuedQty) },
    },
    {
      top: { label: "Outstanding Qty", value: formatQty(totalOutstandingQty) },
      bottom: { label: "Issued By", value: record?.issuedByName || "-" },
    },
  ];

  // Dynamic columns depending on showPrice permission
  const dynamicColumnWidths = showPrice
    ? [2.0, 0.8, 0.7, 0.7, 0.7, 0.7, 0.8, 0.8, 0.8, 0.9]
    : [2.3, 0.95, 0.8, 0.8, 0.8, 0.85, 0.9, 0.65, 0.95];

  const dynamicTableHeaders = showPrice
    ? ["Product", "Status", "Req", "Appr", "Iss", "Ret", "Out", "Price", "UOM", "Batch"]
    : ["Product", "Status", "Requested", "Approved", "Issued", "Returned", "Outstanding", "UOM", "Batch"];

  if (!record) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No stock issue record was available for this preview.</Text>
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
            key={`stock-issue-single-${pageIndex}`}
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
                  value={printRecord?.barcodeValue || printRecord?.verificationCode || issueCode}
                  w={140}
                  h={14}
                />
                <View style={styles.signerList}>
                  <Text style={styles.signerLine}>
                    Prep: {record?.createdByName || record?.requestedByName || "-"}
                  </Text>
                  <Text style={styles.signerLine}>Iss: {record?.issuedByName || "-"}</Text>
                  <Text style={styles.signerLine}>Appr: {record?.approvedByName || "-"}</Text>
                </View>
              </View>
            </View>

            <View style={styles.titleWrap}>
              <Text style={styles.titleText}>Stock Issue ({issueCode})</Text>
            </View>

            {isFirstPage ? (
              <View style={styles.summaryWrap}>
                <View style={styles.summarySingleRow}>
                  {pairedSummaryCards.map((card, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.summaryCell,
                        idx === pairedSummaryCards.length - 1 ? styles.summaryCellLast : null,
                      ]}
                    >
                      <View style={styles.infoPair}>
                        <Text style={styles.summaryLabel}>{card.top.label}</Text>
                        <Text style={styles.summaryValue}>{card.top.value}</Text>
                      </View>
                      <View style={[styles.infoPair, styles.infoPairLast]}>
                        <Text style={styles.summaryLabel}>{card.bottom.label}</Text>
                        <Text style={styles.summaryValue}>{card.bottom.value}</Text>
                      </View>
                    </View>
                  ))}
                </View>

                {(record?.purpose || record?.remarks) ? (
                  <View style={styles.noteRow}>
                    <View style={styles.noteCell}>
                      <Text style={styles.noteLabel}>Purpose</Text>
                      <Text style={styles.noteValue}>{record?.purpose || "-"}</Text>
                    </View>
                    <View style={[styles.noteCell, styles.noteCellLast]}>
                      <Text style={styles.noteLabel}>Remarks</Text>
                      <Text style={styles.noteValue}>{record?.remarks || "-"}</Text>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Created At / Updated At */}
            {isFirstPage ? (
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
                pageItems.map((item, index) => (
                  <View
                    key={item?.id || `${item?.productId || "item"}-${pageIndex}-${index}`}
                    style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                    wrap={false}
                  >
                    <View style={[styles.itemCell, { flex: dynamicColumnWidths[0] }]}>
                      <Text style={styles.itemIdentityText}>{getItemName(item)}</Text>
                      {item?.sku && item.sku !== "-" ? (
                        <Text style={styles.itemSubText}>{item.sku}</Text>
                      ) : null}
                    </View>
                    <View style={[styles.itemCell, { flex: dynamicColumnWidths[1] }]}>
                      <Text style={styles.itemStatus}>{humanize(item?.status)}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: dynamicColumnWidths[2] }]}>
                      <Text style={styles.itemTextRight}>{formatQty(item?.requestedQty)}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: dynamicColumnWidths[3] }]}>
                      <Text style={styles.itemTextRight}>{formatQty(item?.approvedQty)}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: dynamicColumnWidths[4] }]}>
                      <Text style={styles.itemTextRight}>{formatQty(item?.issuedQty)}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: dynamicColumnWidths[5] }]}>
                      <Text style={styles.itemTextRight}>{formatQty(item?.returnedQty)}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: dynamicColumnWidths[6] }]}>
                      <Text style={styles.itemTextRight}>{formatQty(item?.outstandingQty)}</Text>
                    </View>
                    {showPrice ? (
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[7] }]}>
                        <Text style={styles.itemTextRight}>{formatCurrency(item?.unitPrice)}</Text>
                      </View>
                    ) : null}
                    <View style={[styles.itemCell, { flex: dynamicColumnWidths[showPrice ? 8 : 7] }]}>
                      <Text style={styles.itemText}>{getItemUom(item)}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: dynamicColumnWidths[showPrice ? 9 : 8] }, styles.itemCellLast]}>
                      <Text style={styles.itemText}>{item?.batchNo || "-"}</Text>
                    </View>
                  </View>
                ))
              ) : (
                <Text style={styles.emptyState}>No stock issue item lines were available for this record.</Text>
              )}
            </View>

            {isLastPage ? (
              <View style={styles.totalsBar}>
                <Text style={styles.totalsText}>
                  Total Items: <Text style={styles.totalsValue}>{totalItemCount}</Text>
                </Text>
                <Text style={styles.totalsText}>
                  Requested: <Text style={styles.totalsValue}>{formatQty(totalRequestedQty)}</Text>
                </Text>
                <Text style={styles.totalsText}>
                  Issued: <Text style={styles.totalsValue}>{formatQty(totalIssuedQty)}</Text>
                </Text>
                <Text style={styles.totalsText}>
                  Outstanding: <Text style={styles.totalsValue}>{formatQty(totalOutstandingQty)}</Text>
                </Text>
                {showPrice ? (
                  <Text style={styles.totalsText}>
                    Total Value: <Text style={styles.totalsValue}>{formatCurrency(totalPrice)}</Text>
                  </Text>
                ) : null}
              </View>
            ) : null}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM stock issue single-record verification report with header summary and line-item detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}