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
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import FakeBarcode from "@/components/printing/FakeBarcode";
import { printTimestampEntries } from "@/components/printing/printTimestamps";
import logo from "../../assets/images/logo/scm-logo.png";

const styles = StyleSheet.create({
  page: {
    paddingTop: 20,
    paddingBottom: 30,
    paddingHorizontal: 20,
    fontSize: 8,
    fontFamily: "NotoSansBengali",
    color: "#03010e",
    backgroundColor: "#ffffff",
  },
  headerBand: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  logoContainer: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  logo: {
    width: 44,
    height: 44,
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
    fontSize: 13,
    fontWeight: "bold",
    textAlign: "center",
  },
  companyMeta: {
    marginTop: 2,
    fontSize: 7,
    color: "#03010e",
    textAlign: "center",
  },

  reportHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
    marginLeft: 10,
  },
  reportTitleWrap: {
    flex: 1,
  },
  reportTitle: {
    fontSize: 14,
    fontWeight: "bold",
    textAlign: "center",
  },
  filtersText: {
    fontSize: 7,
    marginTop: 3,
    textAlign: "center",
    color: "#475569",
  },
  statsPanel: {
    width: 260,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 4,
    padding: 6,
    backgroundColor: "#f8fafc",
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  statCard: {
    width: "50%",
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  statLabel: {
    fontSize: 5.8,
    fontWeight: "bold",
    color: "#64748b",
    textTransform: "uppercase",
  },
  statValue: {
    marginTop: 2,
    fontSize: 9.5,
    fontWeight: "bold",
    color: "#0f172a",
  },

  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#0f172a",
    marginBottom: 2,
  },
  headerCell: {
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRightWidth: 1,
    borderRightColor: "#334155",
    justifyContent: "center",
  },
  headerCellLast: {
    borderRightWidth: 0,
  },
  headerCellText: {
    fontSize: 6.8,
    fontWeight: "bold",
    color: "#ffffff",
  },
  headerCellTextRight: {
    textAlign: "right",
  },

  groupRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  groupRowAlt: {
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
  cellTextRight: {
    textAlign: "right",
  },
  rfqCode: {
    fontSize: 7.6,
    fontWeight: "bold",
    color: "#0f172a",
  },
  quoteSub: {
    marginTop: 2,
    fontSize: 6.4,
    color: "#64748b",
  },
  cellText: {
    fontSize: 7,
    color: "#03010e",
  },
  cellTextBold: {
    fontSize: 7,
    fontWeight: "bold",
    color: "#0f172a",
  },
  pill: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  pillText: {
    fontSize: 6,
    fontWeight: "bold",
  },

  emptyState: {
    paddingVertical: 30,
    textAlign: "center",
    color: "#64748b",
    fontSize: 8,
  },

  totalsBreakdownWrap: {
    marginTop: 12,
    alignSelf: "flex-end",
    width: 240,
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  totalsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  totalsRowLast: {
    borderBottomWidth: 0,
  },
  totalsLabel: {
    fontSize: 7.5,
    color: "#03010e",
  },
  totalsValue: {
    fontSize: 7.5,
    fontWeight: "bold",
  },
  totalsHighlight: {
    backgroundColor: "#eef2ff",
  },

  totalsFooterRow: {
    backgroundColor: "#0f172a",
    borderBottomWidth: 0,
  },
  totalsFooterLabel: {
    fontSize: 7.4,
    fontWeight: "bold",
    color: "#ffffff",
    textTransform: "uppercase",
  },
  totalsFooterValue: {
    fontSize: 7.6,
    fontWeight: "bold",
    color: "#ffffff",
    textAlign: "right",
  },
});

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function formatCurrency(value) {
  return `${formatNumber(value)}`;
}

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function humanize(value) {
  return String(value || "-")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatFilters(filters = {}) {
  const entries = [];
  if (filters.search) entries.push(`Search: ${filters.search}`);
  if (filters.statusFilter) entries.push(`Status: ${humanize(filters.statusFilter)}`);
  if (filters.vendorId) entries.push("Vendor");
  if (filters.sectorId) entries.push("Sector");
  if (filters.startDate || filters.endDate) {
    entries.push(`Quote Date: ${filters.startDate || "..."} → ${filters.endDate || "..."}`);
  }
  return entries.join(" | ");
}

function getGroupStatusPalette(group = {}) {
  const status = String(group?.status || "").toLowerCase();
  const palettes = {
    draft: { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569", label: "Draft" },
    submitted: { backgroundColor: "#e0f2fe", borderColor: "#bae6fd", color: "#0369a1", label: "Submitted" },
    under_review: { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309", label: "Under Review" },
    shortlisted: { backgroundColor: "#ede9fe", borderColor: "#ddd6fe", color: "#6d28d9", label: "Shortlisted" },
    selected: { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534", label: "Selected" },
    rejected: { backgroundColor: "#fee2e2", borderColor: "#fecaca", color: "#b91c1c", label: "Rejected" },
    expired: { backgroundColor: "#ffe4e6", borderColor: "#fda4af", color: "#be123c", label: "Expired" },
  };
  return palettes[status] || { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569", label: humanize(status) };
}

const QUOTATION_COLUMNS = [
  {
    key: "status",
    label: "Status",
    matchLabels: ["Status"],
    width: 0.8,
    render: (group) => {
      const statusPalette = getGroupStatusPalette(group);
      return (
        <View
          style={[
            styles.pill,
            { backgroundColor: statusPalette.backgroundColor, borderColor: statusPalette.borderColor },
          ]}
        >
          <Text style={[styles.pillText, { color: statusPalette.color }]}>{statusPalette.label}</Text>
        </View>
      );
    },
  },
  {
    key: "references",
    label: "References",
    matchLabels: ["References"],
    width: 1.8,
    render: (group) => (
      <>
        <Text style={styles.rfqCode}>{group.rfqCode || group.rfq?.rfqNo || `RFQ-${group.rfqId ?? "-"}`}</Text>
        <Text style={styles.quoteSub}>QTN: {group.quotationNo || "-"}</Text>
      </>
    ),
  },
  {
    key: "responses",
    label: "Responses",
    matchLabels: ["Responses"],
    width: 1.1,
    render: (group) => (
      <>
        <Text style={styles.cellTextBold}>
          {group.totalQuotes || (group.vendors || []).length || 0} Vendor{(group.totalQuotes || 0) === 1 ? "" : "(s)"}
        </Text>
        <Text style={styles.quoteSub}>{group.currency || "BDT"}</Text>
      </>
    ),
  },
  {
    key: "lastUpdated",
    label: "Created / Updated",
    matchLabels: ["Last Updated", "Created", "Updated"],
    width: 1.1,
    render: (group) => {
      // Timestamps come from the underlying quotation record, not the
      // grouped row (the group has no created/updated of its own).
      const timestampRecord = group.previewQuotation || (group.vendors || [])[0] || group;
      return (
        <>
          {printTimestampEntries(timestampRecord).map((entry, index) => (
            <Text key={entry.label} style={index === 0 ? styles.cellText : styles.quoteSub}>
              {entry.label}: {entry.value}
            </Text>
          ))}
          <Text style={styles.quoteSub}>Valid: {formatDate(group.validUntil)}</Text>
        </>
      );
    },
  },
  {
    key: "totalAmount",
    label: "Total Amount",
    matchLabels: ["Attribution", "Responses"],
    width: 1.05,
    align: "right",
    render: (group) => (
      <Text style={[styles.cellTextBold, styles.cellTextRight]}>{formatCurrency(group.totalAmount)}</Text>
    ),
    total: (t) => formatCurrency(t.grandTotalAmount),
  },
];

function QuotationPrint({
  data = [],
  printRecord = null,
  config = null,
  filters = {},
  visibleColumnLabels = null,
  expandAllRows = false,
  orientation: orientationProp = null,
}) {
  const snapshot = printRecord?.snapshot || {};
  const groups = Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;

  const activeColumns =
    Array.isArray(visibleColumnLabels) && visibleColumnLabels.length
      ? QUOTATION_COLUMNS.filter((col) =>
          (col.matchLabels || [col.label]).some((matchLabel) => visibleColumnLabels.includes(matchLabel))
        )
      : QUOTATION_COLUMNS;

  const orientation =
    String(orientationProp || snapshot?.orientation || config?.orientation || "landscape").toLowerCase() === "portrait"
      ? "portrait"
      : "landscape";
  const companyName = config?.companyName || "Supply Chain";
  const reportTitle = snapshot?.reportTitle || config?.reportTitle || "Quotation Summary Report";

  const totalQuotations = groups.length;
  const grandTotalAmount = groups.reduce((sum, g) => sum + Number(g.totalAmount || 0), 0);
  const uniqueVendors = new Set(
    groups.flatMap((g) => (g.vendors || []).map((v) => v.vendorId || v.vendorName)).filter(Boolean),
  ).size;
  const expiredCount = groups.filter(
    (g) => g.validUntil && dayjs().isAfter(dayjs(g.validUntil)),
  ).length;

  const filtersLabel = formatFilters(filters);

  return (
    <Document>
      <Page size="A4" orientation={orientation} style={styles.page} wrap>
        {/* Company & Document Header Band - Shown ONLY on 1st Page */}
        <View style={styles.headerBand}>
          <View style={styles.logoContainer}>
            {logo ? <Image src={logo} style={styles.logo} /> : <Text>SCM LOGO</Text>}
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

        {/* Report Header & Stat Panel - Shown ONLY on 1st Page */}
        <View style={styles.reportHeader}>
          <View style={styles.reportTitleWrap}>
            <Text style={styles.reportTitle}>{reportTitle}</Text>
            {filtersLabel ? (
              <Text style={styles.filtersText}>Filters: {filtersLabel}</Text>
            ) : null}
          </View>

          {/* Cleaned stat panel containing only Unique Vendors and Total Amount */}
          {/* <View style={styles.statsPanel}>
            <View style={styles.statsGrid}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Unique Vendors</Text>
                <Text style={styles.statValue}>{formatNumber(uniqueVendors)}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Total Amount</Text>
                <Text style={styles.statValue}>{formatCurrency(grandTotalAmount)}</Text>
              </View>
            </View>
          </View> */}
        </View>

        {/* Column Headers - Repeats across multi-page tables */}
        <View style={styles.tableHeader} fixed>
          {activeColumns.map((col, index) => (
            <View
              key={col.label}
              style={[
                styles.headerCell,
                { flex: col.width },
                index === activeColumns.length - 1 ? styles.headerCellLast : null,
              ]}
            >
              <Text
                style={[
                  styles.headerCellText,
                  col.align === "right" ? styles.headerCellTextRight : null,
                ]}
              >
                {col.label}
              </Text>
            </View>
          ))}
        </View>

        {/* Table Rows - Unexpanded Main Rows Only */}
        {groups.length > 0 ? (
          groups.map((group, rowIndex) => (
            <View key={group.id || rowIndex} wrap={false}>
              <View
                style={[
                  styles.groupRow,
                  rowIndex % 2 === 1 ? styles.groupRowAlt : null,
                ]}
              >
                {activeColumns.map((col, index) => (
                  <View
                    key={col.key}
                    style={[
                      styles.cell,
                      { flex: col.width },
                      index === activeColumns.length - 1 ? styles.cellLast : null,
                    ]}
                  >
                    {col.render(group)}
                  </View>
                ))}
              </View>
            </View>
          ))
        ) : (
          <Text style={styles.emptyState}>No quotation records found.</Text>
        )}

        {/* Totals & Grand Breakdown Footer - Appears on the LAST Page */}
        {groups.length > 0 ? (
          <View wrap={false}>
            <View style={[styles.groupRow, styles.totalsFooterRow]}>
              {activeColumns.map((col, index) => {
                const isLast = index === activeColumns.length - 1;
                let content = null;

                if (index === 0) {
                  content = (
                    <Text style={styles.totalsFooterLabel}>
                      Grand Total — {totalQuotations} RFQ{totalQuotations === 1 ? "" : "s"}
                    </Text>
                  );
                } else if (col.total) {
                  content = (
                    <Text style={styles.totalsFooterValue}>{col.total({ grandTotalAmount })}</Text>
                  );
                }

                return (
                  <View
                    key={col.key}
                    style={[styles.cell, { flex: col.width }, isLast ? styles.cellLast : null]}
                  >
                    {content}
                  </View>
                );
              })}
            </View>

            <View style={styles.totalsBreakdownWrap}>
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Total Quotations</Text>
                <Text style={styles.totalsValue}>{formatNumber(totalQuotations)}</Text>
              </View>
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Unique Vendors</Text>
                <Text style={styles.totalsValue}>{formatNumber(uniqueVendors)}</Text>
              </View>
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Expired Quotes</Text>
                <Text style={styles.totalsValue}>{formatNumber(expiredCount)}</Text>
              </View>
              <View style={[styles.totalsRow, styles.totalsRowLast, styles.totalsHighlight]}>
                <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>Grand Total</Text>
                <Text style={[styles.totalsValue, { color: "#047857" }]}>{formatCurrency(grandTotalAmount)}</Text>
              </View>
            </View>
          </View>
        ) : null}

        <PdfPrintAuditFooter
          printRecord={printRecord}
          leftText="SCM quotation summary verification report"
        />
      </Page>
    </Document>
  );
}

export default QuotationPrint;