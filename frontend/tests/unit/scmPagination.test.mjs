import test from "node:test";
import assert from "node:assert/strict";
import {
  coerceServerPaginationTotalRows,
  resolveServerPaginationTotal,
} from "../../src/utils/scmPagination.js";
import { fetchAllPaginatedRows } from "../../src/utils/fetchAllPaginatedRows.js";

test("resolveServerPaginationTotal prefers summary.totalMatchingRows", () => {
  assert.equal(
    resolveServerPaginationTotal({
      meta: { total: 100, last_page: 2, per_page: 100 },
      summary: { totalMatchingRows: 110 },
      items: new Array(100).fill({ id: 1 }),
    }),
    110,
  );
});

test("resolveServerPaginationTotal uses meta.total when summary is absent", () => {
  assert.equal(
    resolveServerPaginationTotal({
      meta: { total: 110, last_page: 2, per_page: 100 },
      items: new Array(100).fill({ id: 1 }),
    }),
    110,
  );
});

test("resolveServerPaginationTotal avoids items.length when last_page > 1", () => {
  assert.equal(
    resolveServerPaginationTotal({
      meta: { last_page: 2, per_page: 100, current_page: 1 },
      items: new Array(100).fill({ id: 1 }),
    }),
    200,
  );
});

test("coerceServerPaginationTotalRows keeps explicit zero totals", () => {
  assert.equal(coerceServerPaginationTotalRows(0, 25), 0);
});

test("fetchAllPaginatedRows walks every page", async () => {
  const calls = [];

  const result = await fetchAllPaginatedRows({
    pageSize: 2,
    fetchPage: async ({ page, limit }) => {
      calls.push({ page, limit });

      if (page === 1) {
        return {
          items: [{ id: 1 }, { id: 2 }],
          meta: { last_page: 2, per_page: 2, total: 3 },
        };
      }

      return {
        items: [{ id: 3 }],
        meta: { last_page: 2, per_page: 2, total: 3 },
      };
    },
  });

  assert.equal(result.rows.length, 3);
  assert.equal(result.truncated, false);
  assert.deepEqual(calls, [
    { page: 1, limit: 2 },
    { page: 2, limit: 2 },
  ]);
});
