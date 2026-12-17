import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { printTimestampEntries } from "@/components/printing/printTimestamps";

const OFFICE_ADDRESS = "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.";

const UNLOAD_BY_GROUP_NAMES = {
  1: "Outside Labour",
  2: "Employee",
  3: "Inside Labour",
};

function getUnloadByGroupName(unloadBy) {
  if (!unloadBy) return "-";
  return UNLOAD_BY_GROUP_NAMES[Number(unloadBy)] || "-";
}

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
    fontSize: 9.2,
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
    fontSize: 18,
    fontWeight: "bold",
    textAlign: "center",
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
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  noteCellLast: {
    borderRightWidth: 0,
  },
  noteLabel: {
    fontSize: 7.4,
    color: "#64748b",
    textTransform: "uppercase",
  },
  noteValue: {
    marginTop: 4,
    fontSize: 8.6,
    color: "#334155",
    lineHeight: 1.35,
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

const columnWidths = [0.5, 2.8, 1.3, 1.3, 1.3, 1.3];

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) {
    return "-";
  }

  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

function formatQtyWithUom(value, uomName) {
  const qty = formatQty(value);
  return uomName ? `${qty} ${uomName}` : qty;
}

function formatCurrency(value) {
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function humanize(value) {
  const text = String(value || "").trim();

  if (!text) {
    return "-";
  }

  return text
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

// Item rows arrive in one of two shapes depending on where the data came
// from: the list/index endpoint returns `receive.items[]` with product info
// flat (productName, productCode) and quantities/valuation nested; the
// single record show() endpoint returns `receive.details[]` with quantities
// flat (transferQty/receiveQty/deviationQty/unitCost/totalCost) and
// product/unit as nested relation objects. Normalize both into one common
// shape so the renderer doesn't have to guess which one it got.
function resolveQty(flat, nested) {
  const flatNum = Number(flat);
  if (Number.isFinite(flatNum) && flatNum !== 0) {
    return flatNum;
  }

  const nestedNum = Number(nested);
  if (Number.isFinite(nestedNum)) {
    return nestedNum;
  }

  return Number.isFinite(flatNum) ? flatNum : 0;
}

function normalizeItem(item = {}) {
  const transferred = resolveQty(item?.transferQty, item?.quantities?.transferred);
  const received = resolveQty(item?.receiveQty, item?.quantities?.received);
  const deviation = resolveQty(item?.deviationQty, item?.quantities?.deviation) || (transferred - received);

  return {
    id: item?.id,
    productName: item?.productName || item?.product?.productName || item?.product?.name || "Product",
    productCode: item?.productCode || item?.product?.productId || item?.product?.code || null,
    status: item?.status,
    quantities: {
      transferred,
      received,
      deviation,
      unit: item?.unit?.name || item?.uomName || item?.quantities?.unit || "",
    },
    valuation: {
        unitCost: Number(item?.unitCost ?? item?.valuation?.unitCost ?? 0),
        totalCost: Number(item?.totalCost ?? item?.valuation?.totalCost ?? 0),
    },
  };
}

function getRawItems(row = {}) {
  if (Array.isArray(row?.items) && row.items.length) return row.items;
  if (Array.isArray(row?.details) && row.details.length) return row.details;
  return [];
}

function getReceive(printRecord = null, data = []) {
  const sourceReceive = data?.[0] || null;
  const snapshotReceive = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotReceive) {
    return sourceReceive;
  }

  if (!sourceReceive) {
    return snapshotReceive;
  }

  // The verification snapshot baked into a barcode/printRecord can be a
  // leaner, differently-shaped copy of the receive (e.g. only a stub items
  // list, or none at all). Spreading it over sourceReceive can silently wipe
  // out real item data with `undefined`/`[]`. Explicitly keep whichever side
  // actually has item rows, preferring the live-fetched source record.
  const items = getRawItems(sourceReceive).length
    ? getRawItems(sourceReceive)
    : getRawItems(snapshotReceive);

  return {
    ...sourceReceive,
    ...snapshotReceive,
    items,
    company: {
      ...(sourceReceive?.company || {}),
      ...(snapshotReceive?.company || {}),
      image: snapshotReceive?.company?.image || sourceReceive?.company?.image || null,
    },
  };
}

function getItems(receive = null) {
  return getRawItems(receive).map(normalizeItem);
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

export default function StockReceiveSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
}) {
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const receive = getReceive(printRecord, data);
  const receiveLogo = logoSrc || receive?.company?.image || null;
  const receiveCode =
    receive?.invoiceNo ||
    printRecord?.documentNumber ||
    printRecord?.verificationCode ||
    (receive?.id ? `DOC-${receive.id}` : "STK-RCV-PREVIEW");
  const companyName =
    receive?.company?.nameEn ||
    receive?.company?.nameBn ||
    config?.companyName ||
    "Supply Chain";
  const items = getItems(receive);
  const itemPages = paginateItems(items);

  const totalTransferredQty = Number(
    receive?.totals?.transferredQty ??
      receive?.transferredQtyTotal ??
      items.reduce((sum, item) => sum + Number(item?.quantities?.transferred || 0), 0),
  );
  const totalReceivedQty = Number(
    receive?.totals?.receivedQty ??
      receive?.receivedQtyTotal ??
      items.reduce((sum, item) => sum + Number(item?.quantities?.received || 0), 0),
  );
  const totalDeviationQty = Number(
    receive?.deviationQtyTotal ?? totalTransferredQty - totalReceivedQty,
  );
  const unloadBy = receive?.unloadBy ?? receive?.labour?.unloadBy;
  const labourId = receive?.labourId ?? receive?.labour_id;

  const summaryEntries = [
    { label: "Source Sector", value: receive?.sourceSector?.name || "-" },
    { label: "Destination Store", value: receive?.destinationStore?.name || "-" },
    { label: "Source Transfer", value: receive?.transfer?.transferNo || "-" },
    { label: "Receive Date", value: formatDate(receive?.invoiceDate) },
    { label: "Status", value: humanize(receive?.status) },
    { label: "Unload By", value: getUnloadByGroupName(unloadBy) },
    ...(labourId ? [{ label: "Labour ID", value: String(labourId) }] : []),
    { label: "Labour Bill", value: receive?.labourBill ? formatCurrency(receive.labourBill) : "-" },
    { label: "Handled By", value: receive?.creator?.name || receive?.audit?.createdBy || "-" },
    { label: "Verification", value: receive?.approvedBy ? "Verified" : "Awaiting verification" },
    {
      label: "Transferred / Received / Deviation",
      value: `${formatQty(totalTransferredQty)} / ${formatQty(totalReceivedQty)} / ${formatQty(totalDeviationQty)}`,
    },
  ];

  if (!receive) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No stock receive record was available for this preview.</Text>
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
            key={`stock-receive-single-${pageIndex}`}
            size="A4"
            orientation={pageOrientation}
            style={styles.page}
          >
            <View style={styles.headerRow}>
              <View style={styles.logoBox}>
                {receiveLogo ? <Image src={receiveLogo} style={styles.logoImage} /> : null}
              </View>

              <View style={styles.companyWrap}>
                <Text style={styles.companyName}>{companyName}</Text>
                <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
              </View>

              <View style={styles.barcodePanel}>
                <FakeBarcode
                  value={printRecord?.barcodeValue || printRecord?.verificationCode || receiveCode}
                  w={150}
                  h={16}
                />
                <View style={styles.signerList}>
                  <Text style={styles.signerLine}>Store Officer: {receive?.creator?.name || "-"}</Text>
                  <Text style={styles.signerLine}>SCM Manager: {receive?.submittedBy?.name || "-"}</Text>
                  <Text style={styles.signerLine}>Receiver: {receive?.approvedBy?.name || (receive?.approvedBy ? "Verified" : "-")}</Text>
                </View>
                {/* <Text style={styles.panelMeta}>Generated: {formatDate(printRecord?.printedAt || printRecord?.createdAt || dayjs(), "YYYY-MM-DD")}</Text>
                <Text style={styles.panelMeta}>Page: {pageIndex + 1} / {itemPages.length}</Text> */}
              </View>
            </View>

            <View style={styles.titleWrap}>
              <Text style={styles.titleText}>Stock Receive ({receiveCode})</Text>
            </View>

            {isFirstPage ? (
              <View style={styles.summaryWrap}>
                <View style={styles.summaryGrid}>
                  {summaryEntries.map((entry) => (
                    <View key={entry.label} style={styles.summaryCell}>
                      <Text style={styles.summaryLabel}>{entry.label}</Text>
                      <Text style={styles.summaryValue}>{entry.value || "-"}</Text>
                    </View>
                  ))}
                </View>

                {/* Created At / Updated At */}
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderTopWidth: 1,
                    borderTopColor: "#cbd5e1",
                    backgroundColor: "#ffffff",
                  }}
                >
                  {printTimestampEntries(receive).map((entry) => (
                    <Text
                      key={entry.label}
                      style={{ fontSize: 7.4, color: "#334155", marginRight: 20 }}
                    >
                      <Text style={{ fontWeight: "bold", color: "#0f172a" }}>
                        {entry.label}:{" "}
                      </Text>
                      {entry.value}
                    </Text>
                  ))}
                </View>

                {(receive?.remarks || receive?.note) ? (
                  <View style={styles.noteRow}>
                    <View style={[styles.noteCell, styles.noteCellLast]}>
                      <Text style={styles.noteLabel}>Remarks</Text>
                      <Text style={styles.noteValue}>{receive?.remarks || receive?.note || "-"}</Text>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {[
                  "SL",
                  "Product",
                  "Status",
                  "Sent Qty",
                  "Received Qty",
                  "Deviation Qty",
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
                pageItems.map((item, index) => {
                  const deviation = Number(item?.quantities?.deviation ?? 0);
                  const serialNo = items.indexOf(item) + 1;

                  return (
                    <View
                      key={item?.id || `${item?.productCode || "item"}-${pageIndex}-${index}`}
                      style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                      wrap={false}
                    >
                      <View style={[styles.itemCell, { flex: columnWidths[0] }]}>
                        <Text style={styles.itemTextCenter}>{serialNo}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: columnWidths[1] }]}>
                        <Text style={styles.itemIdentityText}>{item?.productName || "-"}</Text>
                        {item?.productCode ? (
                          <Text style={styles.itemSubText}>{item.productCode}</Text>
                        ) : null}
                      </View>
                      <View style={[styles.itemCell, { flex: columnWidths[2] }]}>
                        <Text style={styles.itemText}>{humanize(item?.status)}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: columnWidths[3] }]}>
                        <Text style={styles.itemTextRight}>
                          {formatQtyWithUom(item?.quantities?.transferred, item?.quantities?.unit)}
                        </Text>
                      </View>
                      <View style={[styles.itemCell, { flex: columnWidths[4] }]}>
                        <Text style={styles.itemTextRight}>
                          {formatQtyWithUom(item?.quantities?.received, item?.quantities?.unit)}
                        </Text>
                      </View>
                      <View style={[styles.itemCell, { flex: columnWidths[5] }, styles.itemCellLast]}>
                        <Text
                          style={[
                            styles.itemTextRight,
                            deviation !== 0 ? { color: "#b91c1c", fontWeight: "bold" } : null,
                          ]}
                        >
                          {formatQtyWithUom(deviation, item?.quantities?.unit)}
                        </Text>
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No received item lines were available for this stock receive.</Text>
              )}
            </View>

            {isLastPage ? (
              <View style={styles.totalsBar}>
                <Text style={styles.totalsText}>
                  Transferred: <Text style={styles.totalsValue}>{formatQty(totalTransferredQty)}</Text>
                </Text>
                <Text style={styles.totalsText}>
                  Received: <Text style={styles.totalsValue}>{formatQty(totalReceivedQty)}</Text>
                </Text>
                <Text style={styles.totalsText}>
                  Deviation: <Text style={styles.totalsValue}>{formatQty(totalDeviationQty)}</Text>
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
              leftText="SCM stock receive single-record verification report with receive-level summary and line-item detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}