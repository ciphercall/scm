import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import dayjs from "dayjs";
import FakeBarcode from "@/components/printing/FakeBarcode";
import PdfPrintAuditFooter from "@/components/printing/PdfPrintAuditFooter";
import { sectorLabel } from "@/services/SectorService";

const OFFICE_ADDRESS = "OFFICE: 123 Business Avenue, Suite 100, Demo City.";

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
    alignItems: "center",
    paddingTop: 4,
    paddingHorizontal: 12,
  },
  companyName: {
    fontSize: 18,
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
  panelMeta: {
    marginTop: 6,
    fontSize: 6.8,
    color: "#64748b",
    textAlign: "center",
  },
  titleWrap: {
    marginTop: 12,
    marginBottom: 10,
    alignItems: "center",
  },
  titleText: {
    fontSize: 16,
    fontWeight: "bold",
    textAlign: "center",
  },
  summaryWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#f8fafc",
    marginBottom: 12,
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
    paddingVertical: 7,
    minHeight: 46,
  },
  summaryLabel: {
    fontSize: 6.6,
    color: "#64748b",
    textTransform: "uppercase",
  },
  summaryValue: {
    marginTop: 4,
    fontSize: 8.4,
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
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  noteCellLast: {
    borderRightWidth: 0,
  },
  noteLabel: {
    fontSize: 6.6,
    color: "#64748b",
    textTransform: "uppercase",
  },
  noteValue: {
    marginTop: 4,
    fontSize: 7.6,
    color: "#334155",
    lineHeight: 1.35,
  },
  tableWrap: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#ffffff",
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#0f172a",
  },
  tableHeaderCell: {
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: "#1e293b",
    justifyContent: "center",
  },
  tableHeaderCellLast: {
    borderRightWidth: 0,
  },
  tableHeaderText: {
    fontSize: 7,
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
    color: "#334155",
  },
  itemIdentityText: {
    fontSize: 7.3,
    fontWeight: "bold",
    color: "#0f172a",
    lineHeight: 1.3,
  },
  itemSubText: {
    marginTop: 3,
    fontSize: 6.5,
    color: "#64748b",
  },
  itemTextRight: {
    fontSize: 7.2,
    color: "#334155",
    textAlign: "right",
  },
  itemStatus: {
    fontSize: 6.8,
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
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  totalsText: {
    fontSize: 8,
    color: "#334155",
    marginLeft: 18,
  },
  totalsValue: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#0f172a",
  },
});

const columnWidths = [3.35, 1.15, 0.85, 0.85, 0.85, 0.9, 0.95, 1.05, 0.9];

function formatDate(value, pattern = "DD MMM YYYY") {
  if (!value) {
    return "-";
  }

  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(pattern) : "-";
}

function formatMoney(value) {
  return `${Number(value || 0).toLocaleString()}`;
}

function humanize(value) {
  const text = String(value || "").trim();

  if (!text) {
    return "-";
  }

  return text
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getRequest(printRecord = null, data = []) {
  const sourceRequest = data?.[0] || null;
  const snapshotRequest = printRecord?.snapshot?.rows?.[0] || null;

  if (!snapshotRequest) {
    return sourceRequest;
  }

  if (!sourceRequest) {
    return snapshotRequest;
  }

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

function buildProductIdentity(item = {}) {
  const categoryId = item?.product?.category?.id ?? "-";
  const subCategoryId = item?.product?.subCategory?.id ?? "-";
  const productName = item?.product?.productName || "-";
  const productCode = item?.product?.productId || item?.product?.id || item?.productId || "-";

  return [categoryId, subCategoryId, productName, productCode].join("-");
}

function getApprovals(request = null) {
  if (Array.isArray(request?.approvals)) {
    return request.approvals;
  }

  if (Array.isArray(request?.approvalHistory)) {
    return request.approvalHistory;
  }

  return [];
}

function getApprovalActorName(approval = null) {
  return approval?.actedBy?.name || approval?.assignedTo?.name || "-";
}

function getPreparedByName(request = null) {
  return request?.submitter?.name || request?.creator?.name || "-";
}

function getApprovedByName(request = null) {
  if (request?.approver?.name) {
    return request.approver.name;
  }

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
  if (!items.length) {
    return [[]];
  }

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

  if (item?.remarks) {
    parts.push(`Remarks: ${item.remarks}`);
  }

  if (item?.fulfillmentSource) {
    parts.push(`Source: ${item.fulfillmentSource}`);
  }

  return parts.join(" | ") || "No extra item notes.";
}

export default function ProductRequestSinglePrint({ data = [], printRecord = null, config = null, logoSrc = null }) {
  const request = getRequest(printRecord, data);
  const requestLogo = logoSrc || request?.company?.image || null;
  const requestCode = request?.requestNo || printRecord?.documentNumber || printRecord?.verificationCode || "PRD-REQ-PREVIEW";
  const companyName = request?.company?.nameEn || request?.company?.nameBn || config?.companyName || "Demo Company";
  const items = getItems(request);
  const itemPages = paginateItems(items);
  const totalAmount = Number(
    request?.totalAmount
      || items.reduce((sum, item) => sum + Number(item?.estimatedAmount || 0), 0),
  );
  const totalItemCount = Number(request?.itemsCount ?? items.length ?? 0);
  // `Name (SectorCode)` — the code is HRM-assigned and read-only.
  const sectorDisplay = sectorLabel(
    request?.sector && typeof request.sector === "object"
      ? { sectorCode: request?.sectorCode, ...request.sector }
      : {
          name: typeof request?.sector === "string" ? request.sector : "",
          sectorCode: request?.sectorCode,
        },
    request?.sector?.name || request?.sector?.salesPointName || "-",
  );
  const summaryEntries = [
    { label: "Sector", value: sectorDisplay },
    { label: "Department", value: request?.department?.name || items.find((item) => item?.department?.name)?.department?.name || "-" },
    { label: "Project", value: request?.project?.projectName || request?.project?.projectCode || "-" },
    { label: "Request Type", value: humanize(request?.requestType) },
    { label: "Created Date", value: formatDate(request?.createdAt, "DD MMM YYYY, hh:mm A") },
    { label: "Required Date", value: formatDate(request?.requiredDate) },
    { label: "Status", value: humanize(request?.status) },
    { label: "Priority", value: humanize(request?.priority) },
    { label: "Requested By", value: request?.creator?.name || "-" },
    { label: "Workflow", value: request?.currentApprovalStep || "Draft / no pending approver" },
  ];

  if (!request) {
    return (
      <Document>
        <Page size="A4" orientation="landscape" style={styles.page}>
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
            orientation="landscape"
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
                <View style={styles.summaryGrid}>
                  {summaryEntries.map((entry) => (
                    <View key={entry.label} style={styles.summaryCell}>
                      <Text style={styles.summaryLabel}>{entry.label}</Text>
                      <Text style={styles.summaryValue}>{entry.value || "-"}</Text>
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

            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                {[
                  "Product",
                  "Department",
                  "Req Qty",
                  "App Qty",
                  "Issue Qty",
                  "Pending Qty",
                  "Unit Price",
                  "Amount",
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

                  return (
                    <View
                      key={item?.id || `${item?.productId || "item"}-${pageIndex}-${index}`}
                      style={[styles.itemRow, index % 2 === 1 ? styles.itemRowAlt : null]}
                      wrap={false}
                    >
                      <View style={[styles.itemCell, { flex: columnWidths[0] }]}>
                        <Text style={styles.itemIdentityText}>{buildProductIdentity(item)}</Text>
                        <Text style={styles.itemSubText}>{buildItemMeta(item)}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: columnWidths[1] }]}>
                        <Text style={styles.itemText}>{item?.department?.name || request?.department?.name || "-"}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: columnWidths[2] }]}>
                        <Text style={styles.itemTextRight}>{`${Number(item?.requestedQty || 0).toLocaleString()} ${unitName}`.trim()}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: columnWidths[3] }]}>
                        <Text style={styles.itemTextRight}>{`${Number(item?.approvedQty || 0).toLocaleString()} ${unitName}`.trim()}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: columnWidths[4] }]}>
                        <Text style={styles.itemTextRight}>{`${Number(item?.issuedQty || 0).toLocaleString()} ${unitName}`.trim()}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: columnWidths[5] }]}>
                        <Text style={styles.itemTextRight}>{`${Number(item?.pendingQty || 0).toLocaleString()} ${unitName}`.trim()}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: columnWidths[6] }]}>
                        <Text style={styles.itemTextRight}>{formatMoney(item?.estimatedUnitPrice || 0)}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: columnWidths[7] }]}>
                        <Text style={styles.itemTextRight}>{formatMoney(item?.estimatedAmount || 0)}</Text>
                      </View>
                      <View style={[styles.itemCell, { flex: columnWidths[8] }, styles.itemCellLast]}>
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
                <Text style={styles.totalsText}>Total Value: <Text style={styles.totalsValue}>{formatMoney(totalAmount)}</Text></Text>
              </View>
            ) : null}

            <PdfPrintAuditFooter
              printRecord={printRecord}
              leftText="Demo product request single-record verification report with request-level summary and line-item detail"
            />
          </Page>
        );
      })}
    </Document>
  );
}