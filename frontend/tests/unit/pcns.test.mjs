import assert from "node:assert/strict";
import {
  eventSuffix,
  inboxItem,
  localizedText,
  normalizeInboxItem,
  safeDeepLink,
  validNotificationId,
  validRecordId,
} from "../../src/pcns/normalize.js";

// Inbox rows are normalized: bilingual title/body, numeric id stringified,
// unread inferred from read_at.
{
  const item = inboxItem({
    id: 9,
    event_key: "scm.purchase_order.approved",
    route_key: "scm.purchase_order.view",
    record_id: 42,
    title: { en: "Purchase order approved", bn: "ক্রয় আদেশ অনুমোদিত" },
    body: { en: "PO #42 approved", bn: "পিও #42 অনুমোদিত" },
    priority: "high",
    created_at: "2026-12-20T10:00:00Z",
  });
  assert.equal(item.id, "9");
  assert.equal(item.recordId, "42");
  assert.equal(item.routeKey, "scm.purchase_order.view");
  assert.equal(item.event, "scm.purchase_order.approved");
  assert.equal(item.title.en, "Purchase order approved");
  assert.equal(item.body.bn, "পিও #42 অনুমোদিত");
  assert.equal(item.unread, true);
  assert.equal(item.priority, "high");
}

// Bengali falls back to English when a locale is missing; plain strings work.
{
  const item = normalizeInboxItem({ id: 1, title: "Plain title", message: "Plain body" });
  assert.deepEqual(item.title, { en: "Plain title", bn: "Plain title" });
  assert.deepEqual(item.body, { en: "Plain body", bn: "Plain body" });
  assert.equal(normalizeInboxItem({ title: { en: "Only EN" } }).title.bn, "Only EN");
  assert.equal(normalizeInboxItem({ id: 2, read_at: "2026-12-20T10:00:00Z" }).unread, false);
}

// Record/notification ids are validated before they reach a URL.
{
  assert.equal(validRecordId(4), "4");
  assert.equal(validRecordId("123456"), "123456");
  assert.equal(validRecordId("../4"), null);
  assert.equal(validRecordId(""), null);
  assert.equal(validRecordId("a".repeat(65)), null);
  assert.equal(validNotificationId("12"), "12");
  assert.equal(inboxItem({ id: 1, route_key: "x", record_id: "../4" }).recordId, null);
  assert.equal(inboxItem({ id: 1, route_key: "x", record_id: " 7 " }).recordId, null);
}

// Language selection uses the active UI language with English as fallback.
{
  const value = { en: "Purchase order approved", bn: "ক্রয় আদেশ অনুমোদিত" };
  assert.equal(localizedText(value, "en-GB"), "Purchase order approved");
  assert.equal(localizedText(value, "bn"), "ক্রয় আদেশ অনুমোদিত");
  assert.equal(localizedText({ en: "Only EN" }, "bn"), "Only EN");
  assert.equal(localizedText("plain", "bn"), "plain");
  assert.equal(localizedText(null, "en"), "");
}

// Deep links must be same-origin absolute paths.
{
  assert.equal(safeDeepLink("/purchase-order-details/42"), "/purchase-order-details/42");
  assert.equal(safeDeepLink("//evil.example/x"), null);
  assert.equal(safeDeepLink("https://evil.example/x"), null);
  assert.equal(safeDeepLink(null), null);
}

// Event keys are matched by their app-independent suffix (scm / scm_demo).
{
  assert.equal(eventSuffix("scm.purchase_order.approved"), "purchase_order.approved");
  assert.equal(eventSuffix("scm_demo.purchase_order.approved"), "purchase_order.approved");
  assert.equal(eventSuffix("purchase_order.approved"), "approved");
  assert.equal(eventSuffix(null), "");
}

console.log("pcns.test.mjs: all assertions passed");
