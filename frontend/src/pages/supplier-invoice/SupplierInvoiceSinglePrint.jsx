import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { printTimestampEntries } from "@/components/printing/printTimestamps";

const OFFICE_ADDRESS = "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.";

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
  titleWrap: {
    marginTop: 6,
    marginBottom: 6,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  titleText: {
    fontSize: 10,
    fontWeight: "bold",
    textAlign: "center",
  },
  statusPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  statusPillText: {
    fontSize: 6,
    fontWeight: "bold",
  },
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
  matchRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#cbd5e1",
    backgroundColor: "#ffffff",
  },
  matchCell: {
    flex: 1,
    paddingHorizontal: 4,
    paddingVertical: 3,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
    alignItems: "center",
  },
  matchCellLast: {
    borderRightWidth: 0,
  },
  matchLabel: {
    fontSize: 5.5,
    color: "#64748b",
    fontWeight: "bold",
    textTransform: "uppercase",
  },
  matchPill: {
    marginTop: 2,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  matchPillText: {
    fontSize: 5.5,
    fontWeight: "bold",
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
  emptyState: {
    padding: 10,
    fontSize: 7,
    color: "#64748b",
    textAlign: "center",
  },
  totalsBreakdownWrap: {
    marginTop: 6,
    alignSelf: "flex-end",
    width: 200,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 5,
    overflow: "hidden",
  },
  totalsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  totalsRowLast: {
    borderBottomWidth: 0,
  },
  totalsLabel: {
    fontSize: 6.5,
    color: "#03010e",
  },
  totalsValue: {
    fontSize: 6.5,
    fontWeight: "bold",
  },
  totalsHighlight: {
    backgroundColor: "#eef2ff",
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

function formatMoney(value, currency = "BDT") {
  return `${Number(value || 0).toLocaleString()} ${currency}`;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function getInvoice(printRecord = null, data = []) {
  const sourceInvoice = data?.[0] || null;
  const snapshotInvoice = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotInvoice) return sourceInvoice;
  if (!sourceInvoice) return snapshotInvoice;

  const items = getItems(sourceInvoice).length ? getItems(sourceInvoice) : getItems(snapshotInvoice);

  return {
    ...sourceInvoice,
    ...snapshotInvoice,
    items,
    company: {
      ...(sourceInvoice?.company || {}),
      ...(snapshotInvoice?.company || {}),
      image: snapshotInvoice?.company?.image || sourceInvoice?.company?.image || null,
    },
  };
}

function getItems(invoice = null) {
  if (!invoice) return [];
  if (Array.isArray(invoice?.items)) return invoice.items;
  if (Array.isArray(invoice?.data?.items)) return invoice.data.items;
  if (Array.isArray(invoice?.invoiceItems)) return invoice.invoiceItems;
  if (Array.isArray(invoice?.supplierInvoiceItems)) return invoice.supplierInvoiceItems;
  if (Array.isArray(invoice?.details)) return invoice.details;
  return [];
}

function buildProductIdentity(item = {}) {
  const productName = item?.productName || item?.product?.productName || "-";
  const sku = item?.sku || item?.product?.sku || item?.productId || "-";
  return `${productName} (${sku})`;
}

function buildItemMeta(item = {}) {
  const parts = [];
  if (item?.poItemId) parts.push(`PO Line: ${item.poItemId}`);
  if (item?.grnItemId) parts.push(`GRN Line: ${item.grnItemId}`);
  if (item?.remarks) parts.push(`Remarks: ${item.remarks}`);
  return parts.join(" | ") || "No extra notes.";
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

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "paid":
    case "posted":
    case "approved":
      return { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" };
    case "verified":
    case "partial":
    case "partially_paid":
      return { backgroundColor: "#dbeafe", borderColor: "#93c5fd", color: "#1d4ed8" };
    case "overdue":
    case "rejected":
    case "cancelled":
      return { backgroundColor: "#fee2e2", borderColor: "#fca5a5", color: "#b91c1c" };
    case "draft":
    default:
      return { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" };
  }
}

function getMatchPalette(isMatched) {
  return isMatched
    ? { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" }
    : { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309" };
}

export default function SupplierInvoiceSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
  showPrice = true,
}) {
  const invoice = getInvoice(printRecord, data);
  const invoiceLogo = logoSrc || invoice?.company?.image || null;
  const invoiceCode = invoice?.invoiceNo || invoice?.code || printRecord?.documentNumber || printRecord?.verificationCode || "INV-PREVIEW";
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";

  const companyName = invoice?.company?.nameEn || invoice?.company?.nameBn || invoice?.companyName || config?.companyName || "Supply Chain";
  const currency = invoice?.currency || "BDT";
  const items = getItems(invoice);
  const itemPages = paginateItems(items);

  const subtotal = Number(invoice?.subtotal || 0);
  const taxTotal = Number(invoice?.taxAmount || 0) + Number(invoice?.vatAmount || 0) + Number(invoice?.aitAmount || 0);
  const discount = Number(invoice?.discountAmount || 0);
  const roundAmount = Number(invoice?.roundAmount || 0);
  const otherCharges = Number(invoice?.freightCharges || 0) + Number(invoice?.otherCharges || 0);
  const grandTotal = Number(invoice?.grandTotal ?? invoice?.totalAmount ?? 0);
  const paidAmount = Number(invoice?.paidAmount || 0);
  const balanceAmount = Number(invoice?.balanceAmount ?? grandTotal - paidAmount);

  const totalItemCount = Number(invoice?.itemsCount ?? invoice?.relatedCounts?.items ?? items.length ?? 0);
  const statusPalette = getStatusPalette(invoice?.status);

  const singleRowCards = [
    {
      top: { label: "Vendor", value: invoice?.vendor?.display_name || invoice?.vendorName || "-" },
      bottom: { label: "Vendor Code", value: invoice?.vendor?.vendor_code || "-" },
    },
    {
      top: { label: "Company", value: invoice?.company?.nameEn || invoice?.companyName || "-" },
      bottom: { label: "Vendor Invoice No", value: invoice?.vendorInvoiceNo || "-" },
    },
    {
      top: { label: "Purchase Order", value: invoice?.poRef || "-" },
      bottom: { label: "GRN Reference", value: invoice?.grnRef || "-" },
    },
    {
      top: { label: "Invoice Date", value: formatDate(invoice?.invoiceDate) },
      bottom: { label: "Due Date", value: formatDate(invoice?.dueDate) },
    },
    {
      top: { label: "Currency", value: `${currency} (${invoice?.exchangeRate || "1.00"})` },
      bottom: { label: "Posted Status", value: invoice?.isPosted ? "Yes" : "No" },
    },
  ];

  const matchEntries = [
    { label: "PO Matched", matched: !!invoice?.isPoMatched },
    { label: "GRN Matched", matched: !!invoice?.isGrnMatched },
    { label: "Qty Matched", matched: !!invoice?.isQtyMatched },
    { label: "Price Matched", matched: !!invoice?.isPriceMatched },
  ];

  // Column definitions including Serial No (SL)
  const columns = showPrice
    ? [
        { label: "SL", flex: 0.4 },
        { label: "Product", flex: 2.5 },
        { label: "PO Qty", flex: 0.8, alignRight: true },
        { label: "GRN Qty", flex: 0.8, alignRight: true },
        { label: "Invoiced Qty", flex: 0.9, alignRight: true },
        { label: "UOM", flex: 0.6 },
        { label: "Unit Price", flex: 1.0, alignRight: true },
        { label: "Discount", flex: 0.8, alignRight: true },
        { label: "Amount", flex: 1.1, alignRight: true },
      ]
    : [
        { label: "SL", flex: 0.5 },
        { label: "Product", flex: 4.2 },
        { label: "PO Qty", flex: 1.2, alignRight: true },
        { label: "GRN Qty", flex: 1.2, alignRight: true },
        { label: "Invoiced Qty", flex: 1.3, alignRight: true },
        { label: "UOM", flex: 1.0 },
      ];

  if (!invoice) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No supplier invoice record was available for this preview.</Text>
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
            key={`supplier-invoice-single-${pageIndex}`}
            size="A4"
            orientation={pageOrientation}
            style={styles.page}
          >
            {/* Header Block */}
            <View style={styles.headerRow}>
              <View style={styles.logoBox}>
                {invoiceLogo ? <Image src={invoiceLogo} style={styles.logoImage} /> : null}
              </View>

              <View style={styles.companyWrap}>
                <Text style={styles.companyName}>{companyName}</Text>
                <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
              </View>

              <View style={styles.barcodePanel}>
                <FakeBarcode
                  value={printRecord?.barcodeValue || printRecord?.verificationCode || invoiceCode}
                  w={130}
                  h={14}
                />
                <View style={styles.signerList}>
                  <Text style={styles.signerLine}>Prepared: {printRecord?.craetedBy?.name || config?.preparedBy || "N/A"}</Text>
                  <Text style={styles.signerLine}>Reviewed: {printRecord?.submittedBy?.name || config?.reviewedBy || "N/A"}</Text>
                  <Text style={styles.signerLine}>Approved: {printRecord?.approvedBy?.name || config?.approvedBy || "N/A"}</Text>
                </View>
              </View>
            </View>

            {/* Title Bar */}
            <View style={styles.titleWrap}>
              <Text style={styles.titleText}>Supplier Invoice ({invoiceCode})</Text>
              <View style={[styles.statusPill, statusPalette]}>
                <Text style={[styles.statusPillText, { color: statusPalette.color }]}>
                  {humanize(invoice?.status || "draft")}
                </Text>
              </View>
            </View>

            {/* Single-Row Summary Cards */}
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

                {/* Match Summary Bar */}
                <View style={styles.matchRow}>
                  {matchEntries.map((entry, index) => {
                    const palette = getMatchPalette(entry.matched);
                    return (
                      <View
                        key={entry.label}
                        style={[
                          styles.matchCell,
                          index === matchEntries.length - 1 ? styles.matchCellLast : null,
                        ]}
                      >
                        <Text style={styles.matchLabel}>{entry.label}</Text>
                        <View style={[styles.matchPill, palette]}>
                          <Text style={[styles.matchPillText, { color: palette.color }]}>
                            {entry.matched ? "MATCHED" : "PENDING"}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>

                {/* Notes Block */}
                {invoice?.note || invoice?.matchDiscrepancies ? (
                  <View style={styles.noteRow}>
                    <View style={styles.noteCell}>
                      <Text style={styles.noteLabel}>Note</Text>
                      <Text style={styles.noteValue}>{invoice?.note || "-"}</Text>
                    </View>
                    <View style={[styles.noteCell, styles.noteCellLast]}>
                      <Text style={styles.noteLabel}>Discrepancies</Text>
                      <Text style={styles.noteValue}>{invoice?.matchDiscrepancies || "None reported"}</Text>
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
                  marginBottom: 6,
                }}
              >
                {printTimestampEntries(invoice).map((entry) => (
                  <Text
                    key={entry.label}
                    style={{ fontSize: 6.5, color: "#334155", marginRight: 18 }}
                  >
                    <Text style={{ fontWeight: "bold", color: "#0f172a" }}>
                      {entry.label}:{" "}
                    </Text>
                    {entry.value}
                  </Text>
                ))}
              </View>
            ) : null}

            {/* Line Items Table with SL */}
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
                        <Text style={styles.itemIdentityText}>{buildProductIdentity(item)}</Text>
                        <Text style={styles.itemSubText}>{buildItemMeta(item)}</Text>
                      </View>
                      {/* PO Qty */}
                      <View style={[styles.itemCell, { flex: columns[2].flex }]}>
                        <Text style={styles.itemTextRight}>{item?.poQty != null ? Number(item.poQty).toLocaleString() : "-"}</Text>
                      </View>
                      {/* GRN Qty */}
                      <View style={[styles.itemCell, { flex: columns[3].flex }]}>
                        <Text style={styles.itemTextRight}>{item?.grnQty != null ? Number(item.grnQty).toLocaleString() : "-"}</Text>
                      </View>
                      {/* Invoiced Qty */}
                      <View style={[styles.itemCell, { flex: columns[4].flex }]}>
                        <Text style={styles.itemTextRight}>{Number(item?.quantity || 0).toLocaleString()}</Text>
                      </View>
                      {/* UOM */}
                      <View style={[styles.itemCell, { flex: columns[5].flex }]}>
                        <Text style={styles.itemText}>{item?.uom || "-"}</Text>
                      </View>

                      {/* Optional Pricing Columns */}
                      {showPrice ? (
                        <>
                          <View style={[styles.itemCell, { flex: columns[6].flex }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(item?.unitPrice, currency)}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: columns[7].flex }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(item?.discount, currency)}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: columns[8].flex }, styles.itemCellLast]}>
                            <Text style={styles.itemTextRight}>{formatMoney(item?.amount, currency)}</Text>
                          </View>
                        </>
                      ) : null}
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No invoice line items were available for this supplier invoice.</Text>
              )}
            </View>

            {/* Totals & Signatures on Last Page */}
            {isLastPage ? (
              <>
                {showPrice ? (
                  <View style={styles.totalsBreakdownWrap}>
                    <View style={styles.totalsRow}>
                      <Text style={styles.totalsLabel}>Subtotal</Text>
                      <Text style={styles.totalsValue}>{formatMoney(subtotal, currency)}</Text>
                    </View>
                    <View style={styles.totalsRow}>
                      <Text style={styles.totalsLabel}>Tax / VAT / AIT</Text>
                      <Text style={styles.totalsValue}>{formatMoney(taxTotal, currency)}</Text>
                    </View>
                    <View style={styles.totalsRow}>
                      <Text style={styles.totalsLabel}>Discount</Text>
                      <Text style={styles.totalsValue}>{formatMoney(discount, currency)}</Text>
                    </View>
                    <View style={styles.totalsRow}>
                      <Text style={styles.totalsLabel}>Freight / Other</Text>
                      <Text style={styles.totalsValue}>{formatMoney(otherCharges, currency)}</Text>
                    </View>
                    <View style={styles.totalsRow}>
                      <Text style={styles.totalsLabel}>Round</Text>
                      <Text style={styles.totalsValue}>{formatMoney(roundAmount, currency)}</Text>
                    </View>
                    <View style={[styles.totalsRow, styles.totalsHighlight]}>
                      <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>Grand Total</Text>
                      <Text style={styles.totalsValue}>{formatMoney(grandTotal, currency)}</Text>
                    </View>
                    <View style={styles.totalsRow}>
                      <Text style={styles.totalsLabel}>Paid</Text>
                      <Text style={styles.totalsValue}>{formatMoney(paidAmount, currency)}</Text>
                    </View>
                    <View style={[styles.totalsRow, styles.totalsRowLast]}>
                      <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>Balance Due</Text>
                      <Text style={styles.totalsValue}>{formatMoney(balanceAmount, currency)}</Text>
                    </View>
                  </View>
                ) : null}

                <View style={styles.totalsBar}>
                  <Text style={styles.totalsText}>
                    Total Items: <Text style={styles.totalsValue}>{totalItemCount}</Text>
                  </Text>
                  {showPrice ? (
                    <Text style={styles.totalsText}>
                      Grand Total: <Text style={styles.totalsValue}>{formatMoney(grandTotal, currency)}</Text>
                    </Text>
                  ) : null}
                </View>

                {/* 3 Signature Lines */}
                <View style={styles.signatureRow}>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Prepared By</Text>
                    <Text style={styles.signatureSubText}>{printRecord?.craetedBy?.name || config?.preparedBy || "Accounts Officer"}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Verified By</Text>
                    <Text style={styles.signatureSubText}>{printRecord?.submittedBy?.name || config?.reviewedBy || "Audit / Finance"}</Text>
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
              leftText="SCM supplier invoice single-record verification report with PO/GRN match summary and line-item detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}