<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** @var array<int, string> */
    private array $unmapped = [];

    /**
     * Tables: [table => string column to replace with uomId]
     *
     * @var array<string, string>
     */
    private array $stringUomTables = [
        'product_request_items' => 'unit',
        'purchase_requisition_items' => 'uom',
        'vendor_quotation_items' => 'uom',
        'material_issue_items' => 'uom',
        'material_return_items' => 'uom',
        'production_plan_items' => 'uom',
        'qc_failed_items' => 'uom',
        'qc_inspections' => 'uom',
        'quarantine_items' => 'uom',
        'repair_order_items' => 'uom',
        'rfq_items' => 'uom',
        'scrap_sale_items' => 'uom',
        'stock_transfer_items' => 'uom',
        'supplier_invoice_items' => 'uom',
        'work_order_items' => 'uom',
        'stocks' => 'uom',
        'stock_ledgers' => 'uom',
    ];

    public function up(): void
    {
        $this->dropDependentViews();

        foreach ($this->stringUomTables as $table => $stringColumn) {
            if (!Schema::hasTable($table)) {
                continue;
            }

            $this->convertStringColumnToUomId($table, $stringColumn);
        }

        $this->renameGrnItemsUomToUomId();
        $this->addBaseQuantityToPurchaseOrderItems();
        $this->renameStockReceiveDetailsUnitId();

        $this->recreateDependentViews();
        $this->flushUnmappedLog();
    }

    public function down(): void
    {
        // Intentionally not reversing data migrations.
    }

    private function convertStringColumnToUomId(string $table, string $stringColumn): void
    {
        if (!Schema::hasColumn($table, $stringColumn)) {
            if (Schema::hasColumn($table, 'uomId')) {
                $this->ensureBaseQuantityColumns($table);
            }

            return;
        }

        if (!Schema::hasColumn($table, 'uomId')) {
            Schema::table($table, function (Blueprint $blueprint) {
                $blueprint->unsignedBigInteger('uomId')->nullable()->after('id');
            });
        }

        $this->ensureBaseQuantityColumns($table);

        $rows = DB::table($table)->select('id', $stringColumn)->whereNotNull($stringColumn)->get();

        foreach ($rows as $row) {
            $raw = trim((string) $row->{$stringColumn});
            if ($raw === '') {
                continue;
            }

            $uomId = is_numeric($raw) ? (int) $raw : $this->resolveUnitIdByName($raw);

            if ($uomId) {
                DB::table($table)->where('id', $row->id)->update(['uomId' => $uomId]);
            } else {
                $this->unmapped[] = "{$table}.{$row->id}:{$raw}";
            }
        }

        $qtyColumn = $this->quantityColumn($table);
        if ($qtyColumn && Schema::hasColumn($table, 'baseQuantity')) {
            DB::table($table)->whereNull('baseQuantity')->orderBy('id')->chunkById(500, function ($rows) use ($table, $qtyColumn) {
                foreach ($rows as $row) {
                    $qty = $row->{$qtyColumn} ?? 0;
                    DB::table($table)->where('id', $row->id)->update([
                        'baseQuantity' => $qty,
                        'conversionFactor' => 1,
                    ]);
                }
            });
        }

        Schema::table($table, function (Blueprint $blueprint) use ($stringColumn) {
            $blueprint->dropColumn($stringColumn);
        });

        if (!$this->foreignKeyExists($table, 'uomId')) {
            Schema::table($table, function (Blueprint $blueprint) {
                $blueprint->foreign('uomId')->references('id')->on('units')->nullOnDelete();
            });
        }
    }

    private function foreignKeyExists(string $table, string $column): bool
    {
        $connection = Schema::getConnection()->getDriverName();

        if ($connection !== 'pgsql') {
            return false;
        }

        $result = DB::selectOne(
            "SELECT 1 FROM information_schema.table_constraints tc
             JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
             WHERE tc.table_name = ? AND tc.constraint_type = 'FOREIGN KEY' AND kcu.column_name = ?",
            [$table, $column]
        );

        return (bool) $result;
    }

    private function dropDependentViews(): void
    {
        $this->dropStockDashboardViews();
        DB::statement('DROP VIEW IF EXISTS view_scm_supplier_invoice_match_snapshot');
        DB::statement('DROP VIEW IF EXISTS view_scm_supplier_invoice_snapshot');
    }

    private function recreateDependentViews(): void
    {
        $this->recreateStockDashboardViews();
        $this->recreateSupplierInvoiceViews();
    }

    private function recreateSupplierInvoiceViews(): void
    {
        if (!Schema::hasTable('supplier_invoices') || !Schema::hasTable('supplier_invoice_items')) {
            return;
        }

        if (Schema::hasColumn('supplier_invoice_items', 'uom')) {
            return;
        }

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_supplier_invoice_snapshot AS
SELECT
    si.id AS "invoiceId",
    si."companyId",
    si."vendorId",
    si."poId",
    si."grnId",
    si."invoiceNo",
    si."vendorInvoiceNo",
    si.status,
    si."invoiceDate",
    si."dueDate",
    si."receivedDate",
    si.subtotal,
    si."taxAmount",
    si."vatAmount",
    si."aitAmount",
    si."discountAmount",
    si."freightCharges",
    si."otherCharges",
    si."grandTotal",
    si."paidAmount",
    si."balanceAmount",
    si.currency,
    si."exchangeRate",
    COALESCE(si."isPoMatched", false) AS "isPoMatched",
    COALESCE(si."isGrnMatched", false) AS "isGrnMatched",
    COALESCE(si."isQtyMatched", false) AS "isQtyMatched",
    COALESCE(si."isPriceMatched", false) AS "isPriceMatched",
    si."matchDiscrepancies",
    si."verifiedAt",
    si."approvedAt",
    si."postedAt",
    COALESCE(v.display_name, v.legal_name, v.vendor_code, 'Vendor ' || si."vendorId"::text) AS "vendorName",
    po."poNo",
    grn."grnNo",
    ps.id AS "scheduleId",
    ps."baseDate",
    ps."calculatedDueDate",
    ps."plannedPaymentDate",
    COALESCE(ps."termDays", 0) AS "termDays",
    COALESCE(ps."extraDays", 0) AS "extraDays",
    ps.status AS "scheduleStatus",
    ps."calculatedAt" AS "scheduleCalculatedAt",
    ps.remarks AS "scheduleRemarks",
    COALESCE(NULLIF(ps."calculationMeta"->>'ruleCode', ''), pdr."ruleCode", '') AS "scheduleRuleCode",
    COALESCE(NULLIF(ps."calculationMeta"->>'baseType', ''), 'invoice_date') AS "scheduleBaseType"
FROM supplier_invoices si
LEFT JOIN vendors v ON v.id = si."vendorId"
LEFT JOIN purchase_orders po ON po.id = si."poId"
LEFT JOIN goods_receive_notes grn ON grn.id = si."grnId"
LEFT JOIN payable_schedules ps ON ps."invoiceId" = si.id
LEFT JOIN payment_date_rules pdr ON pdr.id = ps."ruleId"
WHERE si.deleted_at IS NULL
SQL);

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_supplier_invoice_match_snapshot AS
SELECT
    sii.id AS "itemId",
    sii."invoiceId",
    sii."productId",
    sii."poItemId",
    sii."grnItemId",
    COALESCE(p."productName", p."productId", 'Product ' || sii."productId"::text) AS "productName",
    COALESCE(p."productId", 'SKU-' || sii."productId"::text) AS sku,
    sii.quantity,
    sii."uomId",
    COALESCE(u.name, '') AS uom,
    sii."unitPrice",
    sii.discount,
    sii."taxRate",
    sii."taxAmount",
    sii.amount,
    sii."poQty",
    sii."poPrice",
    sii."grnQty",
    sii."qtyVariance",
    sii."priceVariance",
    sii.remarks
FROM supplier_invoice_items sii
LEFT JOIN products p ON p.id = sii."productId"
LEFT JOIN units u ON u.id = sii."uomId"
SQL);
    }

    private function dropStockDashboardViews(): void
    {
        DB::statement('DROP MATERIALIZED VIEW IF EXISTS view_scm_stock_pressure_points');
        DB::statement('DROP MATERIALIZED VIEW IF EXISTS view_scm_stock_sector_summary');
        DB::statement('DROP VIEW IF EXISTS view_scm_stock_pressure_points');
        DB::statement('DROP VIEW IF EXISTS view_scm_expiring_stock');
        DB::statement('DROP VIEW IF EXISTS view_scm_stock_sector_summary');
    }

    private function recreateStockDashboardViews(): void
    {
        if (Schema::hasColumn('stocks', 'uom')) {
            return;
        }

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_stock_sector_summary AS
SELECT
    s."companyId",
    s."productId",
    s."sectorId",
    COALESCE(p."productName", p."productId", 'Product ' || s."productId"::text) AS "productName",
    COALESCE(p."productId", 'SKU-' || s."productId"::text) AS sku,
    COALESCE(sec.name, 'Sector ' || s."sectorId"::text) AS "sectorName",
    SUM(s.quantity) AS "totalQty",
    SUM(s."reservedQty") AS "totalReserved",
    SUM(s."availableQty") AS "totalAvailable",
    SUM(s."inTransitQty") AS "totalInTransit",
    SUM(s."onOrderQty") AS "totalOnOrder",
    SUM(s."totalValue") AS "totalValue"
FROM stocks s
LEFT JOIN products p ON p.id = s."productId"
LEFT JOIN sectors sec ON sec.id = s."sectorId"
WHERE s.deleted_at IS NULL
GROUP BY
    s."companyId",
    s."productId",
    s."sectorId",
    COALESCE(p."productName", p."productId", 'Product ' || s."productId"::text),
    COALESCE(p."productId", 'SKU-' || s."productId"::text),
    COALESCE(sec.name, 'Sector ' || s."sectorId"::text)
SQL);

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_expiring_stock AS
SELECT
    s.id AS "stockId",
    s."companyId",
    s."productId",
    s."sectorId",
    COALESCE(p."productName", p."productId", 'Product ' || s."productId"::text) AS "productName",
    COALESCE(p."productId", 'SKU-' || s."productId"::text) AS sku,
    COALESCE(sec.name, 'Sector ' || s."sectorId"::text) AS "sectorName",
    s.quantity,
    s."reservedQty",
    s."availableQty",
    s."inTransitQty",
    s."onOrderQty",
    s."uomId",
    COALESCE(u.name, '') AS uom,
    s."batchNo",
    s."lotNo",
    s."serialNo",
    s."manufactureDate",
    s."expiryDate",
    (s."expiryDate" - CURRENT_DATE) AS "daysToExpiry",
    s."unitCost",
    s."totalValue",
    s.status,
    s."lastMovementAt",
    s."lastMovementType",
    s.created_at,
    s.updated_at
FROM stocks s
LEFT JOIN products p ON p.id = s."productId"
LEFT JOIN sectors sec ON sec.id = s."sectorId"
LEFT JOIN units u ON u.id = s."uomId"
WHERE s.deleted_at IS NULL
    AND s."expiryDate" IS NOT NULL
SQL);

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_stock_pressure_points AS
WITH company_scope AS (
    SELECT DISTINCT s."companyId"
    FROM stocks s
    WHERE s.deleted_at IS NULL
    UNION
    SELECT DISTINCT sa."companyId"
    FROM stock_alerts sa
),
active_alerts AS (
    SELECT
        sa."companyId",
        sa."alertType",
        sa."productId",
        ROW_NUMBER() OVER (
            PARTITION BY sa."companyId", sa."alertType"
            ORDER BY sa.created_at DESC, sa.id DESC
        ) AS "alertRank"
    FROM stock_alerts sa
    WHERE sa.status = 'active'
        AND COALESCE(sa."isSnoozed", false) = false
),
alert_rollup AS (
    SELECT
        aa."companyId",
        COUNT(*) AS "activeAlertCount",
        COUNT(*) FILTER (WHERE aa."alertType" = 'low_stock') AS "lowStockCount",
        MAX(
            CASE
                WHEN aa."alertType" = 'low_stock' AND aa."alertRank" = 1
                THEN COALESCE(p."productName", p."productId", 'Product ' || aa."productId"::text)
            END
        ) AS "lowStockProductName"
    FROM active_alerts aa
    LEFT JOIN products p ON p.id = aa."productId"
    GROUP BY aa."companyId"
),
expiring_rollup AS (
    SELECT
        expiring."companyId",
        COUNT(*) AS "expiringCount",
        MAX(CASE WHEN expiring."expiryRank" = 1 THEN expiring."productName" END) AS "expiringProductName"
    FROM (
        SELECT
            ves."companyId",
            ves."productName",
            ROW_NUMBER() OVER (
                PARTITION BY ves."companyId"
                ORDER BY ves."daysToExpiry" ASC NULLS LAST, ves."stockId" ASC
            ) AS "expiryRank"
        FROM view_scm_expiring_stock ves
        WHERE ves."daysToExpiry" BETWEEN 0 AND 30
    ) expiring
    GROUP BY expiring."companyId"
),
active_reservations AS (
    SELECT
        stock."companyId",
        sr."documentNo",
        sr."reservedQty",
        COALESCE(sr."pendingQty", GREATEST(sr."reservedQty" - sr."issuedQty", 0)) AS "remainingQty",
        ROW_NUMBER() OVER (
            PARTITION BY stock."companyId"
            ORDER BY sr.created_at DESC, sr.id DESC
        ) AS "reservationRank"
    FROM stock_reservations sr
    INNER JOIN stocks stock ON stock.id = sr."stockId" AND stock.deleted_at IS NULL
    WHERE sr.deleted_at IS NULL
        AND sr.status IN ('active', 'partially_issued')
        AND (sr."expiresAt" IS NULL OR sr."expiresAt" >= NOW())
),
reservation_rollup AS (
    SELECT
        ar."companyId",
        COUNT(*) AS "activeReservationCount",
        COALESCE(SUM(ar."reservedQty"), 0) AS "reservedQty",
        COALESCE(SUM(ar."remainingQty"), 0) AS "remainingQty",
        MAX(CASE WHEN ar."reservationRank" = 1 THEN ar."documentNo" END) AS "reservationDocumentNo"
    FROM active_reservations ar
    GROUP BY ar."companyId"
)
SELECT
    scope."companyId",
    COALESCE(alert_rollup."activeAlertCount", 0) AS "activeAlertCount",
    COALESCE(alert_rollup."lowStockCount", 0) AS "lowStockCount",
    COALESCE(alert_rollup."lowStockProductName", '') AS "lowStockProductName",
    COALESCE(expiring_rollup."expiringCount", 0) AS "expiringCount",
    COALESCE(expiring_rollup."expiringProductName", '') AS "expiringProductName",
    COALESCE(reservation_rollup."activeReservationCount", 0) AS "activeReservationCount",
    COALESCE(reservation_rollup."reservedQty", 0) AS "reservedQty",
    COALESCE(reservation_rollup."remainingQty", 0) AS "remainingQty",
    COALESCE(reservation_rollup."reservationDocumentNo", '') AS "reservationDocumentNo"
FROM company_scope scope
LEFT JOIN alert_rollup ON alert_rollup."companyId" = scope."companyId"
LEFT JOIN expiring_rollup ON expiring_rollup."companyId" = scope."companyId"
LEFT JOIN reservation_rollup ON reservation_rollup."companyId" = scope."companyId"
SQL);
    }

    private function renameGrnItemsUomToUomId(): void
    {
        if (!Schema::hasTable('grn_items')) {
            return;
        }

        $this->ensureBaseQuantityColumns('grn_items');

        if (Schema::hasColumn('grn_items', 'uom') && !Schema::hasColumn('grn_items', 'uomId')) {
            Schema::table('grn_items', function (Blueprint $blueprint) {
                $blueprint->renameColumn('uom', 'uomId');
            });
        }

        if (Schema::hasColumn('grn_items', 'receivedQty') && Schema::hasColumn('grn_items', 'baseQuantity')) {
            DB::table('grn_items')->whereNull('baseQuantity')->orderBy('id')->chunkById(500, function ($rows) {
                foreach ($rows as $row) {
                    DB::table('grn_items')->where('id', $row->id)->update([
                        'baseQuantity' => $row->receivedQty ?? 0,
                        'conversionFactor' => 1,
                    ]);
                }
            });
        }
    }

    private function addBaseQuantityToPurchaseOrderItems(): void
    {
        if (!Schema::hasTable('purchase_order_items')) {
            return;
        }

        $this->ensureBaseQuantityColumns('purchase_order_items');

        DB::table('purchase_order_items')->whereNull('baseQuantity')->orderBy('id')->chunkById(500, function ($rows) {
            foreach ($rows as $row) {
                DB::table('purchase_order_items')->where('id', $row->id)->update([
                    'baseQuantity' => $row->quantity ?? 0,
                    'conversionFactor' => 1,
                ]);
            }
        });
    }

    private function renameStockReceiveDetailsUnitId(): void
    {
        if (!Schema::hasTable('stock_receive_details')) {
            return;
        }

        $this->ensureBaseQuantityColumns('stock_receive_details');

        if (Schema::hasColumn('stock_receive_details', 'unitId') && !Schema::hasColumn('stock_receive_details', 'uomId')) {
            Schema::table('stock_receive_details', function (Blueprint $blueprint) {
                $blueprint->renameColumn('unitId', 'uomId');
            });
        }
    }

    private function ensureBaseQuantityColumns(string $table): void
    {
        Schema::table($table, function (Blueprint $blueprint) use ($table) {
            if (!Schema::hasColumn($table, 'baseQuantity')) {
                $blueprint->decimal('baseQuantity', 15, 4)->nullable();
            }
            if (!Schema::hasColumn($table, 'conversionFactor')) {
                $blueprint->decimal('conversionFactor', 15, 6)->default(1);
            }
        });
    }

    private function resolveUnitIdByName(string $name): ?int
    {
        $id = DB::table('units')
            ->whereRaw('LOWER(TRIM(name)) = ?', [strtolower($name)])
            ->value('id');

        return $id ? (int) $id : null;
    }

    private function quantityColumn(string $table): ?string
    {
        foreach (['quantity', 'receivedQty', 'orderedQty', 'issuedQty', 'returnQty', 'transferQty'] as $col) {
            if (Schema::hasColumn($table, $col)) {
                return $col;
            }
        }

        return null;
    }

    private function flushUnmappedLog(): void
    {
        if (empty($this->unmapped)) {
            return;
        }

        $path = storage_path('logs/uom_migration_unmapped.log');
        file_put_contents($path, implode(PHP_EOL, $this->unmapped) . PHP_EOL, FILE_APPEND);
        Log::warning('UOM migration unmapped values written to ' . $path, ['count' => count($this->unmapped)]);
    }
};
