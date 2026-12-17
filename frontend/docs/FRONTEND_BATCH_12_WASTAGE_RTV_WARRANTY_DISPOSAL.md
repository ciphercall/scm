# Frontend Batch 12: Wastage, RTV, Warranty, and Disposal

## 2026-08-15 — Repair, Scrap Sale, Wastage, and Vendor Return expanded print (implemented)

Same Disposal / Stock Issue pattern: landscape index PDF with **every** associated item line, plus `*SinglePrint.jsx` for identifier click and details Preview Print (`rowsPerPage: 4`).

- **Repair Orders:** `RepairOrderPrint` / `RepairOrderSinglePrint`. Line fields: product, qty, UOM, outcome, repaired/failed. No line costs (`canReadPrice` is not available in the PDF loader). Document-level estimated cost remains on the index summary.
- **Scrap Sales:** `ScrapSalePrint` / `ScrapSaleSinglePrint`. Line fields: product, qty, UOM, unit price, subtotal, note.
- **Wastage:** `WastagePrint` / `WastageSinglePrint`. Line fields: product, qty, UOM, unit cost, line value, batch.
- **Vendor Returns:** registered `vendor_return_summary_report` (`identifierValue: code`) with `VendorReturnPrint` / `VendorReturnSinglePrint`. Line fields: product, qty, UOM, unit price, total, batch, defect. `VendorReturnDetails` Preview Print uses `useDocumentPrintView` + `DocumentSinglePreviewModal` instead of `window.print()`.

Loaders: `repairOrderPrint`, `scrapSalePrint`, `wastagePrint`, `vendorReturnPrint` and matching `*SinglePrint` keys in `documentPrintComponentLoaders.js`.

## 2026-08-13 — Disposal expanded print layouts (implemented)

- **DisposalIndex Print Report** uses custom `DisposalPrint.jsx` (`printComponentKey: disposalPrint`) instead of header-only `genericSummaryPdf`. Each disposal row prints **all associated item lines** (product, qty, UOM, book value, recovery, batch) with no 4-line cap.
- **Single-document print** uses `DisposalSinglePrint.jsx` (`singlePrintComponentKey: disposalSinglePrint`): identifier click on the index and **Preview Print** on `DisposalDetails` open the shared `DocumentSinglePreviewModal` with a full paginated item table (Product, Qty, UOM, Book Value, Recovery, Batch). Details no longer calls `window.print()`.
- Config lives in `documentPrintPayloads.js` (`disposal_summary_report`, `rowsPerPage: 4`) and loaders in `documentPrintComponentLoaders.js`. List API already eager-loads `items.product`; no extra fetch is required for the summary PDF.

## 2026-08-13 — WastageIndex product-hierarchy, sector, and type filters (implemented)

- **WastageIndex** uses shared `useProductHierarchyFilters()` + `ScmProductHierarchyFields`. Hierarchy is applied on **Search** (`hierarchy.apply()`); live search typing is unchanged.
- Filter bar adds Sector (`SectorService.getSelector()`) and Wastage type (`All types` plus Damaged / Expired / Spoilage / Obsolete / Production Waste / Handling Damage / Natural Loss / Other).
- `getAll` receives `sectorId`, `wastageType`, and `...hierarchy.queryParams`. Reload deps include `hierarchy.appliedKey`. Existing status and date filters stay in place.

## 2026-08-06 — Disposal product dropdown labels (implemented)

- Disposal create/update (`DisposalForm.jsx`) product `ScmSearchableSelect` uses `renderProductOptionLabel` on `option.raw` (same pattern as Wastage/Repair Order).
- Do not pass `formatProductOptionLabel` as `formatOptionLabel` — that helper expects a product record, so react-select options (`{ value, label, raw }`) rendered as `"-"`.

## 2026-08-06 — Product selector prices for manual line unit cost (implemented)

- **Backend:** `products/selector` returns `basePrice`, `lastPurchasePrice`, and `averagePurchasePrice`.
- **Frontend:** `resolveProductUnitCostFromCatalog()` in `scmProduct.js` uses selector data first, then `getOne` if cost is still 0.

## 2026-08-06 — Manual line unit cost + product reselect (implemented)

- **Shared helper:** `resolveProductUnitCost()` in `src/utils/scmProduct.js` — used across Losses & Recovery line forms.
- **Wastage:** Already populated unit cost; clear (×) now resets product/UOM/cost fields.
- **Vendor Return (no GRN):** `handleProductChange` sets `baseUnitPrice` and `unitPrice` from catalog; product select is clearable.
- **Disposal:** Manual lines use `ScmSearchableSelect` (search + ×); `bookValue` = unit cost × quantity on product pick.
- **Stock/GRN locked rows:** Vendor Return with GRN still uses disabled product display (by design).

## Overview

Implement loss, recovery, replacement, and end-of-life inventory flows.

**Backend alignment:** `BACKEND_BATCH_12_WASTAGE_DISPOSAL_WARRANTY.md`

## Primary screens

```text
src/pages/wastage/
src/pages/vendor-return/
src/pages/warranty-claim/
src/pages/disposal/
```

## Required services

- `src/services/WastageService.js`
- `src/services/VendorReturnService.js`
- `src/services/WarrantyService.js`
- `src/services/DisposalService.js`

Recommended custom actions:

- wastage approve and process actions
- vendor return approve, dispatch, receive-resolution, and close actions
- warranty transfer, warranty claim submit/acknowledge/complete/cancel actions
- disposal approve, start, complete, and cancel actions

## UI requirements

- wastage entry and approval flow
- return-to-vendor initiation from QC or post-receipt defects
- warranty claim and replacement tracking
- disposal decision split between recovery and full write-off

## Status direction

Wastage:

- `draft`
- `pending_approval`
- `approved`
- `processed`
- `disposed`
- `cancelled`

Vendor return:

- `draft`
- `pending_approval`
- `approved`
- `dispatched`
- `replacement_pending`
- `refund_pending`
- `credit_pending`
- `closed`
- `cancelled`

Warranty:

- `draft`
- `submitted`
- `acknowledged`
- `in_process`
- `completed`
- `rejected`

Disposal:

- `draft`
- `pending_approval`
- `approved`
- `in_progress`
- `completed`
- `cancelled`

## Important rules

- RTV inventory posts on **Approve** (`pending_approval` → `approved`), not on Submit; ship and later steps do not deduct stock again.
- RTV should preserve vendor linkage from the canonical vendor master.
- Disposal must support recovery versus no-recovery decisions.
- Warranty replacement should reconnect to receipt and stock flows where backend supports it.
- Internal material return is not RTV and must remain outside this batch.

## Definition of done

- All downstream exception and recovery flows are documented with the right branching behavior.

## Current implementation status

Execution status as of March 25, 2026:

- route, menu, and permission-aware page shells are live for wastage, vendor return, warranty claim, and disposal
- Batch 02 access-control gating is active across the Batch 12 pages
- all Batch 12 pages now use live service-backed data flow instead of `scmDummyData`
- vendor return form reason values are aligned to the backend enum contract: `defective`, `damaged`, `wrong_item`, `excess_quantity`, `quality_issue`, `warranty_claim`, `other`

Backend readiness update as of March 25, 2026:

- Batch 12 backend workflow guards and stock-impact validation are hardened and covered by focused PHPUnit tests
- canonical vendor linkage for Batch 12 targets the `vendors` table consistently in runtime validation
- frontend wiring can assume `422` validation responses for invalid Batch 12 transitions instead of generic `500` failures

Current frontend coverage:

- wastage list, create/update form, details, item sync, submit, approve, cancel, and disposal handoff are wired through `WastageService`
- disposal list, create/update form, details, item sync, submit, approve, complete, and cancel are wired through `DisposalService`
- vendor return list, create/update form, details, item sync, submit, approve, ship, vendor receipt, close, and cancel are wired through `VendorReturnService`
- **VendorReturnIndex** quick-status modal uses `workflowKind="vendor-return"` with per-row `allowedActions` from `resolveVendorReturnAllowedActions()` (mirrors details-page `can*` flags). After opening, the modal re-fetches `getOne` detail and re-resolves actions so replacement RTVs at **Received By Vendor** offer **Receive Replacement** (ledger + auto-close), not premature **Close Return**. Close does not post stock; replacement and credit-note workflows must complete receive-replacement or link-credit-note first.
- warranty claim list, create/update form, details, submit, acknowledge, complete, and reject are wired through `WarrantyService`
- warranty claim create now supports optional `warrantyId` query preselection, trims required text fields before submission, and blocks impossible save attempts with a clear warning when no active warranty is available

Latest UI alignment fixes:

- **WastageForm** now stores the selected quarantine source through the backend `referenceType/referenceId` fields so update pages can prefill the source selector correctly.
- **WastageIndex**, **WastageForm**, and **WastageDetails** now follow the compact SCM summary-strip plus side-rail layout used on the completed loss-recovery modules, keep wastage list filtering server-driven, move disposal creation to the details route only, and use the shared print-preview flow instead of direct browser print.
- **Wastage searchable dropdown coverage** is now consistent across the live module: the index status filter, index workflow modal, source selector, wastage-type selector, and product selectors all use the shared `ScmSearchableSelect` typing-enabled control.
- **Wastage backend hardening** now blocks approved-record cancellation, resolves `companyId` from quarantine or stock context when sectors are missing a direct company link, validates wastage item ownership during delete/update flows, routes disposal creation through `disposal.create`, and keeps wastage list search PostgreSQL-safe by removing nonexistent product-column probes.
- **DisposalForm** now merges the linked wastage record back into the source selector on update screens and preserves `wastageItemId` when syncing items.
- **VendorReturnForm** no longer asks the user to pick a company. Company is derived from the selected sector, and the GRN reference remains a live dropdown that auto-fills vendor, sector/company, and returned item rows from GRN items.
- **VendorReturnForm create discovery (July 2026):** sector change reloads products from `GET /api/v2/sector-stock/{sector}/products` (deduped by product), clears vendor/GRN/line state, and shows the sector company name. Product/lot/batch search calls `GET /api/v2/grn` with `sectorId` plus the active criterion; the GRN Reference dropdown is populated from that response and vendor is inferred from the parent GRN or first chunk. After a GRN is selected, line items are filtered to the searched product/lot/batch only, and the product column is read-only for GRN-linked rows. Shared helpers live in `src/utils/vendorReturnGrnUtils.js` with unit coverage in `tests/unit/vendorReturnGrnUtils.test.mjs`.
- **VendorReturnController@show** now returns the linked GRN with its items so edit pages can fully prefill the GRN-driven source state.
- **VendorReturnForm** runtime drift from April 2026 was removed: the page no longer references dead `companies`, `companyService`, `nextGrns`, or `derivedCompanyId` state, and GRN selection now repopulates vendor, sector/company, and item rows directly from the normalized GRN payload.
- **WarrantyClaimIndex** now renders `WarrantyClaimPrint` correctly for the print toggle, and the warranty-claim list/detail access notices now reference `warrantyClaim` permissions instead of the generic warranty scope.
- **WarrantyService.getVendors()** now prefers `display_name`, `legal_name`, and `vendor_code`, which matches the live vendor payload returned by the SCM backend.

April 18, 2026 quick-action parity:

- **WarrantyIndex** now maps the `transfer` quick action to `WarrantyService.transferWarranty()`, and the shared modal requires a new owner name while exposing optional contact and remarks inputs.
- **WarrantyClaimIndex** now exposes `Cancel Claim` from `draft`, `submitted`, `acknowledged`, and `in_process` through `WarrantyService.cancelClaim()`, while the shared completion modal also captures `resolution`, `approvedAmount`, and `resolutionDetails`.
- **DisposalIndex** now exposes an explicit `Start Disposal` action from `approved` and passes `workflowKind="disposal"`, which activates the disposal completion inputs for `disposedTo`, `disposedToContact`, `invoiceNo`, and `recoveryValue`.
- **ActionUpdateFrom.jsx** now normalizes route-level action-map keys and scopes the old item-confirmation completion guard to `workflowKind="grn"` so disposal completion can use its own payload contract without false validation errors.

Losses-and-recovery GRN reference cross-check:

- Batch 12 keeps a single editable GRN field in Vendor Return, and it is already rendered as a live dropdown.
- Batch 21 quarantine receiving now matches that pattern by using a GRN selector instead of asking users to type the receipt reference manually.

Remaining non-blocking gaps:

- dedicated print/export handling for warranty claim details is still a placeholder action in the UI

## Wastage verification update (April 16, 2026)

- Backend regression coverage for the wastage workflow now passes in Dockerized PHP 8.3 via `tests/Feature/Batch12ApiTransitionGuardTest.php` and `tests/Feature/Batch12WorkflowHardeningTest.php`, including the new record-search regression case and the disposal-permission guard.
- Frontend production build completed with `EXIT:0` in `tmp/wastage-build-check-final.log` after the wastage redesign and shared searchable-select updates.
- Live headless Chrome review completed cleanly in `tmp/headless-wastage-review-output/2026-04-16-07-11-46-058` with screenshots for the filter dropdown, filtered index, searchable status modal, summary print, create route, update route, details route, and details print preview.
- The final review payload in `tmp/headless-wastage-review-output/2026-04-16-07-11-46-058/results.json` confirms searchable dropdown checks on the index filter rail, the index workflow modal, and the create/update forms, with no console warnings or page errors and successful seeded-draft cleanup.

### Warranty management hardening (post-batch 12)

The following fixes were applied to bring warranty and warranty-claim pages to full operational status:

**WarrantyService.js** — added 7 missing methods (`getWarranty`, `createWarranty`, `updateWarranty`, `voidWarranty`, `getProducts`, `getVendors`); changed `getWarranties()` to return `{ items, meta }` for proper paginated list rendering.

**WarrantyForm.jsx** — added `warrantyMonths` field; auto-computes `warrantyEndDate` from `warrantyStartDate + warrantyMonths`; full dark-mode styling applied to all form labels, inputs, selects, and textarea; `warrantyEndDate` is now read-only (computed).

**Permission property fixes:**
- `WarrantyClaimForm.jsx`: changed `permissions.warranty_claim.*` to `permissions.warrantyClaim.*` (matching the camelCase key in `permissions.js`).
- `WarrantyClaimIndex.jsx` and `WarrantyClaimDetails.jsx`: changed `permissions.warranty.*` to `permissions.warrantyClaim.*` for claim-specific permission checks.

**Menu entry** — added "Warranties" sidebar item under Supply Chain pointing to `/warranties` with `permissions.warranty.read`; changed "Warranty Claims" item permission from `permissions.warranty.read` to `permissions.warrantyClaim.read`.

Smoke verification:

- dedicated smoke command: `npm.cmd run smoke:batch12`
- when the shell is already inside `frontend`, run `npm.cmd run smoke:batch12` directly
- from the workspace root, run `cd frontend; npm.cmd run smoke:batch12`
- the smoke flow authenticates against the live backend, creates and transitions wastage, disposal, vendor return, and warranty claim records, and verifies the related Batch 12 create/detail pages in Playwright
- artifacts are written under `tests/artifacts/batch12/`
- latest confirmed passing artifact: `tests/artifacts/batch12/2026-03-28-19-20-40-818`
- if the local database is sparse, bootstrap the minimal fixture first with `powershell -ExecutionPolicy Bypass -File ".\Universal Docker World\udw.ps1" -Action exec -PhpVersion 8.3 -Project backend php artisan db:seed --class=Batch12LocalSmokeSeeder`

## Warranty claim form validation (May 2026)

The warranty-claim create flow (`src/pages/warranty-claim/WarrantyClaimForm.jsx`) previously fired a single combined `"Warranty, issue title, issue description, and claim type are required."` toast for any missing field, which was misleading because (a) `claimType` is initialized to `"replacement"` and the `<select>` cannot produce an empty value, and (b) the auto-selected first warranty was being written into state as a raw JS `number` while the dropdown compared against a string, so `!form.warrantyId` could fire even after a valid pick.

`handleSubmit` now performs per-field checks and returns on the first failure with a targeted message:

- `"Please select a warranty."` when `form.warrantyId` is empty.
- `"Issue title is required."` when the trimmed title is empty.
- `"Issue description is required."` when the trimmed description is empty.

The dead `!form.claimType` branch was removed (the field is always pre-populated with `"replacement"`). The auto-select branch now coerces the warranty id with `String(resolvedWarranties[0].id ?? "")` so the dropdown's `value` and the React state always agree as strings, while the submit payload still casts to `Number(form.warrantyId)` for the `createClaim(...)` URL argument. The disabled-button gating on `!hasAvailableWarranty` remains intact and continues to suppress submissions when no active warranty exists. Backend validation in `WarrantyController@createClaim` was already correct and is unchanged.

## Warranty claim stock release destination (June 2026)

- **WarrantyClaimForm** must save a selected available stock line as `items[]` on create/update so the claim can hold stock on submit and activate return-destination UI. Stock line options load from row-level `GET /api/v2/stock` (`stockService.getAll` with `productId`, `stockPool: available`, `availablePoolOnly: true`) so each option carries a real `stocks.id`; do not use `current-snapshot` (aggregated rows lack `id`). Save is blocked when available lines exist but none is selected; claims with no available stock may still save without `items`.
- **WarrantyClaimDetails** shows a persistent **Stock return destination** section when the claim has stock lines and status is `submitted`, `acknowledged`, or `in_process` (not only inside Complete/Reject/Cancel dialogs). The same selection is reused in those dialogs. Claim stock lines and return history tables use `ScmItemsTable` with `columns` (`header`/`accessor`) and `data` — not object `rows`.
- Draft claims with stock lines show a note to submit first before choosing destination.
- **WarrantyClaimIndex** bulk status modal lazy-loads the full claim via `WarrantyService.getClaim()` when opened, because the list API does not include `items` or source sector metadata. Once loaded, complete/reject/cancel show the destination picker and send `returnDestination` / `mainSectorId` on terminal actions that release hold. Claims without stock lines show an actionable empty state (edit draft, select stock line, save, then submit).
- Payload mirrors quarantine/repair: return to source sector (where stock was held) or to company main inventory.
- **Stock ledger filters:** warranty release to main inventory posts `transfer_out` at the source sector and `return_in` at the destination. Same-sector release posts `transfer_out` / `transfer_in` at the source sector. The `return_out` filter is for vendor RTV, not warranty claim release.