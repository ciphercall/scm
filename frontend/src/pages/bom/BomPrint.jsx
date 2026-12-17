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
  filterPanel: {
    width: 220,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#f8fafc",
  },
  summaryLabel: {
    fontSize: 6.8,
    color: "#64748b",
  },
  filterValue: {
    marginTop: 3,
    fontSize: 9,
    fontWeight: "bold",
    color: "#0f172a",
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#0f172a",
  },
  headerCell: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: "#334155",
  },
  headerCellLast: {
    borderRightWidth: 0,
  },
  headerCellText: {
    fontSize: 7.8,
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
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  cellLast: {
    borderRightWidth: 0,
  },
  entryCode: {
    fontSize: 10.5,
    fontWeight: "bold",
    color: "#03010e",
  },
  bodyText: {
    marginTop: 3,
    fontSize: 7.5,
    color: "#03010e",
  },
  bodySubText: {
    marginTop: 2,
    fontSize: 6.8,
    color: "#64748b",
  },
  boldValue: {
    fontWeight: "bold",
    color: "#0f172a",
  },
  pill: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 4,
  },
  pillText: {
    fontSize: 6.7,
    fontWeight: "bold",
  },
  costGrid: {
    marginTop: 2,
  },
  costRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 1,
  },
  totalValue: {
    marginTop: 4,
    fontSize: 10.5,
    fontWeight: "bold",
    color: "#03010e",
  },
  totalsBar: {
    marginTop: 12,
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
    fontSize: 11,
    fontWeight: "bold",
  },
  signatureRow: {
    marginTop: 30,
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
    paddingVertical: 30,
    textAlign: "center",
    color: "#64748b",
  },
  detailWrap: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#ffffff",
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  detailTitle: {
    fontSize: 8,
    fontWeight: "bold",
    color: "#0f172a",
    marginTop: 8,
    marginBottom: 4,
  },
  detailTableWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 4,
    overflow: "hidden",
  },
  detailTableHeader: {
    flexDirection: "row",
    backgroundColor: "#1e293b",
  },
  detailHeaderCell: {
    paddingHorizontal: 5,
    paddingVertical: 6,
    borderRightWidth: 1,
    borderRightColor: "#334155",
    justifyContent: "center",
  },
  detailHeaderCellLast: {
    borderRightWidth: 0,
  },
  detailHeaderText: {
    fontSize: 6.8,
    fontWeight: "bold",
    color: "#ffffff",
  },
  detailItemRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  detailItemRowAlt: {
    backgroundColor: "#f8fafc",
  },
  detailItemCell: {
    paddingHorizontal: 5,
    paddingVertical: 5,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
    justifyContent: "center",
  },
  detailItemCellLast: {
    borderRightWidth: 0,
  },
  detailItemText: {
    fontSize: 7,
    color: "#334155",
  },
  detailItemTextRight: {
    fontSize: 7,
    color: "#334155",
    textAlign: "right",
  },
  detailItemSubText: {
    fontSize: 6,
    color: "#64748b",
    marginTop: 1,
  },
});

// Landscape suits this report best (5 information-dense columns), but a
// live viewer toggle or a baked-in barcode snapshot can still override it.
const columnWidthsLandscape = [1.5, 1.5, 1.3, 1.1, 1.1];
const columnWidthsPortrait = [1.3, 1.3, 1.1, 0.9, 0.9];

const detailColumnWidths = [0.4, 2.2, 0.8, 0.7, 0.9, 0.9, 0.9, 0.9, 0.9];

const DETAIL_TABLE_HEADERS = [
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

function formatMoney(value) {
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

function getProductName(row = {}) {
  return row?.product?.productName || row?.productName || row?.name || "Unnamed Product";
}

function getProductCode(row = {}) {
  return row?.product?.productId || row?.productCode || "";
}

function getComponentCount(row = {}) {
  return Number(row?.componentCount ?? (Array.isArray(row?.items) ? row.items.length : 0));
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "active":
      return { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" };
    case "approved":
      return { backgroundColor: "#dbeafe", borderColor: "#93c5fd", color: "#1d4ed8" };
    case "pending_approval":
      return { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309" };
    case "inactive":
    case "deactivated":
      return { backgroundColor: "#fee2e2", borderColor: "#fca5a5", color: "#b91c1c" };
    default:
      return { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" };
  }
}

function formatFilters(filters = {}) {
  const entries = [];
  if (filters.search) entries.push(`Search: ${filters.search}`);
  if (filters.status) entries.push(`Status: ${filters.status}`);
  if (filters.bomCategory) entries.push(`Category: ${filters.bomCategory}`);
  return entries.join(" | ");
}

function BomPrint({
  data = [],
  printRecord = null,
  config = null,
  filters = {},
  orientation: orientationProp = null,
  expandedRowIds = [],
  visibleColumnLabels = null,
}) {
  const snapshot = printRecord?.snapshot || {};

  const orientation =
    String(
      orientationProp || snapshot?.orientation || config?.orientation || "landscape",
    ).toLowerCase() === "portrait"
      ? "portrait"
      : "landscape";

  const isLandscape = orientation === "landscape";
  const columnWidths = isLandscape ? columnWidthsLandscape : columnWidthsPortrait;

  const rows =
    Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;

  const withDetails = Boolean(snapshot?.withDetails);
  const expandedIdSource = withDetails
    ? rows.map((row) => String(row?.id))
    : expandedRowIds.length
      ? expandedRowIds
      : (snapshot?.expandedRowIds || []);
  const expandedIdSet = new Set(
    expandedIdSource.filter(Boolean).map((id) => String(id)),
  );

  const totalCostSum = rows.reduce((sum, row) => sum + Number(row?.totalCost || 0), 0);
  const totalComponentsCount = rows.reduce((sum, row) => sum + getComponentCount(row), 0);

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle || config?.reportTitle || "Bill of Materials (BOM) Summary Report";

  const preparedBy = printRecord?.createdBy?.name || rows[0]?.creator?.name || "N/A";
  const reviewedBy = printRecord?.submittedBy?.name || rows[0]?.submitter?.name || "N/A";
  const approvedBy = printRecord?.approvedBy?.name || rows[0]?.approver?.name || "N/A";

  // Priority: snapshot (baked into a generated barcode record, so the
  // filters used at generation time stay correct even if the live filter
  // bar changes afterward) > the live filters prop from the index page.
  const resolvedFilters = snapshot?.filters || snapshot?.searchParams || filters;
  const filtersLabel = formatFilters(resolvedFilters);

  return (
    <Document>
      <Page size="A4" orientation={orientation} style={styles.page} wrap>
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
          {printRecord?.verificationCode ? (
            <View style={styles.barcodeCol}>
              <FakeBarcode
                value={printRecord?.barcodeValue || printRecord?.verificationCode || "—"}
                w={120}
                h={14}
                align="right"
                codeFontSize={6}
                codeLetterSpacing={0.25}
                codeMaxWidth={120}
                wrap={false}
              />
            </View>
          ) : null}
        </View>

        <View style={styles.reportHeader}>
          <View style={styles.reportTitleWrap}>
            <Text style={styles.reportTitle}>{reportTitle}</Text>
          </View>

          <View style={styles.filterPanel}>
            <Text style={styles.summaryLabel}>FILTER APPLIED</Text>
            <Text style={styles.filterValue}>{filtersLabel || "None"}</Text>
          </View>
        </View>

        {/* Table */}
        <View style={styles.tableHeader} fixed>
          {[
            "BOM Snapshot",
            "Product / Output",
            "Costing",
            "Yield & Components",
            "Status & Revision",
          ].map((label, index) => (
            <View
              key={label}
              style={[
                styles.headerCell,
                { flex: columnWidths[index] },
                index === 4 ? styles.headerCellLast : null,
              ]}
            >
              <Text style={styles.headerCellText}>{label}</Text>
            </View>
          ))}
        </View>

        <View>
          {rows.length > 0 ? (
            rows.map((row, rowIndex) => {
              const statusPalette = getStatusPalette(row?.status);
              const absoluteIndex = rowIndex + 1;

              const isExpanded =
                expandedIdSet.size > 0 && expandedIdSet.has(String(row?.id));

              return (
                <React.Fragment key={row?.id ?? rowIndex}>
                  <View
                    style={[styles.entryRow, rowIndex % 2 === 1 ? styles.entryRowAlt : null]}
                    wrap={false}
                  >
                    {/* BOM Snapshot */}
                    <View style={[styles.cell, { flex: columnWidths[0] }]}>
                      <Text style={styles.entryCode}>
                        {absoluteIndex}. {row?.bomNo || row?.code || "-"}
                      </Text>
                      <Text style={styles.bodyText}>
                        {row?.name || "-"} • v{row?.version || "1.0"}
                      </Text>
                      {row?.bomCategory ? (
                        <Text style={styles.bodySubText}>{row.bomCategory}</Text>
                      ) : null}
                    </View>

                    {/* Product / Output */}
                    <View style={[styles.cell, { flex: columnWidths[1] }]}>
                      <Text style={[styles.boldValue, { fontSize: 8.5 }]}>
                        {getProductName(row)}
                      </Text>
                      <Text style={styles.bodySubText}>
                        {getProductCode(row) || "N/A"}
                      </Text>
                      <Text style={styles.bodyText}>
                        Output: {Number(row?.outputQty || 0)} {row?.outputUom || ""}
                      </Text>
                      <Text style={[styles.boldValue, { fontSize: 7.5 }]}>
                        Unit Cost: {Number(row?.perUnitCost || "-")} 
                      </Text>
                    </View>

                    {/* Costing */}
                    <View style={[styles.cell, { flex: columnWidths[2] }]}>
                      <View style={styles.costGrid}>
                        <View style={styles.costRow}>
                          <Text style={styles.bodySubText}>Material:</Text>
                          <Text style={styles.bodyText}>{formatMoney(row?.materialCost)}</Text>
                        </View>
                        <View style={styles.costRow}>
                          <Text style={styles.bodySubText}>Labor:</Text>
                          <Text style={styles.bodyText}>{formatMoney(row?.laborCost)}</Text>
                        </View>
                        <View style={styles.costRow}>
                          <Text style={styles.bodySubText}>Overhead:</Text>
                          <Text style={styles.bodyText}>{formatMoney(row?.overheadCost)}</Text>
                        </View>
                      </View>
                      <Text style={styles.totalValue}>{formatMoney(row?.totalCost)}</Text>
                    </View>

                    {/* Yield & Components */}
                    <View style={[styles.cell, { flex: columnWidths[3] }]}>
                      <Text style={styles.bodyText}>
                        {getComponentCount(row)} Component{getComponentCount(row) === 1 ? "" : "s"}
                      </Text>
                      <Text style={styles.bodySubText}>
                        Yield: {Number(row?.expectedYield ?? 0)}%
                      </Text>
                      <Text style={styles.bodySubText}>
                        Scrap: {Number(row?.scrapRate ?? 0)}%
                      </Text>
                    </View>

                    {/* Status & Revision */}
                    <View style={[styles.cell, { flex: columnWidths[4] }, styles.cellLast]}>
                      <View style={[styles.pill, { ...statusPalette, marginTop: 0 }]}>
                        <Text style={[styles.pillText, { color: statusPalette.color }]}>
                          {String(row?.status || "draft").replace(/_/g, " ").toUpperCase()}
                        </Text>
                      </View>
                      <Text style={styles.bodySubText}>
                        Eff: {formatDate(row?.effectiveFrom)}
                      </Text>
                      <Text style={styles.bodySubText}>
                        {row?.effectiveTo ? `To: ${formatDate(row.effectiveTo)}` : "Open-ended"}
                      </Text>
                      {printTimestampEntries(row).map((entry) => (
                        <Text key={entry.label} style={styles.bodySubText}>
                          {entry.label}: {entry.value}
                        </Text>
                      ))}
                    </View>
                  </View>

                  {isExpanded && Array.isArray(row.items) && row.items.length > 0 ? (
                    <View style={styles.detailWrap}>
                      <Text style={styles.detailTitle}>
                        Component Breakdown ({row.items.length})
                      </Text>
                      <View style={styles.detailTableWrap}>
                        <View style={styles.detailTableHeader}>
                          {DETAIL_TABLE_HEADERS.map((label, index) => (
                            <View
                              key={label}
                              style={[
                                styles.detailHeaderCell,
                                { flex: detailColumnWidths[index] },
                                index === DETAIL_TABLE_HEADERS.length - 1
                                  ? styles.detailHeaderCellLast
                                  : null,
                              ]}
                            >
                              <Text style={styles.detailHeaderText}>{label}</Text>
                            </View>
                          ))}
                        </View>
                        {row.items.map((item, itemIndex) => {
                          const productName =
                            item?.product?.productName ||
                            item?.productName ||
                            item?.name ||
                            "-";
                          const productCode =
                            item?.product?.productId ||
                            item?.productId ||
                            "";
                          const unitName =
                            item?.uom || item?.product?.unit?.name || "";
                          const runningUnitCost = Number(item?.product?.basePrice || 0);
                          const quantityWithScrap = Number(item?.quantityWithScrap || item?.quantity || 0);

                          return (
                            <View
                              key={item?.id || `${row.id}-${itemIndex}`}
                              style={[
                                styles.detailItemRow,
                                itemIndex % 2 === 1 ? styles.detailItemRowAlt : null,
                              ]}
                              wrap={false}
                            >
                              <View style={[styles.detailItemCell, { flex: detailColumnWidths[0] }]}>
                                <Text style={styles.detailItemText}>{itemIndex + 1}</Text>
                              </View>
                              <View style={[styles.detailItemCell, { flex: detailColumnWidths[1] }]}>
                                <Text style={styles.detailItemText}>
                                  {productCode
                                    ? `${productName} (#${productCode})`
                                    : productName}
                                </Text>
                                {item?.remarks ? (
                                  <Text style={styles.detailItemSubText}>
                                    {item.remarks}
                                  </Text>
                                ) : null}
                              </View>
                              <View style={[styles.detailItemCell, { flex: detailColumnWidths[2] }]}>
                                <Text style={styles.detailItemTextRight}>
                                  {`${formatQty(item?.quantity)} ${unitName}`.trim()}
                                </Text>
                              </View>
                              <View style={[styles.detailItemCell, { flex: detailColumnWidths[3] }]}>
                                <Text style={styles.detailItemTextRight}>
                                  {item?.scrapPercent
                                    ? `${Number(item.scrapPercent).toFixed(2)}%`
                                    : "0.00%"}
                                </Text>
                              </View>
                              <View style={[styles.detailItemCell, { flex: detailColumnWidths[4] }]}>
                                <Text style={styles.detailItemTextRight}>
                                  {`${formatQty(item?.quantityWithScrap)} ${unitName}`.trim()}
                                </Text>
                              </View>
                              <View style={[styles.detailItemCell, { flex: detailColumnWidths[5] }]}>
                                <Text style={styles.detailItemTextRight}>
                                  {formatMoney(item?.unitCost)}
                                </Text>
                              </View>
                              <View style={[styles.detailItemCell, { flex: detailColumnWidths[6] }]}>
                                <Text style={styles.detailItemTextRight}>
                                  {formatMoney(item?.totalCost)}
                                </Text>
                              </View>
                              <View style={[styles.detailItemCell, { flex: detailColumnWidths[7] }]}>
                                <Text style={[styles.detailItemTextRight, { color: "#166534" }]}>
                                  {formatMoney(runningUnitCost)}
                                </Text>
                              </View>
                              <View
                                style={[
                                  styles.detailItemCell,
                                  { flex: detailColumnWidths[8] },
                                  styles.detailItemCellLast,
                                ]}
                              >
                                <Text style={[styles.detailItemTextRight, { color: "#166534" }]}>
                                  {formatMoney(runningUnitCost * quantityWithScrap)}
                                </Text>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}
                </React.Fragment>
              );
            })
          ) : (
            <Text style={styles.emptyState}>No BOM records available.</Text>
          )}
        </View>

        {/* Footer Totals & Signatures */}
        {rows.length > 0 && (
          <>
            <View style={styles.totalsBar}>
              <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                Grand Totals ({rows.length} BOMs, {totalComponentsCount} Components)
              </Text>
              <Text style={styles.totalsAmount}>{formatMoney(totalCostSum)}</Text>
            </View>

            <View style={styles.signatureRow}>
              <View style={styles.signatureBox}>
                <View style={styles.signatureLine} />
                <Text style={styles.signatureText}>Production Manager</Text>
                <Text style={styles.signatureSubText}>Formulated By: {preparedBy}</Text>
              </View>
              <View style={styles.signatureBox}>
                <View style={styles.signatureLine} />
                <Text style={styles.signatureText}>Cost Accountant</Text>
                <Text style={styles.signatureSubText}>Valuation Verified By: {reviewedBy}</Text>
              </View>
              <View style={styles.signatureBox}>
                <View style={styles.signatureLine} />
                <Text style={styles.signatureText}>Managing Director</Text>
                <Text style={styles.signatureSubText}>Approved By: {approvedBy}</Text>
              </View>
            </View>
          </>
        )}

        <PdfPrintAuditFooter
          printRecord={printRecord}
          leftText="SCM bill of materials (BOM) verification report"
        />
      </Page>
    </Document>
  );
}

export default BomPrint;