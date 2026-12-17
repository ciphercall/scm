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
    // Keep a reserved area for the fixed audit footer on every page.
    // Without this, the final material row can flow underneath the footer.
    paddingBottom: 68,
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
    width: 130,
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
    fontSize: 14,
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
    fontSize: 14,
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
    // Keep all summary fields in one horizontal row.
    flexWrap: "nowrap",
    alignItems: "stretch",
  },

  summaryCell: {
    flex: 1,
    minWidth: 0,
    borderRightWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 3,
    paddingVertical: 5,
    minHeight: 38,
    justifyContent: "center",
  },

  summaryCellLast: {
    borderRightWidth: 0,
  },

  summaryLabel: {
    fontSize: 4.5,
    color: "#64748b",
    textTransform: "uppercase",
  },

  summaryValue: {
    marginTop: 2,
    fontSize: 5.4,
    fontWeight: "bold",
    color: "#0f172a",
    lineHeight: 1.15,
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
  costWrap: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: "row",
    flexWrap: "nowrap",
    justifyContent: "space-between",
    alignItems: "center",
  },
  costEntry: {
    fontSize: 7.2,
    color: "#334155",
  },
  costEntryValue: {
    fontSize: 8.2,
    fontWeight: "bold",
    color: "#0f172a",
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

  auditFooter: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 10,
  },
});

// Column Ratios: SL (0.4), Item/Material (2.2), Qty (0.9), Scrap % (0.9), Qty w/ Scrap (1.0), BOM wise unit cost (0.85), BOM wise total cost (0.85), Running unit cost (0.85), Running total cost (0.85)
const columnWidths = [0.4, 2.2, 0.9, 0.9, 1.0, 0.85, 0.85, 0.85, 0.85];
const TABLE_HEADERS = [
  "SL",
  "Material Component",
  "Base Qty",
  "Scrap %",
  "Qty w/ Scrap",
  "BOM wise unit cost",
  "BOM wise total cost",
  "Running unit cost",
  "Running total cost",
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
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "active":
    case "approved":
      return { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" };
    case "draft":
    case "pending":
      return { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309" };
    case "inactive":
    case "archived":
      return { backgroundColor: "#fee2e2", borderColor: "#fca5a5", color: "#b91c1c" };
    default:
      return { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" };
  }
}

function getBom(printRecord = null, data = []) {
  const sourceRecord = data?.[0] || (data?.data ? data.data : null);
  const snapshotRecord = printRecord?.snapshot?.rows?.[0] || printRecord?.snapshot?.data || null;

  if (!snapshotRecord) return sourceRecord;
  if (!sourceRecord) return snapshotRecord;

  return {
    ...sourceRecord,
    ...snapshotRecord,
    items: Array.isArray(snapshotRecord?.items) && snapshotRecord.items.length
      ? snapshotRecord.items
      : sourceRecord?.items,
    product: {
      ...(sourceRecord?.product || {}),
      ...(snapshotRecord?.product || {}),
    },
    company: {
      ...(sourceRecord?.company || {}),
      ...(snapshotRecord?.company || {}),
      image: snapshotRecord?.company?.image || sourceRecord?.company?.image || null,
    },
  };
}

function getItems(bom = null) {
  return Array.isArray(bom?.items) ? bom.items : [];
}

// Secret-coded products print their secretCode. Users holding the secret-name
// view permission (passed in as canViewSecretName) additionally get the real
// product name, e.g. "Real Name [SecretCode]".
function buildProductDisplayName(product, fallbackName, canViewSecretName) {
  if (!product?.isSecretCode) {
    return fallbackName || product?.productName || "-";
  }
  const code = product?.secretCode || "Secret-coded product";
  const realName = product?.productName || fallbackName;
  return canViewSecretName && realName ? `${realName} [${code}]` : code;
}

function buildMaterialIdentity(item = {}, canViewSecretName = false) {
  const productName = buildProductDisplayName(
    item?.product,
    item?.product?.productName || item?.productName || item?.name || "-",
    canViewSecretName,
  );
  const productCode = item?.product?.productId || item?.productId || item?.product?.id;
  return productCode ? `${productName} (#${productCode})` : productName;
}

function buildMaterialMeta(item = {}) {
  const parts = [];
  if (item?.product?.productType) parts.push(`Type: ${item.product.productType}`);
  if (item?.product?.description) parts.push(item.product.description.replace(/\n/g, " | "));
  if (item?.remarks) parts.push(`Remarks: ${item.remarks}`);
  return parts.join(" | ");
}

function resolveViewMode(config, snapshot, propValue) {
  const mode = propValue || snapshot?.viewMode || config?.viewMode || "both";
  const lower = String(mode).toLowerCase();
  if (["summary", "components", "both"].includes(lower)) {
    return lower;
  }
  return "both";
}

function modeLabel(viewMode) {
  switch (viewMode) {
    case "summary":
      return "Summary View";
    case "components":
      return "Component Breakdown";
    default:
      return "Summary + Components";
  }
}

export default function BomSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
  viewMode = "both",
  canViewSecretName: canViewSecretNameProp = null,
}) {
  // Passed via the print config (same pattern as config?.canViewPrice) or as a prop.
  const canViewSecretName = Boolean(canViewSecretNameProp ?? config?.canViewSecretName);
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const effectiveViewMode = resolveViewMode(config, printRecord?.snapshot, viewMode);
  const showSummary = effectiveViewMode === "both" || effectiveViewMode === "summary";
  const showComponents = effectiveViewMode === "both" || effectiveViewMode === "components";

  const bom = getBom(printRecord, data);
  const bomLogo = logoSrc || bom?.company?.image || logo || null;
  const bomCode =
    bom?.bomNo ||
    bom?.code ||
    printRecord?.documentNumber ||
    printRecord?.verificationCode ||
    "BOM-PREVIEW";

  const companyName =
    bom?.company?.nameEn ||
    bom?.companyName ||
    config?.companyName ||
    "Supply Chain";

  // Material lines print alphabetically (same default as the BOM screens), by the name as printed.
  const items = showComponents
    ? [...getItems(bom)].sort((a, b) => {
        const nameOf = (item) =>
          buildProductDisplayName(
            item?.product,
            item?.product?.productName || item?.productName || item?.name || "-",
            canViewSecretName,
          );
        return nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true, sensitivity: "base" });
      })
    : [];
  const statusPalette = getStatusPalette(bom?.status);

  const preparedBy = bom?.createdByName || (bom?.createdBy ? `User #${bom.createdBy}` : "-");
  const approvedBy = bom?.approvedByName || (bom?.approvedBy ? `User #${bom.approvedBy}` : "-");
  const submittedBy = bom?.submittedByName || (bom?.submittedBy ? `User #${bom.submittedBy}` : "-");

  const totalMaterialCost = items.reduce(
    (sum, item) => sum + Number(item?.totalCost || 0),
    0
  );

  const summaryEntries = [
    { label: "BOM Name", value: bom?.name || "-" },
    { label: "BOM Category", value: bom?.bomCategory || "-" },
    { label: "BOM Type", value: humanize(bom?.bomType) },
    { label: "Version", value: bom?.version ? `v${bom.version}${bom?.isCurrentVersion ? " (Current)" : ""}` : "-" },
    {
      label: "Output Product",
      value: bom?.product?.productName || bom?.product?.isSecretCode
        ? `${buildProductDisplayName(bom.product, bom.product?.productName, canViewSecretName)} (${bom.product.productId})`
        : "-",
    },
    { label: "Output Qty", value: `${formatQty(bom?.outputQty)} ${bom?.outputUom || ""}`.trim() },
    { label: "Expected Yield", value: bom?.expectedYield ? `${bom.expectedYield}%` : "-" },
    { label: "Scrap Rate", value: bom?.scrapRate ? `${bom.scrapRate}%` : "0.00%" },
    { label: "Effective From", value: formatDate(bom?.effectiveFrom) },
    { label: "Effective To", value: formatDate(bom?.effectiveTo) },
    { label: "Approved Date", value: formatDate(bom?.approvedAt, "DD MMM YYYY, hh:mm A") },
    { label: "Created By", value: preparedBy },
    { label: "Submitted By", value: submittedBy },
    { label: "Approved By", value: approvedBy },
    { label: "Status", value: humanize(bom?.status) },
  ];

  const costEntries = [
    { label: "Material Cost", value: formatMoney(bom?.materialCost || totalMaterialCost) },
    { label: "Labor Cost", value: formatMoney(bom?.laborCost) },
    { label: "Overhead Cost", value: formatMoney(bom?.overheadCost) },
    { label: "Total Cost", value: formatMoney(bom?.totalCost || totalMaterialCost) },
  ];

  if (!bom) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No BOM record was available for this preview.</Text>
        </Page>
      </Document>
    );
  }

  return (
    <Document>
      <Page size="A4" orientation={pageOrientation} style={styles.page}>
        {/* Header — appears once, at the top of the first page only.
            react-pdf only repeats content marked `fixed`; leaving this
            unfixed means it naturally does NOT re-appear when the table
            overflows onto additional auto-generated pages. */}
        <View style={styles.headerRow}>
          <View style={styles.logoBox}>
            {bomLogo ? <Image src={bomLogo} style={styles.logoImage} /> : null}
          </View>

          <View style={styles.companyWrap}>
            <Text style={styles.companyName}>{companyName}</Text>
            <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
          </View>

          <View style={styles.barcodePanel}>
            <FakeBarcode
              value={printRecord?.barcodeValue || printRecord?.verificationCode || bomCode}
              w={150}
              h={16}
            />
            <View style={styles.signerList}>
              <Text style={styles.signerLine}>Prepared By: {preparedBy}</Text>
              <Text style={styles.signerLine}>Submitted By: {submittedBy}</Text>
              <Text style={styles.signerLine}>Approved By: {approvedBy}</Text>
            </View>
          </View>
        </View>

        {/* Document Title & Status */}
        <View style={styles.titleWrap}>
          <Text style={styles.titleText}>Bill of Materials ({bomCode})</Text>
          <View style={[styles.statusPill, statusPalette]}>
            <Text style={[styles.statusPillText, { color: statusPalette.color }]}>
              {humanize(bom?.status)}
            </Text>
          </View>
          <Text style={{ marginTop: 4, fontSize: 6.5, color: "#64748b" }}>
            {modeLabel(effectiveViewMode)}
          </Text>
        </View>

        {/* Summary Details */}
        {showSummary ? (
          <View style={styles.summaryWrap} wrap={false}>
            <View style={styles.summaryGrid}>
              {summaryEntries.map((entry, index) => (
                <View
                  key={entry.label}
                  style={[
                    styles.summaryCell,
                    index === summaryEntries.length - 1 ? styles.summaryCellLast : null,
                  ]}
                >
                  <Text style={styles.summaryLabel}>{entry.label}</Text>
                  <Text style={styles.summaryValue}>{entry.value || "-"}</Text>
                </View>
              ))}
            </View>

            {(bom?.description || bom?.remarks) ? (
              <View style={styles.noteRow}>
                <View style={styles.noteCell}>
                  <Text style={styles.noteLabel}>Description</Text>
                  <Text style={styles.noteValue}>{bom?.description || "-"}</Text>
                </View>
                <View style={[styles.noteCell, styles.noteCellLast]}>
                  <Text style={styles.noteLabel}>Remarks</Text>
                  <Text style={styles.noteValue}>{bom?.remarks || "-"}</Text>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Created / Updated timestamps (date + time) */}
        <View style={styles.timestampStrip} wrap={false}>
          {printTimestampEntries(bom).map((entry) => (
            <Text key={entry.label} style={styles.timestampText}>
              <Text style={styles.timestampLabel}>{entry.label}: </Text>
              {entry.value}
            </Text>
          ))}
        </View>

        {/* Material Lines Table — rows flow naturally onto as many pages as
            they actually need (react-pdf's built-in overflow), instead of a
            hardcoded per-page item count that either wastes space or spills
            awkwardly. The column header row is `fixed` so it repeats at the
            top of any continuation page for readability; the company
            header/logo/barcode above is NOT fixed, so it stays on page 1 only. */}
        {showComponents ? (
          <>
            <Text style={styles.sectionTitle}>Component Material Lines</Text>
            <View style={styles.tableWrap}>
              <View style={styles.tableHeader} fixed>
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

              {items.length ? (
                items.map((item, index) => {
                  const unitName = item?.uom || item?.product?.unit?.name || "";
                  const serialNo = index + 1;
                  const metaText = buildMaterialMeta(item);
                  const runningUnitCost = Number(item?.product?.basePrice || 0);
                  const quantityWithScrap = Number(item?.quantityWithScrap || item?.quantity || 0);

                  return (
                    <View
                      key={item?.id || `${item?.productId || "item"}-${index}`}
                      style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                      wrap={false}
                    >
                      {/* SL */}
                      <View style={[styles.itemCell, { flex: columnWidths[0] }]}>
                        <Text style={styles.itemText}>{serialNo}</Text>
                      </View>

                      {/* Component Name & Meta */}
                      <View style={[styles.itemCell, { flex: columnWidths[1] }]}>
                        <Text style={styles.itemIdentityText}>{buildMaterialIdentity(item, canViewSecretName)}</Text>
                        {metaText ? <Text style={styles.itemSubText}>{metaText}</Text> : null}
                      </View>

                      {/* Base Qty */}
                      <View style={[styles.itemCell, { flex: columnWidths[2] }]}>
                        <Text style={styles.itemTextRight}>
                          {`${formatQty(item?.quantity)} ${unitName}`.trim()}
                        </Text>
                      </View>

                      {/* Scrap % */}
                      <View style={[styles.itemCell, { flex: columnWidths[3] }]}>
                        <Text style={styles.itemTextRight}>
                          {item?.scrapPercent ? `${Number(item.scrapPercent).toFixed(2)}%` : "0.00%"}
                        </Text>
                      </View>

                      {/* Qty with Scrap */}
                      <View style={[styles.itemCell, { flex: columnWidths[4] }]}>
                        <Text style={styles.itemTextRight}>
                          {`${formatQty(item?.quantityWithScrap)} ${unitName}`.trim()}
                        </Text>
                      </View>

                      {/* BOM wise Unit Cost */}
                      <View style={[styles.itemCell, { flex: columnWidths[5] }]}>
                        <Text style={styles.itemTextRight}>{formatMoney(item?.unitCost)}</Text>
                      </View>

                      {/* BOM wise Total Cost */}
                      <View style={[styles.itemCell, { flex: columnWidths[6] }]}>
                        <Text style={styles.itemTextRight}>{formatMoney(item?.totalCost)}</Text>
                      </View>

                      {/* Running Unit Cost */}
                      <View style={[styles.itemCell, { flex: columnWidths[7] }]}>
                        <Text style={[styles.itemTextRight, { color: "#166534" }]}>{formatMoney(runningUnitCost)}</Text>
                      </View>

                      {/* Running Total Cost */}
                      <View style={[styles.itemCell, { flex: columnWidths[8] }, styles.itemCellLast]}>
                        <Text style={[styles.itemTextRight, { color: "#166534" }]}>{formatMoney(runningUnitCost * quantityWithScrap)}</Text>
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No component materials were available for this BOM.</Text>
              )}
            </View>
          </>
        ) : null}

        {/* Cost Summary — one line row, smaller font so all four entries fit
            without wrapping. Flows naturally after the table (same page if
            there's room, otherwise onto a fresh page). */}
        {showSummary ? (
          <>
            <View style={styles.costWrap} wrap={false}>
              {costEntries.map((entry) => (
                <Text key={entry.label} style={styles.costEntry}>
                  {entry.label}: <Text style={styles.costEntryValue}>{entry.value}</Text>
                </Text>
              ))}
            </View>

            <View style={styles.totalsBar} wrap={false}>
              <Text style={styles.totalsText}>
                Total Components: <Text style={styles.totalsValue}>{items.length}</Text>
              </Text>
              <Text style={styles.totalsText}>
                Total Material Cost: <Text style={styles.totalsValue}>{formatMoney(bom?.materialCost || totalMaterialCost)}</Text>
              </Text>
              <Text style={styles.totalsText}>
                Grand Total Cost: <Text style={styles.totalsValue}>{formatMoney(bom?.totalCost || totalMaterialCost)}</Text>
              </Text>
            </View>
          </>
        ) : null}

        {/* Audit Footer — fixed so it repeats at the same spot on every
            page, including auto-generated continuation pages. */}
        <View fixed style={styles.auditFooter}>
          <PdfPrintAuditFooter
            printRecord={printRecord}
            leftText="SCM bill of materials verification report with detailed material components, yield, and costing calculation"
          />
        </View>
      </Page>
    </Document>
  );
}