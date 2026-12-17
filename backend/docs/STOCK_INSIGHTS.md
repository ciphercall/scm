# Stock Insights (bird's-eye stock conditions + product trace)

Read-only insight API backing the **Inventory → Stock Insights** page. It answers three
questions in one place:

1. **Where does stock stand right now?** — pool/condition/sector aggregates plus in-window
   movement rollups (`overview`).
2. **What actually moved, where did it come from and go to?** — enriched `stock_ledgers`
   trace rows (`movements`).
3. **Which product flowed between which locations over time?** — an aggregated nodes+links
   graph and per-product timeline (`flow`).

## Endpoints

All routes live under `/api/v2/stock-insights`, require JWT, and are gated by
`permission:stock.read`. Sector row-ACL (`SectorFilter` trait) is applied exactly like
`/api/v2/stock-ledger`: `sectorId` / `sectorIds` are intersected with the user's managed
sectors and the effective set is applied to every query.

| Method | URI | Controller method |
| --- | --- | --- |
| GET | `/api/v2/stock-insights/overview` | `StockInsightsController@overview` |
| GET | `/api/v2/stock-insights/movements` | `StockInsightsController@movements` |
| GET | `/api/v2/stock-insights/flow` | `StockInsightsController@flow` |
| GET | `/api/v2/stock-insights/category-summary` | `StockInsightsController@categorySummary` |
| GET | `/api/v2/stock-insights/all-stock` | `StockInsightsController@allStock` |

### Shared query parameters

| Param | Applies to | Notes |
| --- | --- | --- |
| `categoryId`, `subCategoryId`, `childCategoryId`, `productId` | all | Product hierarchy filter (matches `stocks.productId` / `stock_ledgers.productId`). |
| `sectorId`, `sectorIds` | all | CSV or repeated. ACL-clamped; unmanaged ids return an empty result, never a widened one. |
| `stockCondition` | all | `good` \| `used`. On ledger queries this reads `stock_ledgers.stockCondition` (trigger-derived from the referenced stock row). |
| `transactionTypes` (`transactionType` accepted as an alias) | all except all-stock | CSV of ledger transaction types. |
| `batchNo`, `search` | all | Exact batch match; `search` covers reference no, transaction type, product name/code. `batchNo` is ignored by all-stock. |
| `startDate`, `endDate` | all | Half-open: `transactionDate >= startDate` and `< endDate + 1 day`. On all-stock the window scopes only the disposition columns (wastage / disposed / scrap sold). |
| `stockPool` | overview | `available` \| `in_custody` \| `quarantine` \| `in_repair` \| `warranty_hold` \| `qc_failed` \| `wip`. Scopes the current-stock section only — `stocks.stockPool` does not exist on `stock_ledgers`. |
| `productIds` | flow, movements, category-summary, all-stock | CSV of explicitly picked products (max 8). On `flow` an empty value means "auto top-12 by volume"; on `movements` / `category-summary` / `all-stock` it scopes the rows and rollups to the picked products so the trace, its print document and the dynamic tab cards always agree. |
| `page`, `per_page` | movements, all-stock | Default 25, clamped to max 100 (values above are clamped, never rejected). |
| `categories` | category-summary | Required CSV of movement-category keys (`receiving`, `transfers`, `issues`, `quarantine`, `returns`, `production`, `wastage`, `adjustments`). Unknown keys → 422. `transactionTypes` is ignored here — the requested categories define their own scope. |

When no dates are supplied, movement/flow queries default to the **last 30 days**
(`StockInsightsService::DEFAULT_WINDOW_DAYS`); the resolved window is echoed in the
response.

### `GET /api/v2/stock-insights/overview`

`{ success, data }` where `data` contains:

- `window.startDate` / `window.endDate` — resolved movement window.
- `kpis` — `products`, `sectors`, `totalQty`, `totalValue`, `goodQty/goodValue`,
  `usedQty/usedValue`, and `poolQty` / `poolValue` maps keyed by pool.
- `poolBreakdown[]` — `{ key, label, qty, availableQty, value, products, sectors }`.
- `conditionBreakdown[]` — `{ key, label, qty, value }` (`good` / `used`).
- `sectorBreakdown[]` — top 12 sectors by value `{ id, name, qty, value, products }`.
- `movementByType[]` — `{ type, label, inQty, outQty, value, count }` for every type in the window.
- `trend[]` — `{ date, inQty, outQty, inValue, outValue }` per day.
- `topMovers[]` — top 10 products by `SUM(inQty + outQty)` `{ productId, name, sku, inQty, outQty, value, movements }`.

### `GET /api/v2/stock-insights/movements`

`{ success, data: [...], meta }` (paginator meta via `Controller::paginationMeta()`).

Each row:

```json
{
  "id": 59006,
  "referenceNo": "ST-261000376",
  "date": "2026-10-10",
  "type": "transfer_out",
  "typeLabel": "Transfer Out",
  "product": { "id": 938, "name": "Maize", "sku": "P2601" },
  "sector": { "id": 59, "name": "Feed Mill-1 (Farm)" },
  "direction": "out",
  "counterparty": { "key": "sector:68", "type": "sector", "label": "Ashra(farm)", "sectorId": 68 },
  "from": { "key": "sector:59", "type": "sector", "label": "Feed Mill-1 (Farm)", "sectorId": 59 },
  "to":   { "key": "sector:68", "type": "sector", "label": "Ashra(farm)", "sectorId": 68 },
  "condition": "good",
  "batchNo": null,
  "inQty": 0,
  "outQty": 45,
  "balanceQty": 1234,
  "unitCost": 10,
  "totalCost": 450,
  "document": { "type": "App\\Models\\StockTransfer", "id": 12, "label": "ST-261000376" },
  "remarks": null,
  "createdBy": "Admin"
}
```

Counterparty resolution is batched per page (no N+1): the page's `documentType`/`documentId`
values are grouped and loaded in one query per known document table
(`stock_transfers`, `stock_receives`, `material_issues`, `stock_custody_assignments`,
`vendor_returns`, `quarantine_entries`, `wastages`, `production_outputs`,
`goods_receive_notes`, `material_returns`, `repair_orders`, `work_orders`, `qc_failed_items`).
Legacy `MaterialIssue` (short class string) rows are matched too. Rows without a resolvable
counterparty (e.g. legacy `StockService::transferStock` writes with no document) return
`counterparty/from/to: null` — the table shows `—`.

### `GET /api/v2/stock-insights/flow`

`{ success, data: { window, products, nodes, links, timeline } }`.

- `products[]` — `{ id, name, sku, totalQty }`, ordered by movement volume. Auto mode returns the
  top 12; explicit `productIds` returns only the picked products (≤ 8).
- `nodes[]` — `{ key, type, label, sectorId?, inboundQty, outboundQty, movementCount, currentQty?, currentValue? }`.
  `type` is one of `sector | vendor | quarantine | qc_failed | wastage | disposal | adjustment |
  production | wip | repair | opening | issued | department | project | vehicle | employee | flock`.
  Sector nodes are annotated with the product set's **current holdings** (`currentQty/currentValue`).
- `links[]` — `{ id, from, to, productId, qty, value, movementCount, firstDate, lastDate, breakdown[] }`.
  `breakdown` is per transaction type `{ type, label, qty, count }`.
- `timeline[]` — per product `{ productId, points: [{ date, inQty, outQty }], events: [...] }`.
  Events are the largest movement rows for that product (capped at 80 per product) with
  `{ date, type, label, qty, direction, counterparty, referenceNo }`.

The aggregation is a single `stock_ledgers` query with LEFT JOINs on the document tables,
grouped by `(productId, sectorId, transactionType, documentType, documentId, <join PKs>)`,
then merged in PHP. Caps: **top 12 products** (or 8 picks), **200 links**, **40 nodes**,
80 timeline events per product. Self-links (same location on both ends) are dropped.

### `GET /api/v2/stock-insights/category-summary`

`{ success, data: { categories: [{ key, label, totals: { count, qty, value }, metrics: [...] }] } }`.
Each requested category returns only the metrics that make sense for its own ledger types;
`count`/`qty`/`value` follow the same filters as the rest of the page (sectors, dates, hierarchy,
condition, batch, search). `StockInsightsService::CATEGORY_METRICS` is the single definition:

| Category | Metrics |
| --- | --- |
| `receiving` | Receipts Posted (`receive`, `grn_adjust_in`, `opening`, `vendor_return_replacement_in`), QC Failed In, QC Failed Released |
| `transfers` | Transferred Out, Received In, **In Transit (out − in)**, Transfer Return In |
| `issues` | Issued Out, Used Stock Landed, Issue Reversed (Restored), Custody In, Custody Out |
| `quarantine` | Sent to Quarantine, Released from Quarantine, Sent to Repair, Back from Repair |
| `returns` | Returned Out, Restocked (Return In), Return Reversals |
| `production` | Production Output In, Consumed to WIP, **Net WIP Build (out − in)** |
| `wastage` | Wasted, Wastage Reversed, Disposed |
| `adjustments` | Adjustment In, Adjustment Out, **Net Adjustment (out − in)** |

Derived (`net`) metrics carry `count: null` — the flow view shows quantity and value only.
Category `totals` roll up **direct metrics only**, so net metrics never double count.
They also do not subtract: a scoped window where receipts outweigh dispatches (older transfers
being received now) legitimately produces a negative in-transit figure.

### `GET /api/v2/stock-insights/all-stock`

`{ success, data: { window, rows, totals }, meta }` — the product-by-product **state board**
behind the All Stock tab: one row per product with a column per stock state, server-paged
(default 25, clamped to max 100).

Each row carries `productId`, `name`, `sku`, one value per state column, and `total` (the sum of
the holding columns). `totals` aggregates every column across the whole filtered set, not just
the current page. Rows are ordered by combined holding + open/disposition activity, descending.

| Column | Source | Meaning |
| --- | --- | --- |
| `good` | `stocks` | `stockPool = available` with `stockCondition = good` |
| `used` | `stocks` | `stockCondition = used` (the DB constraint keeps used stock inside `in_custody`) |
| `inCustody` | `stocks` | `stockPool = in_custody` with condition `good` (no double count with `good`/`used`) |
| `quarantine`, `repair`, `warranty`, `qcFailed`, `wip` | `stocks` | the matching `stockPool` (`quarantine`, `in_repair`, `warranty_hold`, `qc_failed`, `wip`) |
| `inTransit` | `stock_transfers` + `stock_transfer_items` | `SUM(dispatchedQty − receivedQty)` for **open** transfers (`draft`, `pending_approval`, `approved`, `in_transit`, `partially_received`) touching the selected sectors (`fromSectorId` or `toSectorId`) |
| `returnOpen` | `vendor_returns` + `vendor_return_items` | item quantity on returns **currently out with the vendor** (`pending_pickup`, `shipped`, `received_by_vendor`), scoped by `vendor_returns.sectorId` |
| `wastage` | `wastages` + `wastage_items` | item quantity for wastages dated inside the window (status not `draft` / `cancelled`) |
| `disposed` | `disposals` + `disposal_items` | item quantity for disposals dated inside the window (status not `draft` / `cancelled`) |
| `scrapSold` | `scrap_sales` + `scrap_sale_items` | item quantity for non-draft/cancelled scrap sales dated inside the window; sector scope via the linked `disposals.sectorId` |

Filter semantics:

- Holding columns are a **live snapshot**; `inTransit` and `returnOpen` are **current open
  states** — none of them are date filtered.
- `wastage`, `disposed` and `scrapSold` cover the resolved **date window** echoed in
  `data.window` (default: last 30 days).
- `transactionTypes` and `batchNo` are ignored — a state board is all-state by definition.
  Everything else applies: sector ACL, hierarchy, `stockCondition`, `search`, and `productIds`
  (flow picks) so the board agrees with the trace and the dynamic tab cards.

## Physical meaning of each transaction type

`StockInsightsService::describeMovementContext()` is the single mapping. Highlights:

| transactionType | from → to |
| --- | --- |
| `receive`, `grn_adjust_in` | vendor (`vendorId`) → sector |
| `grn_adjust_out` | sector → vendor |
| `transfer_out` (StockTransfer doc) | sector → `toSectorId` |
| `transfer_in` (StockTransfer / StockReceive doc) | `fromSectorId` / `transferFrom` → sector |
| `transfer_return_in` | `toSectorId` / `receiveStore` → sector |
| `issue`, `issue_used_in`, `issue_reversal_out` | sector → issue recipient (`material_issues.issueType` + `issueTypeId`, falling back to the document: WorkOrder → WIP, RepairOrder → Repair, otherwise "Issued (unassigned)") |
| `issue_reversal_in` | recipient → sector |
| `custody_out` / `custody_in` | sector → holder / holder → sector (`custodyType` + `custodyHolderId`; same-sector re-registration is skipped) |
| `quarantine_in` / `quarantine_out` | sector → Quarantine (Recheck) / back |
| `qc_failed_in` / `qc_failed_out` | sector → QC Failed / back |
| `return_out`, `return_out_reversal`, `vendor_return_replacement_in` | vendor flows via `vendor_returns.vendorId` / ledger `vendorId` |
| `production_in` / `production_out` | Production → sector / sector → Work In Progress |
| `wastage`, `wastage_reversal`, `disposal` | sector ↔ Wastage / Disposal |
| `adjustment_in`, `adjustment_out`, `opening` | sector ↔ Adjustment / Opening |
| `return_in` | document-driven: Wastage → Wastage, RepairOrder → Repair, WorkOrder → Production, StockCustodyAssignment → holder, otherwise ledger `departmentId` (references **`sectors`**) or `projectId` |
| `reserved` / `unreserved` | skipped (not physical moves) |

Notes / known approximations:

- `stock_ledgers` has **no `stockPool` column** — pool state is represented by the
  transaction types above (`quarantine_in`, `custody_in`, `qc_failed_in`, …).
- `stock_ledgers.stockCondition` is trigger-derived from the referenced `stocks` row, i.e. the
  condition of that stock line, not a per-row historical snapshot.
- `quarantine_entries.quarantineSectorId` is reference-only; quarantine is modelled as a pool
  node, not a sector.

## Performance

- `stock_ledgers` is HASH-partitioned by `(productId, sectorId)`; every query keeps the
  `productId` / `sectorId` predicates so Postgres prunes partitions. The flow query is bounded
  to ≤ 12 products.
- The 30-day default window and the link/node/event caps keep the payload bounded regardless of
  volume. Measured on the staging dataset (~45k ledger rows / 30 days): overview ≈ 280 ms,
  movements ≈ 60 ms, flow ≈ 170–240 ms.

## Tests and verification

Focused feature test (uses `RefreshDatabase` against `scm_testing`):

```bash
php artisan test --filter=StockInsightsEndpointsTest
```

It covers the auth guard plus overview/movements/flow shapes, transfer counterparty resolution,
node/link aggregation, the category rollups (in-transit net maths, direct-only totals, 422 on
unknown category keys), `productIds` scoping on `movements` and `category-summary` (unused ids
return zero rows / zero metrics), and the all-stock board (holding, in-transit and wastage
columns, totals, plus sector and product scoping).

## Frontend

Page: **Inventory → Stock Insights** (`/stock-insights`), see
`frontend/src/pages/stock/StockInsights.jsx`. Tabs: Overview (KPIs + charts),
Movement Trace (paginated table + print via the `stock_insights_summary_report` payload),
Flow Map (product chips, circular chord map, per-product timeline). The map places locations
around an ellipse in a traffic-weighted order (`orderNodesForFlow` — greedy heavy-edge chain +
2-opt chord-crossing refinement) so flows cross as little as possible; product colours follow
`PRODUCT_COLORS` in `stockInsightsUtils.js` (first 8 by volume, grey for the remainder).

Every selected movement category also adds a **dynamic tab** beside Flow Map (`StockInsightsCategoryTab`)
showing that category's metric cards (count / qty / value) from `category-summary`, with the total
movement count as a badge on the tab itself. Removing the category removes its tab and the page
falls back to Overview. Above the cards a **product-scope section** highlights what the counts are
scoped to: the Flow Map picks (coloured chips, flow picks also scope the trace table and its print),
else the hierarchy product, else the category breadcrumb, else "All products".

**Print document** (`stock_insights_summary_report`): when movement categories are selected, the
header cards are the dynamic tab's metric cards (`{ label, value }` pairs built by
`buildCategorySummaryCards()` and passed through `DocumentPdfViewerPanel` → PDF worker →
`GenericSummaryPdf`, also stored on the sealed record's snapshot) instead of the generic
Rows/In/Out/Value stats. The trace table in the PDF starts with a print-only **Sl. No.** counter
column (`alwaysVisible` in `pdfVisibility.js` so grid column preferences never hide it).

**All Stock** (`StockInsightsAllStock.jsx`) is the right-most tab: the `all-stock` board as a
server-paged grid (Sl. No. / Products / state columns / Total) with per-column totals tiles
above it. The grid body is bounded and scrolls with a **sticky header** —
`ScmDataTable`'s `fixedHeaderScrollHeight` prop applies `max-height` + `overflow: auto` to RDT's
table wrapper (not the responsiveWrapper the theme neutralises) so the pagination stays outside
the scroll area.
