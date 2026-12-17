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
  fallbackText: {
    fontSize: 7,
    color: "#64748b",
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
  continuationHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  continuationTitle: {
    fontSize: 9.5,
    fontWeight: "bold",
    color: "#0f172a",
  },
  continuationMeta: {
    fontSize: 7.5,
    color: "#64748b",
  },
  filterPanel: {
    marginTop: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#f8fafc",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  filterPanelLabel: {
    fontSize: 6.8,
    fontWeight: "bold",
    color: "#64748b",
    letterSpacing: 0.4,
  },
  filterChipsRow: {
    marginTop: 6,
    flexDirection: "row",
    flexWrap: "wrap",
  },
  filterChip: {
    borderWidth: 1,
    borderColor: "#93c5fd",
    backgroundColor: "#dbeafe",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 6,
    marginBottom: 4,
  },
  filterChipText: {
    fontSize: 7.2,
    fontWeight: "bold",
    color: "#1d4ed8",
  },
  noFilterText: {
    marginTop: 6,
    fontSize: 7.5,
    color: "#64748b",
  },
  tableWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    overflow: "hidden",
    backgroundColor: "#ffffff",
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
  requestRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  requestRowAlt: {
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
  requestCode: {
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
  pill: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pillText: {
    fontSize: 6.7,
    fontWeight: "bold",
  },
  itemLine: {
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
    paddingVertical: 5,
  },
  itemLineLast: {
    borderBottomWidth: 0,
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  itemName: {
    fontSize: 7.3,
    fontWeight: "bold",
    color: "#0f172a",
  },
  itemQty: {
    fontSize: 7,
    fontWeight: "bold",
    textAlign: "right",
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
  totalsAlignRow: {
    marginTop: 10,
    flexDirection: "row",
  },
  totalsBreakdownWrap: {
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
    fontSize: 8,
    color: "#03010e",
  },
  totalsValue: {
    fontSize: 8,
    fontWeight: "bold",
  },
  totalsHighlight: {
    backgroundColor: "#eef2ff",
  },
});

// Mirrors the column `id`s in VendorTable.jsx (minus the non-data "action"
// column) so the print output can be filtered against whatever the person
// currently has checked in the table's "Visible Columns" panel. Keep these
// ids in sync with VendorTable.jsx if columns are ever added/renamed there.
const PRINT_COLUMN_DEFS = [
  { id: "id", label: "ID", flex: 0.6 },
  { id: "vendor-info", label: "Vendor Info", flex: 1.6 },
  { id: "contact-address", label: "Contact / Address", flex: 1.2 },
  { id: "bank-details", label: "Bank Details", flex: 1.1 },
  { id: "compliance", label: "Compliance", flex: 1.0 },
  { id: "capability", label: "Capability", flex: 1.0 },
  { id: "contract", label: "Contract", flex: 1.0 },
  { id: "contract-items", label: "Contract Items", flex: 1.3 },
  { id: "kpi", label: "KPI", flex: 1.2 },
  { id: "audit", label: "Audit", flex: 1.0 },
];
// Used only when no visibleColumnIds are supplied at all (e.g. printing this
// component outside the vendor index page). Matches VendorTable's own
// DEFAULT_HIDDEN_COLUMN_IDS so the two stay consistent out of the box.
const DEFAULT_VISIBLE_PRINT_COLUMN_IDS = ["id", "vendor-info", "contact-address", "bank-details", "compliance", "capability", "contract", "contract-items"];

function VendorPrint({
  data = [],
  printRecord = null,
  config = null,
  filters = {},
  orientation: orientationProp = null,
  visibleColumnIds = null,
}) {
  const snapshot = printRecord?.snapshot || {};

  const orientation = resolvePrintOrientation(orientationProp, snapshot, config, "portrait");

  // Only render the columns the person currently has visible in the table.
  // If the caller doesn't pass visibleColumnIds at all, fall back to a
  // sensible default rather than showing every column (or none).
  const activeColumnIds = Array.isArray(visibleColumnIds)
    ? visibleColumnIds
    : DEFAULT_VISIBLE_PRINT_COLUMN_IDS;

  const columnsToRender = (() => {
    const matched = PRINT_COLUMN_DEFS.filter((col) => activeColumnIds.includes(col.id));
    // Never render a completely empty table (e.g. every column momentarily
    // toggled off) - fall back to the default set as a safety net.
    if (matched.length > 0) return matched;
    return PRINT_COLUMN_DEFS.filter((col) => DEFAULT_VISIBLE_PRINT_COLUMN_IDS.includes(col.id));
  })();

  function chunkRows(rows = [], size = 4) {
    if (!rows.length) return [[]];
    const chunks = [];
    for (let i = 0; i < rows.length; i += size) {
      chunks.push(rows.slice(i, i + size));
    }
    return chunks;
  }

  function formatDate(value, pattern = "DD MMM YYYY") {
    if (!value) return "-";
    const parsed = dayjs(value);
    return parsed.isValid() ? parsed.format(pattern) : "-";
  }

  function formatMoney(value, currency = "BDT") {
    return `${currency === "BDT" ? "Tk" : currency} ${Number(value || 0).toLocaleString()}`;
  }

  function humanize(value) {
    const text = String(value || "").trim();
    if (!text) return "-";
    return text.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function getVendorCode(row = {}) {
    return row?.vendor_code || row?.vendorCode || "-";
  }

  function getLegalName(row = {}) {
    return row?.legal_name || row?.legalName || row?.display_name || row?.displayName || "Unnamed Vendor";
  }

  function getCategory(row = {}) {
    return row?.vendor_category || row?.category || row?.profileCategory || "-";
  }

  function getType(row = {}) {
    return row?.vendor_type || row?.type || row?.businessType || "-";
  }

  function getContact(row = {}) {
    return {
      phone: row?.contact?.phone || row?.phone || "-",
      email: row?.contact?.email || row?.email || "-",
    };
  }

  function getCompliance(row = {}) {
    return {
      tin: row?.compliance?.tin || row?.tin_no || "-",
      bin: row?.compliance?.bin || row?.bin_no || "-",
      vat: row?.compliance?.vat || row?.vat_no || "-",
      tradeLicense: row?.compliance?.tradeLicense || row?.trade_license_no || "-",
    };
  }

  function getContractItems(row = {}) {
    return Array.isArray(row?.contractItems) ? row.contractItems : [];
  }

  function getBankDetails(row = {}) {
    return row?.bankDetails || null;
  }

  function getCapability(row = {}) {
    return row?.capability || null;
  }

  function getKpi(row = {}) {
    return row?.latestKpi || row?.latest_kpi || null;
  }

  function getAudit(row = {}) {
    return {
      createdBy: row?.audit?.created_by || row?.created_by || "-",
      updatedBy: row?.audit?.updated_by || row?.updated_by || "-",
      createdAt: formatDate(row?.audit?.created_at || row?.created_at),
      updatedAt: formatDate(row?.audit?.updated_at || row?.updated_at),
    };
  }

  function getApprovalPalette(status = "") {
    switch (String(status || "").toLowerCase()) {
      case "approved":
        return { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" };
      case "pending":
      case "pending_approval":
        return { backgroundColor: "#dbeafe", borderColor: "#93c5fd", color: "#1d4ed8" };
      case "rejected":
        return { backgroundColor: "#fee2e2", borderColor: "#fca5a5", color: "#b91c1c" };
      default:
        return { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" };
    }
  }

  function getStatusPalette(status = "") {
    switch (String(status || "").toLowerCase()) {
      case "active":
        return { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" };
      case "inactive":
      case "suspended":
        return { backgroundColor: "#fee2e2", borderColor: "#fca5a5", color: "#b91c1c" };
      case "blacklisted":
        return { backgroundColor: "#fee2e2", borderColor: "#fca5a5", color: "#7f1d1d" };
      default:
        return { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#475569" };
    }
  }

  function getRiskPalette(risk = "") {
    switch (String(risk || "").toLowerCase()) {
      case "high":
        return { backgroundColor: "#fee2e2", borderColor: "#fecaca", color: "#b91c1c" };
      case "medium":
        return { backgroundColor: "#fef3c7", borderColor: "#fde68a", color: "#b45309" };
      case "low":
        return { backgroundColor: "#dcfce7", borderColor: "#86efac", color: "#166534" };
      default:
        return { backgroundColor: "#e0f2fe", borderColor: "#bae6fd", color: "#0369a1" };
    }
  }

  function renderColumnBody(colId, row, ctx) {
  switch (colId) {
    case "id": {
      return (
        <Text style={styles.requestCode}>
          {row?.id || "-"}
        </Text>
      );
    }

    case "vendor-info": {
      const approvalPalette = getApprovalPalette(row?.approval_status || row?.approvalStatus);
      const riskPalette = getRiskPalette(row?.risk_level);
      const statusPalette = getStatusPalette(row?.status);
      return (
        <>
          <Text style={styles.requestCode}>
            {ctx.absoluteIndex}. {getVendorCode(row)}
          </Text>
          <View style={[styles.pill, { marginTop: 5, ...approvalPalette }]}>
            <Text style={[styles.pillText, { color: approvalPalette.color }]}>
              {String(row?.approval_status || row?.approvalStatus || "pending").toUpperCase()}
            </Text>
          </View>
          <Text style={styles.bodyText}>{getLegalName(row)}</Text>
          <Text style={styles.bodySubText}>Company: {row?.company?.name || "N/A"}</Text>
          <Text style={styles.bodyText}>Vendor Category: {humanize(getCategory(row))}</Text>
          <Text style={styles.bodyText}>Vendor Type: {humanize(getType(row))}</Text>
          <View style={[styles.pill, { marginTop: 4, ...riskPalette }]}>
            <Text style={[styles.pillText, { color: riskPalette.color }]}>
              {String(row?.risk_level || "n/a").toUpperCase()} RISK
            </Text>
          </View>
          <Text style={styles.bodySubText}>
            Terms: {row?.payment_term_days ?? row?.paymentTermDays ?? 0} days
          </Text>
          <View style={[styles.pill, { marginTop: 4, ...statusPalette }]}>
            <Text style={[styles.pillText, { color: statusPalette.color }]}>
              {String(row?.status || "inactive").replace(/_/g, " ").toUpperCase()}
            </Text>
          </View>
          <Text style={styles.totalValue}>{formatMoney(row?.credit_limit, ctx.currency)}</Text>
          <Text style={styles.bodySubText}>Credit Limit</Text>
        </>
      );
    }

    case "contact-address": {
      const contact = getContact(row);
      return (
        <>
          <Text style={styles.bodyText}>{contact.phone}</Text>
          <Text style={styles.bodySubText}>{contact.email}</Text>
        </>
      );
    }

    case "bank-details": {
      const bank = getBankDetails(row);
      if (!bank) return <Text style={styles.bodySubText}>No bank info</Text>;
      return (
        <>
          <Text style={styles.bodyText}>{bank.bank_name || "-"}</Text>
          <Text style={styles.bodySubText}>Branch: {bank.branch_name || "-"}</Text>
          <Text style={styles.bodySubText}>Acc: {bank.account_no || "-"}</Text>
          <Text style={styles.bodySubText}>Routing: {bank.routing_no || "-"}</Text>
          <Text style={styles.bodySubText}>SWIFT: {bank.swift_code || "-"}</Text>
        </>
      );
    }

    case "compliance": {
      const compliance = getCompliance(row);
      return (
        <>
          <Text style={styles.bodySubText}>TIN: {compliance.tin}</Text>
          <Text style={styles.bodySubText}>BIN: {compliance.bin}</Text>
          <Text style={styles.bodySubText}>VAT: {compliance.vat}</Text>
          <Text style={styles.bodySubText}>Trade: {compliance.tradeLicense}</Text>
        </>
      );
    }

    case "capability": {
      const capability = getCapability(row);
      if (!capability) return <Text style={styles.bodySubText}>No capability</Text>;
      return (
        <>
          <Text style={styles.bodyText}>Group: {humanize(capability.vendor_group)}</Text>
          <Text style={styles.bodySubText}>Level: {humanize(capability.capability_level)}</Text>
          <Text style={styles.bodySubText}>Lead Days: {capability.default_lead_days ?? "-"}</Text>
          <Text style={styles.bodySubText}>MOQ: {capability.moq ?? "-"}</Text>
        </>
      );
    }

    case "contract": {
      return (
        <Text style={styles.bodySubText}>
          Contract: {row?.contracts?.contract_no || "N/A"}
        </Text>
      );
    }

    case "contract-items": {
      const previewItems = getContractItems(row).slice(0, 4);
      if (previewItems.length === 0) {
        return <Text style={styles.bodySubText}>No contract items</Text>;
      }
      return previewItems.map((item, i) => (
        <View
          key={i}
          style={[styles.itemLine, i === previewItems.length - 1 ? styles.itemLineLast : null]}
        >
          <View style={styles.itemHeader}>
            <Text style={styles.itemName}>Product #{item?.product_name ?? "-"}</Text>
            <Text style={styles.itemQty}>{formatMoney(item?.contract_price, ctx.currency)}</Text>
          </View>
        </View>
      ));
    }

    case "kpi": {
      const kpi = getKpi(row);
      if (!kpi) return <Text style={styles.bodySubText}>No KPI data</Text>;
      return (
        <>
          <Text style={styles.bodySubText}>
            Period: {kpi.period?.month}/{kpi.period?.year}
          </Text>
          <Text style={styles.bodySubText}>
            PO: {kpi.volume?.poCount ?? "-"} | GRN: {kpi.volume?.grnCount ?? "-"}
          </Text>
          <Text style={styles.bodySubText}>On-Time: {kpi.performance?.onTimeRate ?? "-"}</Text>
          <Text style={styles.bodySubText}>QC Pass: {kpi.performance?.qcPassRate ?? "-"}</Text>
        </>
      );
    }

    case "audit": {
      const audit = getAudit(row);
      return (
        <>
          <Text style={styles.bodySubText}>Created: {audit.createdBy}</Text>
          <Text style={styles.bodySubText}>{audit.createdAt}</Text>
          <Text style={styles.bodySubText}>Updated: {audit.updatedBy}</Text>
          <Text style={styles.bodySubText}>{audit.updatedAt}</Text>
        </>
      );
    }

    default:
      return null;
  }
}

  const rows =
    Array.isArray(snapshot?.rows) && snapshot.rows.length ? snapshot.rows : data;
  const rowsPerPage = Math.max(1, Number(config?.rowsPerPage) || 4);
  const rowChunks = chunkRows(rows, rowsPerPage);

  const totalCreditLimit = rows.reduce(
    (sum, row) => sum + Number(row?.credit_limit || 0),
    0,
  );

  const subtotal = totalCreditLimit;
  const taxRate = Number(config?.taxRate || 0);
  const taxAmount = (subtotal * taxRate) / 100;
  const discount = Number(config?.discount || 0);
  const other = Number(config?.other || 0);
  const grandTotal = subtotal + taxAmount + other - discount;

  // Totals box should hug the right edge under whichever columns are
  // actually visible - span the last one or two rendered columns rather
  // than a fixed index, so it stays aligned no matter which columns the
  // person has toggled on in the table.
  const totalsSpanCount = Math.min(2, columnsToRender.length);
  const totalsBoxFlex = columnsToRender
    .slice(columnsToRender.length - totalsSpanCount)
    .reduce((sum, col) => sum + col.flex, 0);
  const totalsSpacerFlex = columnsToRender
    .slice(0, columnsToRender.length - totalsSpanCount)
    .reduce((sum, col) => sum + col.flex, 0);

  const companyName = config?.companyName || "Supply Chain";
  const reportTitle =
    snapshot?.reportTitle || config?.reportTitle || "Vendor Directory Report";

  const preparedBy = printRecord?.craetedBy?.name || rows[0]?.created_by || "N/A";
  const reviewedBy = printRecord?.submittedBy?.name || "N/A";
  const approvedBy = printRecord?.approvedBy?.name || rows[0]?.updated_by || "N/A";

  function getFilterEntries(filters = {}) {
    const entries = [];
    if (filters.search) entries.push(`Search: ${filters.search}`);
    if (filters.status) entries.push(`Status: ${humanize(filters.status)}`);
    if (filters.category) entries.push(`Category: ${humanize(filters.category)}`);
    if (filters.vendorType) entries.push(`Type: ${humanize(filters.vendorType)}`);
    if (filters.riskLevel) entries.push(`Risk: ${humanize(filters.riskLevel)}`);
    if (filters.companyId) entries.push("Company");

    if (filters.startDate || filters.endDate) {
      entries.push(
        `${filters.dateRangeType === "created" ? "Created" : "Contract"}: ${filters.startDate || "..."} → ${filters.endDate || "..."}`,
      );
    }

    return entries;
  }

  const filterEntries = getFilterEntries(filters);

  return (
    <Document>
      {rowChunks.map((pageRows, pageIndex) => {
        const isLastPage = pageIndex === rowChunks.length - 1;

        return (
          <Page
            key={`page-${pageIndex}`}
            size="A4"
            orientation={orientation}
            style={styles.page}
          >
            {pageIndex === 0 ? (
              <>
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
                </View>

                <View style={styles.filterPanel}>
                  <Text style={styles.filterPanelLabel}>FILTERS APPLIED FOR THIS PRINT</Text>
                  {filterEntries.length ? (
                    <View style={styles.filterChipsRow}>
                      {filterEntries.map((entry) => (
                        <View key={entry} style={styles.filterChip}>
                          <Text style={styles.filterChipText}>{entry}</Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.noFilterText}>No filters applied — showing all records.</Text>
                  )}
                </View>
              </>
            ) : (
              <View style={styles.continuationHeader}>
                <Text style={styles.continuationTitle}>{reportTitle}</Text>
                <Text style={styles.continuationMeta}>
                  Page {pageIndex + 1} of {rowChunks.length}
                </Text>
              </View>
            )}

            {/* Table - columns mirror whatever is currently visible in the
                VendorTable "Visible Columns" panel */}
            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {columnsToRender.map((col, index) => (
                  <View
                    key={col.id}
                    style={[
                      styles.headerCell,
                      { flex: col.flex },
                      index === columnsToRender.length - 1 ? styles.headerCellLast : null,
                    ]}
                  >
                    <Text style={styles.headerCellText}>{col.label}</Text>
                  </View>
                ))}
              </View>

              {pageRows.length > 0 ? (
                pageRows.map((row, rowIndex) => {
                  const absoluteIndex = pageIndex * rowsPerPage + rowIndex + 1;
                  const currency = row?.default_currency || row?.defaultCurrency || "BDT";
                  const ctx = { absoluteIndex, currency };

                  return (
                    <View
                      key={rowIndex}
                      style={[
                        styles.requestRow,
                        rowIndex % 2 === 1 ? styles.requestRowAlt : null,
                      ]}
                      wrap={false}
                    >
                      {columnsToRender.map((col, index) => (
                        <View
                          key={col.id}
                          style={[
                            styles.cell,
                            { flex: col.flex },
                            index === columnsToRender.length - 1 ? styles.cellLast : null,
                          ]}
                        >
                          {renderColumnBody(col.id, row, ctx)}
                        </View>
                      ))}
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No data available.</Text>
              )}
            </View>

            {/* Totals breakdown - only on the last page, and aligned under
                last one or two currently-visible print columns, so it never
                drifts when columns are toggled on/off in the table. */}
            {isLastPage && rows.length > 0 && (
              <View style={styles.totalsAlignRow}>
                <View style={{ flex: totalsSpacerFlex }} />
                <View
                  style={[
                    styles.totalsBreakdownWrap,
                    { flex: totalsBoxFlex },
                  ]}
                >
                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Subtotal (Credit Limits)</Text>
                    <Text style={styles.totalsValue}>{formatMoney(subtotal)}</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Tax Rate</Text>
                    <Text style={styles.totalsValue}>{taxRate}%</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Tax</Text>
                    <Text style={styles.totalsValue}>{formatMoney(taxAmount)}</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Discount</Text>
                    <Text style={styles.totalsValue}>{formatMoney(discount)}</Text>
                  </View>

                  <View style={styles.totalsRow}>
                    <Text style={styles.totalsLabel}>Other</Text>
                    <Text style={styles.totalsValue}>{formatMoney(other)}</Text>
                  </View>

                  <View style={[styles.totalsRow, styles.totalsRowLast, styles.totalsHighlight]}>
                    <Text style={[styles.totalsLabel, { fontWeight: "bold" }]}>Total</Text>
                    <Text style={[styles.totalsValue]}>{formatMoney(grandTotal)}</Text>
                  </View>
                </View>
              </View>
            )}

            {/* Footer Totals & Signatures - Only on last page */}
            {isLastPage && rows.length > 0 && (
              <>
                <View style={styles.totalsBar}>
                  <Text style={{ fontSize: 8, fontWeight: "bold" }}>
                    Grand Totals ({rows.length} Vendors)
                  </Text>
                  <Text style={styles.totalsAmount}>{formatMoney(totalCreditLimit)}</Text>
                </View>

                <View style={styles.signatureRow}>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Prepared By</Text>
                    <Text style={styles.signatureSubText}>{preparedBy}</Text>
                  </View>
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureText}>Reviewed By</Text>
                    <Text style={styles.signatureSubText}>{reviewedBy}</Text>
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
              leftText="SCM vendor directory verification report"
            />
          </Page>
        );
      })}
    </Document>
  );
}

export default VendorPrint;