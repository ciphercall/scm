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
    fontSize: 12,
    fontWeight: "bold",
    textAlign: "center",
  },
  /* Single-row summary wrapper */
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
  chunkHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#eef2ff",
    borderTopWidth: 1,
    borderTopColor: "#cbd5e1",
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  chunkHeaderText: {
    fontSize: 6.5,
    fontWeight: "bold",
    color: "#3730a3",
  },
  chunkHeaderSubText: {
    fontSize: 6,
    color: "#4338ca",
    marginLeft: 6,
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
  batchLabel: {
    fontSize: 5.2,
    color: "#94a3b8",
    textTransform: "uppercase",
  },
  batchValue: {
    fontSize: 6.3,
    color: "#334155",
    marginBottom: 2,
  },
  itemTextRight: {
    fontSize: 6.8,
    color: "#334155",
    textAlign: "right",
  },
  itemStatus: {
    fontSize: 6.3,
    color: "#0f172a",
    textTransform: "uppercase",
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

function parseNumber(value) {
  if (value === null || value === undefined || value === "") return 0;
  const cleaned = String(value).replace(/,/g, "").trim();
  const num = Number(cleaned);
  return isNaN(num) ? 0 : num;
}

function formatMoney(value) {
  const num = parseNumber(value);
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getNetAcceptedQty(item = {}) {
  const receivedQty = parseNumber(item?.receivedQty ?? item?.received_qty);
  const rejectedQty = parseNumber(item?.rejectedQty ?? item?.rejected_qty);
  return Math.max(receivedQty - rejectedQty, 0);
}

// Items belonging to a cancelled GRN chunk often come through without an
// explicit acceptedQty (the backend never finalized it), even though the
// item still carries receivedQty/rejectedQty. Fall back to the net
// calculation so cancelled-chunk quantities still show up instead of
// silently rendering as 0.
function getItemAcceptedQty(item = {}) {
  const raw = item?.acceptedQty ?? item?.accepted_qty;
  if (raw !== null && typeof raw !== "undefined" && raw !== "") {
    return parseNumber(raw);
  }
  return getNetAcceptedQty(item);
}

// Challan qty comes from the QC chunk log (what the vendor's challan says).
// Some chunks have no challan qty recorded (0/null) — fall back to the
// item's receivedQty so the column never shows a misleading 0.
function getChallanQty(group = {}, item = {}) {
  const challan = parseNumber(group?.challanQty);
  const itemsInGroup = Array.isArray(group?.items) ? group.items.length : 0;
  if (challan > 0 && itemsInGroup <= 1) return challan;
  return parseNumber(item?.receivedQty ?? item?.received_qty);
}

function getAcceptedAmount(item = {}) {
  const netAcceptedQty = getNetAcceptedQty(item);
  const unitPrice = parseNumber(item?.unitPrice ?? item?.unit_price);
  return netAcceptedQty * unitPrice;
}

function formatQty(value) {
  return parseNumber(value).toLocaleString();
}

// New auto-derived QC results shown in the Status column. Legacy results keep
// showing the GRN item's own status.
const QC_RESULT_STATUS_LABELS = {
  fully_pass: "Fully Pass",
  partial_pass: "Partial Pass",
  pass_with_deduct: "Pass with Deduct",
  pass_with_reject: "Pass with Reject",
};

function qcResultStatusLabel(result) {
  return QC_RESULT_STATUS_LABELS[String(result || "").toLowerCase()] || null;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

const DEDUCTION_SOURCE_LABEL = {
  packaging: "Package",
  moisture: "Moisture",
  fungus: "Fungus",
};

// Labels a deduction entry by checking the `source` field first (authoritative
// when present), then falls back to amount-matching against the detail's own
// moisture/fungus/packagesWeight values for legacy records saved before
// `source` was persisted.
function labelDeductionReason(entry, detail) {
  if (entry?.source && DEDUCTION_SOURCE_LABEL[entry.source]) {
    return DEDUCTION_SOURCE_LABEL[entry.source];
  }
  const amount =
    entry?.deductionType === "percentage" ? entry?.deductionQtyPercentage : entry?.deductionQtyFlat;
  const amountNum =
    amount !== null && typeof amount !== "undefined" && amount !== "" ? Number(amount) : null;

  const candidates = [
    { label: "Package", value: detail?.packagesWeight },
    { label: "Fungus", value: detail?.fungus },
    { label: "Moisture", value: detail?.moisture },
  ];

  if (amountNum !== null && Number.isFinite(amountNum)) {
    const match = candidates.find((c) => {
      const cv = c.value !== null && typeof c.value !== "undefined" && c.value !== "" ? Number(c.value) : null;
      return cv !== null && Number.isFinite(cv) && Math.abs(cv - amountNum) < 0.005;
    });
    if (match) return match.label;
  }

  // Percentage deductions with no exact value match are conventionally the
  // moisture-excess charge — it's the only percentage-based reading here.
  if (entry?.deductionType === "percentage") return "Moisture";

  return detail?.parameterName || detail?.name || "Deduction";
}

// Packaging (qty/weight) is recorded per raw-material line, not per
// parameter, so every detail row on the same QC chunk carries the same
// values — just take the first non-empty one.
function summarizePackaging(details = []) {
  let packagesQty = null;
  let packagesWeight = null;

  for (const detail of details || []) {
    if (packagesQty === null && detail?.packagesQty !== "" && detail?.packagesQty != null) {
      packagesQty = detail.packagesQty;
    }
    if (packagesWeight === null && detail?.packagesWeight !== "" && detail?.packagesWeight != null) {
      packagesWeight = detail.packagesWeight;
    }
  }

  return { packagesQty, packagesWeight };
}

// Read-only "10 pcs" / "1 kg" values for the split Pkg Qty / Pkg Wt columns.
function formatPackagesQtyText(details = []) {
  const { packagesQty } = summarizePackaging(details);
  return packagesQty !== null && packagesQty !== "" ? `${packagesQty} pcs` : "-";
}

function formatPackagesWeightText(details = []) {
  const { packagesWeight } = summarizePackaging(details);
  return packagesWeight !== null && packagesWeight !== "" ? `${packagesWeight} kg` : "-";
}

// One line per deduction (not comma-joined) so a plain copy/paste keeps each
// value distinct instead of landing as one jumbled string in a single cell.
function formatDeductionsList(details = []) {
  const entries = [];

  (details || []).forEach((detail) => {
    const list = Array.isArray(detail?.deductions) ? detail.deductions : [];
    list.forEach((d) => {
      const flat = d?.deductionQtyFlat;
      const pct = d?.deductionQtyPercentage;
      const hasFlat = flat !== null && typeof flat !== "undefined" && flat !== "";
      const hasPct = pct !== null && typeof pct !== "undefined" && pct !== "";
      if (!hasFlat && !hasPct) return;

      const label = labelDeductionReason(d, detail);
      entries.push(hasPct ? `${label}: ${pct}%` : `${label}: ${flat} kg`);
    });
  });

  return entries.length ? entries : ["-"];
}

function getGrn(printRecord = null, data = []) {
  const sourceGrn = data?.[0] || null;
  const snapshotGrn = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotGrn) return sourceGrn;
  if (!sourceGrn) return snapshotGrn;

  return {
    ...sourceGrn,
    ...snapshotGrn,
    company: {
      ...(sourceGrn?.company || {}),
      ...(snapshotGrn?.company || {}),
      image: snapshotGrn?.company?.image || sourceGrn?.company?.image || null,
    },
  };
}

function getQcChallanPairs(grn = {}) {
  const pairs = [];
  const seen = new Set();

  const push = (qcRef, challanNo) => {
    const hasQc = Boolean(qcRef);
    const hasChallan = Boolean(challanNo);
    if (!hasQc && !hasChallan) return;

    const key = `${qcRef || ""}|${challanNo || ""}`;
    if (seen.has(key)) return;
    seen.add(key);

    pairs.push({
      qcRef: hasQc ? qcRef : "—",
      challanNo: hasChallan ? challanNo : "—",
    });
  };

  const topQc =
    grn?.qcChunkLog?.inspection?.inspectionNo ||
    grn?.qcChunkLog?.qcInspectionNo ||
    grn?.qcChunkLog?.qcReference ||
    grn?.qcReference;
  const topChallan =
    grn?.qcChunkLog?.challanNo ||
    grn?.qcChunkLog?.challan_no ||
    grn?.challanNo ||
    grn?.challan_no;
  push(topQc, topChallan);

  (grn?.chunks || []).forEach((chunk) => {
    const chunkQc =
      chunk?.qcChunkLog?.inspection?.inspectionNo ||
      chunk?.qcChunkLog?.qcInspectionNo ||
      chunk?.qcChunkLog?.qcReference ||
      chunk?.qcReference;
    const chunkChallan =
      chunk?.qcChunkLog?.challanNo ||
      chunk?.qcChunkLog?.challan_no ||
      chunk?.challanNo ||
      chunk?.challan_no;
    push(chunkQc, chunkChallan);
  });

  return pairs;
}

function getItemGroups(grn = null) {
  if (!grn) return [];
  const chunks = Array.isArray(grn?.chunks) ? grn.chunks : [];

  if (chunks.length) {
    return chunks.map((chunk, index) => {
      const qcRef =
        chunk?.qcChunkLog?.inspection?.inspectionNo ||
        chunk?.qcChunkLog?.qcInspectionNo ||
        chunk?.qcChunkLog?.qcReference ||
        chunk?.qcReference;
      const challanNo =
        chunk?.qcChunkLog?.challanNo ||
        chunk?.qcChunkLog?.challan_no ||
        chunk?.challanNo ||
        chunk?.challan_no;

      const metaParts = [
        qcRef ? `QC Ref: ${qcRef}` : null,
        challanNo ? `Challan ID: ${challanNo}` : null,
        `Date: ${formatDate(chunk?.grnDate)}`,
        chunk?.status ? humanize(chunk.status) : null,
      ].filter(Boolean);

      return {
        chunkLabel: chunk?.grnNo || chunk?.code || `Chunk ${index + 1}`,
        chunkMeta: metaParts.join(" | "),
        status: chunk?.status || "",
        qcResult: chunk?.qcResult || chunk?.qcChunkLog?.inspection?.result || null,
        items: Array.isArray(chunk?.items) ? chunk.items : [],
        qcDetails: chunk?.qcChunkLog?.parameterResults || [],
        challanQty: chunk?.qcChunkLog?.challanQty ?? chunk?.qcChunkLog?.challan_qty ?? null,
      };
    });
  }

  if (Array.isArray(grn?.items) && grn.items.length) {
    return [
      {
        chunkLabel: grn?.grnNo || grn?.code || "Items",
        chunkMeta: null,
        qcResult: grn?.qcResult || grn?.qcChunkLog?.inspection?.result || null,
        items: grn.items,
        qcDetails: grn?.qcChunkLog?.parameterResults || [],
        challanQty: grn?.qcChunkLog?.challanQty ?? grn?.qcChunkLog?.challan_qty ?? null,
      },
    ];
  }

  return [];
}

function buildProductIdentity(item = {}) {
  const categoryName = item?.product?.categoryName || item?.categoryName || "-";
  const productName = item?.productName || item?.product?.productName || "-";
  const productCode = item?.product?.productId || item?.product?.id || item?.productId || "-";

  return `${productName} (${productCode}) — ${categoryName}`;
}

// Each value is stacked under its own small label so long batch/lot numbers
// never run into the neighbouring Pkg Qty column.
function buildBatchLotLines(item = {}) {
  const lines = [];
  if (item?.batchNo) lines.push({ label: "Batch", value: item.batchNo });
  if (item?.lotNo) lines.push({ label: "Lot", value: item.lotNo });
  if (item?.expiryDate) lines.push({ label: "Exp", value: formatDate(item.expiryDate) });
  return lines;
}



export default function GrnSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
  showPrice = true, // Price columns are permission-gated — caller must explicitly pass showPrice={canReadPrice}; default is hidden.
}) {
  const grn = getGrn(printRecord, data);
  const grnCode = grn?.grnNo || printRecord?.documentNumber || printRecord?.verificationCode || "GRN-PREVIEW";
  const companyName = grn?.companyName || grn?.company?.nameEn || config?.companyName || "Supply Chain";
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";

const rawItemGroups = getItemGroups(grn);

// Cancelled GRN chunks should not appear in the print at all — filter them
// out up front so nothing downstream (table rows, totals, QC/Challan
// summary) picks them up.
const itemGroups = rawItemGroups.filter(
  (group) => String(group?.status || "").toLowerCase() !== "cancelled"
);

// Only COMPLETED GRN chunks should be included in total value
const completedItemGroups = itemGroups.filter(
  (group) => String(group?.status || "").toLowerCase() === "completed"
);

const completedItems = completedItemGroups.flatMap(
  (group) => Array.isArray(group?.items) ? group.items : []
);

const totalAmount = completedItems.reduce(
  (sum, item) => sum + getAcceptedAmount(item),
  0
);

const unloadBill = parseNumber(
  grn?.unloadBill ??
  grn?.totalUnloadBill ??
  grn?.unloadingCharge ??
  0
);

const subtotalWithUnload = totalAmount + unloadBill;

// Received/Accepted/Rejected quantities reflect physical goods movement and
// should include every non-cancelled chunk (not just completed ones), unlike
// the financial totals above. Sum across the already-filtered itemGroups
// rather than trusting the backend's grn-level aggregate, which didn't
// exclude cancelled-chunk quantities consistently. Fall back to that
// aggregate only if no item lines are present (e.g. a snapshot/preview
// without item detail loaded).
const allItems = itemGroups.flatMap((group) => Array.isArray(group?.items) ? group.items : []);
// "Received" = challan qty (from the QC chunk log), per chunk.
const totalReceivedQty = allItems.length
  ? itemGroups.reduce(
      (sum, group) =>
        sum + (Array.isArray(group?.items) ? group.items : []).reduce(
          (s2, item) => s2 + getChallanQty(group, item),
          0
        ),
      0
    )
  : Number(grn?.totalReceivedQty ?? grn?.totals?.received ?? 0);
const totalAcceptedQty = allItems.length
  ? allItems.reduce((sum, item) => sum + getItemAcceptedQty(item), 0)
  : Number(grn?.totalAcceptedQty ?? grn?.totals?.accepted ?? 0);
const totalRejectedQty = allItems.length
  ? allItems.reduce((sum, item) => sum + parseNumber(item?.rejectedQty ?? item?.rejected_qty), 0)
  : Number(grn?.totalRejectedQty ?? grn?.totals?.rejected ?? 0);
const totalItemCount = completedItems.length;

  // Build QC Ref / Challan ID pairs from the parent GRN and every
  // non-cancelled chunk.
  const nonCancelledChunks = (grn?.chunks || []).filter(
    (c) => String(c?.status || "").toLowerCase() !== "cancelled"
  );
  const qcChallanPairs = getQcChallanPairs({ ...grn, chunks: nonCancelledChunks });
  const qcChallanPairText = qcChallanPairs.length
    ? qcChallanPairs.map((p) => `${p.qcRef} / ${p.challanNo}`).join(", ")
    : "—";

  // Summary grid: 4 standard paired cards + 1 full-height QC/Challan pair card.
  const summaryCards = [
    {
      top: { label: "PO NO", value: grn?.poRef || grn?.purchaseOrder?.poNo || "-" },
      bottom: { label: "REQUIRES QC", value: grn?.requiresQc ? "Yes" : "No" },
    },
    {
      top: { label: "VENDOR", value: grn?.vendorName || grn?.vendor?.display_name || "-" },
      bottom: { label: "SECTOR", value: grn?.sectorName || grn?.sector?.name || "-" },
    },
    {
      top: { label: "COMPANY", value: grn?.companyName || grn?.company?.name || "-" },
      bottom: { label: "GRN DATE", value: formatDate(grn?.grnDate) },
    },
    {
      full: true,
      label: "QC Ref / Challan ID",
      value: qcChallanPairText,
    },
    {
      top: { label: "UNLOAD BILL", value: showPrice ? formatMoney(unloadBill) : "-" },
      bottom: { label: "STATUS", value: humanize(grn?.status) },
    },
    {
      top: { label: "RECEIVED BY", value: grn?.receivedByUser?.name || grn?.receivedBy?.name || "-" },
      bottom: { label: "STATUS", value: humanize(grn?.status) },
    },
  ];

  // Dynamically update columns based on price permission
  const columns = [
    { label: "SL", width: 0.45 },
    { label: "Product", width: showPrice ? 1.95 : 2.65 },
    { label: "Batch / Lot", width: showPrice ? 1.75 : 2.05 },
    { label: "Pkg Qty", width: 0.7 },
    { label: "Pkg Wt", width: 0.7 },
    { label: "Deductions", width: showPrice ? 1.3 : 1.6 },
    { label: "PO Qty", width: 0.85 },
    { label: "Challan Qty", width: 0.85 },
    { label: "GRN Qty", width: 0.85 },
    { label: "Rejected", width: 0.75 },
    ...(showPrice
      ? [
          { label: "Unit Price", width: 0.9 },
          { label: "Amount", width: 1.0 },
        ]
      : []),
    { label: "Status", width: 0.9 },
  ];

  if (!grn) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No GRN record was available for this preview.</Text>
        </Page>
      </Document>
    );
  }

  return (
    <Document>
      <Page size="A4" orientation={pageOrientation} style={styles.page} wrap>
        {/* Header Section */}
        <View style={styles.headerRow}>
          <View style={styles.logoBox}>
            {logo ? (
              <Image src={logo} style={styles.logoImage} />
            ) : (
              <Text style={{ fontSize: 7, color: "#94a3b8" }}>SCM LOGO</Text>
            )}
          </View>

          <View style={styles.companyWrap}>
            <Text style={styles.companyName}>{companyName}</Text>
            <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
            <Text style={styles.companyMeta}>
              Mobile: 01705463375, 01735-011700, 01763-542551 | Tel: 02-9356947
            </Text>
          </View>

          <View style={styles.barcodePanel}>
            <FakeBarcode
              value={printRecord?.barcodeValue || printRecord?.verificationCode || grnCode}
              w={140}
              h={14}
            />
            <View style={styles.signerList}>
              <Text style={styles.signerLine}>Received: {grn?.receivedByUser?.name || grn?.receivedBy?.name || "-"}</Text>
              <Text style={styles.signerLine}>Verified: {grn?.verifiedByUser?.name || grn?.verifiedBy?.name || "-"}</Text>
            </View>
          </View>
        </View>

        {/* Title */}
        <View style={styles.titleWrap}>
          <Text style={styles.titleText}>Goods Receipt Note ({grnCode})</Text>
        </View>

        {/* Summary Grid */}
        <View style={styles.summaryWrap}>
          <View style={styles.summaryGrid}>
            {summaryCards.map((card, idx) => (
              <View
                key={idx}
                style={[
                  styles.summaryCell,
                  idx === summaryCards.length - 1 ? styles.summaryCellLast : null,
                ]}
              >
                {card.full ? (
                  <View style={styles.cardBlock}>
                    <Text style={styles.summaryLabel}>{card.label}</Text>
                    <Text style={styles.summaryValue}>{card.value}</Text>
                  </View>
                ) : (
                  <>
                    <View style={styles.cardBlock}>
                      <Text style={styles.summaryLabel}>{card.top.label}</Text>
                      <Text style={styles.summaryValue} numberOfLines={1}>
                        {card.top.value}
                      </Text>
                    </View>
                    <View>
                      <Text style={styles.summaryLabel}>{card.bottom.label}</Text>
                      <Text style={styles.summaryValue} numberOfLines={1}>
                        {card.bottom.value}
                      </Text>
                    </View>
                  </>
                )}
              </View>
            ))}
          </View>

          {grn?.note ? (
            <View style={styles.noteRow}>
              <View style={styles.noteCell}>
                <Text style={styles.noteLabel}>Note</Text>
                <Text style={styles.noteValue}>{grn.note}</Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* Created At / Updated At */}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            marginBottom: 8,
          }}
        >
          {printTimestampEntries(grn).map((entry) => (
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

        {/* Table Section */}
        <View style={styles.tableWrap}>
          <View style={styles.tableHeader} minPresenceAhead={40}>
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

          {itemGroups.length ? (
            (() => {
              let itemCounter = 0;

              return itemGroups.map((group, gIdx) => (
                <React.Fragment key={group.chunkLabel || `group-${gIdx}`}>
                  <View style={styles.chunkHeaderRow} wrap={false}>
                    <Text style={styles.chunkHeaderText}>{group.chunkLabel}</Text>
                    {group.chunkMeta ? (
                      <Text style={styles.chunkHeaderSubText}>{group.chunkMeta}</Text>
                    ) : null}
                  </View>
                  {group.items.map((item, i) => {
                    itemCounter++;
                    const unitName = item?.uomName || item?.unit || "";

                    return (
                      <View
                        key={item?.id || `${item?.productId || "item"}-${gIdx}-${i}`}
                        style={[styles.itemRow, i % 2 === 1 ? styles.itemRowAlt : null]}
                        wrap={false}
                      >
                        {/* SL */}
                        <View style={[styles.itemCell, { flex: columns[0].width }]}>
                          <Text style={styles.itemText}>{itemCounter}</Text>
                        </View>

                        {/* Product */}
                        <View style={[styles.itemCell, { flex: columns[1].width }]}>
                          <Text style={styles.itemIdentityText}>{buildProductIdentity(item)}</Text>
                          <Text style={styles.itemSubText}>{item?.remarks || item?.rejectionReason || "No extra item notes."}</Text>
                        </View>

                        {/* Batch / Lot */}
                        <View style={[styles.itemCell, { flex: columns[2].width }]}>
                          {buildBatchLotLines(item).length ? (
                            buildBatchLotLines(item).map((line) => (
                              <View key={line.label}>
                                <Text style={styles.batchLabel}>{line.label}</Text>
                                <Text style={styles.batchValue}>{line.value}</Text>
                              </View>
                            ))
                          ) : (
                            <Text style={styles.itemText}>-</Text>
                          )}
                        </View>

                        {/* Pkg Qty */}
                        <View style={[styles.itemCell, { flex: columns[3].width }]}>
                          <Text style={styles.itemTextRight}>{formatPackagesQtyText(group.qcDetails)}</Text>
                        </View>

                        {/* Pkg Wt */}
                        <View style={[styles.itemCell, { flex: columns[4].width }]}>
                          <Text style={styles.itemTextRight}>{formatPackagesWeightText(group.qcDetails)}</Text>
                        </View>

                        {/* Deductions — read-only, sourced from this chunk's QC results.
                            Each entry gets its own line (not comma-joined) so a plain
                            copy/paste into Excel keeps them as distinct values. */}
                        <View style={[styles.itemCell, { flex: columns[5].width }]}>
                          {formatDeductionsList(group.qcDetails).map((line, li) => (
                            <Text key={li} style={styles.itemSubText}>{line}</Text>
                          ))}
                        </View>

                        {/* Quantities */}
                        <View style={[styles.itemCell, { flex: columns[6].width }]}>
                          <Text style={styles.itemTextRight}>{`${formatQty(item?.orderedQty)} ${unitName}`.trim()}</Text>
                        </View>
                        <View style={[styles.itemCell, { flex: columns[7].width }]}>
                          <Text style={styles.itemTextRight}>{`${formatQty(getChallanQty(group, item))} ${unitName}`.trim()}</Text>
                        </View>
                        <View style={[styles.itemCell, { flex: columns[8].width }]}>
                          <Text style={styles.itemTextRight}>{`${formatQty(getItemAcceptedQty(item))} ${unitName}`.trim()}</Text>
                        </View>
                        <View style={[styles.itemCell, { flex: columns[9].width }]}>
                          <Text style={styles.itemTextRight}>{`${formatQty(item?.rejectedQty)} ${unitName}`.trim()}</Text>
                        </View>

                        {/* Unit Price & Total (Permission-controlled) */}
                        {showPrice ? (
                          <>
                            <View style={[styles.itemCell, { flex: 0.9 }]}>
                              <Text style={styles.itemTextRight}>{formatMoney(item?.unitPrice || 0)}</Text>
                            </View>
                            <View style={[styles.itemCell, { flex: 1.0 }]}>
                              <Text style={styles.itemTextRight}>{formatMoney(getAcceptedAmount(item))}</Text>
                            </View>
                          </>
                        ) : null}

                        {/* Status */}
                        <View style={[styles.itemCell, { flex: columns[columns.length - 1].width }, styles.itemCellLast]}>
                          <Text style={styles.itemStatus}>
                            {qcResultStatusLabel(group?.qcResult) || humanize(item?.status)}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </React.Fragment>
              ));
            })()
          ) : (
            <Text style={styles.emptyState}>No received item lines were available for this GRN.</Text>
          )}
        </View>

        {/* Totals Bar */}
        <View style={styles.totalsBar}>
          <Text style={styles.totalsText}>
            Total Item: <Text style={styles.totalsValue}>{totalItemCount}</Text>
          </Text>
          <Text style={styles.totalsText}>
            Challan Qty: <Text style={styles.totalsValue}>{formatQty(totalReceivedQty)}</Text>
          </Text>
          <Text style={styles.totalsText}>
            GRN Qty: <Text style={styles.totalsValue}>{formatQty(totalAcceptedQty)}</Text>
          </Text>
          <Text style={styles.totalsText}>
            Rejected: <Text style={styles.totalsValue}>{formatQty(totalRejectedQty)}</Text>
          </Text>
         {showPrice ? (
                     <>
                       <Text style={styles.totalsText}>
                         Unload Bill: <Text style={styles.totalsValue}>{formatMoney(unloadBill)}</Text>
                       </Text>
                       <Text style={styles.totalsText}>
                         Total Value: <Text style={styles.totalsValue}>{formatMoney(subtotalWithUnload)}</Text>
                       </Text>
                     </>
                   ) : null}
        </View>

        <PdfPrintAuditFooter
          printRecord={printRecord}
          leftText="SCM goods receipt note (GRN) single-record verification report with line-item detail"
        />
      </Page>
    </Document>
  );
}