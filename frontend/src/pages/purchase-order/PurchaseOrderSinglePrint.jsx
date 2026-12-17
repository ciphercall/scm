import React from "react";
import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { printTimestampEntries } from "@/components/printing/printTimestamps";
import logo from "../../assets/images/logo/scm-logo.png";

const OFFICE_ADDRESS =
  "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.";

// "Created At" / "Updated At" (date + time) single-line strip — PDF-safe.
function PrintTimestampStrip({ record, style }) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        ...style,
      }}
      wrap={false}
    >
      {printTimestampEntries(record).map((entry) => (
        <Text
          key={entry.label}
          style={{ fontSize: 7, color: "#374151", marginRight: 24 }}
        >
          <Text style={{ fontWeight: "bold", color: "#111827" }}>
            {entry.label}:{" "}
          </Text>
          {entry.value}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 16,
    paddingBottom: 48,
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
  panelMeta: {
    marginTop: 4,
    fontSize: 6.2,
    color: "#64748b",
    textAlign: "center",
  },
  titleWrap: {
    marginTop: 8,
    marginBottom: 8,
    alignItems: "center",
  },
  titleText: {
    fontSize: 11,
    fontWeight: "bold",
    textAlign: "center",
  },
  /* Single-row Summary Wrapper */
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
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  noteCellLast: {
    borderRightWidth: 0,
  },
  noteLabel: {
    fontSize: 7,
    color: "#111827",
    textTransform: "uppercase",
    fontWeight: "bold",
  },
  noteValue: {
    marginTop: 3,
    fontSize: 8.5,
    color: "#000000",
    fontWeight: "bold",
    lineHeight: 1.3,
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
    flexWrap: "wrap",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  totalsText: {
    fontSize: 7.5,
    color: "#334155",
    marginLeft: 14,
    marginTop: 2,
    marginBottom: 2,
  },
  totalsValue: {
    fontSize: 8.5,
    fontWeight: "bold",
    color: "#0f172a",
  },
  signatureWrap: {
    marginTop: 24,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  signatureBox: {
    width: "30%",
    alignItems: "center",
  },
  footerFixed: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
  },
  onlineCopyText: {
    textAlign: "center",
    fontSize: 9,
    fontWeight: "bold",
    color: "#334155",
    marginBottom: 4,
  },
  signatureLine: {
    borderTopWidth: 1,
    borderTopColor: "#334155",
    width: "100%",
    marginBottom: 5,
  },
  signatureLabel: {
    fontSize: 8.5,
    fontWeight: "bold",
    color: "#334155",
  },
  signatureSlot: {
    height: 40,
    width: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  signatureImage: {
    width: 110,
    height: 36,
    objectFit: "contain",
    marginBottom: 2,
  },
  signatureName: {
    marginTop: 2,
    fontSize: 7,
    color: "#475569",
  },

  /* ---------- Detailed layout only ---------- */
  barcodePanelWide: {
    width: 205,
  },
  panelRow: {
    flexDirection: "row",
    marginBottom: 1.5,
  },
  panelRowLabel: {
    width: 64,
    fontSize: 6.3,
    color: "#64748b",
  },
  panelRowValue: {
    flex: 1,
    fontSize: 6.8,
    fontWeight: "bold",
    color: "#0f172a",
  },
  titleWrapTight: {
    marginBottom: 3,
  },
  dateRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginBottom: 8,
  },
  dateItem: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 14,
  },
  dateLabel: {
    fontSize: 7,
    fontWeight: "bold",
    color: "#64748b",
    textTransform: "uppercase",
  },
  dateValue: {
    marginLeft: 4,
    fontSize: 8.5,
    fontWeight: "bold",
    color: "#0f172a",
  },
  summaryCellLg: {
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  summaryLabelLg: {
    fontSize: 6.8,
  },
  summaryValueLg: {
    marginTop: 2,
    fontSize: 9,
  },
  vendorNameLg: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: "bold",
    color: "#0f172a",
  },
  infoBlock: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#94a3b8",
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#ffffff",
  },
  infoHeaderRow: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    borderBottomWidth: 1,
    borderBottomColor: "#94a3b8",
  },
  infoRow: {
    flexDirection: "row",
  },
  termRowFirst: {
    flexDirection: "row",
  },
  infoCell: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRightWidth: 1,
    borderRightColor: "#94a3b8",
  },
  infoCellLast: {
    borderRightWidth: 0,
  },
  infoLabel: {
    fontSize: 7.2,
    fontWeight: "bold",
    color: "#0f172a",
    textTransform: "uppercase",
  },
  termRow: {
    flexDirection: "row",
    marginTop: 2,
  },
  termNo: {
    width: 10,
    fontSize: 7,
    color: "#334155",
  },
  termLabel: {
    width: 42,
    fontSize: 7,
    fontWeight: "bold",
    color: "#334155",
  },
  termValue: {
    flex: 1,
    fontSize: 7,
    color: "#334155",
  },
  termFooter: {
    marginTop: 3,
    fontSize: 7,
    color: "#334155",
    lineHeight: 1.25,
  },
  infoValue: {
    marginTop: 2,
    fontSize: 8,
    color: "#000000",
    lineHeight: 1.3,
  },
});

// Detailed layout: fixed terms & conditions printed on every PO.
const PO_TERMS = [
  {
    label: "Payment",
    value: "As per negotiation by A/C payee Cheque, Cash, Pay order or L/C.",
  },
  {
    label: "Vat & Tax",
    value: "As per Bangladesh Govt. rules will be maintained.",
  },
  {
    label: "Delivery",
    value: "Must maintained the above delivery date & place.",
  },
  { label: "Transport", value: "As per contract." },
];
const PO_TERMS_FOOTER =
  "The organization reserves the right to modify or cancel this order at any time if any unethical matter is observed.";

// Detailed layout: contact person per delivery sector

const SECTOR_CONTACT_PERSONS = [
  {
    sectorId: 59,
    sectorName: "Feed Mill-1 (Farm)",
    name: "Md. Sagor Ahmed",
    phone: "01705463366",
  },
  {
    sectorId: 3,
    sectorName: "Central Office(Farm)",
    name: "Md. Mahmud ",
    phone: "01725503129",
  },
  {
    sectorId: 42,
    sectorName: "Feed Mill-3 (Mono)",
    name: "Md. Nazmul Alom",
    phone: "01721548160",
  },
];

const normalizeSectorName = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

function getSectorContactPerson(po = null) {
  const sectorId = Number(po?.sector?.id || po?.sectorId || 0);
  const sectorName = normalizeSectorName(po?.sector?.name || po?.sectorName);

  const match = SECTOR_CONTACT_PERSONS.find(
    (entry) =>
      (sectorId && entry.sectorId === sectorId) ||
      (sectorName && normalizeSectorName(entry.sectorName) === sectorName),
  );

  return { name: match?.name?.trim() || "", phone: match?.phone?.trim() || "" };
}

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatMoney(value) {
  return `${Number(value || 0).toLocaleString()}`;
}

function humanize(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  return text
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

// Keep the live user's signature when an older print snapshot has none.
function mergeUser(sourceUser, snapshotUser) {
  if (!sourceUser && !snapshotUser) return null;

  const sameUser =
    sourceUser?.id != null &&
    snapshotUser?.id != null &&
    String(sourceUser.id) === String(snapshotUser.id);

  return {
    ...(sourceUser || {}),
    ...(snapshotUser || {}),

    signature: sameUser
      ? sourceUser?.signature || snapshotUser?.signature || null
      : snapshotUser?.signature || sourceUser?.signature || null,

    signaturePng: sameUser
      ? sourceUser?.signaturePng || snapshotUser?.signaturePng || null
      : snapshotUser
        ? snapshotUser?.signaturePng || null
        : sourceUser?.signaturePng || null,
  };
}

function getPO(printRecord = null, data = []) {
  const sourcePO = data?.[0] || null;
  const snapshotPO = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotPO) return sourcePO;
  if (!sourcePO) return snapshotPO;

  return {
    ...sourcePO,
    ...snapshotPO,
    creator: mergeUser(sourcePO?.creator, snapshotPO?.creator),
    submitter: mergeUser(sourcePO?.submitter, snapshotPO?.submitter),
    approver: mergeUser(sourcePO?.approver, snapshotPO?.approver),
    company: {
      ...(sourcePO?.company || {}),
      ...(snapshotPO?.company || {}),
      image: snapshotPO?.company?.image || sourcePO?.company?.image || null,
    },
  };
}

function getItems(po = null) {
  return Array.isArray(po?.items) ? po.items : [];
}

function buildProductIdentity(item = {}) {
  const categoryName =
    item?.product?.category?.name || item?.categoryName || "-";
  const productName = item?.product?.productName || item?.productName || "-";
  const productCode =
    item?.product?.productId || item?.product?.id || item?.productId || "-";

  return `${productName} (${productCode}) [${categoryName}]`;
}

function getApprovals(po = null) {
  return Array.isArray(po?.approvals)
    ? po.approvals
    : Array.isArray(po?.approvalHistory)
      ? po.approvalHistory
      : [];
}

function getApprovalActorName(approval = null) {
  return approval?.actedBy?.name || approval?.assignedTo?.name || "-";
}

function getPreparedByUser(po = null) {
  return po?.buyer || po?.creator || po?.submitter || null;
}

function getPreparedByName(po = null) {
  return getPreparedByUser(po)?.name || "-";
}

function getApprovedByUser(po = null) {
  if (po?.approver?.name) return po.approver;
  const approvedSteps = getApprovals(po)
    .filter((a) => a?.status === "approved")
    .sort((a, b) => Number(a?.stepOrder || 0) - Number(b?.stepOrder || 0));
  const last = approvedSteps[approvedSteps.length - 1];
  return last?.actedBy || last?.assignedTo || null;
}

function getApprovedByName(po = null) {
  return getApprovedByUser(po)?.name || "-";
}

function normalizeSignatureUrl(value) {
  if (!value) return null;

  const url = String(value).trim();

  if (!url) return null;

  // Keep base64 images unchanged
  if (url.startsWith("data:image/")) {
    return url;
  }

  // Upgrade HTTP URL on HTTPS production
  const isHttps =
    typeof globalThis.location !== "undefined" &&
    globalThis.location.protocol === "https:";

  if (isHttps && /^http:\/\//i.test(url)) {
    return url.replace(/^http:\/\//i, "https://");
  }

  return url;
}

// ---------- Auto signatures (Prepared By / Approved By) ----------
// The API sends `signaturePng`: the signature already converted to PNG and served
// with CORS headers, so react-pdf can load it by URL exactly like the logo
// (react-pdf cannot draw the stored .webp files).
function SignatureSlot({ label, user = null }) {
  const src = user?.signaturePng || null;

  return (
    <View style={styles.signatureBox}>
      <View style={styles.signatureSlot}>
        {src ? (
          <Image src={src} style={styles.signatureImage} cache={false} />
        ) : null}
      </View>

      <View style={styles.signatureLine} />

      <Text style={styles.signatureLabel}>{label}</Text>

      {user?.name ? (
        <Text style={styles.signatureName}>{user.name}</Text>
      ) : null}
    </View>
  );
}

function getReviewedByName(po = null) {
  const finalApproverId = Number(po?.approver?.id || 0);
  const approvedSteps = getApprovals(po)
    .filter((a) => a?.status === "approved")
    .sort((a, b) => Number(a?.stepOrder || 0) - Number(b?.stepOrder || 0));

  const reviewedStep = approvedSteps.find((a) => {
    const actedById = Number(a?.actedBy?.id || a?.assignedTo?.id || 0);
    return actedById && actedById !== finalApproverId;
  });

  return getApprovalActorName(reviewedStep || approvedSteps[0] || null);
}

function buildItemMeta(item = {}) {
  const parts = [];
  if (item?.remarks || item?.note)
    parts.push(`Note: ${item.remarks || item.note}`);
  if (item?.requisitionNo) parts.push(`Req Ref: ${item.requisitionNo}`);
  if (item?.withPackaging) {
    parts.push(`With packaging: ${item.packagingType || "-"}`);
  }
  const discountPercent = Number(item?.discountPercent || 0);
  const discount = Number(item?.discount || 0);
  if (discountPercent > 0) {
    parts.push(`Discount: ${discountPercent}%`);
  } else if (discount > 0) {
    parts.push(`Discount: ${discount.toLocaleString()}`);
  }
  const taxRate = Number(item?.taxRate || 0);
  const taxAmount = Number(item?.taxAmount || 0);
  if (taxRate > 0 || taxAmount > 0) {
    parts.push(`Tax: ${taxRate}% (${taxAmount.toLocaleString()})`);
  }
  const vatRate = Number(item?.vatRate || 0);
  const vatAmount = Number(item?.vatAmount || 0);
  if (vatRate > 0 || vatAmount > 0) {
    parts.push(`VAT: ${vatRate}% (${vatAmount.toLocaleString()})`);
  }
  return parts.join(" | ") || "No extra item specs.";
}

export default function PurchaseOrderSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "landscape",
  showPrice = true, // Added price permission prop (default: true)
  layoutMode = "standard", // "standard" | "detailed"
  isOnlineCopy = false, // when true, prints "Online Copy" at the bottom of each page
}) {
  const isDetailed = layoutMode === "detailed";
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const po = getPO(printRecord, data);
  const poLogo = logoSrc || po?.company?.image || logo || null;
  const poCode =
    po?.poNo ||
    po?.purchaseOrderNo ||
    printRecord?.documentNumber ||
    "PO-PREVIEW";
  const companyName =
    po?.company?.nameEn ||
    config?.companyName ||
    "Supply Chain";

  const items = getItems(po);

  // Financial Summary
  const subtotal = Number(
    po?.subtotal ||
      items.reduce(
        (sum, item) =>
          sum + Number(item?.totalPrice || item?.estimatedAmount || 0),
        0,
      ),
  );
  const discountPercent = Number(po?.discountPercent || 0);
  const discountAmount = Number(po?.discountAmount || 0);
  const freightCharges = Number(po?.freightCharges || 0);
  const deliveryExpense = Number(po?.deliveryExpense || 0);
  const otherCharges = Number(po?.otherCharges || 0);
  const additionalExpense = Number(po?.additionalExpense || 0);
  // VAT isn't summarized at the top level of the payload, so it's aggregated
  // from the line items; Tax uses the top-level field when present (it's
  // the authoritative aggregate), falling back to summing item tax amounts.
  const vatAmount = items.reduce(
    (sum, item) => sum + Number(item?.vatAmount || 0),
    0,
  );
  const taxAmount =
    po?.taxAmount !== undefined && po?.taxAmount !== null
      ? Number(po.taxAmount)
      : items.reduce((sum, item) => sum + Number(item?.taxAmount || 0), 0);
  // Confirmed against real records: only the flat discount amount is
  // actually subtracted in the grand total — discountPercent is stored
  // alongside it but not compounded into the total.
  const grandTotal = Number(
    po?.grandTotal ??
      subtotal -
        discountAmount +
        taxAmount +
        vatAmount +
        freightCharges +
        deliveryExpense +
        otherCharges +
        additionalExpense,
  );
  const totalItemCount = Number(po?.itemsCount ?? items.length ?? 0);

  const concernPersonText = po?.concernPerson?.name
    ? `${po.concernPerson.name}${po.concernPerson.empId ? ` (${po.concernPerson.empId})` : ""}`
    : "-";

  const requisitionRef =
    po?.purchaseRequisition?.prNo ||
    po?.prNo ||
    po?.requisitionNo ||
    po?.sourceRequisition ||
    "-";

  const internalNoteText = String(
    po?.internalNote ?? po?.internal_note ?? "",
  ).trim();

  const vendorName =
    po?.vendor?.display_name ||
    po?.vendor?.legal_name ||
    po?.vendor?.name ||
    po?.supplierName ||
    "-";

  // Detailed layout: PO date / requisition / delivery date move under the title,
  // prepared-by, workflow, status, currency and concern person move into the
  // top-right panel, so only vendor + payment/shipping + sector/project remain.
  const detailedSummaryCards = [
    {
      flex: 2.4,
      hero: true,
      top: { label: "VENDOR / SUPPLIER", value: vendorName, lines: 2 },
    },
    {
      flex: 1.4,
      top: {
        label: "PAYMENT TERMS",
        value: po?.paymentTerms || po?.paymentMethod || "-",
      },
      bottom: {
        label: "SHIPPING METHOD",
        value: po?.deliveryMethod || po?.shippingMethod || "-",
      },
    },
    {
      flex: 1.4,
      top: {
        label: "SECTOR",
        value: po?.sector?.name || po?.sectorName || "-",
      },
      bottom: {
        label: "PROJECT",
        value: po?.project?.projectName || po?.project?.projectCode || "-",
      },
    },
  ];

  const panelRows = [
    ["Prepared By", getPreparedByName(po)],
    // ["Reviewed By", getReviewedByName(po)],
    ["Approved By", getApprovedByName(po)],
    ["PO Concern", concernPersonText],
    ["Workflow Step", po?.currentApprovalStep || "Complete / Approved"],
    ["Status", humanize(po?.status)],
    ["Currency", po?.currency || "BDT"],
  ];

  const deliveryAddressText =
    po?.deliveryAddress?.trim() ||
    po?.shippingAddress?.trim() ||
    po?.sector?.inchargeAddress?.trim() ||
    "-";

  const sectorContact = getSectorContactPerson(po);

  // Single-row grid structure: 6 cards containing 2 stacked metrics each
  const standardSummaryCards = [
    {
      // The vendor API resource exposes display_name/legal_name, not
      // `name` - the old `po?.vendor?.name` lookup never matched anything
      // so this always fell through to "-".
      top: {
        label: "VENDOR / SUPPLIER",
        value: vendorName,
      },
      bottom: { label: "CURRENCY", value: po?.currency || "BDT" },
    },
    {
      top: {
        label: "REQUISITION REF",
        value: requisitionRef,
      },
      bottom: {
        label: "DELIVERY DATE",
        value: formatDate(po?.deliveryDate || po?.expectedDeliveryDate),
      },
    },
    {
      top: {
        label: "PAYMENT TERMS",
        value: po?.paymentTerms || po?.paymentMethod || "-",
      },
      // Was reading `po?.shippingMethod`, a field the PO resource never
      // sends (it's `deliveryMethod`), so this was blank the same way
      // vendor/sector were.
      bottom: {
        label: "SHIPPING METHOD",
        value: po?.deliveryMethod || po?.shippingMethod || "-",
      },
    },
    {
      top: {
        label: "PO DATE",
        value: formatDate(po?.poDate || po?.createdAt, "DD MMM YYYY"),
      },
      bottom: {
        label: "Valid Until",
        value: formatDate(po?.validUntil, "DD MMM YYYY"),
      },
    },
    {
      top: {
        label: "WORKFLOW STEP",
        value: po?.currentApprovalStep || "Complete / Approved",
      },
      bottom: { label: "STATUS", value: humanize(po?.status) },
    },
    {
      // Sector wasn't represented anywhere in this summary grid at all.
      top: {
        label: "SECTOR",
        value: po?.sector?.name || po?.sectorName || "-",
      },
      bottom: {
        label: "PROJECT",
        value: po?.project?.projectName || po?.project?.projectCode || "-",
      },
    },
    {
      // Name + employee ID from PurchaseOrderResource.concernPerson.
      flex: 1.5,
      top: {
        label: "PO CONCERN PERSON",
        value: concernPersonText,
        lines: 2,
      },
    },
  ];

  const summaryCards = isDetailed ? detailedSummaryCards : standardSummaryCards;

  // Dynamic table column layout based on price permission
  const columns = [
    { label: "SL", width: 0.45 },
    { label: "Item Details / Specifications", width: showPrice ? 2.75 : 4.85 },
    { label: "Brand/Origin", width: 1.2 },
    { label: "Ordered", width: 0.85 },
    { label: "Received", width: 0.85 },
    { label: "Billed", width: 0.85 },
    { label: "Shortage", width: 0.85 },
    ...(showPrice
      ? [
          { label: "Unit Price", width: 0.95 },
          { label: "Subtotal", width: 1.15 },
        ]
      : []),
    { label: "Line Status", width: 0.9 },
  ];

  if (!po) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>
            No purchase order record was available for this preview.
          </Text>
        </Page>
      </Document>
    );
  }

  return (
    <Document>
      <Page size="A4" orientation={pageOrientation} style={styles.page}>
        {/* Top Branding Panel */}
        <View style={styles.headerRow}>
          <View style={styles.logoBox}>
            {poLogo ? <Image src={poLogo} style={styles.logoImage} /> : null}
          </View>

          <View style={styles.companyWrap}>
            <Text style={styles.companyName}>{companyName}</Text>
            <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
          </View>

          <View
            style={[
              styles.barcodePanel,
              isDetailed ? styles.barcodePanelWide : null,
            ]}
          >
            <FakeBarcode
              value={
                printRecord?.barcodeValue ||
                printRecord?.verificationCode ||
                poCode
              }
              w={isDetailed ? 185 : 140}
              h={14}
            />
            {isDetailed ? (
              <View style={styles.signerList}>
                {panelRows.map(([label, value]) => (
                  <View key={label} style={styles.panelRow}>
                    <Text style={styles.panelRowLabel}>{label}:</Text>
                    <Text style={styles.panelRowValue}>{value}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.signerList}>
                <Text style={styles.signerLine}>
                  Prepared By: {getPreparedByName(po)}
                </Text>
                {/* <Text style={styles.signerLine}>Reviewed By: {getReviewedByName(po)}</Text> */}
                <Text style={styles.signerLine}>
                  Approved By: {getApprovedByName(po)}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Document Title */}
        <View
          style={[styles.titleWrap, isDetailed ? styles.titleWrapTight : null]}
        >
          <Text style={styles.titleText}>Purchase Order ({poCode})</Text>
        </View>

        {isDetailed ? (
          <View style={styles.dateRow}>
            {[
              [
                "PO Date",
                formatDate(po?.poDate || po?.createdAt, "DD MMM YYYY"),
              ],
              ["Valid Until", formatDate(po?.validUntil, "DD MMM YYYY")],
              ["Requisition Ref", requisitionRef],
              [
                "Delivery Date",
                formatDate(po?.expectedDeliveryDate || po?.deliveryDate),
              ],
            ].map(([label, value]) => (
              <View key={label} style={styles.dateItem}>
                <Text style={styles.dateLabel}>{label}:</Text>
                <Text style={styles.dateValue}>{value}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* Requisition Meta Details */}
        <View style={styles.summaryWrap}>
          <View style={styles.summaryGrid}>
            {summaryCards.map((card, idx) => (
              <View
                key={idx}
                style={[
                  styles.summaryCell,
                  idx === summaryCards.length - 1
                    ? styles.summaryCellLast
                    : null,
                  isDetailed ? styles.summaryCellLg : null,
                  card.flex ? { flex: card.flex } : null,
                ]}
              >
                {/* Top Information Item */}
                <View style={styles.cardBlock}>
                  <Text
                    style={[
                      styles.summaryLabel,
                      isDetailed ? styles.summaryLabelLg : null,
                    ]}
                  >
                    {card.top.label}
                  </Text>
                  <Text
                    style={
                      card.hero
                        ? styles.vendorNameLg
                        : [
                            styles.summaryValue,
                            isDetailed ? styles.summaryValueLg : null,
                          ]
                    }
                    numberOfLines={card.top.lines || 1}
                  >
                    {card.top.value}
                  </Text>
                </View>

                {/* Bottom Information Item */}
                {card.bottom ? (
                  <View>
                    <Text
                      style={[
                        styles.summaryLabel,
                        isDetailed ? styles.summaryLabelLg : null,
                      ]}
                    >
                      {card.bottom.label}
                    </Text>
                    <Text
                      style={[
                        styles.summaryValue,
                        isDetailed ? styles.summaryValueLg : null,
                      ]}
                      numberOfLines={1}
                    >
                      {card.bottom.value}
                    </Text>
                  </View>
                ) : null}
              </View>
            ))}
          </View>

          {!isDetailed &&
          (po?.billingAddress ||
            po?.shippingAddress ||
            po?.deliveryAddress ||
            po?.termsAndConditions ||
            po?.note ||
            po?.remarks ||
            internalNoteText) ? (
            <View style={styles.noteRow}>
              <View style={styles.noteCell}>
                <Text style={styles.noteLabel}>
                  Delivery / Shipping Address
                </Text>
                <Text style={styles.noteValue}>
                  {po?.deliveryAddress ||
                    po?.shippingAddress ||
                    po?.sector?.inchargeAddress ||
                    "-"}
                </Text>
              </View>
              <View style={[styles.noteCell, styles.noteCellLast]}>
                <Text style={styles.noteLabel}>Terms, Conditions & Note</Text>
                <Text style={styles.noteValue}>
                  {po?.note || po?.termsAndConditions || po?.remarks || "-"}
                </Text>
              </View>
            </View>
          ) : null}

          {!isDetailed && internalNoteText ? (
            <View style={styles.noteRow}>
              <View style={[styles.noteCell, styles.noteCellLast]}>
                <Text style={styles.noteLabel}>Internal Note</Text>
                <Text style={styles.noteValue}>{internalNoteText}</Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* Created At / Updated At — date + time */}
        <PrintTimestampStrip record={po} style={{ marginTop: 4 }} />

        {/* Itemized Table Breakdown */}
        <View style={styles.tableWrap}>
          <View style={styles.tableHeader}>
            {columns.map((col, index) => (
              <View
                key={col.label}
                style={[
                  styles.tableHeaderCell,
                  { flex: col.width },
                  index === columns.length - 1
                    ? styles.tableHeaderCellLast
                    : null,
                ]}
              >
                <Text style={styles.tableHeaderText}>{col.label}</Text>
              </View>
            ))}
          </View>

          {items.length ? (
            items.map((item, index) => {
              const unitName = item?.unit || item?.product?.unit?.name || "";
              const serialNo = index + 1;

              return (
                <View
                  key={item?.id || `${item?.productId || "po-item"}-${index}`}
                  style={[
                    styles.itemRow,
                    index % 2 === 1 ? styles.itemRowAlt : null,
                  ]}
                  wrap={false}
                >
                  {/* SL */}
                  <View style={[styles.itemCell, { flex: columns[0].width }]}>
                    <Text style={styles.itemText}>{serialNo}</Text>
                  </View>

                  {/* Item Details */}
                  <View style={[styles.itemCell, { flex: columns[1].width }]}>
                    <Text style={styles.itemIdentityText}>
                      {buildProductIdentity(item)}
                    </Text>
                    <Text style={styles.itemSubText}>
                      {buildItemMeta(item)}
                    </Text>
                  </View>

                  {/* Brand/Origin */}
                  <View style={[styles.itemCell, { flex: columns[2].width }]}>
                    <Text style={styles.itemText}>
                      {item?.brand || item?.origin || "-"}
                    </Text>
                  </View>

                  {/* Quantities */}
                  <View style={[styles.itemCell, { flex: columns[3].width }]}>
                    <Text style={styles.itemTextRight}>
                      {`${Number(item?.quantity || item?.orderedQty || 0).toLocaleString()} ${unitName}`.trim()}
                    </Text>
                  </View>
                  <View style={[styles.itemCell, { flex: columns[4].width }]}>
                    <Text style={styles.itemTextRight}>
                      {`${Number(item?.receivedQty || 0).toLocaleString()} ${unitName}`.trim()}
                    </Text>
                  </View>
                  <View style={[styles.itemCell, { flex: columns[5].width }]}>
                    <Text style={styles.itemTextRight}>
                      {`${Number(item?.billedQty || 0).toLocaleString()} ${unitName}`.trim()}
                    </Text>
                  </View>
                  <View style={[styles.itemCell, { flex: columns[6].width }]}>
                    <Text style={styles.itemTextRight}>
                      {`${Number(item?.shortageQty || 0).toLocaleString()} ${unitName}`.trim()}
                    </Text>
                  </View>

                  {/* Unit Price & Subtotal (Permission Controlled) */}
                  {showPrice ? (
                    <>
                      <View style={[styles.itemCell, { flex: 0.95 }]}>
                        <Text style={styles.itemTextRight}>
                          {formatMoney(item?.unitPrice || item?.rate || 0)}
                        </Text>
                      </View>
                      <View style={[styles.itemCell, { flex: 1.15 }]}>
                        <Text style={styles.itemTextRight}>
                          {formatMoney(item?.totalPrice || item?.amount || 0)}
                        </Text>
                      </View>
                    </>
                  ) : null}

                  {/* Line Status */}
                  <View
                    style={[
                      styles.itemCell,
                      { flex: columns[columns.length - 1].width },
                      styles.itemCellLast,
                    ]}
                  >
                    <Text style={styles.itemStatus}>
                      {humanize(item?.status || "Ordered")}
                    </Text>
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={styles.emptyState}>
              No verified item lines were found attached to this purchase order.
            </Text>
          )}
        </View>

        {/* Financial Summary Breakdown Bar */}
        <View style={styles.totalsBar} wrap={false}>
          <Text style={styles.totalsText}>
            Items: <Text style={styles.totalsValue}>{totalItemCount}</Text>
          </Text>
          {showPrice ? (
            <>
              <Text style={styles.totalsText}>
                Subtotal:{" "}
                <Text style={styles.totalsValue}>{formatMoney(subtotal)}</Text>
              </Text>
              {discountPercent > 0 && (
                <Text style={styles.totalsText}>
                  PO Discount %:{" "}
                  <Text style={styles.totalsValue}>{discountPercent}%</Text>
                </Text>
              )}
              {discountAmount > 0 && (
                <Text style={styles.totalsText}>
                  PO Discount:{" "}
                  <Text style={styles.totalsValue}>
                    -{formatMoney(discountAmount)}
                  </Text>
                </Text>
              )}
              {freightCharges > 0 && (
                <Text style={styles.totalsText}>
                  Freight:{" "}
                  <Text style={styles.totalsValue}>
                    {formatMoney(freightCharges)}
                  </Text>
                </Text>
              )}
              {deliveryExpense > 0 && (
                <Text style={styles.totalsText}>
                  Delivery Exp.:{" "}
                  <Text style={styles.totalsValue}>
                    {formatMoney(deliveryExpense)}
                  </Text>
                </Text>
              )}
              {otherCharges > 0 && (
                <Text style={styles.totalsText}>
                  Other Charges:{" "}
                  <Text style={styles.totalsValue}>
                    {formatMoney(otherCharges)}
                  </Text>
                </Text>
              )}
              {additionalExpense > 0 && (
                <Text style={styles.totalsText}>
                  Add. Expense:{" "}
                  <Text style={styles.totalsValue}>
                    {formatMoney(additionalExpense)}
                  </Text>
                </Text>
              )}
              {vatAmount > 0 && (
                <Text style={styles.totalsText}>
                  Total VAT:{" "}
                  <Text style={styles.totalsValue}>
                    {formatMoney(vatAmount)}
                  </Text>
                </Text>
              )}
              {taxAmount > 0 && (
                <Text style={styles.totalsText}>
                  Total Tax:{" "}
                  <Text style={styles.totalsValue}>
                    {formatMoney(taxAmount)}
                  </Text>
                </Text>
              )}
              <Text style={styles.totalsText}>
                Grand Total:{" "}
                <Text style={styles.totalsValue}>
                  {formatMoney(grandTotal)}
                </Text>
              </Text>
            </>
          ) : null}
        </View>

        {/* Detailed layout: delivery address, contact person, terms (below totals, above signatures) */}
        {isDetailed ? (
          <View style={styles.infoBlock} wrap={false}>
            {/* Header row: bold labels with a border underneath */}
            <View style={styles.infoHeaderRow}>
              <View style={styles.infoCell}>
                <Text style={styles.infoLabel}>
                  Delivery / Shipping Address
                </Text>
              </View>
              <View style={styles.infoCell}>
                <Text style={styles.infoLabel}>Contact Person</Text>
              </View>
              <View
                style={[styles.infoCell, styles.infoCellLast, { flex: 2.4 }]}
              >
                <Text style={styles.infoLabel}>Terms & Conditions</Text>
              </View>
            </View>

            <View style={styles.infoRow}>
              <View style={styles.infoCell}>
                <Text style={styles.infoValue}>{deliveryAddressText}</Text>
              </View>
              <View style={styles.infoCell}>
                {sectorContact.name ? (
                  <Text style={styles.infoValue}>{sectorContact.name}</Text>
                ) : null}
                {sectorContact.phone ? (
                  <Text style={styles.infoValue}>{sectorContact.phone}</Text>
                ) : null}
              </View>
              <View
                style={[styles.infoCell, styles.infoCellLast, { flex: 2.4 }]}
              >
                {PO_TERMS.map((term, idx) => (
                  <View
                    key={term.label}
                    style={idx === 0 ? styles.termRowFirst : styles.termRow}
                  >
                    <Text style={styles.termNo}>{idx + 1}</Text>
                    <Text style={styles.termLabel}>{term.label}:</Text>
                    <Text style={styles.termValue}>{term.value}</Text>
                  </View>
                ))}
                <Text style={styles.termFooter}>{PO_TERMS_FOOTER}</Text>
              </View>
            </View>

            {internalNoteText ? (
              <View
                style={[
                  styles.infoRow,
                  { borderTopWidth: 1, borderTopColor: "#94a3b8" },
                ]}
              >
                <View style={[styles.infoCell, styles.infoCellLast]}>
                  <Text style={styles.infoLabel}>Internal Note</Text>
                  <Text style={styles.infoValue}>{internalNoteText}</Text>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.signatureWrap} wrap={false}>
          <SignatureSlot label="Prepared By" user={getPreparedByUser(po)} />
          <SignatureSlot label="Checked By" />
          <SignatureSlot label="Approved By" user={getApprovedByUser(po)} />
        </View>

        <View fixed style={styles.footerFixed}>
          {isOnlineCopy ? (
            <Text style={styles.onlineCopyText}>Automated Generated Copy</Text>
          ) : null}
          <PdfPrintAuditFooter
            printRecord={printRecord}
            leftText="SCM official purchase order verification record with item receipt tracking and external supplier alignment details."
          />
        </View>
      </Page>
    </Document>
  );
}
