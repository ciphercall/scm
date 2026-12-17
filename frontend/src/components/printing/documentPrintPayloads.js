import { INVENTORY_PRINT_REGISTRY } from "@/pages/reports/inventory-audit-reports/inventoryPrintRegistry";
import dayjs from "dayjs";
import { normalizeRowImages } from "@/utils/normalizeImageUrl";
import { todayDate, isBeforeDateOnly } from "@/utils/dateOnly";
import { printTimestampColumns } from "@/components/printing/printTimestamps";
import { PRODUCTION_PRINT_COLUMNS } from "@/pages/reports/production-reports/productionPrintColumns";
import { PROCUREMENT_AUDIT_PRINT_COLUMNS } from "@/pages/reports/audit-reports/procurement-audit/procurementAuditPrintColumns";
import { PURCHASE_ORDER_PRINT_COLUMNS } from "@/pages/reports/purchase-reports/purchaseOrderPrintColumns";
import { SUPPLIER_INVOICE_PRINT_COLUMNS } from "@/pages/reports/invoice-payable-reports/supplierInvoicePrintColumns";

function buildPrefixedIdentifier(prefix = "DOC", id = "PREVIEW") {
  return `${prefix}-${String(id || "PREVIEW").padStart(6, "0")}`;
}

function resolveDetailStockType(row = {}) {
  const pool = row?.stockPool;
  const rawConditions = row?.conditions;
  const conditions =
    rawConditions instanceof Set
      ? Array.from(rawConditions)
      : Array.isArray(rawConditions)
        ? rawConditions
        : [];

  if (pool && pool !== "available") {
    return String(pool).replace(/_/g, " ");
  }

  if (conditions.length === 1) {
    // `used` condition is always custody-backed under the two-condition model.
    return conditions[0] === "used" ? "Used (Custody)" : "Good";
  }

  if (conditions.length > 1) {
    return "Mixed";
  }

  return "Good";
}

function titleCaseLabel(value) {
  return String(value || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatSerialPrintDate(value, withTime = false) {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid()
    ? parsed.format(withTime ? "DD MMM YYYY HH:mm" : "DD MMM YYYY")
    : String(value);
}

function formatSerialHolder(name, type) {
  if (!name) return "";
  return type ? `${titleCaseLabel(type)} - ${name}` : name;
}

const documentPrintRegistry = Object.freeze({
  ...INVENTORY_PRINT_REGISTRY,
  account_class_summary_report: {
    documentLabel: "Account Class Summary Report",
    documentNumberPrefix: "ACCOUNT-CLASS-SUMMARY",
    reportTitle: "Account Class Summary Report",
    fallbackRecordPrefix: "ACL",
    identifierLabel: "Class Code",
    orientation: "portrait",
    rowsPerPage: 20,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Class Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("ACL", row?.id),
      },
      { label: "Class Name", width: 1.5, value: "name" },
      {
        label: "Description",
        width: 2.6,
        value: (row) => row?.description || "-",
      },
    ],
  },
  account_group_summary_report: {
    documentLabel: "Account Group Summary Report",
    documentNumberPrefix: "ACCOUNT-GROUP-SUMMARY",
    reportTitle: "Account Group Summary Report",
    fallbackRecordPrefix: "AGR",
    identifierLabel: "Group Code",
    orientation: "portrait",
    rowsPerPage: 18,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Group Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("AGR", row?.id),
      },
      { label: "Group Name", width: 1.4, value: "name" },
      { label: "Class", width: 1.2, value: "class" },
      {
        label: "Description",
        width: 2.2,
        value: (row) => row?.description || "-",
      },
    ],
  },
  account_ledger_name_summary_report: {
    documentLabel: "Account Ledger Name Summary Report",
    documentNumberPrefix: "ACCOUNT-LEDGER-SUMMARY",
    reportTitle: "Account Ledger Name Summary Report",
    fallbackRecordPrefix: "ALG",
    identifierLabel: "Ledger Code",
    identifierValue: "code",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Ledger Code",
        width: 1,
        value: (row) => row?.code || buildPrefixedIdentifier("ALG", row?.id),
      },
      { label: "Company", width: 1.1, value: "company" },
      { label: "Ledger Name", width: 1.4, value: "name" },
      { label: "Class", width: 1, value: "accountClass" },
      { label: "Group", width: 1, value: "accountGroup" },
      { label: "SubGroup", width: 1, value: "accountSubGroup" },
      { label: "Nature", width: 0.8, value: (row) => row?.nature || "-" },
      {
        label: "Opening",
        width: 0.8,
        value: "opening_balance",
        align: "flex-end",
      },
      {
        label: "Current",
        width: 0.8,
        value: "current_balance",
        align: "flex-end",
      },
      {
        label: "Description",
        width: 1.6,
        value: (row) => row?.description || "-",
      },
    ],
  },
  account_sub_group_summary_report: {
    documentLabel: "Account SubGroup Summary Report",
    documentNumberPrefix: "ACCOUNT-SUBGROUP-SUMMARY",
    reportTitle: "Account SubGroup Summary Report",
    fallbackRecordPrefix: "ASG",
    identifierLabel: "SubGroup Code",
    orientation: "portrait",
    rowsPerPage: 18,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "SubGroup Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("ASG", row?.id),
      },
      { label: "SubGroup Name", width: 1.4, value: "name" },
      { label: "Group", width: 1.2, value: "group" },
      {
        label: "Description",
        width: 2.2,
        value: (row) => row?.description || "-",
      },
    ],
  },
  brand_summary_report: {
    documentLabel: "Brand Summary Report",
    documentNumberPrefix: "BRAND-SUMMARY",
    reportTitle: "Brand Summary Report",
    fallbackRecordPrefix: "BRD",
    identifierLabel: "Brand Code",
    orientation: "portrait",
    rowsPerPage: 20,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Brand Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("BRD", row?.id),
      },
      { label: "Brand Name", width: 1.5, value: "name" },
      {
        label: "Contact Number",
        width: 1.3,
        value: (row) => row?.contactNumber || "-",
      },
      {
        label: "Description",
        width: 2.1,
        value: (row) => row?.description || "-",
      },
    ],
  },
  category_summary_report: {
    documentLabel: "Category Summary Report",
    documentNumberPrefix: "CATEGORY-SUMMARY",
    reportTitle: "Category Summary Report",
    fallbackRecordPrefix: "CAT",
    identifierLabel: "Category Code",
    orientation: "portrait",
    rowsPerPage: 18,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Category Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("CAT", row?.id),
      },
      { label: "Category Name", width: 1.5, value: "name" },
      { label: "Prefix", width: 0.9, value: (row) => row?.cPrefix || "-" },
      { label: "Company", width: 1.3, value: "company" },
      { label: "Note", width: 1.8, value: (row) => row?.note || "-" },
      {
        label: "Status",
        width: 1,
        value: (row) => row?.status?.status || row?.status || "-",
      },
    ],
  },
  child_category_summary_report: {
    documentLabel: "Child Category Summary Report",
    documentNumberPrefix: "CHILD-CATEGORY-SUMMARY",
    reportTitle: "Child Category Summary Report",
    fallbackRecordPrefix: "CHD",
    identifierLabel: "Child Category Code",
    orientation: "portrait",
    rowsPerPage: 18,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Child Category Code",
        width: 1.2,
        value: (row) => buildPrefixedIdentifier("CHD", row?.id),
      },
      { label: "Name", width: 1.5, value: "childCategoryName" },
      { label: "Prefix", width: 0.9, value: (row) => row?.chPrefix || "-" },
      { label: "SubCategory", width: 1.4, value: "subCategory" },
      {
        label: "Description",
        width: 1.8,
        value: (row) => row?.description || "-",
      },
      {
        label: "Status",
        width: 1,
        value: (row) => row?.status?.status || row?.status || "-",
      },
    ],
  },
  payment_type_summary_report: {
    documentLabel: "Payment Type Summary Report",
    documentNumberPrefix: "PAYMENT-TYPE-SUMMARY",
    reportTitle: "Payment Type Summary Report",
    fallbackRecordPrefix: "PAY",
    identifierLabel: "Payment Code",
    orientation: "portrait",
    rowsPerPage: 20,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Payment Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("PAY", row?.id),
      },
      { label: "Payment Name", width: 1.7, value: "name" },
      { label: "Note", width: 2.5, value: (row) => row?.note || "-" },
    ],
  },
  product_summary_report: {
    documentLabel: "Product Summary Report",
    documentNumberPrefix: "PRODUCT-SUMMARY",
    reportTitle: "Product Summary Report",
    fallbackRecordPrefix: "PRD",
    identifierLabel: "Product ID",
    identifierValue: "productId",
    orientation: "landscape",
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "#",
        visibilityLabels: ["#"],
        width: 0.3,
        value: (_row, index) => index + 1,
      },
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 1.1,
        value: (row) => row?.status?.status || row?.status || "-",
      },

      {
        label: "P Id & Name",
        visibilityLabels: ["P Id & Name"],
        width: 2,
        value: (row) =>
          [
            `P Id: ${row?.productId || buildPrefixedIdentifier("PRD", row?.id)}`,
            `P Name: ${row?.productName || "-"}`,
            `S Name: ${row?.shortName || "-"}`,
          ].join("\n"),
      },

      {
        label: "All Category",
        visibilityLabels: ["All Category"],
        width: 1.8,
        value: (row) =>
          [
            `Cat: ${row?.category || "-"}`,
            `Sub: ${row?.subCategory || "-"}`,
            `Child: ${row?.childCategory || "-"}`,
          ].join("\n"),
      },

      {
        label: "Image",
        visibilityLabels: ["Image"],
        width: 1,
        type: "image",
        value: (row) => row?.image || null,
      },

      {
        label: "Price",
        visibilityLabels: ["Price"],
        width: 0.8,
        align: "flex-end",
        value: (row) => row?.basePrice ?? 0,
      },

      {
        label: "Min Stock",
        visibilityLabels: ["MinStock"],
        width: 0.9,
        value: (row) => row?.minStock || "-",
      },

      {
        label: "Measurement",
        visibilityLabels: ["Measurement"],
        width: 1.7,
        value: (row) =>
          [
            `U: ${row?.unit || row?.uom || "-"}`,
            `S/W: ${row?.sizeOrWeight || "-"}`,
          ].join("\n"),
      },

      {
        label: "Old P Id",
        visibilityLabels: ["Old P Id"],
        width: 1,
        value: (row) => row?.oldProductId || "-",
      },

      {
        label: "BATCH & WR",
        visibilityLabels: ["BATCH & WR"],
        width: 1.2,
        value: (row) =>
          [`B: ${row?.batchNo || "-"}`, `W: ${row?.warranty || "-"}`].join(
            "\n",
          ),
      },

      // Every boolean product flag consolidated into one column, laid out as a
      // 2-column grid — replaces four separate single-value columns (Is Asset,
      // Is SaleAble, SN & QR Code, RM & Scale) that were eating table width.
      {
        label: "Flags",
        visibilityLabels: ["Flags"],
        width: 2,
        value: (row) =>
          [
            `Asset: ${row?.isAsset ? "Yes" : "No"}`,
            `Sale: ${row?.isSaleAble ? "Yes" : "No"}`,
            `RawMtl: ${row?.isRawMaterial ? "Yes" : "No"}`,
            `Scale: ${row?.isScaleable ? "Yes" : "No"}`,
            `SN: ${row?.sn ? "Yes" : "No"}`,
            `QR: ${row?.qrCode ? "Yes" : "No"}`,
          ].join("\n"),
      },

      {
        label: "Description",
        visibilityLabels: ["Description"],
        width: 2,
        value: (row) => row?.description || "-",
      },

      {
        label: "Attribution",
        visibilityLabels: ["Attribution"],
        width: 1.8,
        value: (row) =>
          [
            `C: ${row?.crBy || row?.creator || "-"}`,
            `A: ${row?.appBy || row?.approver || "-"}`,
          ].join("\n"),
      },
    ],
  },

  quantity_type_summary_report: {
    documentLabel: "Quantity Type Summary Report",
    documentNumberPrefix: "QUANTITY-TYPE-SUMMARY",
    reportTitle: "Quantity Type Summary Report",
    fallbackRecordPrefix: "QTY",
    identifierLabel: "Quantity Code",
    identifierValue: "codeName",
    orientation: "portrait",
    rowsPerPage: 20,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Quantity Code",
        width: 1.1,
        value: (row) =>
          row?.codeName || buildPrefixedIdentifier("QTY", row?.id),
      },
      { label: "Quantity Name", width: 1.4, value: "name" },
      { label: "Code Name", width: 1.2, value: (row) => row?.codeName || "-" },
      { label: "Note", width: 2.3, value: (row) => row?.note || "-" },
    ],
  },
  sub_category_summary_report: {
    documentLabel: "Sub Category Summary Report",
    documentNumberPrefix: "SUB-CATEGORY-SUMMARY",
    reportTitle: "Sub Category Summary Report",
    fallbackRecordPrefix: "SUB",
    identifierLabel: "Sub Category Code",
    orientation: "portrait",
    rowsPerPage: 18,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Sub Category Code",
        width: 1.2,
        value: (row) => buildPrefixedIdentifier("SUB", row?.id),
      },
      { label: "Name", width: 1.5, value: "subCategoryName" },
      { label: "Prefix", width: 0.9, value: (row) => row?.sPrefix || "-" },
      { label: "Category", width: 1.4, value: "category" },
      {
        label: "Description",
        width: 1.8,
        value: (row) => row?.description || "-",
      },
      {
        label: "Status",
        width: 1,
        value: (row) => row?.status?.status || row?.status || "-",
      },
    ],
  },
  unit_summary_report: {
    documentLabel: "Unit Summary Report",
    documentNumberPrefix: "UNIT-SUMMARY",
    reportTitle: "Unit Summary Report",
    fallbackRecordPrefix: "UNT",
    identifierLabel: "Unit Code",
    orientation: "portrait",
    rowsPerPage: 20,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Unit Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("UNT", row?.id),
      },
      { label: "Unit Name", width: 1.5, value: "name" },
      { label: "Quantity", width: 1, value: (row) => row?.qty || "-" },
      { label: "Note", width: 2.1, value: (row) => row?.note || "-" },
      {
        label: "Status",
        width: 1,
        value: (row) => row?.status?.status || row?.status || "-",
      },
    ],
  },
  dealer_summary_report: {
    documentLabel: "Partner Summary Report",
    documentNumberPrefix: "PARTNER-SUMMARY",
    reportTitle: "Partner Summary Report",
    fallbackRecordPrefix: "PAR",
    identifierLabel: "Partner Code",
    identifierValue: "dealerCode",
    orientation: "portrait",
    rowsPerPage: 11,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Partner Code",
        width: 1,
        value: (row) =>
          row?.dealerCode || buildPrefixedIdentifier("PAR", row?.id),
      },
      {
        label: "Trade Name",
        width: 1.3,
        value: (row) => row?.tradeName || "-",
      },
      { label: "Phone", width: 1.1, value: (row) => row?.phone || "-" },
      { label: "Email", width: 1.4, value: (row) => row?.email || "-" },
      { label: "Address", width: 2.1, value: (row) => row?.address || "-" },
      {
        label: "Zone / District",
        width: 1.5,
        value: (row) =>
          [row?.zone, row?.district].filter(Boolean).join(" / ") || "-",
      },
      {
        label: "Sales Person",
        width: 1.1,
        value: (row) => row?.employeeName || "-",
      },
      { label: "Group", width: 0.9, value: (row) => row?.dealerGroup || "-" },
      {
        label: "Due Limit",
        width: 0.8,
        value: (row) => row?.dueLimit || "-",
        align: "flex-end",
      },
      {
        label: "Status",
        width: 0.8,
        value: (row) => row?.status?.status || row?.status || "-",
      },
    ],
  },
  cycle_count_summary_report: {
    documentLabel: "Cycle Count Summary Report",
    documentNumberPrefix: "CYCLE-COUNT-SUMMARY",
    reportTitle: "Cycle Count Summary Report",
    fallbackRecordPrefix: "CCT",
    identifierLabel: "Plan Code",
    identifierValue: "code",
    orientation: "portrait",
    rowsPerPage: 13,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Plan Code",
        width: 1,
        value: (row) => row?.code || buildPrefixedIdentifier("CCT", row?.id),
      },
      { label: "Plan", width: 1.5, value: (row) => row?.name || "-" },
      { label: "Scope", width: 1.1, value: (row) => row?.countScope || "-" },
      { label: "Sector", width: 1.2, value: (row) => row?.sectorName || "-" },
      {
        label: "Scheduled",
        width: 1,
        value: (row) => row?.scheduledDate || "-",
      },
      {
        label: "Counted",
        width: 0.8,
        value: (row) => row?.countedItems || 0,
        align: "flex-end",
      },
      {
        label: "Total",
        width: 0.8,
        value: (row) => row?.totalItems || 0,
        align: "flex-end",
      },
      {
        label: "Variances",
        width: 0.9,
        value: (row) => row?.varianceItems || 0,
        align: "flex-end",
      },
      { label: "Status", width: 1, value: (row) => row?.status || "-" },
    ],
  },
  company_summary_report: {
    documentLabel: "Company Summary Report",
    documentNumberPrefix: "COMPANY-SUMMARY",
    reportTitle: "Company Summary Report",
    fallbackRecordPrefix: "COM",
    identifierLabel: "Company Code",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Company Code",
        width: 1,
        value: (row) => buildPrefixedIdentifier("COM", row?.id),
      },
      { label: "Name Eng", width: 1.4, value: (row) => row?.nameEn || "-" },
      { label: "Name Bang", width: 1.4, value: (row) => row?.nameBn || "-" },
      { label: "Mobile", width: 1.1, value: (row) => row?.mobile || "-" },
      { label: "Phone", width: 1.1, value: (row) => row?.phone || "-" },
      { label: "Email", width: 1.4, value: (row) => row?.email || "-" },
      { label: "Website", width: 1.3, value: (row) => row?.website || "-" },
      { label: "TIN", width: 1, value: (row) => row?.tin || "-" },
      { label: "BIN", width: 1, value: (row) => row?.bin || "-" },
      {
        label: "Status",
        width: 0.9,
        value: (row) => row?.status?.status || row?.status || "-",
      },
    ],
  },
  department_summary_report: {
    documentLabel: "Department Summary Report",
    documentNumberPrefix: "DEPARTMENT-SUMMARY",
    reportTitle: "Department Summary Report",
    fallbackRecordPrefix: "DEP",
    identifierLabel: "Department Code",
    orientation: "portrait",
    rowsPerPage: 20,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Department Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("DEP", row?.id),
      },
      {
        label: "Department Name",
        width: 1.5,
        value: (row) => row?.name || "-",
      },
      {
        label: "Location",
        width: 1.5,
        value: (row) => row?.depLocation || "-",
      },
      {
        label: "Description",
        width: 2.2,
        value: (row) => row?.description || "-",
      },
      {
        label: "Status",
        width: 1,
        value: (row) => row?.status?.status || row?.status || "-",
      },
    ],
  },
  designation_summary_report: {
    documentLabel: "Designation Summary Report",
    documentNumberPrefix: "DESIGNATION-SUMMARY",
    reportTitle: "Designation Summary Report",
    fallbackRecordPrefix: "DSG",
    identifierLabel: "Designation Code",
    orientation: "portrait",
    rowsPerPage: 18,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Designation Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("DSG", row?.id),
      },
      { label: "Name", width: 1.4, value: (row) => row?.name || "-" },
      {
        label: "Department",
        width: 1.4,
        value: (row) => row?.department || "-",
      },
      {
        label: "Leave Count",
        width: 1,
        value: (row) => row?.leaveCount || 0,
        align: "flex-end",
      },
      {
        label: "Description",
        width: 1.9,
        value: (row) => row?.description || "-",
      },
      {
        label: "Status",
        width: 1,
        value: (row) => row?.status?.status || row?.status || "-",
      },
    ],
  },
  sector_summary_report: {
    documentLabel: "Sales Point Summary Report",
    documentNumberPrefix: "SECTOR-SUMMARY",
    reportTitle: "Sales Point Summary Report",
    fallbackRecordPrefix: "SEC",
    identifierLabel: "Sales Point Code",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Sales Point Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("SEC", row?.id),
      },
      { label: "Company", width: 1.4, value: (row) => row?.company || "-" },
      { label: "Sector", width: 1.3, value: (row) => row?.name || "-" },
      { label: "Type", width: 1.1, value: (row) => row?.sectorType || "-" },
      {
        label: "Sales Point",
        width: 1.3,
        value: (row) => row?.salesPointName || "-",
      },
      {
        label: "Incharge",
        width: 1.2,
        value: (row) => row?.inchargeName || "-",
      },
      { label: "Phone", width: 1.1, value: (row) => row?.inchargePhone || "-" },
      {
        label: "Feed Cost",
        width: 0.9,
        value: (row) => row?.feedDepotCost || "-",
        align: "flex-end",
      },
      {
        label: "Chicks Cost",
        width: 0.9,
        value: (row) => row?.chicksDepotCost || "-",
        align: "flex-end",
      },
      {
        label: "Status",
        width: 0.9,
        value: (row) => row?.status?.status || row?.status || "-",
      },
    ],
  },
  permissions_summary_report: {
    documentLabel: "Permissions Summary Report",
    documentNumberPrefix: "PERMISSIONS-SUMMARY",
    reportTitle: "Permissions Summary Report",
    fallbackRecordPrefix: "PERM",
    identifierLabel: "Permission Code",
    orientation: "portrait",
    rowsPerPage: 16,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Permission Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("PERM", row?.id),
      },
      {
        label: "Permission Name",
        width: 2.2,
        value: (row) => row?.name || "-",
      },
      { label: "Module", width: 1.2, value: (row) => row?.module || "-" },
      { label: "Action", width: 1.1, value: (row) => row?.action || "-" },
    ],
  },
  roles_summary_report: {
    documentLabel: "Roles Summary Report",
    documentNumberPrefix: "ROLES-SUMMARY",
    reportTitle: "Roles Summary Report",
    fallbackRecordPrefix: "ROL",
    identifierLabel: "Role Code",
    orientation: "portrait",
    rowsPerPage: 18,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Role Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("ROL", row?.id),
      },
      { label: "Role Name", width: 1.6, value: (row) => row?.roleName || "-" },
      {
        label: "Description",
        width: 2.6,
        value: (row) => row?.description || "-",
      },
    ],
  },
  user_summary_report: {
    documentLabel: "Users Summary Report",
    documentNumberPrefix: "USERS-SUMMARY",
    reportTitle: "Users Summary Report",
    fallbackRecordPrefix: "USR",
    identifierLabel: "User Code",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "User Code",
        width: 1,
        value: (row) => buildPrefixedIdentifier("USR", row?.id),
      },
      { label: "Name", width: 1.2, value: (row) => row?.name || "-" },
      { label: "Username", width: 1.2, value: (row) => row?.username || "-" },
      { label: "Email", width: 1.4, value: (row) => row?.email || "-" },
      { label: "Type", width: 1.1, value: (row) => row?.userType || "-" },
      {
        label: "Employee",
        width: 1.2,
        value: (row) => row?.employeeName || "-",
      },
      { label: "Company", width: 1.2, value: (row) => row?.company || "-" },
      {
        label: "Department",
        width: 1.2,
        value: (row) => row?.department || "-",
      },
      { label: "Roles", width: 1.8, value: (row) => row?.roles || "-" },
      {
        label: "Status",
        width: 0.9,
        value: (row) => (Number(row?.status?.status) ? "Active" : "Inactive"),
      },
    ],
  },
  emp_sales_group_summary_report: {
    documentLabel: "Employee Sales Group Summary Report",
    documentNumberPrefix: "EMP-SALES-GROUP-SUMMARY",
    reportTitle: "Employee Sales Group Summary Report",
    fallbackRecordPrefix: "ESG",
    identifierLabel: "Group Code",
    orientation: "portrait",
    rowsPerPage: 13,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Group Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("ESG", row?.id),
      },
      {
        label: "Group Name",
        width: 1.4,
        value: (row) => row?.groupName || "-",
      },
      {
        label: "Location",
        width: 1.3,
        value: (row) => row?.groupLocation || "-",
      },
      { label: "Leader", width: 1.3, value: (row) => row?.groupLeader || "-" },
      { label: "Supervisor", width: 1.3, value: (row) => row?.groupSup || "-" },
      { label: "Employees", width: 2, value: (row) => row?.employees || "-" },
      { label: "Note", width: 1.6, value: (row) => row?.note || "-" },
      {
        label: "Status",
        width: 0.9,
        value: (row) => row?.status?.status || row?.status || "-",
      },
    ],
  },
  user_activity_summary_report: {
    documentLabel: "User Activity Summary Report",
    documentNumberPrefix: "USER-ACTIVITY-SUMMARY",
    reportTitle: "User Activity Summary Report",
    fallbackRecordPrefix: "UACT",
    identifierLabel: "Activity Code",
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    singlePrintComponentKey: "productRequestSinglePrint",
    printColumns: [
      {
        label: "Activity Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("UACT", row?.id),
      },
      { label: "User ID", width: 0.9, value: (row) => row?.user_id || "-" },
      { label: "User Name", width: 1.2, value: (row) => row?.user_name || "-" },
      { label: "Module", width: 1.2, value: (row) => row?.module_name || "-" },
      { label: "Message", width: 2.4, value: (row) => row?.message || "-" },
      {
        label: "Created At",
        width: 1.3,
        value: (row) => row?.created_at || "-",
      },
      {
        label: "Updated At",
        width: 1.3,
        value: (row) => row?.updated_at || "-",
      },
    ],
  },
  log_activity_summary_report: {
    documentLabel: "Log Activity Summary Report",
    documentNumberPrefix: "LOG-ACTIVITY-SUMMARY",
    reportTitle: "Log Activity Summary Report",
    fallbackRecordPrefix: "LOG",
    identifierLabel: "Log Code",
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Log Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("LOG", row?.id),
      },
      { label: "User ID", width: 0.9, value: (row) => row?.user_id || "-" },
      { label: "User Name", width: 1.2, value: (row) => row?.user_name || "-" },
      { label: "Subject", width: 1.3, value: (row) => row?.subject || "-" },
      { label: "URL", width: 2.1, value: (row) => row?.url || "-" },
      { label: "Method", width: 0.9, value: (row) => row?.method || "-" },
      { label: "IP", width: 1, value: (row) => row?.ip || "-" },
      {
        label: "Created At",
        width: 1.3,
        value: (row) => row?.created_at || "-",
      },
    ],
  },
  bank_list_summary_report: {
    documentLabel: "Bank List Summary Report",
    documentNumberPrefix: "BANK-LIST-SUMMARY",
    reportTitle: "Bank Registry Summary Report",
    fallbackRecordPrefix: "BANK",
    identifierLabel: "Bank Code",
    identifierValue: (row) => row?.shortName || row?.accountNo,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Bank Code",
        width: 0.8,
        value: (row) => row?.shortName || row?.accountNo || row?.id,
      },
      {
        label: "Company",
        width: 1.2,
        value: (row) => row?.company || row?.company?.nameEn,
      },
      { label: "Bank Name", width: 1.5, value: "bankName" },
      { label: "Account No", width: 1.2, value: "accountNo" },
      { label: "Branch", width: 1.2, value: (row) => row?.bankBranch || "N/A" },
      { label: "Type", width: 1.1, value: "bankaAccountType" },
      {
        label: "Balance",
        width: 1,
        value: (row) => row?.partyCurrentBalance || row?.openingBalance || 0,
        align: "flex-end",
      },
      { label: "Contact", width: 1.1, value: (row) => row?.contactNo || "N/A" },
      { label: "Status", width: 0.9, value: "status" },
    ],
  },
  bank_transfer_summary_report: {
    documentLabel: "Bank Transfer Summary Report",
    documentNumberPrefix: "BANK-TRANSFER-SUMMARY",
    reportTitle: "Bank Transfer Summary Report",
    fallbackRecordPrefix: "BTR",
    identifierLabel: "Transfer Code",
    identifierValue: (row) => row?.btrId || row?.transactionId,
    orientation: "portrait",
    rowsPerPage: 13,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Transfer Code",
        width: 1,
        value: (row) => row?.btrId || row?.id,
      },
      {
        label: "Transfer Date",
        width: 1.1,
        value: (row) =>
          row?.transactionDate
            ? dayjs(row.transactionDate).format("YYYY-MM-DD")
            : "-",
      },
      { label: "Bank From", width: 1.5, value: "bankFrom" },
      { label: "Bank To", width: 1.5, value: "bankTo" },
      { label: "Type", width: 1, value: "transferType" },
      { label: "Mode", width: 1, value: "modeOfTransfer" },
      { label: "Amount", width: 0.9, value: "amount", align: "flex-end" },
      {
        label: "Transaction ID",
        width: 1.1,
        value: (row) => row?.transactionId || "N/A",
      },
      {
        label: "Status",
        width: 0.9,
        value: (row) => row?.status?.status || row?.status || "-",
      },
    ],
  },
  bank_ledger_summary_report: {
    documentLabel: "Bank Ledger Summary Report",
    documentNumberPrefix: "BANK-LEDGER-SUMMARY",
    reportTitle: "Bank Ledger Report",
    fallbackRecordPrefix: "BLR",
    identifierLabel: "Voucher No",
    identifierValue: (row) => row?.voucherNo || row?.bankcode,
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Voucher No",
        width: 1,
        value: (row) => row?.voucherNo || "N/A",
      },
      { label: "Bank Code", width: 0.9, value: "bankcode" },
      { label: "Bank", width: 1.2, value: "bankname" },
      { label: "Company", width: 1.2, value: "companyname" },
      { label: "Voucher Type", width: 1, value: "voucherType" },
      { label: "Voucher Date", width: 1, value: "voucherDate" },
      { label: "Debit", width: 0.8, value: "debit", align: "flex-end" },
      { label: "Credit", width: 0.8, value: "credit", align: "flex-end" },
      { label: "Balance", width: 0.9, value: "balance", align: "flex-end" },
      { label: "Note", width: 1.4, value: (row) => row?.note || "-" },
    ],
  },
  chart_of_head_ledger_summary_report: {
    documentLabel: "Chart Of Head Ledger Summary Report",
    documentNumberPrefix: "CHART-LEDGER-SUMMARY",
    reportTitle: "Chart Of Head Ledger Report",
    fallbackRecordPrefix: "CHL",
    identifierLabel: "Voucher No",
    identifierValue: (row) => row?.voucherNo || row?.chartOfHeadId,
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Voucher No",
        width: 1,
        value: (row) => row?.voucherNo || "N/A",
      },
      { label: "Chart ID", width: 0.9, value: "chartOfHeadId" },
      { label: "Company", width: 1.1, value: "companyname" },
      { label: "Ledger Detail", width: 1.8, value: (row) => row?.name || "-" },
      { label: "Voucher Type", width: 1, value: "voucherType" },
      { label: "Voucher Date", width: 1, value: "voucherDate" },
      { label: "Debit", width: 0.8, value: "debit", align: "flex-end" },
      { label: "Credit", width: 0.8, value: "credit", align: "flex-end" },
      { label: "Balance", width: 0.9, value: "balance", align: "flex-end" },
      { label: "Note", width: 1.2, value: (row) => row?.note || "-" },
    ],
  },
  journal_entry_summary_report: {
    documentLabel: "Journal Entry Summary Report",
    documentNumberPrefix: "JOURNAL-ENTRY-SUMMARY",
    reportTitle: "Journal Entry Summary Report",
    fallbackRecordPrefix: "JRN",
    identifierLabel: "Voucher No",
    identifierValue: (row) => row?.voucherNo || row?.trxId,
    orientation: "portrait",
    rowsPerPage: 13,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Voucher No",
        width: 1,
        value: (row) => row?.voucherNo || row?.id,
      },
      { label: "Company", width: 1.1, value: "company" },
      { label: "Debit Group", width: 1.2, value: "debitSubGroup" },
      { label: "Debit Ledger", width: 1.2, value: "debitHead" },
      { label: "Credit Group", width: 1.2, value: "creditSubGroup" },
      { label: "Credit Ledger", width: 1.2, value: "creditHead" },
      { label: "Amount", width: 0.8, value: "debit", align: "flex-end" },
      {
        label: "Voucher Date",
        width: 1,
        value: (row) =>
          row?.voucherDate
            ? dayjs(row.voucherDate).format("YYYY-MM-DD")
            : "N/A",
      },
      { label: "Transaction", width: 1.1, value: (row) => row?.trxId || "N/A" },
      {
        label: "Status",
        width: 0.9,
        value: (row) =>
          row?.status?.status === 0
            ? "Pending"
            : row?.status?.status === 1
              ? "Approved"
              : row?.status?.status === 2
                ? "Rejected"
                : row?.status?.status || row?.status || "-",
      },
    ],
  },
  payment_payable_summary_report: {
    documentLabel: "Payment Payable Summary Report",
    documentNumberPrefix: "PAYABLE-SUMMARY",
    reportTitle: "Payment Payable Summary Report",
    fallbackRecordPrefix: "PPY",
    identifierLabel: "Voucher No",
    identifierValue: (row) => row?.voucherNo || row?.trxId,
    orientation: "portrait",
    rowsPerPage: 13,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Voucher No",
        width: 1.1,
        value: (row) => row?.voucherNo || row?.id,
      },
      { label: "Company", width: 1.2, value: "company" },
      { label: "Dealer", width: 1.4, value: "dealer" },
      { label: "Amount", width: 0.8, value: "amount", align: "flex-end" },
      {
        label: "Paid Date",
        width: 1,
        value: (row) =>
          row?.paidDate ? dayjs(row.paidDate).format("YYYY-MM-DD") : "N/A",
      },
      { label: "Payment Type", width: 1.3, value: "bank" },
      { label: "Payment Mode", width: 1, value: "paymentMode" },
      { label: "Payment For", width: 1.1, value: "pFor" },
      {
        label: "Status",
        width: 0.9,
        value: (row) =>
          row?.status?.status === 0
            ? "Pending"
            : row?.status?.status === 1
              ? "Approved"
              : row?.status?.status === 2
                ? "Rejected"
                : row?.status?.status || row?.status || "-",
      },
    ],
  },
  payment_receive_summary_report: {
    documentLabel: "Payment Receive Summary Report",
    documentNumberPrefix: "PAYMENT-RECEIVE-SUMMARY",
    reportTitle: "Payment Receive Summary Report",
    fallbackRecordPrefix: "PRC",
    identifierLabel: "Voucher No",
    identifierValue: (row) => row?.voucherNo || row?.trxId,
    orientation: "portrait",
    rowsPerPage: 13,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Voucher No",
        width: 1.1,
        value: (row) => row?.voucherNo || row?.id,
      },
      {
        label: "Voucher Date",
        width: 1,
        value: (row) =>
          row?.recDate ? dayjs(row.recDate).format("YYYY-MM-DD") : "N/A",
      },
      { label: "Company", width: 1.2, value: "company" },
      { label: "Dealer", width: 1.4, value: "dealer" },
      { label: "Amount", width: 0.8, value: "amount", align: "flex-end" },
      { label: "Payment For", width: 1.1, value: "pFor" },
      { label: "Payment Mode", width: 1, value: "paymentMode" },
      {
        label: "Transaction No",
        width: 1.1,
        value: (row) => row?.trxId || "N/A",
      },
      {
        label: "Status",
        width: 0.9,
        value: (row) =>
          row?.status?.status === 0
            ? "Pending"
            : row?.status?.status === 1
              ? "Approved"
              : row?.status?.status === 2
                ? "Rejected"
                : row?.status?.status || row?.status || "-",
      },
    ],
  },
  payment_receive_report_summary_report: {
    documentLabel: "Payment Receive Report",
    documentNumberPrefix: "PR-REPORT-SUMMARY",
    reportTitle: "Payment Receive Report",
    fallbackRecordPrefix: "PRR",
    identifierLabel: "Voucher No",
    identifierValue: (row) => row?.voucherNo || row?.trxId,
    orientation: "portrait",
    rowsPerPage: 13,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Voucher No",
        width: 1,
        value: (row) => row?.voucherNo || row?.id,
      },
      { label: "Company", width: 1.1, value: "companyname" },
      { label: "Payment For", width: 1.1, value: "paymentforname" },
      { label: "Chart Head", width: 1.2, value: "chartofheadname" },
      {
        label: "Receive Date",
        width: 1,
        value: (row) =>
          row?.recDate ? dayjs(row.recDate).format("YYYY-MM-DD") : "N/A",
      },
      { label: "Bank", width: 1.1, value: "bankname" },
      { label: "Amount", width: 0.8, value: "amount", align: "flex-end" },
      {
        label: "Transaction",
        width: 1.1,
        value: (row) => row?.trxId || row?.ref || "N/A",
      },
      {
        label: "Check Info",
        width: 1.2,
        value: (row) =>
          `No: ${row?.checkNo || "-"}\nDate: ${row?.checkDate || "-"}`,
      },
      { label: "Note", width: 1.2, value: (row) => row?.note || "-" },
    ],
  },

  payable_queue_summary_report: {
    documentLabel: "Payable Queue Summary Report",
    documentNumberPrefix: "PAYABLE-QUEUE-SUMMARY",
    reportTitle: "Payable Queue Summary Report",
    fallbackRecordPrefix: "PQL",
    identifierLabel: "Invoice Ref",
    identifierValue: "invoiceRef",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Invoice Ref",
        width: 1.1,
        value: (row) =>
          row?.invoiceRef || buildPrefixedIdentifier("PQL", row?.id),
      },
      { label: "Vendor", width: 1.5, value: (row) => row?.vendorName || "-" },
      {
        label: "System Rank",
        width: 0.8,
        value: (row) => row?.systemPriority || 0,
        align: "flex-end",
      },
      {
        label: "Manual Rank",
        width: 0.8,
        value: (row) => row?.manualPriority ?? "-",
        align: "flex-end",
      },
      {
        label: "Amount",
        width: 0.9,
        value: (row) => row?.amount || 0,
        align: "flex-end",
      },
      { label: "Due Date", width: 1, value: (row) => row?.dueDate || "-" },
      {
        label: "Payment Status",
        width: 1,
        value: (row) => row?.paymentStatus || "-",
      },
      {
        label: "Product Type",
        width: 1.1,
        value: (row) => row?.productType || "-",
      },
      {
        label: "Due Rule",
        width: 1.8,
        value: (row) => row?.dueDateRule || "-",
      },
      {
        label: "Approval Context",
        width: 1.6,
        value: (row) => row?.approvalContext || "-",
      },
    ],
  },
  bom_summary_report: {
    documentLabel: "Bill of Materials Summary Report",
    documentNumberPrefix: "BOM-SUMMARY",
    reportTitle: "Bill of Materials Summary Report",
    fallbackRecordPrefix: "BOM",
    identifierLabel: "BOM Code",
    orientation: "portrait",
    rowsPerPage: 13,
    printComponentKey: "bomPrint",
    singlePrintComponentKey: "bomSinglePrint",
    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "BOM Code",
        visibilityLabels: ["BOM Code"],
        width: 1.1,
        value: (row) => row?.code || buildPrefixedIdentifier("BOM", row?.id),
      },
      {
        label: "Product",
        visibilityLabels: ["Product"],
        width: 1.7,
        value: (row) => row?.productName || "-",
      },
      {
        label: "Version",
        visibilityLabels: ["Version"],
        width: 0.9,
        value: (row) => row?.version || "-",
      },
      {
        label: "Components",
        visibilityLabels: ["Components"],
        width: 1,
        value: (row) => row?.componentCount ?? row?.componentsCount ?? 0,
        align: "flex-end",
      },
      {
        label: "Total Cost",
        visibilityLabels: ["Total Cost"],
        width: 1.1,
        value: (row) => Number(row?.totalCost ?? 0).toLocaleString(),
        align: "flex-end",
      },
    ],
  },
  current_stock_summary_report: {
    documentLabel: "Current Stock Summary Report",
    documentNumberPrefix: "STOCK-SUMMARY",
    reportTitle: "Current Stock Summary Report",
    fallbackRecordPrefix: "STK",
    identifierLabel: "Stock Code",
    orientation: "landscape",
    rowsPerPage: 11,
    summaryStatsPosition: "afterTable",

    printComponentKey: "genericSummaryPdf",
    singlePrintComponentKey: "currentStockSinglePrint",
    viewMode: "both",
    summaryStats: (rows = []) => {
      const sectorCount = new Set(
        rows
          .flatMap((row) => row?.sectorNames || [row?.sectorName])
          .filter(Boolean),
      ).size;
      const totalValue = rows.reduce(
        (sum, row) =>
          sum + Number(row?.grandTotalWithReserved ?? row?.totalValue ?? 0),
        0,
      );
      const lowStockCount = rows.filter((row) =>
        Boolean(row?.hasLow ?? row?.lowStock),
      ).length;

      return [
        { label: "Total SKUs", value: String(rows.length) },
        {
          label: "Inventory Value",
          value: Number(totalValue || 0).toLocaleString(),
        },
        { label: "Low Stock", value: String(lowStockCount) },
        { label: "Active Sectors", value: String(sectorCount) },
      ];
    },
    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.8,
        value: (row) =>
          row?.hasLow || row?.lowStock
            ? "Low stock"
            : row?.hasExpired
              ? "Expired"
              : row?.hasExpiringSoon
                ? "Expiring"
                : "Available",
      },
      {
        label: "SKU",
        visibilityLabels: ["SKU"],
        width: 1.1,
        value: (row) => row?.sku || buildPrefixedIdentifier("STK", row?.id),
      },
      {
        label: "Product",
        visibilityLabels: ["Product"],
        width: 1.6,
        value: (row) => row?.productName || "-",
      },
      {
        label: "Sectors",
        visibilityLabels: ["Sector", "Sectors"],
        width: 1.2,
        value: (row) =>
          Array.isArray(row?.sectorNames)
            ? row.sectorNames.join(", ")
            : row?.sectorName || "-",
      },
      {
        label: "Unit",
        visibilityLabels: ["Unit"],
        width: 0.7,
        value: (row) => row?.unit || "-",
      },
      {
        label: "Total Good",
        visibilityLabels: ["Total Good"],
        width: 0.8,
        value: (row) => Number(row?.totalGoodQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Total Used",
        visibilityLabels: ["Total Used"],
        width: 0.8,
        value: (row) => Number(row?.totalUsedQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Total Qty",
        visibilityLabels: [
          "Total Qty",
          "Available",
          "Total Available",
          "Total stock",
        ],
        width: 0.85,
        value: (row) =>
          Number(
            row?.totalAvailableQty ?? row?.availableQty ?? row?.qty ?? 0,
          ).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "In Custody",
        visibilityLabels: ["In Custody"],
        width: 0.8,
        value: (row) =>
          Number(
            row?.totalInCustodyQty ?? row?.inCustodyQty ?? 0,
          ).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Batch",
        visibilityLabels: ["Batch"],
        width: 0.7,
        value: (row) => Number(row?.batchCount ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Expired Batch",
        visibilityLabels: ["Expired Batch"],
        width: 0.85,
        value: (row) => Number(row?.expiredBatchCount ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Reserved",
        visibilityLabels: ["Reserved"],
        width: 0.8,
        value: (row) => row?.totalReservedQty ?? row?.reservedQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Unit Cost",
        visibilityLabels: ["Unit Cost", "Avg. Unit Price"],
        width: 0.85,
        value: (row) =>
          Number(row?.averageUnitCost ?? row?.unitCost ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Total Value",
        visibilityLabels: [
          "Total Value",
          "Grand Total (Incl. Reserved)",
          "Grand Total (Available Only)",
        ],
        width: 0.95,
        value: (row) =>
          Number(
            row?.grandTotalWithReserved ?? row?.totalValue ?? 0,
          ).toLocaleString(),
        align: "flex-end",
      },
    ],
    printDetailColumns: [
      {
        label: "#",
        width: 0.3,
        value: (_row, index) => String(index + 1),
        align: "flex-end",
      },
      {
        label: "Stock Type",
        width: 0.7,
        value: (row) => resolveDetailStockType(row),
      },
      { label: "Sector", width: 1.2, value: (row) => row?.sectorName || "-" },
      { label: "Batch", width: 0.9, value: (row) => row?.batchNo || "-" },
      {
        label: "Reserved Qty",
        width: 0.8,
        value: (row) => Number(row?.reservedQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Total Qty",
        width: 0.8,
        value: (row) =>
          Number(row?.availableQty ?? row?.qty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Total Good",
        width: 0.8,
        value: (row) => Number(row?.totalGoodQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Total Used",
        width: 0.8,
        value: (row) => Number(row?.totalUsedQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Expiry Date",
        width: 0.9,
        value: (row) => row?.expiryDate || "-",
      },
      {
        label: "Unit Cost",
        width: 0.85,
        value: (row) =>
          Number(row?.averageUnitCost ?? row?.unitCost ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Total Amount",
        width: 0.95,
        value: (row) => Number(row?.totalValue ?? 0).toLocaleString(),
        align: "flex-end",
      },
    ],
  },
  stock_dashboard_summary_report: {
    documentLabel: "Stock Dashboard Summary Report",
    documentNumberPrefix: "STOCK-DASHBOARD",
    reportTitle: "Stock Dashboard Summary Report",
    fallbackRecordPrefix: "STD",
    identifierLabel: "Stock Summary Code",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    summaryStats: (rows = []) => {
      const sectorCount = new Set(
        rows.map((row) => row?.sectorName).filter(Boolean),
      ).size;
      const totalAvailable = rows.reduce(
        (sum, row) => sum + Number(row?.availableQty || 0),
        0,
      );
      const totalReserved = rows.reduce(
        (sum, row) => sum + Number(row?.reservedQty || 0),
        0,
      );
      const totalValue = rows.reduce(
        (sum, row) => sum + Number(row?.totalValue || 0),
        0,
      );

      return [
        { label: "Visible Lines", value: String(rows.length) },
        { label: "Active Sectors", value: String(sectorCount) },
        {
          label: "Available Qty",
          value: Number(totalAvailable || 0).toLocaleString(),
        },
        {
          label: "Reserved Qty",
          value: Number(totalReserved || 0).toLocaleString(),
        },
        {
          label: "Inventory Value",
          value: Number(totalValue || 0).toLocaleString(),
        },
      ];
    },
    printColumns: [
      {
        label: "SKU",
        visibilityLabels: ["SKU"],
        width: 1.1,
        value: (row) =>
          row?.sku || buildPrefixedIdentifier("STD", row?.productId || row?.id),
      },
      {
        label: "Product",
        visibilityLabels: ["Product"],
        width: 1.8,
        value: (row) => row?.productName || "-",
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector"],
        width: 1.4,
        value: (row) => row?.sectorName || "-",
      },
      {
        label: "Total Qty",
        visibilityLabels: ["Total Qty"],
        width: 1,
        value: (row) => row?.qty ?? 0,
        align: "flex-end",
      },
      {
        label: "Reserved",
        visibilityLabels: ["Reserved"],
        width: 1,
        value: (row) => row?.reservedQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Available",
        visibilityLabels: ["Available"],
        width: 1,
        value: (row) => row?.availableQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Total Value",
        visibilityLabels: ["Value", "Total Value"],
        width: 1.2,
        value: (row) => Number(row?.totalValue || 0).toLocaleString(),
        align: "flex-end",
      },
    ],
  },
  sector_stock_summary_report: {
    documentLabel: "Sector Stock Summary Report",
    documentNumberPrefix: "SECTOR-STOCK-SUMMARY",
    reportTitle: "Sector Stock Summary Report",
    fallbackRecordPrefix: "SST",
    identifierLabel: "Sector Stock Code",
    orientation: "landscape",
    rowsPerPage: 20,
    printComponentKey: "genericSummaryPdf",
    summaryStats: (rows = []) => {
      const totalAvailable = rows.reduce(
        (sum, row) => sum + Number(row?.availableQty || 0),
        0,
      );
      const totalBookValue = rows.reduce(
        (sum, row) => sum + Number(row?.bookValue || 0),
        0,
      );

      return [
        { label: "Visible Lines", value: String(rows.length) },
        { label: "Available Qty", value: totalAvailable.toLocaleString() },
        { label: "Book Value", value: `৳${totalBookValue.toLocaleString()}` },
      ];
    },
    printColumns: [
      {
        label: "SKU",
        visibilityLabels: ["SKU"],
        width: 1.1,
        value: (row) => row?.sku,
      },
      {
        label: "Product",
        visibilityLabels: ["Product"],
        width: 2,
        value: (row) => row?.productName,
      },
      {
        label: "Batch",
        visibilityLabels: ["Batch"],
        width: 1.1,
        value: (row) => row?.batchNo || "-",
      },
      {
        label: "Type",
        visibilityLabels: ["Type"],
        width: 1.1,
        value: (row) =>
          row?.hasStock === false
            ? "No stock"
            : row?.stockCondition === "used"
              ? "Custody"
              : row?.stockCondition || row?.stockPool || "-",
      },
      {
        label: "Available",
        visibilityLabels: ["Available"],
        width: 1,
        align: "flex-end",
        value: (row) => Number(row?.availableQty || 0).toLocaleString(),
      },
      {
        label: "Book Value",
        visibilityLabels: ["Book Value"],
        width: 1.2,
        align: "flex-end",
        value: (row) => `৳${Number(row?.bookValue || 0).toLocaleString()}`,
      },
    ],
  },
  disposal_summary_report: {
    documentLabel: "Disposal Summary Report",
    documentNumberPrefix: "DISPOSAL-SUMMARY",
    reportTitle: "Disposal Summary Report",
    fallbackRecordPrefix: "DSP",
    identifierLabel: "Disposal Code",
    identifierValue: "code",
    orientation: "portrait",
    rowsPerPage: 4,
    printComponentKey: "disposalPrint",
    singlePrintComponentKey: "disposalSinglePrint",
    summaryStats: (rows = []) => {
      const itemCount = rows.reduce(
        (sum, row) =>
          sum + (row?.items?.length || row?.itemsCount || row?.totalItems || 0),
        0,
      );
      const originalValue = rows.reduce(
        (sum, row) => sum + Number(row?.originalValue || 0),
        0,
      );
      const recoveryValue = rows.reduce(
        (sum, row) => sum + Number(row?.recoveryValue || 0),
        0,
      );

      return [
        { label: "Visible Disposals", value: String(rows.length) },
        { label: "Item Lines", value: String(itemCount) },
        {
          label: "Original Value",
          value: Number(originalValue || 0).toLocaleString(),
        },
        {
          label: "Recovery Value",
          value: Number(recoveryValue || 0).toLocaleString(),
        },
      ];
    },
    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "Code",
        visibilityLabels: ["Code", "Disposal Snapshot", "Disposal Code"],
        width: 1.1,
        value: (row) => row?.code || buildPrefixedIdentifier("DSP", row?.id),
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector", "Disposal Snapshot"],
        width: 1.2,
        value: (row) => row?.sectorName || "-",
      },
      {
        label: "Primary Product",
        visibilityLabels: [
          "Primary Product",
          "Disposal Snapshot",
          "Associated Items",
        ],
        width: 1.6,
        value: (row) =>
          row?.assetName ||
          row?.productName ||
          row?.items?.[0]?.productName ||
          "-",
      },
      {
        label: "Method",
        visibilityLabels: ["Method", "Recipient / Method"],
        width: 1.1,
        value: (row) => row?.disposalMethod || "-",
      },
      {
        label: "Date",
        visibilityLabels: ["Date", "Disposal Snapshot"],
        width: 1,
        value: (row) => row?.disposalDate || "-",
      },
      {
        label: "Original",
        visibilityLabels: ["Original", "Values"],
        width: 1,
        value: (row) => Number(row?.originalValue || 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Recovery",
        visibilityLabels: ["Recovery", "Values"],
        width: 1,
        value: (row) => Number(row?.recoveryValue || 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Items",
        visibilityLabels: ["Items", "Associated Items", "Disposal Snapshot"],
        width: 0.8,
        value: (row) =>
          row?.items?.length ?? row?.itemsCount ?? row?.totalItems ?? 0,
        align: "flex-end",
      },
    ],
  },
  grn_summary_report: {
    documentLabel: "Goods Receipt Summary Report",
    documentNumberPrefix: "GRN-SUMMARY",
    reportTitle: "Goods Receipt Summary",
    fallbackRecordPrefix: "GRN",
    identifierLabel: "GRN Number",
    identifierValue: "grnNo",
    orientation: "portrait",
    rowsPerPage: 6,
    printComponentKey: "grnPrint",
    singlePrintComponentKey: "grnSinglePrint",

    summaryStats: (rows = []) => {
      const itemCount = rows.reduce(
        (sum, row) => sum + (row?.items?.length || row?.itemsCount || 0),
        0,
      );

      const receivedQty = rows.reduce((sum, row) => {
        return (
          sum +
          (row?.items?.reduce(
            (qty, item) =>
              qty + Number(item?.receivedQty || item?.quantity || 0),
            0,
          ) || 0)
        );
      }, 0);

      const totalAmount = rows.reduce(
        (sum, row) => sum + Number(row?.grandTotal || row?.totalAmount || 0),
        0,
      );

      return [
        {
          label: "Visible GRNs",
          value: String(rows.length),
        },
        {
          label: "Received Items",
          value: String(itemCount),
        },
        {
          label: "Received Qty",
          value: String(receivedQty),
        },
        {
          label: "Total Value",
          value: `${Number(totalAmount).toLocaleString()}`,
        },
      ];
    },

    printColumns: [
      {
        label: "#",
        visibilityLabels: ["#"],
        width: 0.45,
        value: (_row, index) => index + 1,
        align: "flex-end",
      },

      {
        label: "GRN Number",
        visibilityLabels: ["GRN Number", "GRN"],
        width: 1.2,
        value: (row) =>
          row?.grnNo || row?.grnCode || buildPrefixedIdentifier("GRN", row?.id),
      },

      {
        label: "PO Number",
        visibilityLabels: ["PO Number", "Purchase Order"],
        width: 1.2,
        value: (row) =>
          row?.purchaseOrder?.poNo || row?.poNo || row?.poRef || "-",
      },

      {
        label: "Vendor",
        visibilityLabels: ["Vendor", "Supplier"],
        width: 1.5,
        value: (row) =>
          row?.vendor?.display_name ||
          row?.vendor?.legal_name ||
          row?.vendorName ||
          "-",
      },

      {
        label: "Company / Sector",
        visibilityLabels: ["Company / Sector"],
        width: 1.8,
        value: (row) => {
          const company = row?.company?.nameEn || row?.companyName || "-";

          const sector = row?.sector?.name || row?.sectorName || "-";

          return `${company} | ${sector}`;
        },
      },

      {
        label: "Received Date",
        visibilityLabels: ["Received Date", "Date"],
        width: 1,
        value: (row) =>
          row?.receivedDate
            ? row.receivedDate.split("T")[0]
            : row?.grnDate
              ? row.grnDate.split("T")[0]
              : "-",
      },

      {
        label: "Received By",
        visibilityLabels: ["Received By"],
        width: 1.2,
        value: (row) =>
          row?.receivedBy?.name ||
          row?.receiverName ||
          row?.createdByName ||
          "-",
      },
      {
        label: "Unload Bill",
        visibilityLabels: ["Unload Bill"],
        width: 0.7,
        align: "flex-end",
        value: (row) => {
          // 1. Sum unload bills from child chunks if available[cite: 4, 5]
          const chunkTotal = Array.isArray(row?.chunks)
            ? row.chunks.reduce(
                (sum, chunk) => sum + Number(chunk?.unloadBill || 0),
                0,
              )
            : 0;

          // 2. Fall back to parent properties if no chunk total exists[cite: 5]
          const total =
            chunkTotal > 0
              ? chunkTotal
              : Number(
                  row?.unloadBill ||
                    row?.totalUnloadBill ||
                    row?.unloadingCharge ||
                    0,
                );

          return total ? total.toLocaleString() : "0";
        },
      },

      {
        label: "Items",
        visibilityLabels: ["Items"],
        width: 0.7,
        align: "flex-end",
        value: (row) => row?.itemsCount || row?.items?.length || 0,
      },

      {
        label: "Categories",
        visibilityLabels: ["Categories", "Products"],
        width: 1.8,
        value: (row) => {
          if (!Array.isArray(row?.items) || row.items.length === 0) return "-";

          const map = {};

          row.items.forEach((item) => {
            const category =
              item?.product?.category?.name ||
              item?.category?.name ||
              "Uncategorized";

            map[category] = (map[category] || 0) + 1;
          });

          return Object.entries(map)
            .map(([cat, count]) => `${cat} (${count})`)
            .join("; ");
        },
      },

      {
        label: "Received Qty",
        visibilityLabels: ["Received Qty"],
        width: 0.9,
        align: "flex-end",
        value: (row) =>
          row?.items?.reduce(
            (sum, item) =>
              sum + Number(item?.receivedQty || item?.quantity || 0),
            0,
          ) || 0,
      },

      {
        label: "Amount",
        visibilityLabels: ["Amount", "Total"],
        width: 1,
        align: "flex-end",
        value: (row) =>
          `${Number(
            row?.grandTotal || row?.totalAmount || 0,
          ).toLocaleString()}`,
      },

      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 1,
        value: (row) =>
          row?.status
            ?.replace(/_/g, " ")
            ?.replace(/\b\w/g, (c) => c.toUpperCase()) || "-",
      },
    ],
  },
  material_return_summary_report: {
    documentLabel: "Material Return Summary Report",
    documentNumberPrefix: "MAT-RETURN-SUMMARY",
    reportTitle: "Material Return Summary Report",
    fallbackRecordPrefix: "MRT",
    identifierLabel: "Return Code",
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "materialReturnPrint",
    singlePrintComponentKey: "materialReturnSinglePrint",
    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "Return Code",
        visibilityLabels: ["Return Code"],
        width: 1.2,
        value: (row) => row?.code || buildPrefixedIdentifier("MRT", row?.id),
      },
      {
        label: "Returned By",
        visibilityLabels: ["Returned By"],
        width: 1.3,
        value: (row) => row?.returner || row?.returnedByName || "-",
      },
      {
        label: "Issue Ref",
        visibilityLabels: ["Issue Ref"],
        width: 1.2,
        value: (row) => row?.original_issue || row?.issueRef || "-",
      },
      {
        label: "Date",
        visibilityLabels: ["Date", "Return Date"],
        width: 1,
        value: (row) => row?.returnDate || "-",
      },
      {
        label: "Items",
        visibilityLabels: ["Items"],
        width: 0.9,
        value: (row) => row?.totalItems ?? 0,
        align: "flex-end",
      },
    ],
  },
  product_request_summary_report: {
    documentLabel: "Product Request Summary Report",
    documentNumberPrefix: "PRODUCT-REQ-SUMMARY",
    reportTitle: "Product Request Summary ",
    fallbackRecordPrefix: "PRD-REQ",
    identifierLabel: "Request Code",
    identifierValue: "requestNo",
    orientation: "portrait",
    rowsPerPage: 7,
    printComponentKey: "productRequestPrint",
    singlePrintComponentKey: "productRequestSinglePrint",
    summaryStats: (rows = []) => {
      const itemCount = rows.reduce(
        (sum, row) => sum + (row?.items?.length || 0),
        0,
      );
      const totalAmount = rows.reduce(
        (sum, row) => sum + Number(row?.totalAmount || 0),
        0,
      );
      const sampleItemCount = rows.reduce(
        (sum, row) =>
          sum + (row?.items || []).filter((item) => item?.withSample).length,
        0,
      );

      return [
        { label: "Visible Requests", value: String(rows.length) },
        { label: "Requested Items", value: String(itemCount) },
        { label: "Sample Items", value: String(sampleItemCount) },
        {
          label: "Estimated Amount",
          value: Number(totalAmount || 0).toLocaleString(),
        },
      ];
    },
    printColumns: [
      {
        label: "#",
        visibilityLabels: ["#"],
        width: 0.5,
        value: (_row, rowIndex) => rowIndex + 1,
        align: "flex-end",
      },
      {
        label: "Request Code",
        visibilityLabels: [
          "Request Code",
          "Request No",
          "Req. Code",
          "Request",
          "Request Snapshot",
        ],
        width: 1.2,
        value: (row) =>
          row?.requestNo ||
          row?.code ||
          buildPrefixedIdentifier("PRD-REQ", row?.id),
      },
      {
        label: "Type",
        visibilityLabels: [
          "Type",
          "Request Type",
          "Request",
          "Request Snapshot",
        ],
        width: 1,
        value: (row) => row?.requestType || row?.type || "-",
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector", "Request", "Location", "Request Snapshot"],
        width: 1.1,
        value: (row) =>
          row?.sector?.name ||
          row?.sector?.salesPointName ||
          row?.sectorName ||
          "-",
      },
      {
        label: "Vehicle",
        visibilityLabels: ["Vehicle", "Request", "Request Snapshot"],
        width: 0.9,
        value: (row) =>
          row?.vehicleName || (row?.vehicleId ? `#${row.vehicleId}` : "-"),
      },
      {
        label: "Department / Project",
        visibilityLabels: [
          "Department / Project",
          "Department",
          "Company / Project",
          "Project",
          "Location",
          "Request Snapshot",
          "Estimated Value",
          "Items / Value",
        ],
        width: 1.8,
        value: (row) => {
          const departmentName =
            row?.department?.name ||
            row?.items?.find((item) => item?.department?.name)?.department
              ?.name ||
            "-";
          const projectName =
            row?.project?.projectName ||
            row?.project?.name ||
            row?.project?.projectCode ||
            row?.projectName ||
            row?.projectCode ||
            "-";
          const estimatedValue = Number(row?.totalAmount || 0).toLocaleString();
          return `${departmentName} | ${projectName} | ${estimatedValue}`;
        },
      },
      {
        label: "Created Date",
        visibilityLabels: ["Created Date", "Created", "Request", "Timeline"],
        width: 0.95,
        value: (row) => (row?.createdAt ? row.createdAt.split(" ")[0] : "-"),
      },
      {
        label: "Required Date",
        visibilityLabels: ["Required Date", "Req. Date", "Request", "Timeline"],
        width: 0.95,
        value: (row) => row?.requiredDate || "-",
      },
      {
        label: "Requested By",
        visibilityLabels: [
          "Requested By",
          "Requester",
          "Approval",
          "Priority / Approval",
        ],
        width: 1.3,
        value: (row) =>
          row?.creator?.name ||
          row?.requestedByName ||
          row?.requestedBy ||
          row?.createdByName ||
          "-",
      },
      {
        label: "Priority",
        visibilityLabels: [
          "Priority",
          "Status / Priority",
          "Priority / Approval",
        ],
        width: 0.9,
        value: (row) => row?.priority || "-",
      },
      {
        label: "Items",
        visibilityLabels: [
          "Items",
          "Associated Items",
          "Items / Value",
          "Request Snapshot",
        ],
        width: 0.8,
        value: (row) =>
          row?.items?.length ?? row?.itemsCount ?? row?.totalItems ?? 0,
        align: "flex-end",
      },
      {
        label: "Sample Items",
        visibilityLabels: ["Sample Items", "Items / Value", "Associated Items"],
        width: 0.9,
        value: (row) => {
          if (!Array.isArray(row?.items) || row.items.length === 0) return "-";
          const sampleCount = row.items.filter(
            (item) => item?.withSample,
          ).length;
          return `${sampleCount}/${row.items.length}`;
        },
        align: "flex-end",
      },
      {
        label: "Item Categories",
        visibilityLabels: ["Item Categories", "Associated Items", "Products"],
        width: 1.5,
        value: (row) => {
          if (!Array.isArray(row?.items) || row.items.length === 0) return "-";

          const categoryMap = {};
          row.items.forEach((item) => {
            const catName =
              item?.product?.category?.name ||
              item?.category?.name ||
              item?.categoryName ||
              "Uncategorized";
            const productName =
              item?.product?.productName || item?.productName || "Product";
            if (!categoryMap[catName]) {
              categoryMap[catName] = [];
            }
            categoryMap[catName].push(productName);
          });

          return Object.entries(categoryMap)
            .map(([cat, prods]) => `${cat} (${prods.length})`)
            .join("; ");
        },
      },
      {
        label: "Status",
        visibilityLabels: ["Status", "Status / Priority"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
    ],
  },

  product_request_details_report: {
    documentLabel: "Product Request Details Report",
    documentNumberPrefix: "PR-DETAILS",
    reportTitle: "Product Request Details Report",
    fallbackRecordPrefix: "PR",
    identifierLabel: "Request No",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",

    summaryStats: (data = {}) => [
      {
        label: "Total Requested Amount",
        value: Number(
          (data?.items || []).reduce(
            (sum, item) => sum + Number(item?.estimatedAmount || 0),
            0,
          ),
        ).toLocaleString(),
      },
      {
        label: "Total Items",
        value: data?.items?.length || 0,
      },
    ],

    headerInfo: (data = {}) => [
      { label: "Request No", value: data?.requestNo || "-" },
      { label: "Request Type", value: data?.requestType || "-" },
      { label: "Priority", value: data?.priority || "-" },
      { label: "Status", value: data?.status || "-" },
      { label: "Required Date", value: data?.requiredDate || "-" },
      { label: "Sector", value: data?.sector?.name || data?.sectorName || "-" },
      { label: "Department", value: data?.department?.name || "-" },
      { label: "Project", value: data?.project?.projectName || "-" },
    ],

    printColumns: [
      {
        label: "Product Code",
        width: 1.3,
        value: (row) => row?.product?.productId || "-",
      },
      {
        label: "Product Name",
        width: 2,
        value: (row) => row?.product?.productName || "-",
      },
      {
        label: "Department",
        width: 1.5,
        value: (row) => row?.department?.name || "-",
      },
      {
        label: "Req Qty",
        width: 0.8,
        align: "flex-end",
        value: (row) => row?.requestedQty ?? 0,
      },
      {
        label: "App Qty",
        width: 0.8,
        align: "flex-end",
        value: (row) => row?.approvedQty ?? 0,
      },
      {
        label: "Issue Qty",
        width: 0.8,
        align: "flex-end",
        value: (row) => row?.issuedQty ?? 0,
      },
      {
        label: "Pending Qty",
        width: 0.8,
        align: "flex-end",
        value: (row) => row?.pendingQty ?? 0,
      },
      {
        label: "Unit",
        width: 0.7,
        value: (row) => row?.unit || "-",
      },
      {
        label: "Unit Price",
        width: 1.2,
        align: "flex-end",
        value: (row) => Number(row?.estimatedUnitPrice || 0).toLocaleString(),
      },
      {
        label: "Amount",
        width: 1.3,
        align: "flex-end",
        value: (row) => Number(row?.estimatedAmount || 0).toLocaleString(),
      },
      {
        label: "Status",
        width: 1,
        value: (row) => row?.status || "-",
      },
    ],
  },

  production_output_summary_report: {
    documentLabel: "Production Output Summary Report",
    documentNumberPrefix: "PROD-OUTPUT-SUMMARY",
    reportTitle: "Production Output Summary Report",
    fallbackRecordPrefix: "PROD",
    identifierLabel: "Output Code",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "productionOutputPrint",
    singlePrintComponentKey: "productionOutputSinglePrint",
    summaryStats: (rows = []) => {
      const goodQty = rows.reduce(
        (sum, row) => sum + Number(row?.goodQty || 0),
        0,
      );
      const rejectQty = rows.reduce(
        (sum, row) => sum + Number(row?.rejectQty ?? row?.rejectedQty ?? 0),
        0,
      );
      const crossSectorCount = rows.filter((row) => {
        const productionSectorId = String(row?.sectorId || "");
        const destinationSectorId = String(
          row?.destinationSectorId || row?.sectorId || "",
        );
        return Boolean(
          productionSectorId &&
            destinationSectorId &&
            productionSectorId !== destinationSectorId,
        );
      }).length;
      const totalLabourBill = rows.reduce(
        (sum, row) =>
          sum +
          Number(row?.labourCost || 0) *
            Number(row?.goodQty ?? row?.quantity ?? 0),
        0,
      );

      return [
        { label: "Visible Outputs", value: String(rows.length) },
        { label: "Good Qty", value: goodQty.toLocaleString() },
        { label: "Reject Qty", value: rejectQty.toLocaleString() },
        { label: "Cross-sector Posts", value: String(crossSectorCount) },
        {
          label: "Total Labour Cost",
          value: `Tk ${totalLabourBill.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        },
      ];
    },
    printColumns: [
      {
        label: "Code",
        visibilityLabels: ["Code"],
        width: 1.1,
        value: (row) => row?.code || buildPrefixedIdentifier("PROD", row?.id),
      },
      {
        label: "Work Order",
        visibilityLabels: ["Work Order"],
        width: 1.1,
        value: (row) => row?.workOrderCode || row?.workOrder || "-",
      },
      {
        label: "Product",
        visibilityLabels: ["Product"],
        width: 1.4,
        value: (row) => row?.productName || "-",
      },
      {
        label: "Production Sector",
        visibilityLabels: ["Production Sector", "Sector"],
        width: 1.2,
        value: (row) => row?.sectorName || row?.sector?.name || "-",
      },
      {
        label: "Destination Sector",
        visibilityLabels: ["Destination Sector"],
        width: 1.2,
        value: (row) =>
          row?.destinationSectorName ||
          row?.destinationSector?.name ||
          row?.sectorName ||
          "-",
      },
      {
        label: "Planned Qty",
        visibilityLabels: ["Planned Qty"],
        width: 0.8,
        value: (row) => row?.plannedQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Actual Qty",
        visibilityLabels: ["Actual Qty"],
        width: 0.8,
        value: (row) => row?.actualQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Yield %",
        visibilityLabels: ["Yield %"],
        width: 0.7,
        value: (row) => {
          const planned = Number(row?.plannedQty || 0);
          const good = Number(row?.goodQty || 0);
          if (row?.yieldPct != null) {
            return `${row.yieldPct}%`;
          }
          if (row?.yield != null) {
            return `${row.yield}%`;
          }
          return planned ? `${Math.round((good / planned) * 100)}%` : "0%";
        },
        align: "flex-end",
      },
      {
        label: "Date",
        visibilityLabels: ["Date"],
        width: 0.9,
        value: (row) => row?.outputDate || row?.date || "-",
      },
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.8,
        value: (row) => row?.status || "-",
      },
      {
        label: "Labour Bill",
        visibilityLabels: ["Labour Bill", "Labour Cost"],
        width: 0.9,
        value: (row) => {
          const bill =
            Number(row?.labourCost || 0) *
            Number(row?.goodQty ?? row?.quantity ?? 0);
          return `Tk ${bill.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        },
        align: "flex-end",
      },
    ],
  },

  //   purchase_order_summary_report: {
  //   documentLabel: "Purchase Order Summary Report",
  //   documentNumberPrefix: "PURCHASE-ORDER-SUMMARY",
  //   reportTitle: "Purchase Order Summary",
  //   fallbackRecordPrefix: "PO",
  //   identifierLabel: "PO Number",
  //   identifierValue: "poNo",
  //   orientation: "portrait",
  //   rowsPerPage: 7,
  //   printComponentKey: "purchaseOrderPrint",
  //   singlePrintComponentKey: "purchaseOrderSinglePrint",

  //   summaryStats: (rows = []) => {
  //     const itemCount = rows.reduce(
  //       (sum, row) => sum + (row?.items?.length || 0),
  //       0
  //     );

  //     const totalAmount = rows.reduce(
  //       (sum, row) => sum + Number(row?.grandTotal || 0),
  //       0
  //     );

  //     return [
  //       {
  //         label: "Visible Purchase Orders",
  //         value: String(rows.length),
  //       },
  //       {
  //         label: "Ordered Items",
  //         value: String(itemCount),
  //       },
  //       {
  //         label: "Total Order Value",
  //         value: `${Number(totalAmount).toLocaleString()}`,
  //       },
  //     ];
  //   },

  //   printColumns: [
  //     {
  //       label: "#",
  //       visibilityLabels: ["#"],
  //       width: 0.5,
  //       value: (_row, rowIndex) => rowIndex + 1,
  //       align: "flex-end",
  //     },

  //     {
  //       label: "PO Number",
  //       visibilityLabels: ["PO Number", "PO", "Purchase Order"],
  //       width: 1.2,
  //       value: (row) =>
  //         row?.poNo ||
  //         buildPrefixedIdentifier("PO", row?.id),
  //     },

  //     {
  //       label: "Vendor",
  //       visibilityLabels: [
  //         "Vendor",
  //         "Supplier",
  //         "Vendor Details",
  //       ],
  //       width: 1.5,
  //       value: (row) =>
  //         row?.vendor?.display_name ||
  //         row?.vendor?.legal_name ||
  //         "-",
  //     },

  //     {
  //       label: "Company / Sector",
  //       visibilityLabels: [
  //         "Company / Sector",
  //         "Company",
  //         "Sector",
  //       ],
  //       width: 1.8,
  //       value: (row) => {
  //         const company =
  //           row?.company?.nameEn ||
  //           row?.company?.nameBn ||
  //           "-";

  //         const sector =
  //           row?.sector?.name ||
  //           row?.sector?.salesPointName ||
  //           "-";

  //         return `${company} | ${sector}`;
  //       },
  //     },

  //     {
  //       label: "Purchase Requisition",
  //       visibilityLabels: [
  //         "Purchase Requisition",
  //         "PR",
  //         "Requisition",
  //       ],
  //       width: 1.5,
  //       value: (row) =>
  //         row?.purchaseRequisition?.prNo || "-",
  //     },

  //     {
  //       label: "PO Date",
  //       visibilityLabels: [
  //         "PO Date",
  //         "Order Date",
  //       ],
  //       width: 0.9,
  //       value: (row) =>
  //         row?.poDate
  //           ? row.poDate.split("T")[0]
  //           : "-",
  //     },

  //     {
  //       label: "Expected Delivery",
  //       visibilityLabels: [
  //         "Expected Delivery",
  //         "Delivery Date",
  //       ],
  //       width: 1,
  //       value: (row) =>
  //         row?.expectedDeliveryDate
  //           ? row.expectedDeliveryDate.split("T")[0]
  //           : "-",
  //     },

  //     {
  //       label: "Purchase Type",
  //       visibilityLabels: [
  //         "Purchase Type",
  //         "Type",
  //       ],
  //       width: 0.9,
  //       value: (row) =>
  //         row?.purchaseType || "-",
  //     },

  //     {
  //       label: "Payment Terms",
  //       visibilityLabels: [
  //         "Payment Terms",
  //         "Payment",
  //       ],
  //       width: 1.1,
  //       value: (row) =>
  //         row?.paymentTerms || "-",
  //     },

  //     {
  //       label: "Items",
  //       visibilityLabels: [
  //         "Items",
  //         "Products",
  //       ],
  //       width: 0.7,
  //       align: "flex-end",
  //       value: (row) =>
  //         row?.itemsCount ||
  //         row?.items?.length ||
  //         0,
  //     },

  //     {
  //       label: "Categories",
  //       visibilityLabels: [
  //         "Categories",
  //         "Products",
  //       ],
  //       width: 1.7,
  //       value: (row) => {
  //         if (!Array.isArray(row?.items) || row.items.length === 0)
  //           return "-";

  //         const categoryMap = {};

  //         row.items.forEach((item) => {
  //           const category =
  //             item?.product?.category?.name ||
  //             item?.product?.category?.categoryName ||
  //             "Uncategorized";

  //           if (!categoryMap[category]) {
  //             categoryMap[category] = 0;
  //           }

  //           categoryMap[category]++;
  //         });

  //         return Object.entries(categoryMap)
  //           .map(([name, count]) => `${name} (${count})`)
  //           .join("; ");
  //       },
  //     },

  //     {
  //       label: "Vendor / Amount",
  //       visibilityLabels: [
  //         "Vendor / Amount",
  //         "Amount",
  //         "Vendor",
  //       ],
  //       width: 1.9,
  //       value: (row) => {
  //         const vendor =
  //           row?.vendor?.display_name || "-";

  //         const amount = Number(
  //           row?.grandTotal || 0
  //         ).toLocaleString();

  //         return `${vendor} | ${amount}`;
  //       },
  //     },

  //     {
  //       label: "Received %",
  //       visibilityLabels: [
  //         "Received %",
  //         "Receiving",
  //       ],
  //       width: 0.9,
  //       align: "flex-end",
  //       value: (row) =>
  //         `${Number(
  //           row?.receivedPercentage || 0
  //         ).toFixed(2)}%`,
  //     },

  //     {
  //       label: "Status",
  //       visibilityLabels: [
  //         "Status",
  //         "PO Status",
  //       ],
  //       width: 1,
  //       value: (row) =>
  //         row?.status
  //           ?.replace(/_/g, " ")
  //           ?.replace(/\b\w/g, (c) => c.toUpperCase()) || "-",
  //     },
  //   ],
  // },

  purchase_order_summary_report: {
    documentLabel: "Purchase Order Summary Report",
    documentNumberPrefix: "PURCHASE-ORDER-SUMMARY",
    reportTitle: "Purchase Order Summary",
    fallbackRecordPrefix: "PO",
    identifierLabel: "PO Number",
    identifierValue: "poNo",
    orientation: "portrait",
    rowsPerPage: 7,
    printComponentKey: "purchaseOrderPrint",
    singlePrintComponentKey: "purchaseOrderSinglePrint",

    summaryStats: (rows = []) => {
      const itemCount = rows.reduce(
        (sum, row) => sum + (row?.items?.length || 0),
        0,
      );

      const totalAmount = rows.reduce(
        (sum, row) => sum + Number(row?.grandTotal || 0),
        0,
      );

      // Confirmed against real PO records: only the flat discountAmount is
      // actually subtracted in the grand total — discountPercent is stored
      // alongside it but not compounded into it. VAT isn't summarized at the
      // top level of the payload, so it's aggregated from line items; Tax
      // prefers the top-level field when present, falling back to summing
      // item tax amounts.
      const totalDiscount = rows.reduce(
        (sum, row) => sum + Number(row?.discountAmount || 0),
        0,
      );

      const totalVat = rows.reduce(
        (sum, row) =>
          sum +
          (Array.isArray(row?.items) ? row.items : []).reduce(
            (itemSum, item) => itemSum + Number(item?.vatAmount || 0),
            0,
          ),
        0,
      );

      const totalTax = rows.reduce((sum, row) => {
        const rowTax =
          row?.taxAmount !== undefined && row?.taxAmount !== null
            ? Number(row.taxAmount)
            : (Array.isArray(row?.items) ? row.items : []).reduce(
                (itemSum, item) => itemSum + Number(item?.taxAmount || 0),
                0,
              );
        return sum + rowTax;
      }, 0);

      return [
        {
          label: "Visible Purchase Orders",
          value: String(rows.length),
        },
        {
          label: "Ordered Items",
          value: String(itemCount),
        },
        {
          label: "Total Discount",
          value: `${Number(totalDiscount).toLocaleString()}`,
        },
        {
          label: "Total VAT",
          value: `${Number(totalVat).toLocaleString()}`,
        },
        {
          label: "Total Tax",
          value: `${Number(totalTax).toLocaleString()}`,
        },
        {
          label: "Total Order Value",
          value: `${Number(totalAmount).toLocaleString()}`,
        },
      ];
    },

    printColumns: [
      {
        label: "#",
        visibilityLabels: ["#"],
        width: 0.5,
        value: (_row, rowIndex) => rowIndex + 1,
        align: "flex-end",
      },

      {
        label: "PO Number",
        visibilityLabels: ["PO Number", "PO", "Purchase Order"],
        width: 1.2,
        value: (row) => row?.poNo || buildPrefixedIdentifier("PO", row?.id),
      },

      {
        label: "Vendor",
        visibilityLabels: ["Vendor", "Supplier", "Vendor Details"],
        width: 1.5,
        value: (row) =>
          row?.vendor?.display_name || row?.vendor?.legal_name || "-",
      },

      {
        label: "Company / Sector",
        visibilityLabels: ["Company / Sector", "Company", "Sector"],
        width: 1.8,
        value: (row) => {
          const company = row?.company?.nameEn || row?.company?.nameBn || "-";

          const sector =
            row?.sector?.name || row?.sector?.salesPointName || "-";

          return `${company} | ${sector}`;
        },
      },

      {
        label: "Purchase Requisition",
        visibilityLabels: ["Purchase Requisition", "PR", "Requisition"],
        width: 1.5,
        value: (row) => row?.purchaseRequisition?.prNo || "-",
      },

      {
        label: "PO Date",
        visibilityLabels: ["PO Date", "Order Date"],
        width: 0.9,
        value: (row) => (row?.poDate ? row.poDate.split("T")[0] : "-"),
      },

      {
        label: "Expected Delivery",
        visibilityLabels: ["Expected Delivery", "Delivery Date"],
        width: 1,
        value: (row) =>
          row?.expectedDeliveryDate
            ? row.expectedDeliveryDate.split("T")[0]
            : "-",
      },

      {
        label: "Purchase Type",
        visibilityLabels: ["Purchase Type", "Type"],
        width: 0.9,
        value: (row) => row?.purchaseType || "-",
      },

      {
        label: "Payment Terms",
        visibilityLabels: ["Payment Terms", "Payment"],
        width: 1.1,
        value: (row) => row?.paymentTerms || "-",
      },

      {
        label: "Items",
        visibilityLabels: ["Items", "Products"],
        width: 0.7,
        align: "flex-end",
        value: (row) => row?.itemsCount || row?.items?.length || 0,
      },

      {
        label: "Categories",
        visibilityLabels: ["Categories", "Products"],
        width: 1.7,
        value: (row) => {
          if (!Array.isArray(row?.items) || row.items.length === 0) return "-";

          const categoryMap = {};

          row.items.forEach((item) => {
            const category =
              item?.product?.category?.name ||
              item?.product?.category?.categoryName ||
              "Uncategorized";

            if (!categoryMap[category]) {
              categoryMap[category] = 0;
            }

            categoryMap[category]++;
          });

          return Object.entries(categoryMap)
            .map(([name, count]) => `${name} (${count})`)
            .join("; ");
        },
      },

      {
        label: "Vendor / Amount",
        visibilityLabels: ["Vendor / Amount", "Amount", "Vendor"],
        width: 1.9,
        value: (row) => {
          const vendor = row?.vendor?.display_name || "-";

          const amount = Number(row?.grandTotal || 0).toLocaleString();

          return `${vendor} | ${amount}`;
        },
      },

      {
        label: "Discount / VAT / Tax",
        visibilityLabels: ["Discount / VAT / Tax", "Discount", "VAT", "Tax"],
        width: 1.6,
        value: (row) => {
          const discountPercent = Number(row?.discountPercent || 0);
          const discountAmount = Number(row?.discountAmount || 0);
          const items = Array.isArray(row?.items) ? row.items : [];

          const vat = items.reduce(
            (sum, item) => sum + Number(item?.vatAmount || 0),
            0,
          );

          const tax =
            row?.taxAmount !== undefined && row?.taxAmount !== null
              ? Number(row.taxAmount)
              : items.reduce(
                  (sum, item) => sum + Number(item?.taxAmount || 0),
                  0,
                );

          const parts = [];
          if (discountAmount > 0) {
            parts.push(
              `Disc: -${discountAmount.toLocaleString()}${
                discountPercent > 0 ? ` (${discountPercent}%)` : ""
              }`,
            );
          }
          if (vat > 0) parts.push(`VAT: ${vat.toLocaleString()}`);
          if (tax > 0) parts.push(`Tax: ${tax.toLocaleString()}`);

          return parts.length ? parts.join(" | ") : "-";
        },
      },

      {
        label: "Received %",
        visibilityLabels: ["Received %", "Receiving"],
        width: 0.9,
        align: "flex-end",
        value: (row) => `${Number(row?.receivedPercentage || 0).toFixed(2)}%`,
      },

      {
        label: "Status",
        visibilityLabels: ["Status", "PO Status"],
        width: 1,
        value: (row) =>
          row?.status
            ?.replace(/_/g, " ")
            ?.replace(/\b\w/g, (c) => c.toUpperCase()) || "-",
      },
    ],
  },

  purchase_requisition_summary_report: {
    documentLabel: "Purchase Requisition Report",
    documentNumberPrefix: "PR",
    reportTitle: "Purchase Requisition Summary",
    fallbackRecordPrefix: "PR",
    identifierLabel: "PR No",
    identifierValue: "prNo",
    orientation: "portrait",
    rowsPerPage: 7,
    printComponentKey: "purchaseRequisitionPrint",
    singlePrintComponentKey: "purchaseRequisitionSinglePrint",
    summaryStats: (rows = []) => {
      const itemCount = rows.reduce(
        (sum, row) => sum + (row?.items?.length || row?.itemsCount || 0),
        0,
      );
      const grandTotal = rows.reduce(
        (sum, row) => sum + Number(row?.grandTotal ?? row?.totalAmount ?? 0),
        0,
      );

      return [
        { label: "Visible Requisitions", value: String(rows.length) },
        { label: "Requisitioned Items", value: String(itemCount) },
        {
          label: "Grand Total",
          value: Number(grandTotal || 0).toLocaleString(),
        },
      ];
    },

    // Top Card Metadata Grid Layout Configuration (kept for any generic-fallback consumers)
    cardGridFields: [
      { label: "PR Number", value: "prNo" },
      { label: "PR Type", value: "prType" },
      { label: "Priority", value: "priority" },
      {
        label: "Requisition Date",
        value: (row) =>
          row?.prDate ? dayjs(row.prDate).format("YYYY-MM-DD") : "-",
      },
      {
        label: "Required Date",
        value: (row) =>
          row?.requiredDate
            ? dayjs(row.requiredDate).format("YYYY-MM-DD")
            : "-",
      },
      { label: "Valid Until", value: "validUntil" },
      {
        label: "Status",
        value: (row) =>
          String(row?.status || "")
            .replace(/_/g, " ")
            .toUpperCase(),
      },
      {
        label: "Source Request No",
        value: (row) => {
          const refs = new Set();
          if (row?.productRequestReferences) {
            row.productRequestReferences.forEach((ref) => {
              if (ref?.requestNo) refs.add(ref.requestNo);
            });
          }
          if (row?.items && Array.isArray(row.items)) {
            row.items.forEach((item) => {
              if (item?.requestNo) {
                refs.add(item.requestNo);
              } else if (item?.remarks) {
                const match = item.remarks.match(/PRE-\d+-\d+/);
                if (match) refs.add(match[0]);
              }
            });
          }
          return refs.size > 0
            ? Array.from(refs).join(", ")
            : "Direct Requisition";
        },
      },
    ],

    // CRITICAL FIX: Explicit Table Columns configuration for the Single Print items grid
    itemColumns: [
      {
        label: "Item Details / Description",
        width: 3.5,
        value: (item) => {
          // Fallback sequence tracing nesting configurations from your state models
          const productName =
            item?.product?.name || item?.productForm?.name || item?.name;
          const trackingSku = item?.product?.sku
            ? ` (${item.product.sku})`
            : "";
          return productName
            ? `${productName}${trackingSku}`
            : "Unknown Product Structural Reference";
        },
      },
      {
        label: "UOM",
        width: 0.8,
        value: (item) => item?.uom?.name || item?.uom || "-",
      },
      {
        label: "Qty",
        width: 0.8,
        value: (item) => item?.quantity || item?.qty || 0,
        style: { textAlign: "right" },
      },
      {
        label: "Target Price",
        width: 1.2,
        value: (item) =>
          parseFloat(item?.targetPrice || item?.unitPrice || 0).toFixed(2),
        style: { textAlign: "right" },
      },
      {
        label: "Total Amount",
        width: 1.4,
        value: (item) => {
          const qty = item?.quantity || item?.qty || 0;
          const price = item?.targetPrice || item?.unitPrice || 0;
          return (qty * price).toFixed(2);
        },
        style: { textAlign: "right" },
      },
    ],

    // Summary Multi-Listing Table Columns fallback
    printColumns: [
      { label: "PR No", width: 1.0, value: "prNo" },
      {
        label: "Requisition Title",
        width: 2.2,
        value: (row) => row?.title || "Untitled Requisition",
      },
      { label: "Type", width: 0.8, value: "prType" },
      { label: "Priority", width: 0.8, value: "priority" },
      {
        label: "Source Request",
        width: 1.4,
        value: (row) => {
          const refs = new Set();
          if (row?.productRequestReferences) {
            row.productRequestReferences.forEach((ref) => {
              if (ref?.requestNo) refs.add(ref.requestNo);
            });
          }
          if (row?.items && Array.isArray(row.items)) {
            row.items.forEach((item) => {
              if (item?.requestNo) {
                refs.add(item.requestNo);
              } else if (item?.remarks) {
                const match = item.remarks.match(/PRE-\d+-\d+/);
                if (match) refs.add(match[0]);
              }
            });
          }
          return refs.size > 0 ? Array.from(refs).join(", ") : "Direct";
        },
      },
      {
        label: "Sector / Location",
        width: 1.8,
        value: (row) => row?.sector?.name || "-",
      },
      {
        label: "Items Count",
        width: 0.8,
        value: (row) => row?.itemsCount || row?.items?.length || 0,
      },
      {
        label: "Grand Total",
        width: 1.2,
        value: (row) =>
          `${row?.totalAmount || "0.00"} ${row?.currency || "BDT"}`,
      },
      {
        label: "Status",
        width: 1.2,
        value: (row) =>
          String(row?.status || "")
            .replace(/_/g, " ")
            .toUpperCase(),
      },
    ],
  },
  putaway_summary_report: {
    documentLabel: "Putaway Summary Report",
    documentNumberPrefix: "PUTAWAY-SUMMARY",
    reportTitle: "Putaway Operations Summary",
    fallbackRecordPrefix: "PTW",
    identifierLabel: "Putaway Code",
    orientation: "portrait",
    rowsPerPage: 13,
    printComponentKey: "genericSummaryPdf",
    summaryStats: (rows = []) => [
      {
        label: "Total Quantity",
        value: rows
          .reduce((sum, row) => sum + Number(row?.totalQty || 0), 0)
          .toFixed(2),
      },
    ],
    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "Putaway Code",
        visibilityLabels: ["Putaway Code"],
        width: 1.1,
        value: (row) => row?.code || buildPrefixedIdentifier("PTW", row?.id),
      },
      {
        label: "GRN Ref",
        visibilityLabels: ["GRN Ref"],
        width: 1.1,
        value: (row) => row?.grnCode || row?.grnRef || "-",
      },
      {
        label: "Date",
        visibilityLabels: ["Date"],
        width: 1,
        value: (row) => row?.putawayDate || row?.date || "-",
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector"],
        width: 1.2,
        value: (row) => row?.sectorName || "-",
      },
      {
        label: "Items",
        visibilityLabels: ["Items"],
        width: 0.8,
        value: (row) => row?.totalItems ?? 0,
        align: "flex-end",
      },
    ],
  },
  qc_failed_item_summary_report: {
    documentLabel: "QC Failed Items Summary Report",
    documentNumberPrefix: "QC-FAILED-SUMMARY",
    reportTitle: "QC Failed Items Summary",
    fallbackRecordPrefix: "QCF",
    identifierLabel: "QC Code",
    identifierValue: "inspectionNo",
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",

    // summaryStats: (rows = []) => {
    //   const totalFailed = rows.reduce((sum, row) => sum + Number(row?.failedQty || 0), 0);
    //   const totalRemaining = rows.reduce((sum, row) => sum + Number(row?.remainingQty || 0), 0);
    //   const pendingCount = rows.filter((row) => row?.status === "pending").length;

    //   return [
    //     { label: "Visible Lines", value: String(rows.length) },
    //     { label: "Pending Lines", value: String(pendingCount) },
    //     { label: "Failed Qty", value: String(totalFailed) },
    //     { label: "Remaining Qty", value: String(totalRemaining) },
    //   ];
    // },

    printColumns: [
      {
        label: "#",
        visibilityLabels: ["#"],
        width: 0.4,
        value: (_row, index) => index + 1,
        align: "flex-end",
      },
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 1,
        value: (row) =>
          String(row?.status || "-")
            .replace(/_/g, " ")
            .toUpperCase(),
      },
      {
        label: "QC Code",
        visibilityLabels: ["QC Code"],
        width: 1,
        value: (row) =>
          row?.inspectionNo || buildPrefixedIdentifier("QCF", row?.id),
      },
      {
        label: "PO",
        visibilityLabels: ["PO"],
        width: 0.9,
        value: (row) => row?.poRef || "-",
      },
      {
        label: "Product",
        visibilityLabels: ["Product"],
        width: 1.6,
        value: (row) =>
          `${row?.productName || "-"}${row?.productCode ? ` (${row.productCode})` : ""}`,
      },
      {
        label: "Vendor",
        visibilityLabels: ["Vendor"],
        width: 1.2,
        value: (row) => row?.vendorName || "-",
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector"],
        width: 1,
        value: (row) => row?.sectorName || "-",
      },
      {
        label: "Batch / Lot",
        visibilityLabels: ["Batch / Lot"],
        width: 1,
        value: (row) =>
          [row?.batchNo, row?.lotNo].filter(Boolean).join(" / ") || "-",
      },
      {
        label: "Failed Qty",
        visibilityLabels: ["Failed Qty", "Failed"],
        width: 0.8,
        value: (row) => row?.failedQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Remaining",
        visibilityLabels: ["Remaining"],
        width: 0.8,
        value: (row) => row?.remainingQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Recorded",
        visibilityLabels: ["Recorded"],
        width: 0.9,
        value: (row) => row?.recordedDate || "-",
      },
      {
        label: "RTV",
        visibilityLabels: ["RTV"],
        width: 1,
        value: (row) => row?.vendorReturnNo || "-",
      },
    ],
  },

  qc_inspection_summary_report: {
    documentLabel: "QC Inspection Summary Report",
    documentNumberPrefix: "QC-SUMMARY",
    reportTitle: "QC Inspection Summary — by Purchase Order",
    fallbackRecordPrefix: "QC",
    identifierLabel: "PO Ref",
    identifierValue: "poRef",
    orientation: "portrait",
    rowsPerPage: 7,
    printComponentKey: "qcInspectionPrint",
    singlePrintComponentKey: "qcInspectionSinglePrint",

    // QcInspectionIndex's PO-grouped row passes the whole PO group object
    // (with `.items` = every QC inspection under that PO) as the "record"
    // when the PO Ref identifier button is clicked, so the single print can
    // show one consolidated document per PO — same idea as GRN's single
    // print. Expand it here so `snapshot.rows` carries every QC record
    // instead of treating the group object as a single (wrong-shaped) row.
    resolveSingleRecordRows: (record) =>
      Array.isArray(record?.items) && record.items.length
        ? record.items
        : [record],

    // `rows` here are PO-group objects from QcInspectionIndex's `poGroups`
    // memo (poRef, sectorName, items, itemsSummary, totalQcCount, totalQcQty,
    // parameterNames, createdByNames, pendingCount, completedCount,
    // cancelledCount, avgPassRate) — one entry per PO, not one per QC record.
    summaryStats: (rows = []) => {
      const totalPOs = rows.length;
      const totalInspections = rows.reduce(
        (sum, row) => sum + Number(row?.totalQcCount || 0),
        0,
      );
      const totalQcQty = rows.reduce(
        (sum, row) => sum + Number(row?.totalQcQty || 0),
        0,
      );
      const avgPassRate = totalPOs
        ? Math.round(
            rows.reduce((sum, row) => sum + Number(row?.avgPassRate || 0), 0) /
              totalPOs,
          )
        : 0;

      return [
        { label: "Visible POs", value: String(totalPOs) },
        { label: "QC Inspections", value: String(totalInspections) },
        { label: "Total QC Qty", value: String(totalQcQty) },
        { label: "Avg Pass Rate", value: `${avgPassRate}%` },
      ];
    },

    // Kept in sync with QcInspectionIndex's PO-grouped table columns for any
    // generic (non-bespoke) consumer — the bespoke QcInspectionPrint component
    // renders its own fixed layout and does not read this array directly.
    printColumns: [
      {
        label: "QC Code | Status",
        visibilityLabels: ["QC Code | Status", "Items"],
        width: 1.9,
        value: (row) =>
          Array.isArray(row?.itemsSummary) && row.itemsSummary.length
            ? row.itemsSummary
                .map((item) => `${item.code}: ${item.status} `.trim())
                .join(", ")
            : "-",
      },
      {
        label: "Items | QC Qty",
        visibilityLabels: ["Items | QC Qty", "Items"],
        width: 1.9,
        value: (row) =>
          Array.isArray(row?.itemsSummary) && row.itemsSummary.length
            ? row.itemsSummary
                .map((item) =>
                  ` ${item.productName} | ${item.qty} ${item.uomName || ""}`.trim(),
                )
                .join(", ")
            : "-",
      },
      {
        label: "PO Ref",
        visibilityLabels: ["PO Ref"],
        width: 1,
        value: (row) =>
          row?.poRef
            ? `${row.poRef}${row?.vendorName ? ` | ${row.vendorName}` : ""}`
            : "-",
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector"],
        width: 1,
        value: (row) => row?.sectorName || "-",
      },
      {
        label: "QC Count",
        visibilityLabels: ["QC Count"],
        width: 0.7,
        value: (row) => row?.totalQcCount ?? 0,
        align: "flex-end",
      },
      {
        label: "Total QC Qty",
        visibilityLabels: ["Total QC Qty"],
        width: 0.8,
        value: (row) => row?.totalQcQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Parameters",
        visibilityLabels: ["Parameters"],
        width: 1.4,
        value: (row) => row?.parameterNames || "-",
      },
      {
        label: "Created By",
        visibilityLabels: ["Created By"],
        width: 1.1,
        value: (row) => row?.createdByNames || "-",
      },
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 1.2,
        value: (row) =>
          [
            row?.pendingCount ? `${row.pendingCount} Pending` : null,
            row?.completedCount ? `${row.completedCount} Done` : null,
            row?.cancelledCount ? `${row.cancelledCount} Cancelled` : null,
          ]
            .filter(Boolean)
            .join(", ") || "-",
      },
      {
        label: "Pass Rate",
        visibilityLabels: ["Pass Rate", "Pass Rate %"],
        width: 0.9,
        align: "flex-end",
        value: (row) => {
          // Check for pre-calculated average pass rate on grouped rows
          if (row?.avgPassRate != null) {
            return `${Number(row.avgPassRate).toFixed(1)}%`;
          }

          // Fallback step-by-step calculation for single/individual rows
          const total = Number(
            row?.totalQcQty || row?.totalQty || row?.inspectedQty || 0,
          );
          const passed = Number(
            row?.passedQty || row?.goodQty || row?.passedItems || 0,
          );

          if (!total || total === 0) return "0%";
          return `${((passed / total) * 100).toFixed(1)}%`;
        },
      },
    ],
  },

  quarantine_summary_report: {
    documentLabel: "Recheck Summary Report",
    documentNumberPrefix: "QUARANTINE-SUMMARY",
    reportTitle: "Recheck Summary Report",
    fallbackRecordPrefix: "QRN",
    identifierLabel: "Recheck Code",
    orientation: "portrait",
    rowsPerPage: 7,
    printComponentKey: "quarantinePrint",
    singlePrintComponentKey: "quarantineSinglePrint",
    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "Entry No",
        visibilityLabels: ["Entry No"],
        width: 1.1,
        value: (row) => row?.code || buildPrefixedIdentifier("QRN", row?.id),
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector"],
        width: 1.2,
        value: (row) => row?.sectorName || "-",
      },
      {
        label: "Source",
        visibilityLabels: ["Source"],
        width: 1.3,
        value: (row) =>
          [row?.source, row?.sourceDisplayName || row?.sourceReference]
            .filter(Boolean)
            .join(" - ") || "-",
      },
      {
        label: "Date",
        visibilityLabels: ["Date"],
        width: 1,
        value: (row) => row?.entryDate || "-",
      },
      {
        label: "Items",
        visibilityLabels: ["Items"],
        width: 0.8,
        value: (row) => row?.totalItems ?? 0,
        align: "flex-end",
      },
      {
        label: "Qty",
        visibilityLabels: ["Qty"],
        width: 0.8,
        value: (row) => row?.totalQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Value",
        visibilityLabels: ["Value"],
        width: 1,
        value: (row) => Number(row?.totalValue || 0).toLocaleString(),
        align: "flex-end",
      },
    ],
  },
  quotation_summary_report: {
    documentLabel: "Quotation Summary Report",
    documentNumberPrefix: "QUOTATION-SUMMARY",
    reportTitle: "Quotation Summary Report",
    fallbackRecordPrefix: "QTN",
    identifierLabel: "Quotation Code",
    identifierValue: "code",
    orientation: "portrait",
    rowsPerPage: 10,
    printComponentKey: "quotationPrint",
    singlePrintComponentKey: "quotationSinglePrint",
    signatureLabels: [
      "Procurement Officer",
      "Purchase Manager",
      "Authorized Signatory",
    ],
    summaryStats: (rows = []) => {
      const itemCount = rows.reduce(
        (sum, row) => sum + (row?.items?.length || 0),
        0,
      );
      const totalAmount = rows.reduce(
        (sum, row) => sum + Number(row?.totalAmount || 0),
        0,
      );
      const uniqueVendors = new Set(
        rows.map((row) => row?.vendorId || row?.vendorName).filter(Boolean),
      ).size;
      const expiredCount = rows.filter(
        (row) =>
          row?.validUntil && isBeforeDateOnly(row.validUntil, todayDate()),
      ).length;

      return [
        { label: "Visible Quotations", value: String(rows.length) },
        { label: "Quoted Items", value: String(itemCount) },
        { label: "Unique Vendors", value: String(uniqueVendors) },
        { label: "Expired Quotes", value: String(expiredCount) },
        {
          label: "Total Amount",
          value: Number(totalAmount || 0).toLocaleString(),
        },
      ];
    },
    printColumns: [
      {
        label: "#",
        visibilityLabels: ["#", "References"],
        width: 0.5,
        value: (_row, rowIndex) => rowIndex + 1,
        align: "flex-end",
      },
      {
        label: "Quote Code",
        visibilityLabels: ["Quote Code", "References"],
        width: 1.2,
        value: (row) => row?.code || buildPrefixedIdentifier("QTN", row?.id),
      },
      {
        label: "RFQ Ref",
        visibilityLabels: ["RFQ Ref", "References"],
        width: 1.1,
        value: (row) => row?.rfqRef || "-",
      },
      {
        label: "Vendor",
        visibilityLabels: ["Vendor", "Vendor Name", "Responses"],
        width: 1.6,
        value: (row) => row?.vendorName || "-",
      },
      {
        label: "Items",
        visibilityLabels: ["Items", "Responses"],
        width: 0.7,
        value: (row) => row?.items?.length ?? 0,
        align: "flex-end",
      },
      {
        label: "Currency",
        visibilityLabels: ["Currency", "Responses"],
        width: 0.7,
        value: (row) => row?.currency || "BDT",
      },
      {
        label: "Date",
        visibilityLabels: ["Date", "Last Updated"],
        width: 0.9,
        value: (row) => row?.date || "-",
      },
      {
        label: "Valid Until",
        visibilityLabels: ["Valid Until", "Last Updated"],
        width: 0.95,
        value: (row) => row?.validUntil || "-",
      },
      {
        label: "Item Categories",
        visibilityLabels: ["Item Categories", "Responses", "Attribution"],
        width: 2,
        value: (row) => {
          if (!Array.isArray(row?.items) || row.items.length === 0) return "-";

          const categoryMap = {};
          row.items.forEach((item) => {
            const catName =
              item?.product?.category?.name ||
              item?.category?.name ||
              item?.categoryName ||
              "Uncategorized";
            const productName =
              item?.product?.productName || item?.productName || "Product";
            if (!categoryMap[catName]) {
              categoryMap[catName] = [];
            }
            categoryMap[catName].push(productName);
          });

          return Object.entries(categoryMap)
            .map(([cat, prods]) => `${cat} (${prods.length})`)
            .join("; ");
        },
      },
      {
        label: "Total Amount",
        visibilityLabels: ["Total Amount", "Responses"],
        width: 1.1,
        value: (row) => Number(row?.totalAmount || 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
    ],
  },

  manual_quotation_summary_report: {
    documentLabel: "Manual Quotation Summary Report",
    documentNumberPrefix: "MANUAL-QUOTATION-SUMMARY",
    reportTitle: "Manual Quotation Summary Report",
    fallbackRecordPrefix: "PR",
    identifierLabel: "PR No",
    identifierValue: "prNo",
    orientation: "portrait",
    rowsPerPage: 10,
    printComponentKey: "manualQuotationPrint",
    singlePrintComponentKey: "manualQuotationSinglePrint",
    signatureLabels: [
      "Procurement Officer",
      "Purchase Manager",
      "Authorized Signatory",
    ],
    summaryStats: (rows = []) => {
      const allQuotations = rows.flatMap((row) => row?.quotations || []);
      const itemCount = allQuotations.reduce(
        (sum, q) => sum + (q?.items?.length || 0),
        0,
      );
      const totalAmount = allQuotations.reduce(
        (sum, q) => sum + Number(q?.totalAmount || 0),
        0,
      );
      const uniqueVendors = new Set(
        allQuotations.map((q) => q?.vendorId || q?.vendorName).filter(Boolean),
      ).size;
      const pendingCount = allQuotations.filter(
        (q) => q?.status === "pending_approval" || q?.status === "draft",
      ).length;

      return [
        { label: "Visible PR Groups", value: String(rows.length) },
        { label: "Total Quotations", value: String(allQuotations.length) },
        { label: "Quoted Items", value: String(itemCount) },
        { label: "Unique Vendors", value: String(uniqueVendors) },
        { label: "Draft / Pending", value: String(pendingCount) },
        {
          label: "Total Amount",
          value: Number(totalAmount || 0).toLocaleString(),
        },
      ];
    },
    printColumns: [
      {
        label: "#",
        visibilityLabels: ["#", "Requisition"],
        width: 0.5,
        value: (_row, rowIndex) => rowIndex + 1,
        align: "flex-end",
      },
      {
        label: "PR No",
        visibilityLabels: ["PR No", "Requisition"],
        width: 1.2,
        value: (row) =>
          row?.prNo ||
          row?.purchaseRequisition?.prNo ||
          buildPrefixedIdentifier("PR", row?.prId),
      },
      {
        label: "PR Status",
        visibilityLabels: ["PR status", "Requisition"],
        width: 0.9,
        value: (row) => row?.purchaseRequisition?.status || "-",
      },
      {
        label: "Sector",
        visibilityLabels: ["Requisition"],
        width: 1.1,
        value: (row) =>
          row?.purchaseRequisition?.sector?.name ||
          row?.purchaseRequisition?.sector?.salesPointName ||
          row?.quotations?.[0]?.sector?.name ||
          "-",
      },
      {
        label: "Department",
        visibilityLabels: ["Department / Project"],
        width: 1.1,
        value: (row) => row?.purchaseRequisition?.department?.name || "-",
      },
      {
        label: "Project",
        visibilityLabels: ["Department / Project"],
        width: 1.1,
        value: (row) =>
          row?.purchaseRequisition?.project?.projectName ||
          row?.purchaseRequisition?.project?.name ||
          "-",
      },
      {
        label: "Vendors",
        visibilityLabels: ["Quotations"],
        width: 1.6,
        value: (row) => {
          const names = Array.from(
            new Set(
              (row?.quotations || []).map((q) => q?.vendorName).filter(Boolean),
            ),
          );
          return names.length ? names.join(", ") : "-";
        },
      },
      {
        label: "Quotations",
        visibilityLabels: ["Quotations"],
        width: 0.7,
        value: (row) => row?.quotations?.length ?? 0,
        align: "flex-end",
      },
      {
        label: "Items",
        visibilityLabels: ["Line items"],
        width: 0.7,
        value: (row) => {
          const seen = new Set();
          for (const q of row?.quotations || []) {
            for (const item of q?.items || []) {
              seen.add(
                `${item.prItemId || ""}:${item.productId || item.product?.id || item.id}`,
              );
            }
          }
          return seen.size;
        },
        align: "flex-end",
      },
      {
        label: "Total Value",
        visibilityLabels: ["Department / Project"],
        width: 1.1,
        value: (row) =>
          (row?.quotations || [])
            .reduce((sum, q) => sum + Number(q?.totalAmount || 0), 0)
            .toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Created",
        visibilityLabels: ["Requisition"],
        width: 0.95,
        value: (row) => row?.purchaseRequisition?.createdAt || "-",
      },
      {
        label: "Required",
        visibilityLabels: ["Requisition"],
        width: 0.95,
        value: (row) => row?.purchaseRequisition?.requiredDate || "-",
      },
    ],
  },
  repair_order_summary_report: {
    documentLabel: "Repair Order Summary Report",
    documentNumberPrefix: "REPAIR-SUMMARY",
    reportTitle: "Repair Order Summary Report",
    fallbackRecordPrefix: "RPR",
    identifierLabel: "Repair Code",
    orientation: "portrait",
    rowsPerPage: 13,
    printComponentKey: "repairOrderPrint",
    singlePrintComponentKey: "repairOrderSinglePrint",
    summaryStats: (rows = []) => {
      const totalItems = rows.reduce(
        (sum, row) => sum + Number(row?.totalItems || 0),
        0,
      );
      const totalCost = rows.reduce(
        (sum, row) => sum + Number(row?.estimatedCost || 0),
        0,
      );
      return { totalItems, totalCost };
    },
    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "Repair No",
        visibilityLabels: ["Repair No"],
        width: 1.1,
        value: (row) => row?.code || buildPrefixedIdentifier("RPR", row?.id),
      },
      {
        label: "Recheck Ref",
        visibilityLabels: ["Recheck Ref"],
        width: 1.2,
        value: (row) => row?.quarantineCode || row?.quarantineRef || "-",
      },
      {
        label: "Type",
        visibilityLabels: ["Type"],
        width: 1.1,
        value: (row) => row?.repairType || "-",
      },
      {
        label: "Date",
        visibilityLabels: ["Date"],
        width: 1,
        value: (row) => row?.repairDate || "-",
      },
      {
        label: "Items",
        visibilityLabels: ["Items"],
        width: 0.8,
        value: (row) => row?.totalItems ?? 0,
        align: "flex-end",
      },
      {
        label: "Est. Cost",
        visibilityLabels: ["Est. Cost"],
        width: 1,
        value: (row) => Number(row?.estimatedCost || 0).toLocaleString(),
        align: "flex-end",
      },
    ],
  },
  rfq_summary_report: {
    documentLabel: "RFQ Summary Report",
    documentNumberPrefix: "RFQ-SUMMARY",
    reportTitle: "RFQ Summary Report",
    fallbackRecordPrefix: "RFQ",
    identifierLabel: "RFQ Code",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    signatureLabels: [
      "Procurement Officer",
      "Purchase Manager",
      "SCM Head / CFO",
    ],
    printColumns: [
      {
        label: "RFQ Code",
        visibilityLabels: ["RFQ Code"],
        width: 1.1,
        value: (row) => row?.code || buildPrefixedIdentifier("RFQ", row?.id),
      },
      {
        label: "Title",
        visibilityLabels: ["Title"],
        width: 1.6,
        value: (row) => row?.title || "-",
      },
      {
        label: "Date",
        visibilityLabels: ["Date"],
        width: 1,
        value: (row) => row?.date || "-",
      },
      {
        label: "Deadline",
        visibilityLabels: ["Deadline"],
        width: 1,
        value: (row) => row?.deadline || "-",
      },
      {
        label: "Source PR",
        visibilityLabels: ["Source PR"],
        width: 1.1,
        value: (row) => row?.sourcePR || row?.sourcePr || "-",
      },
      {
        label: "Vendors Invited",
        visibilityLabels: ["Vendors Invited"],
        width: 0.9,
        value: (row) => row?.vendorsInvited ?? 0,
        align: "flex-end",
      },
      {
        label: "Responses",
        visibilityLabels: ["Responses"],
        width: 0.9,
        value: (row) => row?.responsesReceived ?? 0,
        align: "flex-end",
      },
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
    ],
  },
  scrap_sale_summary_report: {
    documentLabel: "Scrap Sale Summary Report",
    documentNumberPrefix: "SCRAP-SALE-SUMMARY",
    reportTitle: "Scrap Disposal & Sale Summary",
    fallbackRecordPrefix: "SCRAP",
    identifierLabel: "Sale No",
    orientation: "portrait",
    rowsPerPage: 13,
    printComponentKey: "scrapSalePrint",
    singlePrintComponentKey: "scrapSaleSinglePrint",
    summaryStats: (rows = []) => {
      const totalItems = rows.reduce(
        (sum, row) => sum + Number(row?.totalItems || 0),
        0,
      );
      const totalValue = rows.reduce(
        (sum, row) => sum + Number(row?.totalValue || 0),
        0,
      );
      return { totalItems, totalValue };
    },

    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "Sale No",
        visibilityLabels: ["Sale No"],
        width: 1.1,
        value: (row) =>
          row?.saleNo || buildPrefixedIdentifier("SCRAP", row?.id),
      },
      {
        label: "Buyer",
        visibilityLabels: ["Buyer"],
        width: 1.5,
        value: (row) => row?.buyerName || "-",
      },
      {
        label: "Date",
        visibilityLabels: ["Date"],
        width: 1,
        value: (row) => row?.saleDate || "-",
      },
      {
        label: "Items",
        visibilityLabels: ["Items"],
        width: 0.8,
        value: (row) => row?.totalItems ?? 0,
        align: "flex-end",
      },
      {
        label: "Total Value",
        visibilityLabels: ["Total Value"],
        width: 1,
        value: (row) => Number(row?.totalValue || 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Payment",
        visibilityLabels: ["Payment"],
        width: 1,
        value: (row) => row?.paymentStatus || "-",
      },
    ],
  },
  stock_issue_summary_report: {
    documentLabel: "Stock Issue Summary Report",
    documentNumberPrefix: "STOCK-ISSUE-SUMMARY",
    reportTitle: "Stock Issue Summary Report",
    fallbackRecordPrefix: "STI",
    identifierLabel: "Issue Code",
    identifierValue: "code",
    orientation: "portrait",
    rowsPerPage: 6,
    printComponentKey: "stockIssuePrint",
    singlePrintComponentKey: "stockIssueSinglePrint",
    summaryStats: (rows = []) => {
      const itemCount = rows.reduce(
        (sum, row) =>
          sum + (row?.items?.length || row?.itemsCount || row?.totalItems || 0),
        0,
      );
      const requestedQty = rows.reduce(
        (sum, row) => sum + Number(row?.totalRequestedQty || 0),
        0,
      );
      const issuedQty = rows.reduce(
        (sum, row) => sum + Number(row?.totalIssuedQty || 0),
        0,
      );

      return [
        { label: "Visible Issues", value: String(rows.length) },
        { label: "Item Lines", value: String(itemCount) },
        {
          label: "Requested Qty",
          value: Number(requestedQty || 0).toLocaleString(),
        },
        { label: "Issued Qty", value: Number(issuedQty || 0).toLocaleString() },
      ];
    },
    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "Issue Code",
        visibilityLabels: ["Issue Code", "Issue Snapshot"],
        width: 1.1,
        value: (row) => row?.code || buildPrefixedIdentifier("STI", row?.id),
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector", "Issue Snapshot", "Route / Destination"],
        width: 1.2,
        value: (row) => row?.sectorName || "-",
      },
      {
        label: "Department",
        visibilityLabels: ["Department", "Route / Destination"],
        width: 1.2,
        value: (row) => row?.departmentName || "-",
      },
      {
        label: "Date",
        visibilityLabels: ["Date", "Issue Snapshot"],
        width: 1,
        value: (row) => row?.issueDate || "-",
      },
      {
        label: "Items",
        visibilityLabels: ["Items", "Associated Items", "Quantities"],
        width: 0.8,
        value: (row) => row?.items?.length ?? row?.totalItems ?? 0,
        align: "flex-end",
      },
    ],
  },
  stock_valuation_summary_report: {
    documentLabel: "Stock Valuation Summary Report",
    documentNumberPrefix: "STOCK-VALUATION-SUMMARY",
    reportTitle: "Stock Valuation Summary Report",
    fallbackRecordPrefix: "STV",
    identifierLabel: "Valuation Code",
    identifierValue: (row) =>
      [
        row?.sku || row?.productId || row?.id,
        String(row?.method || "weighted_average")
          .replace(/_/g, "-")
          .toUpperCase(),
        row?.valuationDate || row?.periodEnd || "OPEN",
      ]
        .filter(Boolean)
        .join("-"),
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    summaryStats: (rows = []) => {
      const totalQty = rows.reduce(
        (sum, row) => sum + Number(row?.quantity || 0),
        0,
      );
      const totalValue = rows.reduce(
        (sum, row) => sum + Number(row?.totalValue || 0),
        0,
      );
      const closedPeriods = rows.filter((row) => row?.isPeriodClosed).length;

      return [
        { label: "Valuation Rows", value: String(rows.length) },
        { label: "Total Qty", value: Number(totalQty || 0).toLocaleString() },
        {
          label: "Total Value",
          value: Number(totalValue || 0).toLocaleString(),
        },
        { label: "Closed Periods", value: String(closedPeriods) },
      ];
    },
    signatureLabels: ["Inventory Controller", "Finance Manager", "Audit Lead"],
    printColumns: [
      {
        label: "Date",
        visibilityLabels: ["Date"],
        width: 1,
        value: (row) => row?.valuationDate || "-",
      },
      {
        label: "Product",
        visibilityLabels: ["Product", "Product & SKU"],
        width: 1.8,
        value: (row) => row?.productName || "-",
      },
      {
        label: "SKU",
        visibilityLabels: ["SKU"],
        width: 1.1,
        value: (row) => row?.sku || "-",
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector"],
        width: 1.2,
        value: (row) => row?.sectorName || "-",
      },
      {
        label: "Method",
        visibilityLabels: ["Method"],
        width: 1.1,
        value: (row) => row?.methodLabel || row?.method || "-",
      },
      {
        label: "Qty",
        visibilityLabels: ["Qty", "Quantity"],
        width: 0.8,
        value: (row) => row?.quantity ?? 0,
        align: "flex-end",
      },
      {
        label: "Unit Cost",
        visibilityLabels: ["Unit Cost"],
        width: 0.9,
        value: (row) => Number(row?.unitCost || 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Total Value",
        visibilityLabels: ["Total Value"],
        width: 1,
        value: (row) => Number(row?.totalValue || 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Period",
        visibilityLabels: ["Period", "Period State"],
        width: 0.9,
        value: (row) => (row?.isPeriodClosed ? "Closed" : "Open"),
      },
    ],
  },

  stock_ledger_summary_report: {
    documentLabel: "Stock Ledger Summary Report",
    documentNumberPrefix: "STOCK-LEDGER-SUMMARY",
    reportTitle: "Stock Ledger Summary Report",
    fallbackRecordPrefix: "STL",
    identifierLabel: "Ledger Code",
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    // Same columns, same order as the Stock Ledger table on screen.
    printColumns: [
      {
        label: "Date",
        visibilityLabels: ["Date"],
        width: 1,
        value: (row) => row?.date || "-",
      },
      {
        label: "Movement",
        visibilityLabels: ["Movement", "Type", "Tran. Type"],
        width: 1.2,
        value: (row) =>
          row?.transactionTypeLabel || row?.transactionType || "-",
      },
      {
        label: "Reference",
        visibilityLabels: ["Reference"],
        width: 1.7,
        value: (row) => row?.referenceNo || "-",
      },
      {
        label: "Product",
        visibilityLabels: ["Product", "Product & Sector Details"],
        width: 2,
        value: (row) => {
          const name = row?.productName || "-";
          return row?.isOpeningBalance || !row?.sku || row.sku === "-"
            ? name
            : `${name} (${row.sku})`;
        },
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector", "Location"],
        width: 1.2,
        value: (row) => row?.sectorName || row?.locationName || "-",
      },
      {
        label: "To / From",
        visibilityLabels: ["To / From", "To/From"],
        width: 1.2,
        value: (row) => {
          const linked =
            row?.linkedSector && typeof row.linkedSector === "object"
              ? row.linkedSector
              : row?.linkedSectorName
                ? {
                    name: row.linkedSectorName,
                    direction: row.linkedSectorDirection,
                  }
                : null;

          if (!linked?.name) return "-";

          return linked.direction === "to"
            ? `To ${linked.name}`
            : `From ${linked.name}`;
        },
      },
      {
        label: "In",
        visibilityLabels: ["In", "In (+)"],
        width: 0.7,
        value: (row) =>
          row?.isOpeningBalance
            ? "-"
            : Number(row?.inQty || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.inQty || 0), 0),
      },
      {
        label: "Out",
        visibilityLabels: ["Out", "Out (-)"],
        width: 0.7,
        value: (row) =>
          row?.isOpeningBalance
            ? "-"
            : Number(row?.outQty || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.outQty || 0), 0),
      },
      {
        label: "Total Balance",
        visibilityLabels: ["Total Balance", "Balance"],
        width: 1,
        value: (row) =>
          Number(row?.totalBalance ?? row?.balanceQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Stock Balance",
        visibilityLabels: ["Stock Balance"],
        width: 1,
        value: (row) =>
          row?.stockBalance == null
            ? "-"
            : Number(row.stockBalance).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Value",
        visibilityLabels: ["Value"],
        width: 1,
        value: (row) =>
          Number(
            row?.isOpeningBalance ? row?.balanceValue : row?.totalCost || 0,
          ).toLocaleString(),
        align: "flex-end",
      },
    ],
  },

  stock_insights_summary_report: {
    documentLabel: "Stock Insights Trace Report",
    documentNumberPrefix: "STOCK-INSIGHTS-TRACE",
    reportTitle: "Stock Insights Movement Trace",
    fallbackRecordPrefix: "SIT",
    identifierLabel: "Trace Code",
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    // Same columns, same order as the Stock Insights > Movement Trace table on screen.
    summaryStats: (rows = []) => {
      const inQty = rows.reduce((sum, row) => sum + Number(row?.inQty || 0), 0);
      const outQty = rows.reduce(
        (sum, row) => sum + Number(row?.outQty || 0),
        0,
      );
      const value = rows.reduce(
        (sum, row) => sum + Number(row?.totalCost || 0),
        0,
      );

      return [
        { label: "Rows", value: String(rows.length) },
        { label: "Total In", value: Number(inQty || 0).toLocaleString() },
        { label: "Total Out", value: Number(outQty || 0).toLocaleString() },
        { label: "Total Value", value: Number(value || 0).toLocaleString() },
      ];
    },
    signatureLabels: ["Inventory Controller", "Store Keeper", "Audit Lead"],
    printColumns: [
      {
        label: "Sl. No.",
        visibilityLabels: ["Sl. No."],
        alwaysVisible: true,
        width: 0.5,
        value: (_row, index) => index + 1,
      },
      {
        label: "Date",
        visibilityLabels: ["Date"],
        width: 0.9,
        value: (row) => row?.date || "-",
      },
      {
        label: "Movement",
        visibilityLabels: ["Movement"],
        width: 1.2,
        value: (row) => row?.typeLabel || row?.type || "-",
      },
      {
        label: "Reference",
        visibilityLabels: ["Reference"],
        width: 1.3,
        value: (row) => row?.referenceNo || row?.document?.label || "-",
      },
      {
        label: "Product",
        visibilityLabels: ["Product"],
        width: 1.8,
        value: (row) => {
          const name = row?.product?.name || "-";
          return row?.product?.sku ? `${name} (${row.product.sku})` : name;
        },
      },
      {
        label: "Batch",
        visibilityLabels: ["Batch"],
        width: 0.9,
        value: (row) => row?.batchNo || "-",
      },
      {
        label: "Condition",
        visibilityLabels: ["Condition"],
        width: 0.8,
        value: (row) => row?.condition || "-",
      },
      {
        label: "From",
        visibilityLabels: ["From"],
        width: 1.3,
        value: (row) => row?.from?.label || "-",
      },
      {
        label: "To",
        visibilityLabels: ["To"],
        width: 1.3,
        value: (row) => row?.to?.label || "-",
      },
      {
        label: "In",
        visibilityLabels: ["In"],
        width: 0.7,
        value: (row) => Number(row?.inQty || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.inQty || 0), 0),
      },
      {
        label: "Out",
        visibilityLabels: ["Out"],
        width: 0.7,
        value: (row) => Number(row?.outQty || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.outQty || 0), 0),
      },
      {
        label: "Balance",
        visibilityLabels: ["Balance"],
        width: 0.9,
        value: (row) => Number(row?.balanceQty || 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Value",
        visibilityLabels: ["Value"],
        width: 1,
        value: (row) => Number(row?.totalCost || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.totalCost || 0), 0),
      },
    ],
  },

  stock_insights_all_stock_report: {
    documentLabel: "Stock Insights All Stock Report",
    documentNumberPrefix: "STOCK-INSIGHTS-ALL-STOCK",
    reportTitle: "Stock Insights All Stock Board",
    fallbackRecordPrefix: "SIA",
    identifierLabel: "Board Code",
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    // Same columns, same order as the Stock Insights > All Stock board on screen.
    summaryStats: (rows = []) => {
      const sumByKey = (key) =>
        rows.reduce((sum, row) => sum + Number(row?.[key] || 0), 0);
      const holding = [
        "good",
        "used",
        "inCustody",
        "quarantine",
        "repair",
        "warranty",
        "qcFailed",
        "wip",
      ].reduce((sum, key) => sum + sumByKey(key), 0);

      return [
        { label: "Rows", value: String(rows.length) },
        {
          label: "Total Holding",
          value: Number(holding || 0).toLocaleString(),
        },
        {
          label: "In Transit",
          value: Number(sumByKey("inTransit") || 0).toLocaleString(),
        },
        {
          label: "Open Return",
          value: Number(sumByKey("returnOpen") || 0).toLocaleString(),
        },
      ];
    },
    signatureLabels: ["Inventory Controller", "Store Keeper", "Audit Lead"],
    printColumns: [
      {
        label: "Sl. No.",
        visibilityLabels: ["Sl. No."],
        alwaysVisible: true,
        width: 0.5,
        value: (_row, index) => index + 1,
      },
      {
        label: "Products",
        visibilityLabels: ["Products", "Product"],
        width: 2.4,
        value: (row) => {
          const name = row?.name || "-";
          return row?.sku ? `${name} (${row.sku})` : name;
        },
      },
      {
        label: "Good",
        visibilityLabels: ["Good"],
        width: 0.75,
        value: (row) => Number(row?.good || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.good || 0), 0),
      },
      {
        label: "Used",
        visibilityLabels: ["Used"],
        width: 0.75,
        value: (row) => Number(row?.used || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.used || 0), 0),
      },
      {
        label: "In Custody",
        visibilityLabels: ["In Custody"],
        width: 0.75,
        value: (row) => Number(row?.inCustody || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.inCustody || 0), 0),
      },
      {
        label: "Quarantine",
        visibilityLabels: ["Quarantine"],
        width: 0.75,
        value: (row) => Number(row?.quarantine || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.quarantine || 0), 0),
      },
      {
        label: "Repair",
        visibilityLabels: ["Repair"],
        width: 0.75,
        value: (row) => Number(row?.repair || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.repair || 0), 0),
      },
      {
        label: "Warranty",
        visibilityLabels: ["Warranty"],
        width: 0.75,
        value: (row) => Number(row?.warranty || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.warranty || 0), 0),
      },
      {
        label: "QC Failed",
        visibilityLabels: ["QC Failed"],
        width: 0.75,
        value: (row) => Number(row?.qcFailed || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.qcFailed || 0), 0),
      },
      {
        label: "WIP",
        visibilityLabels: ["WIP"],
        width: 0.75,
        value: (row) => Number(row?.wip || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.wip || 0), 0),
      },
      {
        label: "In Transit",
        visibilityLabels: ["In Transit"],
        width: 0.75,
        value: (row) => Number(row?.inTransit || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.inTransit || 0), 0),
      },
      {
        label: "Return",
        visibilityLabels: ["Return"],
        width: 0.75,
        value: (row) => Number(row?.returnOpen || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.returnOpen || 0), 0),
      },
      {
        label: "Wastage",
        visibilityLabels: ["Wastage"],
        width: 0.75,
        value: (row) => Number(row?.wastage || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.wastage || 0), 0),
      },
      {
        label: "Disposed",
        visibilityLabels: ["Disposed"],
        width: 0.75,
        value: (row) => Number(row?.disposed || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.disposed || 0), 0),
      },
      {
        label: "Scrap Sold",
        visibilityLabels: ["Scrap Sold"],
        width: 0.75,
        value: (row) => Number(row?.scrapSold || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.scrapSold || 0), 0),
      },
      {
        label: "Total",
        visibilityLabels: ["Total"],
        width: 0.9,
        value: (row) => Number(row?.total || 0).toLocaleString(),
        align: "flex-end",
        total: (rows = []) =>
          rows.reduce((sum, row) => sum + Number(row?.total || 0), 0),
      },
    ],
  },

  stock_reservations_summary_report: {
    documentLabel: "Stock Reservations Summary Report",
    documentNumberPrefix: "STOCK-RESERVATIONS-SUMMARY",
    reportTitle: "Stock Reservations Summary Report",
    fallbackRecordPrefix: "STR",
    identifierLabel: "Reservation Code",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    summaryStats: (rows = []) => {
      const reservedQty = rows.reduce(
        (sum, row) => sum + Number(row?.reservedQty || 0),
        0,
      );
      const activeReservations = rows.filter(
        (row) => !row?.isCancelled && !row?.isFulfilled,
      ).length;

      return [
        { label: "Total Items", value: String(rows.length) },
        { label: "Gross Reserved Qty", value: String(reservedQty) },
        { label: "Active Reservations", value: String(activeReservations) },
      ];
    },
    signatureLabels: [
      "Inventory Controller",
      "Warehouse Manager",
      "Dept. Head",
    ],
    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "Document",
        visibilityLabels: ["Document", "Doc Ref"],
        width: 1.2,
        value: (row) =>
          row?.documentNo || buildPrefixedIdentifier("STR", row?.id),
      },
      {
        label: "Type",
        visibilityLabels: ["Type"],
        width: 1,
        value: (row) => row?.documentType || "-",
      },
      {
        label: "Product",
        visibilityLabels: ["Product", "Product / Sector Information"],
        width: 1.7,
        value: (row) => row?.productName || "-",
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector"],
        width: 1.2,
        value: (row) => row?.sectorName || "-",
      },
      {
        label: "Reserved",
        visibilityLabels: ["Reserved"],
        width: 0.8,
        value: (row) => row?.reservedQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Issued",
        visibilityLabels: ["Issued"],
        width: 0.8,
        value: (row) => row?.issuedQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Remaining",
        visibilityLabels: ["Remaining", "Rem."],
        width: 0.8,
        value: (row) => row?.remainingQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Overhead Cost",
        visibilityLabels: ["Overhead Cost"],
        width: 1,
        value: (row) => Number(row?.overheadCost || 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Required",
        visibilityLabels: ["Required", "Req. Date"],
        width: 1,
        value: (row) => row?.requiredDate || "-",
      },
    ],
  },
  stock_alerts_summary_report: {
    documentLabel: "Stock Alerts Summary Report",
    documentNumberPrefix: "STOCK-ALERTS-SUMMARY",
    reportTitle: "Stock Alerts Summary Report",
    fallbackRecordPrefix: "SAL",
    identifierLabel: "Alert Code",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    summaryStats: (rows = []) => {
      const criticalAlerts = rows.filter(
        (row) => row?.severity === "critical",
      ).length;
      const coveredAlerts = rows.filter((row) =>
        Number.isFinite(Number(row?.stockCoverDays)),
      ).length;

      return [
        { label: "Printed Alerts", value: String(rows.length) },
        { label: "Critical Alerts", value: String(criticalAlerts) },
        { label: "Rows With Coverage", value: String(coveredAlerts) },
      ];
    },
    signatureLabels: [
      "Inventory Controller",
      "Planning Lead",
      "Operations Head",
    ],
    printColumns: [
      {
        label: "Severity",
        visibilityLabels: ["Severity"],
        width: 0.9,
        value: (row) => row?.severityLabel || row?.severity || "-",
      },
      {
        label: "Alert",
        visibilityLabels: ["Alert", "Alert Code"],
        width: 1.1,
        value: (row) =>
          row?.alertCode || buildPrefixedIdentifier("SAL", row?.id),
      },
      {
        label: "Product",
        visibilityLabels: ["Product", "Product / Message"],
        width: 1.8,
        value: (row) => row?.productName || "-",
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector"],
        width: 1.1,
        value: (row) => row?.sectorName || "-",
      },
      {
        label: "Current",
        visibilityLabels: ["Current", "Current Qty"],
        width: 0.8,
        value: (row) => row?.currentQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Threshold",
        visibilityLabels: ["Threshold"],
        width: 0.8,
        value: (row) => row?.thresholdQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Reorder",
        visibilityLabels: ["Reorder", "Reorder Qty"],
        width: 0.8,
        value: (row) => row?.reorderQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Cover",
        visibilityLabels: ["Cover", "Coverage"],
        width: 0.9,
        value: (row) => row?.stockCoverDays ?? "-",
      },
      {
        label: "Raised",
        visibilityLabels: ["Raised", "Created"],
        width: 1.1,
        value: (row) => row?.createdAt || "-",
      },
    ],
  },
  stock_transfer_summary_report: {
    documentLabel: "Stock Transfer Report",
    reportTitle: "Stock Transfer Report",
    orientation: "portrait",
    printComponentKey: "stockTransferPrint",
    singlePrintComponentKey: "stockTransferSinglePrint",
    printColumns: [
      { label: "Transfer Code", width: 1.1, value: (row) => row?.code || "-" },
      {
        label: "Category",
        width: 1.2,
        value: (row) => row?.categoryName || row?.category || "-",
      },
      {
        label: "Product",
        width: 1.5,
        value: (row) => row?.productName || row?.product || "-",
      },
      {
        label: "Unit",
        width: 0.8,
        value: (row) => row?.unit || row?.uom || "-",
      },
      {
        label: "From Sector",
        width: 1.2,
        value: (row) => row?.fromSectorName || "-",
      },
      {
        label: "To Sector",
        width: 1.2,
        value: (row) => row?.toSectorName || "-",
      },
      {
        label: "Transfer Status",
        width: 1.0,
        value: (row) => row?.transferStatus || "-",
      },
    ],
  },

  stock_receive_summary_report: {
    documentLabel: "Stock Receive Summary Report",
    documentNumberPrefix: "STOCK-RECEIVE-SUMMARY",
    reportTitle: "Stock Receive Summary",
    fallbackRecordPrefix: "STK-RCV",
    identifierLabel: "Receipt Code",
    identifierValue: "invoiceNo",
    orientation: "portrait",
    rowsPerPage: 6,
    printComponentKey: "stockReceivePrint",
    singlePrintComponentKey: "stockReceiveSinglePrint",

    summaryStats: (rows = []) => {
      const itemCount = rows.reduce(
        (sum, row) => sum + (row?.items?.length || row?.totalItems || 0),
        0,
      );
      const transferredQty = rows.reduce(
        (sum, row) => sum + Number(row?.transferredQtyTotal || 0),
        0,
      );
      const receivedQty = rows.reduce(
        (sum, row) => sum + Number(row?.receivedQtyTotal || 0),
        0,
      );
      const deviationQty = rows.reduce(
        (sum, row) => sum + Number(row?.deviationQtyTotal || 0),
        0,
      );

      return [
        { label: "Visible Receives", value: String(rows.length) },
        { label: "Receipt Items", value: String(itemCount) },
        {
          label: "Transferred Qty",
          value: Number(transferredQty || 0).toLocaleString(),
        },
        {
          label: "Received Qty",
          value: Number(receivedQty || 0).toLocaleString(),
        },
        {
          label: "Deviation Qty",
          value: Number(deviationQty || 0).toLocaleString(),
        },
      ];
    },

    printColumns: [
      {
        label: "#",
        visibilityLabels: ["#"],
        width: 0.5,
        value: (_row, rowIndex) => rowIndex + 1,
        align: "flex-end",
      },
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "Receipt Code",
        visibilityLabels: [
          "Receipt Code",
          "Invoice No",
          "Receive No",
          "Receipt",
          "Receipt Snapshot",
        ],
        width: 1.2,
        value: (row) =>
          row?.invoiceNo ||
          row?.receiveNo ||
          row?.code ||
          buildPrefixedIdentifier("STK-RCV", row?.id),
      },
      {
        label: "From",
        visibilityLabels: ["From", "Source Sector", "Route"],
        width: 1.2,
        value: (row) => row?.sourceSector?.name || row?.sourceSectorName || "-",
      },
      {
        label: "To",
        visibilityLabels: ["To", "Destination Store", "Route"],
        width: 1.2,
        value: (row) =>
          row?.destinationStore?.name || row?.destinationStoreName || "-",
      },
      {
        label: "Source",
        visibilityLabels: ["Source", "Receipt Snapshot"],
        width: 1.1,
        value: (row) =>
          row?.transferId || row?.transfer?.transferNo || row?.transferNo
            ? "From Transfer"
            : "Direct Receive",
      },
      {
        label: "Date",
        visibilityLabels: ["Date", "Receive Date", "Receipt Snapshot"],
        width: 1,
        value: (row) =>
          row?.invoiceDate
            ? String(row.invoiceDate).split("T")[0].split(" ")[0]
            : "-",
      },
      {
        label: "Items",
        visibilityLabels: ["Items", "Item Lines"],
        width: 0.8,
        value: (row) =>
          row?.items?.length ?? row?.totalItems ?? row?.itemsCount ?? 0,
        align: "flex-end",
      },
      {
        label: "Item Details",
        visibilityLabels: ["Item Details", "Item Lines", "Products"],
        width: 1.9,
        value: (row) => {
          if (!Array.isArray(row?.items) || row.items.length === 0) return "-";

          return row.items
            .map((item) => {
              const productName =
                item?.product?.productName || item?.productName || "Product";
              const qty =
                item?.receiveQty ??
                item?.receivedQty ??
                item?.quantities?.received ??
                item?.transferQty ??
                item?.transferredQty ??
                0;
              return `${productName} (${qty})`;
            })
            .join("; ");
        },
      },
      {
        label: "Transferred Qty",
        visibilityLabels: ["Transferred Qty", "Quantities"],
        width: 0.9,
        value: (row) => Number(row?.transferredQtyTotal || 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Received Qty",
        visibilityLabels: ["Received Qty", "Quantities"],
        width: 0.9,
        value: (row) => Number(row?.receivedQtyTotal || 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Deviation Qty",
        visibilityLabels: ["Deviation Qty", "Quantities"],
        width: 0.9,
        value: (row) => Number(row?.deviationQtyTotal || 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Unload By",
        visibilityLabels: ["Unload By", "Handling", "Transport & Cost"],
        width: 1,
        value: (row) => {
          const unloadNames = {
            1: "Outside Labour",
            2: "Employee",
            3: "Inside Labour",
          };
          const unloadName =
            unloadNames[Number(row?.unloadBy ?? row?.labour?.unloadBy)] || "-";
          const labourName = row?.labour?.name || row?.labourName;
          return Number(row?.unloadBy) === 1 && labourName
            ? `${unloadName} | ${labourName}`
            : unloadName;
        },
      },
      {
        label: "Handled By",
        visibilityLabels: ["Handled By", "Status / Requester"],
        width: 1.2,
        value: (row) =>
          row?.creator?.name || row?.audit?.createdBy || "Unknown receiver",
      },
      {
        label: "Transfer Ref",
        visibilityLabels: ["Transfer Ref", "Status / Requester"],
        width: 1.2,
        value: (row) =>
          row?.transfer?.transferNo ||
          row?.transferNo ||
          (row?.transferId ? `#${row.transferId}` : "-"),
      },
    ],
  },

  user_stock_summary_report: {
    documentLabel: "User Stock Consumption Report",
    documentNumberPrefix: "USER-STOCK-SUMMARY",
    reportTitle: "User Stock Consumption Report",
    fallbackRecordPrefix: "UST",
    identifierLabel: "Report Code",
    orientation: "landscape",
    rowsPerPage: 14,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    summaryStats: (rows = []) => {
      const assigned = rows.reduce(
        (s, r) => s + Number(r?.consumedQty || 0),
        0,
      );
      const returned = rows.reduce(
        (s, r) => s + Number(r?.returnedQty || 0),
        0,
      );
      const value = rows.reduce((s, r) => s + Number(r?.consumedValue || 0), 0);
      return [
        { label: "Rows", value: String(rows.length) },
        { label: "Total Assigned", value: assigned.toLocaleString() },
        { label: "Total Returned", value: returned.toLocaleString() },
        { label: "Balance", value: (assigned - returned).toLocaleString() },
        { label: "Assigned Value", value: value.toLocaleString() },
      ];
    },
    signatureLabels: ["Prepared By", "Store In-Charge", "Approved By"],
    printColumns: [
      {
        label: "Sl. No.",
        visibilityLabels: ["Sl. No."],
        alwaysVisible: true,
        width: 0.5,
        value: (_row, index) => index + 1,
      },
      {
        label: "User",
        visibilityLabels: ["User"],
        width: 1.6,
        value: (row) => row?.holderName || `#${row?.holderId ?? "-"}`,
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector"],
        width: 1.3,
        value: (row) => row?.sectorName || "-",
      },
      {
        label: "Product",
        visibilityLabels: ["Product"],
        width: 2.2,
        value: (row) => row?.productName || "-",
      },
      {
        label: "Assigned",
        visibilityLabels: ["Assigned"],
        width: 0.9,
        align: "flex-end",
        value: (row) => Number(row?.consumedQty || 0).toLocaleString(),
        total: (rows = []) =>
          rows.reduce((s, r) => s + Number(r?.consumedQty || 0), 0),
      },
      {
        label: "Returned",
        visibilityLabels: ["Returned"],
        width: 0.9,
        align: "flex-end",
        value: (row) => Number(row?.returnedQty || 0).toLocaleString(),
        total: (rows = []) =>
          rows.reduce((s, r) => s + Number(r?.returnedQty || 0), 0),
      },
      {
        label: "Balance",
        visibilityLabels: ["Balance"],
        width: 0.9,
        align: "flex-end",
        value: (row) => Number(row?.balanceQty || 0).toLocaleString(),
        total: (rows = []) =>
          rows.reduce((s, r) => s + Number(r?.balanceQty || 0), 0),
      },
      {
        label: "Value",
        visibilityLabels: ["Value"],
        width: 1.1,
        align: "flex-end",
        value: (row) => Number(row?.consumedValue || 0).toLocaleString(),
        total: (rows = []) =>
          rows.reduce((s, r) => s + Number(r?.consumedValue || 0), 0),
      },
    ],
  },

  vehicle_stock_summary_report: {
    documentLabel: "Vehicle Stock Consumption Report",
    documentNumberPrefix: "VEHICLE-STOCK-SUMMARY",
    reportTitle: "Vehicle Stock Consumption Report",
    fallbackRecordPrefix: "VST",
    identifierLabel: "Report Code",
    orientation: "portrait",
    rowsPerPage: 14,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    summaryStats: (rows = []) => {
      const consumed = rows.reduce(
        (s, r) => s + Number(r?.consumedQty || 0),
        0,
      );
      const returned = rows.reduce(
        (s, r) => s + Number(r?.returnedQty || 0),
        0,
      );
      const value = rows.reduce((s, r) => s + Number(r?.consumedValue || 0), 0);
      return [
        { label: "Rows", value: String(rows.length) },
        { label: "Total Consumed", value: consumed.toLocaleString() },
        { label: "Total Returned", value: returned.toLocaleString() },
        { label: "Balance", value: (consumed - returned).toLocaleString() },
        { label: "Consumed Value", value: value.toLocaleString() },
      ];
    },
    signatureLabels: ["Prepared By", "Transport In-Charge", "Store Keeper"],
    // Same columns, same order as the Vehicle Stock table on screen.
    printColumns: [
      {
        label: "Sl. No.",
        visibilityLabels: ["Sl. No."],
        alwaysVisible: true,
        width: 0.5,
        value: (_row, index) => index + 1,
      },
      {
        label: "Vehicle No",
        visibilityLabels: ["Vehicle No"],
        width: 1.4,
        value: (row) => row?.vehicleLabel || "Unlinked vehicle",
      },
      {
        label: "Usage",
        visibilityLabels: ["Usage"],
        width: 1,
        value: (row) =>
          row?.usageType === "personal" ? "Personal Use" : "Vehicle Use",
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector"],
        width: 1.6,
        value: (row) => row?.sectorName || "-",
      },
      {
        label: "Product",
        visibilityLabels: ["Product"],
        width: 2.2,
        value: (row) => row?.productName || "-",
      },
      {
        label: "Consumed",
        visibilityLabels: ["Consumed"],
        width: 0.9,
        align: "flex-end",
        value: (row) => Number(row?.consumedQty || 0).toLocaleString(),
        total: (rows = []) =>
          rows.reduce((s, r) => s + Number(r?.consumedQty || 0), 0),
      },
      {
        label: "Returned",
        visibilityLabels: ["Returned"],
        width: 0.9,
        align: "flex-end",
        value: (row) => Number(row?.returnedQty || 0).toLocaleString(),
        total: (rows = []) =>
          rows.reduce((s, r) => s + Number(r?.returnedQty || 0), 0),
      },
      {
        label: "Balance",
        visibilityLabels: ["Balance"],
        width: 0.9,
        align: "flex-end",
        value: (row) => Number(row?.balanceQty || 0).toLocaleString(),
        total: (rows = []) =>
          rows.reduce((s, r) => s + Number(r?.balanceQty || 0), 0),
      },
      {
        label: "Value",
        visibilityLabels: ["Value"],
        width: 1.1,
        align: "flex-end",
        value: (row) => Number(row?.consumedValue || 0).toLocaleString(),
        total: (rows = []) =>
          rows.reduce((s, r) => s + Number(r?.consumedValue || 0), 0),
      },
    ],
  },
  supplier_invoice_summary_report: {
    documentLabel: "Supplier Invoice Summary Report",
    documentNumberPrefix: "SUP-INV-SUM",
    reportTitle: "Supplier Invoice & Payable Summary",
    fallbackRecordPrefix: "INV",
    identifierLabel: "Invoice Code",
    orientation: "portrait",
    rowsPerPage: 3,
    printComponentKey: "supplierInvoicePrint",
    singlePrintComponentKey: "supplierInvoiceSinglePrint",
    summaryStats: (rows = []) => [
      {
        label: "Grand Total",
        value: Number(
          rows.reduce(
            (sum, row) =>
              sum + Number(row?.grandTotal ?? row?.totalAmount ?? 0),
            0,
          ),
        ).toLocaleString(),
      },
      {
        label: "Outstanding Balance",
        value: Number(
          rows.reduce((sum, row) => sum + Number(row?.balanceAmount || 0), 0),
        ).toLocaleString(),
      },
      {
        label: "Fully Matched",
        value: rows.filter(
          (row) =>
            row?.isPoMatched &&
            row?.isGrnMatched &&
            row?.isQtyMatched &&
            row?.isPriceMatched,
        ).length,
      },
    ],
    signatureLabels: [
      "Accounts Officer",
      "Finance Manager",
      "CFO / Management",
    ],
    printColumns: [
      {
        label: "#",
        visibilityLabels: ["#"],
        width: 0.4,
        value: (_row, index) => index + 1,
        align: "flex-end",
      },
      {
        label: "Invoice Code",
        visibilityLabels: ["Invoice Code", "Inv. Code"],
        width: 1.1,
        value: (row) =>
          row?.invoiceNo ||
          row?.code ||
          buildPrefixedIdentifier("INV", row?.id),
      },
      {
        label: "Vendor Invoice No",
        visibilityLabels: ["Vendor Invoice No", "Vendor Inv."],
        width: 1.1,
        value: (row) => row?.vendorInvoiceNo || "-",
      },
      {
        label: "Vendor",
        visibilityLabels: ["Vendor", "Vendor Name"],
        width: 1.4,
        value: (row) => row?.vendor?.display_name || row?.vendorName || "-",
      },
      {
        label: "Company",
        visibilityLabels: ["Company"],
        width: 1.3,
        value: (row) => row?.company?.nameEn || row?.companyName || "-",
      },
      {
        label: "PO Ref",
        visibilityLabels: ["PO Ref"],
        width: 1,
        value: (row) => row?.poRef || "-",
      },
      {
        label: "GRN Ref",
        visibilityLabels: ["GRN Ref"],
        width: 1,
        value: (row) => row?.grnRef || "-",
      },
      {
        label: "Invoice Date",
        visibilityLabels: ["Invoice Date", "Date"],
        width: 0.9,
        value: (row) => row?.invoiceDate || "-",
      },
      {
        label: "Due Date",
        visibilityLabels: ["Due Date"],
        width: 0.9,
        value: (row) => row?.dueDate || "-",
      },
      {
        label: "Grand Total",
        visibilityLabels: ["Grand Total"],
        width: 1,
        align: "flex-end",
        value: (row) =>
          `${Number(row?.grandTotal ?? row?.totalAmount ?? 0).toLocaleString()}`,
      },
      {
        label: "Paid",
        visibilityLabels: ["Paid"],
        width: 0.9,
        align: "flex-end",
        value: (row) => `${Number(row?.paidAmount || 0).toLocaleString()}`,
      },
      {
        label: "Items / Products",
        visibilityLabels: ["Items", "Products", "Product Details"],
        width: 1.5,
        value: (row) => {
          const items = row?.items || row?.invoiceItems || row?.lineItems || [];
          if (!items.length) return "-";
          return (
            items
              .map((i) => i?.productName || i?.itemInfo?.name || i?.name)
              .filter(Boolean)
              .join(", ") || "-"
          );
        },
      },
      {
        label: "Balance",
        visibilityLabels: ["Balance"],
        width: 0.9,
        align: "flex-end",
        value: (row) => formatSupplierInvoiceBalanceValue(row),
      },
      {
        label: "Match",
        visibilityLabels: ["Match"],
        width: 0.9,
        value: (row) =>
          [
            row?.isPoMatched && "PO",
            row?.isGrnMatched && "GRN",
            row?.isQtyMatched && "QTY",
            row?.isPriceMatched && "PRICE",
          ]
            .filter(Boolean)
            .join("/") || "None",
      },
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.8,
        value: (row) =>
          row?.status
            ?.replace(/_/g, " ")
            ?.replace(/\b\w/g, (c) => c.toUpperCase()) || "-",
      },
    ],
  },

  vendor_return_summary_report: {
    documentLabel: "Vendor Return Summary Report",
    documentNumberPrefix: "VENDOR-RETURN-SUMMARY",
    reportTitle: "Vendor Return Summary Report",
    fallbackRecordPrefix: "VRT",
    identifierLabel: "Return Code",
    identifierValue: "returnNo",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "vendorReturnPrint",
    singlePrintComponentKey: "vendorReturnSinglePrint",

    summaryStats: (rows = []) => {
      const totalReturns = rows.length;
      const totalItems = rows.reduce(
        (sum, row) =>
          sum + (row?.items?.length || row?.itemsCount || row?.totalItems || 0),
        0,
      );
      const totalAmount = rows.reduce(
        (sum, row) =>
          sum + Number(row?.grandTotal || row?.totalAmount || row?.amount || 0),
        0,
      );

      return [
        { label: "Visible Returns", value: String(totalReturns) },
        { label: "Returned Items", value: String(totalItems) },
        {
          label: "Total Amount",
          value: `${Number(totalAmount).toLocaleString()}`,
        },
      ];
    },

    printColumns: [
      {
        label: "#",
        visibilityLabels: ["#"],
        width: 0.5,
        value: (_row, rowIndex) => rowIndex + 1,
        align: "flex-end",
      },
      {
        label: "Return Code",
        visibilityLabels: ["Return Code", "Return No"],
        width: 1.2,
        value: (row) =>
          row?.returnNo || row?.code || buildPrefixedIdentifier("VRT", row?.id),
      },
      {
        label: "GRN Ref / PO Ref",
        visibilityLabels: ["GRN Ref", "PO Ref", "Reference"],
        width: 1.4,
        value: (row) => {
          const grn = row?.grnNo || row?.grnRef || "-";
          const po = row?.poNo || row?.poRef || "-";
          return `GRN: ${grn}\nPO: ${po}`;
        },
      },
      {
        label: "Vendor Name",
        visibilityLabels: ["Vendor Name", "Vendor", "Supplier"],
        width: 1.6,
        value: (row) =>
          row?.vendor?.display_name ||
          row?.vendor?.legal_name ||
          row?.vendorName ||
          "-",
      },
      {
        label: "Company / Sector",
        visibilityLabels: ["Company / Sector"],
        width: 1.6,
        value: (row) => {
          const company = row?.company?.nameEn || row?.companyName || "-";
          const sector = row?.sector?.name || row?.sectorName || "-";
          return `${company} | ${sector}`;
        },
      },
      {
        label: "Return Date",
        visibilityLabels: ["Return Date", "Date"],
        width: 1,
        value: (row) =>
          row?.returnDate
            ? row.returnDate.split("T")[0]
            : row?.createdAt
              ? row.createdAt.split("T")[0]
              : "-",
      },
      {
        label: "Return Reason",
        visibilityLabels: ["Return Reason", "Reason"],
        width: 1.5,
        value: (row) => row?.returnReason || row?.reason || "-",
      },
      {
        label: "Items",
        visibilityLabels: ["Items"],
        width: 0.7,
        align: "flex-end",
        value: (row) =>
          row?.itemsCount || row?.items?.length || row?.totalItems || 0,
      },
      {
        label: "Total Amount",
        visibilityLabels: ["Total Amount", "Amount"],
        width: 1.1,
        align: "flex-end",
        value: (row) =>
          `${Number(
            row?.grandTotal || row?.totalAmount || row?.amount || 0,
          ).toLocaleString()}`,
      },
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) =>
          row?.status
            ?.replace(/_/g, " ")
            ?.replace(/\b\w/g, (c) => c.toUpperCase()) || "-",
      },
    ],
  },
  vendor_summary_report: {
    documentLabel: "Vendor Summary Report",
    documentNumberPrefix: "VENDOR-SUMMARY",
    reportTitle: "Vendor Directory Report",
    fallbackRecordPrefix: "VND",
    identifierLabel: "Vendor Code",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "vendorPrint",
    singlePrintComponentKey: "vendorSinglePrint",
    printColumns: [
      {
        label: "#",
        visibilityLabels: ["#"],
        width: 0.4,
        value: (_row, index) => index + 1,
        align: "flex-end",
      },
      {
        label: "Vendor Code",
        visibilityLabels: ["Vendor Code"],
        width: 1,
        value: (row) =>
          row?.vendor_code ||
          row?.vendorCode ||
          buildPrefixedIdentifier("VND", row?.id),
      },
      {
        label: "Vendor Name",
        visibilityLabels: ["Vendor Name"],
        width: 1.5,
        value: (row) => row?.display_name || row?.legal_name || "-",
      },
      {
        label: "Company",
        visibilityLabels: ["Company"],
        width: 1.5,
        value: (row) => row?.company?.name || "-",
      },
      {
        label: "Category / Type",
        visibilityLabels: ["Category / Type"],
        width: 1.3,
        value: (row) =>
          `${row?.vendor_category || row?.category || "-"} | ${row?.vendor_type || row?.type || "-"}`,
      },
      {
        label: "Contact",
        visibilityLabels: ["Contact"],
        width: 1.8,
        value: (row) => `${row?.phone || "-"} | ${row?.email || "-"}`,
      },
      {
        label: "Credit Limit",
        visibilityLabels: ["Credit Limit"],
        width: 1,
        align: "flex-end",
        value: (row) => `${Number(row?.credit_limit || 0).toLocaleString()}`,
      },
      {
        label: "Risk",
        visibilityLabels: ["Risk"],
        width: 0.7,
        value: (row) => row?.risk_level || "-",
      },
      {
        label: "Contract",
        visibilityLabels: ["Contract"],
        width: 1.3,
        value: (row) => row?.contracts?.contract_no || "-",
      },
      {
        label: "Approval",
        visibilityLabels: ["Approval"],
        width: 0.9,
        value: (row) =>
          row?.approval_status
            ?.replace(/_/g, " ")
            ?.replace(/\b\w/g, (c) => c.toUpperCase()) || "-",
      },
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) =>
          row?.status
            ?.replace(/_/g, " ")
            ?.replace(/\b\w/g, (c) => c.toUpperCase()) || "-",
      },
    ],
  },

  warranty_claim_summary_report: {
    documentLabel: "Warranty Claim Summary Report",
    documentNumberPrefix: "WARRANTY-CLAIM-SUMMARY",
    reportTitle: "Warranty Claim Summary Report",
    fallbackRecordPrefix: "WCL",
    identifierLabel: "Claim Code",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "Claim Code",
        visibilityLabels: ["Claim Code", "Claim No"],
        width: 1.1,
        value: (row) => row?.code || buildPrefixedIdentifier("WCL", row?.id),
      },
      {
        label: "Product",
        visibilityLabels: ["Product", "Product Details"],
        width: 1.5,
        value: (row) => row?.productName || "-",
      },
      {
        label: "Vendor",
        visibilityLabels: ["Vendor"],
        width: 1.3,
        value: (row) => row?.vendorName || "-",
      },
      {
        label: "Claimed On",
        visibilityLabels: ["Claimed On"],
        width: 1,
        value: (row) => row?.claimDate || row?.createdAt || "-",
      },
      {
        label: "Occurred On",
        visibilityLabels: ["Occurred On", "Incident Date"],
        width: 1,
        value: (row) => row?.issueOccurredDate || "-",
      },
      {
        label: "Claim Type",
        visibilityLabels: ["Claim Type", "Type"],
        width: 1,
        value: (row) => row?.claimType || "-",
      },
      {
        label: "Amount",
        visibilityLabels: ["Amount", "Claim Value"],
        width: 1,
        value: (row) => Number(row?.claimAmount || 0).toLocaleString(),
        align: "flex-end",
      },
    ],
  },
  warranty_summary_report: {
    documentLabel: "Warranty Summary Report",
    documentNumberPrefix: "WARRANTY-SUMMARY",
    reportTitle: "Product Warranty & Coverage Report",
    fallbackRecordPrefix: "WAR",
    identifierLabel: "Warranty Code",
    orientation: "portrait",
    rowsPerPage: 11,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "Warranty Code",
        visibilityLabels: ["Warranty Code"],
        width: 1.1,
        value: (row) => row?.code || buildPrefixedIdentifier("WAR", row?.id),
      },
      {
        label: "Product",
        visibilityLabels: ["Product"],
        width: 1.5,
        value: (row) => row?.productName || "-",
      },
      {
        label: "Serial/Batch",
        visibilityLabels: ["Serial/Batch", "Serial No"],
        width: 1.2,
        value: (row) => row?.serialNo || row?.batchNo || "-",
      },
      {
        label: "Vendor",
        visibilityLabels: ["Vendor"],
        width: 1.3,
        value: (row) => row?.vendorName || "-",
      },
      {
        label: "Expiry Date",
        visibilityLabels: ["Expiry Date"],
        width: 1,
        value: (row) => row?.warrantyEndDate || row?.expiryDate || "-",
      },
      {
        label: "Type",
        visibilityLabels: ["Type"],
        width: 1,
        value: (row) => row?.warrantyType || "-",
      },
      {
        label: "Claims",
        visibilityLabels: ["Claims"],
        width: 0.8,
        value: (row) => row?.totalClaims ?? 0,
        align: "flex-end",
      },
    ],
  },
  wastage_summary_report: {
    documentLabel: "Wastage Summary Report",
    documentNumberPrefix: "WASTAGE-SUMMARY",
    reportTitle: "Wastage Summary Report",
    fallbackRecordPrefix: "WST",
    identifierLabel: "Wastage Code",
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "wastagePrint",
    singlePrintComponentKey: "wastageSinglePrint",
    summaryStats: (rows = []) => {
      const totalQty = rows.reduce(
        (sum, row) => sum + Number(row?.totalQty || 0),
        0,
      );
      const totalValue = rows.reduce(
        (sum, row) => sum + Number(row?.totalValue || 0),
        0,
      );
      return { totalQty, totalValue };
    },
    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "Code",
        visibilityLabels: ["Code"],
        width: 1.1,
        value: (row) => row?.code || buildPrefixedIdentifier("WST", row?.id),
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector"],
        width: 1.2,
        value: (row) => row?.sectorName || "-",
      },
      {
        label: "Primary Product",
        visibilityLabels: ["Primary Product", "Item Details / Sector"],
        width: 1.6,
        value: (row) => row?.itemName || row?.productName || "-",
      },
      {
        label: "Type",
        visibilityLabels: ["Type", "Wastage Type"],
        width: 1,
        value: (row) => row?.wastageType || "-",
      },
      {
        label: "Date",
        visibilityLabels: ["Date"],
        width: 1,
        value: (row) => row?.wastageDate || "-",
      },
      {
        label: "Qty",
        visibilityLabels: ["Qty"],
        width: 0.8,
        value: (row) => row?.totalQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Value",
        visibilityLabels: ["Value", "Value ()"],
        width: 1,
        value: (row) => Number(row?.totalValue || 0).toLocaleString(),
        align: "flex-end",
      },
    ],
  },
  work_order_summary_report: {
    documentLabel: "Work Order Summary Report",
    documentNumberPrefix: "WORK-ORDER-SUMMARY",
    reportTitle: "Work Order Summary Report",
    fallbackRecordPrefix: "WO",
    identifierLabel: "Work Order Code",
    orientation: "portrait",
    rowsPerPage: 11,
    printComponentKey: "workOrderPrint",
    singlePrintComponentKey: "workOrderSinglePrint",
    printColumns: [
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => row?.status || "-",
      },
      {
        label: "WO Code",
        visibilityLabels: ["WO Code"],
        width: 1.1,
        value: (row) => row?.code || buildPrefixedIdentifier("WO", row?.id),
      },
      {
        label: "Product",
        visibilityLabels: ["Product"],
        width: 1.6,
        value: (row) => row?.productName || "-",
      },
      {
        label: "BOM Ref",
        visibilityLabels: ["BOM Ref"],
        width: 1.1,
        value: (row) => row?.bomCode || "-",
      },
      {
        label: "Planned Qty",
        visibilityLabels: ["Planned Qty"],
        width: 0.9,
        value: (row) => row?.plannedQty ?? 0,
        align: "flex-end",
      },
      {
        label: "Start Date",
        visibilityLabels: ["Start Date"],
        width: 1,
        value: (row) => row?.plannedStartDate || "-",
      },
      {
        label: "End Date",
        visibilityLabels: ["End Date"],
        width: 1,
        value: (row) => row?.plannedEndDate || "-",
      },
      {
        label: "Priority",
        visibilityLabels: ["Priority"],
        width: 0.9,
        value: (row) => row?.priority || "-",
      },
      {
        label: "Progress",
        visibilityLabels: ["Progress", "Prog %"],
        width: 0.9,
        value: (row) => row?.progress ?? "-",
        align: "flex-end",
      },
    ],
  },
  zone_summary_report: {
    documentLabel: "Zone Summary Report",
    documentNumberPrefix: "ZONE-SUMMARY",
    reportTitle: "Zone Summary Report",
    fallbackRecordPrefix: "ZON",
    identifierLabel: "Zone Code",
    orientation: "portrait",
    rowsPerPage: 18,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Zone Code",
        width: 1.1,
        value: (row) => buildPrefixedIdentifier("ZON", row?.id),
      },
      {
        label: "District",
        width: 1.8,
        value: (row) =>
          Array.isArray(row?.districts)
            ? row?.districts
                .map((district) => district?.name)
                .filter(Boolean)
                .join(", ") || "-"
            : row?.districts || "-",
      },
      { label: "Zone Name", width: 1.4, value: "zoneName" },
      {
        label: "Zonal InCharge",
        width: 1.2,
        value: (row) => row?.zonalInCharge || "-",
      },
      { label: "Note", width: 1.8, value: (row) => row?.note || "-" },
    ],
  },

  financial_audit_ap_aging_report: {
    documentLabel: "AP Aging & Liabilities",
    documentNumberPrefix: "FA-AP-AGING",
    reportTitle: "Accounts Payable Aging & Liabilities",
    fallbackRecordPrefix: "APV",
    identifierLabel: "Vendor",
    identifierValue: (row) => row?.vendorName || row?.vendorId,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Vendor Name",
        width: 2.2,
        value: (row) => row?.vendorName || "-",
      },
      {
        label: "Current",
        width: 1.1,
        value: (row) => Number(row?.currentBalance ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "1-30 Days",
        width: 1.1,
        value: (row) => Number(row?.bucket_1_30 ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "31-60 Days",
        width: 1.1,
        value: (row) => Number(row?.bucket_31_60 ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "61-90 Days",
        width: 1.1,
        value: (row) => Number(row?.bucket_61_90 ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Over 90",
        width: 1.1,
        value: (row) => Number(row?.bucket_over_90 ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Total",
        width: 1.2,
        value: (row) => Number(row?.totalOutstanding ?? 0).toLocaleString(),
        align: "flex-end",
      },
    ],
  },
  financial_audit_workflow_approvals_report: {
    documentLabel: "Workflow Approval Performance",
    documentNumberPrefix: "FA-WF-APPROVAL",
    reportTitle: "Workflow Approval Performance",
    fallbackRecordPrefix: "WFA",
    identifierLabel: "Doc Ref",
    identifierValue: (row) => row?.docRef || row?.documentId,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      { label: "Doc Ref", width: 1.4, value: (row) => row?.docRef || "-" },
      { label: "Type", width: 1.3, value: (row) => row?.documentType || "-" },
      { label: "Initiator", width: 1.3, value: (row) => row?.initiator || "-" },
      {
        label: "Current Signee",
        width: 1.4,
        value: (row) => row?.currentSignee || "-",
      },
      {
        label: "Pending Since",
        width: 1.4,
        value: (row) =>
          row?.pendingSince
            ? dayjs(row.pendingSince).format("YYYY-MM-DD")
            : "-",
      },
      { label: "Status", width: 1.0, value: (row) => row?.status || "-" },
    ],
  },
  financial_audit_invoice_payments_report: {
    documentLabel: "Invoice Summary & Payment Report",
    documentNumberPrefix: "FA-INV-PAY",
    reportTitle: "Invoice Summary & Payment Report",
    fallbackRecordPrefix: "INV",
    identifierLabel: "Invoice #",
    identifierValue: (row) => row?.invoiceNo || row?.invoiceId,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      { label: "Invoice #", width: 1.3, value: (row) => row?.invoiceNo || "-" },
      { label: "PO Link", width: 1.3, value: (row) => row?.poLink || "-" },
      {
        label: "Gross Amount",
        width: 1.2,
        value: (row) => Number(row?.grossAmount ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Paid Amount",
        width: 1.2,
        value: (row) => Number(row?.paidAmount ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Outstanding",
        width: 1.2,
        value: (row) => Number(row?.outstanding ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Payment Status",
        width: 1.4,
        value: (row) => row?.paymentStatus || "-",
      },
    ],
  },
  financial_audit_purchase_cost_report: {
    documentLabel: "Purchase Cost & Price Analysis",
    documentNumberPrefix: "FA-PURCH-COST",
    reportTitle: "Purchase Cost & Price Analysis",
    fallbackRecordPrefix: "PCS",
    identifierLabel: "Product SKU",
    identifierValue: (row) => row?.productSku || row?.productId,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Product SKU",
        width: 1.3,
        value: (row) => row?.productSku || "-",
      },
      {
        label: "Benchmark Cost",
        width: 1.2,
        value: (row) =>
          row?.benchmarkCost == null
            ? "-"
            : Number(row.benchmarkCost).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Avg Procurement Cost",
        width: 1.4,
        value: (row) => Number(row?.avgProcurementCost ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Variance",
        width: 1.1,
        value: (row) =>
          row?.variance == null ? "-" : Number(row.variance).toLocaleString(),
        align: "flex-end",
      },
      { label: "Trend", width: 0.9, value: (row) => row?.trend || "-" },
    ],
  },
  financial_audit_three_way_match_report: {
    documentLabel: "3-Way Match Verification",
    documentNumberPrefix: "FA-3WM",
    reportTitle: "3-Way Match Verification",
    fallbackRecordPrefix: "TWM",
    identifierLabel: "Invoice #",
    identifierValue: (row) => row?.invoiceNo || row?.invoiceId,
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      { label: "Invoice #", width: 1.2, value: (row) => row?.invoiceNo || "-" },
      {
        label: "PO Qty",
        width: 0.9,
        value: (row) => Number(row?.poQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Received (GRN)",
        width: 1.2,
        value: (row) => Number(row?.receivedQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Invoiced Value",
        width: 1.2,
        value: (row) => Number(row?.invoicedValue ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Discrepancy Status",
        width: 1.4,
        value: (row) => row?.discrepancyStatus || "-",
      },
      {
        label: "System Action",
        width: 1.3,
        value: (row) => row?.systemAction || "-",
      },
    ],
  },
  financial_audit_debit_credit_notes_report: {
    documentLabel: "Debit & Credit Note Report",
    documentNumberPrefix: "FA-DCN",
    reportTitle: "Debit & Credit Note Report",
    fallbackRecordPrefix: "DCN",
    identifierLabel: "Note ID",
    identifierValue: (row) => row?.noteId,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      { label: "Note ID", width: 1.2, value: (row) => row?.noteId || "-" },
      {
        label: "Original Invoice",
        width: 1.3,
        value: (row) => row?.originalInvoice || "-",
      },
      {
        label: "Vendor Entity",
        width: 1.6,
        value: (row) => row?.vendorEntity || "-",
      },
      {
        label: "Adjusted Type",
        width: 1.3,
        value: (row) => row?.adjustedType || row?.noteType || "-",
      },
      {
        label: "Note Amount",
        width: 1.1,
        value: (row) => Number(row?.noteAmount ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Authorization",
        width: 1.2,
        value: (row) => row?.authorization || "-",
      },
    ],
  },
  financial_audit_spending_analysis_report: {
    documentLabel: "Corporate Spending Analysis",
    documentNumberPrefix: "FA-SPEND",
    reportTitle: "Corporate Spending Analysis",
    fallbackRecordPrefix: "SPD",
    identifierLabel: "Budget Head",
    identifierValue: (row) =>
      row?.budgetHead || row?.projectCode || row?.projectId,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Cost Center",
        width: 1.5,
        value: (row) => row?.costCenter || "-",
      },
      {
        label: "Budget Head",
        width: 1.6,
        value: (row) => row?.budgetHead || "-",
      },
      {
        label: "Consumed Fund",
        width: 1.2,
        value: (row) => Number(row?.consumedFund ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Free Balance",
        width: 1.2,
        value: (row) => Number(row?.freeBalance ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Burn Rate %",
        width: 1.1,
        value: (row) =>
          `${Number(row?.burnRatePercent ?? 0).toLocaleString()}%`,
        align: "flex-end",
      },
    ],
  },

  production_register_report: {
    documentLabel: "Production",
    documentNumberPrefix: "PR-REG",
    reportTitle: "Production",
    fallbackRecordPrefix: "REG",
    identifierLabel: "Output No",
    identifierValue: (row) => row?.outputNo || row?.id,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PRODUCTION_PRINT_COLUMNS.production_register_report,
  },

  production_work_orders_report: {
    documentLabel: "Work Order Summary",
    documentNumberPrefix: "PR-WO",
    reportTitle: "Work Order Summary",
    fallbackRecordPrefix: "WO",
    identifierLabel: "Work Order",
    identifierValue: (row) => row?.workOrderNo || row?.id,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PRODUCTION_PRINT_COLUMNS.production_work_orders_report,
  },

  production_material_consumption_report: {
    documentLabel: "Raw Material Consumption",
    documentNumberPrefix: "PR-MAT",
    reportTitle: "Raw Material Consumption",
    fallbackRecordPrefix: "MAT",
    identifierLabel: "Work Order",
    identifierValue: (row) => row?.workOrderNo || row?.id,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns:
      PRODUCTION_PRINT_COLUMNS.production_material_consumption_report,
  },

  production_material_batches_report: {
    documentLabel: "Material Batch (FIFO) Consumption",
    documentNumberPrefix: "PR-BATCH",
    reportTitle: "Material Batch (FIFO) Consumption",
    fallbackRecordPrefix: "BAT",
    identifierLabel: "Output No",
    identifierValue: (row) => row?.outputNo || row?.id,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PRODUCTION_PRINT_COLUMNS.production_material_batches_report,
  },

  production_extra_material_report: {
    documentLabel: "Extra Material Report",
    documentNumberPrefix: "PR-EXTRA",
    reportTitle: "Extra Material Report",
    fallbackRecordPrefix: "EXT",
    identifierLabel: "Work Order",
    identifierValue: (row) => row?.workOrderNo || row?.id,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PRODUCTION_PRINT_COLUMNS.production_extra_material_report,
  },

  production_labour_cost_report: {
    documentLabel: "Labour Cost Report",
    documentNumberPrefix: "PR-LAB",
    reportTitle: "Labour Cost Report",
    fallbackRecordPrefix: "LAB",
    identifierLabel: "Output No",
    identifierValue: (row) => row?.outputNo || row?.id,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PRODUCTION_PRINT_COLUMNS.production_labour_cost_report,
  },

  production_cost_analysis_report: {
    documentLabel: "Production Cost Analysis",
    documentNumberPrefix: "PR-COST",
    reportTitle: "Production Cost Analysis",
    fallbackRecordPrefix: "CST",
    identifierLabel: "Work Order",
    identifierValue: (row) => row?.workOrderNo || row?.id,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PRODUCTION_PRINT_COLUMNS.production_cost_analysis_report,
  },

  production_yield_loss_report: {
    documentLabel: "Yield, Wastage & By-products",
    documentNumberPrefix: "PR-YLD",
    reportTitle: "Yield, Wastage & By-products",
    fallbackRecordPrefix: "YLD",
    identifierLabel: "Work Order",
    identifierValue: (row) => row?.workOrderNo || row?.id,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PRODUCTION_PRINT_COLUMNS.production_yield_loss_report,
  },

  production_exceptions_report: {
    documentLabel: "Cancelled / Rejected / Reversed",
    documentNumberPrefix: "PR-EXC",
    reportTitle: "Cancelled / Rejected / Reversed",
    fallbackRecordPrefix: "EXC",
    identifierLabel: "Document",
    identifierValue: (row) => row?.documentNo || row?.id,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PRODUCTION_PRINT_COLUMNS.production_exceptions_report,
  },

  procurement_audit_requests_report: {
    documentLabel: "Request Fulfilment Audit",
    documentNumberPrefix: "PA-REQ",
    reportTitle: "Request Fulfilment Audit",
    fallbackRecordPrefix: "REQ",
    identifierLabel: "Request No",
    identifierValue: (row) => row?.requestNo || row?.requestItemId,
    orientation: "landscape",
    rowsPerPage: 8,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns:
      PROCUREMENT_AUDIT_PRINT_COLUMNS.procurement_audit_requests_report,
  },

  procurement_audit_trace_report: {
    documentLabel: "End-to-End Procurement Trace",
    documentNumberPrefix: "PA-TRACE",
    reportTitle: "End-to-End Procurement Trace",
    fallbackRecordPrefix: "TRC",
    identifierLabel: "PR No",
    identifierValue: (row) => row?.prNo || row?.prItemId,
    orientation: "landscape",
    rowsPerPage: 9,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns:
      PROCUREMENT_AUDIT_PRINT_COLUMNS.procurement_audit_trace_report,
  },

  procurement_audit_price_report: {
    documentLabel: "Price & Quantity Variance",
    documentNumberPrefix: "PA-PRICE",
    reportTitle: "Price & Quantity Variance",
    fallbackRecordPrefix: "PRC",
    identifierLabel: "PR No",
    identifierValue: (row) => row?.prNo || row?.prItemId,
    orientation: "landscape",
    rowsPerPage: 9,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns:
      PROCUREMENT_AUDIT_PRINT_COLUMNS.procurement_audit_price_report,
  },

  procurement_audit_cycle_time_report: {
    documentLabel: "Procurement Cycle Time",
    documentNumberPrefix: "PA-CYCLE",
    reportTitle: "Procurement Cycle Time",
    fallbackRecordPrefix: "CYC",
    identifierLabel: "PR No",
    identifierValue: (row) => row?.prNo || row?.prItemId,
    orientation: "landscape",
    rowsPerPage: 10,
    summaryRowLabel: "Average",
    printComponentKey: "genericSummaryPdf",
    printColumns:
      PROCUREMENT_AUDIT_PRINT_COLUMNS.procurement_audit_cycle_time_report,
  },

  procurement_audit_receiving_qc_report: {
    documentLabel: "Receiving & QC Audit",
    documentNumberPrefix: "PA-RCV",
    reportTitle: "Receiving & QC Audit",
    fallbackRecordPrefix: "RCV",
    identifierLabel: "GRN No",
    identifierValue: (row) => row?.grnNo || row?.grnItemId,
    orientation: "landscape",
    rowsPerPage: 9,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns:
      PROCUREMENT_AUDIT_PRINT_COLUMNS.procurement_audit_receiving_qc_report,
  },

  procurement_audit_exceptions_report: {
    documentLabel: "Audit Exceptions",
    documentNumberPrefix: "PA-EXC",
    reportTitle: "Audit Exceptions",
    fallbackRecordPrefix: "AEX",
    identifierLabel: "PR No",
    identifierValue: (row) => row?.prNo || row?.prItemId,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns:
      PROCUREMENT_AUDIT_PRINT_COLUMNS.procurement_audit_exceptions_report,
  },

  purchase_report_po_detail: {
    documentLabel: "PO Details (1st to Last)",
    documentNumberPrefix: "PO-DTL",
    reportTitle: "PO Details (1st to Last)",
    fallbackRecordPrefix: "PD",
    identifierLabel: "PO No",
    identifierValue: (row) => row?.poNo,
    orientation: "landscape",
    rowsPerPage: 8,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PURCHASE_ORDER_PRINT_COLUMNS.purchase_report_po_detail,
  },

  purchase_report_po_summary: {
    documentLabel: "Purchase Order Summary",
    documentNumberPrefix: "PO-SUM",
    reportTitle: "Purchase Order Summary",
    fallbackRecordPrefix: "PS",
    identifierLabel: "PO No",
    identifierValue: (row) => row?.poNo,
    orientation: "landscape",
    rowsPerPage: 10,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PURCHASE_ORDER_PRINT_COLUMNS.purchase_report_po_summary,
  },

  purchase_report_po_delivery: {
    documentLabel: "PO Delivery Schedule",
    documentNumberPrefix: "PO-DLV",
    reportTitle: "PO Delivery Schedule",
    fallbackRecordPrefix: "PL",
    identifierLabel: "PO No",
    identifierValue: (row) => row?.poNo,
    orientation: "landscape",
    rowsPerPage: 10,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PURCHASE_ORDER_PRINT_COLUMNS.purchase_report_po_delivery,
  },

  purchase_report_po_invoice: {
    documentLabel: "Invoice & 3-Way Match",
    documentNumberPrefix: "PO-INV",
    reportTitle: "Invoice & 3-Way Match",
    fallbackRecordPrefix: "PI",
    identifierLabel: "Invoice No",
    identifierValue: (row) => row?.invoiceNo || row?.poNo,
    orientation: "landscape",
    rowsPerPage: 10,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PURCHASE_ORDER_PRINT_COLUMNS.purchase_report_po_invoice,
  },

  purchase_report_po_exceptions: {
    documentLabel: "PO Exceptions",
    documentNumberPrefix: "PO-EXC",
    reportTitle: "PO Exceptions",
    fallbackRecordPrefix: "PE",
    identifierLabel: "PO No",
    identifierValue: (row) => row?.poNo,
    orientation: "landscape",
    rowsPerPage: 10,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PURCHASE_ORDER_PRINT_COLUMNS.purchase_report_po_exceptions,
  },

  purchase_report_by_product: {
    documentLabel: "Product Wise Purchase",
    documentNumberPrefix: "PUR-PRD",
    reportTitle: "Product Wise Purchase",
    fallbackRecordPrefix: "PP",
    identifierLabel: "Product",
    identifierValue: (row) => row?.productName,
    orientation: "landscape",
    rowsPerPage: 10,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PURCHASE_ORDER_PRINT_COLUMNS.purchase_report_by_product,
  },

  purchase_report_vendor_product: {
    documentLabel: "Vendor Price Comparison",
    documentNumberPrefix: "PUR-VPC",
    reportTitle: "Vendor Price Comparison",
    fallbackRecordPrefix: "PV",
    identifierLabel: "Product",
    identifierValue: (row) => row?.productName,
    orientation: "landscape",
    rowsPerPage: 10,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PURCHASE_ORDER_PRINT_COLUMNS.purchase_report_vendor_product,
  },

  purchase_report_history: {
    documentLabel: "Product Purchase History",
    documentNumberPrefix: "PUR-HIS",
    reportTitle: "Product Purchase History",
    fallbackRecordPrefix: "PH",
    identifierLabel: "Product",
    identifierValue: (row) => row?.productName,
    orientation: "landscape",
    rowsPerPage: 10,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PURCHASE_ORDER_PRINT_COLUMNS.purchase_report_history,
  },

  purchase_report_by_vendor: {
    documentLabel: "Vendor Wise Purchase",
    documentNumberPrefix: "PUR-VND",
    reportTitle: "Vendor Wise Purchase",
    fallbackRecordPrefix: "PR",
    identifierLabel: "Vendor",
    identifierValue: (row) => row?.vendorName,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PURCHASE_ORDER_PRINT_COLUMNS.purchase_report_by_vendor,
  },

  purchase_report_by_sector: {
    documentLabel: "Sector Wise Purchase",
    documentNumberPrefix: "PUR-SEC",
    reportTitle: "Sector Wise Purchase",
    fallbackRecordPrefix: "PX",
    identifierLabel: "Sector",
    identifierValue: (row) => row?.sectorName,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PURCHASE_ORDER_PRINT_COLUMNS.purchase_report_by_sector,
  },

  purchase_report_by_company: {
    documentLabel: "Company Wise Purchase",
    documentNumberPrefix: "PUR-CMP",
    reportTitle: "Company Wise Purchase",
    fallbackRecordPrefix: "PC",
    identifierLabel: "Company",
    identifierValue: (row) => row?.companyName || row?.companyId,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: PURCHASE_ORDER_PRINT_COLUMNS.purchase_report_by_company,
  },

  supplier_invoice_report_detail: {
    documentLabel: "Supplier Invoice Details",
    documentNumberPrefix: "SINV-DTL",
    reportTitle: "Supplier Invoice Details",
    fallbackRecordPrefix: "SD",
    identifierLabel: "Invoice No",
    identifierValue: (row) => row?.invoiceNo,
    orientation: "landscape",
    rowsPerPage: 10,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: SUPPLIER_INVOICE_PRINT_COLUMNS.supplier_invoice_report_detail,
  },

  supplier_invoice_report_payment: {
    documentLabel: "Paid Supplier Invoices",
    documentNumberPrefix: "SINV-PAID",
    reportTitle: "Paid Supplier Invoices",
    fallbackRecordPrefix: "SP",
    identifierLabel: "Invoice No",
    identifierValue: (row) => row?.invoiceNo,
    orientation: "landscape",
    rowsPerPage: 10,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns:
      SUPPLIER_INVOICE_PRINT_COLUMNS.supplier_invoice_report_payment,
  },

  supplier_invoice_report_payable: {
    documentLabel: "Supplier Payable (Outstanding)",
    documentNumberPrefix: "SINV-PAY",
    reportTitle: "Supplier Payable (Outstanding)",
    fallbackRecordPrefix: "SB",
    identifierLabel: "Invoice No",
    identifierValue: (row) => row?.invoiceNo,
    orientation: "landscape",
    rowsPerPage: 10,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns:
      SUPPLIER_INVOICE_PRINT_COLUMNS.supplier_invoice_report_payable,
  },

  supplier_invoice_report_aging: {
    documentLabel: "Supplier Payable Aging",
    documentNumberPrefix: "SINV-AGE",
    reportTitle: "Supplier Payable Aging",
    fallbackRecordPrefix: "SA",
    identifierLabel: "Vendor",
    identifierValue: (row) => row?.vendorName,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns: SUPPLIER_INVOICE_PRINT_COLUMNS.supplier_invoice_report_aging,
  },

  supplier_invoice_report_vendor_payable: {
    documentLabel: "Vendor Wise Payable",
    documentNumberPrefix: "SINV-VND",
    reportTitle: "Vendor Wise Payable",
    fallbackRecordPrefix: "SV",
    identifierLabel: "Vendor",
    identifierValue: (row) => row?.vendorName,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns:
      SUPPLIER_INVOICE_PRINT_COLUMNS.supplier_invoice_report_vendor_payable,
  },

  supplier_invoice_report_vendor_ledger: {
    documentLabel: "Vendor Ledger Summary (Company Wise)",
    documentNumberPrefix: "SINV-LDG",
    reportTitle: "Vendor Ledger Summary (Company Wise)",
    fallbackRecordPrefix: "SL",
    identifierLabel: "Vendor",
    identifierValue: (row) => row?.vendorName || row?.companyName,
    orientation: "landscape",
    rowsPerPage: 12,
    summaryRowLabel: "Total",
    printComponentKey: "genericSummaryPdf",
    printColumns:
      SUPPLIER_INVOICE_PRINT_COLUMNS.supplier_invoice_report_vendor_ledger,
  },

  vendor_scorecard_report: {
    documentLabel: "Vendor Scorecard Report",
    documentNumberPrefix: "VP-SCORE",
    reportTitle: "Vendor Scorecard Report",
    fallbackRecordPrefix: "VSC",
    identifierLabel: "Vendor",
    identifierValue: (row) => row?.vendorCode || row?.name || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Vendor Code",
        width: 1.2,
        value: (row) => row?.vendorCode || "-",
      },
      { label: "Name", width: 1.8, value: (row) => row?.name || "-" },
      {
        label: "Quality",
        width: 1.0,
        value: (row) => Number(row?.qualityScore ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Delivery",
        width: 1.0,
        value: (row) => Number(row?.deliveryScore ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Financial",
        width: 1.0,
        value: (row) => Number(row?.financialScore ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Overall Grade",
        width: 1.1,
        value: (row) => row?.overallGrade || "-",
      },
    ],
  },
  vendor_monthly_kpi_report: {
    documentLabel: "Monthly KPI Performance",
    documentNumberPrefix: "VP-KPI",
    reportTitle: "Monthly KPI Performance",
    fallbackRecordPrefix: "KPI",
    identifierLabel: "Vendor",
    identifierValue: (row) => row?.vendor || row?.id,
    orientation: "landscape",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      { label: "Month", width: 1.1, value: (row) => row?.kpiMonth ?? "-" },
      { label: "Vendor", width: 1.1, value: (row) => row?.vendor ?? "-" },
      { label: "PO", width: 1.1, value: (row) => row?.poCount ?? "-" },
      { label: "GRN", width: 1.1, value: (row) => row?.grnCount ?? "-" },
      {
        label: "On Time %",
        width: 1.1,
        value: (row) => row?.onTimeRate ?? "-",
      },
      {
        label: "QC Pass %",
        width: 1.1,
        value: (row) => row?.qcPassRate ?? "-",
      },
      { label: "Defect %", width: 1.1, value: (row) => row?.defectRate ?? "-" },
      { label: "Lead Days", width: 1.1, value: (row) => row?.leadDays ?? "-" },
      { label: "Score", width: 1.1, value: (row) => row?.overallScore ?? "-" },
    ],
  },
  vendor_contract_compliance_report: {
    documentLabel: "Contract & Compliance Report",
    documentNumberPrefix: "VP-CTR",
    reportTitle: "Contract & Compliance Report",
    fallbackRecordPrefix: "CTR",
    identifierLabel: "Contract",
    identifierValue: (row) => row?.contractId || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Contract ID",
        width: 1.1,
        value: (row) => row?.contractId ?? "-",
      },
      { label: "Vendor", width: 1.1, value: (row) => row?.vendor ?? "-" },
      { label: "Start", width: 1.1, value: (row) => row?.startDate ?? "-" },
      { label: "End", width: 1.1, value: (row) => row?.endDate ?? "-" },
      { label: "Status", width: 1.1, value: (row) => row?.status ?? "-" },
      {
        label: "SLA Fulfillment",
        width: 1.1,
        value: (row) => row?.slaFulfillment ?? "-",
      },
      { label: "Risk", width: 1.1, value: (row) => row?.riskLevel ?? "-" },
    ],
  },
  vendor_comparison_report: {
    documentLabel: "Vendor Comparison Report",
    documentNumberPrefix: "VP-CMP",
    reportTitle: "Vendor Comparison Report",
    fallbackRecordPrefix: "CMP",
    identifierLabel: "Vendor",
    identifierValue: (row) => row?.vendorProfile || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Vendor",
        width: 1.1,
        value: (row) => row?.vendorProfile ?? "-",
      },
      { label: "Product", width: 1.1, value: (row) => row?.productName ?? "-" },
      {
        label: "Unit Price",
        width: 1.1,
        value: (row) => row?.unitQuotedPrice ?? "-",
      },
      { label: "Lead Days", width: 1.1, value: (row) => row?.leadTime ?? "-" },
      {
        label: "Capability",
        width: 1.1,
        value: (row) => row?.capabilityTier ?? "-",
      },
    ],
  },
  vendor_delivery_performance_report: {
    documentLabel: "Product Delivery Performance",
    documentNumberPrefix: "VP-DEL",
    reportTitle: "Product Delivery Performance",
    fallbackRecordPrefix: "DEL",
    identifierLabel: "GRN",
    identifierValue: (row) => row?.grnCode || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      { label: "GRN", width: 1.3, value: (row) => row?.grnCode || "-" },
      { label: "PO Ref", width: 1.3, value: (row) => row?.poReference || "-" },
      {
        label: "Target Delivery",
        width: 1.3,
        value: (row) => row?.targetDelivery || "-",
      },
      {
        label: "Actual Delivery",
        width: 1.3,
        value: (row) => row?.actualDelivery || "-",
      },
      {
        label: "Delay Days",
        width: 1.0,
        value: (row) =>
          row?.delayDays == null ? "-" : Number(row.delayDays).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Timing Status",
        width: 0.9,
        value: (row) => row?.otifStatus || "-",
      },
    ],
  },
  vendor_response_analysis_report: {
    documentLabel: "Vendor Response Analysis",
    documentNumberPrefix: "VP-RESP",
    reportTitle: "Vendor Response Analysis",
    fallbackRecordPrefix: "VRA",
    identifierLabel: "Vendor",
    identifierValue: (row) => row?.vendorCode || row?.name || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Vendor Code",
        width: 1.1,
        value: (row) => row?.vendorCode ?? "-",
      },
      { label: "Name", width: 1.1, value: (row) => row?.name ?? "-" },
      {
        label: "Invited",
        width: 1.1,
        value: (row) => row?.invitedCount ?? "-",
      },
      {
        label: "Responded",
        width: 1.1,
        value: (row) => row?.respondedCount ?? "-",
      },
      {
        label: "Pending",
        width: 1.1,
        value: (row) => row?.pendingCount ?? "-",
      },
      {
        label: "Response %",
        width: 1.1,
        value: (row) => row?.responseRate ?? "-",
      },
    ],
  },
  vendor_rfq_summary_report: {
    documentLabel: "RFQ Summary Report",
    documentNumberPrefix: "VP-RFQ",
    reportTitle: "RFQ Summary Report",
    fallbackRecordPrefix: "RFQ",
    identifierLabel: "RFQ",
    identifierValue: (row) => row?.rfqCode || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      { label: "RFQ Code", width: 1.3, value: (row) => row?.rfqCode || "-" },
      {
        label: "Items",
        width: 0.9,
        value: (row) => Number(row?.itemsCount ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Bids",
        width: 0.9,
        value: (row) => Number(row?.bidsReceived ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Lowest Bid",
        width: 1.2,
        value: (row) =>
          row?.lowestBid == null ? "-" : Number(row.lowestBid).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Est. Saving",
        width: 1.2,
        value: (row) =>
          row?.estimatedSaving == null
            ? "-"
            : Number(row.estimatedSaving).toLocaleString(),
        align: "flex-end",
      },
      { label: "Status", width: 1.1, value: (row) => row?.status || "-" },
    ],
  },

  inventory_stock_accuracy_report: {
    documentLabel: "Stock Accuracy Report",
    documentNumberPrefix: "INV-ACC",
    reportTitle: "Stock Accuracy Report",
    fallbackRecordPrefix: "SAC",
    identifierLabel: "Product",
    identifierValue: (row) => row?.productDescription || row?.id,
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Product",
        width: 2.0,
        value: (row) => row?.productDescription || "-",
      },
      { label: "UOM", width: 0.8, value: (row) => row?.uom || "-" },
      {
        label: "System Qty",
        width: 1.1,
        value: (row) => Number(row?.systemQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Counted Qty",
        width: 1.1,
        value: (row) => Number(row?.countedQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Variance Qty",
        width: 1.1,
        value: (row) => Number(row?.varianceQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Variance Value",
        width: 1.2,
        value: (row) => Number(row?.varianceValue ?? 0).toLocaleString(),
        align: "flex-end",
      },
      { label: "Status", width: 1.1, value: (row) => row?.status || "-" },
    ],
  },
  inventory_stock_aging_report: {
    documentLabel: "Stock Aging Report",
    documentNumberPrefix: "INV-AGE",
    reportTitle: "Stock Aging Report",
    fallbackRecordPrefix: "AGE",
    identifierLabel: "Product",
    identifierValue: (row) => row?.productName || row?.id,
    orientation: "portrait",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      { label: "Product", width: 1.8, value: (row) => row?.productName || "-" },
      { label: "Category", width: 1.2, value: (row) => row?.category || "-" },
      {
        label: "Current Stock",
        width: 1.1,
        value: (row) => Number(row?.currentStock ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "0-30",
        width: 0.9,
        value: (row) => Number(row?.bucket_0_30 ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "31-60",
        width: 0.9,
        value: (row) => Number(row?.bucket_31_60 ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "61-90",
        width: 0.9,
        value: (row) => Number(row?.bucket_61_90 ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "90+",
        width: 0.9,
        value: (row) => Number(row?.bucket_90_plus ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Valuation",
        width: 1.1,
        value: (row) => Number(row?.valuation ?? 0).toLocaleString(),
        align: "flex-end",
      },
    ],
  },
  inventory_abc_analysis_report: {
    documentLabel: "ABC Analysis Report",
    documentNumberPrefix: "INV-ABC",
    reportTitle: "ABC Analysis Report",
    fallbackRecordPrefix: "ABC",
    identifierLabel: "Product",
    identifierValue: (row) =>
      row?.productId || row?.productDescription || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Product",
        width: 2.0,
        value: (row) => row?.productId || row?.productDescription || "-",
      },
      {
        label: "System Value",
        width: 1.3,
        value: (row) => Number(row?.systemValue ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "ABC Class",
        width: 1.0,
        value: (row) => row?.abcClassification || "-",
      },
      { label: "Status", width: 1.1, value: (row) => row?.status || "-" },
    ],
  },
  inventory_vendor_performance_report: {
    documentLabel: "Vendor Performance Report",
    documentNumberPrefix: "INV-VP",
    reportTitle: "Inventory Vendor Performance",
    fallbackRecordPrefix: "IVP",
    identifierLabel: "Vendor",
    identifierValue: (row) => row?.vendorName || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      { label: "Vendor", width: 2.0, value: (row) => row?.vendorName || "-" },
      {
        label: "Deliveries",
        width: 1.1,
        value: (row) => Number(row?.deliveryCount ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "On-Time %",
        width: 1.1,
        value: (row) => `${Number(row?.onTimePercent ?? 0).toLocaleString()}%`,
        align: "flex-end",
      },
      {
        label: "Quality Score",
        width: 1.2,
        value: (row) => Number(row?.qualityScore ?? 0).toLocaleString(),
        align: "flex-end",
      },
    ],
  },
  inventory_transfers_report: {
    documentLabel: "Stock Transfer Report",
    documentNumberPrefix: "INV-TR",
    reportTitle: "Stock Transfer Report",
    fallbackRecordPrefix: "TR",
    identifierLabel: "Ref No",
    identifierValue: (row) => row?.refNo || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      { label: "Ref No", width: 1.1, value: (row) => row?.refNo || "-" },
      { label: "Product", width: 1.8, value: (row) => row?.product || "-" },
      { label: "Category", width: 1.3, value: (row) => row?.category || "-" },
      { label: "From", width: 1.2, value: (row) => row?.fromLocation || "-" },
      { label: "To", width: 1.2, value: (row) => row?.toLocation || "-" },
      {
        label: "Qty",
        width: 1.0,
        value: (row) =>
          `${Number(row?.quantity ?? 0).toLocaleString()} ${row?.uom && row.uom !== "-" ? row.uom : ""}`.trim(),
        align: "flex-end",
      },
      { label: "Date", width: 1.1, value: (row) => row?.transferDate || "-" },
      { label: "Status", width: 1.0, value: (row) => row?.status || "-" },
    ],
  },
  inventory_turnover_report: {
    documentLabel: "Inventory Turnover Report",
    documentNumberPrefix: "INV-TO",
    reportTitle: "Inventory Turnover Report",
    fallbackRecordPrefix: "ITO",
    identifierLabel: "Product",
    identifierValue: (row) => row?.productReference || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Product",
        width: 1.8,
        value: (row) => row?.productReference || "-",
      },
      {
        label: "Opening",
        width: 1.0,
        value: (row) => Number(row?.openingQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Closing",
        width: 1.0,
        value: (row) => Number(row?.closingQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Consumed",
        width: 1.0,
        value: (row) => Number(row?.consumedQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Turnover",
        width: 1.0,
        value: (row) => Number(row?.turnoverRatio ?? 0).toLocaleString(),
        align: "flex-end",
      },
      { label: "Status", width: 1.0, value: (row) => row?.status || "-" },
    ],
  },
  inventory_expiry_reorder_report: {
    documentLabel: "Expiry & Reorder Report",
    documentNumberPrefix: "INV-EXP",
    reportTitle: "Expiry & Reorder Report",
    fallbackRecordPrefix: "EXP",
    identifierLabel: "Product",
    identifierValue: (row) => row?.productDescription || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Product",
        width: 1.8,
        value: (row) => row?.productDescription || "-",
      },
      { label: "Batch", width: 1.1, value: (row) => row?.batchNo || "-" },
      { label: "Expiry", width: 1.1, value: (row) => row?.expiryDate || "-" },
      {
        label: "Available",
        width: 1.1,
        value: (row) => Number(row?.availableQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Reorder Level",
        width: 1.2,
        value: (row) => Number(row?.reorderLevel ?? 0).toLocaleString(),
        align: "flex-end",
      },
      { label: "Status", width: 1.0, value: (row) => row?.status || "-" },
    ],
  },
  inventory_issue_return_report: {
    documentLabel: "Stock Issue & Return Report",
    documentNumberPrefix: "INV-ISS",
    reportTitle: "Stock Issue & Return Report",
    fallbackRecordPrefix: "ISS",
    identifierLabel: "Reference",
    identifierValue: (row) => row?.referenceCode || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Reference",
        width: 1.1,
        value: (row) => row?.referenceCode || "-",
      },
      { label: "Sector", width: 1.1, value: (row) => row?.sector || "-" },
      { label: "Type", width: 0.9, value: (row) => row?.issueType || "-" },
      {
        label: "Issued To",
        width: 1.3,
        value: (row) => row?.issueTarget || "-",
      },
      { label: "Items", width: 2.2, value: (row) => row?.itemsSummary || "-" },
      {
        label: "Issued",
        width: 0.8,
        value: (row) => Number(row?.quantityIssued ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Returned",
        width: 0.8,
        value: (row) => Number(row?.returnedQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      { label: "Date", width: 1.0, value: (row) => row?.date || "-" },
      { label: "Status", width: 0.9, value: (row) => row?.status || "-" },
    ],
  },
  inventory_valuation_report: {
    documentLabel: "Stock Valuation Report",
    documentNumberPrefix: "INV-VAL",
    reportTitle: "Stock Valuation Report",
    fallbackRecordPrefix: "VAL",
    identifierLabel: "Product",
    identifierValue: (row) => row?.productReference || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      {
        label: "Product",
        width: 1.8,
        value: (row) => row?.productReference || "-",
      },
      {
        label: "Available",
        width: 1.1,
        value: (row) => Number(row?.availableStock ?? 0).toLocaleString(),
        align: "flex-end",
      },
      { label: "UOM", width: 0.8, value: (row) => row?.uom || "-" },
      {
        label: "Unit Cost",
        width: 1.1,
        value: (row) => Number(row?.unitValuationCost ?? 0).toLocaleString(),
        align: "flex-end",
      },
      {
        label: "Total Value",
        width: 1.2,
        value: (row) => Number(row?.totalAssetValue ?? 0).toLocaleString(),
        align: "flex-end",
      },
      { label: "Status", width: 1.0, value: (row) => row?.status || "-" },
    ],
  },
  inventory_quarantine_report: {
    documentLabel: "Recheck Stock Report",
    documentNumberPrefix: "INV-QUA",
    reportTitle: "Recheck Stock Report",
    fallbackRecordPrefix: "QUA",
    identifierLabel: "Entry",
    identifierValue: (row) => row?.entryId || row?.id,
    orientation: "portrait",
    rowsPerPage: 14,
    printComponentKey: "genericSummaryPdf",
    printColumns: [
      { label: "Entry ID", width: 1.2, value: (row) => row?.entryId || "-" },
      { label: "Product", width: 1.7, value: (row) => row?.productRef || "-" },
      {
        label: "Qty",
        width: 1.0,
        value: (row) => Number(row?.quarantineQty ?? 0).toLocaleString(),
        align: "flex-end",
      },
      { label: "Reason", width: 1.5, value: (row) => row?.reason || "-" },
      {
        label: "Inspection",
        width: 1.2,
        value: (row) => row?.inspectionStatus || "-",
      },
      { label: "Date", width: 1.1, value: (row) => row?.date || "-" },
    ],
  },

  inventory_serial_summary_report: {
    documentLabel: "Serial Number Register",
    documentNumberPrefix: "SERIAL-REGISTER",
    reportTitle: "Serial Number Register",
    fallbackRecordPrefix: "SRL",
    identifierLabel: "Register Code",
    orientation: "landscape",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    // Same columns, same order as the Serial numbers table on screen.
    printColumns: [
      {
        label: "Sl. No.",
        visibilityLabels: ["Sl. No."],
        alwaysVisible: true,
        width: 0.5,
        value: (_row, index) => index + 1,
      },
      {
        label: "Serial No",
        visibilityLabels: ["Serial No", "Serial number"],
        width: 1.4,
        value: (row) =>
          row?.barcode_no
            ? `${row?.serial_no || "-"} (${row.barcode_no})`
            : row?.serial_no || "-",
      },
      {
        label: "Product",
        visibilityLabels: ["Product"],
        width: 1.8,
        value: (row) =>
          row?.product_name || `Product #${row?.productId || "-"}`,
      },
      {
        label: "Sector",
        visibilityLabels: ["Sector"],
        width: 1.1,
        value: (row) => row?.sector_name || "-",
      },
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => titleCaseLabel(row?.status) || "-",
      },
      {
        label: "Held By",
        visibilityLabels: ["Held By", "Held by"],
        width: 1.5,
        value: (row) => {
          const holder = formatSerialHolder(row?.holder_name, row?.holderType);
          const quarantine =
            row?.status === "quarantine" && row?.current_quarantine_no
              ? `Quarantine ${row.current_quarantine_no}`
              : "";
          return [holder, quarantine].filter(Boolean).join(" | ") || "-";
        },
      },
      {
        label: "Batch",
        visibilityLabels: ["Batch"],
        width: 0.9,
        value: (row) => row?.batchId || "-",
      },
      {
        label: "Warranty",
        visibilityLabels: ["Warranty"],
        width: 1,
        value: (row) => formatSerialPrintDate(row?.expiry_date),
      },
    ],
  },

  inventory_serial_transaction_summary_report: {
    documentLabel: "Serial Transaction Ledger",
    documentNumberPrefix: "SERIAL-TXN-LEDGER",
    reportTitle: "Serial Transaction Ledger",
    fallbackRecordPrefix: "STX",
    identifierLabel: "Ledger Code",
    orientation: "landscape",
    rowsPerPage: 12,
    printComponentKey: "genericSummaryPdf",
    // Same columns, same order as the Serial transaction ledger table on screen.
    printColumns: [
      {
        label: "Sl. No.",
        visibilityLabels: ["Sl. No."],
        alwaysVisible: true,
        width: 0.5,
        value: (_row, index) => index + 1,
      },
      {
        label: "Date",
        visibilityLabels: ["Date"],
        width: 1.2,
        value: (row) => formatSerialPrintDate(row?.transactionDate, true),
      },
      {
        label: "Transaction",
        visibilityLabels: ["Transaction"],
        width: 1.2,
        value: (row) =>
          row?.transactionTypeLabel ||
          titleCaseLabel(row?.transactionType) ||
          "-",
      },
      {
        label: "Serial No",
        visibilityLabels: ["Serial No"],
        width: 1.3,
        value: (row) =>
          row?.serial_no || row?.serialNo || row?.serial?.serial_no || "-",
      },
      {
        label: "Product",
        visibilityLabels: ["Product"],
        width: 1.6,
        value: (row) =>
          row?.product_name ||
          row?.productName ||
          row?.product?.productName ||
          `Product #${row?.productId || "-"}`,
      },
      {
        label: "Reference",
        visibilityLabels: ["Reference"],
        width: 1.4,
        value: (row) =>
          row?.reference_no ||
          row?.referenceNo ||
          (row?.referenceId
            ? `${row?.referenceTypeLabel || titleCaseLabel(row?.referenceType)} #${row.referenceId}`
            : "-"),
      },
      {
        label: "From",
        visibilityLabels: ["From"],
        width: 1.3,
        value: (row) => {
          const sector =
            row?.from_sector_name ||
            row?.fromSectorName ||
            row?.fromSector?.name ||
            "-";
          const holder = formatSerialHolder(
            row?.from_holder_name || row?.fromHolderName,
            row?.fromHolderType,
          );
          return holder ? `${sector} | ${holder}` : sector;
        },
      },
      {
        label: "To",
        visibilityLabels: ["To"],
        width: 1.3,
        value: (row) => {
          const sector =
            row?.to_sector_name ||
            row?.toSectorName ||
            row?.toSector?.name ||
            "-";
          const holder = formatSerialHolder(
            row?.to_holder_name || row?.toHolderName,
            row?.display_to_holder_type || row?.toHolderType,
          );
          return holder ? `${sector} | ${holder}` : sector;
        },
      },
      {
        label: "Status",
        visibilityLabels: ["Status"],
        width: 0.9,
        value: (row) => titleCaseLabel(row?.status || "completed"),
      },
      {
        label: "Remarks",
        visibilityLabels: ["Remarks"],
        width: 1.3,
        value: (row) => row?.remarks || "-",
      },
    ],
  },
});

function deepClonePrintableRows(rows = []) {
  const source = rows || [];

  if (typeof structuredClone === "function") {
    try {
      return structuredClone(source);
    } catch {
      // Fall through to JSON clone for non-cloneable values.
    }
  }

  return JSON.parse(JSON.stringify(source));
}

function slimPrintableRows(rows = [], { keepRows = false } = {}) {
  return (rows || []).map((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      return row;
    }

    const {
      rows: nestedRows,
      sectorMap,
      batchSet,
      expiredBatchSet,
      conditions,
      ...rest
    } = row;

    const next = { ...rest };

    if (keepRows && Array.isArray(nestedRows)) {
      next.rows = slimPrintableRows(nestedRows, { keepRows });
    }

    if (conditions instanceof Set) {
      next.conditions = Array.from(conditions);
    } else if (Array.isArray(conditions)) {
      next.conditions = conditions;
    }

    return normalizeRowImages(next);
  });
}

function getValueByPath(record = {}, path = "") {
  return String(path || "")
    .split(".")
    .filter(Boolean)
    .reduce((value, key) => (value == null ? value : value[key]), record);
}

function deriveCompanyId(rows = []) {
  const companyIds = Array.from(
    new Set((rows || []).map((row) => row?.companyId).filter(Boolean)),
  );
  return companyIds.length === 1 ? companyIds[0] : null;
}

function formatSupplierInvoiceBalanceValue(row = {}) {
  const balanceAmount = Number(row?.balanceAmount ?? 0);
  const paidAmount = Number(
    row?.paidAmount ??
      row?.totalPaidAmount ??
      Number(row?.totalAmount ?? 0) - balanceAmount,
  );
  const isFullyPaid = String(row?.status || "").toLowerCase() === "fully_paid";
  const isZeroBalance = Number.isFinite(balanceAmount)
    ? Math.abs(balanceAmount) < 0.000001
    : false;

  if (isFullyPaid && isZeroBalance) {
    return `${paidAmount.toLocaleString()} (Paid)`;
  }

  return `${balanceAmount.toLocaleString()}`;
}

const PRINT_TIMESTAMP_COLUMN_KEYS = new Set([
  "current_stock_summary_report",
  "sector_stock_summary_report",
  "stock_insights_summary_report",
  "stock_ledger_summary_report",
  "stock_valuation_summary_report",
  "stock_reservations_summary_report",
  "user_stock_summary_report",
  "vehicle_stock_summary_report",
  "rfq_summary_report",
  "qc_failed_item_summary_report",
  "putaway_summary_report",
  "warranty_summary_report",
  "warranty_claim_summary_report",
]);

const PRINT_UPDATED_ONLY_KEYS = new Set(["stock_alerts_summary_report"]);

export function getDocumentPrintConfig(documentType = "") {
  const key = String(documentType || "")
    .trim()
    .toLowerCase();
  const config = documentPrintRegistry[key] || null;

  if (!config || !Array.isArray(config.printColumns)) {
    return config;
  }

  const timestampColumns = PRINT_TIMESTAMP_COLUMN_KEYS.has(key)
    ? printTimestampColumns()
    : PRINT_UPDATED_ONLY_KEYS.has(key)
      ? printTimestampColumns({ created: false })
      : null;

  if (!timestampColumns) {
    return config;
  }

  return {
    ...config,
    printColumns: [...config.printColumns, ...timestampColumns],
  };
}

export function getDocumentPrintComponent(documentType = "") {
  const config = getDocumentPrintConfig(documentType);
  return config?.printComponentKey || config?.singlePrintComponentKey || null;
}

export function resolveRecordIdentifier(documentType, record = {}) {
  const config = getDocumentPrintConfig(documentType);
  const configuredValue =
    typeof config?.identifierValue === "function"
      ? config.identifierValue(record)
      : typeof config?.identifierValue === "string"
        ? getValueByPath(record, config.identifierValue)
        : "";
  const rawValue =
    configuredValue ||
    record?.code ||
    record?.transferNo ||
    record?.vendorCode ||
    record?.invoiceNo ||
    record?.voucherNo ||
    record?.productId ||
    record?.dealerCode ||
    record?.shortName ||
    record?.serialNo ||
    record?.batchNo ||
    record?.documentNumber ||
    "";

  if (rawValue) {
    return String(rawValue).trim().toUpperCase();
  }

  const fallbackPrefix = config?.fallbackRecordPrefix || "DOC";
  return buildPrefixedIdentifier(fallbackPrefix, record?.id || "PREVIEW");
}

export function buildSummaryPrintPayload(
  documentType,
  records = [],
  {
    visibleColumnLabels = [],
    searchCriteria = {},
    preparedBy, // Dynamic: from props or user context
    submittedBy, // Dynamic: from props or user context
    approvedBy, // Dynamic: from props or user context
    expandedRowIds = [], // Dynamic: ids of rows expanded on screen at print time (e.g. current stock)
    orientation, // Dynamic: "portrait" | "landscape" override for this print (e.g. current stock)
    withDetails, // Dynamic: include nested detail rows for all parent rows
    summaryStatsPosition,
    summaryCards, // Dynamic: header cards supplied by the caller (e.g. stock insights category metrics)
  } = {},
) {
  const config = getDocumentPrintConfig(documentType);
  const rows = slimPrintableRows(deepClonePrintableRows(records), {
    keepRows: Boolean(withDetails),
  });

  return {
    documentType,
    documentLabel: config?.documentLabel || "Document Summary Report",
    documentNumberPrefix: config?.documentNumberPrefix || "SCM-SUMMARY",
    companyId: deriveCompanyId(rows),
    // Pass dynamic signature info to printRecord
    createdBy: preparedBy,
    submittedBy: submittedBy,
    approvedBy: approvedBy,
    snapshot: {
      reportTitle:
        config?.reportTitle || config?.documentLabel || "Summary Report",
      generatedDate: dayjs().format("YYYY-MM-DD"),
      rowCount: rows.length,
      visibleColumnLabels,
      rows,
      searchParams: searchCriteria || {},
      expandedRowIds: (expandedRowIds || []).map((id) => String(id)),
      orientation:
        orientation === "portrait"
          ? "portrait"
          : orientation === "landscape"
            ? "landscape"
            : undefined,
      withDetails: Boolean(withDetails),
      summaryStatsPosition:
        summaryStatsPosition || config?.summaryStatsPosition,
      summaryCards:
        Array.isArray(summaryCards) && summaryCards.length
          ? summaryCards.map((card) => ({
              label: card?.label ?? "",
              value: card?.value ?? "",
            }))
          : undefined,
    },
    meta: {
      source: documentType,
      sourceIds: rows.map((row) => row?.id).filter(Boolean),
    },
  };
}

function normalizePrintableRecord(record, documentType) {
  const signatureKeys = ["creator", "submitter", "approver"];

  const originalSignatures = {};

  if (documentType === "purchase_order_summary_report") {
    signatureKeys.forEach((key) => {
      if (record?.[key]) {
        originalSignatures[key] = {
          signature: record[key].signature ?? null,
          signaturePng: record[key].signaturePng ?? null,
        };
      }
    });
  }

  const normalized = normalizeRowImages(record);

  if (documentType !== "purchase_order_summary_report") {
    return normalized;
  }

  signatureKeys.forEach((key) => {
    if (normalized?.[key] && originalSignatures[key]) {
      normalized[key] = {
        ...normalized[key],
        ...originalSignatures[key],
      };
    }
  });

  return normalized;
}

export function buildSingleRecordPreviewPayload(
  documentType,
  record = {},
  { visibleColumnLabels = [], viewMode, orientation, withDetails } = {},
) {
  const config = getDocumentPrintConfig(documentType);
  // const rows = deepClonePrintableRows([record]).map(normalizeRowImages);
  const rows = deepClonePrintableRows([record]).map((row) =>
    normalizePrintableRecord(row, documentType),
  );
  const verificationCode = resolveRecordIdentifier(documentType, rows[0] || {});

  return {
    documentType,
    documentLabel: config?.documentLabel || "Document Summary Report",
    documentNumber: verificationCode,
    verificationCode,
    companyId: deriveCompanyId(rows),
    snapshot: {
      reportTitle:
        config?.reportTitle || config?.documentLabel || "Summary Report",
      generatedDate: dayjs().format("YYYY-MM-DD"),
      rowCount: rows.length,
      visibleColumnLabels,
      rows,
      // Dynamic single-print layout for stock (product / sector / both)
      viewMode: viewMode || undefined,
      orientation:
        orientation === "portrait"
          ? "portrait"
          : orientation === "landscape"
            ? "landscape"
            : undefined,
      withDetails: Boolean(withDetails),
    },
    meta: {
      source: documentType,
      sourceRecordId: rows[0]?.id || null,
      transient: true,
      rowPreview: true,
    },
  };
}

export default documentPrintRegistry;
