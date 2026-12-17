// Shared config for the Stock Transfer & Receive Audit Reports.
// Mirrors the `reportConfig` / column-label pattern used by the Material reports.

export const FIELDS = {
  transfers: [
    "transferNo",
    "reportDate",
    "fromSectorName",
    "toSectorName",
    "productName",
    "requestedQty",
    "dispatchedQty",
    "receivedQty",
    "varianceQty",
    "unitCost",
    "totalCost",
    "labourBill",
    "transferStatus",
    "requestedBy",
    "approvedBy",
    "dispatchedBy",
    "receivedBy",
  ],
  receives: [
    "invoiceNo",
    "reportDate",
    "transferNo",
    "transferFromName",
    "receiveStoreName",
    "productName",
    "transferQty",
    "receiveQty",
    "deviationQty",
    "unitCost",
    "totalCost",
    "labourBill",
    "receiveStatus",
    "approvedBy",
  ],
  reconciliation: [
    "transferNo",
    "reportDate",
    "fromSectorName",
    "toSectorName",
    "productName",
    "requestedQty",
    "dispatchedQty",
    "receivedQty",
    "pendingQty",
    "varianceQty",
    "transferStatus",
  ],
  transfer_labour: [
    "documentNo",
    "documentType",
    "labourName",
    "productName",
    "reportDate",
    "fromSectorName",
    "toSectorName",
    "documentStatus",
    "transferLabourBill",
  ],
  receive_labour: [
    "documentNo",
    "documentType",
    "labourName",
    "productName",
    "reportDate",
    "fromSectorName",
    "toSectorName",
    "documentStatus",
    "receiveLabourBill",
  ],
  summary: [
    "groupName",
    "fromSectorName",
    "toSectorName",
    "transferCount",
    "lastTransferDate",
    "requestedQty",
    "dispatchedQty",
    "receivedQty",
    "pendingQty",
    "availableGoodQty",
    "unitCost",
    "totalValue",
  ],
};

// Fields that carry a price / amount. Only users with `scm_report.price`
// (permissions.scmReport.price) may see them.
export const PRICE_FIELDS = new Set([
  "unitCost",
  "totalCost",
  "totalValue",
  "labourBill",
  "transferLabourBill",
  "receiveLabourBill",
]);

export const LABELS = {
  transferNo: "Transfer No",
  invoiceNo: "Receive / Invoice No",
  reportDate: "Date",
  fromSectorName: "From Sector",
  toSectorName: "To Sector",
  transferFromName: "From Sector",
  receiveStoreName: "Receive Sector",
  productName: "Product",
  requestedQty: "Requested",
  dispatchedQty: "Transferred",
  receivedQty: "Received",
  transferQty: "Transfer Qty",
  receiveQty: "Receive Qty",
  deviationQty: "Deviation",
  varianceQty: "Variance",
  pendingQty: "Pending",
  unitCost: "Unit Cost",
  totalCost: "Total Value",
  totalValue: "Total Value",
  labourBill: "Labour Bill",
  transferLabourBill: "Transfer Labour Bill",
  receiveLabourBill: "Receive Labour Bill",
  labourName: "Labour Name",
  documentType: "Document Type",
  documentNo: "Transfer / Receive No",
  documentStatus: "Status",
  labourGroupId: "Labour Group ID",
  labourId: "Labour ID",
  labourBillEnabled: "Is Labour Bill",
  loadBy: "Loaded By",
  transferStatus: "Transfer Status",
  receiveStatus: "Receive Status",
  requestedBy: "Requested By",
  approvedBy: "Approved By",
  dispatchedBy: "Dispatched By",
  receivedBy: "Received By",
  groupName: "Group",
  transferCount: "Total Transfers",
  availableGoodQty: "Available Good Stock",
  lastTransferDate: "Last Transfer",
};

// Per-tab label overrides (the shared LABELS stay untouched for other tabs).
export const TAB_LABEL_OVERRIDES = {
  summary: { dispatchedQty: "Transfer" },
};

export const getLabel = (tab, field) =>
  TAB_LABEL_OVERRIDES[tab]?.[field] || LABELS[field] || field;

// Column labels for a tab's "Columns" menu, minus price columns when not permitted.
export const getColumns = (tab, canReadPrice = true) =>
  (FIELDS[tab] || [])
    .filter((f) => canReadPrice || !PRICE_FIELDS.has(f))
    .map((f) => getLabel(tab, f));

// ================= TAB CONFIGURATION =================
export const TAB_CATEGORIES = [
  { label: "Movement Summary", value: "summary" },
  { label: "Transfer & Authorization", value: "transfers" },
  { label: "Receive & Inspection", value: "receives" },
  { label: "Transfer–Receive Reconciliation", value: "reconciliation" },
  { label: "Transfer Labour Bill Report", value: "transfer_labour" },
  { label: "Receive Labour Bill Report", value: "receive_labour" },
];

export const reportConfig = {
  transfers: {
    title: "Transfer & Authorization Report",
    fields: [
      "Company",
      "From Sector",
      "To Sector",
      "Product",
      "Transfer No",
      "Status",
      "Requested By",
      "Approved By",
      "Dispatched By",
      "Received By",
      "From Date",
      "To Date",
    ],
  },
  receives: {
    title: "Receive & Inspection Report",
    fields: [
      "Company",
      "From Sector",
      "To Sector",
      "Product",
      "Transfer No",
      "Invoice No",
      "Status",
      "Approved By",
      "From Date",
      "To Date",
    ],
  },
  reconciliation: {
    title: "Transfer–Receive Reconciliation Report",
    fields: [
      "Company",
      "From Sector",
      "To Sector",
      "Product",
      "Transfer No",
      "Status",
      "Requested By",
      "Approved By",
      "Dispatched By",
      "Received By",
      "From Date",
      "To Date",
      "Differences Only",
    ],
  },
  transfer_labour: {
    title: "Transfer Labour Bill Report",
    fields: [
      "Company",
      "From Sector",
      "To Sector",
      "Labour",
      "Product",
      "Transfer No",
      "Status",
      "From Date",
      "To Date",
    ],
  },
  receive_labour: {
    title: "Receive Labour Bill Report",
    fields: [
      "Company",
      "From Sector",
      "To Sector",
      "Labour",
      "Product",
      "Transfer No",
      "Invoice No",
      "Status",
      "From Date",
      "To Date",
    ],
  },
  summary: {
    title: "Transfer & Receive Movement Summary",
    fields: [
      "Company",
      "From Sector",
      "To Sector",
      "Product",
      "Transfer No",
      "Group By",
      "Approved By",
      "From Date",
      "To Date",
    ],
  },
};

// Add the display labels (what the Columns menu shows) to every tab config.
Object.keys(reportConfig).forEach((tab) => {
  reportConfig[tab].columns = FIELDS[tab].map((k) => getLabel(tab, k));
});

// UI field label -> filter key sent to the API
export const FIELD_KEY = {
  Company: "company_id",
  "From Sector": "from_sector_ids",
  "To Sector": "to_sector_ids",
  Product: "product_id",
  "Transfer No": "transfer_no",
  "Invoice No": "invoice_no",
  Status: "status",
  "Group By": "group_by",
  "Requested By": "requested_by",
  "Approved By": "approved_by",
  "Dispatched By": "dispatched_by",
  "Received By": "received_by",
  "From Date": "from_date",
  "To Date": "to_date",
  "Differences Only": "difference_only",
  "Document Type": "document_type",
  Labour: "labour_ref",
};

export const TEXT_FIELDS = ["Transfer No", "Invoice No"];
export const DOCUMENT_TYPES = [
  { value: "transfer", label: "Transfer Labour" },
  { value: "receive", label: "Receive Labour" },
];
export const MULTI_FIELDS = ["From Sector", "To Sector"];

export const GROUP_BY_OPTIONS = [
  { value: "product", label: "Product" },
  { value: "from_sector", label: "From Sector" },
  { value: "to_sector", label: "To Sector" },
  { value: "status", label: "Status" },
];

export const INITIAL_FILTERS = {
  company_id: "",
  from_sector_ids: [],
  to_sector_ids: [],
  product_id: "",
  transfer_no: "",
  invoice_no: "",
  status: "",
  requested_by: "",
  approved_by: "",
  dispatched_by: "",
  received_by: "",
  from_date: "",
  to_date: "",
  group_by: "product",
  difference_only: false,
  document_type: "",
  labour_ref: "",
};
