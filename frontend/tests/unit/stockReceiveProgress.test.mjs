import assert from "node:assert/strict";
import { resolveStockReceiveProgress } from "../../src/utils/stockReceiveProgress.js";

// Draft with declared receive qty equal to transferred qty must not show 100%
// (reported bug: index grid rendered a full bar for draft rows).
const draft = resolveStockReceiveProgress({
  status: "draft",
  transferredQty: 1,
  receivedQty: 1,
});
assert.equal(draft.receiveProgressPercent, 0);
assert.equal(draft.receiptProgressPercent, 0);
assert.equal(draft.stockPostingProgressPercent, 0);
assert.equal(draft.verificationProgressPercent, 0);
assert.equal(draft.progressPercent, 10);

const pending = resolveStockReceiveProgress({
  status: "pending",
  transferredQty: 80,
  receivedQty: 80,
});
assert.equal(pending.receiveProgressPercent, 0);
assert.equal(pending.verificationProgressPercent, 50);
assert.equal(pending.progressPercent, 45);

const receivedFull = resolveStockReceiveProgress({
  status: "received",
  transferredQty: 80,
  receivedQty: 80,
});
assert.equal(receivedFull.receiveProgressPercent, 100);
assert.equal(receivedFull.stockPostingProgressPercent, 100);
assert.equal(receivedFull.verificationProgressPercent, 100);
assert.equal(receivedFull.progressPercent, 100);

const receivedPartial = resolveStockReceiveProgress({
  status: "received",
  transferredQty: 80,
  receivedQty: 40,
});
assert.equal(receivedPartial.receiveProgressPercent, 50);
assert.equal(receivedPartial.progressPercent, 90);

const overReceipt = resolveStockReceiveProgress({
  status: "received",
  transferredQty: 80,
  receivedQty: 120,
});
assert.equal(overReceipt.receiveProgressPercent, 100);

const cancelled = resolveStockReceiveProgress({
  status: "cancelled",
  transferredQty: 80,
  receivedQty: 80,
});
assert.equal(cancelled.receiveProgressPercent, 0);
assert.equal(cancelled.progressPercent, 0);
assert.equal(cancelled.verificationProgressPercent, 0);

const completed = resolveStockReceiveProgress({
  status: "completed",
  transferredQty: 80,
  receivedQty: 60,
});
assert.equal(completed.receiveProgressPercent, 75);
assert.equal(completed.progressPercent, 100);

const receivedZeroTransferred = resolveStockReceiveProgress({
  status: "received",
  transferredQty: 0,
  receivedQty: 0,
});
assert.equal(receivedZeroTransferred.receiveProgressPercent, 0);
assert.equal(receivedZeroTransferred.progressPercent, 90);

const unknownStatus = resolveStockReceiveProgress({
  status: "mystery",
  transferredQty: 10,
  receivedQty: 10,
});
assert.equal(unknownStatus.receiveProgressPercent, 0);
assert.equal(unknownStatus.progressPercent, 0);

const emptyCall = resolveStockReceiveProgress();
assert.equal(emptyCall.receiveProgressPercent, 0);
assert.equal(emptyCall.progressPercent, 10);

console.log("stockReceiveProgress.test.mjs passed");
