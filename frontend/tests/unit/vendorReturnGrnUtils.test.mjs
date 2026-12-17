import test from "node:test";
import assert from "node:assert/strict";
import {
  buildGrnLineFilter,
  dedupeSectorProducts,
  filterGrnRawItems,
  resolveGrnVendorId,
} from "../../src/utils/vendorReturnGrnUtils.js";

test("buildGrnLineFilter maps search criteria to filter context", () => {
  assert.deepEqual(
    buildGrnLineFilter({ searchCriteria: "product", criteriaValue: "12" }),
    { productId: "12" },
  );
  assert.deepEqual(
    buildGrnLineFilter({ searchCriteria: "lot", criteriaValue: "LOT-1" }),
    { lotNo: "LOT-1" },
  );
  assert.equal(buildGrnLineFilter({ searchCriteria: "", criteriaValue: "" }), null);
});

test("filterGrnRawItems keeps only matching product lines", () => {
  const rawItems = [
    { productId: 1, product: { productName: "Alpha" } },
    { productId: 2, product: { productName: "Beta" } },
  ];

  const filtered = filterGrnRawItems(rawItems, { productId: "2" });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].productId, 2);
});

test("resolveGrnVendorId falls back to chunk vendor", () => {
  const vendorId = resolveGrnVendorId({
    chunks: [{ vendorId: 44 }],
  });
  assert.equal(vendorId, 44);
});

test("dedupeSectorProducts keeps one row per product", () => {
  const products = dedupeSectorProducts([
    { productId: 5, productName: "One" },
    { productId: 5, productName: "Duplicate" },
    { productId: 6, productName: "Two" },
  ]);

  assert.equal(products.length, 2);
  assert.deepEqual(products.map((row) => row.id), ["5", "6"]);
});
