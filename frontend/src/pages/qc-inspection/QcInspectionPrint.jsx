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
import resolvePrintOrientation from "@/components/printing/resolvePrintOrientation";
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
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: "#334155",
  },
  headerCellLast: {
    borderRightWidth: 0,
  },
  headerCellText: {
    fontSize: 7.5,
    fontWeight: "bold",
    color: "#ffffff",
  },
  qcRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  qcRowAlt: {
    backgroundColor: "#f8fafc",
  },
  cell: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  cellLast: {
    borderRightWidth: 0,
  },
  poRefText: {
    fontSize: 8,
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
  /* Multi-item Row Aligner Styles for Print */
  itemRow: {
    height: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#cbd5e1",
    paddingVertical: 2,
  },
  itemRowLast: {
    borderBottomWidth: 0,
  },
  itemLineCode: {
    fontSize: 6.5,
    fontWeight: "bold",
    color: "#4f46e5",
    flexShrink: 1,
    paddingRight: 4,
  },
  itemLineName: {
    fontSize: 7.3,
    fontWeight: "bold",
    color: "#0f172a",
    flex: 1,
    paddingRight: 4,
  },
  itemLineQty: {
    fontSize: 6.8,
    color: "#64748b",
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 1,
    flexShrink: 0,
  },
  pillText: {
    fontSize: 6.0,
    fontWeight: "bold",
  },
  signatureRow: {
    marginTop: 40,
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
});

function QcInspectionPrint({ data = [], printRecord = null, config = null, filters = {}, orientation: orientationProp = null }) {
  const snapshot = printRecord?.snapshot || {};
  const rows = Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;

  const orientation = resolvePrintOrientation(orientationProp, snapshot, config, "portrait");
  const isLandscape = orientation === "landscape";

  // Give much higher flex priority to the first two columns
 // Add width flex values for 9 columns total (e.g., adding 0.8 for Pass Rate)
const columnWidths = isLandscape
  ? [2.2, 2.0, 1.0, 0.9, 0.5, 0.6, 0.8, 1.0, 0.9] 
  : [1.9, 1.8, 0.8, 0.8, 0.5, 0.5, 0.7, 0.8, 0.7];

  function formatDate(value, pattern = "DD MMM YYYY") {
    if (!value) return "-";
    const parsed = dayjs(value);
    return parsed.isValid() ? parsed.format(pattern) : "-";
  }

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle = config?.reportTitle || "Quality Control (QC) Inspection Summary ";

  const firstItem = rows[0]?.items?.[0] || {};
  const inspectedBy = firstItem?.inspectorName || rows[0]?.createdByNames || "N/A";
  const approvedBy = firstItem?.approverName || "N/A";

  function formatFilters(filters = {}) {
    const entries = [];
    if (filters.search) entries.push(`Search: ${filters.search}`);
    if (filters.status) entries.push(`Status: ${filters.status}`);
    if (filters.result) entries.push(`Result: ${filters.result}`);
    if (filters.sectorId) entries.push(`Sector`);
    if (filters.startDate || filters.endDate) {
      entries.push(`Inspection Date: ${filters.startDate || "..."} → ${filters.endDate || "..."}`);
    }
    return entries.join(" | ");
  }

  const resolvedFilters = snapshot?.filters || snapshot?.searchParams || filters;
  const filtersLabel = formatFilters(resolvedFilters);

  return (
    <Document>
      <Page size="A4" orientation={orientation} style={styles.page} wrap>
        {/* Top Company Header Banner */}
        <View style={styles.headerBand}>
          <View style={styles.logoContainer}>
            {logo ? (
              <Image src={logo} style={styles.logo} />
            ) : (
              <Text>SCM LOGO</Text>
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
          {printRecord?.verificationCode && (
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
          )}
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

       {/* Master Grid Table Header */}
        <View style={styles.tableHeader} fixed>
          {[
            "QC CODE | STATUS",
            "ITEMS | QC QTY",
            "PO REF | Vendor",
            "SECTOR NAME",
            "QC COUNT",
            "TOTAL QC QTY",
            "PASS RATE",
            "PARAMETERS",
            "CREATED BY",
          ].map((label, index) => (
            <View
              key={label}
              style={[
                styles.headerCell,
                { flex: columnWidths[index] },
                index === 8 ? styles.headerCellLast : null,
              ]}
            >
              <Text style={styles.headerCellText}>{label}</Text>
            </View>
          ))}
        </View>

        {/* Master Grid Table Rows */}
        <View>
          {rows.length > 0 ? (
            rows.map((group, rowIndex) => {
              const itemsSummary = Array.isArray(group?.itemsSummary) ? group.itemsSummary : [];

              return (
                <View
                  key={group?.poKey || group?.poRef || rowIndex}
                  style={[
                    styles.qcRow,
                    rowIndex % 2 === 1 ? styles.qcRowAlt : null,
                  ]}
                  wrap={false}
                >
                  {/* QC CODE | STATUS */}
                  <View style={[styles.cell, { flex: columnWidths[0] }]}>
                    {itemsSummary.length > 0 ? (
                      itemsSummary.map((item, itemIndex) => {
                        const isLast = itemIndex === itemsSummary.length - 1;
                        return (
                          <View
                            key={`${item.code}-${itemIndex}`}
                            style={[styles.itemRow, isLast ? styles.itemRowLast : null]}
                          >
                            <Text style={styles.itemLineCode}>
                              {item.code || "-"}
                            </Text>

                            <View
                              style={[
                                styles.pill,
                                {
                                  backgroundColor:
                                    item.status === "completed"
                                      ? "#dcfce7"
                                      : item.status === "received"
                                        ? "#dbeafe"
                                        : item.status === "cancelled"
                                          ? "#fee2e2"
                                          : "#fef3c7",
                                  borderColor: "#cbd5e1",
                                },
                              ]}
                            >
                              <Text style={styles.pillText}>
                                {item.status || "-"}
                              </Text>
                            </View>
                          </View>
                        );
                      })
                    ) : (
                      <Text style={styles.bodySubText}>-</Text>
                    )}
                  </View>

                  {/* ITEMS | QC QTY */}
                  <View style={[styles.cell, { flex: columnWidths[1] }]}>
                    {itemsSummary.length > 0 ? (
                      itemsSummary.map((item, itemIndex) => {
                        const isLast = itemIndex === itemsSummary.length - 1;
                        return (
                          <View
                            key={`${item.code}-item-${itemIndex}`}
                            style={[styles.itemRow, isLast ? styles.itemRowLast : null]}
                          >
                            <Text style={styles.itemLineName}>
                              {item.productName || "-"}
                            </Text>

                            <Text style={styles.itemLineQty}>
                              {item.qty ?? 0} {item.uomName || ""}
                            </Text>
                          </View>
                        );
                      })
                    ) : (
                      <Text style={styles.bodySubText}>-</Text>
                    )}
                  </View>

                  {/* PO REF */}
                  <View style={[styles.cell, { flex: columnWidths[2] }]}>
                    <Text style={styles.poRefText}>
                      {group?.poRef || "-"}
                    </Text>

                    {group?.vendorName && (
                      <Text style={styles.bodySubText}>
                        {group.vendorName}
                      </Text>
                    )}
                  </View>

                  {/* SECTOR NAME */}
                  <View style={[styles.cell, { flex: columnWidths[3] }]}>
                    <Text style={styles.bodyText}>
                      {group?.sectorName || "-"}
                    </Text>
                  </View>

                  {/* QC COUNT */}
                  <View style={[styles.cell, { flex: columnWidths[4] }]}>
                    <Text style={styles.bodyText}>
                      {group?.totalQcCount ?? 0}
                    </Text>
                  </View>

                  {/* TOTAL QC QTY */}
                  <View style={[styles.cell, { flex: columnWidths[5] }]}>
                    <Text style={styles.bodyText}>
                      {group?.totalQcQty ?? 0}
                    </Text>
                  </View>

                  {/* PASS RATE */}
                  <View style={[styles.cell, { flex: columnWidths[6] }]}>
                    <Text style={styles.bodyText}>
                      {group?.avgPassRate != null
                        ? `${Number(group.avgPassRate).toFixed(1)}%`
                        : group?.passRate != null
                          ? `${Number(group.passRate).toFixed(1)}%`
                          : "-"}
                    </Text>
                  </View>

                  {/* PARAMETERS */}
                  <View style={[styles.cell, { flex: columnWidths[6] }]}>
                    <Text style={styles.bodyText}>
                      {group?.parameterNames || "-"}
                    </Text>
                  </View>

                  {/* CREATED BY */}
                  <View
                    style={[
                      styles.cell,
                      { flex: columnWidths[7] },
                      styles.cellLast,
                    ]}
                  >
                    <Text style={styles.bodyText}>
                      {group?.createdByNames || "-"}
                    </Text>
                    {printTimestampEntries(group).map((entry) => (
                      <Text key={entry.label} style={styles.bodySubText}>
                        {entry.label}: {entry.value}
                      </Text>
                    ))}
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={styles.emptyState}>No QC data available.</Text>
          )}
        </View>

        {/* Form Audits & Signature Blocks */}
        {rows.length > 0 && (
          <View style={styles.signatureRow}>
            <View style={styles.signatureBox}>
              <View style={styles.signatureLine} />
              <Text style={styles.signatureText}>Inspected By</Text>
              <Text style={styles.signatureSubText}>{inspectedBy}</Text>
              {firstItem?.inspectedAt && (
                <Text style={{ fontSize: 6, color: "#64748b" }}>{formatDate(firstItem.inspectedAt, "DD-MMM-YYYY HH:mm")}</Text>
              )}
            </View>
            <View style={styles.signatureBox}>
              <View style={styles.signatureLine} />
              <Text style={styles.signatureText}>QC Checked By</Text>
              <Text style={styles.signatureSubText}>Authorized Auditor</Text>
            </View>
            <View style={styles.signatureBox}>
              <View style={styles.signatureLine} />
              <Text style={styles.signatureText}>Approved By</Text>
              <Text style={styles.signatureSubText}>{approvedBy}</Text>
              {firstItem?.approvedAt && (
                <Text style={{ fontSize: 6, color: "#64748b" }}>{formatDate(firstItem.approvedAt, "DD-MMM-YYYY HH:mm")}</Text>
              )}
            </View>
          </View>
        )}

        <PdfPrintAuditFooter
          printRecord={printRecord}
          leftText="SCM Quality Control & Material Inspection Verification Report"
        />
      </Page>
    </Document>
  );
}

export default QcInspectionPrint;