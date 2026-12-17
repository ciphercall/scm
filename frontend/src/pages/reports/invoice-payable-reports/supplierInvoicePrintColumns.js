// Preview + print columns for every Supplier Invoice report, keyed by documentType.
// Same shape as purchaseOrderPrintColumns: { label, width, value, align, total }.

const num = (v, d = 2) =>
  v === null || v === undefined || v === ""
    ? ""
    : Number(v).toLocaleString("en-US", {
        minimumFractionDigits: d,
        maximumFractionDigits: d,
      });
const date = (v) => (v ? String(v).slice(0, 10) : "");
const txt = (v) => (v === null || v === undefined ? "" : String(v));
// Company subtotal rows (isSubtotal) are excluded so the grand total is not counted twice.
const sumOf =
  (key) =>
  (rows = []) =>
    rows.reduce((t, r) => (r?.isSubtotal ? t : t + Number(r?.[key] || 0)), 0);

const W = 9;
const col = (key, label, width, value, extra = {}) => ({
  label,
  width: Math.round((width / W) * 100) / 100,
  value,
  ...extra,
});
const text = (key, label, width) => col(key, label, width, (r) => txt(r[key]));
const dateCol = (key, label, width = 9) =>
  col(key, label, width, (r) => date(r[key]));
const money = (key, label, width = 10, sum = false) =>
  col(key, label, width, (r) => num(r[key]), {
    align: "flex-end",
    ...(sum ? { total: sumOf(key) } : {}),
  });
const int = (key, label, width = 6, sum = false) =>
  col(key, label, width, (r) => num(r[key], 0), {
    align: "flex-end",
    ...(sum ? { total: sumOf(key) } : {}),
  });
const sl = () => col("slNo", "SL", 3, (r) => txt(r.slNo));

export const SUPPLIER_INVOICE_PRINT_COLUMNS = {
  supplier_invoice_report_detail: [
    sl(),
    text("invoiceNo", "Invoice No", 11),
    dateCol("invoiceDate", "Invoice Date"),
    text("vendorName", "Vendor", 15),
    text("poNo", "PO No", 11),
    text("grnNo", "GRN No", 11),
    text("sectorName", "Sector", 10),
    money("subtotal", "Subtotal", 10, true),
    money("grandTotal", "Invoice Total", 11, true),
    money("paidAmount", "Paid", 10, true),
    money("balanceAmount", "Balance", 10, true),
    text("paymentState", "Payment", 10),
    dateCol("dueDate", "Due Date"),
    text("matchStatus", "Match", 9),
    text("status", "Status", 9),
  ],
  supplier_invoice_report_payment: [
    sl(),
    text("invoiceNo", "Invoice No", 11),
    dateCol("invoiceDate", "Invoice Date"),
    text("vendorName", "Vendor", 15),
    text("poNo", "PO No", 11),
    text("grnNo", "GRN No", 11),
    money("grandTotal", "Invoice Total", 11, true),
    money("paidAmount", "Paid", 11, true),
    money("balanceAmount", "Balance", 11, true),
    text("paymentType", "Payment Type", 10),
    text("paymentHead", "Payment Head", 11),
    text("paymentState", "Payment", 10),
  ],
  supplier_invoice_report_payable: [
    sl(),
    text("invoiceNo", "Invoice No", 11),
    dateCol("invoiceDate", "Invoice Date"),
    text("vendorName", "Vendor", 15),
    text("poNo", "PO No", 11),
    text("sectorName", "Sector", 10),
    money("grandTotal", "Invoice Total", 11, true),
    money("paidAmount", "Paid", 10, true),
    money("balanceAmount", "Balance", 11, true),
    dateCol("dueDate", "Due Date"),
    int("daysOverdue", "Days Overdue", 7),
    text("dueState", "Due State", 9),
    text("paymentType", "Payment Type", 10),
    text("status", "Status", 9),
  ],
  supplier_invoice_report_aging: [
    sl(),
    text("vendorName", "Vendor", 20),
    int("invoiceCount", "Invoices", 6, true),
    money("notDue", "Not Due", 10, true),
    money("d1_30", "1-30 d", 10, true),
    money("d31_60", "31-60 d", 10, true),
    money("d61_90", "61-90 d", 10, true),
    money("d90plus", "90+ d", 10, true),
    money("totalBalance", "Total Payable", 12, true),
  ],
  supplier_invoice_report_vendor_payable: [
    sl(),
    text("vendorName", "Vendor", 20),
    int("invoiceCount", "Invoices", 6, true),
    money("invoicedAmount", "Invoiced", 12, true),
    money("paidAmount", "Paid", 12, true),
    money("balanceAmount", "Balance Payable", 12, true),
    money("overdueAmount", "Overdue", 11, true),
    dateCol("lastInvoiceDate", "Last Invoice"),
  ],
  supplier_invoice_report_vendor_ledger: [
    sl(),
    col("companyLabel", "Company", 14, (r) => txt(r.companyLabel), {
      merge: (r) => r.companyName,
    }),
    text("vendorCode", "Vendor Code", 10),
    text("vendorName", "Vendor", 18),
    money("openingBalance", "Opening Balance", 11, true),
    money("previousDebit", "Previous Debit", 11, true),
    money("previousCredit", "Previous Credit", 11, true),
    money("previousBalance", "Previous Balance", 11, true),
    money("periodDebit", "Period Debit", 11, true),
    money("periodCredit", "Period Credit", 11, true),
    money("totalDebit", "Total Debit (Paid)", 11, true),
    money("totalCredit", "Total Credit (Billed)", 11, true),
    money("closingBalance", "Closing Balance (Payable)", 12, true),
  ],
};
