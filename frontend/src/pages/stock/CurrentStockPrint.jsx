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
import logo from "../../assets/images/logo/scm-logo.png";
import FakeBarcode from "@/components/printing/FakeBarcode";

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

  //  right-side stat panel 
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
    color: "#414f61",
  },
  statsPanel: {
    width: 220,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 4,
    padding: 6,
    backgroundColor: "#f8fafc",
  },
  statLabel: {
    fontSize: 5.8,
    fontWeight: "bold",
    color: "#1c1e20",
    textTransform: "uppercase",
  },
  filterValue: {
    marginTop: 3,
    fontSize: 8,
    fontWeight: "bold",
    color: "#0f172a",
  },
  pagePill: {
    marginTop: 4,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: "#cbd5e1",
    fontSize: 6.5,
    color: "#64748b",
    textAlign: "right",
  },

  // Main product table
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
  headerCellTextLarge: {
    fontSize: 8.4,
  },
  headerCellTextRight: {
    textAlign: "right",
  },

  productRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  productRowAlt: {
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
  productName: {
    fontSize: 8,
    fontWeight: "bold",
    color: "#0f172a",
  },
  productSub: {
    marginTop: 2,
    fontSize: 6.4,
    color: "#64748b",
  },
  cellText: {
    fontSize: 8,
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
  expandToggleText: {
    marginTop: 2,
    fontSize: 5.8,
    color: "#0369a1",
    fontWeight: "bold",
  },

  // Expanded sector/batch breakdown block
  expandWrap: {
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    backgroundColor: "#f1f5f9",
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  expandTitle: {
    fontSize: 6.2,
    fontWeight: "bold",
    color: "#475569",
    marginBottom: 3,
    marginLeft: 4,
    textTransform: "uppercase",
  },
  expandHeaderRow: {
    flexDirection: "row",
    backgroundColor: "#e2e8f0",
  },
  expandHeaderCell: {
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRightWidth: 1,
    borderRightColor: "#cbd5e1",
  },
  expandHeaderCellLast: {
    borderRightWidth: 0,
  },
  expandHeaderText: {
    fontSize: 6,
    fontWeight: "bold",
    color: "#334155",
  },
  expandRow: {
    flexDirection: "row",
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  expandRowAlt: {
    backgroundColor: "#f8fafc",
  },
  expandCell: {
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
    justifyContent: "center",
  },
  expandCellLast: {
    borderRightWidth: 0,
  },
  expandCellText: {
    fontSize: 6.2,
    color: "#334155",
  },
  expandEmptyText: {
    fontSize: 6.5,
    color: "#94a3b8",
    textAlign: "center",
    paddingVertical: 6,
  },

  emptyState: {
    paddingVertical: 30,
    textAlign: "center",
    color: "#64748b",
    fontSize: 8,
  },

  // Invoice-style grand total block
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

  // Grand-total row appended as the literal last row of the main table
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

function formatFilters(filters = {}) {
  const entries = [];
  if (filters.search) entries.push(`Search: ${filters.search}`);
  if (filters.sectorFilter) entries.push("Sector");
  if (filters.categoryFilter) entries.push("Category");
  if (filters.subcategoryFilter) entries.push("Subcategory");
  if (filters.productFilter) entries.push("Product");
  if (filters.batchFilter) entries.push("Batch");
  if (filters.startDate || filters.endDate) {
    entries.push(`Expiry: ${filters.startDate || "..."} → ${filters.endDate || "..."}`);
  }
  return entries.join(" | ");
}


function groupStocksByProduct(records = []) {
  const byProduct = new Map();

  records.forEach((record, recordIndex) => {
    const key = record.productId || record.sku || record.productName;
    if (!key) return;

    if (!byProduct.has(key)) {
      byProduct.set(key, {
        id: record.productId || record.sku,
        productId: record.productId,
        productName: record.productName,
        sku: record.sku,
        unit: record.unit,
        rows: [],
        sectorSet: new Set(),
        batchSet: new Set(),
        expiredBatchSet: new Set(),
        totalAvailableQty: 0,
        totalReservedQty: 0,
        totalInCustodyQty: 0,
        custodyByKey: new Map(),
        grandTotalWithReserved: 0,
        weightedCostQty: 0,
        weightedCostAmount: 0,
        hasLow: false,
        hasExpired: false,
        hasExpiringSoon: false,
      });
    }

    const group = byProduct.get(key);
    group.rows.push(record);

    if (record.sectorName) group.sectorSet.add(record.sectorName);
    if (record.batchNo) {
      group.batchSet.add(record.batchNo);
      if (record.isExpired) group.expiredBatchSet.add(record.batchNo);
    }

    const availableQty = Number(record.availableQty || 0);
    group.totalAvailableQty += availableQty;
    group.totalReservedQty += Number(record.reservedQty || 0);
    group.grandTotalWithReserved += Number(record.totalValue || 0);

    // inCustodyQty is a batch-level annotation repeated on good+used rows —
    // count it once per sector+batch; in_custody pool rows count per row.
    if (record.stockPool === "in_custody") {
      group.custodyByKey.set(
        `inCustodyRow::${recordIndex}`,
        Number(record.inCustodyQty || record.availableQty || 0),
      );
    } else {
      const custodyQty = Number(record.inCustodyQty || 0);
      if (custodyQty > 0) {
        const custodyKey = `${record.sectorId}::${record.batchNo}`;
        if (!group.custodyByKey.has(custodyKey)) {
          group.custodyByKey.set(custodyKey, custodyQty);
        }
      }
    }

    if (availableQty > 0) {
      group.weightedCostQty += availableQty;
      group.weightedCostAmount += availableQty * Number(record.unitCost || 0);
    }

    group.hasLow = group.hasLow || Boolean(record.lowStock);
    group.hasExpired = group.hasExpired || Boolean(record.isExpired);
    group.hasExpiringSoon = group.hasExpiringSoon || Boolean(record.isExpiringSoon);
  });

  return Array.from(byProduct.values()).map((group) => ({
    id: group.id,
    productId: group.productId,
    productName: group.productName,
    sku: group.sku,
    unit: group.unit,
    sectorNames: Array.from(group.sectorSet.values()),
    sectorCount: group.sectorSet.size,
    batchNos: Array.from(group.batchSet.values()),
    batchCount: group.batchSet.size,
    expiredBatchCount: group.expiredBatchSet.size,
    totalAvailableQty: group.totalAvailableQty,
    totalReservedQty: group.totalReservedQty,
    totalInCustodyQty: Array.from(group.custodyByKey.values()).reduce(
      (sum, value) => sum + Number(value || 0),
      0,
    ),
    averageUnitCost:
      group.weightedCostQty > 0 ? group.weightedCostAmount / group.weightedCostQty : 0,
    grandTotalWithReserved: group.grandTotalWithReserved,
    grandTotalAvailableOnly: group.weightedCostAmount,
    hasLow: group.hasLow,
    hasExpired: group.hasExpired,
    hasExpiringSoon: group.hasExpiringSoon,
    rows: group.rows,
  }));
}

function isAlreadyGrouped(records = []) {
  return records.length > 0 && Array.isArray(records[0]?.rows);
}

function resolveGroups(sourceRows = []) {
  return isAlreadyGrouped(sourceRows) ? sourceRows : groupStocksByProduct(sourceRows);
}

function getGroupStatusPalette(group = {}) {
  if (group.hasLow) {
    return { backgroundColor: "#fee2e2", borderColor: "#fecaca", color: "#b91c1c", label: "Low" };
  }
  if (group.hasExpired) {
    return { backgroundColor: "#ffe4e6", borderColor: "#fda4af", color: "#be123c", label: "Expired" };
  }
  if (group.hasExpiringSoon) {
    return { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309", label: "Expiring" };
  }
  return { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534", label: "Available" };
}

function getStockTypePalette(row = {}) {
  const pool = String(row?.stockPool || "available");
  const condition = String(row?.stockCondition || "good");
  // `used` condition is always custody-backed — never issuable stock.
  const label =
    pool === "available"
      ? condition === "used"
        ? "Used (Custody)"
        : condition.replace(/\b\w/g, (c) => c.toUpperCase())
      : pool.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const paletteByPool = {
    available:
      condition === "used"
        ? { backgroundColor: "#e0e7ff", borderColor: "#c7d2fe", color: "#4338ca" }
        : { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" },
    in_custody: { backgroundColor: "#e0e7ff", borderColor: "#c7d2fe", color: "#4338ca" },
    quarantine: { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309" },
    in_repair: { backgroundColor: "#ede9fe", borderColor: "#ddd6fe", color: "#6d28d9" },
    warranty_hold: { backgroundColor: "#cffafe", borderColor: "#a5f3fc", color: "#0e7490" },
  };

  return { label, ...(paletteByPool[pool] || { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" }) };
}

// Each entry drives both the header cell and the body cell for that column.
// `total` (optional) supplies the value shown for that column in the grand-total
// footer row; columns without a `total` render blank in the footer.
const STOCK_COLUMNS = [
  {
    key: "sl",
    label: "SL",
    width: 0.4,
    render: (group, isExpanded, rowIndex) => (
      <Text style={[styles.cellText, { textAlign: "center" }]}>{rowIndex + 1}</Text>
    ),
  },
  {
    key: "status",
    label: "Status",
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
    key: "product",
    label: "Product",
    width: 2.0,
    render: (group, isExpanded) => (
      <>
        <Text style={styles.productName}>{group.productName || "-"}</Text>
        <Text style={styles.productSub}>
          {group.sku || "-"} • Unit: {group.unit || "pcs"}
        </Text>
        {isExpanded ? <Text style={styles.expandToggleText}>▾ Sector / batch breakdown below</Text> : null}
      </>
    ),
  },
  {
    key: "sectors",
    label: "Sectors",
    headerLarge: true,
    width: 1.15,
    render: (group) => (
      <>
        <Text style={styles.cellText}>
          {group.sectorCount} sector{group.sectorCount === 1 ? "" : "s"}
        </Text>
        <Text style={styles.productSub}>
          {(group.sectorNames || []).slice(0, 2).join(", ")}
          {(group.sectorNames || []).length > 2 ? ", ..." : ""}
        </Text>
      </>
    ),
  },
  {
    key: "available",
    label: "Total Available",
    // Matches the on-screen column, which renders as "Total Used" for
    // recipient-view users but is still the same underlying data column.
    matchLabels: ["Total Available", "Total Used"],
    headerLarge: true,
    width: 0.85,
    align: "right",
    render: (group) => (
      <Text style={[styles.cellTextBold, styles.cellTextRight]}>{formatNumber(group.totalAvailableQty)}</Text>
    ),
    total: (t) => formatNumber(t.totalAvailableQty),
  },
  {
    key: "inCustody",
    label: "In Custody",
    width: 0.75,
    align: "right",
    render: (group) => (
      <Text style={[styles.cellTextBold, styles.cellTextRight]}>{formatNumber(group.totalInCustodyQty)}</Text>
    ),
    total: (t) => formatNumber(t.totalInCustodyQty),
  },
  {
    key: "batch",
    label: "Batch",
    headerLarge: true,
    width: 0.7,
    align: "right",
    render: (group) => <Text style={[styles.cellText, styles.cellTextRight]}>{group.batchCount}</Text>,
  },
  {
    key: "expBatch",
    label: "Expired Batch",
    headerLarge: true,
    width: 0.8,
    align: "right",
    render: (group) => <Text style={[styles.cellText, styles.cellTextRight]}>{group.expiredBatchCount}</Text>,
  },
  {
    key: "avgPrice",
    label: "Avg. Unit Price",
    headerLarge: true,
    width: 0.95,
    align: "right",
    render: (group) => (
      <Text style={[styles.cellText, styles.cellTextRight]}>{formatCurrency(group.averageUnitCost)}</Text>
    ),
  },
  {
    key: "totalIncl",
    label: "Grand Total (Incl. Reserved)",
    headerLarge: true,
    width: 1.15,
    align: "right",
    render: (group) => (
      <Text style={[styles.cellTextBold, styles.cellTextRight]}>{formatCurrency(group.grandTotalWithReserved)}</Text>
    ),
    total: (t) => formatCurrency(t.grandTotalWithReserved),
  },
  {
    key: "totalAvail",
    label: "Grand Total (Available Only)",
    headerLarge: true,
    width: 1.15,
    align: "right",
    render: (group) => (
      <Text style={[styles.cellTextBold, styles.cellTextRight, { color: "#047857" }]}>
        {formatCurrency(group.grandTotalAvailableOnly)}
      </Text>
    ),
    total: (t) => formatCurrency(t.grandTotalAvailableOnly),
    totalColor: "#047857",
  },
];

const expandColumnWidths = [1, 1.1, 1, 0.9, 0.9, 1, 0.9, 1];
const expandColumnLabels = [
  "Stock Type",
  "Sector",
  "Batch",
  "Reserved Qty",
  "Available Qty",
  "Expiry Date",
  "Unit Cost",
  "Total Amount",
];

function CurrentStockPrint({
  data = [],
  printRecord = null,
  config = null,
  filters = {},
  expandedRowIds = [],
  visibleColumnLabels = null,
  // Mirrors the on-screen expand state by default (expandedRowIds-driven) —
  // pass expandAllRows={true} to force every product's sector/batch
  // breakdown open regardless of what was expanded on screen.
  expandAllRows = false,
  // Direct live override for "landscape" | "portrait" — takes priority over
  // whatever orientation is baked into printRecord.snapshot, so a viewer-side
  // toggle can re-layout the page instantly without generating a new barcode.
  orientation: orientationProp = null,
}) {
  const snapshot = printRecord?.snapshot || {};
  const sourceRows = Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;
  const groups = resolveGroups(sourceRows);

  // If the caller passes a visible-columns list (from the index page's column
  // visibility settings), only render those columns. No list (or an empty
  // one) falls back to showing every column, same as before. The SL column
  // isn't a toggleable on-screen column, so it always renders.
  const activeColumns =
    Array.isArray(visibleColumnLabels) && visibleColumnLabels.length
      ? STOCK_COLUMNS.filter(
          (col) =>
            col.key === "sl" ||
            (col.matchLabels || [col.label]).some((matchLabel) => visibleColumnLabels.includes(matchLabel))
        )
      : STOCK_COLUMNS;

  const resolvedExpandAll = snapshot?.expandAllRows ?? expandAllRows;
  const expandedSourceIds = Array.isArray(snapshot?.expandedRowIds) && snapshot.expandedRowIds.length
    ? snapshot.expandedRowIds
    : expandedRowIds;
  const expandedSet = new Set((expandedSourceIds || []).map((id) => String(id)));

  // Priority: explicit prop (live viewer toggle) > snapshot (baked into a
  // generated barcode record) > static document config > landscape default.

const orientation =
  String(
    orientationProp ||
      snapshot?.orientation ||
      config?.orientation ||
      "portrait",
  ).toLowerCase() === "landscape"
    ? "landscape"
    : "portrait";
  const companyName = config?.companyName || "Supply Chain";
  const reportTitle = snapshot?.reportTitle || config?.reportTitle || "Current Stock Summary Report";

  const totalSkus = groups.length;

  // Invoice-style grand total block — mirrors StockGrandTotalBar.
  const totalAvailableQty = groups.reduce((sum, g) => sum + Number(g.totalAvailableQty || 0), 0);
  const totalReservedQty = groups.reduce((sum, g) => sum + Number(g.totalReservedQty || 0), 0);
  const totalInCustodyQty = groups.reduce((sum, g) => sum + Number(g.totalInCustodyQty || 0), 0);
  const grandTotalWithReserved = groups.reduce((sum, g) => sum + Number(g.grandTotalWithReserved || 0), 0);
  const grandTotalAvailableOnly = groups.reduce((sum, g) => sum + Number(g.grandTotalAvailableOnly || 0), 0);

  // Priority: snapshot (baked into a generated barcode record, so the
  // filters used at generation time stay correct even if the live filter
  // bar changes afterward) > the live filters prop from the index page.
  const resolvedFilters = snapshot?.searchParams || filters;
  const filtersLabel = formatFilters(resolvedFilters);

  return (
    <Document>
      <Page size="A4" orientation={orientation} style={styles.page} wrap>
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
          </View>

          <View style={styles.statsPanel}>
            <Text style={styles.statLabel}>Filter Applied</Text>
            <Text style={styles.filterValue}>{filtersLabel || "None"}</Text>
          </View>
        </View>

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
                  col.headerLarge ? styles.headerCellTextLarge : null,
                  col.align === "right" ? styles.headerCellTextRight : null,
                ]}
              >
                {col.label}
              </Text>
            </View>
          ))}
        </View>

        {groups.length > 0 ? (
          groups.map((group, rowIndex) => {
            // printReadyGroupedStocks (the index page's live rows) already
            // carries a correct isExpanded flag per product, computed from
            // the exact same expandedProductIds Set at the exact same
            // moment — trust it directly instead of re-deriving expand
            // state here via an id round-trip, which can silently drift
            // out of sync. Only fall back to the id-set match for sources
            // that don't carry that flag (e.g. a raw, non-grouped preview).
            const isExpanded =
              resolvedExpandAll ||
              (typeof group.isExpanded === "boolean"
                ? group.isExpanded
                : expandedSet.has(String(group.id)));

            return (
              <View key={group.id || rowIndex} wrap={false}>
                <View
                  style={[
                    styles.productRow,
                    rowIndex % 2 === 1 ? styles.productRowAlt : null,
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
                      {col.render(group, isExpanded, rowIndex)}
                    </View>
                  ))}
                </View>

                {isExpanded ? (
                  <View style={styles.expandWrap}>
                    <Text style={styles.expandTitle}>
                      Sector / batch breakdown — {group.productName}
                    </Text>

                    <View style={styles.expandHeaderRow}>
                      {expandColumnLabels.map((label, index) => (
                        <View
                          key={label}
                          style={[
                            styles.expandHeaderCell,
                            { flex: expandColumnWidths[index] },
                            index === expandColumnLabels.length - 1 ? styles.expandHeaderCellLast : null,
                          ]}
                        >
                          <Text style={styles.expandHeaderText}>{label}</Text>
                        </View>
                      ))}
                    </View>

                    {(group.rows || []).length === 0 ? (
                      <Text style={styles.expandEmptyText}>No sector-level stock lines.</Text>
                    ) : (
                      group.rows.map((row, index) => {
                        const typePalette = getStockTypePalette(row);
                        return (
                          <View
                            key={row.id || `${row.sectorId}-${row.batchNo || "na"}-${index}`}
                            style={[styles.expandRow, index % 2 === 1 ? styles.expandRowAlt : null]}
                            wrap={false}
                          >
                            <View style={[styles.expandCell, { flex: expandColumnWidths[0] }]}>
                              <View style={[styles.pill, { backgroundColor: typePalette.backgroundColor, borderColor: typePalette.borderColor }]}>
                                <Text style={[styles.pillText, { color: typePalette.color }]}>
                                  {typePalette.label}
                                </Text>
                              </View>
                            </View>
                            <View style={[styles.expandCell, { flex: expandColumnWidths[1] }]}>
                              <Text style={styles.expandCellText}>{row.sectorName || "-"}</Text>
                            </View>
                            <View style={[styles.expandCell, { flex: expandColumnWidths[2] }]}>
                              <Text style={styles.expandCellText}>{row.batchNo || "-"}</Text>
                            </View>
                            <View style={[styles.expandCell, { flex: expandColumnWidths[3] }]}>
                              <Text style={[styles.expandCellText, styles.cellTextRight]}>
                                {formatNumber(row.reservedQty)}
                              </Text>
                            </View>
                            <View style={[styles.expandCell, { flex: expandColumnWidths[4] }]}>
                              <Text style={[styles.expandCellText, styles.cellTextRight]}>
                                {formatNumber(row.availableQty)}
                              </Text>
                            </View>
                            <View style={[styles.expandCell, { flex: expandColumnWidths[5] }]}>
                              <Text
                                style={[
                                  styles.expandCellText,
                                  row.isExpired
                                    ? { color: "#be123c", fontWeight: "bold" }
                                    : row.isExpiringSoon
                                      ? { color: "#b45309", fontWeight: "bold" }
                                      : null,
                                ]}
                              >
                                {formatDate(row.expiryDate)}
                              </Text>
                            </View>
                            <View style={[styles.expandCell, { flex: expandColumnWidths[6] }]}>
                              <Text style={[styles.expandCellText, styles.cellTextRight]}>
                                {formatCurrency(row.unitCost)}
                              </Text>
                            </View>
                            <View style={[styles.expandCell, { flex: expandColumnWidths[7] }, styles.expandCellLast]}>
                              <Text style={[styles.expandCellText, styles.cellTextRight]}>
                                {formatCurrency(row.totalValue)}
                              </Text>
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>
                ) : null}
              </View>
            );
          })
        ) : (
          <Text style={styles.emptyState}>No stock records found.</Text>
        )}

        {groups.length > 0 ? (
          <View style={[styles.productRow, styles.totalsFooterRow]} wrap={false}>
            {activeColumns.map((col, index) => {
              const isLast = index === activeColumns.length - 1;
              let content = null;

              if (col.key === "product") {
                content = (
                  <Text style={styles.totalsFooterLabel}>
                    Grand Total — {totalSkus} SKU{totalSkus === 1 ? "" : "s"}
                  </Text>
                );
              } else if (col.total) {
                content = (
                  <Text
                    style={[
                      styles.totalsFooterValue,
                      col.totalColor ? { color: col.totalColor } : null,
                    ]}
                  >
                    {col.total({ totalAvailableQty, totalInCustodyQty, grandTotalWithReserved, grandTotalAvailableOnly })}
                  </Text>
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
        ) : null}

        <View style={styles.totalsBreakdownWrap}>
          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>Total SKUs</Text>
            <Text style={styles.totalsValue}>{formatNumber(totalSkus)}</Text>
          </View>
          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>Available Qty</Text>
            <Text style={styles.totalsValue}>{formatNumber(totalAvailableQty)}</Text>
          </View>
          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>Reserved Qty</Text>
            <Text style={styles.totalsValue}>{formatNumber(totalReservedQty)}</Text>
          </View>
          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>Grand Total (Incl. Reserved)</Text>
            <Text style={styles.totalsValue}>{formatCurrency(grandTotalWithReserved)}</Text>
          </View>
          <View style={[styles.totalsRow, styles.totalsRowLast, styles.totalsHighlight]}>
            <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>
              Grand Total (Available Only)
            </Text>
            <Text style={[styles.totalsValue, { color: "#047857" }]}>
              {formatCurrency(grandTotalAvailableOnly)}
            </Text>
          </View>
        </View>

        <PdfPrintAuditFooter
          printRecord={printRecord}
          leftText="SCM current stock verification report"
        />
      </Page>
    </Document>
  );
}

export default CurrentStockPrint;