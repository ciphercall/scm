import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import logo from "../../assets/images/logo/scm-logo.png";

const OFFICE_ADDRESS = "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.";

const styles = StyleSheet.create({
  page: {
    paddingTop: 20,
    paddingBottom: 34,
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
    width: 150,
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
    paddingHorizontal: 12,
    alignItems: "center",
  },
  companyName: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#0f172a",
    textAlign: "center",
  },
  companyMeta: {
    marginTop: 3,
    fontSize: 7.5,
    color: "#475569",
    textAlign: "center",
  },
  barcodeCol: {
    width: 150,
    alignItems: "flex-end",
  },
  reportTitleBanner: {
    marginTop: 14,
    marginBottom: 10,
    backgroundColor: "#0f172a",
    paddingVertical: 5,
    borderRadius: 4,
  },
  reportTitleText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "bold",
    textAlign: "center",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  gridInfoBlock: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 6,
    marginBottom: 12,
    backgroundColor: "#f8fafc",
    overflow: "hidden",
  },
  infoColumn: {
    flex: 1,
    padding: 8,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  infoColumnLast: {
    borderRightWidth: 0,
  },
  infoRow: {
    flexDirection: "row",
    marginBottom: 4,
  },
  infoLabel: {
    width: 85,
    color: "#64748b",
    fontWeight: "bold",
    fontSize: 7.5,
  },
  infoValue: {
    flex: 1,
    color: "#0f172a",
    fontSize: 7.5,
  },
  sectionLabel: {
    fontSize: 8,
    fontWeight: "bold",
    color: "#0f172a",
    marginTop: 12,
    marginBottom: 4,
    textTransform: "uppercase",
  },
  tableWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 4,
    overflow: "hidden",
    marginTop: 6,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#0f172a",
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
    fontSize: 7,
    fontWeight: "bold",
    color: "#ffffff",
    textTransform: "uppercase",
  },
  headerCellTextRight: {
    fontSize: 7,
    fontWeight: "bold",
    color: "#ffffff",
    textAlign: "right",
    textTransform: "uppercase",
  },
  snapshotRow: {
    flexDirection: "row",
    backgroundColor: "#ffffff",
  },
  snapshotCell: {
    paddingHorizontal: 6,
    paddingVertical: 7,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  snapshotCellLast: {
    borderRightWidth: 0,
  },
  snapshotLine: {
    fontSize: 6.8,
    color: "#334155",
    marginBottom: 2,
  },
  snapshotLineBold: {
    fontSize: 7.2,
    fontWeight: "bold",
    color: "#0f172a",
    marginBottom: 2,
  },
  snapshotLineMuted: {
    fontSize: 6.5,
    color: "#64748b",
    marginBottom: 2,
  },
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 2,
    marginBottom: 2,
  },
  pillBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 0.5,
    marginRight: 3,
    marginBottom: 2,
  },
  pillText: {
    fontSize: 6.2,
    fontWeight: "bold",
    textTransform: "uppercase",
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
    color: "#0f172a",
  },
  itemTextBold: {
    fontSize: 7.2,
    fontWeight: "bold",
    color: "#0f172a",
  },
  itemTextRight: {
    fontSize: 7.2,
    color: "#0f172a",
    textAlign: "right",
  },
  emptyState: {
    padding: 16,
    textAlign: "center",
    color: "#64748b",
    fontSize: 8,
  },
  totalsBar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingVertical: 6,
    paddingHorizontal: 8,
    backgroundColor: "#f8fafc",
    borderTopWidth: 1,
    borderTopColor: "#cbd5e1",
  },
  totalsText: {
    fontSize: 8,
    color: "#475569",
    marginLeft: 16,
  },
  totalsValue: {
    fontWeight: "bold",
    color: "#0f172a",
  },
  signatureRow: {
    marginTop: 35,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  signatureBox: {
    width: 160,
    alignItems: "center",
  },
  signatureLine: {
    width: "100%",
    borderTopWidth: 1,
    borderTopColor: "#0f172a",
    marginBottom: 4,
  },
  signatureText: {
    fontSize: 7.5,
    fontWeight: "bold",
    color: "#0f172a",
  },
  signatureSubText: {
    fontSize: 7,
    color: "#64748b",
    marginTop: 1,
  },
});

const snapshotColumnWidths = [1.25, 1.25, 1.1, 1, 1, 1.15];
const contractColumnWidths = [2.4, 1.2, 1, 1.4];

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatMoney(value) {
  return `${symbol}${Number(value || 0).toLocaleString()}`;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function getVendor(printRecord = null, data = []) {
  const sourceVendor = data?.[0] || null;
  const snapshotVendor = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotVendor) return sourceVendor;
  if (!sourceVendor) return snapshotVendor;

  return {
    ...sourceVendor,
    ...snapshotVendor,
    company: {
      ...(sourceVendor?.company || {}),
      ...(snapshotVendor?.company || {}),
    },
  };
}

function getVendorCode(vendor = {}) {
  return vendor?.vendor_code || vendor?.vendorCode || "-";
}

function getLegalName(vendor = {}) {
  return vendor?.legal_name || vendor?.legalName || "-";
}

function getDisplayName(vendor = {}) {
  return vendor?.display_name || vendor?.displayName || "-";
}

function getCategory(vendor = {}) {
  return vendor?.vendor_category || vendor?.category || vendor?.profileCategory || "-";
}

function getType(vendor = {}) {
  return vendor?.vendor_type || vendor?.type || vendor?.businessType || "-";
}

function getStatusPalette(status = "") {
  switch (String(status || "").toLowerCase()) {
    case "active":
    case "approved":
      return { bg: "#dcfce7", border: "#86efac", text: "#166534" };
    case "pending":
    case "pending_approval":
    case "draft":
      return { bg: "#dbeafe", border: "#93c5fd", text: "#1d4ed8" };
    case "inactive":
    case "suspended":
    case "rejected":
    case "blacklisted":
      return { bg: "#fee2e2", border: "#fca5a5", text: "#b91c1c" };
    default:
      return { bg: "#f1f5f9", border: "#cbd5e1", text: "#475569" };
  }
}

function getCompliance(vendor = {}) {
  return {
    tin: vendor?.compliance?.tin || vendor?.tin_no || "-",
    bin: vendor?.compliance?.bin || vendor?.bin_no || "-",
    vat: vendor?.compliance?.vat || vendor?.vat_no || "-",
    tradeLicense: vendor?.compliance?.tradeLicense || vendor?.trade_license_no || "-",
  };
}

function getContractItems(vendor = {}) {
  return Array.isArray(vendor?.contractItems) ? vendor.contractItems : [];
}

// Capability data isn't present in the core vendor payload sample; this reads
// from a capability object/array if the API supplies one, and falls back
// gracefully when it doesn't.
function getCapability(vendor = {}) {
  const capability = vendor?.capability || (Array.isArray(vendor?.capabilities) ? vendor.capabilities[0] : null);
  return {
    group: capability?.group || capability?.groupName || null,
    level: capability?.level || null,
    leadDays: capability?.leadDays ?? capability?.lead_days ?? null,
    moq: capability?.moq ?? null,
    catId: capability?.category?.name ?? capability?.categoryId ?? null,
    prodId: capability?.product?.name ?? capability?.productId ?? null,
    count: vendor?.counts?.capabilities ?? 0,
  };
}

function paginateItems(items = [], firstPageSize = 12, nextPageSize = 20) {
  if (!items.length) return [[]];
  const pages = [items.slice(0, firstPageSize)];
  let index = firstPageSize;
  while (index < items.length) {
    pages.push(items.slice(index, index + nextPageSize));
    index += nextPageSize;
  }
  return pages;
}

export default function VendorSinglePrint({ data = [], printRecord = null, config = null, logoSrc = null,orientation = "landscape"   }) {
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const vendor = getVendor(printRecord, data);
  const vendorLogo = logoSrc || vendor?.company?.image || null;
  const vendorCode = getVendorCode(vendor) !== "-" ? getVendorCode(vendor) : (printRecord?.documentNumber || printRecord?.verificationCode || "VEND-PREVIEW");
  const companyName = config?.companyName || vendor?.company?.name || "Supply Chain";
  const currency = vendor?.default_currency || vendor?.defaultCurrency || "BDT";

  const compliance = getCompliance(vendor);
  const capability = getCapability(vendor);
  const contractItems = getContractItems(vendor);
  const itemPages = paginateItems(contractItems);

  const totalContractValue = contractItems.reduce(
    (sum, item) => sum + Number(item?.contract_price || 0),
    0,
  );
  const totalItemCount = Number(vendor?.counts?.contractItems ?? contractItems.length ?? 0);

  const approvalPalette = getStatusPalette(vendor?.approval_status || vendor?.approvalStatus);
  const statusPalette = getStatusPalette(vendor?.status);

  const defaultInfo = vendor?.defaultInfo || {};
  const bankDetails = vendor?.bankDetails || {};

  const preparedBy = printRecord?.craetedBy?.name || vendor?.created_by || "N/A";
  const reviewedBy = printRecord?.submittedBy?.name || "N/A";
  const approvedBy = printRecord?.approvedBy?.name || vendor?.updated_by || "N/A";

  if (!vendor) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No vendor record was available for this preview.</Text>
        </Page>
      </Document>
    );
  }

  return (
    <Document>
      {itemPages.map((pageItems, pageIndex) => {
        const isFirstPage = pageIndex === 0;
        const isLastPage = pageIndex === itemPages.length - 1;

        return (
          <Page
            key={`vendor-single-${pageIndex}`}
            size="A4"
            orientation={pageOrientation} 
            style={styles.page}
          >
            {/* Header */}
            <View style={styles.headerRow}>
              <View style={styles.logoBox}>
                {vendorLogo ? (
                  <Image src={vendorLogo} style={styles.logoImage} />
                ) : logo ? (
                  <Image src={logo} style={styles.logoImage} />
                ) : (
                  <Text style={{ fontSize: 8, color: "#94a3b8" }}>SCM LOGO</Text>
                )}
              </View>
              <View style={styles.companyWrap}>
                <Text style={styles.companyName}>{companyName}</Text>
                <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
                <Text style={styles.companyMeta}>
                  Mobile: 01705463375, 01735-011700, 01763-542551 | Tel: 02-9356947
                </Text>
              </View>
              <View style={styles.barcodeCol}>
                <FakeBarcode
                  value={printRecord?.barcodeValue || printRecord?.verificationCode || vendorCode}
                  w={130}
                  h={16}
                  align="right"
                  codeFontSize={6.5}
                  codeLetterSpacing={0.2}
                />
              </View>
            </View>

            {/* Title banner */}
            <View style={styles.reportTitleBanner}>
              <Text style={styles.reportTitleText}>Vendor Profile Report</Text>
            </View>

            {isFirstPage ? (
              <>
                {/* Quick facts grid */}
                <View style={styles.gridInfoBlock}>
                  <View style={styles.infoColumn}>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Vendor Code:</Text>
                      <Text style={[styles.infoValue, { fontWeight: "bold" }]}>{vendorCode}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Legal Name:</Text>
                      <Text style={styles.infoValue}>{getLegalName(vendor)}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Category:</Text>
                      <Text style={styles.infoValue}>{humanize(getCategory(vendor))}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Type:</Text>
                      <Text style={styles.infoValue}>{humanize(getType(vendor))}</Text>
                    </View>
                  </View>

                  <View style={[styles.infoColumn, styles.infoColumnLast]}>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Approval:</Text>
                      <View style={[styles.pillBadge, { backgroundColor: approvalPalette.bg, borderColor: approvalPalette.border }]}>
                        <Text style={[styles.pillText, { color: approvalPalette.text }]}>
                          {humanize(vendor?.approval_status || vendor?.approvalStatus) || "Pending"}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Status:</Text>
                      <View style={[styles.pillBadge, { backgroundColor: statusPalette.bg, borderColor: statusPalette.border }]}>
                        <Text style={[styles.pillText, { color: statusPalette.text }]}>
                          {humanize(vendor?.status) || "Inactive"}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Credit Limit:</Text>
                      <Text style={[styles.infoValue, { fontWeight: "bold" }]}>{formatMoney(vendor?.credit_limit, currency)}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Payment Terms:</Text>
                      <Text style={styles.infoValue}>{vendor?.payment_term_days ?? vendor?.paymentTermDays ?? 0} days</Text>
                    </View>
                  </View>
                </View>

                {/* Vendor snapshot table - mirrors the on-screen vendor table columns */}
                <Text style={styles.sectionLabel}>Vendor Snapshot</Text>
                <View style={styles.tableWrap}>
                  <View style={styles.tableHeader}>
                    {["Vendor Info", "Contact / Address", "Bank Details", "Compliance", "Capability", "Contract"].map((label, index) => (
                      <View
                        key={label}
                        style={[
                          styles.headerCell,
                          { flex: snapshotColumnWidths[index] },
                          index === snapshotColumnWidths.length - 1 ? styles.headerCellLast : null,
                        ]}
                      >
                        <Text style={styles.headerCellText}>{label}</Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.snapshotRow}>
                    {/* Vendor Info */}
                    <View style={[styles.snapshotCell, { flex: snapshotColumnWidths[0] }]}>
                      <Text style={styles.snapshotLine}>Code: {vendorCode}</Text>
                      <Text style={styles.snapshotLine}>Legal: {getLegalName(vendor)}</Text>
                      <Text style={styles.snapshotLine}>Display: {getDisplayName(vendor)}</Text>
                      <Text style={styles.snapshotLine}>Category: {humanize(getCategory(vendor))}</Text>
                      <Text style={styles.snapshotLine}>Type: {humanize(getType(vendor))}</Text>
                      <Text style={styles.snapshotLine}>Risk: {humanize(vendor?.risk_level)}</Text>
                      <Text style={styles.snapshotLine}>Currency: {currency}</Text>
                      <Text style={styles.snapshotLine}>Pay Term: {vendor?.payment_term_days ?? vendor?.paymentTermDays ?? 0} days</Text>
                      <Text style={styles.snapshotLine}>Credit: {formatMoney(vendor?.credit_limit, currency)}</Text>
                      <View style={styles.pillRow}>
                        <View style={[styles.pillBadge, { backgroundColor: statusPalette.bg, borderColor: statusPalette.border }]}>
                          <Text style={[styles.pillText, { color: statusPalette.text }]}>{humanize(vendor?.status)}</Text>
                        </View>
                        <View style={[styles.pillBadge, { backgroundColor: approvalPalette.bg, borderColor: approvalPalette.border }]}>
                          <Text style={[styles.pillText, { color: approvalPalette.text }]}>{humanize(vendor?.approval_status || vendor?.approvalStatus)}</Text>
                        </View>
                      </View>
                      <Text style={styles.snapshotLineMuted}>Company: {vendor?.company?.name || "-"}</Text>
                    </View>

                    {/* Contact / Address */}
                    <View style={[styles.snapshotCell, { flex: snapshotColumnWidths[1] }]}>
                      <Text style={styles.snapshotLine}>Phone: {vendor?.phone || vendor?.contact?.phone || "-"}</Text>
                      <Text style={styles.snapshotLine}>Email: {vendor?.email || vendor?.contact?.email || "-"}</Text>
                      <Text style={[styles.snapshotLine, { marginTop: 4 }]}>Contact: {defaultInfo?.contact_name || "-"}</Text>
                      <Text style={styles.snapshotLine}>Role: {humanize(defaultInfo?.role)}</Text>
                      <Text style={styles.snapshotLine}>Alt Ph: {defaultInfo?.alt_phone || "-"}</Text>
                      <Text style={[styles.snapshotLineMuted, { marginTop: 4 }]}>
                        {[defaultInfo?.address_line1, defaultInfo?.address_line2].filter(Boolean).join(", ") || "-"}
                      </Text>
                      <Text style={styles.snapshotLineMuted}>City: {defaultInfo?.city || "-"}</Text>
                      <Text style={styles.snapshotLineMuted}>District: {defaultInfo?.district || "-"}</Text>
                      <Text style={styles.snapshotLineMuted}>Postal: {defaultInfo?.postal_code || "-"}</Text>
                      <Text style={styles.snapshotLineMuted}>Country: {defaultInfo?.country_code || "-"}</Text>
                      <Text style={styles.snapshotLineMuted}>Zone: {defaultInfo?.zone || "-"}</Text>
                    </View>

                    {/* Bank Details */}
                    <View style={[styles.snapshotCell, { flex: snapshotColumnWidths[2] }]}>
                      <Text style={styles.snapshotLine}>Bank: {bankDetails?.bank_name || "-"}</Text>
                      <Text style={styles.snapshotLine}>Branch: {bankDetails?.branch_name || "-"}</Text>
                      <Text style={styles.snapshotLine}>Acc Name: {bankDetails?.account_name || "-"}</Text>
                      <Text style={styles.snapshotLine}>Acc No: {bankDetails?.account_no || "-"}</Text>
                      <Text style={styles.snapshotLine}>Routing: {bankDetails?.routing_no || "-"}</Text>
                      <Text style={styles.snapshotLine}>SWIFT: {bankDetails?.swift_code || "-"}</Text>
                      {bankDetails?.is_default ? (
                        <View style={[styles.pillBadge, { backgroundColor: "#dbeafe", borderColor: "#93c5fd", marginTop: 2 }]}>
                          <Text style={[styles.pillText, { color: "#1d4ed8" }]}>Default</Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Compliance */}
                    <View style={[styles.snapshotCell, { flex: snapshotColumnWidths[3] }]}>
                      <Text style={styles.snapshotLine}>TIN: {compliance.tin}</Text>
                      <Text style={styles.snapshotLine}>BIN: {compliance.bin}</Text>
                      <Text style={styles.snapshotLine}>VAT: {compliance.vat}</Text>
                      <Text style={styles.snapshotLine}>Trade: {compliance.tradeLicense}</Text>
                      <Text style={[styles.snapshotLineMuted, { marginTop: 4 }]}>
                        Profile: {vendor?.profile_state?.hasDetailedProfile ? "\u2713 Full profile" : "Partial profile"}
                      </Text>
                    </View>

                    {/* Capability */}
                    <View style={[styles.snapshotCell, { flex: snapshotColumnWidths[4] }]}>
                      {capability.group || capability.level || capability.leadDays !== null ? (
                        <>
                          <Text style={styles.snapshotLine}>Group: {capability.group || "-"}</Text>
                          <Text style={styles.snapshotLine}>Level: {capability.level || "-"}</Text>
                          <Text style={styles.snapshotLine}>Lead Days: {capability.leadDays ?? "-"}</Text>
                          <Text style={styles.snapshotLine}>MOQ: {capability.moq ?? "-"}</Text>
                          <Text style={styles.snapshotLine}>Cat ID: {capability.catId ?? "-"}</Text>
                          <Text style={styles.snapshotLine}>Prod ID: {capability.prodId ?? "-"}</Text>
                          <Text style={styles.snapshotLineMuted}>Capabilities: {capability.count}</Text>
                        </>
                      ) : (
                        <Text style={styles.snapshotLineMuted}>No capability data configured</Text>
                      )}
                    </View>

                    {/* Contract */}
                    <View style={[styles.snapshotCell, { flex: snapshotColumnWidths[5] }, styles.snapshotCellLast]}>
                      <Text style={styles.snapshotLine}>No: {vendor?.contracts?.contract_no || "-"}</Text>
                      <Text style={styles.snapshotLineMuted}>
                        {formatDate(vendor?.contracts?.start_date)} → {formatDate(vendor?.contracts?.end_date)}
                      </Text>
                      <View style={styles.pillRow}>
                        <View style={[styles.pillBadge, { backgroundColor: getStatusPalette(vendor?.contracts?.status).bg, borderColor: getStatusPalette(vendor?.contracts?.status).border }]}>
                          <Text style={[styles.pillText, { color: getStatusPalette(vendor?.contracts?.status).text }]}>
                            {humanize(vendor?.contracts?.status) || "-"}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.snapshotLineMuted}>Items: {totalItemCount}</Text>
                      <Text style={styles.snapshotLineMuted}>Value: {formatMoney(totalContractValue, currency)}</Text>
                    </View>
                  </View>
                </View>
              </>
            ) : null}

            {/* Contract items detail */}
            <Text style={styles.sectionLabel}>Contract Items</Text>
            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                <View style={[styles.headerCell, { flex: contractColumnWidths[0] }]}><Text style={styles.headerCellText}>Product</Text></View>
                <View style={[styles.headerCell, { flex: contractColumnWidths[1] }]}><Text style={styles.headerCellTextRight}>Contract Price</Text></View>
                <View style={[styles.headerCell, { flex: contractColumnWidths[2] }]}><Text style={styles.headerCellTextRight}>Rebate</Text></View>
                <View style={[styles.headerCell, { flex: contractColumnWidths[3] }, styles.headerCellLast]}><Text style={styles.headerCellText}>Notes</Text></View>
              </View>

              {pageItems.length ? (
                pageItems.map((item, index) => (
                  <View
                    key={item?.product_id ?? `${pageIndex}-${index}`}
                    style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                    wrap={false}
                  >
                    <View style={[styles.itemCell, { flex: contractColumnWidths[0] }]}>
                      <Text style={styles.itemTextBold}>
                        {item?.product_name || `Product #${item?.product_id ?? "-"}`}
                      </Text>
                    </View>
                    <View style={[styles.itemCell, { flex: contractColumnWidths[1] }]}>
                      <Text style={styles.itemTextRight}>{formatMoney(item?.contract_price, currency)}</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: contractColumnWidths[2] }]}>
                      <Text style={styles.itemTextRight}>{Number(item?.rebate || 0)}%</Text>
                    </View>
                    <View style={[styles.itemCell, { flex: contractColumnWidths[3] }, styles.itemCellLast]}>
                      <Text style={styles.itemText}>-</Text>
                    </View>
                  </View>
                ))
              ) : (
                <Text style={styles.emptyState}>No contract items were available for this vendor.</Text>
              )}

              <View style={styles.totalsBar}>
                <Text style={styles.totalsText}>
                  Total Items: <Text style={styles.totalsValue}>{totalItemCount}</Text>
                </Text>
                <Text style={styles.totalsText}>
                  Total Value: <Text style={styles.totalsValue}>{formatMoney(totalContractValue, currency)}</Text>
                </Text>
              </View>
            </View>

            {isLastPage ? (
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
            ) : null}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM vendor single-record verification report with profile, banking, contact and contract detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}