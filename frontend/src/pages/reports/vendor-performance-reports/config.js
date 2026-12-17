export const VENDOR_PERFORMANCE_CATEGORIES = [
  { label: "Vendor Scorecard", value: "vendor_scorecard" },
  { label: "Monthly KPI", value: "monthly_kpi" },
  { label: "Contract & Compliance", value: "contract_compliance" },
  { label: "Vendor Comparison", value: "vendor_comparison" },
  { label: "Delivery Performance", value: "delivery_performance" },
  { label: "Response Analysis", value: "response_analysis" },
  { label: "RFQ Summary", value: "rfq_summary" },
];

export const VENDOR_PERFORMANCE_REPORT_CONFIG = {
  vendor_scorecard: {
    title: "Vendor Scorecard Report",
    description: "Quality, delivery, and financial scores by vendor.",
    documentType: "vendor_scorecard_report",
    // required: ["companyId"],
    fields: [
      { key: "companyId", label: "Company", type: "company" },
      { key: "vendorId", label: "Vendor", type: "vendor" },
      { key: "fromDate", label: "From Date", type: "date" },
      { key: "toDate", label: "To Date", type: "date" },
      {
        key: "grade",
        label: "Grade",
        type: "select",
        options: [
          { value: "A", label: "Class A (90+)" },
          { value: "B", label: "Class B (75-89)" },
          { value: "C", label: "Class C (60-74)" },
          { value: "D", label: "Class D (below 60)" },
        ],
      },
    ],
  },
  monthly_kpi: {
    title: "Monthly KPI Performance",
    documentType: "vendor_monthly_kpi_report",
    required: ["fromDate", "toDate"],
    fields: [
      { key: "companyId", label: "Company", type: "company" },
      { key: "vendorId", label: "Vendor", type: "vendor" },
      { key: "fromDate", label: "From Date", type: "date", required: true },
      { key: "toDate", label: "To Date", type: "date", required: true },
      {
        key: "performance",
        label: "Performance",
        type: "select",
        options: [
          { value: "good", label: "Good (90+)" },
          { value: "average", label: "Average (75-89)" },
          { value: "poor", label: "Poor (below 75)" },
        ],
      },
    ],
  },
  contract_compliance: {
    title: "Contract & Compliance Report",
    documentType: "vendor_contract_compliance_report",
    // required: ["companyId"],
    fields: [
      { key: "companyId", label: "Company", type: "company" },
      { key: "vendorId", label: "Vendor", type: "vendor" },
      {
        key: "status",
        label: "Status",
        type: "select",
        options: [
          { value: "active", label: "Active" },
          { value: "expired", label: "Expired" },
          { value: "draft", label: "Draft" },
        ],
      },
      {
        key: "expiringDays",
        label: "Expiring Within",
        type: "select",
        options: [
          { value: "30", label: "30 days" },
          { value: "60", label: "60 days" },
          { value: "90", label: "90 days" },
        ],
      },
    ],
  },
  vendor_comparison: {
    title: "Vendor Comparison Report",
    documentType: "vendor_comparison_report",
    // required: ["companyId"],
    fields: [
      { key: "companyId", label: "Company", type: "company" },
      { key: "categoryId", label: "Category", type: "category" },
      { key: "productId", label: "Product", type: "product" },
      { key: "vendorId", label: "Vendor", type: "vendor" },
      { key: "fromDate", label: "From Date", type: "date" },
      { key: "toDate", label: "To Date", type: "date" },
    ],
  },
  delivery_performance: {
    title: "Product Delivery Performance",
    documentType: "vendor_delivery_performance_report",
    required: ["fromDate", "toDate"],
    fields: [
      { key: "companyId", label: "Company", type: "company" },
      { key: "vendorId", label: "Vendor", type: "vendor" },
      { key: "fromDate", label: "From Date", type: "date", required: true },
      { key: "toDate", label: "To Date", type: "date", required: true },
      {
        key: "otifStatus",
        label: "Delivery Status",
        type: "select",
        options: [
          { value: "on_time", label: "On time" },
          { value: "late", label: "Late" },
        ],
      },
    ],
  },
  response_analysis: {
    title: "Vendor Response Analysis",
    documentType: "vendor_response_analysis_report",
    required: ["fromDate", "toDate"],
    fields: [
      { key: "companyId", label: "Company", type: "company" },
      { key: "fromDate", label: "From Date", type: "date", required: true },
      { key: "toDate", label: "To Date", type: "date", required: true },
      { key: "vendorId", label: "Vendor", type: "vendor" },
      {
        key: "responseStatus",
        label: "Response",
        type: "select",
        options: [
          { value: "responded", label: "Responded" },
          { value: "pending", label: "Has pending" },
          { value: "none", label: "No response" },
        ],
      },
    ],
  },
  rfq_summary: {
    title: "RFQ Summary Report",
    documentType: "vendor_rfq_summary_report",
    required: ["fromDate", "toDate"],
    fields: [
      { key: "companyId", label: "Company", type: "company" },
      { key: "fromDate", label: "From Date", type: "date", required: true },
      { key: "toDate", label: "To Date", type: "date", required: true },
    ],
  },
};

export function emptyVendorFilters(tab) {
  const config = VENDOR_PERFORMANCE_REPORT_CONFIG[tab];
  if (!config) return {};
  return config.fields.reduce((acc, f) => {
    acc[f.key] = "";
    return acc;
  }, {});
}
