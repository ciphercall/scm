import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import {
  formatPrintTimestamp,
  resolvePrintTimestamps,
} from "@/components/printing/printTimestamps";
import logo from "../../assets/images/logo/scm-logo.png";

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

  /* Bottom 3 Signature Lines Styling */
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

const pickSectorName = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  return String(value?.name || value?.sectorName || value?.sector_name || "").trim();
};

function getReturnSectorName(row = {}) {
  return (
    pickSectorName(row?.returnSectorName) ||
    pickSectorName(row?.return_sector_name) ||
    pickSectorName(row?.returnSector) ||
    pickSectorName(row?.return_sector) ||
    "-"
  );
}

function getQuarantineEntry(row = {}) {
  return row?.quarantine_entry || row?.quarantineEntry || {};
}

function getRecheckCode(row = {}) {
  const qe = getQuarantineEntry(row);
  return qe?.entryNo || row?.quarantineCode || row?.quarantineRef || "-";
}

function getSourceSectorNames(row = {}) {
  const names = [];
  const add = (v) => {
    const n = pickSectorName(v);
    if (n && !names.includes(n)) names.push(n);
  };
  add(row?.sectorName);
  add(row?.sector_name);
  add(row?.sector);
  const qe = getQuarantineEntry(row);
  add(qe?.sector);
  add(qe?.sectorName);
  add(qe?.sector_name);
  // Fall back to the return sector when it is the same sector as the source.
  const returnId = row?.returnSectorId ?? row?.return_sector?.id ?? row?.returnSector?.id;
  if (!names.length && qe?.sectorId != null && String(qe.sectorId) === String(returnId)) {
    add(row?.return_sector || row?.returnSector);
  }
  const items = Array.isArray(row?.items) ? row.items : [];
  items.forEach((item) => {
    add(item?.sectorName);
    add(item?.sector_name);
    add(item?.sector);
    add(item?.stockSectorName);
    add(item?.stock?.sector);
    add(item?.quarantine?.sector);
  });
  return names.length ? names.join(", ") : "-";
}

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatQty(value) {
  return Number(value || 0).toLocaleString();
}

function formatMoney(value) {
  return `Tk ${Number(value || 0).toLocaleString()}`;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function getRepairOrder(printRecord = null, data = []) {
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
  return item?.uom || item?.unit?.name || item?.product?.unit?.name || "-";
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

export default function RepairOrderSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
  showPrice = true, // Price permission toggle
}) {
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const record = getRepairOrder(printRecord, data);
  const { createdAt, updatedAt } = resolvePrintTimestamps(record);
  const recordLogo = logoSrc || record?.company?.image || logo || null;
  const repairCode =
    record?.code ||
    record?.repairNo ||
    printRecord?.documentNumber ||
    printRecord?.verificationCode ||
    "RPR-PREVIEW";
  const companyName =
    record?.company?.nameEn ||
    record?.companyName ||
    config?.companyName ||
    "Supply Chain";
  const items = getItems(record);
  const itemPages = paginateItems(items);
  const totalItemCount = Number(record?.totalItems ?? items.length ?? 0);
  const totalQty = Number(
    record?.totalQty ?? items.reduce((sum, item) => sum + Number(item?.quantity || 0), 0)
  );
  const totalCost = Number(
    record?.totalCost ?? items.reduce((sum, item) => sum + Number(item?.totalCost || 0), 0)
  );

  const createdBy = record?.createdByName || record?.creator?.name || "-";
  const completedBy = record?.completedByName || record?.completer?.name || "-";
  const approvedBy = record?.approvedByName || record?.approver?.name || "-";

  // 1-line row cards showing 2 stacked data points per card
  const cardPairs = [
    {
      top: { label: "Return Sector", value: getReturnSectorName(record) },
      bottom: { label: "Sector", value: getSourceSectorNames(record) },
    },
    {
      top: { label: "Recheck", value: getRecheckCode(record) },
      bottom: { label: "Repair Type", value: humanize(record?.repairType) },
    },
    {
      top: { label: "Vendor", value: record?.repairVendorName || "-" },
      bottom: { label: "Date", value: formatDate(record?.repairDate) },
    },
    {
      top: { label: "Status", value: humanize(record?.status) },
      bottom: { label: "Total Qty", value: formatQty(totalQty) },
    },
    {
      top: {
        label: "Item Lines",
        value: String(Array.isArray(record?.items) ? record.items.length : 0),
      },
      bottom: showPrice
        ? { label: "Total Cost", value: formatMoney(totalCost) }
        : { label: "Est. Days", value: formatQty(record?.estimatedDays) },
    },
  ];

  // Dynamic headers and flex sizing based on showPrice
  const dynamicColumnWidths = showPrice
    ? [0.5, 2.2, 0.7, 0.6, 1.0, 1.0, 0.8, 0.7, 1.5]
    : [0.5, 2.5, 0.8, 0.7, 1.1, 0.8, 0.7, 1.9];

  const dynamicTableHeaders = showPrice
    ? ["SL", "Product", "Qty", "UOM", "Unit Cost", "Outcome", "Repaired", "Failed", "Notes"]
    : ["SL", "Product", "Qty", "UOM", "Outcome", "Repaired", "Failed", "Notes"];

  if (!record) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No repair order record was available for this preview.</Text>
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
            key={`repair-order-single-${pageIndex}`}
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
                  value={printRecord?.barcodeValue || printRecord?.verificationCode || repairCode}
                  w={135}
                  h={14}
                />
                <View style={styles.signerList}>
                  <Text style={styles.signerLine}>Prepared By: {createdBy}</Text>
                  <Text style={styles.signerLine}>Reviewed By: {completedBy}</Text>
                  <Text style={styles.signerLine}>Approved By: {approvedBy}</Text>
                </View>
              </View>
            </View>

            <View style={styles.titleWrap}>
              <Text style={styles.titleText}>Repair Order ({repairCode})</Text>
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

                {(record?.description || record?.remarks) ? (
                  <View style={styles.noteRow}>
                    <View style={styles.noteCell}>
                      <Text style={styles.noteLabel}>Description</Text>
                      <Text style={styles.noteValue}>{record?.description || "-"}</Text>
                    </View>
                    <View style={[styles.noteCell, styles.noteCellLast]}>
                      <Text style={styles.noteLabel}>Remarks</Text>
                      <Text style={styles.noteValue}>{record?.remarks || "-"}</Text>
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
                  <Text style={{ fontWeight: "bold", color: "#0f172a" }}>Created At: </Text>
                  {formatPrintTimestamp(createdAt)}
                </Text>
                <Text>
                  <Text style={{ fontWeight: "bold", color: "#0f172a" }}>Updated At: </Text>
                  {formatPrintTimestamp(updatedAt)}
                </Text>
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
                  const serialNo = pageIndex === 0 ? index + 1 : 9 + (pageIndex - 1) * 16 + index + 1;

                  return (
                    <View
                      key={item?.id || `${item?.productId || "item"}-${pageIndex}-${index}`}
                      style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                      wrap={false}
                    >
                      {/* SL Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[0] }]}>
                        <Text style={styles.itemText}>{serialNo}</Text>
                      </View>

                      {/* Product Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[1] }]}>
                        <Text style={styles.itemIdentityText}>{getItemName(item)}</Text>
                        {item?.sku && item.sku !== "-" ? (
                          <Text style={styles.itemSubText}>{item.sku}</Text>
                        ) : null}
                      </View>

                      {/* Qty Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[2] }]}>
                        <Text style={styles.itemTextRight}>{formatQty(item?.quantity)}</Text>
                      </View>

                      {/* UOM Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[3] }]}>
                        <Text style={styles.itemText}>{getItemUom(item)}</Text>
                      </View>

                      {/* Optional Unit Cost Cell */}
                      {showPrice ? (
                        <View style={[styles.itemCell, { flex: dynamicColumnWidths[4] }]}>
                          <Text style={styles.itemTextRight}>{formatMoney(item?.unitCost)}</Text>
                        </View>
                      ) : null}

                      {/* Outcome Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[showPrice ? 5 : 4] }]}>
                        <Text style={styles.itemText}>{humanize(item?.repairOutcome)}</Text>
                      </View>

                      {/* Repaired Qty Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[showPrice ? 6 : 5] }]}>
                        <Text style={styles.itemTextRight}>{formatQty(item?.repairedQty)}</Text>
                      </View>

                      {/* Failed Qty Cell */}
                      <View style={[styles.itemCell, { flex: dynamicColumnWidths[showPrice ? 7 : 6] }]}>
                        <Text style={styles.itemTextRight}>{formatQty(item?.failedQty)}</Text>
                      </View>

                      {/* Notes Cell */}
                      <View
                        style={[
                          styles.itemCell,
                          { flex: dynamicColumnWidths[showPrice ? 8 : 7] },
                          styles.itemCellLast,
                        ]}
                      >
                        <Text style={styles.itemText}>{item?.repairNotes || "-"}</Text>
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No repair order item lines were available for this record.</Text>
              )}
            </View>

            {isLastPage ? (
              <>
                <View style={styles.totalsBar}>
                  <Text style={styles.totalsText}>
                    Total Items: <Text style={styles.totalsValue}>{totalItemCount}</Text>
                  </Text>
                  <Text style={styles.totalsText}>
                    Total Qty: <Text style={styles.totalsValue}>{formatQty(totalQty)}</Text>
                  </Text>
                  {showPrice ? (
                    <Text style={styles.totalsText}>
                      Total Cost: <Text style={styles.totalsValue}>{formatMoney(totalCost)}</Text>
                    </Text>
                  ) : null}
                </View>

                {/* 3 Signature Lines */}
                <View style={styles.signatureSection}>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Prepared By</Text>
                    <Text style={styles.signatureSubText}>{createdBy}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Reviewed By</Text>
                    <Text style={styles.signatureSubText}>{completedBy}</Text>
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
              leftText="SCM repair order single-record verification report with header summary and line-item detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}