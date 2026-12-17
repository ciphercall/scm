import assert from "node:assert/strict";
import {
  buildDirectPlannerLine,
  buildInitialRequestPlans,
  buildProcessPlanningPayload,
  buildUpdatePayloadFromPlanner,
  deserializeGridOnlyPlans,
  directLineId,
  directProductKey,
  getDirectBucketLines,
  getMergedBucketLines,
  getPlannerDraftStorageKey,
  groupBucketByProduct,
  groupByKey,
  categoryLabel,
  isPlannableRequestStatus,
  mergePersistedGridPlans,
  planFromLineItemStatus,
  serializeGridOnlyPlans,
} from "../../src/pages/purchase-requisition/purchaseRequisitionPlannerUtils.js";

const lines = [
  { id: 101, requestedQty: 5, defaultPurchaseQty: 5 },
  { id: 102, requestedQty: 10, defaultPurchaseQty: 10, status: "partial_purchase" },
];

assert.equal(
  getPlannerDraftStorageKey({ mode: "create", userId: 7 }),
  "scm:pr-planner:create:7",
);
assert.equal(
  getPlannerDraftStorageKey({ mode: "edit", userId: 7, requisitionId: 42 }),
  "scm:pr-planner:edit:7:42",
);

const partialPlan = planFromLineItemStatus(lines[1]);
assert.equal(partialPlan?.action, "partial_purchase");
// Status-derived plans are staged but never auto-selected, so a direct-only submit
// never carries request lines it did not pick.
assert.equal(partialPlan?.selected, false);

assert.equal(isPlannableRequestStatus("approved"), true);
assert.equal(isPlannableRequestStatus("partially_fulfilled"), true);
assert.equal(isPlannableRequestStatus("acknowledged"), true);
assert.equal(isPlannableRequestStatus("transfer"), true);
assert.equal(isPlannableRequestStatus("fulfilled"), false);
assert.equal(isPlannableRequestStatus("cancelled"), false);
assert.equal(isPlannableRequestStatus(""), false);

const requestPlans = {
  101: { selected: true, action: "transfer", purchaseQty: "3", remainingHandling: "final" },
  102: { selected: true, action: "purchase", purchaseQty: "10", remainingHandling: "final" },
};
const serialized = serializeGridOnlyPlans(requestPlans);
assert.deepEqual(Object.keys(serialized), ["101"]);
assert.equal(serialized[101].action, "transfer");

const roundTrip = deserializeGridOnlyPlans(serialized);
assert.deepEqual(roundTrip, serialized);

const defaults = buildInitialRequestPlans(lines);
assert.equal(defaults[102].action, "partial_purchase");
assert.equal(defaults[102].selected, false);
assert.equal(defaults[101].selected, false);

const merged = mergePersistedGridPlans(
  defaults,
  serialized,
  lines.map((line) => line.id),
);
assert.equal(merged[101].action, "transfer");
assert.equal(merged[101].purchaseQty, "3");

const bucketLine = {
  id: 201,
  productId: 9,
  productName: "A4 Paper",
  plan: { action: "purchase", purchaseQty: 10 },
};
const productKey = "9:A4 Paper";
const updatePayload = buildUpdatePayloadFromPlanner({
  recordContext: {
    companyId: 1,
    sectorId: 2,
    itemsMap: {
      201: { prItemId: 55, orderedQty: "0" },
    },
  },
  bucketLines: [bucketLine],
  bucketDraft: { [productKey]: { purchaseQty: "15" } },
  formData: { prType: "standard", priority: "medium" },
  referenceMainSectorId: "2",
});
assert.equal(updatePayload.items[0].quantity, 15);

const directProduct = {
  id: 42,
  productId: 42,
  productCode: "SKU-FEED",
  productName: "Feed Mix",
  category: "Livestock",
  subCategory: "Feed",
  unit: "kg",
  sectorStockQty: 3,
  isLowStock: true,
  isOutOfStock: false,
};
const sectorMeta = { sectorId: 7, sectorName: "North Farm" };
const directLine = buildDirectPlannerLine(directProduct, sectorMeta);
assert.equal(directLine.id, directLineId(42));
assert.equal(directLine.productCode, "SKU-FEED");
assert.equal(directLine.isDirect, true);
assert.equal(directLine.sectorName, "North Farm");
assert.equal(directProductKey(directProduct), "42");

const directPlans = {
  42: { selected: true, action: "purchase", purchaseQty: "2" },
};
const directBucket = getDirectBucketLines(directPlans, [directProduct], sectorMeta);
assert.equal(directBucket.length, 1);
assert.equal(directBucket[0].plan.purchaseQty, 2);
assert.equal(directBucket[0].productName, "Feed Mix");
assert.equal(directBucket[0].categoryName, "Livestock");

const missingSnapshotBucket = getDirectBucketLines(directPlans, [], sectorMeta);
assert.equal(missingSnapshotBucket.length, 0);

const requestLine = {
  id: 101,
  productId: 42,
  productName: "Feed Mix",
  requestNo: "PR-001",
  sectorName: "South Farm",
  requestedQty: 5,
  outstandingQty: 5,
  categoryName: "Livestock",
};
const requestPlansForMerge = {
  101: { selected: true, action: "purchase", purchaseQty: "5" },
};
const mergedBucket = getMergedBucketLines(
  [requestLine],
  requestPlansForMerge,
  directPlans,
  [directProduct],
  sectorMeta,
);
assert.equal(mergedBucket.length, 2);

const groupedMerged = groupBucketByProduct(mergedBucket, {});
assert.equal(groupedMerged.length, 1);
assert.equal(groupedMerged[0].combinedLines.length, 2);
assert.match(groupedMerged[0].displayRequests, /Direct/);

const processPayload = buildProcessPlanningPayload({
  formData: { prType: "standard", priority: "medium" },
  referenceMainSectorId: "2",
  lines: [requestLine],
  requestPlans: requestPlansForMerge,
  bucketDraft: {},
  directPlans,
  directProducts: [directProduct],
  directSectorMeta: sectorMeta,
});
// A direct pick sharing a product with a request line stays independent: the two
// sides are submitted separately instead of merging into one request plan.
assert.equal(processPayload.directProductPlans.length, 1);
assert.equal(processPayload.requestPlans.length, 1);
assert.equal(processPayload.requestPlans[0].purchaseQty, 5);
assert.equal(processPayload.directProductPlans[0].purchaseQty, 2);
assert.equal(processPayload.directProductPlans[0].productId, 42);
assert.equal(processPayload.directProductPlans[0].sourceSectorId, 7);

// A status-derived line keeps its action but is never selected on load, so a
// direct-only submit sends an empty requestPlans.
const stagedPartialPayload = buildProcessPlanningPayload({
  formData: { prType: "standard", priority: "medium" },
  referenceMainSectorId: "2",
  lines,
  requestPlans: buildInitialRequestPlans(lines),
  bucketDraft: {},
  directPlans,
  directProducts: [directProduct],
  directSectorMeta: sectorMeta,
});
assert.equal(stagedPartialPayload.requestPlans.length, 0);
assert.equal(stagedPartialPayload.directProductPlans.length, 1);

// Typing a total into the bucket splits it across both sides in proportion to
// each side's natural line quantity (5 + 2 = 7 total, split 5 / 2).
const mixedDraftPayload = buildProcessPlanningPayload({
  formData: { prType: "standard", priority: "medium" },
  referenceMainSectorId: "2",
  lines: [requestLine],
  requestPlans: requestPlansForMerge,
  bucketDraft: { "42:Feed Mix": { purchaseQty: "7" } },
  directPlans,
  directProducts: [directProduct],
  directSectorMeta: sectorMeta,
});
assert.equal(mixedDraftPayload.requestPlans.length, 1);
assert.equal(mixedDraftPayload.directProductPlans.length, 1);
assert.equal(mixedDraftPayload.requestPlans[0].purchaseQty, 5);
assert.equal(mixedDraftPayload.directProductPlans[0].purchaseQty, 2);

const draftNotePayload = buildProcessPlanningPayload({
  formData: { prType: "standard", priority: "medium" },
  referenceMainSectorId: "2",
  lines: [requestLine],
  requestPlans: requestPlansForMerge,
  bucketDraft: {
    "42:Feed Mix": { lineNote: "Bucket draft note", purchaseQty: "5" },
  },
  directPlans: {},
  directProducts: [],
  directSectorMeta: sectorMeta,
});
assert.equal(draftNotePayload.requestPlans[0].remarks, "Bucket draft note");

const lineRemarksPayload = buildProcessPlanningPayload({
  formData: { prType: "standard", priority: "medium" },
  referenceMainSectorId: "2",
  lines: [{ ...requestLine, remarks: "Line-level remark" }],
  requestPlans: requestPlansForMerge,
  bucketDraft: {},
  directPlans: {},
  directProducts: [],
  directSectorMeta: sectorMeta,
});
assert.equal(lineRemarksPayload.requestPlans[0].remarks, "Line-level remark");

const directOnlyPayload = buildProcessPlanningPayload({
  formData: { prType: "standard", priority: "medium" },
  referenceMainSectorId: "2",
  lines: [],
  requestPlans: {},
  bucketDraft: {},
  directPlans,
  directProducts: [directProduct],
  directSectorMeta: sectorMeta,
});
assert.equal(directOnlyPayload.directProductPlans.length, 1);
assert.equal(directOnlyPayload.directProductPlans[0].productId, 42);
assert.equal(directOnlyPayload.directProductPlans[0].purchaseQty, 2);
assert.equal(directOnlyPayload.directProductPlans[0].sourceSectorId, 7);

const frozenSectorProduct = {
  ...directProduct,
  sourceSectorId: 7,
  sourceSectorName: "North Farm",
};
const frozenSectorBucket = getDirectBucketLines(
  directPlans,
  [frozenSectorProduct],
  null,
);
assert.equal(frozenSectorBucket.length, 1);
assert.equal(frozenSectorBucket[0].sectorName, "North Farm");
assert.equal(frozenSectorBucket[0].sectorId, 7);

const frozenSectorPayload = buildProcessPlanningPayload({
  formData: { prType: "standard", priority: "medium" },
  referenceMainSectorId: "2",
  lines: [],
  requestPlans: {},
  bucketDraft: {},
  directPlans,
  directProducts: [frozenSectorProduct],
  directSectorMeta: null,
});
assert.equal(frozenSectorPayload.directProductPlans.length, 1);
assert.equal(frozenSectorPayload.directProductPlans[0].sourceSectorId, 7);

const multiCategoryProducts = [
  {
    id: 1,
    productId: 1,
    productCode: "SKU-CPU",
    productName: "CPU Cooling Fan",
    category: "IT / Computer",
    unit: "Pcs",
  },
  {
    id: 27,
    productId: 27,
    productCode: "SKU-27",
    productName: "Office Chair",
    category: "Furniture",
    unit: "pcs",
  },
];
const multiPlans = {
  1: { selected: true, action: "purchase", purchaseQty: "1" },
  27: { selected: true, action: "purchase", purchaseQty: "1" },
};
const multiBucket = getDirectBucketLines(
  multiPlans,
  multiCategoryProducts,
  sectorMeta,
);
assert.equal(multiBucket.length, 2);
const multiGrouped = groupBucketByProduct(multiBucket, {});
const multiByCategory = groupByKey(multiGrouped, categoryLabel);
assert.equal(multiByCategory.length, 2);
assert.deepEqual(
  multiByCategory.map(([category]) => category).sort(),
  ["Furniture", "IT / Computer"],
);

console.log("purchaseRequisitionPlannerUtils.test.mjs: all assertions passed");
