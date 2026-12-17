import React from "react";
import {
  Image,
  Document,
  Page,
  Text,
  View,
  StyleSheet,
} from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { printTimestampEntries } from "@/components/printing/printTimestamps";
import logo from "../../assets/images/logo/scm-logo.png";

const styles = StyleSheet.create({
  page: {
    paddingTop: 20,
    paddingBottom: 30,
    paddingHorizontal: 20,
    fontSize: 8.5,
    fontFamily: "NotoSansBengali",
    color: "#03010e",
    backgroundColor: "#ffffff",
  },
  headerBand: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  logoContainer: {
    width: 48,
    height: 48,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  logo: {
    width: 48,
    height: 48,
    objectFit: "contain",
  },
  fallbackText: {
    fontSize: 8,
    fontWeight: "bold",
    color: "#64748b",
  },
  companyInfoWrap: {
    flex: 1,
    paddingHorizontal: 8,
  },
  barcodeCol: {
    width: 128,
    alignItems: "flex-end",
    flexShrink: 0,
  },
  companyName: {
    fontSize: 14,
    fontWeight: "bold",
    textAlign: "center",
  },
  companyMeta: {
    marginTop: 2,
    fontSize: 7.5,
    color: "#03010e",
    textAlign: "center",
  },
  reportHeader: {
    marginTop: 6,
    marginBottom: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  reportTitleWrap: {
    flex: 1,
  },
  reportTitle: {
    fontSize: 15,
    fontWeight: "bold",
    textAlign: "center",
  },
  statusPanel: {
    width: 160,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#f8fafc",
    alignItems: "center",
  },
  summaryLabel: {
    fontSize: 6.8,
    color: "#64748b",
    textTransform: "uppercase",
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 3,
  },
  pillText: {
    fontSize: 7,
    fontWeight: "bold",
  },
  summaryWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#f8fafc",
    marginBottom: 10,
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
    paddingVertical: 6,
    minHeight: 58,
  },
  summaryValue: {
    marginTop: 2,
    fontSize: 8,
    fontWeight: "bold",
    color: "#0f172a",
  },
  cardTitle: {
    fontSize: 6.6,
    fontWeight: "bold",
    color: "#1d4ed8",
    textTransform: "uppercase",
    marginBottom: 3,
  },
  cardRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginTop: 2,
  },
  cardRowLabel: {
    fontSize: 6.6,
    color: "#64748b",
    flexShrink: 1,
  },
  cardRowValue: {
    fontSize: 7.2,
    fontWeight: "bold",
    color: "#0f172a",
    textAlign: "right",
    marginLeft: 4,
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
    paddingVertical: 6,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  noteCellLast: {
    borderRightWidth: 0,
  },
  noteValue: {
    marginTop: 2,
    fontSize: 7.2,
    color: "#334155",
    lineHeight: 1.3,
  },
  sectionTitle: {
    fontSize: 9,
    fontWeight: "bold",
    color: "#0f172a",
    marginBottom: 5,
    marginTop: 2,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#0f172a",
  },
  headerCell: {
    paddingHorizontal: 6,
    paddingVertical: 7,
    borderRightWidth: 1,
    borderRightColor: "#334155",
    justifyContent: "center",
  },
  headerCellLast: {
    borderRightWidth: 0,
  },
  headerCellText: {
    fontSize: 7.2,
    fontWeight: "bold",
    color: "#ffffff",
  },
  entryRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  entryRowAlt: {
    backgroundColor: "#f8fafc",
  },
  cell: {
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
    justifyContent: "center",
  },
  cellLast: {
    borderRightWidth: 0,
  },
  itemIdentityText: {
    fontSize: 7.5,
    fontWeight: "bold",
    color: "#03010e",
  },
  bodySubText: {
    marginTop: 2,
    fontSize: 6.8,
    color: "#64748b",
  },
  itemTextRight: {
    fontSize: 7.2,
    color: "#03010e",
    textAlign: "right",
  },
  costWrap: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#f8fafc",
  },
  costGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  costCell: {
    width: "25%",
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  totalsBar: {
    marginTop: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#f8fafc",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  totalsAmount: {
    fontSize: 10.5,
    fontWeight: "bold",
  },
  signatureRow: {
    marginTop: 25,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  signatureBox: {
    width: 175,
    alignItems: "center",
  },
  signatureLine: {
    width: "100%",
    borderTopWidth: 1,
    borderTopColor: "#03010e",
    marginBottom: 5,
  },
  signatureText: {
    fontSize: 8,
    fontWeight: "bold",
  },
  signatureSubText: {
    fontSize: 7,
    color: "#64748b",
  },
  emptyState: {
    paddingVertical: 20,
    textAlign: "center",
    color: "#64748b",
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

const columnWidths = [2.2, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.8];

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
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
  return text
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "completed":
    case "closed":
      return { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" };
    case "in_progress":
    case "released":
    case "materials_allocated":
      return { backgroundColor: "#dbeafe", borderColor: "#93c5fd", color: "#1d4ed8" };
    case "on_hold":
      return { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309" };
    case "cancelled":
      return { backgroundColor: "#fee2e2", borderColor: "#fca5a5", color: "#b91c1c" };
    default:
      return { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" };
  }
}

function getWorkOrder(printRecord = null, data = []) {
  const sourceRecord = data?.[0] || null;
  const snapshotRecord = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotRecord) return sourceRecord;
  if (!sourceRecord) return snapshotRecord;

  return {
    ...sourceRecord,
    ...snapshotRecord,
  };
}

function getItems(workOrder = null) {
  return Array.isArray(workOrder?.items) ? workOrder.items : [];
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
    item?.product?.productName || item?.productName || "-",
    canViewSecretName,
  );
  const productCode = item?.product?.productId || item?.product?.id || item?.productId || "";
  return productCode ? `${productName} (#${productCode})` : productName;
}

export default function WorkOrderPrint({
  data = [],
  printRecord = null,
  config = null,
  orientation = "landscape",
  canViewSecretName: canViewSecretNameProp = null,
}) {
  // Passed via the print config (same pattern as config?.canViewPrice) or as a prop.
  const canViewSecretName = Boolean(canViewSecretNameProp ?? config?.canViewSecretName);
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const workOrder = getWorkOrder(printRecord, data);

  const companyName = config?.companyName || "Supply Chain";
  const workOrderCode =
    workOrder?.workOrderNo ||
    workOrder?.code ||
    printRecord?.documentNumber ||
    printRecord?.verificationCode ||
    "WO-PREVIEW";

  // Material lines print alphabetically (same default as the screens), by the name as printed.
  const items = [...getItems(workOrder)].sort((a, b) => {
    const nameOf = (item) =>
      buildProductDisplayName(item?.product, item?.product?.productName || item?.productName || "-", canViewSecretName);
    return nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true, sensitivity: "base" });
  });
  const statusPalette = getStatusPalette(workOrder?.status);

  const plannedQty = Number(workOrder?.plannedQty || 0);
  const completedQty = Number(workOrder?.completedQty || 0);
  const rejectedQty = Number(workOrder?.rejectedQty || 0);
  const scrapQty = Number(workOrder?.scrapQty || 0);
  const totalMaterialCost = items.reduce((sum, item) => sum + Number(item?.totalCost || 0), 0);

  const preparedBy = workOrder?.createdByName || workOrder?.creator?.name || printRecord?.createdBy?.name || "N/A";
  const supervisorBy = workOrder?.supervisorName || workOrder?.supervisor?.name || "N/A";
  const approvedBy = workOrder?.approvedByName || workOrder?.approver?.name || printRecord?.approvedBy?.name || "N/A";

  // Sector Flow: collapse Production + Destination into one line, and only
  // spell out an arrow when they actually differ — avoids the redundant
  // "Destination Sector: Same as production sector" line.
  const productionSectorName = workOrder?.sectorName || workOrder?.sector?.name || "-";
  const destinationSectorRaw = workOrder?.destinationSectorName || workOrder?.destinationSector?.name || "";
  const sectorFlowValue =
    !destinationSectorRaw || destinationSectorRaw === productionSectorName
      ? productionSectorName
      : `${productionSectorName} -> ${destinationSectorRaw}`;

  // Planned/Actual start+end collapsed into one range each instead of 4 cells.
  const plannedRangeValue = `${formatDate(workOrder?.plannedStartDate)} - ${formatDate(workOrder?.plannedEndDate)}`;
  const actualRangeValue = `${formatDate(workOrder?.actualStartDate)} - ${formatDate(workOrder?.actualEndDate)}`;

  // Per-unit cost of the output: what the BOM says it should cost per unit,
  // vs. the product's current running (market/base) price per unit.
  const bomUnitCost = plannedQty ? Number(workOrder?.totalEstimatedCost || 0) / plannedQty : 0;
  const outputRunningUnitCost = Number(
    workOrder?.product?.basePrice ?? workOrder?.outputProduct?.basePrice ?? 0,
  );

  const summaryCards = [
    {
      title: "Order Info",
      rows: [
        { label: "BOM Reference", value: workOrder?.bomCode || workOrder?.bom?.bomNo || "-" },
        {
          label: "Output Product",
          value: buildProductDisplayName(
            workOrder?.product,
            workOrder?.productName || workOrder?.product?.productName || "-",
            canViewSecretName,
          ),
        },
        { label: "Priority", value: humanize(workOrder?.priority) },
      ],
    },
    {
      title: "Sector & Timeline",
      rows: [
        { label: "Sector Flow", value: sectorFlowValue },
        { label: "Planned", value: plannedRangeValue },
        { label: "Actual", value: actualRangeValue },
      ],
    },
    {
      title: "Quantities",
      rows: [
        { label: "Planned", value: `${plannedQty.toLocaleString()} ${workOrder?.uom || ""}`.trim() },
        { label: "Completed", value: `${completedQty.toLocaleString()} ${workOrder?.uom || ""}`.trim() },
        { label: "Rejected", value: `${rejectedQty.toLocaleString()} ${workOrder?.uom || ""}`.trim() },
        { label: "Scrap", value: `${scrapQty.toLocaleString()} ${workOrder?.uom || ""}`.trim() },
      ],
    },
    {
      title: "Unit Economics",
      rows: [
        { label: "BOM Unit Cost", value: formatMoney(bomUnitCost) },
        { label: "Running Unit Cost", value: formatMoney(outputRunningUnitCost) },
      ],
    },
    {
      title: "Sign-off",
      rows: [
        { label: "Created By", value: preparedBy },
        { label: "Approved By", value: approvedBy },
      ],
    },
  ];

  const costCards = [
    {
      title: "Material Cost",
      rows: [
        { label: "Estimated", value: formatMoney(workOrder?.estimatedMaterialCost) },
        { label: "Actual", value: formatMoney(workOrder?.actualMaterialCost) },
      ],
    },
    {
      title: "Labor Cost",
      rows: [
        { label: "Estimated", value: formatMoney(workOrder?.estimatedLaborCost) },
        { label: "Actual", value: formatMoney(workOrder?.actualLaborCost) },
      ],
    },
    {
      title: "Overhead Cost",
      rows: [
        { label: "Estimated", value: formatMoney(workOrder?.estimatedOverheadCost) },
        { label: "Actual", value: formatMoney(workOrder?.actualOverheadCost) },
      ],
    },
    {
      title: "Total Cost",
      rows: [
        { label: "Estimated", value: formatMoney(workOrder?.totalEstimatedCost) },
        { label: "Actual", value: formatMoney(workOrder?.totalActualCost) },
      ],
    },
  ];

  return (
    <Document>
      <Page size="A4" orientation={pageOrientation} style={styles.page} wrap>
        {/* Header Section */}
        <View style={styles.headerBand}>
          <View style={styles.logoContainer}>
            {logo ? (
              <Image src={logo} style={styles.logo} />
            ) : (
              <Text style={styles.fallbackText}>SCM LOGO</Text>
            )}
          </View>
          <View style={styles.companyInfoWrap}>
            <Text style={styles.companyName}>{companyName}</Text>
            <Text style={styles.companyMeta}>
              OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.
            </Text>
            <Text style={styles.companyMeta}>
              Mobile: 01705463375, 01735-011700, 01763-542551 (Office), 02-9356947
            </Text>
          </View>
          <View style={styles.barcodeCol}>
            <FakeBarcode
              value={printRecord?.barcodeValue || printRecord?.verificationCode || workOrderCode}
              w={120}
              h={14}
              align="right"
              codeFontSize={6}
              codeLetterSpacing={0.25}
              codeMaxWidth={120}
              wrap={false}
            />
          </View>
        </View>

        {/* Report Title & Status */}
        <View style={styles.reportHeader}>
          <View style={styles.reportTitleWrap}>
            <Text style={styles.reportTitle}>Work Order ({workOrderCode})</Text>
          </View>
          <View style={styles.statusPanel}>
            <Text style={styles.summaryLabel}>STATUS</Text>
            <View style={[styles.pill, statusPalette]}>
              <Text style={[styles.pillText, { color: statusPalette.color }]}>
                {humanize(workOrder?.status || "DRAFT")}
              </Text>
            </View>
          </View>
        </View>

        {/* Key Information Summary Grid */}
        {workOrder ? (
          <View style={styles.summaryWrap}>
            <View style={styles.summaryGrid}>
              {summaryCards.map((card) => (
                <View key={card.title} style={styles.summaryCell}>
                  <Text style={styles.cardTitle}>{card.title}</Text>
                  {card.rows.map((row) => (
                    <View key={row.label} style={styles.cardRow}>
                      <Text style={styles.cardRowLabel}>{row.label}</Text>
                      <Text style={styles.cardRowValue}>{row.value || "-"}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>

            {(workOrder?.instructions || workOrder?.remarks) && (
              <View style={styles.noteRow}>
                <View style={styles.noteCell}>
                  <Text style={styles.summaryLabel}>Instructions</Text>
                  <Text style={styles.noteValue}>{workOrder?.instructions || "-"}</Text>
                </View>
                <View style={[styles.noteCell, styles.noteCellLast]}>
                  <Text style={styles.summaryLabel}>Remarks</Text>
                  <Text style={styles.noteValue}>{workOrder?.remarks || "-"}</Text>
                </View>
              </View>
            )}
          </View>
        ) : null}

        {/* Created / Updated timestamps (date + time) */}
        <View style={styles.timestampStrip} wrap={false}>
          {printTimestampEntries(workOrder).map((entry) => (
            <Text key={entry.label} style={styles.timestampText}>
              <Text style={styles.timestampLabel}>{entry.label}: </Text>
              {entry.value}
            </Text>
          ))}
        </View>

        {/* Material Lines Section */}
        <Text style={styles.sectionTitle}>Material Lines</Text>
        <View style={styles.tableHeader} fixed>
          {[
            "Material",
            "Required",
            "Allocated",
            "Issued",
            "Consumed",
            "Returned",
            "BOM Unit",
            "BOM Total",
            "Run Unit",
            "Run Total",
            "Status",
          ].map((label, index) => (
            <View
              key={label}
              style={[
                styles.headerCell,
                { flex: columnWidths[index] },
                index === columnWidths.length - 1 ? styles.headerCellLast : null,
              ]}
            >
              <Text style={styles.headerCellText}>{label}</Text>
            </View>
          ))}
        </View>

        <View>
          {items.length ? (
            items.map((item, index) => {
              const unitName = item?.uom || item?.uomName || item?.product?.unit?.name || "";
              const runningUnitCost = Number(item?.product?.basePrice || 0);
              const requiredQty = Number(item?.requiredQty || 0);

              return (
                <View
                  key={item?.id || `item-${index}`}
                  style={[styles.entryRow, index % 2 === 1 ? styles.entryRowAlt : null]}
                  wrap={false}
                >
                  <View style={[styles.cell, { flex: columnWidths[0] }]}>
                    <Text style={styles.itemIdentityText}>{buildMaterialIdentity(item, canViewSecretName)}</Text>
                    {item?.remarks ? (
                      <Text style={styles.bodySubText}>{item.remarks}</Text>
                    ) : null}
                  </View>
                  <View style={[styles.cell, { flex: columnWidths[1] }]}>
                    <Text style={styles.itemTextRight}>{`${Number(item?.requiredQty || 0).toLocaleString()} ${unitName}`.trim()}</Text>
                  </View>
                  <View style={[styles.cell, { flex: columnWidths[2] }]}>
                    <Text style={styles.itemTextRight}>{`${Number(item?.allocatedQty || 0).toLocaleString()} ${unitName}`.trim()}</Text>
                  </View>
                  <View style={[styles.cell, { flex: columnWidths[3] }]}>
                    <Text style={styles.itemTextRight}>{`${Number(item?.issuedQty || 0).toLocaleString()} ${unitName}`.trim()}</Text>
                  </View>
                  <View style={[styles.cell, { flex: columnWidths[4] }]}>
                    <Text style={styles.itemTextRight}>{`${Number(item?.consumedQty || 0).toLocaleString()} ${unitName}`.trim()}</Text>
                  </View>
                  <View style={[styles.cell, { flex: columnWidths[5] }]}>
                    <Text style={styles.itemTextRight}>{`${Number(item?.returnedQty || 0).toLocaleString()} ${unitName}`.trim()}</Text>
                  </View>
                  <View style={[styles.cell, { flex: columnWidths[6] }]}>
                    <Text style={styles.itemTextRight}>{formatMoney(item?.unitCost || 0)}</Text>
                  </View>
                  <View style={[styles.cell, { flex: columnWidths[7] }]}>
                    <Text style={styles.itemTextRight}>{formatMoney(item?.totalCost || 0)}</Text>
                  </View>
                  <View style={[styles.cell, { flex: columnWidths[8] }]}>
                    <Text style={[styles.itemTextRight, { color: "#166534" }]}>{formatMoney(runningUnitCost)}</Text>
                  </View>
                  <View style={[styles.cell, { flex: columnWidths[9] }]}>
                    <Text style={[styles.itemTextRight, { color: "#166534" }]}>{formatMoney(runningUnitCost * requiredQty)}</Text>
                  </View>
                  <View style={[styles.cell, { flex: columnWidths[10] }, styles.cellLast]}>
                    <Text style={[styles.bodySubText, { fontWeight: "bold" }]}>{humanize(item?.status)}</Text>
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={styles.emptyState}>No material lines available for this work order.</Text>
          )}
        </View>

        {/* Cost Breakdown */}
        {workOrder && (
          <View style={styles.costWrap}>
            <View style={styles.costGrid}>
              {costCards.map((card) => (
                <View key={card.title} style={styles.costCell}>
                  <Text style={styles.cardTitle}>{card.title}</Text>
                  {card.rows.map((row) => (
                    <View key={row.label} style={styles.cardRow}>
                      <Text style={styles.cardRowLabel}>{row.label}</Text>
                      <Text style={styles.cardRowValue}>{row.value}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Totals & Signatures */}
        {workOrder && (
          <>
            <View style={styles.totalsBar}>
              <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                Total Material Lines: {items.length}
              </Text>
              <Text style={styles.totalsAmount}>Total Material Cost: {formatMoney(totalMaterialCost)}</Text>
              <Text style={styles.totalsAmount}>Total Actual Cost: {formatMoney(workOrder?.totalActualCost || 0)}</Text>
            </View>

            <View style={styles.signatureRow}>
              <View style={styles.signatureBox}>
                <View style={styles.signatureLine} />
                <Text style={styles.signatureText}>Prepared By</Text>
                <Text style={styles.signatureSubText}>{preparedBy}</Text>
              </View>
              <View style={styles.signatureBox}>
                <View style={styles.signatureLine} />
                <Text style={styles.signatureText}>Supervisor</Text>
                <Text style={styles.signatureSubText}>{supervisorBy}</Text>
              </View>
              <View style={styles.signatureBox}>
                <View style={styles.signatureLine} />
                <Text style={styles.signatureText}>Approved By</Text>
                <Text style={styles.signatureSubText}>{approvedBy}</Text>
              </View>
            </View>
          </>
        )}

        <PdfPrintAuditFooter
          printRecord={printRecord}
          leftText="SCM work order verification report with production, destination-sector, and material-line detail"
        />
      </Page>
    </Document>
  );
}