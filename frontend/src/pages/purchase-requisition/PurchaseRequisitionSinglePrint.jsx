import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { printTimestampEntries } from "@/components/printing/printTimestamps";
import { sectorLabel } from "@/services/SectorService";
import { formatUomLabel } from "@/utils/uomUtils";
import defaultLogo  from "../../assets/images/logo/scm-logo.png";

const OFFICE_ADDRESS = "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.";

// "Created At" / "Updated At" (date + time) single-line strip — PDF-safe.
function PrintTimestampStrip({ record, style }) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        ...style,
      }}
      wrap={false}
    >
      {printTimestampEntries(record).map((entry) => (
        <Text
          key={entry.label}
          style={{ fontSize: 7, color: "#374151", marginRight: 24 }}
        >
          <Text style={{ fontWeight: "bold", color: "#111827" }}>{entry.label}: </Text>
          {entry.value}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 16,
    paddingBottom: 28,
    paddingHorizontal: 16,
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
    width: 110,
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
    fontSize: 12,
    fontWeight: "bold",
    textAlign: "center",
  },
  companyMeta: {
    marginTop: 2,
    fontSize: 7.5,
    color: "#475569",
    textAlign: "center",
  },
  barcodePanel: {
    width: 160,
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
    marginTop: 6,
    width: "100%",
  },
  signerLine: {
    fontSize: 6.5,
    color: "#334155",
    marginBottom: 2,
  },
  titleWrap: {
    marginTop: 8,
    marginBottom: 8,
    alignItems: "center",
  },
  titleText: {
    fontSize: 11,
    fontWeight: "bold",
    textAlign: "center",
  },
  /* Single-row Summary Cards Wrapper */
  summaryWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#f8fafc",
    marginBottom: 10,
  },
  summaryGrid: {
    flexDirection: "row",
    width: "100%",
  },
  summaryCell: {
    flex: 1,
    borderRightWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 5,
    paddingVertical: 4,
    justifyContent: "center",
  },
  summaryCellLast: {
    borderRightWidth: 0,
  },
  cardBlock: {
    marginBottom: 3,
  },
  summaryLabel: {
    fontSize: 5.8,
    color: "#64748b",
    textTransform: "uppercase",
    fontWeight: "bold",
  },
  summaryValue: {
    marginTop: 1,
    fontSize: 7.2,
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
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  noteCellLast: {
    borderRightWidth: 0,
  },
  noteLabel: {
    fontSize: 6,
    color: "#64748b",
    textTransform: "uppercase",
    fontWeight: "bold",
  },
  noteValue: {
    marginTop: 2,
    fontSize: 7,
    color: "#334155",
    lineHeight: 1.2,
  },
 tableWrap: {
  borderWidth: 1,
  borderColor: "#cbd5e1",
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
    fontSize: 6.8,
    color: "#334155",
  },
  itemIdentityText: {
    fontSize: 7,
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
    fontSize: 6.8,
    color: "#334155",
    textAlign: "right",
  },
  itemStockText: {
    fontSize: 6.4,
    color: "#047857",
    lineHeight: 1.25,
  },
  itemStockEmpty: {
    fontSize: 6.4,
    color: "#94a3b8",
  },
  itemStatus: {
    fontSize: 6.3,
    color: "#0f172a",
    textTransform: "uppercase",
  },
  itemRemarks: {
    marginTop: 3,
    fontSize: 6.8,
    borderTopWidth: 1,
    borderTopColor: "#bec1c5",
    paddingHorizontal: 8,
    paddingVertical: 5,
    color: "#0f172a",
    lineHeight: 1.25,
  },
  itemPriceRef: {
    marginTop: 1.5,
    fontSize: 5.8,
    color: "#64748b",
    textAlign: "right",
  },
  emptyState: {
    paddingHorizontal: 10,
    paddingVertical: 14,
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
    fontSize: 7.5,
    color: "#334155",
    marginLeft: 14,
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

function formatMoney(value) {
  return `${Number(value || 0).toLocaleString()}`;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function getRequisition(printRecord = null, data = []) {
  const sourceRequisition = data?.[0] || null;
  const snapshotRequisition = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotRequisition) return sourceRequisition;
  if (!sourceRequisition) return snapshotRequisition;

  return {
    ...sourceRequisition,
    ...snapshotRequisition,
    company: {
      ...(sourceRequisition?.company || {}),
      ...(snapshotRequisition?.company || {}),
      image: snapshotRequisition?.company?.image || sourceRequisition?.company?.image || null,
    },
  };
}

function getItems(requisition = null) {
  return Array.isArray(requisition?.items) ? requisition.items : [];
}

function buildProductIdentity(item = {}) {
  const categoryName = item?.product?.category?.name || "-";
  const productName = item?.product?.productName || "-";
  const productCode = item?.product?.productId || item?.product?.id || item?.productId || "-";

  return `${productName} (${productCode}) — ${categoryName}`;
}

function getAvailableStocks(item = {}) {
  return (Array.isArray(item?.availableSectorStocks) ? item.availableSectorStocks : [])
    .filter((stock) => Number(stock?.availableQty || 0) > 0);
}

function formatStockLine(stock = {}, fallbackUnit = "") {
  const qty = Number(stock?.availableQty || 0).toLocaleString();
  const unit = stock?.unit || fallbackUnit || "";
  return `${stock?.sectorName || "Sector"}: ${qty} ${unit}`.trim();
}

function buildItemMeta(item = {}) {
  return item?.specifications ? `Spec: ${item.specifications}` : "No extra item notes.";
}

function getSourceRequestNos(requisition = null) {
  const refs = new Set();
  if (Array.isArray(requisition?.productRequestReferences)) {
    requisition.productRequestReferences.forEach((ref) => {
      if (ref?.requestNo) refs.add(ref.requestNo);
    });
  }
  getItems(requisition).forEach((item) => {
    if (item?.requestNo) {
      refs.add(item.requestNo);
    } else if (item?.remarks) {
      const match = String(item.remarks).match(/PRE-\d+-\d+/);
      if (match) refs.add(match[0]);
    }
  });
  return Array.from(refs);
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

export default function PurchaseRequisitionSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logo = null,
  orientation = "landscape",
  showPrice = true, // Added price permission prop (default: true)
}) {
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const requisition = getRequisition(printRecord, data);
  const requisitionLogo = logo || requisition?.company?.image || defaultLogo || null;
  const requisitionCode = requisition?.prNo || printRecord?.documentNumber || printRecord?.verificationCode || "PR-PREVIEW";
  const companyName = requisition?.company?.nameEn || requisition?.company?.nameBn || config?.companyName || "Supply Chain";
  const currency = requisition?.currency || "BDT";
  const items = getItems(requisition);
  // const itemPages = paginateItems(items);
  const sourceRequestNos = getSourceRequestNos(requisition);

  const subtotal = Number(
    requisition?.totalAmount || items.reduce((sum, item) => sum + Number(item?.amount || 0), 0)
  );
  const taxAmount = Number(requisition?.taxAmount || 0);
  const grandTotal = Number(requisition?.grandTotal ?? subtotal + taxAmount);
  const totalItemCount = Number(requisition?.itemsCount ?? items.length ?? 0);

  // Structured summary entries: 5 cards in 1 row, each containing 2 metrics
  const summaryCards = [
    {
      top: { label: "PR TYPE", value: humanize(requisition?.prType) },
      bottom: { label: "PRIORITY", value: humanize(requisition?.priority) },
    },
    {
      top: { label: "REQ DATE", value: formatDate(requisition?.prDate) },
      bottom: { label: "REQUIRED DATE", value: formatDate(requisition?.requiredDate) },
    },
    {
      top: {
        // `Name (SectorCode)` — the code is HRM-assigned and read-only.
        label: "SECTOR",
        value: sectorLabel(
          requisition?.sector && typeof requisition.sector === "object"
            ? { sectorCode: requisition?.sectorCode, ...requisition.sector }
            : { name: "", sectorCode: requisition?.sectorCode },
          requisition?.sector?.name || "-",
        ),
      },
      bottom: { label: "DEPARTMENT", value: requisition?.department?.name || "-" },
    },
    {
      top: { label: "PROJECT", value: requisition?.project?.projectName || requisition?.project?.name || "-" },
      bottom: { label: "VALID UNTIL", value: formatDate(requisition?.validUntil) },
    },
    {
      top: { label: "SOURCE REQUEST", value: sourceRequestNos.length ? sourceRequestNos.join(", ") : "Direct Requisition" },
      bottom: { label: "STATUS", value: humanize(requisition?.status) },
    },
  ];

  // Dynamic table column layout based on price permission
  const columns = [
    { label: "SL", width: 0.45 },
    { label: "Item Description", width: showPrice ? 2.0 : 3.3 },
    { label: "UOM", width: 0.75 },
    { label: "Qty", width: 0.65 },
    { label: "Ordered", width: 0.75 },
    { label: "Pending", width: 0.75 },
    { label: "Available Stock", width: showPrice ? 1.3 : 1.6 },
    ...(showPrice
      ? [
          { label: "Unit Price", width: 1.15 },
          { label: "Tax", width: 0.65 },
          { label: "Amount", width: 0.95 },
        ]
      : []),
    { label: "Status / Note", width: 1.2 },
  ];

  if (!requisition) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No purchase requisition record was available for this preview.</Text>
        </Page>
      </Document>
    );
  }

  return (
    <Document>
      <Page size="A4" orientation={pageOrientation} style={styles.page}>
        {/* Header Section - first page only */}
        <View style={styles.headerRow}>
          <View style={styles.logoBox}>
            {requisitionLogo ? <Image src={requisitionLogo} style={styles.logoImage} /> : null}
          </View>

          <View style={styles.companyWrap}>
            <Text style={styles.companyName}>{companyName}</Text>
            <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
          </View>

          <View style={styles.barcodePanel}>
            <FakeBarcode
              value={printRecord?.barcodeValue || printRecord?.verificationCode || requisitionCode}
              w={140}
              h={14}
            />
            <View style={styles.signerList}>
              <Text style={styles.signerLine}>Prepared By: {requisition?.creator?.name || "-"}</Text>
              <Text style={styles.signerLine}>Approved By: {requisition?.approver?.name || "-"}</Text>
            </View>
          </View>
        </View>

        {/* Title */}
        <View style={styles.titleWrap}>
          <Text style={styles.titleText}>Purchase Requisition ({requisitionCode})</Text>
        </View>

        {/* Summary */}
        <View style={styles.summaryWrap} wrap={false}>
          <View style={styles.summaryGrid}>
            {summaryCards.map((card, idx) => (
              <View
                key={idx}
                style={[
                  styles.summaryCell,
                  idx === summaryCards.length - 1 ? styles.summaryCellLast : null,
                ]}
              >
                <View style={styles.cardBlock}>
                  <Text style={styles.summaryLabel}>{card.top.label}</Text>
                  <Text style={styles.summaryValue} numberOfLines={1}>{card.top.value}</Text>
                </View>
                <View>
                  <Text style={styles.summaryLabel}>{card.bottom.label}</Text>
                  <Text style={styles.summaryValue} numberOfLines={1}>{card.bottom.value}</Text>
                </View>
              </View>
            ))}
          </View>

          {(requisition?.title || requisition?.justification || requisition?.note) ? (
            <View style={styles.noteRow}>
              <View style={styles.noteCell}>
                <Text style={styles.noteLabel}>Title</Text>
                <Text style={styles.noteValue}>{requisition?.title || "-"}</Text>
              </View>
              <View style={styles.noteCell}>
                <Text style={styles.noteLabel}>Justification</Text>
                <Text style={styles.noteValue}>{requisition?.justification || "-"}</Text>
              </View>
              <View style={[styles.noteCell, styles.noteCellLast]}>
                <Text style={styles.noteLabel}>Internal Note</Text>
                <Text style={styles.noteValue}>{requisition?.note || "-"}</Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* Created At / Updated At — date + time */}
        <PrintTimestampStrip record={requisition} style={{ marginTop: 4 }} />

        {/* Table */}
        <View style={styles.tableWrap}>
          {/* fixed = repeats on every page; this is the only repeated block */}
          <View style={styles.tableHeader} fixed>
            {columns.map((col, index) => (
              <View
                key={col.label}
                style={[
                  styles.tableHeaderCell,
                  { flex: col.width },
                  index === columns.length - 1 ? styles.tableHeaderCellLast : null,
                ]}
              >
                <Text style={styles.tableHeaderText}>{col.label}</Text>
              </View>
            ))}
          </View>

          {items.length ? (
            items.map((item, index) => (
              <View
                key={item?.id || `${item?.productId || "item"}-${index}`}
                style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                wrap={false}
              >
                <View style={[styles.itemCell, { flex: columns[0].width }]}>
                  <Text style={styles.itemText}>{index + 1}</Text>
                </View>

                <View style={[styles.itemCell, { flex: columns[1].width }]}>
                  <Text style={styles.itemIdentityText}>{buildProductIdentity(item)}</Text>
                  <Text style={styles.itemSubText}>{buildItemMeta(item)}</Text>
                </View>

                <View style={[styles.itemCell, { flex: columns[2].width }]}>
                  <Text style={styles.itemText}>{formatUomLabel(item)}</Text>
                </View>

                <View style={[styles.itemCell, { flex: columns[3].width }]}>
                  <Text style={styles.itemTextRight}>{Number(item?.quantity || 0).toLocaleString()}</Text>
                </View>
                <View style={[styles.itemCell, { flex: columns[4].width }]}>
                  <Text style={styles.itemTextRight}>{Number(item?.orderedQty || 0).toLocaleString()}</Text>
                </View>
                <View style={[styles.itemCell, { flex: columns[5].width }]}>
                  <Text style={styles.itemTextRight}>{Number(item?.pendingQty || 0).toLocaleString()}</Text>
                </View>

                <View style={[styles.itemCell, { flex: columns[6].width }]}>
                  {getAvailableStocks(item).length ? (
                    getAvailableStocks(item).map((stock, stockIndex) => (
                      <Text key={stockIndex} style={styles.itemStockText}>
                        {formatStockLine(stock, item?.uomName)}
                      </Text>
                    ))
                  ) : (
                    <Text style={styles.itemStockEmpty}>No available stock</Text>
                  )}
                </View>

                {showPrice ? (
                  <>
                    <View style={[styles.itemCell, { flex: 1.15 }]}>
                      <Text style={styles.itemTextRight}>Avg price: {formatMoney(item?.estimatedPrice || 0)}</Text>
                      <Text style={styles.itemTextRight}>
                        PO price: {Number(item?.lastPoPrice) > 0 ? formatMoney(item.lastPoPrice) : "-"}
                      </Text>
                    </View>
                    <View style={[styles.itemCell, { flex: 0.65 }]}>
                      <Text style={styles.itemTextRight}>{formatMoney(item?.taxAmount || 0)}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: 0.95 }]}>
                      <Text style={styles.itemTextRight}>{formatMoney(item?.totalAmount ?? item?.amount ?? 0)}</Text>
                    </View>
                  </>
                ) : null}

                <View style={[styles.itemCell, { flex: columns[columns.length - 1].width }, styles.itemCellLast]}>
                  <Text style={styles.itemStatus}>{humanize(item?.status)}</Text>
                  {item?.remarks ? (
                    <Text style={styles.itemRemarks}> {item.remarks}</Text>
                  ) : null}
                </View>
              </View>
            ))
          ) : (
            <Text style={styles.emptyState}>No requisition item lines were available for this purchase requisition.</Text>
          )}
        </View>

        {/* Totals - once, after the last row, never split */}
        <View style={styles.totalsBar} wrap={false}>
          <Text style={styles.totalsText}>
            Total Item: <Text style={styles.totalsValue}>{totalItemCount}</Text>
          </Text>
          {showPrice ? (
            <>
              <Text style={styles.totalsText}>
                Subtotal: <Text style={styles.totalsValue}>{formatMoney(subtotal)}</Text>
              </Text>
              <Text style={styles.totalsText}>
                Tax: <Text style={styles.totalsValue}>{formatMoney(taxAmount)}</Text>
              </Text>
              <Text style={styles.totalsText}>
                Grand Total: <Text style={styles.totalsValue}>{formatMoney(grandTotal)}</Text>
              </Text>
            </>
          ) : null}
        </View>

        <PdfPrintAuditFooter
          printRecord={printRecord}
          leftText="SCM purchase requisition single-record verification report with requisition-level summary and line-item detail"
        />
      </Page>
    </Document>
  );
}