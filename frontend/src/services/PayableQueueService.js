import ServiceBase from "./ServiceBase";
import { todayDate, daysBetweenDateOnly } from "@/utils/dateOnly";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

function daysOverdue(dueDate) {
  if (!dueDate) {
    return 0;
  }

  const diff = daysBetweenDateOnly(dueDate, todayDate());
  return diff > 0 ? diff : 0;
}

class PayableQueueService extends ServiceBase {
  normalizeRecord(record = {}) {
    const balanceAmount = toNumber(record?.amounts?.balanceAmount, 0);
    const dueDate = normalizeDate(record?.dates?.dueDate);
    const overdueDays = daysOverdue(dueDate);
    const status = record?.status || "approved";
    const paymentStatus = record?.queue?.isOverdue && status !== "paid"
      ? "overdue"
      : status === "scheduled_for_payment"
        ? "scheduled"
        : status === "partially_paid"
          ? "partially_paid"
          : status;

    return {
      ...record,
      id: record?.invoiceId || null,
      invoiceRef: record?.invoiceNo || "",
      vendorId: record?.vendor?.id || null,
      vendorName: record?.vendor?.name || "-",
      amount: balanceAmount,
      grandTotal: toNumber(record?.amounts?.grandTotal, 0),
      paidAmount: toNumber(record?.amounts?.paidAmount, 0),
      balanceAmount,
      invoiceDate: normalizeDate(record?.dates?.invoiceDate),
      dueDate,
      approvedAt: record?.dates?.approvedAt || "",
      scheduledDate: normalizeDate(record?.schedule?.plannedPaymentDate),
      status,
      paymentStatus,
      overdueDays,
      systemPriority: toNumber(record?.queue?.systemPriority, 0),
      manualPriority: record?.queue?.manualPriority ?? null,
      isPinned: Boolean(record?.queue?.isPinned),
      isManual: Boolean(record?.queue?.isManual),
      prioritySource: record?.queue?.prioritySource || "auto",
      dueDateRule: record?.explanation?.dueDateRule || "Schedule explanation unavailable",
      approvalContext: record?.explanation?.approvalContext || "Approval context unavailable",
      productType: record?.explanation?.productType || "Supplier invoice",
      schedule: record?.schedule || null,
      queue: record?.queue || null,
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  async getQueue(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/payables/queue${this.buildQuery(params)}`);
    return this.normalizeRecords(this.unwrapCollection(response));
  }

  async setManualPriority(invoiceId, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/payables/${invoiceId}/priority`, payload);
    return this.unwrapData(response) || response?.data || null;
  }

  async clearManualPriority(invoiceId) {
    const response = await this.axios.delete(`${this.baseURL}/api/v2/payables/${invoiceId}/priority`);
    return this.unwrapData(response) || response?.data || null;
  }

  getQueueSummary(records = []) {
    const rows = this.normalizeRecords(records);

    return {
      totalRows: rows.length,
      totalPayable: rows.reduce((sum, row) => sum + row.amount, 0),
      overdueRows: rows.filter((row) => row.paymentStatus === "overdue").length,
      scheduledRows: rows.filter((row) => row.paymentStatus === "scheduled").length,
      manualOverrides: rows.filter((row) => row.manualPriority !== null).length,
    };
  }
}

export default PayableQueueService;