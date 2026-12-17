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
    marginTop: 12,
    marginBottom: 10,
    alignItems: "center",
  },
  titleText: {
    fontSize: 16,
    fontWeight: "bold",
    textAlign: "center",
  },
  statusPill: {
    marginTop: 4,
    alignSelf: "center",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusPillText: {
    fontSize: 7.2,
    fontWeight: "bold",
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
  },
  summaryCell: {
    width: "20%",
    borderRightWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  summaryCellLast: {
    borderRightWidth: 0,
  },
  summaryLabel: {
    fontSize: 6.2,
    color: "#64748b",
    textTransform: "uppercase",
  },
  summaryValue: {
    marginTop: 2,
    fontSize: 8,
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
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  noteLabel: {
    fontSize: 6.6,
    color: "#64748b",
    textTransform: "uppercase",
  },
  noteValue: {
    marginTop: 4,
    fontSize: 7.6,
    color: "#334155",
    lineHeight: 1.35,
  },
  sectionTitle: {
    fontSize: 8.6,
    fontWeight: "bold",
    color: "#0f172a",
    marginBottom: 6,
    marginTop: 4,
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
    fontSize: 7,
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
    fontSize: 7.2,
    color: "#334155",
  },
  itemIdentityText: {
    fontSize: 7.3,
    fontWeight: "bold",
    color: "#0f172a",
    lineHeight: 1.3,
  },
  itemSubText: {
    marginTop: 3,
    fontSize: 6.5,
    color: "#64748b",
  },
  itemTextRight: {
    fontSize: 7.2,
    color: "#334155",
    textAlign: "right",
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
    backgroundColor: "#eef2ff",
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  totalsText: {
    fontSize: 8,
    color: "#334155",
    marginLeft: 18,
  },
  totalsValue: {
    fontSize: 10,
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
  timestampStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    marginTop: 6,
    marginBottom: 10,
  },
  timestampText: {
    fontSize: 7,
    color: "#374151",
    marginRight: 24,
  },
  timestampLabel: {
    fontWeight: "bold",
    color: "#111827",
  },
});

const columnWidths = [0.5, 2.5, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0];
const TABLE_HEADERS = [
  "SL",
  "Product Details",
  "Total Qty",
  "Good Qty",
  "Reject Qty",
  "Rework Qty",
  "Unit Cost",
  "Total Cost",
];

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

function formatMoney(value) {
  return `Tk ${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function getLabourBill(item = {}) {
  const labourCost = Number(item?.labourCost || 0);
  const qty = Number(item?.goodQty ?? item?.quantity ?? 0);
  return labourCost * qty;
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "posted":
    case "completed":
    case "approved":
      return { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" };
    case "draft":
    case "pending":
      return { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309" };
    case "cancelled":
    case "rejected":
      return { backgroundColor: "#fee2e2", borderColor: "#fca5a5", color: "#b91c1c" };
    default:
      return { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" };
  }
}

function getProductionOutput(printRecord = null, data = []) {
  const sourceRecord = data?.[0] || (data?.data ? data.data : data);
  const snapshotRecord = printRecord?.snapshot?.rows?.[0] || printRecord?.snapshot?.data || null;

  if (!snapshotRecord) return sourceRecord;
  if (!sourceRecord) return snapshotRecord;

  return {
    ...sourceRecord,
    ...snapshotRecord,
    product: {
      ...(sourceRecord?.product || {}),
      ...(snapshotRecord?.product || {}),
    },
    work_order: {
      ...(sourceRecord?.work_order || {}),
      ...(snapshotRecord?.work_order || {}),
    },
    sector: {
      ...(sourceRecord?.sector || {}),
      ...(snapshotRecord?.sector || {}),
    },
    destination_sector: {
      ...(sourceRecord?.destination_sector || {}),
      ...(snapshotRecord?.destination_sector || {}),
    },
  };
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

export default function ProductionOutputSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
}) {
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const outputData = getProductionOutput(printRecord, data);
  const outputLogo = logoSrc || outputData?.company?.image || logo || null;
  const outputCode =
    outputData?.outputNo ||
    printRecord?.documentNumber ||
    printRecord?.verificationCode ||
    "OUT-PREVIEW";

  const companyName =
    outputData?.company?.nameEn ||
    outputData?.companyName ||
    config?.companyName ||
    "Supply Chain";

  const items = outputData ? [outputData] : [];
  const itemPages = paginateItems(items);
  const statusPalette = getStatusPalette(outputData?.status);

  const producedBy = outputData?.producedByName 
    ? `${outputData.producedByName} (#${outputData?.producedBy || "-"})` 
    : (outputData?.producedBy ? `User #${outputData.producedBy}` : "-");
    
  const verifiedBy = outputData?.verifiedByName 
    ? `${outputData.verifiedByName} (#${outputData?.verifiedBy || "-"})` 
    : (outputData?.verifiedBy ? `User #${outputData.verifiedBy}` : "-");
    
  const createdBy = outputData?.createdByName 
    ? `${outputData.createdByName} (#${outputData?.createdBy || "-"})` 
    : (outputData?.createdBy ? `User #${outputData.createdBy}` : "-");

  // Organized into 5 columns with 2 stacked entries per column (showing IDs and no duplicates)
  const summaryColumns = [
    [
      { label: "OUTPUT NO (ID)", value: `${outputCode} (#${outputData?.id || "-"})` },
      { label: "WORK ORDER NO", value: outputData?.work_order?.workOrderNo || "-" },
    ],
    [
      { label: "OUTPUT DATE", value: formatDate(outputData?.outputDate) },
      { label: "STATUS", value: humanize(outputData?.status) },
    ],
    [
      { label: "SOURCE SECTOR", value: outputData?.sector?.name || "-" },
      { label: "DESTINATION SECTOR", value: outputData?.destination_sector?.name || "-" },
    ],
    [
      { label: "QUALITY CHECK", value: outputData?.requiresQc ? `Required (${outputData?.qcStatus || "Pending"})` : "Not Required" },
      { label: "CONVERSION FACTOR", value: outputData?.conversionFactor || "1.00" },
    ],
    [
      { label: "PRODUCED BY", value: producedBy },
      { label: "CREATED BY", value: createdBy },
    ],
  ];

  const totalLabourBill = getLabourBill(outputData);

  if (!outputData) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No Production Output record was available for this preview.</Text>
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
            key={`production-output-single-${pageIndex}`}
            size="A4"
            orientation={pageOrientation}
            style={styles.page}
          >
            {/* Header */}
            <View style={styles.headerRow}>
              <View style={styles.logoBox}>
                {outputLogo ? <Image src={outputLogo} style={styles.logoImage} /> : null}
              </View>

              <View style={styles.companyWrap}>
                <Text style={styles.companyName}>{companyName}</Text>
                <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
              </View>

              <View style={styles.barcodePanel}>
                <FakeBarcode
                  value={printRecord?.barcodeValue || printRecord?.verificationCode || outputCode}
                  w={150}
                  h={16}
                />
                <View style={styles.signerList}>
                  <Text style={styles.signerLine}>Produced By: {producedBy}</Text>
                  <Text style={styles.signerLine}>Verified By: {verifiedBy}</Text>
                  <Text style={styles.signerLine}>Created By: {createdBy}</Text>
                </View>
              </View>
            </View>

            {/* Document Title & Status */}
            <View style={styles.titleWrap}>
              <Text style={styles.titleText}>Production Output Entry ({outputCode})</Text>
              <View style={[styles.statusPill, statusPalette]}>
                <Text style={[styles.statusPillText, { color: statusPalette.color }]}>
                  {humanize(outputData?.status)}
                </Text>
              </View>
            </View>

            {/* Compact 5-Column Summary Card (First Page Only) */}
            {isFirstPage ? (
              <View style={styles.summaryWrap}>
                <View style={styles.summaryGrid}>
                  {summaryColumns.map((colEntries, colIdx) => (
                    <View
                      key={`col-${colIdx}`}
                      style={[
                        styles.summaryCell,
                        colIdx === summaryColumns.length - 1 ? styles.summaryCellLast : null,
                      ]}
                    >
                      {colEntries.map((entry, entryIdx) => (
                        <View key={entry.label} style={entryIdx > 0 ? { marginTop: 6 } : null}>
                          <Text style={styles.summaryLabel}>{entry.label}</Text>
                          <Text style={styles.summaryValue}>{entry.value || "-"}</Text>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>

                {outputData?.remarks ? (
                  <View style={styles.noteRow}>
                    <View style={styles.noteCell}>
                      <Text style={styles.noteLabel}>Remarks</Text>
                      <Text style={styles.noteValue}>{outputData?.remarks || "-"}</Text>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Created / Updated timestamps (date + time) */}
            {isFirstPage ? (
              <View style={styles.timestampStrip} wrap={false}>
                {printTimestampEntries(outputData).map((entry) => (
                  <Text key={entry.label} style={styles.timestampText}>
                    <Text style={styles.timestampLabel}>{entry.label}: </Text>
                    {entry.value}
                  </Text>
                ))}
              </View>
            ) : null}

            {/* Production Output Items Table */}
            <Text style={styles.sectionTitle}>Production Output Details</Text>
            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {TABLE_HEADERS.map((label, index) => (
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
                pageItems.map((item, index) => {
                  const serialNo = pageIndex === 0 ? index + 1 : 9 + (pageIndex - 1) * 16 + index + 1;
                  const productName = item?.product?.productName || "-";
                  const productId = item?.product?.productId ? `(#${item.product.productId})` : "";
                  const productType = item?.product?.productType ? `Type: ${item.product.productType}` : "";

                  return (
                    <View
                      key={item?.id || `${item?.outputNo || "output"}-${pageIndex}-${index}`}
                      style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                      wrap={false}
                    >
                      <View style={[styles.itemCell, { flex: columnWidths[0] }]}>
                        <Text style={styles.itemText}>{serialNo}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[1] }]}>
                        <Text style={styles.itemIdentityText}>{`${productName} ${productId}`.trim()}</Text>
                        {productType ? <Text style={styles.itemSubText}>{productType}</Text> : null}
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[2] }]}>
                        <Text style={styles.itemTextRight}>{formatQty(item?.quantity)}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[3] }]}>
                        <Text style={styles.itemTextRight}>{formatQty(item?.goodQty)}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[4] }]}>
                        <Text style={styles.itemTextRight}>{formatQty(item?.rejectQty)}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[5] }]}>
                        <Text style={styles.itemTextRight}>{formatQty(item?.reworkQty)}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[6] }]}>
                        <Text style={styles.itemTextRight}>{formatMoney(item?.unitCost)}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[7] }, styles.itemCellLast]}>
                        <Text style={styles.itemTextRight}>{formatMoney(item?.totalCost)}</Text>
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No production output details available.</Text>
              )}
            </View>

            {/* Totals Bar (Last Page Only) */}
            {isLastPage ? (
              <View style={styles.totalsBar}>
                <Text style={styles.totalsText}>
                  Good Quantity: <Text style={styles.totalsValue}>{formatQty(outputData?.goodQty)}</Text>
                </Text>
                <Text style={styles.totalsText}>
                  Unit Cost: <Text style={styles.totalsValue}>{formatMoney(outputData?.unitCost)}</Text>
                </Text>
                <Text style={styles.totalsText}>
                  Total Labour Cost: <Text style={styles.totalsValue}>{formatMoney(totalLabourBill)}</Text>
                </Text>
                <Text style={styles.totalsText}>
                  Grand Total Cost: <Text style={styles.totalsValue}>{formatMoney(outputData?.totalCost)}</Text>
                </Text>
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
              leftText="SCM production output verification report with yield output breakdown and inventory cost posting"
            />
          </Page>
        );
      })}
    </Document>
  );
}