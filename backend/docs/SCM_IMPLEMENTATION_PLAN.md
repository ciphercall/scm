# Supply Chain Management (SCM) - Complete Implementation Plan

## Document Information
- **Version**: 1.0
- **Created Date**: January 27, 2026
- **Project**: Supply Chain Management System
- **Architecture**: Laravel 10 (Backend) + React.js/Vite (Frontend)

## Companion backend guide

For a backend-only development guide consolidated from this implementation plan, the backend batch documents, and the access-control document, see `SCM_BACKEND_DEVELOPMENT_GUIDE.md` in this same folder.

## Scope note for completion extensions

This implementation plan remains the baseline SCM plan. Some completion behaviors requested after the original plan was written, including payment priority sequencing, GRN-based payment-date automation, QC warning and override workflow, low-stock snooze and re-enable behavior, lead-time-coverage replenishment logic, and product-wise vendor scoring, are consolidated in `SCM_BACKEND_DEVELOPMENT_GUIDE.md`.

Read that companion guide together with this document when implementing the remaining SCM modules so those extensions are treated as aligned required scope, not as undocumented side features.

For easier handover to new backend developers, those completion extensions are now also broken into beginner-friendly batch documents from `BACKEND_BATCH_16_PAYMENT_DATE_AUTOMATION.md` to `BACKEND_BATCH_21_VENDOR_PRODUCT_SCORING.md`.

The later sourcing extension for normalized vendor classifications, RFQ targeting, invitation-mail delivery, and public vendor quotation submission is documented in `BACKEND_BATCH_24_VENDOR_SOURCING_PORTAL.md` and should be read with this implementation plan for the active RFQ and quotation workflow.

## Canonical structural revision (March 2026)

The original plan assumed three things that are no longer valid for the current backend direction. For all future implementation work, the following decisions supersede legacy references elsewhere in this document:

1. **Vendor is a separate business entity from the legacy distribution record set.** SCM purchasing, sourcing, QC, GRN, AP, lead-time, and scoring flows should treat `vendors` as the canonical supplier master. Legacy distribution or sales-side records should not be reused as the long-term SCM supplier table.
2. **Sector is the physical stock-holding location.** The physical operation does not use any extra storage hierarchy beyond sector roles. Sectors act as central store, operating store, quarantine, scrap, transit, or production holding locations depending on sector role. Do not introduce additional required storage entities for the current SCM rollout.
3. **SBU and Cost Center are outside the current backend scope.** Core SCM flows should run on company + sector + department + optional project. The March 19, 2026 backend cleanup removed SBU and cost-center APIs and SCM-side references.

When older sections below mention the legacy supplier model, legacy location hierarchy, or hard organizational-dimension prerequisites, follow this revision instead.

For post-implementation reconciliation of batches 16 through 21, use `BACKEND_BATCH_16_TO_21_STRUCTURE_MODIFICATIONS.md` together with this plan.

For the later code cleanup and migration sequence, use `SCM_CODE_ALIGNMENT_PLAN_VENDOR_SECTOR.md`.

## Runtime status snapshot (March 19, 2026)

The current Laravel backend now has active runtime coverage for the core SCM flow through payment-date scheduling plus the completion-extension modules that follow it.

- Batch 16 payment date automation is active runtime code.
- Batch 17 payment priority queue is active runtime code with manual priority persistence and queue APIs.
- Batch 18 QC warning and override logging is active runtime code with standards, warning logs, resolution workflow, and completion blocking.
- Batch 19 stock-alert snooze and re-enable is active runtime code with snooze history, timed restore, and reporting-aware visibility.
- Batch 20 lead-time replenishment is active runtime code with reorder policies, recommendation generation, and conversion to product request.
- Batch 21 vendor product scoring is active runtime code with scorecards, factor tables, review cycles, and scorecard APIs.
- Batch 24 vendor sourcing portal is active runtime code with normalized vendor sourcing classifications, RFQ target scope fields, invitation token and mail delivery state, and public vendor quotation portal endpoints.

Use `SCM_BACKEND_DEVELOPMENT_GUIDE.md` as the current runtime-alignment source before treating any completion-extension batch as already live.

## Receiving runtime lock (May 2026)

- Canonical path: `PO(sent) -> QC from PO lines -> GRN from passed/waived QC -> GRN adjust-from-qc finalize -> supplier invoice`.
- Invoice-from-GRN gate is strict: GRN must be `completed` and include both `adjustedAt` and `stockPostedAt`.
- Legacy `grn/{id}/verify` and putaway-era transitions are historical compatibility surfaces only and should not drive active runtime receiving UX.

---

## Table of Contents
1. [Executive Summary](#1-executive-summary)
2. [Current System Analysis](#2-current-system-analysis)
3. [Gap Analysis](#3-gap-analysis)
4. [Requirements Coverage Matrix](#4-requirements-coverage-matrix)
5. [Implementation Phases](#5-implementation-phases)
6. [Backend Implementation Plan](#6-backend-implementation-plan)
7. [Frontend Implementation Plan](#7-frontend-implementation-plan)
8. [Database Schema Design](#8-database-schema-design)
9. [API Design](#9-api-design)
10. [Timeline & Milestones](#10-timeline--milestones)
11. [Risk Management](#11-risk-management)

---

## 1. Executive Summary

### 1.1 Project Overview
This document outlines a comprehensive implementation plan to transform the existing Supply Chain system into a full-featured SCM + Purchase Management platform covering the complete procurement-to-payment cycle.

### 1.2 Target Flow
```
Product Request → Requisition (PR) → RFQ/Quotation → PO → QC (PO lines) → GRN (from QC outcomes) → 
GRN Completion (stock posting + invoice handoff) → Vendor Payment → Stock in Central Sector Store → Sector Issue (Request-based) → 
Return to Main Store → Sale/Dispose → Transfers → Wastage/Scrap → Multi-stock + Warranty + 
Production + Audit + Reports
```

### 1.3 Key Stakeholders
- Procurement Team
- Store and Sector Inventory Staff
- Quality Control Team
- Finance Department
- Sector/Department Managers
- Production Team
- Management/Executives

---

## 2. Current System Analysis

### 2.1 Existing Backend Features (Laravel)
| Module | Status | Models/Controllers |
|--------|--------|-------------------|
| **User Management** | ✅ Complete | User, Role, Permission, UserHasRoles, RoleHasPermissions |
| **Organization Setup** | ✅ Partial | Company, Sector, Department, Designation, Employee |
| **Location Management** | ✅ Complete | Country, Division, District, Upazila, Zone |
| **Product Master** | ✅ Basic | Product, Category, SubCategory, ChildCategory, Unit, QuantityType, ProductType |
| **Supplier Master Transition** | ✅ Mixed | Vendor, VendorInfo, VendorCategoryCapabilities, transitional supplier records |
| **Inventory** | ⚠️ Mixed | Inventory, Stock, StockLedger, StockAdjustment, StockTransfer |
| **Banking & Finance** | ✅ Complete | BankList, BankLedger, BankTransaction, BankTransferInfo |
| **Accounting** | ✅ Complete | AccountClass, AccountGroup, AccountSubGroup, AccountLedgerName, JournalEntry, Transaction |
| **Payments** | ✅ Complete | PaymentReceiveInfo, PaymentPayableInfo, PaymentType |
| **Audit & Logs** | ✅ Complete | AuditLog, LogActivity, UserActivity |

### 2.2 Existing Frontend Features (React.js)
| Module | Pages | Status |
|--------|-------|--------|
| **Authentication** | Login, Register, Forgot Password | ✅ Complete |
| **Dashboard** | Main Dashboard, Account Dashboard | ✅ Complete |
| **User Management** | CRUD, Roles, Permissions | ✅ Complete |
| **Organization** | Companies, Sectors, Departments, Designations, Employees | ✅ Complete |
| **Products** | Products, Categories, Sub-Categories, Child-Categories, Units | ✅ Complete |
| **Vendors / Legacy Supplier Records** | Separate vendor master plus transitional legacy supplier-facing screens | ✅ Mixed |
| **Banking** | Bank List, Bank Ledger, Bank Transfer | ✅ Complete |
| **Accounting** | Chart of Accounts (Class, Group, SubGroup, Ledger), Journal Entry | ✅ Complete |
| **Payments** | Payment Receive, Payment Payable | ✅ Complete |
| **Inventory** | Stock Adjustment | ⚠️ Basic |
| **Reports** | Payment Receive Report, Various Print Views | ⚠️ Basic |

### 2.3 Current Database Tables (83 migrations)
- Users & Permissions (5 tables)
- Organizations (5 tables)
- Locations (5 tables)
- Products (7 tables)
- Vendors plus transitional legacy supplier records
- Banking (5 tables)
- Accounting (8 tables)
- Inventory and SCM stock tables (mixed existing and new sector-based stock records)
- Audit/Logs (3 tables)

---

## 3. Gap Analysis

### 3.1 Missing Core SCM Modules

| Required Module | Current Status | Priority |
|-----------------|----------------|----------|
| **Product Request** | ✅ Active Runtime | HIGH |
| **Purchase Requisition (PR)** | ✅ Active Runtime | HIGH |
| **RFQ/Quotation** | ✅ Active Runtime | HIGH |
| **Purchase Order (PO)** | ✅ Active Runtime | HIGH |
| **Purchase Invoice** | ✅ Active Runtime | HIGH |
| **GRN (Goods Receive Note)** | ✅ Active Runtime | HIGH |
| **Quality Control (QC)** | ✅ Active Runtime | HIGH |
| **Putaway/Receive** | Historical/read-only (runtime retired) | LOW |
| **Sector Storage Consolidation** | ✅ Active Runtime | HIGH |
| **Internal Transfers** | ✅ Active Runtime | MEDIUM |
| **Issue/Dispatch** | ✅ Active Runtime | MEDIUM |
| **Return Management** | ✅ Active Runtime | MEDIUM |
| **Wastage/Scrap** | ✅ Active Runtime | MEDIUM |
| **Disposal/Sale** | ✅ Active Runtime | LOW |
| **Warranty Management** | ✅ Active Runtime | LOW |
| **Production/BOM** | ✅ Active Runtime | LOW |
| **Audit/Cycle Count** | ✅ Active Runtime | MEDIUM |
| **Workflow Engine** | ✅ Active Runtime | HIGH |

### 3.2 Enhancement Needed for Existing Modules

| Module | Enhancement Required |
|--------|---------------------|
| **Product Master** | Add: Batch/Lot, Expiry, Serial, Warranty, Reorder Level, Min/Max, Lead Time, QC Required |
| **Vendor Master** | Separate vendor from legacy supplier records, migrate SCM foreign keys to `vendors`, add AVL, rating, payment terms, tax/VAT info |
| **Inventory** | Strengthen sector-based stock, sector-role location handling, FIFO/Average costing, stock valuation |
| **Company** | Keep SCM scoped to company, sector, department, and optional project; do not reintroduce SBU or cost center into current backend work |
| **Sector** | Enhance sector as the operational store, receiving, quarantine, scrap, transit, and production location |

---

## 4. Requirements Coverage Matrix

This section provides a detailed cross-check of all requirements against the implementation plan.

### 4.1 Section A: Setup & Master Data (Foundation)

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **1) Organization Setup** | | | |
| Company | ✅ Yes | Existing `companies` table | Already implemented |
| SBU/Unit | Out of scope | Do not implement in current backend | Removed from active SCM backend scope |
| Sector/Department | ✅ Yes | Existing `sectors`, `departments` tables | Already implemented |
| Cost Center | Out of scope | Do not implement in current backend | Removed from active SCM backend scope |
| Project | ✅ Yes | New `projects` table | Phase 1 - for CAPEX tracking |
| Sector storage roles (central/quarantine/scrap/transit/production) | ✅ Yes | Sector enhancement or sector profile metadata | Canonical location model |
| In-sector location detail | Optional | Add only if later physically required | Do not block SCM rollout |
| **2) Product Master** | | | |
| SKU code | ✅ Yes | Existing `productCode` field | Already implemented |
| Category | ✅ Yes | Existing `categories` table | Already implemented |
| Brand | ✅ Yes | Category-scoped `brands` master plus `products.brandId`, with product writes restricted to brands that belong to the chosen category | Phase 1 enhancement |
| Variant | ✅ Yes | Add `variant` column to products | Phase 1 enhancement |
| UOM (pcs/kg/bag) | ✅ Yes | Existing `units` table | Already implemented |
| Barcode/QR | ✅ Yes | Add `barcode`, `qrCode` columns | Phase 1 enhancement |
| Batch/lot | ✅ Yes | Add `batchNo` column | Phase 1 enhancement |
| Expiry | ✅ Yes | Add `expiryDate` column | Phase 1 enhancement |
| Serial (optional) | ✅ Yes | Add `serialNo` column | Phase 1 enhancement |
| Warranty policy | ✅ Yes | Add `warrantyMonths`, `warrantyPolicy` | Phase 1 enhancement |
| Reorder level | ✅ Yes | Add `reorderLevel` column | Phase 1 enhancement |
| Min/Max | ✅ Yes | Add `minQuantity`, `maxQuantity` | Phase 1 enhancement |
| Lead time | ✅ Yes | Add `leadTimeDays` column | Phase 1 enhancement |
| Storage condition | ✅ Yes | Add `storageCondition` column | Phase 1 enhancement |
| QC required (yes/no) | ✅ Yes | Add `qcRequired` boolean | Phase 1 enhancement |
| QC parameters by category | ✅ Yes | New `qc_parameters` table | Phase 4 |
| Safety stock | ✅ Yes | Add `safetyStock` column | Phase 1 enhancement |
| **3) Vendor/Supplier Master** | | | |
| Supplier profile | ✅ Yes | Separate `vendors` table | Canonical SCM supplier master |
| Contacts | ✅ Yes | Existing fields | Already implemented |
| Bank info | ✅ Yes | Add `bankInfo` JSON column | Phase 1 enhancement |
| Tax/VAT | ✅ Yes | Add `tinNo`, `vatNo` columns | Phase 1 enhancement |
| Payment terms | ✅ Yes | Add `paymentTerms` column | Phase 1 enhancement |
| AVL (Approved Vendor List) | ✅ Yes | Add `isApprovedVendor` boolean | Phase 1 enhancement |
| Supplier rating | ✅ Yes | Add `rating` column | Phase 1 enhancement |
| Lead time history | ✅ Yes | New `vendor_lead_time_history` table | Phase 1 - Track per PO |
| **4) Pricing & Tax** | | | |
| Purchase price history | ✅ Yes | New `purchase_price_history` table | Phase 1 - Track per PO |
| Tax/VAT rules | ✅ Yes | New `tax_rules` table | Phase 1 |
| Discounts | ✅ Yes | Discount fields in PO/Quotation | Phase 3 |
| Freight/charges rules | ✅ Yes | New `freight_rules` table | Phase 3 |

### 4.2 Section B: Purchase Demand & Request Flow

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **1) Product Request Module** | | | |
| Request type (consumption/production/repair/capex) | ✅ Yes | `requestType` enum field | Phase 2 |
| Priority | ✅ Yes | `priority` enum field | Phase 2 |
| Required date | ✅ Yes | `requiredDate` date field | Phase 2 |
| Reason | ✅ Yes | `reason` text field | Phase 2 |
| Attachment | ✅ Yes | `attachments` JSON field | Phase 2 |
| Budget/limit check | ✅ Yes | `budgetLimit` field + validation | Phase 2 |
| Approval workflow (sector→procurement→finance) | ✅ Yes | Workflow engine integration | Phase 1 + 2 |
| **2) Purchase Requisition (PR)** | | | |
| Auto-create from approved requests | ✅ Yes | `ConvertRequestToPr` functionality | Phase 2 |
| Combine multiple requests into one PR | ✅ Yes | `requisition_requests` linking table | Phase 2 |
| PR status workflow | ✅ Yes | `status` enum with full lifecycle | Phase 2 |
| PR analytics (pending aging) | ✅ Yes | New `PrAnalyticsService` | Phase 7 |
| PR vs PO conversion rate | ✅ Yes | Dashboard KPI calculation | Phase 7 |

### 4.3 Section C: Sourcing & Quotation

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **3) RFQ / Quotation Management** | | | |
| Create RFQ from PR | ✅ Yes | `rfqs.prId` foreign key | Phase 3 |
| Send to multiple vendors | ✅ Yes | `rfq_vendors` table | Phase 3 |
| Vendor quotation entry | ✅ Yes | `vendor_quotations` table | Phase 3 |
| Price in quotation | ✅ Yes | `totalAmount`, item prices | Phase 3 |
| Lead time in quotation | ✅ Yes | `deliveryDays` field | Phase 3 |
| Payment terms in quotation | ✅ Yes | `paymentTerms` field | Phase 3 |
| Validity in quotation | ✅ Yes | `validUntil` date field | Phase 3 |
| Attachments in quotation | ✅ Yes | `attachments` JSON field | Phase 3 |
| Quotation comparison sheet | ✅ Yes | `QuotationComparison` page | Phase 3 |
| Best price comparison | ✅ Yes | Comparison algorithm | Phase 3 |
| Best delivery comparison | ✅ Yes | Comparison algorithm | Phase 3 |
| Best quality comparison | ✅ Yes | Vendor rating integration | Phase 3 |
| Committee approval | ✅ Yes | Workflow engine + `isRecommended` | Phase 3 |
| Vendor evaluation score | ✅ Yes | `score` field + calculation | Phase 3 |

### 4.4 Section D: Purchase Order + Invoice

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **4) Purchase Order (PO)** | | | |
| PO from approved quotation | ✅ Yes | `quotationId` foreign key | Phase 3 |
| Partial delivery allowed | ✅ Yes | `partialDeliveryAllowed` boolean | Phase 3 |
| Delivery date | ✅ Yes | `expectedDeliveryDate` field | Phase 3 |
| Penalty clause | ✅ Yes | `penaltyRate` field | Phase 3 |
| Warranty terms | ✅ Yes | `warrantyMonths` field | Phase 3 |
| Payment terms | ✅ Yes | `paymentTerms` field | Phase 3 |
| PO status workflow | ✅ Yes | `status` enum with full lifecycle | Phase 3 |
| **5) Supplier Invoice** | | | |
| Invoice details (no, date, tax, charges) | ✅ Yes | `supplier_invoices` table | Phase 4 |
| 3-way matching (PO vs GRN vs Invoice) | ✅ Yes | `ThreeWayMatchView` + `matchStatus` | Phase 4 |
| Debit note support | ✅ Yes | `debit_notes` table | Phase 4 |
| Credit note support | ✅ Yes | `credit_notes` table | Phase 4 |

### 4.5 Section E: Receiving

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **6) GRN (Goods Receive Note)** | | | |
| Receive against PO | ✅ Yes | `grnId` linked to `poId` | Phase 4 |
| Partial receive | ✅ Yes | `receivedQty` vs `orderedQty` tracking | Phase 4 |
| Capture batch/expiry/serial | ✅ Yes | Fields in `grn_items` table | Phase 4 |
| Over/short/damage handling | ✅ Yes | `shortQty`, `damagedQty` fields | Phase 4 |
| Attach documents (challan, invoice, packing list) | ✅ Yes | `attachments` JSON field | Phase 4 |
| **7) QC Module** | | | |
| QC plan (sampling method) | ✅ Yes | `qc_plans` table, `samplingMethod` | Phase 4 |
| Checklist | ✅ Yes | `qc_parameters` + `checklistResults` | Phase 4 |
| Tolerance rules | ✅ Yes | `tolerance` field in qc_parameters | Phase 4 |
| QC status workflow | ✅ Yes | `result` enum with full lifecycle | Phase 4 |
| Return to Vendor (RTV) | ✅ Yes | `vendor_returns` table + disposition | Phase 4 |
| Replacement tracking | ✅ Yes | `warranty_replacements` table | Phase 6 |
| Quarantine stock location | ✅ Yes | Sector role or stock status = `quarantine` | Phase 4 |
| QC report print | ✅ Yes | `PrintQcReport` page | Phase 4 |
| QC attachments | ✅ Yes | `attachments` JSON field | Phase 4 |
| **8) Receive + Completion** | | | |
| Stock posts to sector-held inventory at GRN completion | ✅ Yes | QC-adjusted GRN completion workflow | Phase 4 |
| Invoice handoff starts from completed GRN | ✅ Yes | One-click prefilled invoice from accepted quantities | Phase 4 |
| System posts stock ledger entry | ✅ Yes | `StockLedger` auto-posting | Phase 4 |

### 4.6 Section F: Vendor Payment

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **9) Accounts Payable (AP)** | | | |
| Payment request from GRN/Invoice | ✅ Yes | Existing `PaymentPayableInfo` + enhancement | Already partial |
| Payment terms (advance/partial/full) | ✅ Yes | `paymentTerms` field | Enhancement |
| Due date | ✅ Yes | `dueDate` field | Enhancement |
| Payment approval workflow | ✅ Yes | Workflow engine integration | Phase 1 + 4 |
| Voucher/ledger integration | ✅ Yes | Existing accounting module | Already implemented |
| Vendor aging report (payables aging) | ✅ Yes | New `VendorAgingReport` | Phase 7 |

### 4.7 Section G: Inventory Core

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **10) Inventory / Stock Management** | | | |
| Stock Ledger (every movement logged) | ✅ Yes | `stock_ledgers` table | Phase 5 |
| Multi-sector stock | ✅ Yes | `stocks.sectorId` field | Phase 5 |
| Central store stock | ✅ Yes | Sector role support | Phase 5 |
| Operating sector store stock | ✅ Yes | Sector role support | Phase 5 |
| Stock valuation: FIFO | ✅ Yes | `StockValuationService` | Phase 5 |
| Stock valuation: Average | ✅ Yes | `StockValuationService` | Phase 5 |
| Stock valuation: Batch-cost | ✅ Yes | `StockValuationService` | Phase 5 |
| Reorder alerts | ✅ Yes | `stock_alerts` table + notification | Phase 5 |
| Min/max alerts | ✅ Yes | `stock_alerts` integration | Phase 5 |
| Safety stock alerts | ✅ Yes | `stock_alerts` integration | Phase 5 |
| **11) Internal Transfer** | | | |
| Transfer request | ✅ Yes | `stock_transfers` status = 'draft' | Phase 5 |
| Transfer issue | ✅ Yes | `stock_transfers` status = 'dispatched' | Phase 5 |
| Transfer receive | ✅ Yes | `stock_transfers` status = 'received' | Phase 5 |
| Transit location support | ✅ Yes | In-transit sector transfer state | Phase 5 |
| Transfer approvals | ✅ Yes | Workflow engine integration | Phase 5 |
| Transfer tracking | ✅ Yes | Status + timestamps | Phase 5 |

### 4.8 Section H: Issue & Return

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **12) Issue / Material Dispatch** | | | |
| Issue from central or operating sector store | ✅ Yes | `material_issues.sectorId` | Phase 5 |
| Issue against approved request | ✅ Yes | `material_issues.requestId` FK | Phase 5 |
| Issue types (consumption/production/maintenance/project) | ✅ Yes | `issueType` enum field | Phase 5 |
| Partial issue (backorder) | ✅ Yes | `issuedQty` vs `requestedQty` + backorder tracking | Phase 5 |
| Request fulfillment status update | ✅ Yes | Auto-update request status | Phase 5 |
| **13) Return to Main Store** | | | |
| Return request | ✅ Yes | `material_returns` table | Phase 5 |
| Return approval | ✅ Yes | Workflow engine integration | Phase 5 |
| Return receive back | ✅ Yes | `material_returns` status = 'received' | Phase 5 |
| Return reason (excess/wrong/damaged/expired) | ✅ Yes | `returnType` enum field | Phase 5 |
| Condition tracking (good/damaged/scrap) | ✅ Yes | `condition` enum field | Phase 5 |

### 4.9 Section I: Disposal / Sale

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **14) Scrap / Wastage / Damage** | | | |
| Wastage entry with reason codes | ✅ Yes | `wastages` + `wastage_reasons` tables | Phase 6 |
| Scrap sector location | ✅ Yes | Sector role or stock status = `scrap` | Phase 1 |
| Approval required | ✅ Yes | Workflow engine integration | Phase 6 |
| Wastage valuation impact | ✅ Yes | Stock value reduction calculation | Phase 6 |
| Audit trail | ✅ Yes | Full audit logging | Phase 6 |
| **15) Dispose / Sale Module** | | | |
| Disposal decision workflow (committee) | ✅ Yes | Workflow engine + committee approval | Phase 6 |
| Sale order (scrap buyer) | ✅ Yes | `scrap_sales` table | Phase 6 |
| Scrap invoice | ✅ Yes | `scrap_sales` invoice generation | Phase 6 |
| Payment receive for scrap | ✅ Yes | Payment receive integration | Phase 6 |
| Disposal certificate | ✅ Yes | `disposal_certificates` table + print | Phase 6 |
| Asset/product write-off record | ✅ Yes | `write_offs` table | Phase 6 |

### 4.10 Section J: Warranty & Service

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **16) Warranty Management** | | | |
| Warranty by product/serial/batch | ✅ Yes | `warranties` table with all links | Phase 6 |
| Warranty start from GRN/Invoice date | ✅ Yes | `warrantyStartDate` + source tracking | Phase 6 |
| Claims: send to vendor/service center | ✅ Yes | `warranty_claims` table | Phase 6 |
| Replacement receive | ✅ Yes | `warranty_replacements` table | Phase 6 |
| Warranty replacement tracking | ✅ Yes | Full tracking in `warranty_claims` | Phase 6 |
| Warranty status dashboard | ✅ Yes | `WarrantyDashboard` page | Phase 6 |

### 4.11 Section K: Production / Manufacturing

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **17) Production Module** | | | |
| BOM (Bill of Materials) | ✅ Yes | `boms` table | Phase 7 |
| BOM versions | ✅ Yes | `bom_versions` table | Phase 7 |
| Production plan | ✅ Yes | `production_plans` table | Phase 7 |
| Work order | ✅ Yes | `work_orders` table | Phase 7 |
| Material issue to production | ✅ Yes | `issueType` = 'production' | Phase 5 + 7 |
| Finished goods receive to sector stock | ✅ Yes | `production_outputs` table | Phase 7 |
| Yield/variance tracking | ✅ Yes | `expectedQty` vs `actualQty` | Phase 7 |
| By-product handling | ✅ Yes | `production_byproducts` table | Phase 7 |
| Wastage from production | ✅ Yes | `production_wastages` table | Phase 7 |

### 4.12 Section L: Audit & Compliance

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **18) Audit Management** | | | |
| Cycle count plan (monthly/weekly) | ✅ Yes | `cycle_count_plans` table | Phase 6 |
| Stock count entry (sector-wise, batch-aware) | ✅ Yes | `cycle_count_items` with sector-scoped stock references | Phase 6 |
| Variance approval | ✅ Yes | `count_variances` + workflow | Phase 6 |
| Adjustment posting | ✅ Yes | Auto stock ledger adjustment | Phase 6 |
| Audit logs | ✅ Yes | Existing `audit_logs` table | Already implemented |
| Count team assignment | ✅ Yes | `cycle_counts.assignedTo` field | Phase 6 |
| Compliance reports | ✅ Yes | New compliance report module | Phase 7 |

### 4.13 Section M: Role, Approval, Security

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **19) User, Role & Permission (RBAC)** | | | |
| Module permissions (view/create/edit/delete/approve/print/export) | ✅ Yes | Existing permissions + new ones | Phase 1 enhancement |
| Row-level access (sector/company/project) | ✅ Yes | `user_data_access` table + policies | Phase 1 enhancement |
| Maker–checker (creator ≠ approver) | ✅ Yes | Workflow engine validation | Phase 1 |
| Approval delegation (acting manager) | ✅ Yes | `approval_delegations` table | Phase 1 |
| Full audit trail | ✅ Yes | Existing audit system | Already implemented |
| **20) Workflow / Approval Engine** | | | |
| Workflows per doc type | ✅ Yes | `workflows` table with `documentType` | Phase 1 |
| Rules by amount | ✅ Yes | `workflow_steps.amountThreshold` | Phase 1 |
| Rules by product category | ✅ Yes | `workflow_steps.categoryId` | Phase 1 |
| Rules by sector | ✅ Yes | `workflow_steps.sectorId` or sector-scoped approval rule | Phase 1 |
| Rules by department | ✅ Yes | `workflow_steps.departmentId` | Phase 1 |

### 4.14 Section N: Reports & Dashboards

| Requirement | Covered | Implementation Details | Notes |
|-------------|---------|------------------------|-------|
| **21) Reports** | | | |
| Stock on hand (sector/batch/expiry) | ✅ Yes | `StockOnHandReport` | Phase 7 |
| Near expiry / expired items | ✅ Yes | `NearExpiryReport` | Phase 7 |
| PR pending | ✅ Yes | `PrPendingReport` | Phase 7 |
| PO pending | ✅ Yes | `PoPendingReport` | Phase 7 |
| GRN pending | ✅ Yes | `GrnPendingReport` | Phase 7 |
| QC pending | ✅ Yes | `QcPendingReport` | Phase 7 |
| Payment pending | ✅ Yes | `PaymentPendingReport` | Phase 7 |
| Supplier performance (lead time, defect rate) | ✅ Yes | `VendorPerformanceReport` | Phase 7 |
| Consumption by sector | ✅ Yes | `SectorConsumptionReport` | Phase 7 |
| Issue vs return | ✅ Yes | `IssueVsReturnReport` | Phase 7 |
| Wastage/scrap analysis | ✅ Yes | `WastageAnalysisReport` | Phase 7 |
| Production: material vs output yield | ✅ Yes | `YieldVarianceReport` | Phase 7 |
| Payables aging | ✅ Yes | `VendorAgingReport` | Phase 7 |
| Purchase analytics | ✅ Yes | `PurchaseAnalyticsReport` | Phase 7 |
| **22) Dashboards** | | | |
| KPI: stock value | ✅ Yes | `ScmDashboard` widget | Phase 7 |
| KPI: low stock | ✅ Yes | `ScmDashboard` widget | Phase 7 |
| KPI: pending approvals | ✅ Yes | `ScmDashboard` widget | Phase 7 |
| KPI: pending QC | ✅ Yes | `ScmDashboard` widget | Phase 7 |
| KPI: pending payments | ✅ Yes | `ScmDashboard` widget | Phase 7 |
| Sector-wise consumption trend | ✅ Yes | `SectorConsumptionChart` | Phase 7 |
| Sector storage utilization | ✅ Yes | Sector-based utilization chart | Phase 7 |

### 4.15 Sector Storage Coverage

| Sector Storage Role | Covered | Implementation |
|---------------------|---------|----------------|
| Central Store | ✅ Yes | Sector marked as central receiving and stock-holding location |
| Operating Sector Store | ✅ Yes | Sector is the default consumption and issue location |
| Quarantine Hold | ✅ Yes | Sector role or sector inventory status = `quarantine` |
| Scrap Hold | ✅ Yes | Sector role or sector inventory status = `scrap` |
| Transit Hold | ✅ Yes | Sector role or sector inventory status = `transit` |
| Production Hold | ✅ Yes | Sector role or sector inventory status = `production` |

### 4.16 Summary: Requirements Coverage

| Section | Total Requirements | Covered | Coverage |
|---------|-------------------|---------|----------|
| A) Setup & Master Data | 28 | 28 | **100%** |
| B) Purchase Demand & Request | 12 | 12 | **100%** |
| C) Sourcing & Quotation | 12 | 12 | **100%** |
| D) Purchase Order + Invoice | 11 | 11 | **100%** |
| E) Receiving | 16 | 16 | **100%** |
| F) Vendor Payment | 6 | 6 | **100%** |
| G) Inventory Core | 13 | 13 | **100%** |
| H) Issue & Return | 11 | 11 | **100%** |
| I) Disposal / Sale | 10 | 10 | **100%** |
| J) Warranty & Service | 6 | 6 | **100%** |
| K) Production | 9 | 9 | **100%** |
| L) Audit & Compliance | 7 | 7 | **100%** |
| M) Role, Approval, Security | 10 | 10 | **100%** |
| N) Reports & Dashboards | 19 | 19 | **100%** |
| Sector Storage Structure | 6 | 6 | **100%** |
| **TOTAL** | **176** | **176** | **100%** |

---

## 5. Implementation Phases

### Phase 1: Foundation & Master Data Enhancement (Weeks 1-3)
- Sector Storage Foundation
- Product Master Enhancement
- Vendor Master Enhancement
- Workflow Engine Foundation
- RBAC Enhancement
- Organizational-scope cleanup confirmation

### Phase 2: Purchase Demand & Requisition (Weeks 4-6)
- Product Request Module
- Purchase Requisition (PR) Module
- Request-to-PR conversion

### Phase 3: Sourcing & Ordering (Weeks 7-9)
- RFQ/Quotation Module
- Quotation Comparison
- Purchase Order (PO) Module

### Phase 4: Receiving & Quality (Weeks 10-12)
- Supplier Invoice Module
- GRN Module
- Quality Control Module
- Putaway/Receive Module

### Phase 5: Inventory Core & Transfers (Weeks 13-15)
- Multi-Stock Engine Enhancement
- Internal Transfers
- Issue/Dispatch Module
- Return Management

### Phase 6: Advanced Features (Weeks 16-18)
- Wastage/Scrap Module
- Disposal/Sale Module
- Warranty Management
- Audit/Cycle Count Enhancement

### Phase 7: Production & Reports (Weeks 19-21)
- Production/BOM Module
- Advanced Reports
- Dashboard KPIs

### Phase 8: Testing & Deployment (Weeks 22-24)
- Integration Testing
- UAT
- Performance Optimization
- Production Deployment

---

## 5. Backend Implementation Plan

> Important: the detailed schema and frontend examples below preserve some historical planning content for traceability. When any later example conflicts with the March 2026 structural revision, treat the revision as authoritative and do not reintroduce legacy supplier mappings, extra location hierarchy, or hard SBU/cost-center dependencies.

### 5.1 Phase 1: Foundation & Master Data Enhancement

#### 5.1.1 Sector Storage Structure

**Canonical revision for current rollout:**

- Use `sectors` as the only physical inventory location entity.
- Represent central store, quarantine, scrap, transit, and production as sector role or sector inventory attributes.
- Reuse sector assignment and row-level sector access instead of introducing new location-assignment tables.
- Treat all extra-location examples below as historical planning context. Do **not** create extra storage hierarchy tables for the current SCM rollout unless the physical process later proves they are required.

**New Models:**
```
app/Models/
├── Sector.php                 # Sector with inventory-location role metadata
├── Project.php                # Project master for CAPEX tracking
├── TaxRule.php                # Tax/VAT rules configuration
├── FreightRule.php            # Freight/charges rules
├── PurchasePriceHistory.php   # Purchase price tracking per product
├── VendorLeadTimeHistory.php  # Vendor lead time tracking
└── UserDataAccess.php         # Row-level access control
```

**New Migrations:**
```
database/migrations/
├── enhance_sectors_for_inventory_roles.php
├── create_projects_table.php
├── create_tax_rules_table.php
├── create_freight_rules_table.php
├── create_purchase_price_history_table.php
├── create_vendor_lead_time_history_table.php
├── create_user_data_access_table.php
└── enhance_products_table.php
```

**New Controllers:**
```
app/Http/Controllers/Api/
├── SectorController.php
├── ProjectController.php
├── TaxRuleController.php
├── FreightRuleController.php
└── WorkflowController.php
```

#### 5.1.2 Project Setup

Projects may be used directly for CAPEX or initiative tracking without any SBU or cost-center layer.

**Migration Structure:**
```php
// projects table (for CAPEX tracking)
Schema::create('projects', function (Blueprint $table) {
    $table->id();
    $table->string('projectCode')->unique();
    $table->string('projectName');
    $table->string('projectNameBn')->nullable();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->nullable()->constrained('sectors');
    $table->date('startDate')->nullable();
    $table->date('endDate')->nullable();
    $table->decimal('budget', 15, 2)->default(0);
    $table->decimal('spent', 15, 2)->default(0);
    $table->text('description')->nullable();
    $table->enum('status', ['planning', 'active', 'on_hold', 'completed', 'cancelled'])->default('planning');
    $table->foreignId('managerId')->nullable()->constrained('employees');
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});
```

#### 5.1.3 Tax & Freight Rules

**Migration Structure:**
```php
// tax_rules table
Schema::create('tax_rules', function (Blueprint $table) {
    $table->id();
    $table->string('taxCode')->unique();
    $table->string('taxName');
    $table->enum('taxType', ['vat', 'income_tax', 'customs', 'ait', 'other']);
    $table->decimal('rate', 5, 2);  // Percentage
    $table->boolean('isInclusive')->default(false);  // Tax inclusive in price?
    $table->foreignId('categoryId')->nullable()->constrained('categories');  // Apply to specific category
    $table->date('effectiveFrom');
    $table->date('effectiveTo')->nullable();
    $table->enum('status', ['active', 'inactive'])->default('active');
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});

// freight_rules table
Schema::create('freight_rules', function (Blueprint $table) {
    $table->id();
    $table->string('ruleName');
    $table->enum('chargeType', ['flat', 'percentage', 'weight_based', 'volume_based']);
    $table->decimal('chargeValue', 15, 2);
    $table->decimal('minOrderValue', 15, 2)->nullable();  // Free shipping threshold
    $table->foreignId('vendorId')->nullable()->constrained('vendors');  // Vendor specific
    $table->foreignId('zoneId')->nullable()->constrained('zones');  // Zone specific
    $table->enum('status', ['active', 'inactive'])->default('active');
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});
```

#### 5.1.4 Price & Lead Time History

**Migration Structure:**
```php
// purchase_price_history table
Schema::create('purchase_price_history', function (Blueprint $table) {
    $table->id();
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('vendorId')->constrained('vendors');
    $table->foreignId('poId')->nullable()->constrained('purchase_orders');
    $table->decimal('unitPrice', 15, 2);
    $table->decimal('quantity', 15, 4);
    $table->string('currency')->default('BDT');
    $table->date('priceDate');
    $table->text('remarks')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    
    $table->index(['productId', 'vendorId', 'priceDate']);
});

// vendor_lead_time_history table
Schema::create('vendor_lead_time_history', function (Blueprint $table) {
    $table->id();
    $table->foreignId('vendorId')->constrained('vendors');
    $table->foreignId('poId')->constrained('purchase_orders');
    $table->foreignId('productId')->nullable()->constrained('products');
    $table->date('orderDate');
    $table->date('expectedDate');
    $table->date('actualDeliveryDate')->nullable();
    $table->integer('expectedLeadDays');
    $table->integer('actualLeadDays')->nullable();
    $table->integer('varianceDays')->nullable();  // positive = late, negative = early
    $table->text('remarks')->nullable();
    $table->timestamps();
    
    $table->index(['vendorId', 'orderDate']);
});
```

#### 5.1.5 Row-Level Access Control

**Migration Structure:**
```php
// user_data_access table (for row-level security)
Schema::create('user_data_access', function (Blueprint $table) {
    $table->id();
    $table->foreignId('userId')->constrained('users');
    $table->enum('accessType', ['sector', 'company', 'project']);
    $table->unsignedBigInteger('accessId');  // References sector_id, company_id, or project_id
    $table->boolean('canView')->default(true);
    $table->boolean('canCreate')->default(false);
    $table->boolean('canEdit')->default(false);
    $table->boolean('canDelete')->default(false);
    $table->boolean('canApprove')->default(false);
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    
    $table->unique(['userId', 'accessType', 'accessId']);
});
```

#### 5.1.6 Product Master Enhancement

**Add columns to `products` table:**
```php
// New columns for products table
$table->string('brand')->nullable();             // Brand name
$table->string('variant')->nullable();           // Product variant
$table->string('batchNo')->nullable();           // Batch/Lot number
$table->date('expiryDate')->nullable();          // Expiry date
$table->string('serialNo')->nullable();          // Serial number (optional)
$table->string('barcode')->nullable();           // Barcode
$table->string('qrCode')->nullable();            // QR Code
$table->integer('reorderLevel')->default(0);     // Reorder level
$table->integer('minQuantity')->default(0);      // Minimum quantity
$table->integer('maxQuantity')->default(0);      // Maximum quantity
$table->integer('safetyStock')->default(0);      // Safety stock level
$table->integer('leadTimeDays')->default(0);     // Lead time in days
$table->boolean('qcRequired')->default(false);   // QC required flag
$table->json('qcParameters')->nullable();        // QC parameters JSON
$table->string('storageCondition')->nullable();  // Storage condition
$table->integer('warrantyMonths')->default(0);   // Warranty period
$table->json('warrantyPolicy')->nullable();      // Warranty policy JSON
```

#### 5.1.7 Vendor Master Enhancement

**Separate Vendor from legacy supplier records and standardize SCM supplier references:**
```php
// Canonical SCM vendor master
$table->string('supplierCode')->unique();
$table->string('tinNo')->nullable();             // Tax ID
$table->string('vatNo')->nullable();             // VAT number
$table->json('bankInfo')->nullable();            // Bank account details
$table->string('paymentTerms')->nullable();      // Net 30, Net 60, etc.
$table->integer('creditLimit')->default(0);      // Credit limit
$table->boolean('isApprovedVendor')->default(false);  // AVL status
$table->decimal('rating', 3, 2)->default(0);     // Supplier rating (0-5)
$table->integer('averageLeadTime')->default(0);  // Average lead time
$table->integer('defectRate')->default(0);       // Defect rate percentage
$table->enum('vendorType', ['manufacturer', 'distributor', 'retailer', 'service']);
```

#### 5.1.8 Workflow Engine

**New Models:**
```
app/Models/
├── Workflow.php              # Workflow definition
├── WorkflowStep.php          # Steps in workflow
├── WorkflowApproval.php      # Approval records
├── ApprovalDelegation.php    # Delegation rules
└── ApprovalHistory.php       # Approval audit trail
```

**New Service:**
```
app/Services/
└── WorkflowService.php       # Workflow processing logic
```

**Migration Structure:**
```php
// workflows table
Schema::create('workflows', function (Blueprint $table) {
    $table->id();
    $table->string('workflowCode')->unique();
    $table->string('workflowName');
    $table->enum('documentType', ['product_request', 'purchase_requisition', 'rfq', 
                                  'purchase_order', 'grn', 'qc', 'payment', 
                                  'transfer', 'wastage', 'disposal', 'material_issue', 
                                  'material_return', 'stock_adjustment']);
    $table->foreignId('companyId')->nullable()->constrained('companies');
    $table->text('description')->nullable();
    $table->boolean('isActive')->default(true);
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});

// workflow_steps table
Schema::create('workflow_steps', function (Blueprint $table) {
    $table->id();
    $table->foreignId('workflowId')->constrained('workflows')->onDelete('cascade');
    $table->integer('stepOrder');  // Sequence of approval
    $table->string('stepName');
    $table->enum('approverType', ['role', 'user', 'department_head', 'manager', 'custom']);
    $table->foreignId('roleId')->nullable()->constrained('roles');
    $table->foreignId('userId')->nullable()->constrained('users');
    $table->foreignId('departmentId')->nullable()->constrained('departments');
    $table->foreignId('sectorId')->nullable()->constrained('sectors');
    $table->foreignId('categoryId')->nullable()->constrained('categories');
    $table->decimal('amountThreshold', 15, 2)->nullable();  // Trigger above this amount
    $table->decimal('amountCeiling', 15, 2)->nullable();    // Trigger below this amount
    $table->boolean('canSkip')->default(false);
    $table->boolean('requiresComment')->default(false);
    $table->integer('timeoutHours')->nullable();  // Auto-escalate after timeout
    $table->foreignId('escalateToUserId')->nullable()->constrained('users');
    $table->timestamps();
});

// approval_delegations table
Schema::create('approval_delegations', function (Blueprint $table) {
    $table->id();
    $table->foreignId('fromUserId')->constrained('users');  // Original approver
    $table->foreignId('toUserId')->constrained('users');    // Delegated approver
    $table->date('startDate');
    $table->date('endDate');
    $table->text('reason')->nullable();
    $table->boolean('isActive')->default(true);
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
});
```

### 5.2 Phase 2: Purchase Demand & Requisition

#### 5.2.1 Product Request Module

**New Models:**
```
app/Models/
├── ProductRequest.php         # Request header
├── ProductRequestItem.php     # Request line items
└── RequestApproval.php        # Request approval tracking
```

**Migration Structure:**
```php
// product_requests table
Schema::create('product_requests', function (Blueprint $table) {
    $table->id();
    $table->string('requestNo')->unique();
    $table->enum('requestType', ['consumption', 'production', 'repair', 'capex']);
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('projectId')->nullable();
    $table->enum('priority', ['low', 'medium', 'high', 'urgent'])->default('medium');
    $table->date('requiredDate');
    $table->text('reason')->nullable();
    $table->decimal('totalAmount', 15, 2)->default(0);
    $table->decimal('budgetLimit', 15, 2)->nullable();
    $table->enum('status', ['draft', 'submitted', 'pending_approval', 'approved', 
                           'partially_fulfilled', 'fulfilled', 'rejected', 'cancelled']);
    $table->json('attachments')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    $table->timestamps();
    $table->softDeletes();
});

// product_request_items table
Schema::create('product_request_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('requestId')->constrained('product_requests')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->decimal('requestedQty', 15, 4);
    $table->decimal('approvedQty', 15, 4)->nullable();
    $table->decimal('issuedQty', 15, 4)->default(0);
    $table->decimal('unitPrice', 15, 2)->nullable();
    $table->decimal('amount', 15, 2)->default(0);
    $table->text('remarks')->nullable();
    $table->enum('status', ['pending', 'approved', 'partially_issued', 'issued', 'rejected']);
    $table->timestamps();
});
```

#### 5.2.2 Purchase Requisition (PR) Module

**New Models:**
```
app/Models/
├── PurchaseRequisition.php     # PR header
├── PurchaseRequisitionItem.php # PR line items
└── RequisitionRequest.php      # Link PR to Requests
```

**Migration Structure:**
```php
// purchase_requisitions table
Schema::create('purchase_requisitions', function (Blueprint $table) {
    $table->id();
    $table->string('prNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->nullable()->constrained('sectors');
    $table->enum('prType', ['standard', 'urgent', 'blanket', 'contract']);
    $table->date('requiredDate');
    $table->decimal('totalAmount', 15, 2)->default(0);
    $table->text('justification')->nullable();
    $table->enum('status', ['draft', 'submitted', 'pending_approval', 'approved', 
                           'rfq_sent', 'po_created', 'partially_ordered', 'closed', 
                           'rejected', 'cancelled']);
    $table->json('attachments')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    $table->timestamp('closedAt')->nullable();
    $table->text('note')->nullable();
    $table->timestamps();
    $table->softDeletes();
});

// purchase_requisition_items table
Schema::create('purchase_requisition_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('prId')->constrained('purchase_requisitions')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('preferredVendorId')->nullable()->constrained('vendors');
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    $table->decimal('estimatedPrice', 15, 2)->nullable();
    $table->decimal('amount', 15, 2)->default(0);
    $table->text('specifications')->nullable();
    $table->decimal('orderedQty', 15, 4)->default(0);
    $table->enum('status', ['pending', 'rfq_sent', 'ordered', 'closed']);
    $table->timestamps();
});

// requisition_requests table (links requests to PR)
Schema::create('requisition_requests', function (Blueprint $table) {
    $table->id();
    $table->foreignId('prId')->constrained('purchase_requisitions');
    $table->foreignId('requestId')->constrained('product_requests');
    $table->timestamps();
});
```

### 5.3 Phase 3: Sourcing & Ordering

#### 5.3.1 RFQ/Quotation Module

**New Models:**
```
app/Models/
├── Rfq.php                    # RFQ header
├── RfqItem.php                # RFQ line items
├── RfqVendor.php              # Vendors invited
├── VendorQuotation.php        # Quotation header
├── VendorQuotationItem.php    # Quotation line items
└── QuotationComparison.php    # Comparison sheet
```

**Migration Structure:**
```php
// rfqs table
Schema::create('rfqs', function (Blueprint $table) {
    $table->id();
    $table->string('rfqNo')->unique();
    $table->foreignId('prId')->nullable()->constrained('purchase_requisitions');
    $table->foreignId('companyId')->constrained('companies');
    $table->string('title');
    $table->text('description')->nullable();
    $table->date('issueDate');
    $table->date('dueDate');
    $table->date('validityDate')->nullable();
    $table->enum('status', ['draft', 'sent', 'quotations_received', 'under_evaluation', 
                           'po_created', 'closed', 'cancelled']);
    $table->json('termsConditions')->nullable();
    $table->json('attachments')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});

// vendor_quotations table
Schema::create('vendor_quotations', function (Blueprint $table) {
    $table->id();
    $table->string('quotationNo');
    $table->foreignId('rfqId')->constrained('rfqs');
    $table->foreignId('vendorId')->constrained('vendors');
    $table->date('quotationDate');
    $table->date('validUntil');
    $table->decimal('totalAmount', 15, 2)->default(0);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('discountAmount', 15, 2)->default(0);
    $table->decimal('freightCharges', 15, 2)->default(0);
    $table->decimal('grandTotal', 15, 2)->default(0);
    $table->integer('deliveryDays')->nullable();
    $table->string('paymentTerms')->nullable();
    $table->text('remarks')->nullable();
    $table->json('attachments')->nullable();
    $table->enum('status', ['received', 'under_review', 'selected', 'rejected']);
    $table->boolean('isRecommended')->default(false);
    $table->decimal('score', 5, 2)->nullable();  // Evaluation score
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});
```

#### 5.3.2 Purchase Order (PO) Module

**New Models:**
```
app/Models/
├── PurchaseOrder.php          # PO header
├── PurchaseOrderItem.php      # PO line items
├── PoDeliverySchedule.php     # Delivery schedules
└── PoTerms.php                # PO terms and conditions
```

**Migration Structure:**
```php
// purchase_orders table
Schema::create('purchase_orders', function (Blueprint $table) {
    $table->id();
    $table->string('poNo')->unique();
    $table->foreignId('quotationId')->nullable()->constrained('vendor_quotations');
    $table->foreignId('prId')->nullable()->constrained('purchase_requisitions');
    $table->foreignId('vendorId')->constrained('vendors');
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->date('poDate');
    $table->date('expectedDeliveryDate');
    $table->decimal('subtotal', 15, 2)->default(0);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('discountAmount', 15, 2)->default(0);
    $table->decimal('freightCharges', 15, 2)->default(0);
    $table->decimal('otherCharges', 15, 2)->default(0);
    $table->decimal('grandTotal', 15, 2)->default(0);
    $table->string('currency')->default('BDT');
    $table->string('paymentTerms')->nullable();
    $table->integer('warrantyMonths')->nullable();
    $table->decimal('penaltyRate', 5, 2)->nullable();  // Late delivery penalty
    $table->text('deliveryAddress')->nullable();
    $table->text('billingAddress')->nullable();
    $table->json('termsConditions')->nullable();
    $table->json('attachments')->nullable();
    $table->enum('status', ['draft', 'pending_approval', 'approved', 'sent', 
                           'acknowledged', 'partially_received', 'received', 
                           'invoiced', 'closed', 'cancelled']);
    $table->boolean('partialDeliveryAllowed')->default(true);
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    $table->timestamp('sentAt')->nullable();
    $table->text('note')->nullable();
    $table->timestamps();
    $table->softDeletes();
});

// purchase_order_items table
Schema::create('purchase_order_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('poId')->constrained('purchase_orders')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->decimal('quantity', 15, 4);
    $table->decimal('unitPrice', 15, 2);
    $table->decimal('discount', 15, 2)->default(0);
    $table->decimal('taxRate', 5, 2)->default(0);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('amount', 15, 2);
    $table->decimal('receivedQty', 15, 4)->default(0);
    $table->decimal('invoicedQty', 15, 4)->default(0);
    $table->enum('status', ['pending', 'partially_received', 'received', 'over_received']);
    $table->text('remarks')->nullable();
    $table->timestamps();
});
```

### 5.4 Phase 4: Receiving & Quality

#### 5.4.1 Supplier Invoice Module

**New Models:**
```
app/Models/
├── SupplierInvoice.php        # Invoice header
├── SupplierInvoiceItem.php    # Invoice line items
├── DebitNote.php              # Debit notes
├── CreditNote.php             # Credit notes
└── ThreeWayMatch.php          # PO vs GRN vs Invoice matching
```

**Migration Structure:**
```php
// supplier_invoices table
Schema::create('supplier_invoices', function (Blueprint $table) {
    $table->id();
    $table->string('invoiceNo');
    $table->string('vendorInvoiceNo');  // Vendor's invoice number
    $table->foreignId('poId')->constrained('purchase_orders');
    $table->foreignId('vendorId')->constrained('vendors');
    $table->foreignId('companyId')->constrained('companies');
    $table->date('invoiceDate');
    $table->date('dueDate');
    $table->decimal('subtotal', 15, 2)->default(0);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('discountAmount', 15, 2)->default(0);
    $table->decimal('freightCharges', 15, 2)->default(0);
    $table->decimal('otherCharges', 15, 2)->default(0);
    $table->decimal('grandTotal', 15, 2)->default(0);
    $table->decimal('paidAmount', 15, 2)->default(0);
    $table->decimal('balanceAmount', 15, 2)->default(0);
    $table->json('attachments')->nullable();
    $table->enum('matchStatus', ['not_matched', 'partial_match', 'matched', 'variance']);
    $table->enum('status', ['draft', 'pending_approval', 'approved', 'partially_paid', 
                           'paid', 'disputed', 'cancelled']);
    $table->text('remarks')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});
```

#### 5.4.2 GRN (Goods Receive Note) Module

**New Models:**
```
app/Models/
├── GoodsReceiveNote.php       # GRN header
├── GrnItem.php                # GRN line items
├── GrnBatch.php               # Batch/Lot details
└── GrnDamage.php              # Damage/shortage records
```

**Migration Structure:**
```php
// goods_receive_notes table
Schema::create('goods_receive_notes', function (Blueprint $table) {
    $table->id();
    $table->string('grnNo')->unique();
    $table->foreignId('poId')->constrained('purchase_orders');
    $table->foreignId('vendorId')->constrained('vendors');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    $table->date('receiveDate');
    $table->string('deliveryChallanNo')->nullable();
    $table->date('challanDate')->nullable();
    $table->string('vehicleNo')->nullable();
    $table->string('driverName')->nullable();
    $table->string('driverContact')->nullable();
    $table->decimal('totalQuantity', 15, 4)->default(0);
    $table->decimal('acceptedQuantity', 15, 4)->default(0);
    $table->decimal('rejectedQuantity', 15, 4)->default(0);
    $table->decimal('shortQuantity', 15, 4)->default(0);
    $table->decimal('damagedQuantity', 15, 4)->default(0);
    $table->json('attachments')->nullable();  // Challan scan, packing list, photos
    $table->enum('qcStatus', ['pending', 'in_progress', 'passed', 'failed', 'partial']);
    $table->enum('status', ['draft', 'pending_qc', 'qc_passed', 'qc_failed', 
                           'putaway_pending', 'putaway_complete', 'closed', 'cancelled']);
    $table->text('remarks')->nullable();
    $table->foreignId('receivedBy')->constrained('users');
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});

// grn_items table
Schema::create('grn_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('grnId')->constrained('goods_receive_notes')->onDelete('cascade');
    $table->foreignId('poItemId')->constrained('purchase_order_items');
    $table->foreignId('productId')->constrained('products');
    $table->decimal('orderedQty', 15, 4);
    $table->decimal('receivedQty', 15, 4);
    $table->decimal('acceptedQty', 15, 4)->default(0);
    $table->decimal('rejectedQty', 15, 4)->default(0);
    $table->decimal('shortQty', 15, 4)->default(0);
    $table->decimal('damagedQty', 15, 4)->default(0);
    $table->string('batchNo')->nullable();
    $table->date('expiryDate')->nullable();
    $table->string('serialNo')->nullable();
    $table->enum('qcStatus', ['pending', 'passed', 'failed', 'conditional']);
    $table->text('qcRemarks')->nullable();
    $table->foreignId('dispositionSectorId')->nullable()->constrained('sectors');
    $table->timestamps();
});
```

#### 5.4.3 Quality Control (QC) Module

**New Models:**
```
app/Models/
├── QcPlan.php                 # QC plan definition
├── QcParameter.php            # QC parameters/checklist
├── QcInspection.php           # Inspection header
├── QcInspectionResult.php     # Inspection results
└── QcDisposition.php          # QC decisions (pass/fail/rework)
```

**Migration Structure:**
```php
// qc_inspections table
Schema::create('qc_inspections', function (Blueprint $table) {
    $table->id();
    $table->string('inspectionNo')->unique();
    $table->foreignId('grnId')->constrained('goods_receive_notes');
    $table->foreignId('grnItemId')->constrained('grn_items');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('qcPlanId')->nullable()->constrained('qc_plans');
    $table->date('inspectionDate');
    $table->enum('samplingMethod', ['full', 'random', 'aql', 'skip_lot']);
    $table->decimal('lotSize', 15, 4);
    $table->decimal('sampleSize', 15, 4);
    $table->decimal('acceptedQty', 15, 4)->default(0);
    $table->decimal('rejectedQty', 15, 4)->default(0);
    $table->json('checklistResults')->nullable();
    $table->enum('result', ['pending', 'passed', 'failed', 'rework', 'conditional_pass']);
    $table->text('failureReason')->nullable();
    $table->enum('disposition', ['accept', 'reject', 'return_to_vendor', 'quarantine', 'rework']);
    $table->foreignId('dispositionSectorId')->nullable()->constrained('sectors');
    $table->json('attachments')->nullable();  // QC report, photos
    $table->foreignId('inspectedBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    $table->text('remarks')->nullable();
    $table->timestamps();
    $table->softDeletes();
});
```

#### 5.4.4 Putaway/Receive Module

**New Models:**
```
app/Models/
├── Putaway.php                # Putaway header
├── PutawayItem.php            # Putaway line items
└── StockEntry.php             # Stock ledger entry
```

**Migration Structure:**
```php
// putaways table
Schema::create('putaways', function (Blueprint $table) {
    $table->id();
    $table->string('putawayNo')->unique();
    $table->foreignId('grnId')->constrained('goods_receive_notes');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->date('putawayDate');
    $table->enum('status', ['pending', 'in_progress', 'completed', 'cancelled']);
    $table->foreignId('assignedTo')->nullable()->constrained('users');
    $table->foreignId('completedBy')->nullable()->constrained('users');
    $table->timestamp('completedAt')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});

// putaway_items table
Schema::create('putaway_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('putawayId')->constrained('putaways')->onDelete('cascade');
    $table->foreignId('grnItemId')->constrained('grn_items');
    $table->foreignId('productId')->constrained('products');
    $table->decimal('quantity', 15, 4);
    $table->string('batchNo')->nullable();
    $table->date('expiryDate')->nullable();
    $table->string('serialNo')->nullable();
    $table->enum('status', ['pending', 'completed']);
    $table->timestamp('completedAt')->nullable();
    $table->timestamps();
});
```

### 5.5 Phase 5: Inventory Core & Transfers

#### 5.5.1 Multi-Stock Engine Enhancement

**New/Enhanced Models:**
```
app/Models/
├── Stock.php                  # Current stock by location
├── StockLedger.php            # Stock movement history
├── StockValuation.php         # Stock valuation (FIFO/Average)
└── StockAlert.php             # Reorder/expiry alerts
```

**Migration Structure:**
```php
// stocks table (current stock by location)
Schema::create('stocks', function (Blueprint $table) {
    $table->id();
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->string('batchNo')->nullable();
    $table->date('expiryDate')->nullable();
    $table->string('serialNo')->nullable();
    $table->decimal('quantity', 15, 4)->default(0);
    $table->decimal('reservedQty', 15, 4)->default(0);
    $table->decimal('availableQty', 15, 4)->default(0);
    $table->decimal('inTransitQty', 15, 4)->default(0);
    $table->decimal('unitCost', 15, 2)->default(0);  // For valuation
    $table->decimal('totalValue', 15, 2)->default(0);
    $table->enum('condition', ['good', 'damaged', 'expired', 'quarantine']);
    $table->timestamps();
    
    $table->unique(['productId', 'sectorId', 'batchNo']);
});

// stock_ledgers table (movement history)
Schema::create('stock_ledgers', function (Blueprint $table) {
    $table->id();
    $table->foreignId('stockId')->constrained('stocks');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->string('batchNo')->nullable();
    $table->date('transactionDate');
    $table->enum('transactionType', ['grn', 'issue', 'return', 'transfer_in', 
                                     'transfer_out', 'adjustment', 'wastage', 
                                     'production_in', 'production_out', 'sale']);
    $table->string('referenceNo');  // GRN No, Issue No, etc.
    $table->string('referenceType');  // grn, issue, transfer, etc.
    $table->unsignedBigInteger('referenceId');
    $table->decimal('inQty', 15, 4)->default(0);
    $table->decimal('outQty', 15, 4)->default(0);
    $table->decimal('balanceQty', 15, 4);
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalCost', 15, 2)->default(0);
    $table->text('remarks')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    
    $table->index(['productId', 'sectorId', 'transactionDate']);
});
```

#### 5.5.2 Internal Transfer Module

**New Models:**
```
app/Models/
├── StockTransfer.php          # Transfer header
├── StockTransferItem.php      # Transfer line items
└── TransferTransitState.php   # In-transit tracking
```

**Migration Structure:**
```php
// stock_transfers table
Schema::create('stock_transfers', function (Blueprint $table) {
    $table->id();
    $table->string('transferNo')->unique();
    $table->enum('transferType', ['central_to_sector', 'sector_to_sector', 'sector_to_central']);
    $table->foreignId('fromSectorId')->constrained('sectors');
    $table->foreignId('toSectorId')->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    $table->date('requestDate');
    $table->date('expectedDate')->nullable();
    $table->date('dispatchDate')->nullable();
    $table->date('receiveDate')->nullable();
    $table->decimal('totalQuantity', 15, 4)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    $table->text('reason')->nullable();
    $table->enum('status', ['draft', 'pending_approval', 'approved', 'dispatched', 
                           'in_transit', 'partially_received', 'received', 
                           'cancelled', 'rejected']);
    $table->json('attachments')->nullable();
    $table->foreignId('requestedBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->foreignId('dispatchedBy')->nullable()->constrained('users');
    $table->foreignId('receivedBy')->nullable()->constrained('users');
    $table->text('remarks')->nullable();
    $table->timestamps();
    $table->softDeletes();
});

// stock_transfer_items table
Schema::create('stock_transfer_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('transferId')->constrained('stock_transfers')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->string('batchNo')->nullable();
    $table->decimal('requestedQty', 15, 4);
    $table->decimal('dispatchedQty', 15, 4)->default(0);
    $table->decimal('receivedQty', 15, 4)->default(0);
    $table->decimal('shortQty', 15, 4)->default(0);
    $table->decimal('damagedQty', 15, 4)->default(0);
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->enum('status', ['pending', 'dispatched', 'received', 'short_received']);
    $table->text('remarks')->nullable();
    $table->timestamps();
});
```

#### 5.5.3 Issue/Dispatch Module

**New Models:**
```
app/Models/
├── MaterialIssue.php          # Issue header
├── MaterialIssueItem.php      # Issue line items
└── IssueReturn.php            # Return from issue
```

**Migration Structure:**
```php
// material_issues table
Schema::create('material_issues', function (Blueprint $table) {
    $table->id();
    $table->string('issueNo')->unique();
    $table->foreignId('requestId')->nullable()->constrained('product_requests');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('projectId')->nullable();
    $table->enum('issueType', ['consumption', 'production', 'maintenance', 
                               'project', 'transfer']);
    $table->date('issueDate');
    $table->decimal('totalQuantity', 15, 4)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    $table->enum('status', ['draft', 'pending_approval', 'approved', 'issued', 
                           'partially_returned', 'closed', 'cancelled']);
    $table->json('attachments')->nullable();
    $table->foreignId('issuedBy')->constrained('users');
    $table->foreignId('receivedBy')->nullable()->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->text('remarks')->nullable();
    $table->timestamps();
    $table->softDeletes();
});

// material_issue_items table
Schema::create('material_issue_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('issueId')->constrained('material_issues')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->string('batchNo')->nullable();
    $table->decimal('requestedQty', 15, 4);
    $table->decimal('issuedQty', 15, 4)->default(0);
    $table->decimal('returnedQty', 15, 4)->default(0);
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalCost', 15, 2)->default(0);
    $table->enum('status', ['pending', 'issued', 'partially_returned', 'returned']);
    $table->text('remarks')->nullable();
    $table->timestamps();
});
```

#### 5.5.4 Return Management Module

**New Models:**
```
app/Models/
├── MaterialReturn.php         # Return header
├── MaterialReturnItem.php     # Return line items
└── ReturnDisposition.php      # Return decisions
```

**Migration Structure:**
```php
// material_returns table
Schema::create('material_returns', function (Blueprint $table) {
    $table->id();
    $table->string('returnNo')->unique();
    $table->foreignId('issueId')->nullable()->constrained('material_issues');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->enum('returnType', ['excess', 'wrong_item', 'damaged', 'expired', 'not_needed']);
    $table->date('returnDate');
    $table->decimal('totalQuantity', 15, 4)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    $table->enum('status', ['draft', 'pending_approval', 'approved', 'received', 
                           'inspected', 'restocked', 'scrapped', 'cancelled']);
    $table->json('attachments')->nullable();
    $table->foreignId('returnedBy')->constrained('users');
    $table->foreignId('receivedBy')->nullable()->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->text('remarks')->nullable();
    $table->timestamps();
    $table->softDeletes();
});

// material_return_items table
Schema::create('material_return_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('returnId')->constrained('material_returns')->onDelete('cascade');
    $table->foreignId('issueItemId')->nullable()->constrained('material_issue_items');
    $table->foreignId('productId')->constrained('products');
    $table->decimal('returnedQty', 15, 4);
    $table->enum('condition', ['good', 'damaged', 'expired', 'scrap']);
    $table->string('batchNo')->nullable();
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->enum('disposition', ['restock', 'quarantine', 'scrap', 'dispose']);
    $table->text('remarks')->nullable();
    $table->timestamps();
});
```

### 5.6 Phase 6: Advanced Features

#### 5.6.1 Wastage/Scrap Module

**New Models:**
```
app/Models/
├── Wastage.php                # Wastage header
├── WastageItem.php            # Wastage line items
└── WastageReason.php          # Reason codes
```

**Migration Structure:**
```php
// wastages table
Schema::create('wastages', function (Blueprint $table) {
    $table->id();
    $table->string('wastageNo')->unique();
    $table->foreignId('sectorId')->constrained('sectors');
    $table->enum('wastageType', ['damaged', 'expired', 'obsolete', 'production_loss', 
                                  'handling_loss', 'natural_loss']);
    $table->date('wastageDate');
    $table->decimal('totalQuantity', 15, 4)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    $table->decimal('recoveryValue', 15, 2)->default(0);  // Scrap value if any
    $table->enum('status', ['draft', 'pending_approval', 'approved', 'processed', 
                           'disposed', 'cancelled']);
    $table->json('attachments')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->foreignId('disposedBy')->nullable()->constrained('users');
    $table->text('remarks')->nullable();
    $table->timestamps();
    $table->softDeletes();
});
```

#### 5.6.2 Vendor Return (RTV) Module

**New Models:**
```
app/Models/
├── VendorReturn.php           # Return to Vendor header
├── VendorReturnItem.php       # Return line items
└── VendorReplacement.php      # Replacement tracking
```

**Migration Structure:**
```php
// vendor_returns table
Schema::create('vendor_returns', function (Blueprint $table) {
    $table->id();
    $table->string('rtvNo')->unique();
    $table->foreignId('vendorId')->constrained('vendors');
    $table->foreignId('grnId')->nullable()->constrained('goods_receive_notes');
    $table->foreignId('qcInspectionId')->nullable()->constrained('qc_inspections');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    $table->date('returnDate');
    $table->enum('returnReason', ['qc_failed', 'damaged', 'wrong_item', 'expired', 
                                   'defective', 'warranty_claim', 'other']);
    $table->decimal('totalQuantity', 15, 4)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    $table->enum('expectedResolution', ['replacement', 'credit_note', 'refund']);
    $table->enum('status', ['draft', 'pending_approval', 'approved', 'sent', 
                           'acknowledged', 'replacement_received', 'credit_received', 
                           'closed', 'cancelled']);
    $table->date('sentDate')->nullable();
    $table->string('courierDetails')->nullable();
    $table->json('attachments')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->text('remarks')->nullable();
    $table->timestamps();
    $table->softDeletes();
});

// vendor_return_items table
Schema::create('vendor_return_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('vendorReturnId')->constrained('vendor_returns')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('grnItemId')->nullable()->constrained('grn_items');
    $table->decimal('returnQty', 15, 4);
    $table->decimal('unitPrice', 15, 2)->default(0);
    $table->decimal('amount', 15, 2)->default(0);
    $table->string('batchNo')->nullable();
    $table->string('serialNo')->nullable();
    $table->text('defectDescription')->nullable();
    $table->timestamps();
});
```

#### 5.6.3 Disposal/Sale Module

**New Models:**
```
app/Models/
├── Disposal.php               # Disposal header
├── DisposalItem.php           # Disposal line items
├── DisposalCertificate.php    # Disposal certificates
├── WriteOff.php               # Asset/Product write-off records
├── ScrapSale.php              # Scrap sale orders
├── ScrapSaleItem.php          # Scrap sale line items
└── ScrapBuyer.php             # Scrap buyers master
```

**Migration Structure:**
```php
// disposals table
Schema::create('disposals', function (Blueprint $table) {
    $table->id();
    $table->string('disposalNo')->unique();
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    $table->enum('disposalType', ['scrap_sale', 'donation', 'destruction', 'auction', 'other']);
    $table->date('disposalDate');
    $table->decimal('totalQuantity', 15, 4)->default(0);
    $table->decimal('bookValue', 15, 2)->default(0);      // Original value
    $table->decimal('disposalValue', 15, 2)->default(0);  // Sale/Recovery value
    $table->decimal('lossAmount', 15, 2)->default(0);     // Write-off amount
    $table->text('reason')->nullable();
    $table->enum('status', ['draft', 'pending_committee', 'committee_approved', 
                           'pending_disposal', 'disposed', 'cancelled']);
    $table->json('committeeMembers')->nullable();  // Approval committee
    $table->json('attachments')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('committeeApprovedAt')->nullable();
    $table->text('remarks')->nullable();
    $table->timestamps();
    $table->softDeletes();
});

// disposal_certificates table
Schema::create('disposal_certificates', function (Blueprint $table) {
    $table->id();
    $table->string('certificateNo')->unique();
    $table->foreignId('disposalId')->constrained('disposals');
    $table->date('certificateDate');
    $table->text('certificateDetails');
    $table->enum('disposalMethod', ['sold', 'destroyed', 'donated', 'auctioned']);
    $table->string('witnessName')->nullable();
    $table->string('witnessDesignation')->nullable();
    $table->json('signatures')->nullable();  // Digital signature details
    $table->json('attachments')->nullable();  // Photos, documents
    $table->foreignId('issuedBy')->constrained('users');
    $table->timestamps();
});

// write_offs table
Schema::create('write_offs', function (Blueprint $table) {
    $table->id();
    $table->string('writeOffNo')->unique();
    $table->enum('writeOffType', ['product', 'asset', 'inventory_adjustment']);
    $table->foreignId('disposalId')->nullable()->constrained('disposals');
    $table->foreignId('wastageId')->nullable()->constrained('wastages');
    $table->foreignId('productId')->nullable()->constrained('products');
    $table->date('writeOffDate');
    $table->decimal('quantity', 15, 4)->default(0);
    $table->decimal('bookValue', 15, 2)->default(0);
    $table->decimal('recoveredValue', 15, 2)->default(0);
    $table->decimal('writeOffAmount', 15, 2)->default(0);
    $table->text('reason');
    $table->foreignId('journalEntryId')->nullable();  // Link to accounting entry
    $table->enum('status', ['draft', 'pending_approval', 'approved', 'posted', 'cancelled']);
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->text('remarks')->nullable();
    $table->timestamps();
    $table->softDeletes();
});

// scrap_buyers table
Schema::create('scrap_buyers', function (Blueprint $table) {
    $table->id();
    $table->string('buyerCode')->unique();
    $table->string('buyerName');
    $table->string('contactPerson')->nullable();
    $table->string('phone')->nullable();
    $table->string('email')->nullable();
    $table->text('address')->nullable();
    $table->string('tinNo')->nullable();
    $table->enum('status', ['active', 'inactive'])->default('active');
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});

// scrap_sales table
Schema::create('scrap_sales', function (Blueprint $table) {
    $table->id();
    $table->string('saleNo')->unique();
    $table->foreignId('disposalId')->constrained('disposals');
    $table->foreignId('buyerId')->constrained('scrap_buyers');
    $table->date('saleDate');
    $table->decimal('totalQuantity', 15, 4)->default(0);
    $table->decimal('totalAmount', 15, 2)->default(0);
    $table->decimal('receivedAmount', 15, 2)->default(0);
    $table->decimal('pendingAmount', 15, 2)->default(0);
    $table->enum('paymentStatus', ['pending', 'partial', 'paid']);
    $table->enum('status', ['draft', 'confirmed', 'delivered', 'paid', 'cancelled']);
    $table->json('attachments')->nullable();  // Invoice, receipts
    $table->foreignId('createdBy')->constrained('users');
    $table->text('remarks')->nullable();
    $table->timestamps();
    $table->softDeletes();
});
```

#### 5.6.4 Warranty Management Module

**New Models:**
```
app/Models/
├── Warranty.php               # Warranty registration
├── WarrantyClaim.php          # Warranty claims
├── WarrantyReplacement.php    # Replacement tracking
└── ServiceCenter.php          # Service centers master
```

**Migration Structure:**
```php
// warranties table
Schema::create('warranties', function (Blueprint $table) {
    $table->id();
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('grnId')->nullable()->constrained('goods_receive_notes');
    $table->foreignId('invoiceId')->nullable()->constrained('supplier_invoices');
    $table->string('serialNo')->nullable();
    $table->string('batchNo')->nullable();
    $table->date('warrantyStartDate');
    $table->date('warrantyEndDate');
    $table->integer('warrantyMonths');
    $table->enum('warrantyType', ['manufacturer', 'vendor', 'extended']);
    $table->json('coverageDetails')->nullable();
    $table->enum('status', ['active', 'expired', 'claimed', 'voided']);
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});

// warranty_claims table
Schema::create('warranty_claims', function (Blueprint $table) {
    $table->id();
    $table->string('claimNo')->unique();
    $table->foreignId('warrantyId')->constrained('warranties');
    $table->date('claimDate');
    $table->text('issueDescription');
    $table->enum('claimType', ['repair', 'replacement', 'refund']);
    $table->enum('status', ['submitted', 'in_review', 'approved', 'rejected', 
                           'sent_for_service', 'resolved', 'closed']);
    $table->foreignId('serviceCenterId')->nullable()->constrained('service_centers');
    $table->date('sentDate')->nullable();
    $table->date('receivedDate')->nullable();
    $table->text('resolutionDetails')->nullable();
    $table->json('attachments')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});
```

### 5.7 Phase 7: Production & Reports

#### 5.7.1 Production/BOM Module

**New Models:**
```
app/Models/
├── Bom.php                    # Bill of Materials
├── BomItem.php                # BOM line items
├── BomVersion.php             # BOM versions
├── ProductionPlan.php         # Production planning
├── WorkOrder.php              # Work orders
├── WorkOrderItem.php          # Work order items
├── ProductionOutput.php       # Finished goods output
├── ProductionByproduct.php    # By-product handling
└── ProductionWastage.php      # Production wastage
```

**Migration Structure:**
```php
// boms table (Bill of Materials)
Schema::create('boms', function (Blueprint $table) {
    $table->id();
    $table->string('bomCode')->unique();
    $table->string('bomName');
    $table->foreignId('finishedProductId')->constrained('products');  // Output product
    $table->foreignId('companyId')->constrained('companies');
    $table->decimal('outputQuantity', 15, 4)->default(1);  // Standard batch size
    $table->string('outputUom')->nullable();
    $table->text('description')->nullable();
    $table->enum('status', ['draft', 'active', 'inactive', 'obsolete'])->default('draft');
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});

// bom_items table (Raw materials in BOM)
Schema::create('bom_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('bomId')->constrained('boms')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');  // Raw material
    $table->decimal('quantity', 15, 4);  // Quantity per batch
    $table->string('uom')->nullable();
    $table->decimal('wastagePercent', 5, 2)->default(0);  // Expected wastage %
    $table->boolean('isOptional')->default(false);
    $table->text('remarks')->nullable();
    $table->timestamps();
});

// bom_versions table
Schema::create('bom_versions', function (Blueprint $table) {
    $table->id();
    $table->foreignId('bomId')->constrained('boms');
    $table->string('versionNo');
    $table->date('effectiveFrom');
    $table->date('effectiveTo')->nullable();
    $table->json('bomSnapshot');  // JSON copy of BOM at this version
    $table->text('changeReason')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
});

// work_orders table
Schema::create('work_orders', function (Blueprint $table) {
    $table->id();
    $table->string('workOrderNo')->unique();
    $table->foreignId('bomId')->constrained('boms');
    $table->foreignId('productionPlanId')->nullable()->constrained('production_plans');
    $table->foreignId('sectorId')->constrained('sectors');  // Production location
    $table->foreignId('companyId')->constrained('companies');
    $table->date('plannedStartDate');
    $table->date('plannedEndDate');
    $table->date('actualStartDate')->nullable();
    $table->date('actualEndDate')->nullable();
    $table->decimal('plannedQuantity', 15, 4);
    $table->decimal('producedQuantity', 15, 4)->default(0);
    $table->decimal('wastageQuantity', 15, 4)->default(0);
    $table->decimal('expectedYield', 5, 2)->default(100);  // Expected yield %
    $table->decimal('actualYield', 5, 2)->nullable();      // Actual yield %
    $table->decimal('variancePercent', 5, 2)->nullable();  // Yield variance
    $table->enum('status', ['draft', 'planned', 'released', 'in_progress', 
                           'completed', 'closed', 'cancelled'])->default('draft');
    $table->text('remarks')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});

// production_outputs table (Finished goods receipt)
Schema::create('production_outputs', function (Blueprint $table) {
    $table->id();
    $table->string('outputNo')->unique();
    $table->foreignId('workOrderId')->constrained('work_orders');
    $table->foreignId('productId')->constrained('products');  // Finished product
    $table->foreignId('sectorId')->constrained('sectors');
    $table->date('outputDate');
    $table->decimal('quantity', 15, 4);
    $table->string('batchNo')->nullable();
    $table->date('manufacturingDate')->nullable();
    $table->date('expiryDate')->nullable();
    $table->decimal('unitCost', 15, 2)->default(0);  // Calculated cost
    $table->enum('qcStatus', ['pending', 'passed', 'failed'])->default('pending');
    $table->enum('status', ['draft', 'pending_qc', 'received', 'cancelled']);
    $table->foreignId('receivedBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});

// production_byproducts table
Schema::create('production_byproducts', function (Blueprint $table) {
    $table->id();
    $table->foreignId('workOrderId')->constrained('work_orders');
    $table->foreignId('productId')->constrained('products');  // Byproduct
    $table->foreignId('sectorId')->constrained('sectors');
    $table->date('outputDate');
    $table->decimal('quantity', 15, 4);
    $table->string('batchNo')->nullable();
    $table->decimal('estimatedValue', 15, 2)->default(0);
    $table->enum('disposition', ['stock', 'sale', 'waste', 'recycle']);
    $table->enum('status', ['received', 'disposed', 'sold']);
    $table->text('remarks')->nullable();
    $table->foreignId('receivedBy')->constrained('users');
    $table->timestamps();
});

// production_wastages table
Schema::create('production_wastages', function (Blueprint $table) {
    $table->id();
    $table->foreignId('workOrderId')->constrained('work_orders');
    $table->foreignId('productId')->nullable()->constrained('products');
    $table->enum('wastageType', ['material_loss', 'defective', 'spillage', 
                                  'process_loss', 'quality_reject']);
    $table->date('wastageDate');
    $table->decimal('quantity', 15, 4);
    $table->decimal('estimatedValue', 15, 2)->default(0);
    $table->text('reason');
    $table->foreignId('reportedBy')->constrained('users');
    $table->timestamps();
});
```

#### 5.7.2 Audit/Cycle Count Module

**New Models:**
```
app/Models/
├── CycleCountPlan.php         # Cycle count plan
├── CycleCount.php             # Cycle count header
├── CycleCountItem.php         # Cycle count items
├── CountVariance.php          # Variance records
├── CountAdjustment.php        # Adjustment approvals
└── ComplianceReport.php       # Compliance reports
```

**Migration Structure:**
```php
// cycle_count_plans table
Schema::create('cycle_count_plans', function (Blueprint $table) {
    $table->id();
    $table->string('planCode')->unique();
    $table->string('planName');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    $table->enum('countType', ['annual', 'quarterly', 'monthly', 'abc_based', 'random']);
    $table->date('plannedStartDate');
    $table->date('plannedEndDate');
    $table->text('description')->nullable();
    $table->enum('status', ['planned', 'in_progress', 'completed', 'cancelled']);
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});

// cycle_counts table (Count sessions)
Schema::create('cycle_counts', function (Blueprint $table) {
    $table->id();
    $table->string('countNo')->unique();
    $table->foreignId('planId')->nullable()->constrained('cycle_count_plans');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->date('countDate');
    $table->foreignId('countTeamLead')->constrained('users');
    $table->json('teamMembers')->nullable();  // Array of user IDs
    $table->enum('status', ['assigned', 'counting', 'pending_review', 
                           'approved', 'adjusted', 'completed']);
    $table->text('remarks')->nullable();
    $table->timestamps();
    $table->softDeletes();
});

// cycle_count_items table
Schema::create('cycle_count_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('cycleCountId')->constrained('cycle_counts')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->string('batchNo')->nullable();
    $table->decimal('systemQty', 15, 4);  // Expected quantity
    $table->decimal('countedQty', 15, 4)->nullable();  // Actual count
    $table->decimal('variance', 15, 4)->nullable();    // Difference
    $table->decimal('variancePercent', 5, 2)->nullable();
    $table->enum('varianceStatus', ['within_tolerance', 'over_tolerance', 'critical'])->nullable();
    $table->text('varianceReason')->nullable();
    $table->foreignId('countedBy')->nullable()->constrained('users');
    $table->dateTime('countedAt')->nullable();
    $table->timestamps();
});

// count_adjustments table (Variance approval & adjustment)
Schema::create('count_adjustments', function (Blueprint $table) {
    $table->id();
    $table->string('adjustmentNo')->unique();
    $table->foreignId('cycleCountId')->constrained('cycle_counts');
    $table->foreignId('cycleCountItemId')->constrained('cycle_count_items');
    $table->decimal('adjustmentQty', 15, 4);
    $table->enum('adjustmentType', ['increase', 'decrease']);
    $table->decimal('adjustmentValue', 15, 2);  // Financial impact
    $table->text('reason');
    $table->enum('status', ['pending', 'approved', 'rejected', 'posted']);
    $table->foreignId('requestedBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->dateTime('approvedAt')->nullable();
    $table->foreignId('postedBy')->nullable()->constrained('users');
    $table->dateTime('postedAt')->nullable();
    $table->timestamps();
});

// compliance_reports table
Schema::create('compliance_reports', function (Blueprint $table) {
    $table->id();
    $table->string('reportCode')->unique();
    $table->string('reportName');
    $table->enum('reportType', [
        'stock_audit', 'expiry_compliance', 'storage_compliance',
        'vendor_compliance', 'qc_compliance', 'regulatory_audit',
        'internal_audit', 'external_audit'
    ]);
    $table->foreignId('sectorId')->nullable()->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    $table->date('reportDate');
    $table->date('periodStart');
    $table->date('periodEnd');
    $table->json('findings')->nullable();           // Array of findings
    $table->json('recommendations')->nullable();    // Array of recommendations
    $table->json('corrective_actions')->nullable(); // Array of corrective actions
    $table->enum('complianceStatus', ['compliant', 'non_compliant', 
                                       'partial', 'not_assessed']);
    $table->decimal('complianceScore', 5, 2)->nullable();  // 0-100 score
    $table->string('auditorName')->nullable();
    $table->string('auditorOrganization')->nullable();
    $table->text('summary')->nullable();
    $table->enum('status', ['draft', 'submitted', 'reviewed', 'closed']);
    $table->foreignId('preparedBy')->constrained('users');
    $table->foreignId('reviewedBy')->nullable()->constrained('users');
    $table->dateTime('reviewedAt')->nullable();
    $table->timestamps();
    $table->softDeletes();
});
```

### 5.8 Services Layer

**New Services:**
```
app/Services/
├── WorkflowService.php        # Workflow processing
├── InventoryService.php       # Inventory operations
├── StockService.php           # Stock management
├── ProcurementService.php     # Procurement operations
├── QcService.php              # QC operations
├── ReportService.php          # Report generation
├── NotificationService.php    # Notifications
├── AuditService.php           # Audit logging
└── IntegrationService.php     # External integrations
```

---

## 6. Frontend Implementation Plan

### 6.1 Phase 1: Foundation & Master Data Enhancement

#### 6.1.1 New Pages Structure
```
src/pages/
├── sectors/
│   ├── SectorInventoryProfile.jsx
│   ├── SectorStorageSettings.jsx
│   └── SectorInventoryDetails.jsx
├── projects/
│   ├── ProjectIndex.jsx
│   └── ProjectForm.jsx
├── vendors/
│   ├── VendorIndex.jsx
│   ├── VendorForm.jsx
│   └── VendorDetails.jsx
└── workflow/
    ├── WorkflowIndex.jsx
    ├── WorkflowForm.jsx
    └── ApprovalDashboard.jsx
```

#### 6.1.2 New Services
```
src/services/
├── SectorService.js
├── ProjectService.js
├── VendorService.js
└── WorkflowService.js
```

#### 6.1.3 Product Enhancement
**Update existing Product pages:**
- Add batch/lot fields
- Add expiry date picker
- Add serial number tracking
- Add QC required toggle
- Add warranty configuration
- Add reorder level settings

### 6.2 Phase 2: Purchase Demand & Requisition

#### 6.2.1 Product Request Pages
```
src/pages/product-request/
├── ProductRequestIndex.jsx    # List with filters & status tabs
├── ProductRequestForm.jsx     # Create new request
├── ProductRequestUpdate.jsx   # Edit request
├── ProductRequestDetails.jsx  # View with approval actions
├── PrintProductRequest.jsx    # Print view
└── components/
    ├── RequestItemsTable.jsx
    ├── RequestApprovalFlow.jsx
    └── RequestStatusBadge.jsx
```

**ProductRequestIndex.jsx Features:**
- Filter by: request type, sector, status, date range, priority
- Status tabs: All, Draft, Pending, Approved, Fulfilled, Rejected
- Bulk actions: Submit, Cancel
- Export to Excel/PDF

**ProductRequestForm.jsx Features:**
- Request type selection
- Sector/Department selection
- Priority & required date
- Product search with autocomplete
- Add multiple items
- Quantity input
- Budget check warning
- File attachments
- Submit for approval

#### 6.2.2 Purchase Requisition Pages
```
src/pages/purchase-requisition/
├── PrIndex.jsx               # PR list with filters
├── PrForm.jsx                # Create PR (manual or from requests)
├── PrUpdate.jsx              # Edit PR
├── PrDetails.jsx             # PR details with actions
├── PrintPr.jsx               # Print view
├── ConvertRequestToPr.jsx    # Convert approved requests to PR
└── components/
    ├── PrItemsTable.jsx
    ├── PrApprovalFlow.jsx
    ├── PrStatusBadge.jsx
    └── RequestSelectionModal.jsx
```

### 6.3 Phase 3: Sourcing & Ordering

#### 6.3.1 RFQ/Quotation Pages
```
src/pages/rfq/
├── RfqIndex.jsx              # RFQ list
├── RfqForm.jsx               # Create RFQ from PR
├── RfqDetails.jsx            # RFQ details
├── PrintRfq.jsx              # Print RFQ
└── components/
    ├── RfqItemsTable.jsx
    ├── VendorSelectionModal.jsx
    └── RfqEmailPreview.jsx

src/pages/quotation/
├── QuotationIndex.jsx        # All quotations
├── QuotationEntry.jsx        # Enter vendor quotation
├── QuotationComparison.jsx   # Side-by-side comparison
├── PrintQuotationComparison.jsx
└── components/
    ├── QuotationItemsTable.jsx
    ├── ComparisonMatrix.jsx
    ├── VendorScoreCard.jsx
    └── SelectWinnerModal.jsx
```

**QuotationComparison.jsx Features:**
- Side-by-side vendor comparison
- Price comparison chart
- Delivery time comparison
- Quality rating comparison
- Payment terms comparison
- Total cost analysis
- Recommendation engine
- Approval workflow

#### 6.3.2 Purchase Order Pages
```
src/pages/purchase-order/
├── PoIndex.jsx               # PO list with filters
├── PoForm.jsx                # Create PO from quotation
├── PoUpdate.jsx              # Edit PO
├── PoDetails.jsx             # PO details with actions
├── PrintPo.jsx               # Print PO
└── components/
    ├── PoItemsTable.jsx
    ├── PoDeliverySchedule.jsx
    ├── PoTermsEditor.jsx
    ├── PoApprovalFlow.jsx
    └── PoStatusBadge.jsx
```

**PoIndex.jsx Features:**
- Filter by: vendor, status, date range, amount range
- Status tabs: Draft, Pending Approval, Approved, Sent, Partially Received, Closed
- Quick actions: Approve, Send, Cancel
- PO value summary cards
- Export to Excel/PDF

### 6.4 Phase 4: Receiving & Quality

#### 6.4.1 GRN Pages
```
src/pages/grn/
├── GrnIndex.jsx              # GRN list
├── GrnForm.jsx               # Create GRN against PO
├── GrnDetails.jsx            # GRN details
├── PrintGrn.jsx              # Print GRN
└── components/
    ├── GrnItemsTable.jsx
    ├── BatchEntryModal.jsx
    ├── DamageReportModal.jsx
    ├── DocumentUpload.jsx
    └── GrnStatusBadge.jsx
```

**GrnForm.jsx Features:**
- GRN create is **post-QC** in the active runtime (QC-first receiving contract).
- Source selector = completed QC inspections for a PO where result is **passed/waived**.
- Auto-populate header and items from QC/PO lineage (accepted quantities become the baseline).
- Hide legacy “submit for QC”, “verify”, and putaway-era handoffs from runtime UI (keep historical routes/tables for compatibility only).
- Finalize step is **Adjust from QC & Post Stock** (`POST /api/v2/grn/{grn}/adjust-from-qc`), which posts accepted quantity into stock and is the invoice enablement gate.

#### 6.4.2 QC Pages
```
src/pages/qc/
├── QcDashboard.jsx           # QC pending queue
├── QcInspectionForm.jsx      # Perform QC inspection
├── QcInspectionDetails.jsx   # View inspection results
├── QcPlanIndex.jsx           # QC plans master
├── QcPlanForm.jsx            # Create/edit QC plan
├── PrintQcReport.jsx         # Print QC certificate
└── components/
    ├── QcChecklistForm.jsx
    ├── QcResultEntry.jsx
    ├── QcDispositionModal.jsx
    ├── QcPhotoCapture.jsx
    └── QcStatusBadge.jsx
```

**QcInspectionForm.jsx Features:**
- Select **PO line item** for inspection (QC is PO-first in runtime receiving)
- Sampling method selection
- Checklist parameters (dynamic based on product category)
- Pass/Fail entry per parameter
- Tolerance validation
- Photo/attachment upload
- Overall result determination
- Disposition decision (Accept/Reject/RTV/Quarantine/Conditional)
- QC remarks
- Digital signature

#### 6.4.3 Supplier Invoice Pages
```
src/pages/supplier-invoice/
├── SupplierInvoiceIndex.jsx
├── SupplierInvoiceForm.jsx
├── SupplierInvoiceDetails.jsx
├── ThreeWayMatchView.jsx     # PO vs GRN vs Invoice comparison
├── PrintInvoice.jsx
└── components/
    ├── InvoiceItemsTable.jsx
    ├── MatchingStatusCard.jsx
    ├── VarianceHighlight.jsx
    └── InvoiceStatusBadge.jsx
```

#### 6.4.4 Putaway Pages
```
src/pages/putaway/
├── PutawayIndex.jsx          # Putaway queue
├── PutawayForm.jsx           # Perform putaway
├── PutawayDetails.jsx        # View putaway
└── components/
    ├── SectorSelector.jsx
    ├── PutawayItemsTable.jsx
    └── PutawayScanner.jsx
```

### 6.5 Phase 5: Inventory Core & Transfers

#### 6.5.1 Stock Management Pages
```
src/pages/stock/
├── StockDashboard.jsx        # Stock overview
├── StockOnHand.jsx           # Current stock by location
├── StockLedger.jsx           # Stock movement history
├── StockValuation.jsx        # Stock valuation report
├── NearExpiryStock.jsx       # Near expiry items
├── LowStockAlert.jsx         # Low stock items
├── PrintStockReport.jsx
└── components/
    ├── StockSummaryCards.jsx
    ├── StockLocationTree.jsx
    ├── StockFilterPanel.jsx
    └── StockChart.jsx
```

**StockDashboard.jsx Features:**
- Total stock value by sector
- Stock by category pie chart
- Low stock alerts widget
- Near expiry alerts widget
- Recent movements timeline
- Stock aging analysis
- Sector storage utilization chart

#### 6.5.2 Transfer Pages
```
src/pages/stock-transfer/
├── TransferIndex.jsx         # Transfer list
├── TransferForm.jsx          # Create transfer request
├── TransferDetails.jsx       # View transfer
├── TransferDispatch.jsx      # Dispatch items
├── TransferReceive.jsx       # Receive items
├── PrintTransfer.jsx
└── components/
    ├── TransferItemsTable.jsx
    ├── SectorSelector.jsx
    ├── TransferApprovalFlow.jsx
    └── TransferStatusBadge.jsx
```

#### 6.5.3 Issue/Dispatch Pages
```
src/pages/material-issue/
├── IssueIndex.jsx            # Issue list
├── IssueForm.jsx             # Create issue (against request or direct)
├── IssueDetails.jsx          # View issue
├── PrintIssue.jsx
└── components/
    ├── IssueItemsTable.jsx
    ├── RequestSelectionModal.jsx
    ├── BinSelectionModal.jsx
    └── IssueStatusBadge.jsx
```

#### 6.5.4 Return Pages
```
src/pages/material-return/
├── ReturnIndex.jsx           # Return list
├── ReturnForm.jsx            # Create return
├── ReturnReceive.jsx         # Receive returned items
├── ReturnDetails.jsx         # View return
├── PrintReturn.jsx
└── components/
    ├── ReturnItemsTable.jsx
    ├── ConditionSelector.jsx
    ├── DispositionModal.jsx
    └── ReturnStatusBadge.jsx
```

### 6.6 Phase 6: Advanced Features

#### 6.6.1 Wastage/Scrap Pages
```
src/pages/wastage/
├── WastageIndex.jsx
├── WastageForm.jsx
├── WastageDetails.jsx
├── WastageReasonIndex.jsx
├── PrintWastage.jsx
└── components/
    ├── WastageItemsTable.jsx
    ├── ReasonSelector.jsx
    └── WastageApprovalFlow.jsx
```

#### 6.6.2 Disposal Pages
```
src/pages/disposal/
├── DisposalIndex.jsx
├── DisposalForm.jsx
├── DisposalDetails.jsx
├── ScrapSaleForm.jsx
├── PrintDisposal.jsx
└── components/
    ├── DisposalItemsTable.jsx
    ├── DisposalCommitteeApproval.jsx
    └── ScrapBuyerSelector.jsx
```

#### 6.6.3 Warranty Pages
```
src/pages/warranty/
├── WarrantyIndex.jsx         # Warranty list
├── WarrantyDetails.jsx       # View warranty
├── WarrantyClaimIndex.jsx    # Claims list
├── WarrantyClaimForm.jsx     # Create claim
├── WarrantyClaimDetails.jsx  # Claim details
├── WarrantyDashboard.jsx     # Warranty overview
└── components/
    ├── WarrantyStatusCard.jsx
    ├── ClaimTracker.jsx
    └── ExpiringWarrantyAlert.jsx
```

### 6.7 Phase 7: Production & Reports

#### 6.7.1 Production Pages
```
src/pages/production/
├── BomIndex.jsx              # BOM list
├── BomForm.jsx               # Create/edit BOM
├── BomDetails.jsx            # View BOM
├── ProductionPlanIndex.jsx   # Production plans
├── ProductionPlanForm.jsx    # Create plan
├── WorkOrderIndex.jsx        # Work orders
├── WorkOrderForm.jsx         # Create work order
├── WorkOrderExecution.jsx    # Execute work order
├── ProductionOutput.jsx      # Record output
├── ProductionDashboard.jsx   # Production overview
└── components/
    ├── BomItemsTable.jsx
    ├── MaterialConsumption.jsx
    ├── YieldAnalysis.jsx
    └── ProductionChart.jsx
```

#### 6.7.2 Audit/Cycle Count Pages
```
src/pages/cycle-count/
├── CycleCountPlanIndex.jsx
├── CycleCountPlanForm.jsx
├── CycleCountIndex.jsx
├── CycleCountForm.jsx        # Perform count
├── CycleCountDetails.jsx
├── VarianceApproval.jsx
├── PrintCycleCount.jsx
└── components/
    ├── CountItemsTable.jsx
    ├── VarianceHighlight.jsx
    ├── CountProgressBar.jsx
    └── AuditStatusBadge.jsx
```

#### 6.7.3 Reports Pages
```
src/pages/reports/
├── ReportsDashboard.jsx
├── stock-reports/
│   ├── StockOnHandReport.jsx
│   ├── StockMovementReport.jsx
│   ├── StockValuationReport.jsx
│   ├── NearExpiryReport.jsx
│   ├── SlowMovingReport.jsx
│   ├── StockAgingReport.jsx
│   ├── ReorderAlertReport.jsx
│   └── SafetyStockReport.jsx
├── purchase-reports/
│   ├── PrPendingReport.jsx
│   ├── PrAgingReport.jsx              # PR aging analysis
│   ├── PoPendingReport.jsx
│   ├── GrnPendingReport.jsx
│   ├── QcPendingReport.jsx
│   ├── PurchaseAnalyticsReport.jsx
│   ├── PrToPoConversionReport.jsx     # PR conversion rate
│   └── PurchasePriceHistoryReport.jsx # Price trend analysis
├── vendor-reports/
│   ├── VendorPerformanceReport.jsx
│   ├── VendorLeadTimeReport.jsx
│   ├── VendorLeadTimeHistoryReport.jsx
│   ├── VendorDefectReport.jsx
│   ├── VendorPayablesReport.jsx
│   ├── VendorAgingReport.jsx
│   ├── VendorRtvReport.jsx            # Return to Vendor report
│   └── VendorComplianceReport.jsx
├── consumption-reports/
│   ├── SectorConsumptionReport.jsx
│   ├── IssueVsReturnReport.jsx
│   ├── ConsumptionTrendReport.jsx
│   ├── DepartmentConsumptionReport.jsx
│   └── ProjectConsumptionReport.jsx
├── production-reports/
│   ├── ProductionOutputReport.jsx
│   ├── MaterialConsumptionReport.jsx
│   ├── YieldVarianceReport.jsx
│   ├── ProductionEfficiencyReport.jsx
│   └── ByproductWastageReport.jsx
├── compliance-reports/
│   ├── ComplianceReportIndex.jsx
│   ├── ComplianceReportForm.jsx
│   ├── StorageComplianceReport.jsx
│   ├── ExpiryComplianceReport.jsx
│   ├── QcComplianceReport.jsx
│   ├── AuditTrailReport.jsx
│   └── RegulatoryAuditReport.jsx
├── disposal-reports/
│   ├── WastageReport.jsx
│   ├── DisposalReport.jsx
│   ├── ScrapSaleReport.jsx
│   └── WriteOffReport.jsx
└── components/
    ├── ReportFilters.jsx
    ├── ReportExport.jsx
    ├── ReportChart.jsx
    └── ReportTable.jsx
```

### 6.8 Dashboard Enhancement

#### 6.8.1 Main SCM Dashboard
```
src/pages/scm-dashboard/
├── ScmDashboard.jsx          # Main SCM dashboard
└── components/
    ├── KpiCards.jsx          # Stock value, low stock, pending approvals
    ├── StockValueChart.jsx
    ├── PendingActionsWidget.jsx
    ├── RecentActivitiesWidget.jsx
    ├── AlertsWidget.jsx
    ├── SectorConsumptionChart.jsx
    ├── SectorStorageUtilizationChart.jsx
    ├── PurchaseTrendChart.jsx
    └── TopProductsWidget.jsx
```

**Dashboard KPIs:**
- Total Stock Value
- Low Stock Items Count
- Pending PR Approvals
- Pending PO Approvals
- Pending GRN for QC
- Pending Payments
- Near Expiry Items
- Pending Issues

### 6.9 New Services (Frontend)

```
src/services/
├── SectorService.js
├── ProjectService.js
├── VendorService.js
├── WorkflowService.js
├── ProductRequestService.js
├── PurchaseRequisitionService.js
├── RfqService.js
├── QuotationService.js
├── PurchaseOrderService.js
├── SupplierInvoiceService.js
├── GrnService.js
├── QcService.js
├── PutawayService.js
├── StockService.js
├── StockTransferService.js
├── MaterialIssueService.js
├── MaterialReturnService.js
├── WastageService.js
├── DisposalService.js
├── WarrantyService.js
├── ProductionService.js
├── BomService.js
├── WorkOrderService.js
├── CycleCountService.js
└── ReportService.js
```

### 6.10 Route Updates

**App.jsx Routes Addition:**
```jsx
// Sector Inventory Foundation
<Route path="sectors/storage" element={<SectorInventoryProfile />} />
<Route path="sectors/storage/settings" element={<SectorStorageSettings />} />
<Route path="projects" element={<ProjectIndex />} />
<Route path="projects/create" element={<ProjectForm />} />
<Route path="vendors" element={<VendorIndex />} />
<Route path="vendors/create" element={<VendorForm />} />

// Product Request
<Route path="product-request" element={<ProductRequestIndex />} />
<Route path="product-request/create" element={<ProductRequestForm />} />
<Route path="product-request/:requestId" element={<ProductRequestDetails />} />
<Route path="product-request/update/:requestId" element={<ProductRequestUpdate />} />

// Purchase Requisition
<Route path="purchase-requisition" element={<PrIndex />} />
<Route path="purchase-requisition/create" element={<PrForm />} />
<Route path="purchase-requisition/:prId" element={<PrDetails />} />
<Route path="purchase-requisition/update/:prId" element={<PrUpdate />} />

// RFQ & Quotation
<Route path="rfq" element={<RfqIndex />} />
<Route path="rfq/create" element={<RfqForm />} />
<Route path="rfq/:rfqId" element={<RfqDetails />} />
<Route path="quotation" element={<QuotationIndex />} />
<Route path="quotation/entry/:rfqId" element={<QuotationEntry />} />
<Route path="quotation/compare/:rfqId" element={<QuotationComparison />} />

// Purchase Order
<Route path="purchase-order" element={<PoIndex />} />
<Route path="purchase-order/create" element={<PoForm />} />
<Route path="purchase-order/:poId" element={<PoDetails />} />
<Route path="purchase-order/update/:poId" element={<PoUpdate />} />

// GRN
<Route path="grn" element={<GrnIndex />} />
<Route path="grn/create" element={<GrnForm />} />
<Route path="grn/:grnId" element={<GrnDetails />} />

// QC
<Route path="qc" element={<QcDashboard />} />
<Route path="qc/inspect/:grnItemId" element={<QcInspectionForm />} />
<Route path="qc/:inspectionId" element={<QcInspectionDetails />} />
<Route path="qc/plans" element={<QcPlanIndex />} />

// Supplier Invoice
<Route path="supplier-invoice" element={<SupplierInvoiceIndex />} />
<Route path="supplier-invoice/create" element={<SupplierInvoiceForm />} />
<Route path="supplier-invoice/:invoiceId" element={<SupplierInvoiceDetails />} />

// Putaway
<Route path="putaway" element={<PutawayIndex />} />
<Route path="putaway/:grnId" element={<PutawayForm />} />

// Stock
<Route path="stock" element={<StockDashboard />} />
<Route path="stock/on-hand" element={<StockOnHand />} />
<Route path="stock/ledger" element={<StockLedger />} />
<Route path="stock/valuation" element={<StockValuation />} />
<Route path="stock/near-expiry" element={<NearExpiryStock />} />
<Route path="stock/low-stock" element={<LowStockAlert />} />

// Transfers
<Route path="stock-transfer" element={<TransferIndex />} />
<Route path="stock-transfer/create" element={<TransferForm />} />
<Route path="stock-transfer/:transferId" element={<TransferDetails />} />
<Route path="stock-transfer/dispatch/:transferId" element={<TransferDispatch />} />
<Route path="stock-transfer/receive/:transferId" element={<TransferReceive />} />

// Material Issue
<Route path="material-issue" element={<IssueIndex />} />
<Route path="material-issue/create" element={<IssueForm />} />
<Route path="material-issue/:issueId" element={<IssueDetails />} />

// Material Return
<Route path="material-return" element={<ReturnIndex />} />
<Route path="material-return/create" element={<ReturnForm />} />
<Route path="material-return/:returnId" element={<ReturnDetails />} />

// Wastage
<Route path="wastage" element={<WastageIndex />} />
<Route path="wastage/create" element={<WastageForm />} />
<Route path="wastage/:wastageId" element={<WastageDetails />} />

// Disposal
<Route path="disposal" element={<DisposalIndex />} />
<Route path="disposal/create" element={<DisposalForm />} />
<Route path="disposal/:disposalId" element={<DisposalDetails />} />

// Warranty
<Route path="warranty" element={<WarrantyDashboard />} />
<Route path="warranty/list" element={<WarrantyIndex />} />
<Route path="warranty/:warrantyId" element={<WarrantyDetails />} />
<Route path="warranty/claims" element={<WarrantyClaimIndex />} />
<Route path="warranty/claims/create" element={<WarrantyClaimForm />} />

// Production
<Route path="bom" element={<BomIndex />} />
<Route path="bom/create" element={<BomForm />} />
<Route path="bom/:bomId" element={<BomDetails />} />
<Route path="work-order" element={<WorkOrderIndex />} />
<Route path="work-order/create" element={<WorkOrderForm />} />
<Route path="work-order/:workOrderId" element={<WorkOrderExecution />} />
<Route path="production" element={<ProductionDashboard />} />

// Cycle Count
<Route path="cycle-count" element={<CycleCountIndex />} />
<Route path="cycle-count/create" element={<CycleCountForm />} />
<Route path="cycle-count/:countId" element={<CycleCountDetails />} />

// Reports
<Route path="reports" element={<ReportsDashboard />} />
<Route path="reports/stock-on-hand" element={<StockOnHandReport />} />
<Route path="reports/vendor-performance" element={<VendorPerformanceReport />} />
// ... more report routes

// SCM Dashboard
<Route path="scm-dashboard" element={<ScmDashboard />} />
```

### 6.11 Navigation Menu Update

**Add new menu items to sidebar:**
```jsx
// SCM Menu Structure
const scmMenuItems = [
  {
    title: "SCM Dashboard",
    icon: "heroicons-outline:chart-bar",
    link: "scm-dashboard",
  },
  {
    title: "Master Data",
    icon: "heroicons-outline:database",
    children: [
            { title: "Sector Storage", link: "sectors/storage" },
            { title: "Projects", link: "projects" },
            { title: "Vendors", link: "vendors" },
    ],
  },
  {
    title: "Purchase",
    icon: "heroicons-outline:shopping-cart",
    children: [
      { title: "Product Request", link: "product-request" },
      { title: "Purchase Requisition", link: "purchase-requisition" },
      { title: "RFQ", link: "rfq" },
      { title: "Quotations", link: "quotation" },
      { title: "Purchase Orders", link: "purchase-order" },
      { title: "Supplier Invoice", link: "supplier-invoice" },
    ],
  },
  {
    title: "Receiving",
    icon: "heroicons-outline:inbox-in",
    children: [
      { title: "GRN", link: "grn" },
      { title: "QC Inspection", link: "qc" },
      { title: "Putaway", link: "putaway" },
    ],
  },
  {
    title: "Inventory",
    icon: "heroicons-outline:cube",
    children: [
      { title: "Stock Dashboard", link: "stock" },
      { title: "Stock On Hand", link: "stock/on-hand" },
      { title: "Stock Ledger", link: "stock/ledger" },
      { title: "Stock Valuation", link: "stock/valuation" },
      { title: "Transfers", link: "stock-transfer" },
      { title: "Near Expiry", link: "stock/near-expiry" },
      { title: "Low Stock Alerts", link: "stock/low-stock" },
    ],
  },
  {
    title: "Operations",
    icon: "heroicons-outline:cog",
    children: [
      { title: "Material Issue", link: "material-issue" },
      { title: "Material Return", link: "material-return" },
      { title: "Wastage", link: "wastage" },
      { title: "Disposal", link: "disposal" },
    ],
  },
  {
    title: "Warranty",
    icon: "heroicons-outline:shield-check",
    children: [
      { title: "Dashboard", link: "warranty" },
      { title: "Warranty List", link: "warranty/list" },
      { title: "Claims", link: "warranty/claims" },
    ],
  },
  {
    title: "Production",
    icon: "heroicons-outline:office-building",
    children: [
      { title: "BOM", link: "bom" },
      { title: "Work Orders", link: "work-order" },
      { title: "Production", link: "production" },
    ],
  },
  {
    title: "Audit",
    icon: "heroicons-outline:clipboard-check",
    children: [
      { title: "Cycle Count", link: "cycle-count" },
    ],
  },
  {
    title: "Reports",
    icon: "heroicons-outline:document-report",
    children: [
      { title: "Reports Dashboard", link: "reports" },
      { title: "Stock Reports", link: "reports/stock-on-hand" },
      { title: "Purchase Reports", link: "reports/purchase-analytics" },
      { title: "Vendor Reports", link: "reports/vendor-performance" },
      { title: "Consumption Reports", link: "reports/sector-consumption" },
    ],
  },
];
```

---

## 7. Database Schema Design

### 7.1 Entity Relationship Overview

```
[Companies] 1--->* [Sectors]
            |
            v
[ProductRequests] --->* [PurchaseRequisitions] --->* [RFQs] --->* [VendorQuotations]
                                    |
                                    v
                                [PurchaseOrders] --->* [GRNs]
                                    |               |
                                    v               v
                                [SupplierInvoices]    [QCInspections]
                                    |               |
                                    v               v
                                [VendorPayments]      [Putaways]
                                            |
                                            v
                                            [Stocks]
                                            |
            +---------------------------+---------------------------+
            v                           v                           v
        [MaterialIssues]            [StockTransfers]            [Wastages]
            |                           |                           |
            v                           v                           v
        [MaterialReturns]        [InTransitTransferState]       [Disposals]
```

### 7.2 Key Tables Summary

| Category | Tables | Count |
|----------|--------|-------|
| Foundation | sectors enhancement, projects | 2 |
| Request | product_requests, product_request_items, request_approvals | 3 |
| Requisition | purchase_requisitions, purchase_requisition_items, requisition_requests | 3 |
| RFQ | rfqs, rfq_items, rfq_vendors | 3 |
| Quotation | vendor_quotations, vendor_quotation_items, quotation_comparisons | 3 |
| PO | purchase_orders, purchase_order_items, po_delivery_schedules | 3 |
| Invoice | supplier_invoices, supplier_invoice_items, debit_notes, credit_notes | 4 |
| GRN | goods_receive_notes, grn_items, grn_batches, grn_damages | 4 |
| QC | qc_plans, qc_parameters, qc_inspections, qc_inspection_results | 4 |
| Putaway | putaways, putaway_items | 2 |
| Stock | stocks, stock_ledgers, stock_valuations, stock_alerts | 4 |
| Transfer | stock_transfers, stock_transfer_items | 2 |
| Issue | material_issues, material_issue_items | 2 |
| Return | material_returns, material_return_items | 2 |
| Wastage | wastages, wastage_items, wastage_reasons | 3 |
| Disposal | disposals, disposal_items, scrap_sales, scrap_buyers | 4 |
| Warranty | warranties, warranty_claims, warranty_replacements, service_centers | 4 |
| Production | boms, bom_items, bom_versions, production_plans, work_orders, work_order_items | 6 |
| Audit | cycle_count_plans, cycle_counts, cycle_count_items, count_variances | 4 |
| Workflow | workflows, workflow_steps, workflow_approvals, approval_delegations | 4 |
| **Total** | | **~65 new tables** |

---

## 8. API Design

### 8.1 API Endpoints Structure

```
/api/v2/
├── sectors/
│   ├── GET /                    # List sectors
│   ├── GET /storage             # List storage-capable sectors
│   ├── GET /{id}                # Get sector
│   ├── PUT /{id}                # Update sector inventory profile
│
├── vendors/
│   ├── GET /                    # List vendors
│   ├── POST /                   # Create vendor
│   ├── GET /{id}                # Get vendor
│   ├── PUT /{id}                # Update vendor
│
├── projects/
│   ├── GET /                    # List projects
│   ├── POST /                   # Create project
│   ├── GET /{id}                # Get project
│   ├── PUT /{id}                # Update project
│
├── product-requests/
│   ├── GET /                    # List requests
│   ├── POST /                   # Create request
│   ├── GET /{id}                # Get request
│   ├── PUT /{id}                # Update request
│   ├── DELETE /{id}             # Delete request
│   ├── POST /{id}/submit        # Submit for approval
│   ├── POST /{id}/approve       # Approve request
│   └── POST /{id}/reject        # Reject request
│
├── purchase-requisitions/
│   ├── GET /                    # List PRs
│   ├── POST /                   # Create PR
│   ├── POST /from-requests      # Create PR from requests
│   ├── GET /{id}                # Get PR
│   ├── PUT /{id}                # Update PR
│   ├── POST /{id}/approve       # Approve PR
│   └── GET /pending             # Get pending PRs
│
├── rfq/
│   ├── GET /                    # List RFQs
│   ├── POST /                   # Create RFQ
│   ├── POST /from-pr/{prId}     # Create RFQ from PR
│   ├── GET /{id}                # Get RFQ
│   ├── POST /{id}/send          # Send to vendors
│   └── GET /{id}/quotations     # Get quotations for RFQ
│
├── quotations/
│   ├── GET /                    # List quotations
│   ├── POST /                   # Enter quotation
│   ├── GET /{id}                # Get quotation
│   ├── GET /compare/{rfqId}     # Get comparison data
│   ├── POST /{id}/select        # Select winner
│   └── POST /{id}/reject        # Reject quotation
│
├── purchase-orders/
│   ├── GET /                    # List POs
│   ├── POST /                   # Create PO
│   ├── POST /from-quotation/{quotationId}  # Create from quotation
│   ├── GET /{id}                # Get PO
│   ├── PUT /{id}                # Update PO
│   ├── POST /{id}/approve       # Approve PO
│   ├── POST /{id}/send          # Send to vendor
│   ├── GET /{id}/grn            # Get GRNs for PO
│   └── GET /pending-receive     # Get POs pending receive
│
├── grn/
│   ├── GET /                    # List GRNs
│   ├── POST /                   # Create GRN
│   ├── GET /{id}                # Get GRN
│   ├── PUT /{id}                # Update GRN
│   ├── POST /{id}/submit-qc     # Submit for QC
│   └── GET /pending-qc          # Get GRNs pending QC
│
├── qc/
│   ├── GET /                    # List inspections
│   ├── POST /                   # Create inspection
│   ├── GET /{id}                # Get inspection
│   ├── PUT /{id}                # Update inspection
│   ├── POST /{id}/complete      # Complete inspection
│   ├── GET /pending             # Get pending inspections
│   └── GET /plans               # Get QC plans
│
├── supplier-invoices/
│   ├── GET /                    # List invoices
│   ├── POST /                   # Create invoice
│   ├── GET /{id}                # Get invoice
│   ├── POST /{id}/match         # 3-way matching
│   └── GET /{id}/matching-status  # Get matching status
│
├── putaway/
│   ├── GET /                    # List putaways
│   ├── POST /                   # Create putaway
│   ├── GET /{id}                # Get putaway
│   ├── POST /{id}/complete      # Complete putaway
│   └── GET /pending             # Get pending putaways
│
├── stock/
│   ├── GET /                    # Get stock summary
│   ├── GET /on-hand             # Get stock on hand
│   ├── GET /ledger              # Get stock ledger
│   ├── GET /valuation           # Get stock valuation
│   ├── GET /near-expiry         # Get near expiry items
│   ├── GET /low-stock           # Get low stock items
│   └── GET /product/{productId}  # Get stock by product
│
├── stock-transfers/
│   ├── GET /                    # List transfers
│   ├── POST /                   # Create transfer
│   ├── GET /{id}                # Get transfer
│   ├── POST /{id}/approve       # Approve transfer
│   ├── POST /{id}/dispatch      # Dispatch transfer
│   └── POST /{id}/receive       # Receive transfer
│
├── material-issues/
│   ├── GET /                    # List issues
│   ├── POST /                   # Create issue
│   ├── GET /{id}                # Get issue
│   ├── POST /{id}/approve       # Approve issue
│   └── POST /{id}/issue         # Issue materials
│
├── material-returns/
│   ├── GET /                    # List returns
│   ├── POST /                   # Create return
│   ├── GET /{id}                # Get return
│   ├── POST /{id}/approve       # Approve return
│   └── POST /{id}/receive       # Receive return
│
├── wastage/
│   ├── GET /                    # List wastages
│   ├── POST /                   # Create wastage
│   ├── GET /{id}                # Get wastage
│   └── POST /{id}/approve       # Approve wastage
│
├── disposal/
│   ├── GET /                    # List disposals
│   ├── POST /                   # Create disposal
│   ├── GET /{id}                # Get disposal
│   ├── POST /{id}/approve       # Approve disposal
│   ├── GET /{id}/certificate    # Get disposal certificate
│   ├── POST /write-off          # Create write-off
│   └── GET /write-offs          # List write-offs
│
├── vendor-returns/
│   ├── GET /                    # List RTVs
│   ├── POST /                   # Create RTV
│   ├── GET /{id}                # Get RTV
│   ├── POST /{id}/approve       # Approve RTV
│   ├── POST /{id}/dispatch      # Dispatch to vendor
│   ├── POST /{id}/complete      # Complete RTV (credit received)
│   └── GET /pending             # Get pending RTVs
│
├── warranty/
│   ├── GET /                    # List warranties
│   ├── GET /{id}                # Get warranty
│   ├── GET /claims              # List claims
│   ├── POST /claims             # Create claim
│   └── POST /claims/{id}/resolve  # Resolve claim
│
├── production/
│   ├── GET /bom                 # List BOMs
│   ├── POST /bom                # Create BOM
│   ├── GET /work-orders         # List work orders
│   ├── POST /work-orders        # Create work order
│   └── POST /work-orders/{id}/complete  # Complete work order
│
├── cycle-count/
│   ├── GET /                    # List cycle counts
│   ├── POST /                   # Create cycle count
│   ├── GET /{id}                # Get cycle count
│   ├── POST /{id}/submit        # Submit count
│   └── POST /{id}/approve       # Approve adjustments
│
├── workflow/
│   ├── GET /                    # List workflows
│   ├── POST /                   # Create workflow
│   ├── GET /pending             # Get pending approvals
│   └── POST /approve/{id}       # Process approval
│
└── reports/
    ├── GET /stock-on-hand       # Stock on hand report
    ├── GET /purchase-analytics  # Purchase analytics
    ├── GET /vendor-performance  # Vendor performance
    ├── GET /consumption         # Consumption report
    ├── GET /dashboard-kpi       # Dashboard KPIs
    ├── GET /compliance          # Compliance reports
    ├── GET /pr-aging            # PR aging report
    ├── GET /price-history       # Purchase price history
    ├── GET /lead-time-history   # Vendor lead time history
    ├── GET /wastage-disposal    # Wastage & disposal report
    └── GET /write-offs          # Write-off report
```

---

## 9. Timeline & Milestones

### 9.1 Detailed Timeline

| Phase | Duration | Start | End | Deliverables |
|-------|----------|-------|-----|--------------|
| **Phase 1** | 3 weeks | Week 1 | Week 3 | Sector storage foundation, Product enhancement, Vendor enhancement, Workflow engine, RBAC enhancement |
| **Phase 2** | 3 weeks | Week 4 | Week 6 | Product Request module, Purchase Requisition module, Request-PR conversion |
| **Phase 3** | 3 weeks | Week 7 | Week 9 | RFQ module, Quotation entry & comparison, Purchase Order module |
| **Phase 4** | 3 weeks | Week 10 | Week 12 | Supplier Invoice, GRN module, QC module, Putaway module |
| **Phase 5** | 3 weeks | Week 13 | Week 15 | Multi-stock engine, Internal transfers, Issue/Dispatch, Return management |
| **Phase 6** | 3 weeks | Week 16 | Week 18 | Wastage/Scrap, Disposal/Sale, Warranty management, Audit enhancement |
| **Phase 7** | 3 weeks | Week 19 | Week 21 | Production/BOM, Advanced reports, Dashboard KPIs |
| **Phase 8** | 3 weeks | Week 22 | Week 24 | Integration testing, UAT, Performance optimization, Deployment |

### 9.2 Milestones

| Milestone | Target Date | Success Criteria |
|-----------|-------------|------------------|
| M1: Foundation Complete | Week 3 | Sector storage foundation, Workflow, Enhanced Masters live |
| M2: Procurement Flow | Week 6 | Request → PR flow working |
| M3: Ordering Flow | Week 9 | RFQ → Quotation → PO flow working |
| M4: Receiving Flow | Week 12 | PO → GRN → QC → Putaway flow working |
| M5: Inventory Flow | Week 15 | Stock management, Transfers, Issue/Return working |
| M6: Advanced Features | Week 18 | Wastage, Disposal, Warranty working |
| M7: Production & Reports | Week 21 | Production, All reports working |
| M8: Go-Live | Week 24 | System deployed and operational |

---

## 10. Risk Management

### 10.1 Identified Risks

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Scope creep | High | High | Strict change control process |
| Data migration complexity | Medium | High | Phased migration with validation |
| Integration issues | Medium | Medium | Early integration testing |
| Performance issues | Medium | High | Performance testing from Phase 4 |
| User adoption | Medium | High | Training and documentation |
| Resource availability | Medium | Medium | Buffer in timeline |

### 10.2 Success Factors

1. **Clear Requirements**: Detailed documentation and sign-off before each phase
2. **Iterative Development**: Regular demos and feedback loops
3. **Testing**: Comprehensive unit, integration, and UAT testing
4. **Training**: User training before each phase go-live
5. **Support**: Post-deployment support plan

---

## Appendix A: Permission Structure

### A.1 New Permissions Required

```
// Sector Storage Management
sector.view, sector.create, sector.edit, sector.delete
project.view, project.create, project.edit, project.delete
vendor.view, vendor.create, vendor.edit, vendor.delete

// Product Request
product_request.view, product_request.create, product_request.edit, product_request.delete
product_request.submit, product_request.approve, product_request.reject

// Purchase Requisition
pr.view, pr.create, pr.edit, pr.delete, pr.approve, pr.close

// RFQ & Quotation
rfq.view, rfq.create, rfq.send, rfq.close
quotation.view, quotation.entry, quotation.compare, quotation.select

// Purchase Order
po.view, po.create, po.edit, po.approve, po.send, po.close

// GRN
grn.view, grn.create, grn.edit, grn.submit_qc

// QC
qc.view, qc.inspect, qc.approve, qc.manage_plans

// Supplier Invoice
invoice.view, invoice.create, invoice.approve, invoice.match

// Putaway
putaway.view, putaway.execute, putaway.complete

// Stock
stock.view, stock.adjust, stock.transfer, stock.issue, stock.receive_return

// Wastage & Disposal
wastage.view, wastage.create, wastage.approve
disposal.view, disposal.create, disposal.approve

// Warranty
warranty.view, warranty.create_claim, warranty.process_claim

// Production
bom.view, bom.create, bom.edit
work_order.view, work_order.create, work_order.execute

// Cycle Count
cycle_count.view, cycle_count.create, cycle_count.execute, cycle_count.approve

// Reports
report.stock, report.purchase, report.vendor, report.consumption, report.production
```

---

## Appendix B: Vendor Seed Candidates from Existing Layer Records

The following 90 legacy layer records should be reviewed and seeded into the SCM vendor master where they are genuinely acting as suppliers:

1. Janata poultry Dimer Arat (Sagordighi, Ghatail, Tangail)
2. Araf Traders (Sreepur, Gazipur)
3. Maisa Poultry (Nilphamari)
4. Rafiqul Islam Poultry (Ghatail, Tangail)
5. Grameen Poultry Hatchery (MP Road, Ullapara, Sirajganj)
6. Jakir poultry (Sadar, Kishorgonj)
7. Madhuban Agro (Madhupur)
8. Abdullah Poultry (Rajshahi)
9. Suman Poultry (Tangail)
10. Brothers Poultry International (Nimtali, Dhaka)
... (continues to 90)

*Note: Full list available in the original requirements document.*

---

## Appendix C: Technology Stack

### C.1 Backend
- **Framework**: Laravel 10
- **Database**: MySQL 8.0
- **Authentication**: JWT (tymon/jwt-auth)
- **API**: RESTful API
- **Queue**: Laravel Queue (for background jobs)
- **Cache**: Redis (optional)

### C.2 Frontend
- **Framework**: React.js 18
- **Build Tool**: Vite
- **State Management**: Redux Toolkit
- **UI Framework**: Tailwind CSS
- **Charts**: Chart.js / ApexCharts
- **Tables**: React Table / AG Grid
- **Forms**: React Hook Form
- **HTTP Client**: Axios

### C.3 DevOps
- **Version Control**: Git
- **CI/CD**: GitHub Actions
- **Deployment**: Linux Server / Docker

---

## Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | January 27, 2026 | System | Initial document creation |

---

*End of Document*
