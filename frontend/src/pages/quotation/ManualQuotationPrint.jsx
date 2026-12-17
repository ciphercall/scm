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
import {
  formatPrintTimestamp,
  printTimestampEntries,
} from "@/components/printing/printTimestamps";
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
  prCode: {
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
  categoryLine: {
    fontSize: 6.2,
    color: "#334155",
  },
  categoryLabel: {
    fontSize: 6.4,
    fontWeight: "bold",
    color: "#b45309",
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
  if (filters.status) entries.push(`Status: ${humanize(filters.status)}`);
  if (filters.vendorId) entries.push("Vendor");
  if (filters.sectorId) entries.push("Sector");
  if (filters.startDate || filters.endDate) {
    entries.push(`Quote Date: ${filters.startDate || "..."} → ${filters.endDate || "..."}`);
  }
  return entries.join(" | ");
}

function getStatusPalette(status) {
  const key = String(status || "").toLowerCase();
  const palettes = {
    draft: { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569", label: "Draft" },
    pending_approval: { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309", label: "Pending Approval" },
    approved: { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534", label: "Approved" },
    selected: { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534", label: "Selected" },
    rejected: { backgroundColor: "#fee2e2", borderColor: "#fecaca", color: "#b91c1c", label: "Rejected" },
    submitted: { backgroundColor: "#e0f2fe", borderColor: "#bae6fd", color: "#0369a1", label: "Submitted" },
    under_review: { backgroundColor: "#ede9fe", borderColor: "#ddd6fe", color: "#6d28d9", label: "Under Review" },
    cancelled: { backgroundColor: "#ffe4e6", borderColor: "#fda4af", color: "#be123c", label: "Cancelled" },
  };
  return palettes[key] || { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569", label: humanize(status) };
}

function getItemCategoryName(item = {}) {
  return String(
    item?.product?.category?.name || item?.category?.name || item?.categoryName || "",
  ).trim() || "Uncategorized";
}

function mergeUniqueItems(quotations = []) {
  const seen = new Set();
  const list = [];
  for (const q of quotations) {
    for (const item of q.items || []) {
      const key = `${item.prItemId || ""}:${item.productId || item.product?.id || item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(item);
    }
  }
  return list;
}

function buildCategorySummary(quotations = []) {
  const items = mergeUniqueItems(quotations);
  const grouped = {};

  items.forEach((item) => {
    const categoryName = getItemCategoryName(item);
    const productName = item?.product?.productName || item?.productName || "Product";
    const qty = Number(item?.quantity || 0);
    const unit = item?.uom || item?.unit || "";
    const key = `${productName}-${unit}`;

    if (!grouped[categoryName]) grouped[categoryName] = {};
    if (!grouped[categoryName][key]) {
      grouped[categoryName][key] = { name: productName, qty: 0, unit };
    }
    grouped[categoryName][key].qty += qty;
  });

  return Object.entries(grouped).map(([categoryName, products]) => ({
    categoryName,
    products: Object.values(products),
  }));
}

const MANUAL_QUOTATION_COLUMNS = [
  {
    key: "status",
    label: "PR status",
    matchLabels: ["PR status"],
    width: 0.8,
    render: (group) => {
      const statusPalette = getStatusPalette(group?.purchaseRequisition?.status);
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
    key: "requisition",
    label: "Requisition",
    matchLabels: ["Requisition"],
    width: 1.7,
    render: (group) => {
      const pr = group?.purchaseRequisition;
      const prNo = pr?.prNo || group?.quotations?.[0]?.prRef || "-";
      return (
        <>
          <Text style={styles.prCode}>PR: {prNo}</Text>
          <Text style={styles.quoteSub}>Created: {formatPrintTimestamp(pr?.createdAt)}</Text>
          <Text style={styles.quoteSub}>Required: {formatDate(pr?.requiredDate)}</Text>
        </>
      );
    },
  },
  {
    key: "lineItems",
    label: "Line items",
    matchLabels: ["Line items"],
    width: 2.2,
    render: (group) => {
      const categoryGroups = buildCategorySummary(group?.quotations || []);
      if (!categoryGroups.length) {
        return <Text style={styles.quoteSub}>No line items loaded</Text>;
      }
      return (
        <>
          {categoryGroups.map(({ categoryName, products }) => (
            <View key={categoryName} style={{ marginBottom: 2 }}>
              <Text style={styles.categoryLabel}>{categoryName}</Text>
              {products.slice(0, 4).map((product, index) => (
                <Text key={`${categoryName}-${index}`} style={styles.categoryLine}>
                  {product.name} | {formatNumber(product.qty)} {product.unit}
                </Text>
              ))}
              {products.length > 4 ? (
                <Text style={styles.categoryLine}>+{products.length - 4} more</Text>
              ) : null}
            </View>
          ))}
        </>
      );
    },
  },
  {
    key: "deptProject",
    label: "Department / Project",
    matchLabels: ["Department / Project"],
    width: 1.3,
    render: (group) => {
      const pr = group?.purchaseRequisition;
      const departmentName = pr?.department?.name || "No department";
      const projectLabel = pr?.project?.projectName || pr?.project?.name || pr?.project?.projectCode || "No project";
      const sumAmt = (group?.quotations || []).reduce((s, q) => s + Number(q.totalAmount || 0), 0);
      return (
        <>
          <Text style={styles.cellTextBold}>{departmentName}</Text>
          <Text style={styles.quoteSub}>{projectLabel}</Text>
          <Text style={[styles.cellTextBold, { marginTop: 2 }]}>{formatCurrency(sumAmt)}</Text>
        </>
      );
    },
  },
  {
    key: "quotations",
    label: "Quotations",
    matchLabels: ["Quotations"],
    width: 1.1,
    render: (group) => {
      const vendorNames = [];
      const seen = new Set();
      for (const q of group?.quotations || []) {
        const name = String(q.vendorName || "").trim();
        if (!name || seen.has(name)) continue;
        seen.add(name);
        vendorNames.push(name);
      }
      return (
        <>
          <Text style={styles.cellTextBold}>{vendorNames.length} Vendor{vendorNames.length === 1 ? "" : "(s)"}</Text>
          <Text style={styles.quoteSub}>{vendorNames.slice(0, 2).join(", ")}{vendorNames.length > 2 ? ", ..." : ""}</Text>
        </>
      );
    },
  },
  {
    key: "attribution",
    label: "Attribution",
    matchLabels: ["Attribution"],
    width: 1.1,
    render: (group) => {
      const record = group?.purchaseRequisition || group;
      const quotation = (group?.quotations || [])[0];
      return (
        <>
          <Text style={styles.cellText}>Created: {record?.creator?.name || record?.createdByName || "-"}</Text>
          <Text style={styles.quoteSub}>Updated: {record?.updater?.name || record?.updatedByName || "-"}</Text>
          {printTimestampEntries(quotation || record).map((entry) => (
            <Text key={entry.label} style={styles.quoteSub}>
              {entry.label}: {entry.value}
            </Text>
          ))}
        </>
      );
    },
  },
];

function ManualQuotationPrint({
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
      ? MANUAL_QUOTATION_COLUMNS.filter((col) =>
          (col.matchLabels || [col.label]).some((matchLabel) => visibleColumnLabels.includes(matchLabel))
        )
      : MANUAL_QUOTATION_COLUMNS;

  const orientation =
    String(orientationProp || snapshot?.orientation || config?.orientation || "landscape").toLowerCase() === "portrait"
      ? "portrait"
      : "landscape";
  const companyName = config?.companyName || "Supply Chain";
  const reportTitle = snapshot?.reportTitle || config?.reportTitle || "Manual Quotation Summary Report";

  const totalPrGroups = groups.length;
  const grandTotalAmount = groups.reduce(
    (sum, g) => sum + (g?.quotations || []).reduce((s, q) => s + Number(q.totalAmount || 0), 0),
    0,
  );
  const totalQuotationRecords = groups.reduce((sum, g) => sum + (g?.quotations || []).length, 0);
  const uniqueVendors = new Set(
    groups.flatMap((g) => (g?.quotations || []).map((q) => q.vendorId || q.vendorName)).filter(Boolean),
  ).size;

  const filtersLabel = formatFilters(filters);

  return (
    <Document>
      <Page size="A4" orientation={orientation} style={styles.page} wrap>
        {/* Header Section: Removed fixed prop to limit to Page 1 */}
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

        <View style={styles.reportHeader}>
          <View style={styles.reportTitleWrap}>
            <Text style={styles.reportTitle}>{reportTitle}</Text>
            {filtersLabel ? (
              <Text style={styles.filtersText}>Filters: {filtersLabel}</Text>
            ) : null}
          </View>

          {/* Stat Panel: Kept ONLY Unique Vendors and Total Amount */}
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

        {/* Table Header: Retained fixed so header column titles repeat on subsequent pages */}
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
          <Text style={styles.emptyState}>No manual quotation records found.</Text>
        )}

        {/* Last Page Totals Breakdown Block */}
        {groups.length > 0 ? (
          <View wrap={false}>
            <View style={[styles.groupRow, styles.totalsFooterRow]}>
              {activeColumns.map((col, index) => {
                const isLast = index === activeColumns.length - 1;
                return (
                  <View
                    key={col.key}
                    style={[styles.cell, { flex: col.width }, isLast ? styles.cellLast : null]}
                  >
                    {index === 0 && (
                      <Text style={styles.totalsFooterLabel}>
                        Grand Total — {totalPrGroups} PR{totalPrGroups === 1 ? "" : "s"}
                      </Text>
                    )}
                  </View>
                );
              })}
            </View>

            <View style={styles.totalsBreakdownWrap}>
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Purchase Requisitions</Text>
                <Text style={styles.totalsValue}>{formatNumber(totalPrGroups)}</Text>
              </View>
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Quotation Records</Text>
                <Text style={styles.totalsValue}>{formatNumber(totalQuotationRecords)}</Text>
              </View>
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>Unique Vendors</Text>
                <Text style={styles.totalsValue}>{formatNumber(uniqueVendors)}</Text>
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
          leftText="SCM manual (PR-based) quotation verification report"
        />
      </Page>
    </Document>
  );
}

export default ManualQuotationPrint;