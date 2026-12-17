import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { printTimestampEntries } from "@/components/printing/printTimestamps";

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
    paddingTop: 14,
    paddingBottom: 24,
    paddingHorizontal: 14,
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
    width: 100,
    minHeight: 65,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
    padding: 4,
    backgroundColor: "#ffffff",
  },
  logoImage: {
    width: "100%",
    height: 42,
    objectFit: "contain",
  },
  companyWrap: {
    flex: 1,
    alignItems: "center",
    paddingTop: 2,
    paddingHorizontal: 8,
  },
  companyName: {
    fontSize: 11,
    fontWeight: "bold",
    textAlign: "center",
  },
  companyMeta: {
    marginTop: 2,
    fontSize: 6.8,
    color: "#475569",
    textAlign: "center",
  },
  barcodePanel: {
    width: 150,
    minHeight: 65,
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
    marginBottom: 1,
  },
  /* Scaled-down title section */
  titleWrap: {
    marginTop: 6,
    marginBottom: 6,
    alignItems: "center",
  },
  titleText: {
    fontSize: 10,
    fontWeight: "bold",
    textAlign: "center",
  },
  /* Single-Row Card Layout (5 cards x 2 metrics each) */
  summaryWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 5,
    overflow: "hidden",
    backgroundColor: "#f8fafc",
    marginBottom: 6,
  },
  summaryRow: {
    flexDirection: "row",
  },
  summaryCard: {
    flex: 1,
    borderRightWidth: 1,
    borderRightColor: "#cbd5e1",
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  summaryCardLast: {
    borderRightWidth: 0,
  },
  cardMetricBlock: {
    marginBottom: 2,
  },
  cardMetricBlockLast: {
    marginBottom: 0,
  },
  summaryLabel: {
    fontSize: 5.5,
    color: "#64748b",
    fontWeight: "bold",
    textTransform: "uppercase",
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
    paddingVertical: 3,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  noteCellLast: {
    borderRightWidth: 0,
  },
  noteLabel: {
    fontSize: 5.5,
    color: "#64748b",
    fontWeight: "bold",
    textTransform: "uppercase",
  },
  noteValue: {
    marginTop: 1,
    fontSize: 6.2,
    color: "#334155",
  },
  tableWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 5,
    overflow: "hidden",
    backgroundColor: "#ffffff",
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#0f172a",
  },
  tableHeaderCell: {
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderRightWidth: 1,
    borderRightColor: "#1e293b",
    justifyContent: "center",
  },
  tableHeaderCellLast: {
    borderRightWidth: 0,
  },
  tableHeaderText: {
    fontSize: 6.2,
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
    fontSize: 6.4,
    fontWeight: "bold",
    color: "#0f172a",
  },
  itemSubText: {
    marginTop: 1,
    fontSize: 5.8,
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
  },
  emptyState: {
    padding: 10,
    fontSize: 7,
    color: "#64748b",
    textAlign: "center",
  },
  totalsBar: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 5,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  totalsText: {
    fontSize: 6.8,
    color: "#334155",
    marginLeft: 14,
  },
  totalsValue: {
    fontSize: 7.5,
    fontWeight: "bold",
    color: "#0f172a",
  },
  /* Bottom Signature Lines */
  signatureRow: {
    marginTop: 20,
    marginBottom: 4,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 10,
  },
  signatureBox: {
    width: 130,
    alignItems: "center",
  },
  signatureLine: {
    width: "100%",
    borderTopWidth: 1,
    borderTopColor: "#0f172a",
    marginBottom: 3,
  },
  signatureText: {
    fontSize: 6.8,
    fontWeight: "bold",
    color: "#0f172a",
  },
  signatureSubText: {
    fontSize: 5.8,
    color: "#64748b",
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
  return text.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function paginateItems(items = [], firstPageSize = 8, nextPageSize = 14) {
  if (!items.length) return [[]];
  const pages = [items.slice(0, firstPageSize)];
  let index = firstPageSize;
  while (index < items.length) {
    pages.push(items.slice(index, index + nextPageSize));
    index += nextPageSize;
  }
  return pages;
}

function getQuotation(printRecord = null, data = []) {
  const sourceQuotation = data?.[0] || null;
  const snapshotQuotation = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotQuotation) return sourceQuotation;
  if (!sourceQuotation) return snapshotQuotation;

  return {
    ...sourceQuotation,
    ...snapshotQuotation,
    company: {
      ...(sourceQuotation?.company || {}),
      ...(snapshotQuotation?.company || {}),
    },
    rfq: {
      ...(sourceQuotation?.rfq || {}),
      ...(snapshotQuotation?.rfq || {}),
      company: {
        ...(sourceQuotation?.rfq?.company || {}),
        ...(snapshotQuotation?.rfq?.company || {}),
      },
    },
    vendor: {
      ...(sourceQuotation?.vendor || {}),
      ...(snapshotQuotation?.vendor || {}),
    },
    items: Array.isArray(snapshotQuotation?.items) && snapshotQuotation.items.length
      ? snapshotQuotation.items
      : sourceQuotation?.items || [],
  };
}

function getItems(quotation = null) {
  return Array.isArray(quotation?.items) ? quotation.items : [];
}

function buildItemIdentity(item = {}) {
  const productCode = item?.product?.productId || item?.productId || "-";
  const productName = item?.product?.productName || item?.productName || "-";
  const brand = item?.brand || "";
  const origin = item?.origin || "";

  return [productName, productCode, brand || origin].filter(Boolean).join(" | ");
}

function buildItemMeta(item = {}) {
  const parts = [];
  if (item?.remarks) parts.push(`Remarks: ${item.remarks}`);
  if (item?.specifications) parts.push(`Specs: ${item.specifications}`);
  if (item?.leadTimeDays !== undefined && item?.leadTimeDays !== null && item?.leadTimeDays !== "") {
    parts.push(`Lead Time: ${item.leadTimeDays} days`);
  }
  return parts.join(" | ") || "No extra item notes.";
}

export default function QuotationSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
  showPrice = true, // Added price permission prop
}) {
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const quotation = getQuotation(printRecord, data);
  const quotationLogo = logoSrc || null;
  const quotationCode = quotation?.quotationNo || quotation?.code || printRecord?.documentNumber || printRecord?.verificationCode || "QTN-PREVIEW";
  const companyName = quotation?.company?.nameEn || quotation?.company?.nameBn || quotation?.rfq?.company?.nameEn || quotation?.rfq?.company?.nameBn || config?.companyName || "Supply Chain";
  const items = getItems(quotation);
  const itemPages = paginateItems(items);
  const totalAmount = Number(quotation?.grandTotal || quotation?.totalAmount || items.reduce((sum, item) => sum + Number(item?.amount || 0), 0));

  // Single row structure (5 cards x 2 stacked items)
  const singleRowCards = [
    {
      top: { label: "Quote Code", value: quotationCode },
      bottom: { label: "Delivery Days", value: quotation?.deliveryDays !== undefined && quotation?.deliveryDays !== null ? `${quotation.deliveryDays} days` : "-" },
    },
    {
      top: { label: "Vendor", value: quotation?.vendor?.displayName || quotation?.vendor?.display_name || quotation?.vendorName || "-" },
      bottom: { label: "Currency", value: quotation?.currency || "BDT" },
    },
    {
      top: { label: "RFQ Ref", value: quotation?.rfq?.rfqNo || quotation?.rfqRef || "-" },
      bottom: { label: "Payment Terms", value: quotation?.paymentTerms || "-" },
    },
    {
      top: { label: "Quote Date", value: formatDate(quotation?.quotationDate || quotation?.date) },
      bottom: { label: "Delivery Terms", value: quotation?.deliveryTerms || "-" },
    },
    {
      top: { label: "Valid Until", value: formatDate(quotation?.validUntil) },
      bottom: { label: "Status", value: humanize(quotation?.status) },
    },
  ];

  // Dynamic column layout depending on showPrice permission (SL column included)
  const columns = showPrice
    ? [
        { label: "SL", flex: 0.5 },
        { label: "Product", flex: 2.5 },
        { label: "Brand / Origin", flex: 1.0 },
        { label: "Qty", flex: 0.8, alignRight: true },
        { label: "UOM", flex: 0.7 },
        { label: "Unit Price", flex: 0.9, alignRight: true },
        { label: "Discount", flex: 0.8, alignRight: true },
        { label: "Tax", flex: 0.75, alignRight: true },
        { label: "Amount", flex: 1.0, alignRight: true },
        { label: "Remarks", flex: 1.0 },
      ]
    : [
        { label: "SL", flex: 0.6 },
        { label: "Product", flex: 4.5 },
        { label: "Brand / Origin", flex: 2.0 },
        { label: "Qty", flex: 1.2, alignRight: true },
        { label: "UOM", flex: 1.0 },
        { label: "Remarks", flex: 1.5 },
      ];

  if (!quotation) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No quotation record was available for this preview.</Text>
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
            key={`quotation-single-${pageIndex}`}
            size="A4"
            orientation={pageOrientation}
            style={styles.page}
          >
            {/* Header Block */}
            <View style={styles.headerRow}>
              <View style={styles.logoBox}>
                {quotationLogo ? <Image src={quotationLogo} style={styles.logoImage} /> : null}
              </View>

              <View style={styles.companyWrap}>
                <Text style={styles.companyName}>{companyName}</Text>
                <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
              </View>

              <View style={styles.barcodePanel}>
                <FakeBarcode
                  value={printRecord?.barcodeValue || printRecord?.verificationCode || quotationCode}
                  w={130}
                  h={14}
                />
                <View style={styles.signerList}>
                  <Text style={styles.signerLine}>Prepared: {quotation?.vendor?.displayName || quotation?.vendorName || "-"}</Text>
                  <Text style={styles.signerLine}>RFQ Ref: {quotation?.rfq?.rfqNo || quotation?.rfqRef || "-"}</Text>
                  <Text style={styles.signerLine}>Status: {humanize(quotation?.status)}</Text>
                </View>
              </View>
            </View>

            {/* Title Bar */}
            <View style={styles.titleWrap}>
              <Text style={styles.titleText}>Quotation ({quotationCode})</Text>
            </View>

            {/* Single Row 5-Card Info Section */}
            {isFirstPage ? (
              <View style={styles.summaryWrap}>
                <View style={styles.summaryRow}>
                  {singleRowCards.map((card, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.summaryCard,
                        idx === singleRowCards.length - 1 ? styles.summaryCardLast : null,
                      ]}
                    >
                      <View style={styles.cardMetricBlock}>
                        <Text style={styles.summaryLabel}>{card.top.label}</Text>
                        <Text style={styles.summaryValue} numberOfLines={1}>
                          {card.top.value}
                        </Text>
                      </View>

                      <View style={styles.cardMetricBlockLast}>
                        <Text style={styles.summaryLabel}>{card.bottom.label}</Text>
                        <Text style={styles.summaryValue} numberOfLines={1}>
                          {card.bottom.value}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>

                {(quotation?.remarks || quotation?.warrantyTerms || quotation?.evaluationRemarks) ? (
                  <View style={styles.noteRow}>
                    <View style={styles.noteCell}>
                      <Text style={styles.noteLabel}>Remarks</Text>
                      <Text style={styles.noteValue}>{quotation?.remarks || quotation?.evaluationRemarks || "-"}</Text>
                    </View>
                    <View style={[styles.noteCell, styles.noteCellLast]}>
                      <Text style={styles.noteLabel}>Warranty / Notes</Text>
                      <Text style={styles.noteValue}>{quotation?.warrantyTerms || "-"}</Text>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Created At / Updated At — date + time */}
            {isFirstPage ? (
              <PrintTimestampStrip record={quotation} style={{ marginTop: 2 }} />
            ) : null}

            {/* Table Block with SL Column */}
            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {columns.map((col, index) => (
                  <View
                    key={col.label}
                    style={[
                      styles.tableHeaderCell,
                      { flex: col.flex },
                      index === columns.length - 1 ? styles.tableHeaderCellLast : null,
                    ]}
                  >
                    <Text style={col.alignRight ? [styles.tableHeaderText, { textAlign: "right" }] : styles.tableHeaderText}>
                      {col.label}
                    </Text>
                  </View>
                ))}
              </View>

              {pageItems.length ? (
                pageItems.map((item, index) => {
                  const serialNo = pageIndex * 8 + index + 1;
                  const unitName = item?.uom || item?.unit || item?.product?.unit?.name || "";

                  return (
                    <View
                      key={item?.id || `${item?.productId || "item"}-${pageIndex}-${index}`}
                      style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                      wrap={false}
                    >
                      {/* Serial Number Cell */}
                      <View style={[styles.itemCell, { flex: columns[0].flex }]}>
                        <Text style={styles.itemText}>{serialNo}</Text>
                      </View>
                      {/* Product Detail */}
                      <View style={[styles.itemCell, { flex: columns[1].flex }]}>
                        <Text style={styles.itemIdentityText}>{buildItemIdentity(item)}</Text>
                        <Text style={styles.itemSubText}>{buildItemMeta(item)}</Text>
                      </View>
                      {/* Brand / Origin */}
                      <View style={[styles.itemCell, { flex: columns[2].flex }]}>
                        <Text style={styles.itemText}>{item?.brand || item?.origin || "-"}</Text>
                      </View>
                      {/* Qty */}
                      <View style={[styles.itemCell, { flex: columns[3].flex }]}>
                        <Text style={styles.itemTextRight}>{Number(item?.quantity || 0).toLocaleString()}</Text>
                      </View>
                      {/* UOM */}
                      <View style={[styles.itemCell, { flex: columns[4].flex }]}>
                        <Text style={styles.itemText}>{unitName || "-"}</Text>
                      </View>

                      {/* Optional Pricing Columns */}
                      {showPrice ? (
                        <>
                          <View style={[styles.itemCell, { flex: columns[5].flex }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(item?.unitPrice || 0)}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: columns[6].flex }]}>
                            <Text style={styles.itemTextRight}>{item?.discountPercent ? `${Number(item.discountPercent)}%` : formatMoney(item?.discount || 0)}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: columns[7].flex }]}>
                            <Text style={styles.itemTextRight}>{item?.taxAmount ? formatMoney(item.taxAmount) : item?.taxRate ? `${Number(item.taxRate)}%` : "-"}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: columns[8].flex }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(item?.amount || Number(item?.quantity || 0) * Number(item?.unitPrice || 0))}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: columns[9].flex }, styles.itemCellLast]}>
                            <Text style={styles.itemStatus}>{humanize(item?.remarks || item?.status)}</Text>
                          </View>
                        </>
                      ) : (
                        <View style={[styles.itemCell, { flex: columns[5].flex }, styles.itemCellLast]}>
                          <Text style={styles.itemStatus}>{humanize(item?.remarks || item?.status)}</Text>
                        </View>
                      )}
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No quotation line items were available for this preview.</Text>
              )}
            </View>

            {/* Totals Bar & Signatures on Last Page */}
            {isLastPage ? (
              <>
                <View style={styles.totalsBar}>
                  <Text style={styles.totalsText}>Total Item: <Text style={styles.totalsValue}>{items.length}</Text></Text>
                  {showPrice ? (
                    <Text style={styles.totalsText}>Total Value: <Text style={styles.totalsValue}>{formatMoney(totalAmount)}</Text></Text>
                  ) : null}
                </View>

                {/* 3 Signature Lines */}
                <View style={styles.signatureRow}>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Prepared By</Text>
                    <Text style={styles.signatureSubText}>{quotation?.vendor?.displayName || quotation?.vendorName || "Vendor Signatory"}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Verified By</Text>
                    <Text style={styles.signatureSubText}>{printRecord?.submittedBy?.name || config?.reviewedBy || "Procurement Officer"}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Approved By</Text>
                    <Text style={styles.signatureSubText}>{printRecord?.approvedBy?.name || config?.approvedBy || "Authorized Signatory"}</Text>
                  </View>
                </View>
              </>
            ) : null}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM quotation single-record verification report with vendor quote summary and line-item detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}