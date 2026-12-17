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
  reportTitleBanner: {
    marginTop: 8,
    marginBottom: 8,
    backgroundColor: "#0f172a",
    paddingVertical: 3,
    borderRadius: 3,
  },
  reportTitleText: {
    color: "#ffffff",
    fontSize: 9,
    fontWeight: "bold",
    textAlign: "center",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  gridInfoBlock: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 5,
    marginBottom: 8,
    backgroundColor: "#f8fafc",
    overflow: "hidden",
  },
  summaryCard: {
    flex: 1,
    borderRightWidth: 1,
    borderRightColor: "#cbd5e1",
    paddingHorizontal: 6,
    paddingVertical: 4,
    justifyContent: "center",
  },
  summaryCardLast: {
    borderRightWidth: 0,
  },
  cardMetricBlock: {
    marginBottom: 3,
  },
  cardMetricBlockLast: {
    marginBottom: 0,
  },
  infoLabel: {
    fontSize: 5.5,
    color: "#64748b",
    fontWeight: "bold",
    textTransform: "uppercase",
  },
  infoValue: {
    marginTop: 1,
    fontSize: 6.8,
    color: "#0f172a",
    fontWeight: "bold",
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
  headerCell: {
    paddingHorizontal: 3,
    paddingVertical: 5,
    borderRightWidth: 1,
    borderRightColor: "#1e293b",
    justifyContent: "center",
  },
  headerCellLast: {
    borderRightWidth: 0,
  },
  headerCellText: {
    fontSize: 5.8,
    fontWeight: "bold",
    color: "#ffffff",
  },
  headerCellTextRight: {
    fontSize: 5.8,
    fontWeight: "bold",
    color: "#ffffff",
    textAlign: "right",
  },
  itemRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  itemRowAlt: {
    backgroundColor: "#f8fafc",
  },
  itemCell: {
    paddingHorizontal: 3,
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
  itemTextBold: {
    fontSize: 6.3,
    fontWeight: "bold",
    color: "#0f172a",
  },
  itemTextRight: {
    fontSize: 6.2,
    color: "#334155",
    textAlign: "right",
  },
  pillBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 3,
    paddingVertical: 1,
    borderRadius: 2,
    borderWidth: 0.5,
  },
  pillText: {
    fontSize: 5.5,
    fontWeight: "bold",
    textTransform: "uppercase",
  },
  totalsBar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    paddingVertical: 5,
    paddingHorizontal: 8,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    marginTop: 6,
    borderRadius: 5,
  },
  totalsText: {
    fontSize: 6.5,
    color: "#475569",
    marginLeft: 10,
  },
  totalsValue: {
    fontWeight: "bold",
    fontSize: 7.2,
    color: "#0f172a",
  },
  signatureRow: {
    marginTop: 22,
    marginBottom: 6,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 10,
  },
  signatureBox: {
    width: 140,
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
    fontSize: 6,
    color: "#64748b",
    marginTop: 1,
  },
  emptyState: {
    padding: 12,
    textAlign: "center",
    color: "#64748b",
    fontSize: 7,
  },
});

function formatDate(dateStr, pattern = "DD MMM YYYY") {
  if (!dateStr) return "-";
  const parsed = dayjs(dateStr);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function parseNumber(value) {
  if (value === null || value === undefined || value === "") return 0;
  const cleaned = String(value).replace(/,/g, "").trim();
  const num = Number(cleaned);
  return isNaN(num) ? 0 : num;
}

function formatMoney(value) {
  return `${Number(value || 0).toLocaleString()}`;
}

const RESULT_LABELS = {
  pending: "Pending",
  fully_pass: "Fully Pass",
  partial_pass: "Partial Pass",
  pass_with_deduct: "Pass with Deduct",
  pass_with_reject: "Pass with Reject",
  // legacy values
  passed: "Passed",
  partial: "Partial",
  failed: "Failed",
  waived: "Waived",
};

function formatResultLabel(res) {
  const key = String(res || "pending").toLowerCase();
  return RESULT_LABELS[key] || key.replace(/_/g, " ");
}

function getResultColors(res) {
  switch (String(res || "").toLowerCase()) {
    case "passed":
    case "fully_pass":
      return { bg: "#dcfce7", border: "#86efac", text: "#166534" };
    case "pass_with_deduct":
      return { bg: "#e0f2fe", border: "#7dd3fc", text: "#075985" };
    case "pass_with_reject":
      return { bg: "#ffedd5", border: "#fdba74", text: "#9a3412" };
    case "failed":
      return { bg: "#fee2e2", border: "#fca5a5", text: "#b91c1c" };
    default:
      return { bg: "#fef3c7", border: "#fde68a", text: "#b45309" };
  }
}

// Labels a deduction entry: `source` first, then amount-matching against the
// param's own values (legacy records), then percentage => Moisture.
const DEDUCTION_SOURCE_LABEL = {
  packaging: "Package",
  moisture: "Moisture",
  fungus: "Fungus",
};

function labelDeduction(entry, param) {
  if (entry?.source && DEDUCTION_SOURCE_LABEL[entry.source]) {
    return DEDUCTION_SOURCE_LABEL[entry.source];
  }
  const amount =
    entry?.deductionType === "percentage"
      ? entry?.deductionQtyPercentage
      : entry?.deductionQtyFlat;
  const amountNum =
    amount !== null && typeof amount !== "undefined" && amount !== "" ? Number(amount) : null;
  const candidates = [
    { label: "Package", value: param?.packagesWeight },
    { label: "Fungus", value: param?.fungus },
    { label: "Moisture", value: param?.moisture },
  ];
  if (amountNum !== null && Number.isFinite(amountNum)) {
    const match = candidates.find((cd) => {
      const cv =
        cd.value !== null && typeof cd.value !== "undefined" && cd.value !== "" ? Number(cd.value) : null;
      return cv !== null && Number.isFinite(cv) && Math.abs(cv - amountNum) < 0.005;
    });
    if (match) return match.label;
  }
  if (entry?.deductionType === "percentage") return "Moisture";
  return "Deduction";
}

// Extract parameters specifically from chunk log or fallback to inspection details
function extractChunkMetrics(chunk = {}, parentDetails = [], baseQty = 0) {
  const params = Array.isArray(chunk?.parameterResults) && chunk.parameterResults.length > 0
    ? chunk.parameterResults
    : parentDetails;

  const moistureParam = params.find((p) => p?.moisture != null) || {};
  const sampleQty = parseNumber(
    chunk?.sampleQty ?? chunk?.sample_qty ?? moistureParam?.sampleQty ?? 0
  );
  const packagesQty = parseNumber(moistureParam?.packagesQty);
  const packagesWeight = parseNumber(moistureParam?.packagesWeight);
  const moisture = moistureParam?.moisture != null ? `${moistureParam.moisture}%` : "-";

  const fungusParam = params.find((p) => String(p?.parameterName).toLowerCase() === "fungus" || p?.fungus != null) || {};
  const fungus = fungusParam?.actualValue != null ? `${fungusParam.actualValue}` : fungusParam?.fungus != null ? `${fungusParam.fungus}` : "-";

  const deductions = moistureParam?.deductions || [];
  let totalDeductQty = 0;
  let deductBreakdown = [];

  if (Array.isArray(deductions) && deductions.length > 0) {
    deductions.forEach((d) => {
      if (d.deductionType === "flat" && d.deductionQtyFlat) {
        const val = parseNumber(d.deductionQtyFlat);
        totalDeductQty += val;
        deductBreakdown.push(`${labelDeduction(d, moistureParam)}: ${val} (flat)`);
      } else if (d.deductionType === "percentage" && d.deductionQtyPercentage) {
        // Percentage is applied to the chunk's passed qty; show the resulting
        // qty in brackets and include it in the total.
        const pct = parseNumber(d.deductionQtyPercentage);
        const pctQty = Math.round(((parseNumber(baseQty) * pct) / 100) * 100) / 100;
        totalDeductQty += pctQty;
        deductBreakdown.push(
          `${labelDeduction(d, moistureParam)}: ${d.deductionQtyPercentage}% (${pctQty})`,
        );
      }
    });
  }

  return {
    sampleQty: sampleQty || "-",
    packagesQty: packagesQty || "-",
    packagesWeight: packagesWeight ? `${packagesWeight} Kg` : "-",
    moisture,
    fungus,
    totalDeductQty: totalDeductQty ? `${Math.round(totalDeductQty * 100) / 100}` : "-",
    deductSummary: deductBreakdown.length ? deductBreakdown.join(", ") : "—",
    deductLines: deductBreakdown,
  };
}

// Transform incoming parent QC records into distinct chunk row records
function flattenQcChunks(qcList = []) {
  const rows = [];

  qcList.forEach((qcItem) => {
    const chunkLogs = Array.isArray(qcItem?.chunkLogs) ? qcItem.chunkLogs : [];

    if (chunkLogs.length > 0) {
      chunkLogs.forEach((chunk) => {
        rows.push({
          ...qcItem,
          isChunk: true,
          chunkId: chunk.id,
          challanNo: chunk.challanNo || qcItem.challanNo || "-",
          challanQty: chunk.challanQty ?? qcItem.challanQty ?? null,
          lotNo: chunk.lotNo || qcItem.lotNo || "-",
          batchNo: chunk.batchNo || qcItem.batchNo || "-",
          passedQtyDelta: parseNumber(chunk.passedQtyDelta),
          passedQtyTotal: parseNumber(chunk.passedQtyTotal),
          failedQtyDelta: parseNumber(chunk.failedQtyDelta),
          failedQtyTotal: parseNumber(chunk.failedQtyTotal),
          recordedAt: chunk.recordedAt || chunk.created_at,
          chunkMetrics: extractChunkMetrics(
            chunk,
            qcItem?.details || [],
            parseNumber(chunk.passedQtyDelta),
          ),
        });
      });
    } else {
      // Single row fallback if chunkLogs is empty
      rows.push({
        ...qcItem,
        isChunk: false,
        challanQty: qcItem?.challanQty ?? null,
        passedQtyDelta: parseNumber(qcItem?.passedQty),
        passedQtyTotal: parseNumber(qcItem?.passedQty),
        failedQtyDelta: parseNumber(qcItem?.failedQty),
        failedQtyTotal: parseNumber(qcItem?.failedQty),
        chunkMetrics: extractChunkMetrics({}, qcItem?.details || [], parseNumber(qcItem?.passedQty)),
      });
    }
  });

  return rows;
}

function paginateItems(items = [], firstPageSize = 8, nextPageSize = 14) {
  if (!items.length) return [[]];
  const pages = [];
  let index = 0;
  let pageSize = firstPageSize;

  while (index < items.length) {
    pages.push(items.slice(index, index + pageSize));
    index += pageSize;
    pageSize = nextPageSize;
  }
  return pages;
}

function QcInspectionSinglePrint({
  sourceRecord = {},
  printRecord = {},
  data = [],
  orientation = "landscape",
  showPrice = true,
}) {
  const poGroupItems =
    !Array.isArray(sourceRecord) && Array.isArray(sourceRecord?.items) && sourceRecord.items.length
      ? sourceRecord.items
      : null;

  const rawList = poGroupItems
    ? poGroupItems
    : Array.isArray(data) && data.length
    ? data
    : Array.isArray(sourceRecord)
    ? sourceRecord
    : [sourceRecord?.id ? sourceRecord : {}];

  const qcList = rawList
    .map((item) => item?.data || item)
    .slice()
    .sort((a, b) => String(a?.inspectionNo || "").localeCompare(String(b?.inspectionNo || "")));

  const primaryRecord = qcList[0] || {};
  const poGroup = !Array.isArray(sourceRecord) && sourceRecord?.items ? sourceRecord : null;
  const vendorName =
    poGroup?.vendorName ||
    primaryRecord?.purchaseOrder?.vendor?.display_name ||
    primaryRecord?.purchaseOrder?.vendor?.legal_name ||
    primaryRecord?.vendorName ||
    (primaryRecord?.purchaseOrder?.vendorId ? `Vendor #${primaryRecord.purchaseOrder.vendorId}` : "-");

  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";

  // Flatten QC Chunk Rows
  const chunkRows = flattenQcChunks(qcList);

  // Aggregates
  const totalReceived = qcList.reduce((acc, curr) => acc + parseNumber(curr?.receivedQty), 0);
  const totalInspected = qcList.reduce((acc, curr) => acc + parseNumber(curr?.inspectedQty), 0);
  const totalPassed = qcList.reduce((acc, curr) => acc + parseNumber(curr?.passedQty), 0);
  const totalFailed = qcList.reduce((acc, curr) => acc + parseNumber(curr?.failedQty), 0);
  const totalEstimatedCost = qcList.reduce((acc, curr) => acc + parseNumber(curr?.totalPrice || curr?.amount), 0);

  const summaryCards = [
    {
      top: { label: "PO REFERENCE", value: poGroup?.poRef || primaryRecord?.poRef || "-" },
      bottom: { label: "GRN REFERENCE", value: primaryRecord?.grnRef || "-" },
    },
    {
      top: { label: "VENDOR", value: vendorName },
      bottom: { label: "TARGET SECTOR", value: poGroup?.sectorName || primaryRecord?.sectorName || "-" },
    },
    {
      top: { label: "INSPECTION DATE", value: formatDate(primaryRecord?.inspectedAt, "DD-MMM-YYYY hh:mm A") },
      bottom: { label: "TOTAL CHUNKS LOGGED", value: String(chunkRows.length) },
    },
  ];

  // Table Columns aligned with the Chunk View
const columnDefs = [
    { label: "SL", width: 0.3 },
    { label: "QC Code", width: 0.8 },
    { label: "Product", width: 0.9 },
    { label: "Challan / Qty", width: 0.8 },
    { label: "Lot / Batch", width: 0.95 },
    { label: "Passed / Challan Qty", width: 0.9, alignRight: true },
    { label: "Failed / Challan Qty", width: 0.8, alignRight: true },
    { label: "Package Qty / Wt", width: 0.8, alignRight: true },
    { label: "Moisture / Fungus", width: 0.8 },
    { label: "Deductions", width: 1.1 },
    ...(showPrice ? [{ label: "Est. Amount", width: 0.6, alignRight: true }] : []),
    { label: "Result", width: 0.95 },
  ];

  const pages = paginateItems(chunkRows, 7, 12);

  return (
    <Document>
      {pages.map((pageItems, pageIndex) => {
        const isFirstPage = pageIndex === 0;
        const isLastPage = pageIndex === pages.length - 1;

        return (
          <Page key={`qc-po-page-${pageIndex}`} size="A4" orientation={pageOrientation} style={styles.page}>
            {/* Header */}
            {isFirstPage && (
              <>
                <View style={styles.headerRow}>
                  <View style={styles.logoBox}>
                    {logo ? (
                      <Image src={logo} style={styles.logoImage} />
                    ) : (
                      <Text style={{ fontSize: 7, color: "#94a3b8" }}>SCM LOGO</Text>
                    )}
                  </View>
                  <View style={styles.companyWrap}>
                    <Text style={styles.companyName}>
                      {primaryRecord?.companyName || primaryRecord?.company?.nameEn || "Supply Chain"}
                    </Text>
                    <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
                    <Text style={styles.companyMeta}>
                      Mobile: 01705463375, 01735-011700, 01763-542551 | Tel: 02-9356947
                    </Text>
                  </View>
                  <View style={styles.barcodePanel}>
                    <FakeBarcode
                      value={printRecord?.barcodeValue || printRecord?.verificationCode || poGroup?.poRef || primaryRecord?.poRef || "PO-QC-VERIFY"}
                      w={130}
                      h={14}
                    />
                    <View style={styles.signerList}>
                      <Text style={styles.signerLine}>Inspector: {primaryRecord?.inspectorName || "-"}</Text>
                      <Text style={styles.signerLine}>Approver: {primaryRecord?.approverName || "-"}</Text>
                    </View>
                  </View>
                </View>

                {/* Title */}
                <View style={styles.reportTitleBanner}>
                  <Text style={styles.reportTitleText}>PO Consolidated Quality Control Inspection Report</Text>
                </View>

                {/* Summary Cards */}
                <View style={styles.gridInfoBlock}>
                  {summaryCards.map((card, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.summaryCard,
                        idx === summaryCards.length - 1 ? styles.summaryCardLast : null,
                      ]}
                    >
                      <View style={styles.cardMetricBlock}>
                        <Text style={styles.infoLabel}>{card.top.label}</Text>
                        <Text style={styles.infoValue} numberOfLines={1}>
                          {card.top.value}
                        </Text>
                      </View>
                      <View style={styles.cardMetricBlockLast}>
                        <Text style={styles.infoLabel}>{card.bottom.label}</Text>
                        <Text style={styles.infoValue} numberOfLines={1}>
                          {card.bottom.value}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>

                {/* Created At / Updated At */}
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    marginBottom: 8,
                  }}
                >
                  {printTimestampEntries(primaryRecord).map((entry) => (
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
              </>
            )}

            {/* Chunk Rows Table */}
            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {columnDefs.map((col, idx) => (
                  <View
                    key={col.label}
                    style={[
                      styles.headerCell,
                      { flex: col.width },
                      idx === columnDefs.length - 1 ? styles.headerCellLast : null,
                    ]}
                  >
                    <Text style={col.alignRight ? styles.headerCellTextRight : styles.headerCellText}>
                      {col.label}
                    </Text>
                  </View>
                ))}
              </View>

              {pageItems.length ? (
                pageItems.map((item, idx) => {
                  const globalIdx = pageIndex * 7 + idx + 1;
                  const colors = getResultColors(item?.result);
                  const m = item.chunkMetrics;

                  return (
                    <View key={item?.chunkId || idx} style={[styles.itemRow, idx % 2 === 1 ? styles.itemRowAlt : null]}>
                      {/* SL */}
                      <View style={[styles.itemCell, { flex: columnDefs[0].width }]}>
                        <Text style={styles.itemText}>{globalIdx}</Text>
                      </View>
                      {/* QC Code */}
                      <View style={[styles.itemCell, { flex: columnDefs[1].width }]}>
                        <Text style={styles.itemTextBold}>{item?.inspectionNo || "-"}</Text>
                      </View>
                      {/* Product */}
                      <View style={[styles.itemCell, { flex: columnDefs[2].width }]}>
                        <Text style={styles.itemTextBold}>{item?.productName || "Unknown Product"}</Text>
                      </View>
                      {/* Challan */}
                      {/* Challan & Sample Qty */}
                        <View style={[styles.itemCell, { flex: columnDefs[3].width }]}>
                          <Text style={styles.itemText}>{item?.challanNo || "-"}</Text>
                          <Text style={{ fontSize: 5.8, color: "#64748b", marginTop: 1 }}>
                            Qty: {item?.challanQty ?? "-"}
                          </Text>
                        </View>
                      {/* Lot / Batch */}
                      <View style={[styles.itemCell, { flex: columnDefs[4].width }]}>
                        <Text style={{ fontSize: 5.8, color: "#2563eb" }}>L: {item?.lotNo || "-"}</Text>
                        <Text style={{ fontSize: 5.8, color: "#64748b", marginTop: 1 }}>B: {item?.batchNo || "-"}</Text>
                      </View>
                      {/* Passed Delta / Total */}
                      <View style={[styles.itemCell, { flex: columnDefs[5].width }]}>
                        <Text style={[styles.itemTextRight, { color: "#166534", fontWeight: "bold" }]}>
                          +{item?.passedQtyDelta}
                        </Text>
                        <Text style={[styles.itemTextRight, { color: "#64748b" }]}>
                          / {item?.challanQty ?? "-"}
                        </Text>
                      </View>
                      {/* Failed Delta / Total */}
                      <View style={[styles.itemCell, { flex: columnDefs[6].width }]}>
                        <Text style={[styles.itemTextRight, { color: "#b91c1c", fontWeight: "bold" }]}>
                          +{item?.failedQtyDelta}
                        </Text>
                        <Text style={[styles.itemTextRight, { color: "#64748b" }]}>
                          / {item?.challanQty ?? "-"}
                        </Text>
                      </View>
                      {/* Pkg Qty / Wt */}
                      <View style={[styles.itemCell, { flex: columnDefs[7].width }]}>
                        <Text style={styles.itemTextRight}>Pkg Qty: {m.packagesQty}</Text>
                        <Text style={[styles.itemTextRight, { color: "#64748b" }]}>Pkg Wt: {m.packagesWeight}</Text>
                      </View>
                      {/* Moist / Fungus */}
                      <View style={[styles.itemCell, { flex: columnDefs[8].width }]}>
                        <Text style={styles.itemText}>Moisture: {m.moisture}</Text>
                        <Text style={[styles.itemText, { color: "#64748b" }]}>Fungus: {m.fungus}</Text>
                      </View>
                      {/* Deductions */}
                      <View style={[styles.itemCell, { flex: columnDefs[9].width }]}>
                        <Text style={styles.itemTextBold}>Total: {m.totalDeductQty}</Text>
                        {m.deductLines.length > 0 ? (
                          m.deductLines.map((line, di) => (
                            <Text key={di} style={{ fontSize: 5.5, color: "#b91c1c" }}>{line}</Text>
                          ))
                        ) : (
                          <Text style={{ fontSize: 5.5, color: "#b91c1c" }}>—</Text>
                        )}
                      </View>
                      {/* Optional Est. Amount */}
                      {showPrice ? (
                        <View style={[styles.itemCell, { flex: columnDefs[10].width }]}>
                          <Text style={styles.itemTextRight}>{formatMoney(item?.totalPrice || item?.amount || 0)}</Text>
                        </View>
                      ) : null}
                      {/* Result */}
                      <View style={[styles.itemCell, { flex: columnDefs[columnDefs.length - 1].width }, styles.itemCellLast]}>
                        <View style={[styles.pillBadge, { backgroundColor: colors.bg, borderColor: colors.border, maxWidth: "100%" }]}>
                          <Text style={[styles.pillText, { color: colors.text }]}>{formatResultLabel(item?.result)}</Text>
                        </View>
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No QC chunk logs found for this Purchase Order.</Text>
              )}
            </View>

            {/* Totals & Signatures */}
            {isLastPage && (
              <>
                <View style={styles.totalsBar}>
                  <Text style={styles.totalsText}>
                    Total Received: <Text style={styles.totalsValue}>{totalReceived}</Text>
                  </Text>
                  <Text style={styles.totalsText}>
                    Total Inspected: <Text style={styles.totalsValue}>{totalInspected}</Text>
                  </Text>
                  <Text style={styles.totalsText}>
                    Total Passed: <Text style={[styles.totalsValue, { color: "#166534" }]}>{totalPassed}</Text>
                  </Text>
                  <Text style={styles.totalsText}>
                    Total Failed: <Text style={[styles.totalsValue, { color: "#b91c1c" }]}>{totalFailed}</Text>
                  </Text>
                  {showPrice && totalEstimatedCost > 0 ? (
                    <Text style={styles.totalsText}>
                      Total Est. Cost: <Text style={styles.totalsValue}>{formatMoney(totalEstimatedCost)}</Text>
                    </Text>
                  ) : null}
                </View>

                <View style={styles.signatureRow}>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Inspected By</Text>
                    <Text style={styles.signatureSubText}>{primaryRecord?.inspectorName || "Inspector Signature"}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>QC Department Head</Text>
                    <Text style={styles.signatureSubText}>Authorized Signatory</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Approved By</Text>
                    <Text style={styles.signatureSubText}>{primaryRecord?.approverName || "Management Approval"}</Text>
                  </View>
                </View>
              </>
            )}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM purchase order aggregated quality control inspection report"
            />
          </Page>
        );
      })}
    </Document>
  );
}

export default QcInspectionSinglePrint;