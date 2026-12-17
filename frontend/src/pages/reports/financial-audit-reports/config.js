export const FINANCIAL_AUDIT_CATEGORIES = [
  { label: "AP Aging & Liabilities", value: "ap_aging" },
  { label: "Workflow Approvals", value: "workflow_approvals" },
  { label: "Invoice & Payments", value: "invoice_payments" },
  { label: "Purchase Cost & Price", value: "purchase_cost" },
  { label: "3-Way Match Validation", value: "three_way_match" },
  { label: "Debit & Credit Notes", value: "debit_credit_notes" },
  { label: "Spending Analysis", value: "spending_analysis" },
];

export const FINANCIAL_AUDIT_REPORT_CONFIG = {
  ap_aging: {
    title: "Accounts Payable Aging & Liabilities",
    description: "Outstanding payables aged by due date buckets per vendor.",
    documentType: "financial_audit_ap_aging_report",
    required: ["companyId"],
    fields: [
      { key: "companyId", label: "Company", type: "company", required: true },
      { key: "vendorId", label: "Vendor", type: "vendor" },
      { key: "asOfDate", label: "As-of Date", type: "date" },
    ],
  },
  workflow_approvals: {
    title: "Workflow Approval Performance",
    description: "Pending and historical approval queue by document type.",
    documentType: "financial_audit_workflow_approvals_report",
    required: ["companyId", "fromDate", "toDate"],
    fields: [
      { key: "companyId", label: "Company", type: "company", required: true },
      { key: "fromDate", label: "From Date", type: "date", required: true },
      { key: "toDate", label: "To Date", type: "date", required: true },
      {
        key: "documentType",
        label: "Document Type",
        type: "select",
        options: [
          { value: "purchase_order", label: "Purchase Order" },
          { value: "purchase_requisition", label: "Purchase Requisition" },
          { value: "product_request", label: "Product Request" },
          { value: "grn", label: "GRN" },
        ],
      },
      {
        key: "status",
        label: "Status",
        type: "select",
        options: [
          { value: "pending", label: "Pending" },
          { value: "approved", label: "Approved" },
          { value: "rejected", label: "Rejected" },
        ],
      },
    ],
  },
  invoice_payments: {
    title: "Invoice Summary & Payment Report",
    description: "Supplier invoices with paid and outstanding balances.",
    documentType: "financial_audit_invoice_payments_report",
    required: ["companyId", "fromDate", "toDate"],
    fields: [
      { key: "companyId", label: "Company", type: "company", required: true },
      { key: "vendorId", label: "Vendor", type: "vendor" },
      { key: "fromDate", label: "From Date", type: "date", required: true },
      { key: "toDate", label: "To Date", type: "date", required: true },
      {
        key: "status",
        label: "Status",
        type: "select",
        options: [
          { value: "approved", label: "Approved" },
          { value: "partially_paid", label: "Partially Paid" },
          { value: "fully_paid", label: "Fully Paid" },
          { value: "scheduled_for_payment", label: "Scheduled for Payment" },
          { value: "disputed", label: "Disputed" },
        ],
      },
    ],
  },
  purchase_cost: {
    title: "Purchase Cost & Price Analysis",
    description: "Average procurement cost vs prior-period benchmark by product.",
    documentType: "financial_audit_purchase_cost_report",
    required: ["companyId", "fromDate", "toDate"],
    fields: [
      { key: "companyId", label: "Company", type: "company", required: true },
      { key: "productId", label: "Product", type: "product" },
      { key: "vendorId", label: "Vendor", type: "vendor" },
      { key: "fromDate", label: "From Date", type: "date", required: true },
      { key: "toDate", label: "To Date", type: "date", required: true },
    ],
  },
  three_way_match: {
    title: "3-Way Match Verification",
    description: "PO, GRN, and invoice match status with variance actions.",
    documentType: "financial_audit_three_way_match_report",
    required: ["companyId", "fromDate", "toDate"],
    fields: [
      { key: "companyId", label: "Company", type: "company", required: true },
      { key: "vendorId", label: "Vendor", type: "vendor" },
      { key: "fromDate", label: "From Date", type: "date", required: true },
      { key: "toDate", label: "To Date", type: "date", required: true },
      {
        key: "status",
        label: "Match Status",
        type: "select",
        options: [
          { value: "matched", label: "Matched" },
          { value: "discrepancy", label: "Discrepancy" },
          { value: "exception_approved", label: "Exception Approved" },
          { value: "pending", label: "Pending" },
        ],
      },
    ],
  },
  debit_credit_notes: {
    title: "Debit & Credit Note Report",
    description: "Unified debit and credit note audit trail.",
    documentType: "financial_audit_debit_credit_notes_report",
    required: ["companyId"],
    fields: [
      { key: "companyId", label: "Company", type: "company", required: true },
      { key: "vendorId", label: "Vendor", type: "vendor" },
      { key: "fromDate", label: "From Date", type: "date" },
      { key: "toDate", label: "To Date", type: "date" },
      {
        key: "noteType",
        label: "Note Type",
        type: "select",
        options: [
          { value: "all", label: "All" },
          { value: "credit", label: "Credit" },
          { value: "debit", label: "Debit" },
        ],
      },
    ],
  },
  spending_analysis: {
    title: "Corporate Spending Analysis",
    description: "Project budget consumption by sector (cost center).",
    documentType: "financial_audit_spending_analysis_report",
    required: ["companyId", "fromDate", "toDate"],
    fields: [
      { key: "companyId", label: "Company", type: "company", required: true },
      { key: "sectorId", label: "Sector", type: "sector" },
      { key: "fromDate", label: "From Date", type: "date", required: true },
      { key: "toDate", label: "To Date", type: "date", required: true },
    ],
  },
};

export function emptyFiltersForTab(tab) {
  const config = FINANCIAL_AUDIT_REPORT_CONFIG[tab];
  if (!config) return {};
  return config.fields.reduce((acc, field) => {
    acc[field.key] = field.key === "noteType" ? "all" : "";
    return acc;
  }, {});
}
