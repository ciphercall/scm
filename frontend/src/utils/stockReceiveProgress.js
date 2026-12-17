const RECEIVE_WORKFLOW_PROGRESS = {
  draft: 10,
  pending: 45,
  received: 90,
  completed: 100,
  cancelled: 0,
};

const RECEIVE_VERIFICATION_PROGRESS = {
  draft: 0,
  pending: 50,
  received: 100,
  completed: 100,
  cancelled: 0,
};

// Stock is only posted when the receive is approved (status -> received), so
// the quantity-based receipt ratio is meaningful only for these statuses. For
// draft/pending rows `receiveQty` is declared intent, not posted stock, and the
// bar must read 0% rather than the declared ratio.
const STOCK_POSTED_STATUSES = ["received", "completed"];

export function resolveStockReceiveProgress({
  status,
  transferredQty,
  receivedQty,
} = {}) {
  const normalizedStatus = String(status || "draft").toLowerCase();
  const posted = STOCK_POSTED_STATUSES.includes(normalizedStatus);
  const transferred = Number(transferredQty) || 0;
  const received = Number(receivedQty) || 0;
  const receiptProgressPercent =
    posted && transferred > 0
      ? Math.round(Math.min(received / transferred, 1) * 100)
      : 0;

  return {
    receiveProgressPercent: receiptProgressPercent,
    receiptProgressPercent,
    stockPostingProgressPercent: receiptProgressPercent,
    verificationProgressPercent:
      RECEIVE_VERIFICATION_PROGRESS[normalizedStatus] ?? 0,
    progressPercent: Math.max(
      RECEIVE_WORKFLOW_PROGRESS[normalizedStatus] ?? 0,
      receiptProgressPercent,
    ),
  };
}
