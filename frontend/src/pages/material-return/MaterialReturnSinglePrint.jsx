import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { printTimestampEntries } from "@/components/printing/printTimestamps";
import { sectorLabel } from "@/services/SectorService";
import { formatUomLabel } from "@/utils/uomUtils";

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
  itemTextCenter: {
    fontSize: 6.2,
    color: "#334155",
    textAlign: "center",
  },
  itemStatus: {
    fontSize: 5.8,
    color: "#0f172a",
    textTransform: "uppercase",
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
});

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatMoney(value) {
  return `${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function getReturn(printRecord = null, data = []) {
  const sourceReturn = data?.[0] || null;
  const snapshotReturn = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotReturn) return sourceReturn;
  if (!sourceReturn) return snapshotReturn;

  return {
    ...sourceReturn,
    ...snapshotReturn,
    items: Array.isArray(snapshotReturn?.items) && snapshotReturn.items.length
      ? snapshotReturn.items
      : sourceReturn?.items,
    company: {
      ...(sourceReturn?.company || {}),
      ...(snapshotReturn?.company || {}),
      image: snapshotReturn?.company?.image || sourceReturn?.company?.image || null,
    },
  };
}

function getItems(materialReturn = null) {
  return Array.isArray(materialReturn?.items)
    ? materialReturn.items
    : Array.isArray(materialReturn?.data?.items)
      ? materialReturn.data.items
      : [];
}

function getItemName(item = {}) {
  return item?.productName || item?.product?.productName || item?.name || "-";
}

function getIssueRef(item = {}, materialReturn = null) {
  return (
    item?.issueItem?.issue?.issueNo ||
    item?.issue_item?.issue?.issueNo ||
    (typeof item?.issueReference === "string" ? item.issueReference : item?.issueReference?.issueNo) ||
    materialReturn?.originalIssue?.issueNo ||
    materialReturn?.original_issue?.issueNo ||
    (typeof materialReturn?.issueReference === "string"
      ? materialReturn.issueReference
      : materialReturn?.issueReference?.issueNo) ||
    "N/A"
  );
}

function buildItemMeta(item = {}) {
  const parts = [];
  if (item?.remarks) parts.push(`Remarks: ${item.remarks}`);
  parts.push(`Issue: ${getIssueRef(item)}`);
  return parts.join(" | ");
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

export default function MaterialReturnSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
  showPrice = true,
}) {
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const materialReturn = getReturn(printRecord, data);
  const returnLogo = logoSrc || materialReturn?.company?.image || null;
  const returnCode =
    materialReturn?.returnNo ||
    printRecord?.documentNumber ||
    printRecord?.verificationCode ||
    "MAT-RTN-PREVIEW";
  const companyName =
    materialReturn?.company?.nameEn ||
    materialReturn?.company?.nameBn ||
    config?.companyName ||
    "Supply Chain";
  const items = getItems(materialReturn);
  const itemPages = paginateItems(items);
  
  const totalValue = Number(
    items.reduce((sum, item) => sum + Number(item?.totalCost || 0), 0) ||
      materialReturn?.totalValue ||
      0
  );
  const totalReturnedQty = Number(
    materialReturn?.totalReturnedQty ??
      items.reduce((sum, item) => sum + Number(item?.returnedQty || 0), 0)
  );
  const totalAcceptedQty = Number(
    materialReturn?.totalAcceptedQty ??
      items.reduce((sum, item) => sum + Number(item?.acceptedQty || 0), 0)
  );
  const totalRejectedQty = Number(
    materialReturn?.totalRejectedQty ??
      items.reduce((sum, item) => sum + Number(item?.rejectedQty || 0), 0)
  );

const routeLabels = [];
if (materialReturn?.allocationLabel) {
  routeLabels.push(materialReturn.allocationLabel);
} else {
  // legacy fallbacks
  if (materialReturn?.department?.name) routeLabels.push(`Dept: ${materialReturn.department.name}`);
  if (materialReturn?.project?.projectName) routeLabels.push(`Project: ${materialReturn.project.projectName}`);
}

  // `Name (SectorCode)` — the code is HRM-assigned and read-only.
  const sectorDisplay = sectorLabel(
    typeof materialReturn?.sector === "object" && materialReturn?.sector
      ? { sectorCode: materialReturn?.sectorCode, ...materialReturn.sector }
      : {
          name: materialReturn?.sectorName || materialReturn?.sector || "",
          sectorCode: materialReturn?.sectorCode,
        },
    "-",
  );

  const cardPairs = [
    {
      top: { label: "Sector", value: sectorDisplay },
      bottom: { label: "Allocation", value: routeLabels.length ? routeLabels.join(", ") : "N/A" },
    },
    {
      top: { label: "Issue Ref", value: getIssueRef(items[0] || {}, materialReturn) },
      bottom: { label: "Return Date", value: formatDate(materialReturn?.returnDate) },
    },
    {
      top: { label: "Status", value: humanize(materialReturn?.status) },
      bottom: { label: "Returned By", value: materialReturn?.returnedByName || "-" },
    },
    {
      top: { label: "Accepted By", value: materialReturn?.acceptedByName || "Pending" },
      bottom: { label: "Inspection %", value: `${Number(materialReturn?.inspectionProgressPercent || 0)}%` },
    },
    {
      top: { label: "Acceptance %", value: `${Number(materialReturn?.acceptanceProgressPercent || 0)}%` },
      bottom: {
        label: showPrice ? "Total Value" : "Ret / Acc / Rej",
        value: showPrice
          ? formatMoney(totalValue)
          : `${formatQty(totalReturnedQty)} / ${formatQty(totalAcceptedQty)} / ${formatQty(totalRejectedQty)}`,
      },
    },
  ];

  // Dynamic column flex ratios including SL (Serial Number) as first column
  const dynamicColumnWidths = showPrice
    ? [0.4, 2.1, 1.0, 0.85, 0.75, 0.75, 0.75, 0.6, 0.85, 0.85, 0.8]
    : [0.45, 2.6, 1.3, 1.0, 0.9, 0.9, 0.9, 0.75, 0.9];

  const dynamicTableHeaders = showPrice
    ? [
        "SL",
        "Product",
        "Issue Ref",
        "Status",
        "Ret Qty",
        "Acc Qty",
        "Rej Qty",
        "UOM",
        "Unit Cost",
        "Total Cost",
        "Item Status",
      ]
    : [
        "SL",
        "Product",
        "Issue Ref",
        "Status",
        "Ret Qty",
        "Acc Qty",
        "Rej Qty",
        "UOM",
        "Item Status",
      ];

  if (!materialReturn) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No material return record was available for this preview.</Text>
        </Page>
      </Document>
    );
  }

  // Pre-calculate cumulative offset for pagination serial numbering
  const firstPageSize = 10;
  const nextPageSize = 18;

  return (
    <Document>
      {itemPages.map((pageItems, pageIndex) => {
        const isFirstPage = pageIndex === 0;
        const isLastPage = pageIndex === itemPages.length - 1;
        const serialOffset = pageIndex === 0 ? 0 : firstPageSize + (pageIndex - 1) * nextPageSize;

        return (
          <Page
            key={`material-return-single-${pageIndex}`}
            size="A4"
            orientation={pageOrientation}
            style={styles.page}
          >
            <View style={styles.headerRow}>
              <View style={styles.logoBox}>
                {returnLogo ? <Image src={returnLogo} style={styles.logoImage} /> : null}
              </View>

              <View style={styles.companyWrap}>
                <Text style={styles.companyName}>{companyName}</Text>
                <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
              </View>

              <View style={styles.barcodePanel}>
                <FakeBarcode
                  value={printRecord?.barcodeValue || printRecord?.verificationCode || returnCode}
                  w={135}
                  h={14}
                />
                <View style={styles.signerList}>
                  <Text style={styles.signerLine}>Returner: {materialReturn?.returnedByName || "-"}</Text>
                  <Text style={styles.signerLine}>Store: {materialReturn?.inspectedByName || "-"}</Text>
                  <Text style={styles.signerLine}>Appr: {materialReturn?.acceptedByName || "-"}</Text>
                </View>
              </View>
            </View>

            <View style={styles.titleWrap}>
              <Text style={styles.titleText}>Material Return ({returnCode})</Text>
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

                {(materialReturn?.reason || materialReturn?.remarks) ? (
                  <View style={styles.noteRow}>
                    <View style={styles.noteCell}>
                      <Text style={styles.noteLabel}>Reason</Text>
                      <Text style={styles.noteValue}>{materialReturn?.reason || "-"}</Text>
                    </View>
                    <View style={[styles.noteCell, styles.noteCellLast]}>
                      <Text style={styles.noteLabel}>Remarks</Text>
                      <Text style={styles.noteValue}>{materialReturn?.remarks || "-"}</Text>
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
                {printTimestampEntries(materialReturn).map((entry) => (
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
                pageItems.map((item, index) => {
                  const itemSL = serialOffset + index + 1;
                  return (
                    <View
                      key={item?.id || `${item?.productId || "item"}-${pageIndex}-${index}`}
                      style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                      wrap={false}
                    >
                      {/* SL Column */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[0] }]}>
                        <Text style={styles.itemTextCenter}>{itemSL}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[1] }]}>
                        <Text style={styles.itemIdentityText}>{getItemName(item)}</Text>
                        <Text style={styles.itemSubText}>{buildItemMeta(item)}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[2] }]}>
                        <Text style={styles.itemText}>{getIssueRef(item, materialReturn)}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[3] }]}>
                        <Text style={styles.itemText}>{humanize(item?.status)}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[4] }]}>
                        <Text style={styles.itemTextRight}>{formatQty(item?.returnedQty)}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[5] }]}>
                        <Text style={styles.itemTextRight}>{formatQty(item?.acceptedQty)}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[6] }]}>
                        <Text style={styles.itemTextRight}>{formatQty(item?.rejectedQty)}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[7] }]}>
                        <Text style={styles.itemText}>{formatUomLabel(item)}</Text>
                      </View>

                      {showPrice ? (
                        <>
                          <View style={[styles.itemCell, { flex: dynamicColumnWidths[8] }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(item?.unitCost || 0)}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: dynamicColumnWidths[9] }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(item?.totalCost || 0)}</Text>
                          </View>
                          <View style={[styles.itemCell, { flex: dynamicColumnWidths[10] }, styles.itemCellLast]}>
                            <Text style={styles.itemStatus}>{humanize(item?.status)}</Text>
                          </View>
                        </>
                      ) : (
                        <View style={[styles.itemCell, { flex: dynamicColumnWidths[8] }, styles.itemCellLast]}>
                          <Text style={styles.itemStatus}>{humanize(item?.status)}</Text>
                        </View>
                      )}
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No returned item lines were available for this material return.</Text>
              )}
            </View>

            {isLastPage ? (
              <View style={styles.totalsBar}>
                <Text style={styles.totalsText}>
                  Returned: <Text style={styles.totalsValue}>{formatQty(totalReturnedQty)}</Text>
                </Text>
                <Text style={styles.totalsText}>
                  Accepted: <Text style={styles.totalsValue}>{formatQty(totalAcceptedQty)}</Text>
                </Text>
                <Text style={styles.totalsText}>
                  Rejected: <Text style={styles.totalsValue}>{formatQty(totalRejectedQty)}</Text>
                </Text>

                {showPrice ? (
                  <Text style={styles.totalsText}>
                    Total Value: <Text style={styles.totalsValue}>{formatMoney(totalValue)}</Text>
                  </Text>
                ) : null}
              </View>
            ) : null}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM material return single-record verification report with return-level summary and line-item detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}