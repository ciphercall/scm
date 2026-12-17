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
  titleWrap: {
    marginTop: 10,
    marginBottom: 8,
    alignItems: "center",
  },
  titleText: {
    fontSize: 13, // Smaller title size
    fontWeight: "bold",
    textAlign: "center",
  },
  // --- Updated Single-Row Summary Styles ---
  summaryWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#f8fafc",
    marginBottom: 10,
  },
  summaryGrid: {
    flexDirection: "row", // Keeps all cards in 1 row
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
  subItemBox: {
    marginBottom: 2,
  },
  summaryLabel: {
    fontSize: 5.5, // Reduced text size
    color: "#64748b",
    textTransform: "uppercase",
  },
  summaryValue: {
    marginTop: 1,
    fontSize: 7, // Reduced text size
    fontWeight: "bold",
    color: "#0f172a",
  },
  // ----------------------------------------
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
    lineHeight: 1.3,
  },
  itemTextRight: {
    fontSize: 6.8,
    color: "#334155",
    textAlign: "right",
  },
  itemStatus: {
    fontSize: 6.5,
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
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  totalsText: {
    fontSize: 7.5,
    color: "#334155",
    marginLeft: 18,
  },
  totalsValue: {
    fontSize: 9,
    fontWeight: "bold",
    color: "#0f172a",
  },
  productHeaderBar: {
    marginTop: 8,
    marginBottom: 0,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: "#cbd5e1",
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    backgroundColor: "#eef2ff",
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  productHeaderTitle: {
    fontSize: 8.5,
    fontWeight: "bold",
    color: "#1e1b4b",
  },
  productHeaderMeta: {
    marginTop: 2,
    fontSize: 6.5,
    color: "#4338ca",
  },
  productTableWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    overflow: "hidden",
    backgroundColor: "#ffffff",
    marginBottom: 4,
  },
  // --- Signature Line Styles ---
  signatureContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 25,
    marginBottom: 10,
    paddingHorizontal: 10,
  },
  signatureBox: {
    width: "28%",
    alignItems: "center",
  },
  signatureLine: {
    width: "100%",
    borderTopWidth: 1,
    borderTopColor: "#94a3b8",
    marginBottom: 4,
  },
  signatureText: {
    fontSize: 7.5,
    fontWeight: "bold",
    color: "#334155",
  },
});

// Added SL No. width at index 0
const lineColumnWidths = [0.4, 1.5, 1.05, 0.75, 0.55, 0.75, 0.85, 0.55, 0.55, 0.55, 0.85, 0.75];
const LINE_COLUMN_LABELS = [
  "SL",
  "Vendor",
  "Quotation",
  "Warranty Days",
  "Qty",
  "Award Qty",
  "Unit Price",
  "Tax %",
  "Disc",
  "Lead",
  "Line Amt",
  "Status",
];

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

function getPrGroup(printRecord = null, data = []) {
  const sourceGroup = data?.[0] || null;
  const snapshotGroup = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotGroup) return sourceGroup;
  if (!sourceGroup) return snapshotGroup;

  return {
    ...sourceGroup,
    ...snapshotGroup,
    purchaseRequisition: {
      ...(sourceGroup?.purchaseRequisition || {}),
      ...(snapshotGroup?.purchaseRequisition || {}),
      company: {
        ...(sourceGroup?.purchaseRequisition?.company || {}),
        ...(snapshotGroup?.purchaseRequisition?.company || {}),
      },
    },
    quotations:
      Array.isArray(snapshotGroup?.quotations) && snapshotGroup.quotations.length
        ? snapshotGroup.quotations
        : sourceGroup?.quotations || [],
  };
}

function getQuotations(group = null) {
  return Array.isArray(group?.quotations) ? group.quotations : [];
}

function countUniqueItems(quotations = []) {
  const seen = new Set();
  for (const q of quotations) {
    for (const item of q?.items || []) {
      seen.add(`${item.prItemId || ""}:${item.productId || item.product?.id || item.id}`);
    }
  }
  return seen.size;
}

function pickSectorLabel(group = null) {
  const pr = group?.purchaseRequisition;
  if (pr?.sector?.name || pr?.sector?.salesPointName) {
    return pr.sector.name || pr.sector.salesPointName;
  }
  const first = group?.quotations?.[0];
  return first?.sector?.name || first?.sector?.salesPointName || "-";
}

function groupQuotationLinesByProduct(quotations = []) {
  const productMap = new Map();

  for (const quotation of quotations) {
    const items = Array.isArray(quotation.items) ? quotation.items : [];

    for (const item of items) {
      const productId = item?.productId || item?.product?.id || item?.id;
      const productName =
        item?.productName ||
        item?.product?.productName ||
        item?.product?.name ||
        `Product #${productId || "?"}`;

      const productGroupKey = productId != null ? `id:${productId}` : `name:${productName}`;

      if (!productMap.has(productGroupKey)) {
        productMap.set(productGroupKey, {
          productGroupKey,
          productId,
          productName,
          lines: [],
        });
      }

      const productGroup = productMap.get(productGroupKey);
      const vendorKey = `${quotation.vendorId || quotation.vendorName}-${quotation.id}`;

      let existingLine = productGroup.lines.find((line) => line.vendorMergeKey === vendorKey);

      if (existingLine) {
        existingLine.quantity += Number(item?.quantity || 0);
        existingLine.warrantyDays = Math.max(
          existingLine.warrantyDays || 0,
          Number(item?.warrantyDays || 0)
        );
        existingLine.amount += Number(item?.amount || 0);
      } else {
        productGroup.lines.push({
          vendorMergeKey: vendorKey,
          productGroupKey,
          item,
          vendorName: quotation.vendorName || "-",
          quotationCode: quotation.code || quotation.quotationNo || "-",
          quantity: Number(item?.quantity || 0),
          warrantyDays: Number(item?.warrantyDays || 0),
          uom: item?.uom || item?.unit || "",
          unitPrice: Number(item?.unitPrice || 0),
          taxRate: Number(item?.taxRate || 0),
          discount: Number(item?.discount || 0),
          leadTimeDays: Number(item?.leadTimeDays || 0),
          amount: Number(item?.amount || 0),
          awardedQty: item?.awardedQty ?? null,
          status: quotation.status,
        });
      }
    }
  }

  return Array.from(productMap.values()).sort((a, b) =>
    String(a.productName).localeCompare(String(b.productName))
  );
}

function getProductRequestedQty(productGroup) {
  const seen = new Set();
  let total = 0;
  for (const line of productGroup?.lines || []) {
    const prItem = line?.item?.prItem;
    const prItemId = prItem?.id ?? line?.item?.prItemId;
    if (prItemId == null || seen.has(prItemId)) continue;
    seen.add(prItemId);
    const qty = Number(prItem?.quantity);
    if (Number.isFinite(qty) && qty > 0) total += qty;
  }
  return total > 0 ? total : null;
}

function countUniqueVendors(productGroup) {
  return new Set((productGroup?.lines || []).map((line) => line.vendorMergeKey)).size;
}

function paginateProductGroups(productGroups = [], firstBudget = 15, nextBudget = 22) {
  if (!productGroups.length) return [[]];

  const pages = [];
  let currentPage = [];
  let currentWeight = 0;
  let budget = firstBudget;

  for (const group of productGroups) {
    const weight = 2 + (group.lines?.length || 0);

    if (currentPage.length && currentWeight + weight > budget) {
      pages.push(currentPage);
      currentPage = [];
      currentWeight = 0;
      budget = nextBudget;
    }

    currentPage.push(group);
    currentWeight += weight;
  }

  if (currentPage.length) pages.push(currentPage);

  return pages.length ? pages : [[]];
}

export default function ManualQuotationSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
}) {
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const group = getPrGroup(printRecord, data);
  const groupLogo = logoSrc || null;
  const pr = group?.purchaseRequisition || {};
  const quotations = getQuotations(group);
  const prNo = group?.prNo || pr?.prNo || printRecord?.documentNumber || printRecord?.verificationCode || "PR-PREVIEW";
  const companyName = pr?.company?.nameEn || pr?.company?.nameBn || config?.companyName || "Supply Chain";
  const productGroups = groupQuotationLinesByProduct(quotations);
  const productPages = paginateProductGroups(productGroups);
  const totalAmount = quotations.reduce((sum, q) => sum + Number(q?.totalAmount || 0), 0);
  const uniqueVendorCount = new Set(quotations.map((q) => q?.vendorId || q?.vendorName).filter(Boolean)).size;

  // Grouping 2 fields into 5 cards total (1 row)
  const groupedSummaryCards = [
    {
      primary: { label: "PR No", value: prNo },
      secondary: { label: "Sector", value: pickSectorLabel(group) },
    },
    {
      primary: { label: "Department", value: pr?.department?.name || "-" },
      secondary: { label: "Project", value: pr?.project?.projectName || pr?.project?.name || "-" },
    },
    {
      primary: { label: "Created", value: formatDate(pr?.createdAt, "DD MMM YYYY hh:mm A") },
      secondary: { label: "Required", value: formatDate(pr?.requiredDate) },
    },
    {
      primary: { label: "Total Quotations", value: String(quotations.length) },
      secondary: { label: "Vendors", value: String(uniqueVendorCount) },
    },
    {
      primary: { label: "Unique Items", value: String(countUniqueItems(quotations)) },
      secondary: { label: "Total Value", value: formatMoney(totalAmount) },
    },
  ];

  if (!group) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No manual quotation record was available for this preview.</Text>
        </Page>
      </Document>
    );
  }

  return (
    <Document>
      {productPages.map((pageProductGroups, pageIndex) => {
        const isFirstPage = pageIndex === 0;
        const isLastPage = pageIndex === productPages.length - 1;

        return (
          <Page
            key={`manual-quotation-single-${pageIndex}`}
            size="A4"
            orientation={pageOrientation}
            style={styles.page}
          >
            <View style={styles.headerRow}>
              <View style={styles.logoBox}>
                {groupLogo ? <Image src={groupLogo} style={styles.logoImage} /> : null}
              </View>

              <View style={styles.companyWrap}>
                <Text style={styles.companyName}>{companyName}</Text>
                <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
              </View>

              <View style={styles.barcodePanel}>
                <FakeBarcode
                  value={printRecord?.barcodeValue || printRecord?.verificationCode || prNo}
                  w={150}
                  h={16}
                />
                <View style={styles.signerList}>
                  <Text style={styles.signerLine}>PR No: {prNo}</Text>
                  <Text style={styles.signerLine}>Sector: {pickSectorLabel(group)}</Text>
                  <Text style={styles.signerLine}>PR Status: {humanize(pr?.status)}</Text>
                </View>
              </View>
            </View>

            <View style={styles.titleWrap}>
              <Text style={styles.titleText}>Manual Quotations by PR ({prNo})</Text>
            </View>

            {/* --- Updated 5 Cards in 1 Row Summary Section --- */}
            {isFirstPage ? (
              <View style={styles.summaryWrap}>
                <View style={styles.summaryGrid}>
                  {groupedSummaryCards.map((card, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.summaryCell,
                        idx === groupedSummaryCards.length - 1 ? styles.summaryCellLast : null,
                      ]}
                    >
                      <View style={styles.subItemBox}>
                        <Text style={styles.summaryLabel}>{card.primary.label}</Text>
                        <Text style={styles.summaryValue}>{card.primary.value || "-"}</Text>
                      </View>
                      <View style={{ marginTop: 3 }}>
                        <Text style={styles.summaryLabel}>{card.secondary.label}</Text>
                        <Text style={styles.summaryValue}>{card.secondary.value || "-"}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Created At / Updated At of the quotation record — date + time */}
            {isFirstPage ? (
              <PrintTimestampStrip record={quotations[0]} style={{ marginBottom: 6 }} />
            ) : null}

            {pageProductGroups.length ? (
              pageProductGroups.map((productGroup) => {
                const requestedQty = getProductRequestedQty(productGroup);
                const vendorCount = countUniqueVendors(productGroup);

                return (
                  <View key={productGroup.productGroupKey} wrap={false}>
                    <View style={styles.productHeaderBar}>
                      <Text style={styles.productHeaderTitle}>{productGroup.productName}</Text>
                      <Text style={styles.productHeaderMeta}>
                        {vendorCount} vendor quotation{vendorCount === 1 ? "" : "s"}
                        {requestedQty != null ? ` · Requested qty ${requestedQty.toLocaleString()}` : ""}
                      </Text>
                    </View>

                    <View style={styles.productTableWrap}>
                      <View style={styles.tableHeader}>
                        {LINE_COLUMN_LABELS.map((label, index) => (
                          <View
                            key={label}
                            style={[
                              styles.tableHeaderCell,
                              { flex: lineColumnWidths[index] },
                              index === lineColumnWidths.length - 1 ? styles.tableHeaderCellLast : null,
                            ]}
                          >
                            <Text style={styles.tableHeaderText}>{label}</Text>
                          </View>
                        ))}
                      </View>

                      {productGroup.lines.map((line, index) => (
                        <View
                          key={line.vendorMergeKey}
                          style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                        >
                          {/* SL No. Column */}
                          <View style={[styles.itemCell, { flex: lineColumnWidths[0] }]}>
                            <Text style={styles.itemText}>{index + 1}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: lineColumnWidths[1] }]}>
                            <Text style={styles.itemIdentityText}>{line.vendorName}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: lineColumnWidths[2] }]}>
                            <Text style={styles.itemText}>{line.quotationCode}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: lineColumnWidths[3] }]}>
                            <Text style={styles.itemTextRight}>{line.warrantyDays || "-"}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: lineColumnWidths[4] }]}>
                            <Text style={styles.itemTextRight}>{line.quantity.toLocaleString()} {line.uom}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: lineColumnWidths[5] }]}>
                            <Text style={styles.itemTextRight}>{line.awardedQty != null ? Number(line.awardedQty).toLocaleString() : "-"}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: lineColumnWidths[6] }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(line.unitPrice)}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: lineColumnWidths[7] }]}>
                            <Text style={styles.itemTextRight}>{line.taxRate || "-"}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: lineColumnWidths[8] }]}>
                            <Text style={styles.itemTextRight}>{line.discount || "-"}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: lineColumnWidths[9] }]}>
                            <Text style={styles.itemTextRight}>{line.leadTimeDays || "-"}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: lineColumnWidths[10] }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(line.amount)}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: lineColumnWidths[11] }, styles.itemCellLast]}>
                            <Text style={styles.itemStatus}>{humanize(line.status)}</Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>
                );
              })
            ) : (
              <Text style={styles.emptyState}>No vendor quotations were available for this purchase requisition.</Text>
            )}

            {isLastPage ? (
              <>
                <View style={styles.totalsBar}>
                  <Text style={styles.totalsText}>Total Quotations: <Text style={styles.totalsValue}>{quotations.length}</Text></Text>
                  <Text style={styles.totalsText}>Total Value: <Text style={styles.totalsValue}>{formatMoney(totalAmount)}</Text></Text>
                </View>

                {/* --- Added 3 Signature Lines --- */}
                <View style={styles.signatureContainer}>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Prepared By</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Checked By</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Authorized Signature</Text>
                  </View>
                </View>
              </>
            ) : null}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM manual quotation PR-level verification report listing every vendor quotation received against this purchase requisition, grouped by product"
            />
          </Page>
        );
      })}
    </Document>
  );
}