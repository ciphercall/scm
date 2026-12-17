import React from "react";
import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import {
  formatPrintTimestamp,
  resolvePrintTimestamps,
} from "@/components/printing/printTimestamps";
import logo from "../../assets/images/logo/scm-logo.png";

const OFFICE_ADDRESS =
  "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.";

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

  /* 3 Bottom Signature Lines Styling */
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
  return `Tk ${Number(value || 0).toLocaleString()}`;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getDisposal(printRecord = null, data = []) {
  const sourceRecord = data?.[0] || null;
  const snapshotRecord = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotRecord) return sourceRecord;
  if (!sourceRecord) return snapshotRecord;

  return {
    ...sourceRecord,
    ...snapshotRecord,
    items:
      Array.isArray(snapshotRecord?.items) && snapshotRecord.items.length
        ? snapshotRecord.items
        : sourceRecord?.items,
    company: {
      ...(sourceRecord?.company || {}),
      ...(snapshotRecord?.company || {}),
      image:
        snapshotRecord?.company?.image || sourceRecord?.company?.image || null,
    },
  };
}

function getItems(record = null) {
  return Array.isArray(record?.items) ? record.items : [];
}

function getItemName(item = {}) {
  return item?.productName || item?.product?.productName || item?.name || "-";
}

function getSectorNames(record = null) {
  const names = Array.isArray(record?.sectorNames)
    ? record.sectorNames.filter(Boolean)
    : [];
  if (names.length) return names;
  const single = record?.sectorName || record?.sector?.name;
  return single ? [single] : [];
}

function getItemSector(item = {}) {
  return item?.sectorName || item?.sector?.name || "";
}

// Rows are ~17pt tall, so page capacity is sized from the page height instead of a
// fixed 9/16 (which left most of every page blank). The last page keeps `reserve`
// rows of room for the totals bar and signature block.
function paginateItems(items = [], { firstPageSize, nextPageSize, reserve }) {
  if (!items.length) return [[]];

  const pages = [];
  let index = 0;
  let size = firstPageSize;

  while (index < items.length) {
    pages.push(items.slice(index, index + size));
    index += size;
    size = nextPageSize;
  }

  const lastCapacity = pages.length === 1 ? firstPageSize : nextPageSize;
  const keep = Math.max(1, lastCapacity - reserve);
  const last = pages[pages.length - 1];

  if (last.length > keep) {
    pages[pages.length - 1] = last.slice(0, keep);
    pages.push(last.slice(keep));
  }

  return pages;
}

export default function DisposalSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
  showPrice = true, // Price permission toggle
}) {
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const record = getDisposal(printRecord, data);
  const { createdAt, updatedAt } = resolvePrintTimestamps(record);
  const recordLogo = logoSrc || record?.company?.image || logo || null;
  const disposalCode =
    record?.code ||
    record?.disposalNo ||
    printRecord?.documentNumber ||
    printRecord?.verificationCode ||
    "DSP-PREVIEW";
  const companyName =
    record?.company?.nameEn ||
    record?.company?.nameBn ||
    config?.companyName ||
    "Supply Chain";
  const items = getItems(record);
  const pageSizes =
    pageOrientation === "portrait"
      ? { firstPageSize: 28, nextPageSize: 38, reserve: 7 }
      : { firstPageSize: 16, nextPageSize: 25, reserve: 6 };
  const itemPages = paginateItems(items, pageSizes);
  // Serial number of the first row on each page (pages are uneven).
  const pageStartIndex = itemPages.reduce(
    (acc, page, index) => [
      ...acc,
      index === 0 ? 0 : acc[index - 1] + itemPages[index - 1].length,
    ],
    [],
  );
  const sectorNames = getSectorNames(record);
  const showSectorColumn =
    new Set(items.map((item) => getItemSector(item)).filter(Boolean)).size > 1;
  const originalValue = Number(
    record?.originalValue ??
      items.reduce((sum, item) => sum + Number(item?.bookValue || 0), 0),
  );
  const recoveryValue = Number(
    record?.recoveryValue ??
      items.reduce((sum, item) => sum + Number(item?.recoveryValue || 0), 0),
  );
  const lossValue = Number(record?.lossValue ?? originalValue - recoveryValue);
  const totalItemCount = Number(record?.totalItems ?? items.length ?? 0);
  const totalQty = Number(
    record?.totalQty ??
      items.reduce((sum, item) => sum + Number(item?.quantity || 0), 0),
  );

  const preparedBy = record?.createdByName || record?.creator?.name || "-";
  const reviewedBy = record?.submittedByName || record?.submitter?.name || "-";
  const approvedBy = record?.approvedByName || record?.approvedBy?.name || "-";

  // Single horizontal row: 5 cards with 2 stacked info entries per card
  const cardPairs = [
    {
      top: {
        label: sectorNames.length > 1 ? "Sectors" : "Sector",
        value: sectorNames.join(", ") || "-",
      },
      bottom: { label: "Method", value: humanize(record?.disposalMethod) },
    },
    {
      top: { label: "Date", value: formatDate(record?.disposalDate) },
      bottom: { label: "Status", value: humanize(record?.status) },
    },
    {
      top: { label: "Disposed To", value: record?.disposedTo || "-" },
      bottom: {
        label: "Contact / Invoice",
        value: `${record?.disposedToContact || "-"} / ${record?.invoiceNo || "-"}`,
      },
    },
    {
      top: { label: "Total Items", value: String(totalItemCount) },
      bottom: { label: "Total Qty", value: totalQty.toLocaleString() },
    },
    {
      top: {
        label: showPrice ? "Original Value" : "Prepared By",
        value: showPrice ? formatMoney(originalValue) : preparedBy,
      },
      bottom: {
        label: showPrice ? "Recovery Value" : "Approved By",
        value: showPrice ? formatMoney(recoveryValue) : approvedBy,
      },
    },
  ];

  // Column layout; Sector appears only when the disposal spans several sectors,
  // Book Value / Recovery only with price permission.
  const tableColumns = [
    { key: "sl", label: "SL", flex: 0.5 },
    { key: "product", label: "Product", flex: showSectorColumn ? 2.4 : 2.5 },
    ...(showSectorColumn
      ? [{ key: "sector", label: "Sector", flex: 1.3 }]
      : []),
    { key: "qty", label: "Qty", flex: 0.8, right: true },
    { key: "uom", label: "UOM", flex: 0.7 },
    ...(showPrice
      ? [
          { key: "book", label: "Book Value", flex: 1.1, right: true },
          { key: "recovery", label: "Recovery", flex: 1.1, right: true },
        ]
      : []),
    { key: "batch", label: "Batch", flex: showPrice ? 1.1 : 1.6 },
  ];

  if (!record) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>
            No disposal record was available for this preview.
          </Text>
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
            key={`disposal-single-${pageIndex}`}
            size="A4"
            orientation={pageOrientation}
            style={styles.page}
          >
            {/* Company header and title only on the first page */}
            {isFirstPage ? (
              <>
                <View style={styles.headerRow}>
                  <View style={styles.logoBox}>
                    {recordLogo ? (
                      <Image src={recordLogo} style={styles.logoImage} />
                    ) : null}
                  </View>

                  <View style={styles.companyWrap}>
                    <Text style={styles.companyName}>{companyName}</Text>
                    <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
                  </View>

                  <View style={styles.barcodePanel}>
                    <FakeBarcode
                      value={
                        printRecord?.barcodeValue ||
                        printRecord?.verificationCode ||
                        disposalCode
                      }
                      w={135}
                      h={14}
                    />
                    <View style={styles.signerList}>
                      <Text style={styles.signerLine}>
                        Prepared By: {preparedBy}
                      </Text>
                      <Text style={styles.signerLine}>
                        Reviewed By: {reviewedBy}
                      </Text>
                      <Text style={styles.signerLine}>
                        Approved By: {approvedBy}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.titleWrap}>
                  <Text style={styles.titleText}>
                    Disposal ({disposalCode})
                  </Text>
                </View>
              </>
            ) : null}

            {isFirstPage ? (
              <View style={styles.summaryWrap}>
                <View style={styles.summaryRow}>
                  {cardPairs.map((card, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.summaryCell,
                        idx === cardPairs.length - 1
                          ? styles.summaryCellLast
                          : null,
                      ]}
                    >
                      <View style={styles.summaryItemBlock}>
                        <Text style={styles.summaryLabel}>
                          {card.top.label}
                        </Text>
                        <Text style={styles.summaryValue}>
                          {card.top.value || "-"}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.summaryItemBlock,
                          styles.summaryItemBlockLast,
                        ]}
                      >
                        <Text style={styles.summaryLabel}>
                          {card.bottom.label}
                        </Text>
                        <Text style={styles.summaryValue}>
                          {card.bottom.value || "-"}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>

                {record?.description || record?.remarks ? (
                  <View style={styles.noteRow}>
                    <View style={styles.noteCell}>
                      <Text style={styles.noteLabel}>Description</Text>
                      <Text style={styles.noteValue}>
                        {record?.description || "-"}
                      </Text>
                    </View>
                    <View style={[styles.noteCell, styles.noteCellLast]}>
                      <Text style={styles.noteLabel}>Remarks</Text>
                      <Text style={styles.noteValue}>
                        {record?.remarks || "-"}
                      </Text>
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
                  <Text style={{ fontWeight: "bold", color: "#0f172a" }}>
                    Created At:{" "}
                  </Text>
                  {formatPrintTimestamp(createdAt)}
                </Text>
                <Text>
                  <Text style={{ fontWeight: "bold", color: "#0f172a" }}>
                    Updated At:{" "}
                  </Text>
                  {formatPrintTimestamp(updatedAt)}
                </Text>
              </View>
            ) : null}

            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {tableColumns.map((column, index) => (
                  <View
                    key={column.key}
                    style={[
                      styles.tableHeaderCell,
                      { flex: column.flex },
                      index === tableColumns.length - 1
                        ? styles.tableHeaderCellLast
                        : null,
                    ]}
                  >
                    <Text style={styles.tableHeaderText}>{column.label}</Text>
                  </View>
                ))}
              </View>

              {pageItems.length ? (
                pageItems.map((item, index) => {
                  const serialNo = pageStartIndex[pageIndex] + index + 1;

                  const renderCell = (key) => {
                    switch (key) {
                      case "sl":
                        return <Text style={styles.itemText}>{serialNo}</Text>;
                      case "product":
                        return (
                          <>
                            <Text style={styles.itemIdentityText}>
                              {getItemName(item)}
                            </Text>
                            {item?.remarks ? (
                              <Text style={styles.itemSubText}>
                                {item.remarks}
                              </Text>
                            ) : null}
                          </>
                        );
                      case "sector":
                        return (
                          <Text style={styles.itemText}>
                            {getItemSector(item) || "-"}
                          </Text>
                        );
                      case "qty":
                        return (
                          <Text style={styles.itemTextRight}>
                            {Number(item?.quantity || 0).toLocaleString()}
                          </Text>
                        );
                      case "uom":
                        return (
                          <Text style={styles.itemText}>
                            {item?.uom || item?.product?.unit?.name || "-"}
                          </Text>
                        );
                      case "book":
                        return (
                          <Text style={styles.itemTextRight}>
                            {formatMoney(item?.bookValue || 0)}
                          </Text>
                        );
                      case "recovery":
                        return (
                          <Text style={styles.itemTextRight}>
                            {formatMoney(item?.recoveryValue || 0)}
                          </Text>
                        );
                      default:
                        return (
                          <Text style={styles.itemText}>
                            {item?.batchNo || "-"}
                          </Text>
                        );
                    }
                  };

                  return (
                    <View
                      key={
                        item?.id ||
                        `${item?.productId || "item"}-${pageIndex}-${index}`
                      }
                      style={[
                        styles.itemRow,
                        index % 2 === 1 ? styles.itemRowAlt : null,
                      ]}
                      wrap={false}
                    >
                      {tableColumns.map((column, columnIndex) => (
                        <View
                          key={column.key}
                          style={[
                            styles.itemCell,
                            { flex: column.flex },
                            columnIndex === tableColumns.length - 1
                              ? styles.itemCellLast
                              : null,
                          ]}
                        >
                          {renderCell(column.key)}
                        </View>
                      ))}
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>
                  No disposal item lines were available for this record.
                </Text>
              )}
            </View>

            {isLastPage ? (
              <>
                <View style={styles.totalsBar}>
                  <Text style={styles.totalsText}>
                    Total Items:{" "}
                    <Text style={styles.totalsValue}>{totalItemCount}</Text>
                  </Text>
                  <Text style={styles.totalsText}>
                    Total Qty:{" "}
                    <Text style={styles.totalsValue}>
                      {totalQty.toLocaleString()}
                    </Text>
                  </Text>
                  {showPrice ? (
                    <>
                      <Text style={styles.totalsText}>
                        Original:{" "}
                        <Text style={styles.totalsValue}>
                          {formatMoney(originalValue)}
                        </Text>
                      </Text>
                      <Text style={styles.totalsText}>
                        Recovery:{" "}
                        <Text style={styles.totalsValue}>
                          {formatMoney(recoveryValue)}
                        </Text>
                      </Text>
                      <Text style={styles.totalsText}>
                        Loss:{" "}
                        <Text style={styles.totalsValue}>
                          {formatMoney(lossValue)}
                        </Text>
                      </Text>
                    </>
                  ) : null}
                </View>

                {/* 3 Bottom Signature Lines */}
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
                    <Text style={styles.signatureText}>Approved By</Text>
                    <Text style={styles.signatureSubText}>{approvedBy}</Text>
                  </View>
                </View>
              </>
            ) : null}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM disposal single-record verification report with header summary and line-item detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}
