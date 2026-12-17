import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { printTimestampEntries } from "@/components/printing/printTimestamps";
import { sectorLabel } from "@/services/SectorService";

const OFFICE_ADDRESS = "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.";

// "Created At" / "Updated At" (date + time) single-line strip — PDF-safe.
function PrintTimestampStrip({ record, style, entries }) {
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
      {(entries || printTimestampEntries(record)).map((entry) => (
        <Text
          key={entry.label}
          style={{ fontSize: 7, color: "#374151", marginRight: 24 }}
        >
          <Text style={{ fontWeight: "bold", color: "#111827" }}>{entry.label}: </Text>
          {entry.value}
        </Text>
      ))}
    </View>
  );
}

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
    marginTop: 10,
    marginBottom: 8,
    alignItems: "center",
  },
  titleText: {
    fontSize: 12, // Reduced title size
    fontWeight: "bold",
    textAlign: "center",
  },
  /* Single-row summary wrapper */
  summaryWrap: {
    borderWidth: 1,
    borderColor: "#1c1f22",
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#f8fafc",
    marginBottom: 10,
  },
  summaryGridSingleRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  summaryCard: {
    flex: 1,
    borderRightWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 6,
    paddingVertical: 4,
    justifyContent: "center",
  },
  summaryCardLast: {
    borderRightWidth: 0,
  },
  infoPair: {
    marginVertical: 1,
  },
  infoLabel: {
    fontSize: 5.5, // Smaller label text
    color: "#64748b",
    textTransform: "uppercase",
    fontWeight: "bold",
  },
  infoValue: {
    fontSize: 7.2, // Decreased size for tight fit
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
    paddingVertical: 4,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  noteCellLast: {
    borderRightWidth: 0,
  },
  noteLabel: {
    fontSize: 5.8,
    color: "#181d24",
    textTransform: "uppercase",
    fontWeight: "bold",
  },
  noteValue: {
    marginTop: 2,
    fontSize: 7,
    color: "#1f242b",
    lineHeight: 1.2,
  },
  tableWrap: {
    borderWidth: 1,
    borderColor: "#9499a0",
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#ffffff",
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#0f172a",
  },
  tableHeaderCell: {
    paddingHorizontal: 5,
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
    paddingHorizontal: 5,
    paddingVertical: 5,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
    justifyContent: "center",
  },
  itemCellLast: {
    borderRightWidth: 0,
  },
  itemText: {
    fontSize: 7.5,
    color: "#1e2227",
  },
  itemIdentityText: {
    fontSize: 7.5,
    fontWeight: "bold",
    color: "#0f172a",
    lineHeight: 1.2,
  },
  itemSubText: {
    marginTop: 2,
    fontSize: 6.2,
    color: "#64748b",
  },
  itemTextRight: {
    fontSize: 7.2,
    color: "#334155",
    textAlign: "right",
  },
  itemStatus: {
    fontSize: 6.5,
    color: "#0f172a",
    textTransform: "uppercase",
  },
  emptyState: {
    paddingHorizontal: 10,
    paddingVertical: 16,
    fontSize: 8,
    color: "#64748b",
    textAlign: "center",
  },
  totalsBar: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  totalsText: {
    fontSize: 7.5,
    color: "#334155",
    marginLeft: 18,
  },
  totalsValue: {
    fontSize: 9,
    fontWeight: "bold",
    color: "#0f172a",
  },
});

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

function getRequest(printRecord = null, data = []) {
  const sourceRequest = data?.[0] || null;
  const snapshotRequest = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotRequest) return sourceRequest;
  if (!sourceRequest) return snapshotRequest;

  return {
    ...sourceRequest,
    ...snapshotRequest,
    company: {
      ...(sourceRequest?.company || {}),
      ...(snapshotRequest?.company || {}),
      image: snapshotRequest?.company?.image || sourceRequest?.company?.image || null,
    },
  };
}

function getItems(request = null) {
  return Array.isArray(request?.items) ? request.items : [];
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

function buildProductIdentity(item = {}, canViewSecretName = false) {
  const categoryId = item?.product?.category?.id ?? "-";
  const subCategoryId = item?.product?.subCategory?.id ?? "-";
  const productName = buildProductDisplayName(
    item?.product,
    item?.product?.productName || "-",
    canViewSecretName,
  );
  const productCode = item?.product?.productId || item?.product?.id || item?.productId || "-";

  return [categoryId, subCategoryId, productName, productCode].join("-");
}

function getApprovals(request = null) {
  if (Array.isArray(request?.approvals)) return request.approvals;
  if (Array.isArray(request?.approvalHistory)) return request.approvalHistory;
  return [];
}

function getApprovalActorName(approval = null) {
  return approval?.actedBy?.name || approval?.assignedTo?.name || "-";
}

function getPreparedByName(request = null) {
  return request?.submitter?.name || request?.creator?.name || "-";
}

function getApprovedByName(request = null) {
  if (request?.approver?.name) return request.approver.name;

  const approvedSteps = getApprovals(request)
    .filter((approval) => approval?.status === "approved")
    .sort((left, right) => Number(left?.stepOrder || 0) - Number(right?.stepOrder || 0));

  return getApprovalActorName(approvedSteps[approvedSteps.length - 1]);
}

function getReviewedByName(request = null) {
  const finalApproverId = Number(request?.approver?.id || 0);
  const approvedSteps = getApprovals(request)
    .filter((approval) => approval?.status === "approved")
    .sort((left, right) => Number(left?.stepOrder || 0) - Number(right?.stepOrder || 0));

  const reviewedStep = approvedSteps.find((approval) => {
    const actedById = Number(approval?.actedBy?.id || approval?.assignedTo?.id || 0);
    return actedById && actedById !== finalApproverId;
  });

  return getApprovalActorName(reviewedStep || approvedSteps[0]);
}

function paginateItems(items = [], firstPageSize = 9, nextPageSize = 16) {
  if (!items.length) return [[]];

  const pages = [items.slice(0, firstPageSize)];
  let index = firstPageSize;

  while (index < items.length) {
    pages.push(items.slice(index, index + nextPageSize));
    index += nextPageSize;
  }

  return pages;
}

function buildItemMeta(item = {}) {
  const parts = [];
  if (item?.remarks) parts.push(`Remarks: ${item.remarks}`);
  if (item?.fulfillmentSource) parts.push(`Source: ${item.fulfillmentSource}`);
  return parts.join(" | ") || "No extra item notes.";
}

export default function ProductRequestSinglePrint({
  data = [],
  printRecord = null,
  config = null,
  logoSrc = null,
  orientation = "portrait",
  canReadPrice = true, // Added price permission check matching index page permission pattern
  canViewSecretName: canViewSecretNameProp = null,
}) {
  // Passed via the print config (same pattern as config?.canViewPrice) or as a prop.
  const canViewSecretName = Boolean(canViewSecretNameProp ?? config?.canViewSecretName);
  const pageOrientation = orientation === "portrait" ? "portrait" : "landscape";
  const request = getRequest(printRecord, data);
  const requestLogo = logoSrc || request?.company?.image || null;
  const requestCode = request?.requestNo || printRecord?.documentNumber || printRecord?.verificationCode || "PRD-REQ-PREVIEW";
  const companyName = request?.company?.nameEn || request?.company?.nameBn || config?.companyName || "Supply Chain";
  const items = getItems(request);
  const itemPages = paginateItems(items);
  const totalAmount = Number(
    request?.totalAmount || items.reduce((sum, item) => sum + Number(item?.estimatedAmount || 0), 0)
  );
  const totalItemCount = Number(request?.itemsCount ?? items.length ?? 0);

  // Column weights adjusted dynamically depending on canReadPrice
  const columnWidths = canReadPrice
    ? [0.45, 3.1, 1.1, 0.8, 0.8, 0.8, 0.85, 0.65, 0.9, 1.0, 0.85]
    : [0.45, 4.0, 1.3, 0.9, 0.9, 0.9, 0.95, 0.75, 0.95];

  // `Name (SectorCode)` — the code is HRM-assigned and read-only.
  const sectorPayload =
    request?.sector && typeof request.sector === "object"
      ? { sectorCode: request?.sectorCode, ...request.sector }
      : {
          name: typeof request?.sector === "string" ? request.sector : "",
          sectorCode: request?.sectorCode,
        };
  const sectorDisplay = sectorLabel(
    sectorPayload,
    request?.sector?.name || request?.sector?.salesPointName || "-",
  );

  // 1-line cards grouping 2 information points each
  const summaryCards = [
    {
      item1: { label: "Sector", value: sectorDisplay },
      item2: { label: "Department", value: request?.department?.name || items.find((item) => item?.department?.name)?.department?.name || "-" },
    },
    {
      item1: { label: "To Sector", value: request?.toSector?.name || request?.toSectorName || "-" },
      item2: { label: "Department", value: request?.department?.name || items.find((item) => item?.department?.name)?.department?.name || "-" },
    },
    {
      item1: { label: "Project", value: request?.project?.projectName || request?.project?.projectCode || "-" },
      item2: { label: "Request Type", value: humanize(request?.requestType) },
    },
    {
      item1: { label: "Vehicle", value: request?.vehicleId ? (request?.vehicleName || `#${request.vehicleId}`) : "-" },
      item2: { label: "Created Date", value: formatDate(request?.createdAt, "DD MMM YYYY, hh:mm A") },
    },
    {
      item1: { label: "Required Date", value: formatDate(request?.requiredDate) },
      item2: { label: "Status", value: humanize(request?.status) },
    },
    {
      item1: { label: "Priority", value: humanize(request?.priority) },
      item2: { label: "Requested By", value: request?.creator?.name || "-" },
    },
  ];

  if (!request) {
    return (
      <Document>
        <Page size="A4" orientation={pageOrientation} style={styles.page}>
          <Text style={styles.emptyState}>No product request record was available for this preview.</Text>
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
            key={`product-request-single-${pageIndex}`}
            size="A4"
            orientation={pageOrientation}
            style={styles.page}
          >
            <View style={styles.headerRow}>
              <View style={styles.logoBox}>
                {requestLogo ? <Image src={requestLogo} style={styles.logoImage} /> : null}
              </View>

              <View style={styles.companyWrap}>
                <Text style={styles.companyName}>{companyName}</Text>
                <Text style={styles.companyMeta}>{OFFICE_ADDRESS}</Text>
              </View>

              <View style={styles.barcodePanel}>
                <FakeBarcode
                  value={printRecord?.barcodeValue || printRecord?.verificationCode || requestCode}
                  w={150}
                  h={16}
                />
                <View style={styles.signerList}>
                  <Text style={styles.signerLine}>Prepared By: {getPreparedByName(request)}</Text>
                  <Text style={styles.signerLine}>Reviewed By: {getReviewedByName(request)}</Text>
                  <Text style={styles.signerLine}>Approved By: {getApprovedByName(request)}</Text>
                </View>
              </View>
            </View>

            <View style={styles.titleWrap}>
              <Text style={styles.titleText}>Product Request ({requestCode})</Text>
            </View>

            {isFirstPage ? (
              <View style={styles.summaryWrap}>
                {/* 1-Line Single Row layout */}
                <View style={styles.summaryGridSingleRow}>
                  {summaryCards.map((card, idx) => (
                    <View
                      key={`card-${idx}`}
                      style={[
                        styles.summaryCard,
                        idx === summaryCards.length - 1 ? styles.summaryCardLast : null,
                      ]}
                    >
                      <View style={styles.infoPair}>
                        <Text style={styles.infoLabel}>{card.item1.label}</Text>
                        <Text style={styles.infoValue}>{card.item1.value}</Text>
                      </View>
                      <View style={styles.infoPair}>
                        <Text style={styles.infoLabel}>{card.item2.label}</Text>
                        <Text style={styles.infoValue}>{card.item2.value}</Text>
                      </View>
                    </View>
                  ))}
                </View>

                {(request?.reason || request?.justification) ? (
                  <View style={styles.noteRow}>
                    <View style={styles.noteCell}>
                      <Text style={styles.noteLabel}>Reason</Text>
                      <Text style={styles.noteValue}>{request?.reason || "-"}</Text>
                    </View>
                    <View style={[styles.noteCell, styles.noteCellLast]}>
                      <Text style={styles.noteLabel}>Justification</Text>
                      <Text style={styles.noteValue}>{request?.justification || "-"}</Text>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Updated At — date + time (Created Date card above already shows the time) */}
            {isFirstPage ? (
              <PrintTimestampStrip
                record={request}
                entries={printTimestampEntries(request).filter(
                  (entry) => entry.label !== "Created At",
                )}
                style={{ marginTop: 4 }}
              />
            ) : null}

            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {[
                  "SL",
                  "Product",
                  "Department",
                  "Req Qty",
                  "App Qty",
                  "Issue Qty",
                  "Pending Qty",
                  "Sample",
                  ...(canReadPrice ? ["Unit Price", "Amount"] : []),
                  "Status",
                ].map((label, index) => (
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

              {pageItems.length ? (
                pageItems.map((item, index) => {
                  const unitName = item?.unit || item?.product?.unit?.name || "";
                  const serialNo = pageIndex === 0 ? index + 1 : 9 + (pageIndex - 1) * 16 + index + 1;

                  return (
                    <View
                      key={item?.id || `${item?.productId || "item"}-${pageIndex}-${index}`}
                      style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                      wrap={false}
                    >
                      <View style={[styles.itemCell, { flex: columnWidths[0] }]}>
                        <Text style={styles.itemText}>{serialNo}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[1] }]}>
                        <Text style={styles.itemIdentityText}>{buildProductIdentity(item, canViewSecretName)}</Text>
                        <Text style={styles.itemSubText}>{buildItemMeta(item)}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[2] }]}>
                        <Text style={styles.itemText}>{item?.department?.name || request?.department?.name || "-"}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[3] }]}>
                        <Text style={styles.itemTextRight}>{`${Number(item?.requestedQty || 0).toLocaleString()} ${unitName}`.trim()}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[4] }]}>
                        <Text style={styles.itemTextRight}>{`${Number(item?.approvedQty || 0).toLocaleString()} ${unitName}`.trim()}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[5] }]}>
                        <Text style={styles.itemTextRight}>{`${Number(item?.issuedQty || 0).toLocaleString()} ${unitName}`.trim()}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[6] }]}>
                        <Text style={styles.itemTextRight}>{`${Number(item?.pendingQty || 0).toLocaleString()} ${unitName}`.trim()}</Text>
                      </View>

                      <View style={[styles.itemCell, { flex: columnWidths[7] }]}>
                        <Text style={styles.itemText}>{item?.withSample ? "Yes" : "No"}</Text>
                      </View>

                      {/* Price fields protected with permission condition */}
                      {canReadPrice && (
                        <>
                          <View style={[styles.itemCell, { flex: columnWidths[8] }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(item?.estimatedUnitPrice || 0)}</Text>
                          </View>

                          <View style={[styles.itemCell, { flex: columnWidths[9] }]}>
                            <Text style={styles.itemTextRight}>{formatMoney(item?.estimatedAmount || 0)}</Text>
                          </View>
                        </>
                      )}

                      <View style={[styles.itemCell, { flex: columnWidths[canReadPrice ? 10 : 8] }, styles.itemCellLast]}>
                        <Text style={styles.itemStatus}>{humanize(item?.status)}</Text>
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyState}>No requested item lines were available for this product request.</Text>
              )}
            </View>

            {isLastPage ? (
              <View style={styles.totalsBar}>
                <Text style={styles.totalsText}>Total Item: <Text style={styles.totalsValue}>{totalItemCount}</Text></Text>
                {canReadPrice && (
                  <Text style={styles.totalsText}>Total Value: <Text style={styles.totalsValue}>{formatMoney(totalAmount)}</Text></Text>
                )}
              </View>
            ) : null}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="SCM product request single-record verification report with request-level summary and line-item detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}